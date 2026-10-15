import { createHash, createHmac, timingSafeEqual } from "node:crypto";
import { JSDOM } from "jsdom";
import { z } from "zod";

export const POCKET_MAX_BYTES = 512 * 1024;
const sectionsSchema = z.object({
  interviewSummary: z.string(),
  experienceSkills: z.array(z.string()),
  availabilityPreferences: z.array(z.string()),
  followUpTasks: z.array(z.string()),
});
const snapshotSchema = z.object({
  sourceUrl: z.string(), sourceSha256: z.string().regex(/^[a-f0-9]{64}$/),
  sourceText: z.string().max(POCKET_MAX_BYTES),
  sourceIsHtml: z.boolean(),
  title: z.string().max(500), recordedDate: z.string().nullable(), duration: z.string().nullable(),
  summary: z.string(), actionItems: z.array(z.string()), transcript: z.string(),
  sections: sectionsSchema, warnings: z.array(z.string()),
  fetchedAt: z.string().datetime(), expiresAt: z.string().datetime(),
});
export type PocketSnapshot = z.infer<typeof snapshotSchema>;
export class PocketError extends Error {
  constructor(public code: string, public status: number, message: string) { super(message); }
}

export function pocketUrl(raw: unknown): string {
  if (typeof raw !== "string" || raw.length > 300)
    throw new PocketError("invalid_pocket_url", 400, "Paste a public HeyPocket share link.");
  const text = raw.trim();
  // Exact host and route only: no ports, credentials, query tokens, redirects or arbitrary fetches.
  if (!/^https:\/\/app\.heypocket\.com\/app\/share\/[A-Za-z0-9_-]{4,100}\/?$/.test(text))
    throw new PocketError("invalid_pocket_url", 400, "Use https://app.heypocket.com/app/share/… without credentials or query parameters.");
  return text.replace(/\/$/, "");
}

function readableText(source: string, html: boolean): string {
  if (!html) return source.replace(/\r\n/g, "\n");
  // Scripts/resources are never executed or loaded. Parse only the returned document.
  const dom = new JSDOM(source);
  try {
    const doc = dom.window.document;
    doc.querySelectorAll("script,style,noscript,nav,footer,svg,iframe").forEach(n => n.remove());
    doc.querySelectorAll("h1,h2,h3,h4,h5,h6").forEach(n => {
      n.replaceWith(doc.createTextNode(`\n${"#".repeat(Number(n.tagName[1]))} ${n.textContent}\n`));
    });
    doc.querySelectorAll("br").forEach(n => n.replaceWith(doc.createTextNode("\n")));
    doc.querySelectorAll("p,li,div,section,article").forEach(n => {
      n.prepend(doc.createTextNode("\n")); n.append(doc.createTextNode("\n"));
    });
    return (doc.querySelector("main") ?? doc.body).textContent?.replace(/\n{3,}/g, "\n\n").trim() ?? "";
  } finally { dom.window.close(); }
}

