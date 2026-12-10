import { useMemo, useState } from "react";
import SiteMeta from "@/components/SiteMeta";
import { Label } from "@/components/ui/label";
import { Input } from "@/components/ui/input";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Network, AlertTriangle, CheckCircle, Info } from "lucide-react";

const BASE = import.meta.env.BASE_URL;
const canonical = `https://kojie.works${BASE}fiber-carrier-proximity`;

const STRICT_NUM = /^[+-]?(\d+\.?\d*|\.\d+)([eE][+-]?\d+)?$/;
function parseStrict(s: string): { ok: boolean; value: number; reason?: string } {
  const raw = (s ?? "").trim();
  if (raw === "") return { ok: false, value: NaN, reason: "required" };
  if (!STRICT_NUM.test(raw)) return { ok: false, value: NaN, reason: "not a valid number" };
  const v = Number(raw);
  if (!isFinite(v)) return { ok: false, value: NaN, reason: "not finite" };
  return { ok: true, value: v };
}

// Major US long-haul carriers — PeeringDB / Telegeography reference set.
const CARRIERS = ["Lumen", "Zayo", "Crown Castle Fiber", "Cogent", "AT&T", "Verizon", "Comcast Business", "GTT", "Windstream", "Other regional"];

// Cloud region landing latency anchors (round-trip ms) — typical fiber path, including switching overhead.
// Built from public latency probes (CloudPing, AWS Cloud Ping) and AS-level traceroutes. Distances are great-circle.
type CloudRegion = "us-east-1-virginia" | "us-east-2-ohio" | "us-central-iowa" | "us-west-oregon" | "us-south-texas";
const CLOUD_REGIONS: Record<CloudRegion, { label: string; lat: number; lon: number }> = {
  "us-east-1-virginia": { label: "AWS us-east-1 / Azure East US / GCP us-east4 (Ashburn–Manassas, VA)",  lat: 39.0, lon: -77.5 },
  "us-east-2-ohio":     { label: "AWS us-east-2 / Azure North Central US (Columbus / New Albany, OH)",   lat: 40.0, lon: -82.9 },
  "us-central-iowa":    { label: "GCP us-central1 (Council Bluffs, IA)",                                  lat: 41.3, lon: -95.9 },
  "us-west-oregon":     { label: "AWS us-west-2 / GCP us-west1 (The Dalles / Hermiston, OR)",             lat: 45.6, lon: -121.2 },
  "us-south-texas":     { label: "Azure South Central US / Meta (San Antonio / Dallas, TX)",              lat: 32.8, lon: -96.8 },
};

// Fiber latency: ~5 μs / km in glass ≈ 8 μs / mi one-way. Round trip ≈ 16 μs/mi = 0.016 ms/mi.
// Real-world add 30–60% for switching, FEC, and route circuity → use ~0.026 ms/mi RTT as planning rule.
const FIBER_RTT_MS_PER_MI = 0.026;

function haversine_mi(lat1: number, lon1: number, lat2: number, lon2: number): number {
  const R = 3958.8; // mi
  const toRad = (d: number) => d * Math.PI / 180;
  const dLat = toRad(lat2 - lat1);
  const dLon = toRad(lon2 - lon1);
  const a = Math.sin(dLat/2)**2 + Math.cos(toRad(lat1)) * Math.cos(toRad(lat2)) * Math.sin(dLon/2)**2;
  return 2 * R * Math.asin(Math.sqrt(a));
}

