export interface TelemetryObservation {
  id: string | number;
  nodeId: string;
  receivedAt: string;
}

export const WAVE_WINDOW_MS = 5 * 60_000;
export const WAVE_BUCKET_MS = 5_000;
export const WAVE_RECENT_MS = 45_000;

/** Counts observations, never interpolates sensor values or invents heartbeats. */
export function telemetryWaveform(samples: TelemetryObservation[], now: number) {
  const end = Math.floor(now / WAVE_BUCKET_MS) * WAVE_BUCKET_MS;
  const start = end - WAVE_WINDOW_MS;
  const seen = new Set<string>();
  const observations = samples.filter(sample => {
    const time = Date.parse(sample.receivedAt);
    const key = JSON.stringify([sample.nodeId, sample.id]);
    if (!Number.isFinite(time) || time < start || time > now || seen.has(key)) return false;
    seen.add(key);
    return true;
  }).sort((a, b) => Date.parse(b.receivedAt) - Date.parse(a.receivedAt)).slice(0, 50);
  const points = Array.from({ length: WAVE_WINDOW_MS / WAVE_BUCKET_MS + 1 },
    (_, index) => ({ time: start + index * WAVE_BUCKET_MS, count: 0 }));
  for (const sample of observations) {
    points[Math.floor((Date.parse(sample.receivedAt) - start) / WAVE_BUCKET_MS)].count++;
  }
  const latest = observations.reduce((value, sample) => Math.max(value, Date.parse(sample.receivedAt)), 0);
  return { points, observations, latest, recent: observations.length > 0 && now - latest <= WAVE_RECENT_MS };
}
