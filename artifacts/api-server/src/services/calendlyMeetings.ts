import { ReplitConnectors } from "@replit/connectors-sdk";
import { ListCalendlyMeetingsQueryParams, ListCalendlyMeetingsResponse } from "@workspace/api-zod";
import { z } from "zod";

// Orval's generated date-time validators expect Date objects, while HTTP query
// and provider JSON carry ISO strings. Override only those transport boundaries.
const isoTime = z.string().datetime({ offset: true });
const wireQuery = ListCalendlyMeetingsQueryParams.extend({
  from: isoTime.optional(), to: isoTime.optional(), pageToken: z.string().max(4096).optional(),
});
const wireResponse = ListCalendlyMeetingsResponse.extend({
  from: isoTime, to: isoTime, fetchedAt: isoTime,
  meetings: z.array(ListCalendlyMeetingsResponse.shape.meetings.element.extend({
    startTime: isoTime, endTime: isoTime,
  })),
});
const pagination = z.object({
  next_page_token: z.string().nullish(), next_page: z.string().nullish(),
}).optional();
const userEnvelope = z.object({ resource: z.object({
  uri: z.string(), scheduling_url: z.string().nullish(), timezone: z.string().nullish(),
}) });
const eventPage = z.object({
  pagination,
  collection: z.array(z.object({
    uri: z.string(), name: z.string(), start_time: isoTime, end_time: isoTime,
    status: z.enum(["active", "canceled"]),
    location: z.object({ type: z.string().nullish(), location: z.string().nullish(), join_url: z.string().nullish() }).nullish(),
    cancellation: z.object({ reason: z.string().nullish() }).nullish(),
  })).max(20),
});
const inviteePage = z.object({
  pagination,
  collection: z.array(z.object({
    name: z.string().nullish(), email: z.string().nullish(),
    status: z.enum(["active", "canceled"]), rescheduled: z.boolean().optional(),
  })).max(100),
});

export class CalendlyReadError extends Error {
  constructor(readonly status: 400 | 502 | 503, message: string) { super(message); }
}

type ProviderFetch = (path: string, init?: RequestInit) => Promise<Response>;
const DAY = 86_400_000;

function sourcePath(uri: unknown, kind: "users" | "scheduled_events"): string {
  if (typeof uri !== "string") throw new CalendlyReadError(502, "Calendly returned an invalid resource.");
  let url: URL;
  try { url = new URL(uri); }
  catch { throw new CalendlyReadError(502, "Calendly returned an invalid resource."); }
  if (url.origin !== "https://api.calendly.com" || url.username || url.password || url.search || url.hash ||
      !new RegExp(`^/${kind}/[a-zA-Z0-9-]+$`).test(url.pathname))
    throw new CalendlyReadError(502, "Calendly returned an invalid resource.");
  return url.pathname;
}

function httpsLink(value: unknown): string | null {
  if (typeof value !== "string" || !value) return null;
  try { const url = new URL(value); return url.protocol === "https:" && !url.username && !url.password ? url.href : null; }
  catch { return null; }
}

function text(value: unknown): string | null { return typeof value === "string" ? value : null; }

/** Read-only: the connected personal calendar is authoritative; no CRM rows are written. */
export async function listCalendlyMeetings(
  query: unknown,
  options: { request?: ProviderFetch; now?: Date } = {},
) {
  const parsed = wireQuery.safeParse(query);
  if (!parsed.success) throw new CalendlyReadError(400, "Use ISO date-times and an active or canceled booking status.");
  const now = options.now ?? new Date();
  const from = new Date(parsed.data.from ?? now.getTime() - 30 * DAY);
  const to = new Date(parsed.data.to ?? now.getTime() + 90 * DAY);
  if (!Number.isFinite(from.getTime()) || !Number.isFinite(to.getTime()) ||
      to <= from || to.getTime() - from.getTime() > 366 * DAY)
    throw new CalendlyReadError(400, "Choose a valid date range of no more than 366 days.");

  const request = options.request ?? new ReplitConnectors().createProxyFetch("calendly");
  const signal = AbortSignal.timeout(30_000);
  async function get<T>(path: string, schema: z.ZodType<T>): Promise<T> {
    let response: Response;
    try { response = await request(path, { method: "GET", signal, headers: { Accept: "application/json" } }); }
    catch { throw new CalendlyReadError(503, "The online Calendly connection is unavailable. Your saved CRM logs are unchanged."); }
    if (response.status === 401 || response.status === 403)
      throw new CalendlyReadError(503, "Calendly authorization needs attention. Reconnect the workspace Calendly integration.");
    if (!response.ok)
      throw new CalendlyReadError(502, response.status === 429 ? "Calendly is rate-limiting requests. Please retry shortly." : "Calendly could not load this schedule. Your saved CRM logs are unchanged.");
    let body: unknown;
    try { body = await response.json(); }
    catch { throw new CalendlyReadError(502, "Calendly returned an unreadable response. Please retry."); }
    const parsedBody = schema.safeParse(body);
    if (!parsedBody.success) throw new CalendlyReadError(502, "Calendly returned incomplete booking data. Please retry.");
    return parsedBody.data;
  }

  const { resource: user } = await get("/users/me", userEnvelope);
  sourcePath(user?.uri, "users");
  const params = new URLSearchParams({
    user: user.uri, count: "20", sort: "start_time:asc", status: parsed.data.status,
    min_start_time: from.toISOString(), max_start_time: to.toISOString(),
  });
  if (parsed.data.pageToken) params.set("page_token", parsed.data.pageToken);
  const events = await get(`/scheduled_events?${params}`, eventPage);
  const meetings: unknown[] = new Array(events.collection.length);
  let next = 0;
  // Limit request concurrency; each event returns at most its first 100 invitees.
  await Promise.all(Array.from({ length: Math.min(4, meetings.length) }, async () => {
    while (next < events.collection.length) {
      const index = next++;
      const event = events.collection[index];
      const eventPath = sourcePath(event?.uri, "scheduled_events");
      const invitees = await get(`${eventPath}/invitees?count=100`, inviteePage);
      meetings[index] = {
        uri: event.uri, title: event.name, startTime: event.start_time, endTime: event.end_time,
        status: event.status,
        location: text(event.location?.location) ?? text(event.location?.type),
        joinUrl: httpsLink(event.location?.join_url),
        cancellationReason: text(event.cancellation?.reason),
        inviteesTruncated: Boolean(invitees.pagination?.next_page_token || invitees.pagination?.next_page),
        invitees: invitees.collection.map((invitee: Record<string, unknown>) => ({
          name: text(invitee.name) ?? "", email: text(invitee.email) ?? "",
          status: invitee.status, rescheduled: invitee.rescheduled === true,
        })),
      };
    }
  }));
  const result = wireResponse.safeParse({
    meetings, nextPageToken: events.pagination?.next_page_token ?? null,
    fetchedAt: now.toISOString(), from: from.toISOString(), to: to.toISOString(), status: parsed.data.status,
    schedulingUrl: httpsLink(user.scheduling_url), timezone: text(user.timezone) ?? "UTC",
  });
  if (!result.success) throw new CalendlyReadError(502, "Calendly returned incomplete booking data. Please retry.");
  return result.data;
}