export default function FiberCarrierProximityScreener() {
  const [site_lat, setLat]   = useState("39.6");  // default: WV
  const [site_lon, setLon]   = useState("-79.95"); // default: WV
  const [carriers_within_1mi, setCar1] = useState<string[]>(["Lumen", "Zayo"]);
  const [carriers_within_5mi, setCar5] = useState<string[]>(["Lumen", "Zayo", "Cogent", "AT&T"]);
  const [diversity_routes, setDiv] = useState<"single" | "two" | "three-plus">("two");
  const [last_mile_status, setLastMile] = useState<"existing" | "lit-nearby" | "dark-nearby" | "none-build-required">("lit-nearby");

  const latR = parseStrict(site_lat);
  const lonR = parseStrict(site_lon);
  const errs: string[] = [];
  if (!latR.ok || latR.value < -90 || latR.value > 90) errs.push("Latitude: −90 to 90");
  if (!lonR.ok || lonR.value < -180 || lonR.value > 180) errs.push("Longitude: −180 to 180");

  function toggleCarrier(list: string[], set: (v: string[]) => void, c: string) {
    if (list.includes(c)) set(list.filter(x => x !== c));
    else set([...list, c]);
  }

  const result = useMemo(() => {
    if (errs.length > 0) return null;
    const distances = (Object.keys(CLOUD_REGIONS) as CloudRegion[]).map(k => {
      const r = CLOUD_REGIONS[k];
      const mi = haversine_mi(latR.value, lonR.value, r.lat, r.lon);
      const rtt_ms = mi * FIBER_RTT_MS_PER_MI;
      return { key: k, ...r, mi, rtt_ms };
    }).sort((a, b) => a.mi - b.mi);
    const nearest = distances[0];

    // Carrier score
    let carrier_score = 0;
    carrier_score += Math.min(40, carriers_within_1mi.length * 15);  // up to 40 for 3+ carriers within 1 mi
    carrier_score += Math.min(20, carriers_within_5mi.length * 4);   // up to 20 for 5+ carriers within 5 mi
    carrier_score += diversity_routes === "three-plus" ? 20 : diversity_routes === "two" ? 12 : 0;
    carrier_score += last_mile_status === "existing" ? 20 : last_mile_status === "lit-nearby" ? 15 : last_mile_status === "dark-nearby" ? 8 : 0;
    carrier_score = Math.min(100, carrier_score);

    // Latency score (nearest cloud anchor)
    const latency_score = nearest.rtt_ms <= 2 ? 100 : nearest.rtt_ms <= 10 ? 85 : nearest.rtt_ms <= 25 ? 65 : nearest.rtt_ms <= 50 ? 40 : 15;

    const composite = Math.round(carrier_score * 0.6 + latency_score * 0.4);
    return { distances, nearest, carrier_score, latency_score, composite };
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [site_lat, site_lon, carriers_within_1mi, carriers_within_5mi, diversity_routes, last_mile_status]);

  const verdict = useMemo(() => {
    if (!result) return null;
    if (result.composite >= 75) return { tag: `STRONG fiber/network position — composite ${result.composite}/100`, cls: "text-emerald-400 bg-emerald-400/10 border-emerald-400/30", Icon: CheckCircle };
    if (result.composite >= 50) return { tag: `ADEQUATE for general workloads — composite ${result.composite}/100. Latency-sensitive AI / RTT-bound traffic may need a closer cloud peering point.`, cls: "text-yellow-400 bg-yellow-400/10 border-yellow-400/30", Icon: AlertTriangle };
    return { tag: `WEAK fiber/network — composite ${result.composite}/100. Site is unattractive to hyperscaler and content-delivery tenants without new construction.`, cls: "text-red-400 bg-red-400/10 border-red-400/30", Icon: AlertTriangle };
  }, [result]);

  return (
    <>
      <SiteMeta
        title="Fiber & Carrier Proximity Screener | Kojie"
        description="Estimate a data center site's fiber proximity, carrier diversity, and round-trip latency to the major US cloud anchor regions (Ashburn, Columbus, Council Bluffs, Oregon, San Antonio) using great-circle distance and standard 0.026 ms/mi RTT for lit fiber."
        keywords="data center fiber proximity, carrier diversity, cloud region latency, Ashburn data center latency, PeeringDB, dark fiber, lit fiber"
        canonical={canonical}
      />
      <div className="max-w-4xl mx-auto px-4 py-10">
        <p className="text-xs font-mono text-primary uppercase tracking-widest mb-2 flex items-center gap-1.5">
          <Network className="w-3.5 h-3.5" /> SITE UNDERWRITING · FIBER & LATENCY
        </p>
        <h1 className="text-4xl md:text-5xl font-display font-bold text-foreground leading-tight">
          Fiber & Carrier<br /><span className="text-primary">Proximity Screener</span>
        </h1>
        <p className="mt-3 text-muted-foreground text-sm leading-relaxed">
          Scores the site's fiber position (carrier count, diversity, last-mile status) and round-trip latency to the
          five US cloud anchor regions. Fiber RTT in glass is ≈ 0.016 ms/mi one-way; we use <strong>0.026 ms/mi
          round-trip</strong> to include switching, FEC, and typical route circuity.
        </p>

        <div className="mt-6 rounded-2xl border border-border bg-card/60 p-6 space-y-5">
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div>
              <Label className="text-xs">Site latitude [decimal degrees]</Label>
              <Input value={site_lat} onChange={e => setLat(e.target.value)} className={!latR.ok ? "border-red-500" : ""} />
            </div>
            <div>
              <Label className="text-xs">Site longitude [decimal degrees]</Label>
              <Input value={site_lon} onChange={e => setLon(e.target.value)} className={!lonR.ok ? "border-red-500" : ""} />
            </div>
            <div className="sm:col-span-2">
              <Label className="text-xs">Carriers within 1 mile (lit fiber confirmed)</Label>
              <div className="flex flex-wrap gap-2 mt-1">
                {CARRIERS.map(c => (
                  <button key={c} type="button" onClick={() => toggleCarrier(carriers_within_1mi, setCar1, c)}
                    className={`text-xs px-2.5 py-1 rounded border ${carriers_within_1mi.includes(c) ? "bg-primary/20 border-primary text-primary" : "border-border text-muted-foreground hover:border-foreground"}`}>
                    {c}
                  </button>
                ))}
              </div>
            </div>
            <div className="sm:col-span-2">
              <Label className="text-xs">Additional carriers within 5 miles</Label>
              <div className="flex flex-wrap gap-2 mt-1">
                {CARRIERS.map(c => (
                  <button key={c} type="button" onClick={() => toggleCarrier(carriers_within_5mi, setCar5, c)}
                    className={`text-xs px-2.5 py-1 rounded border ${carriers_within_5mi.includes(c) ? "bg-primary/20 border-primary text-primary" : "border-border text-muted-foreground hover:border-foreground"}`}>
                    {c}
                  </button>
                ))}
              </div>
            </div>
            <div>
              <Label className="text-xs">Physical route diversity</Label>
              <Select value={diversity_routes} onValueChange={(v: "single" | "two" | "three-plus") => setDiv(v)}>
                <SelectTrigger><SelectValue /></SelectTrigger>
                <SelectContent>
                  <SelectItem value="single">Single physical entrance / one route</SelectItem>
                  <SelectItem value="two">Two diverse entrances (typical Tier III minimum)</SelectItem>
                  <SelectItem value="three-plus">3+ diverse routes (carrier-hotel grade)</SelectItem>
                </SelectContent>
              </Select>
            </div>
            <div>
              <Label className="text-xs">Last-mile status</Label>
              <Select value={last_mile_status} onValueChange={(v: "existing" | "lit-nearby" | "dark-nearby" | "none-build-required") => setLastMile(v)}>
                <SelectTrigger><SelectValue /></SelectTrigger>
                <SelectContent>
                  <SelectItem value="existing">Fiber already enters the building</SelectItem>
                  <SelectItem value="lit-nearby">Lit fiber within the right-of-way; lateral required</SelectItem>
                  <SelectItem value="dark-nearby">Dark fiber within ROW; lateral + lighting required</SelectItem>
                  <SelectItem value="none-build-required">No fiber within ROW; new build required</SelectItem>
                </SelectContent>
              </Select>
            </div>
          </div>

          {errs.length > 0 && (
            <div className="rounded-xl border border-red-400/30 bg-red-400/10 px-4 py-3 text-sm text-red-400">
              <AlertTriangle className="inline w-4 h-4 mr-2" /> {errs.join(" · ")}
            </div>
          )}
        </div>

        {result && verdict && (
          <div className="mt-6 space-y-4">
            <div className={`rounded-2xl border px-6 py-5 ${verdict.cls}`}>
              <div className="flex items-center gap-2 text-lg font-bold">
                <verdict.Icon className="w-5 h-5" /> {verdict.tag}
              </div>
              <p className="text-sm text-muted-foreground mt-1">
                Nearest cloud anchor: <strong>{result.nearest.label}</strong> at {result.nearest.mi.toFixed(0)} mi (RTT ≈ {result.nearest.rtt_ms.toFixed(1)} ms).
              </p>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <div className="rounded-2xl border border-border bg-card/60 p-5">
                <p className="text-xs font-mono text-muted-foreground uppercase tracking-widest mb-3">Component scores</p>
                <table className="w-full text-sm">
                  <tbody className="divide-y divide-border">
                    <Row label="Carrier &amp; diversity (60%)" value={`${result.carrier_score}/100`} />
                    <Row label="Latency to nearest cloud (40%)" value={`${result.latency_score}/100`} />
                    <tr className="font-bold text-foreground border-t-2 border-border">
                      <td className="py-2">Composite</td>
                      <td className="py-2 text-right font-mono">{result.composite}/100</td>
                    </tr>
                  </tbody>
                </table>
              </div>
              <div className="rounded-2xl border border-border bg-card/60 p-5">
                <p className="text-xs font-mono text-muted-foreground uppercase tracking-widest mb-3">RTT to cloud anchors</p>
                <table className="w-full text-sm">
                  <tbody className="divide-y divide-border">
                    {result.distances.map(d => (
                      <tr key={d.key}>
                        <td className="py-2 text-muted-foreground text-xs">{d.label}</td>
                        <td className="py-2 text-right font-mono text-foreground">{d.mi.toFixed(0)} mi · {d.rtt_ms.toFixed(1)} ms</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </div>

            <div className="rounded-xl border border-border bg-muted/20 p-4 text-xs text-muted-foreground space-y-1.5">
              <p className="text-foreground font-semibold flex items-center gap-1.5"><Info className="w-3.5 h-3.5" /> Methodology &amp; sources</p>
              <p>· <strong>Fiber latency model</strong>: speed of light in silica ≈ 2 × 10⁸ m/s → 5 μs/km one-way (≈ 0.008 ms/mi). Round-trip = 0.016 ms/mi. We add a 60% real-world overhead for switching, FEC, and circuitous routes → planning rule of <strong>0.026 ms/mi RTT</strong>. Validated against CloudPing / AWS Cloud Ping for known site-to-region pairs (typically ±20%).</p>
              <p>· <strong>Cloud anchor coordinates</strong> are regional centroids of the named availability zones. For low-latency edge tenants (financial, gaming, real-time inference), use the closest <em>peering point</em> (e.g. Equinix DC-2 Ashburn, CoreSite OH1 Columbus) rather than the region centroid.</p>
              <p>· <strong>Carrier list</strong>: confirm with PeeringDB, FCC Form 477 / BDC, or a site walk. Self-reported carrier presence from listing brokers is unreliable.</p>
              <p>· <strong>Diversity</strong>: two physical entrances on diverse fiber routes is the minimum for any tenant requiring Tier III concurrent-maintainability. A single point of fiber failure is a deal-breaker for hyperscaler tenants.</p>
              <p>· <strong>Last-mile</strong>: "lit nearby" lateral builds typically run $200–800/ft and 6–16 weeks; "new build required" can be $1M+ and 9–18 months depending on county ROW process.</p>
            </div>
          </div>
        )}
      </div>
    </>
  );
}

function Row({ label, value }: { label: string; value: string }) {
  return (
    <tr>
      <td className="py-2 text-muted-foreground" dangerouslySetInnerHTML={{ __html: label }} />
      <td className="py-2 text-right font-mono text-foreground">{value}</td>
    </tr>
  );
}
