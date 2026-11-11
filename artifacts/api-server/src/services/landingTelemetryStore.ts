import type { PublicationSql } from "./publicationSql.js";
import type { LandingTelemetryEvent } from "@workspace/api-zod";
import { setPublicEventSink } from "./landingTelemetry.js";

// A publication-only table: never a query into tenant ledgers. Sandbox and
// production stay separate even when their databases happen to be shared.
export const PUBLIC_WINDOW_MS = 15 * 60_000;
export const publicationEnvironment = () => process.env.NODE_ENV === "development" ? "sandbox" : "platform";

export class PublicTelemetryStore {
  private cached: LandingTelemetryEvent[] | null = null;
  private cachedUntil = 0;
  private reading: Promise<LandingTelemetryEvent[]> | null = null;
  constructor(private readonly pool: PublicationSql, private readonly environment: string) {}
  // The declared Drizzle schema is applied by the existing schema workflow.
  // Never perform production schema migration from app startup or public GET.
  async initialize() {
    await this.pool.query({ text: "SELECT 1 FROM public_landing_observations LIMIT 0", query_timeout: 1000 });
  }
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
  let flushing = false;
  let writeFailed = false;
  async function flush() {
    if (flushing) return;
    flushing = true;
    try {
      while (queue.length) {
        await next.write(queue[0]);
        queue.shift();
      }
      writeFailed = false;
    } catch { writeFailed = true; }
    finally { flushing = false; }
  }
  setPublicEventSink(event => {
    // Keep the current in-flight head stable; shed the oldest pending metadata
    // under prolonged outage, consistent with this bounded recent-window view.
    if (queue.length >= 256) queue.splice(1, 1);
    queue.push(event);
    void flush();
  });
  if (maintenance) clearInterval(maintenance);
  maintenance = setInterval(() => {
    void flush();
    void next.prune().catch(() => { writeFailed = true; });
  }, 5000);
  maintenance.unref();
  publicationHealthy = () => !writeFailed && queue.length === 0;
}
let publicationHealthy = () => true;

export async function loadPublicTelemetryWindow(): Promise<LandingTelemetryEvent[] | undefined> {
  if (!store) throw new Error("Public telemetry persistence is not initialized");
  if (!publicationHealthy()) throw new Error("Publication persistence pending or unavailable");
  let timer: ReturnType<typeof setTimeout> | undefined;
  try {
    return await Promise.race([store.read(), new Promise<never>((_, reject) => {
      timer = setTimeout(() => reject(new Error("Publication read deadline")), 700);
    })]);
  } finally { clearTimeout(timer); }
}
