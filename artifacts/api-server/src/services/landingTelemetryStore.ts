import type { PublicationSql } from "./publicationSql.js";
import type { LandingTelemetryEvent } from "@workspace/api-zod";
import { setPublicEventSink } from "./landingTelemetry.js";
import { CYBER_RESPONSE_DDL, attachPublicResponses } from "./cybersecurityResponses.js";
import { applicationLifecycle, backgroundInterval, backgroundNow } from "../lib/applicationLifecycle.js";

// A publication-only table: never a query into tenant ledgers. Sandbox and
// production stay separate even when their databases happen to be shared.
export const PUBLIC_WINDOW_MS = 15 * 60_000;
export const publicationEnvironment = () => process.env.NODE_ENV === "development" ? "sandbox" : "platform";
export const PUBLIC_TELEMETRY_DDL = `
CREATE TABLE IF NOT EXISTS public_landing_observations (
 environment text NOT NULL CHECK (environment IN ('sandbox','platform')),
 id uuid NOT NULL, occurred_at timestamptz NOT NULL, event jsonb NOT NULL,
 PRIMARY KEY(environment,id));
CREATE INDEX IF NOT EXISTS public_landing_observations_window
 ON public_landing_observations(environment,occurred_at DESC);`;

export class PublicTelemetryStore {
  private cached: LandingTelemetryEvent[] | null = null;
  private cachedUntil = 0;
  private reading: Promise<LandingTelemetryEvent[]> | null = null;
  constructor(private readonly pool: PublicationSql, private readonly environment: string) {}
  async initialize() { await this.pool.query(PUBLIC_TELEMETRY_DDL); await this.pool.query(CYBER_RESPONSE_DDL); }
  async write(event: LandingTelemetryEvent) {
    await this.pool.query({ text: `INSERT INTO public_landing_observations(environment,id,occurred_at,event)
      VALUES($1,$2,$3,$4::jsonb) ON CONFLICT DO NOTHING`,
      values: [this.environment, event.id, event.occurredAt, JSON.stringify(event)], query_timeout: 1000 });
    this.cachedUntil = 0;
  }
  async read(): Promise<LandingTelemetryEvent[]> {
    if (this.cached && Date.now() < this.cachedUntil) return this.cached;
    if (!this.reading) {
      this.reading = this.pool.query<{ event: LandingTelemetryEvent }>({
        text: `SELECT event FROM public_landing_observations
          WHERE environment=$1 AND occurred_at BETWEEN now()-interval '15 minutes' AND now()
          ORDER BY occurred_at DESC,id DESC LIMIT 128`,
        values: [this.environment], query_timeout: 1000,
      }).then(result => {
        this.cached = result.rows.map(row => row.event).reverse();
        this.cachedUntil = Date.now() + 1000;
        return this.cached;
      }).finally(() => { this.reading = null; });
    }
    return this.reading!;
  }
  async prune() {
    await this.pool.query({ text: `DELETE FROM public_landing_observations WHERE environment=$1 AND id IN
      (SELECT id FROM public_landing_observations WHERE environment=$1
       AND occurred_at < now()-interval '15 minutes' ORDER BY occurred_at LIMIT 1000)`,
      values: [this.environment], query_timeout: 1000 });
  }
  async attachResponses(events: LandingTelemetryEvent[], now: Date) {
    return attachPublicResponses(this.pool, this.environment, events, now);
  }
}

let store: PublicTelemetryStore | null = null;
let maintenance: ReturnType<typeof setInterval> | undefined;
// Bounded in-flight publication queue. Primary governance operations never wait
// on this optional observer; a failed publication is retried, not silently lost.
export async function initializePublicTelemetryStore(pool: PublicationSql) {
  const next = new PublicTelemetryStore(pool, publicationEnvironment());
  await next.initialize();
  store = next;
  const queue: LandingTelemetryEvent[] = [];
  let flight: Promise<void> | undefined;
  let writeFailed = false;
  function flush(): Promise<void> {
    if (flight) return flight;
    flight = (async () => {
      try {
        while (queue.length) {
          await next.write(queue[0]);
          queue.shift();
        }
        writeFailed = false;
      } catch { writeFailed = true; }
    })().finally(() => { flight = undefined; });
    return flight;
  }
  setPublicEventSink(event => {
    if (applicationLifecycle.draining) return;
    // Keep the current in-flight head stable; shed the oldest pending metadata
    // under prolonged outage, consistent with this bounded recent-window view.
    if (queue.length >= 256) queue.splice(1, 1);
    queue.push(event);
    backgroundNow(flush);
  });
  if (maintenance) clearInterval(maintenance);
  maintenance = backgroundInterval(async () => {
    await Promise.all([flush(), next.prune().catch(() => { writeFailed = true; })]);
  }, 5000);
  maintenance.unref();
  applicationLifecycle.drain(async () => {
    await flight;
    await flush();
    if (queue.length || writeFailed) throw Error("PUBLIC_TELEMETRY_FLUSH_INCOMPLETE");
  });
  publicationHealthy = () => !writeFailed && queue.length === 0;
}
let publicationHealthy = () => true;

export async function loadPublicTelemetryWindow(): Promise<LandingTelemetryEvent[] | undefined> {
  if (!store) return undefined;
  if (!publicationHealthy()) throw new Error("Publication persistence pending or unavailable");
  let timer: ReturnType<typeof setTimeout> | undefined;
  try {
    return await Promise.race([store.read(), new Promise<never>((_, reject) => {
      timer = setTimeout(() => reject(new Error("Publication read deadline")), 700);
    })]);
  } finally { clearTimeout(timer); }
}

export async function loadPublicResponseMetadata(events: LandingTelemetryEvent[], now: Date) {
  if (!store) return events.map(({ response: _ignored, ...event }) => event);
  // Read on every poll, not from the observation cache: revocation must not be cached.
  let timer: ReturnType<typeof setTimeout> | undefined;
  try {
    return await Promise.race([store.attachResponses(events, now), new Promise<never>((_, reject) => {
      timer = setTimeout(() => reject(new Error("Response projection read deadline")), 700);
    })]);
  } finally { clearTimeout(timer); }
}