export function parsePocketSource(sourceText: string, sourceUrl: string, html = false, now = Date.now()): PocketSnapshot {
  const text = readableText(sourceText, html);
  const parts: Record<string, string> = {};
  const headings = [...text.matchAll(/^##\s+(.+?)\s*$/gm)];
  for (let i = 0; i < headings.length; i++) {
    const h = headings[i];
    const key = h[1].toLowerCase().replace(/[^a-z]/g, "");
    const start = h.index! + h[0].length;
    parts[key] = text.slice(start, headings[i + 1]?.index ?? text.length).trim();
  }
  const fullSummary = parts.summary ?? "";
  const summary = fullSummary.slice(0, 20_000);
  const actions = parts.actionitems ?? parts.todos ?? parts.todoslist ?? "";
  const transcript = parts.transcript ?? "";
  if (!summary && !actions && !transcript)
    throw new PocketError("pocket_content_unavailable", 422, "This page does not expose readable summary, action items or transcript. It may require sign-in or a new public export.");
  const title = text.match(/^#\s+(.+)$/m)?.[1]?.trim().slice(0, 500) || "Pocket conversation";
  const lines = (value: string) => value.split("\n").map(s => s.replace(/^\s*(?:[-*]|\d+\.)\s*(?:\[[ xX]\]\s*)?/, "").trim()).filter(Boolean);
  // Source excerpts, not model-generated qualifications. No external AI call is made.
  const excerpts = lines(summary + "\n" + transcript)
    .filter(s => !/^#{1,6}\s/.test(s) && s.length <= 1200);
  const unique = (xs: string[]) => [...new Set(xs)].slice(0, 30);
  const actionItems = unique(lines(actions).map(s => s.slice(0, 1200)));
  const warnings = [
    "Conversation statements are unverified source claims, not confirmed candidate qualifications.",
    "Audio and linked attachments are not downloaded by this importer.",
    "Organized excerpts use keyword matching and may include statements by other speakers. Review candidate attribution.",
  ];
  if (fullSummary.length > summary.length || lines(actions).length > 30 || lines(actions).some(s => s.length > 1200))
    warnings.push("Organized sections are bounded excerpts. The retained original contains the complete available source.");
  if (!transcript) warnings.push("No transcript was exposed by the shared page; only available sections can be imported.");
  return {
    sourceUrl: pocketUrl(sourceUrl),
    sourceSha256: createHash("sha256").update(sourceText).digest("hex"), sourceText, sourceIsHtml: html,
    title, recordedDate: text.match(/^\s*-?\s*Date:\s*(.+)$/mi)?.[1]?.trim() ?? null,
    duration: text.match(/^\s*-?\s*Duration:\s*(.+)$/mi)?.[1]?.trim() ?? null,
    summary, actionItems, transcript,
    sections: {
      interviewSummary: summary,
      experienceSkills: unique(excerpts.filter(s => /\b(experience|skills?|worked|certifi\w*|education|degree|engineer\w*|project control\w*)\b/i.test(s))),
      availabilityPreferences: unique(excerpts.filter(s => /\b(available|availability|relocat\w*|salary|compensation|remote|hybrid|preferences?|start date|notice period)\b/i.test(s))),
      followUpTasks: actionItems,
    },
    warnings, fetchedAt: new Date(now).toISOString(), expiresAt: new Date(now + 30 * 60_000).toISOString(),
  };
}

export async function fetchPocketSource(raw: unknown): Promise<PocketSnapshot> {
  const url = pocketUrl(raw);
  const signal = AbortSignal.timeout(25_000);
  try {
    const response = await fetch(url, {
      signal, redirect: "error", headers: { Accept: "text/markdown, text/plain, text/html;q=0.8" },
    });
    if (!response.ok)
      throw new PocketError("pocket_fetch_failed", 422, "Pocket could not serve this public share. Check that it is active and publicly accessible.");
    const mime = response.headers.get("content-type")?.split(";")[0]?.trim().toLowerCase();
    if (!["text/markdown", "text/plain", "text/html"].includes(mime ?? ""))
      throw new PocketError("pocket_unsupported_content", 422, "Pocket returned an unsupported content type.");
    if (Number(response.headers.get("content-length")) > POCKET_MAX_BYTES) {
      await response.body?.cancel();
      throw new PocketError("pocket_too_large", 413, "Pocket content exceeds the 512 KB text limit.");
    }
    const reader = response.body?.getReader();
    if (!reader) throw new PocketError("pocket_empty", 422, "Pocket returned no readable content.");
    const chunks: Uint8Array[] = [];
    let total = 0;
    try {
      while (true) {
        const { done, value } = await reader.read();
        if (done) break;
        total += value.length;
        if (total > POCKET_MAX_BYTES) {
          await reader.cancel();
          throw new PocketError("pocket_too_large", 413, "Pocket content exceeds the 512 KB text limit.");
        }
        chunks.push(value);
      }
    } finally { reader.releaseLock(); }
    const text = new TextDecoder("utf-8", { fatal: true }).decode(Buffer.concat(chunks));
    return parsePocketSource(text, url, mime === "text/html");
  } catch (e) {
    if (e instanceof PocketError) throw e;
    throw new PocketError("pocket_fetch_failed", 502, "Pocket retrieval failed or timed out. Redirects and private shares are not supported.");
  }
}

function signingKey() {
  const key = process.env.SESSION_SECRET;
  if (!key) throw new PocketError("pocket_signing_unavailable", 503, "Pocket preview signing is unavailable.");
  return key;
}
function sign(body: string, owner: string, contactId: number) {
  return createHmac("sha256", signingKey()).update(JSON.stringify(["pocket-preview-v1", owner, contactId, body])).digest();
}
export function signPocketPreview(snapshot: PocketSnapshot, owner: string, contactId: number) {
  const body = Buffer.from(JSON.stringify(snapshot)).toString("base64url");
  if (body.length > 1_799_900)
    throw new PocketError("pocket_too_large", 413, "Pocket preview exceeds the safe review size. Export a shorter conversation.");
  return `${body}.${sign(body, owner, contactId).toString("base64url")}`;
}
export function verifyPocketPreview(raw: unknown, owner: string, contactId: number): PocketSnapshot {
  if (typeof raw !== "string" || raw.length > 6 * POCKET_MAX_BYTES)
    throw new PocketError("invalid_pocket_preview", 400, "Preview is invalid. Retrieve the Pocket link again.");
  const [body, signature, extra] = raw.split(".");
  const expected = sign(body ?? "", owner, contactId);
  const received = Buffer.from(signature ?? "", "base64url");
  if (!body || extra !== undefined || received.length !== expected.length || !timingSafeEqual(received, expected))
    throw new PocketError("invalid_pocket_preview", 400, "Preview does not match this owner and candidate. Retrieve it again.");
  let snapshot: PocketSnapshot;
  try { snapshot = snapshotSchema.parse(JSON.parse(Buffer.from(body, "base64url").toString("utf8"))); }
  catch { throw new PocketError("invalid_pocket_preview", 400, "Preview could not be verified."); }
  if (Date.parse(snapshot.expiresAt) <= Date.now())
    throw new PocketError("pocket_preview_expired", 410, "Preview expired. Retrieve the Pocket link again.");
  pocketUrl(snapshot.sourceUrl);
  if (createHash("sha256").update(snapshot.sourceText).digest("hex") !== snapshot.sourceSha256)
    throw new PocketError("invalid_pocket_preview", 400, "Source content integrity check failed.");
  return snapshot;
}

export function publicPocketPreview(snapshot: PocketSnapshot) {
  const { sourceText: _privateSource, sourceIsHtml: _sourceFormat, ...preview } = snapshot;
  return preview;
}
