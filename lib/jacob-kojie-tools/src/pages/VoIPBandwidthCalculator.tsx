import { useState, useMemo } from "react";
import SiteMeta from "@/components/SiteMeta";
import { Phone, Info } from "lucide-react";

interface Codec {
  label: string;
  bitrate: number;
  packetMs: number;
  desc: string;
}
const CODECS: Record<string, Codec> = {
  "g711u": { label: "G.711 μ-law (PSTN quality)", bitrate: 64, packetMs: 20, desc: "PSTN-quality, uncompressed — 64 kbps payload. North America standard. Requires ~87 kbps with headers." },
  "g711a": { label: "G.711 A-law", bitrate: 64, packetMs: 20, desc: "European/international PSTN equivalent. Identical bandwidth to G.711 μ-law." },
  "g729":  { label: "G.729 (compressed)", bitrate: 8, packetMs: 20, desc: "Compressed voice — 8 kbps payload. ~26 kbps with headers. Commonly used on constrained WAN links." },
  "g722":  { label: "G.722 (HD voice)", bitrate: 64, packetMs: 20, desc: "Wideband 7 kHz audio. Same bitrate as G.711 but noticeably better voice quality. Standard for UC platforms." },
  "opus12": { label: "Opus 12 kbps", bitrate: 12, packetMs: 20, desc: "WebRTC default codec — adaptive, 8–510 kbps. At 12 kbps delivers good quality with minimal bandwidth." },
  "opus24": { label: "Opus 24 kbps", bitrate: 24, packetMs: 20, desc: "Opus at 24 kbps — excellent quality, used by Microsoft Teams and Zoom for standard calls." },
  "g726":  { label: "G.726 (ADPCM)", bitrate: 32, packetMs: 20, desc: "32 kbps ADPCM — used in older VoIP gateways and some IVR systems." },
  "amrwb": { label: "AMR-WB (G.722.2)", bitrate: 12.65, packetMs: 20, desc: "Adaptive multi-rate wideband — used in mobile VoLTE. Excellent quality at ~12 kbps." },
};

export default function VoIPBandwidthCalculator() {
  const [codec, setCodec] = useState("g711u");
  const [calls, setCalls] = useState("10");
  const [direction, setDirection] = useState<"bi"|"uni">("bi");
  const [overhead, setOverhead] = useState<"eth"|"mpls"|"ipv6">("eth");

  const r = useMemo(() => {
    const c = CODECS[codec];
    const n = parseInt(calls) || 0;
    if (!c || n <= 0) return null;

    const pktPayloadBytes = (c.bitrate * 1000 / 8) * (c.packetMs / 1000);
    const headerBytes = overhead === "eth" ? 54 : overhead === "mpls" ? 58 : 74;
    const pktTotalBytes = pktPayloadBytes + headerBytes;
    const pps = 1000 / c.packetMs;

    const kbpsPerCall = (pktTotalBytes * 8 * pps) / 1000;
    const factor = direction === "bi" ? 2 : 1;
    const totalKbps = kbpsPerCall * n * factor;
    const totalMbps = totalKbps / 1000;

    const jitterNote = c.packetMs <= 20
      ? "20 ms packet interval — jitter buffer should be set to ≥ 3× packet interval (60 ms). ITU-T G.114 recommends < 150 ms one-way delay."
      : "30 ms+ packets reduce bandwidth but increase sensitivity to network jitter. Keep end-to-end delay < 150 ms (ITU-T G.114).";

    const circuitRecs = [
      { size: 1.5, label: "T1 / 1.5 Mbps" },
      { size: 2, label: "2 Mbps / E1" },
      { size: 4, label: "4 Mbps" },
      { size: 10, label: "10 Mbps" },
      { size: 20, label: "20 Mbps" },
      { size: 50, label: "50 Mbps" },
      { size: 100, label: "100 Mbps" },
    ];
    const recommended = circuitRecs.find(r2 => r2.size * 0.75 >= totalMbps);

    const maxCallsTable = circuitRecs.map(cr => ({
      circuit: cr.label,
      maxCalls: Math.floor((cr.size * 1000 * 0.75) / (kbpsPerCall * factor)),
    }));

    return { c, kbpsPerCall, totalKbps, totalMbps, pktPayloadBytes, pktTotalBytes, pps, headerBytes, jitterNote, recommended, maxCallsTable };
  }, [codec, calls, direction, overhead]);

  return (
    <div className="min-h-screen bg-background text-foreground">
      <SiteMeta
        title="VoIP Bandwidth Calculator — G.711, G.729, Opus Concurrent Calls | Kojie Tools"
        description="Calculate VoIP bandwidth for G.711, G.729, G.722, Opus, and AMR-WB codecs. Enter concurrent call count and direction to get total Mbps, per-call kbps, circuit recommendation, and max calls per WAN circuit."
        keywords="voip bandwidth calculator, g.711 bandwidth, g.729 bandwidth, how many voip calls per mbps, concurrent calls bandwidth, sip trunk bandwidth, mpls voip sizing, opus bandwidth calculator, voip circuit sizing"
      />
      <div className="max-w-3xl mx-auto px-4 py-10 space-y-8">
        <div>
          <div className="flex items-center gap-3 mb-2">
            <div className="p-2 rounded-xl bg-violet-500/10 border border-violet-500/20">
              <Phone className="w-6 h-6 text-violet-400" />
            </div>
            <div>
              <h1 className="text-2xl font-bold text-foreground">VoIP Bandwidth Calculator</h1>
              <p className="text-sm text-muted-foreground">G.711 · G.729 · G.722 · Opus · AMR-WB · SIP trunk sizing</p>
            </div>
          </div>
          <div className="bg-card border border-violet-500/15 rounded-xl p-3 flex gap-2 text-xs text-muted-foreground mt-3">
            <Info className="w-3.5 h-3.5 text-violet-400 shrink-0 mt-0.5" />
            <span>Bandwidth per call = (payload + IP/UDP/RTP/Ethernet headers) × packets per second. Reserve 75% of WAN bandwidth for voice — leave headroom for signalling (SIP/H.225) and QoS variance. ITU-T G.114 specifies ≤ 150 ms one-way mouth-to-ear delay for acceptable quality.</span>
          </div>
        </div>

        <div className="bg-card border border-border rounded-xl p-5 space-y-5">
          <div>
            <label className="text-xs font-mono text-muted-foreground uppercase tracking-wider block mb-2">Codec</label>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
              {Object.entries(CODECS).map(([k, v]) => (
                <button key={k} onClick={() => setCodec(k)}
                  className={`text-left px-3 py-2 rounded-lg border text-xs transition-colors ${codec === k ? "bg-violet-500/15 border-violet-500/50 text-violet-300" : "bg-background border-border text-muted-foreground hover:border-violet-500/30"}`}>
                  <span className="font-mono font-bold text-foreground/90 block">{v.label}</span>
                  <span className="text-[13px] opacity-70">{v.bitrate} kbps payload · {v.packetMs}ms packets</span>
                </button>
              ))}
            </div>
          </div>
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
            <div>
              <label className="text-xs font-mono text-muted-foreground uppercase tracking-wider block mb-1">Concurrent Calls</label>
              <input type="number" value={calls} onChange={e => setCalls(e.target.value)} min="1"
                className="w-full bg-background border border-border rounded-lg px-3 py-2 text-sm font-mono text-foreground focus:border-violet-500 focus:outline-none" />
            </div>
            <div>
              <label className="text-xs font-mono text-muted-foreground uppercase tracking-wider block mb-1">Direction</label>
              <select value={direction} onChange={e => setDirection(e.target.value as "bi"|"uni")}
                className="w-full bg-background border border-border rounded-lg px-3 py-2 text-sm text-foreground focus:border-violet-500 focus:outline-none">
                <option value="bi">Bidirectional (normal calls)</option>
                <option value="uni">Unidirectional (one-way stream)</option>
              </select>
            </div>
            <div>
              <label className="text-xs font-mono text-muted-foreground uppercase tracking-wider block mb-1">Network Layer</label>
              <select value={overhead} onChange={e => setOverhead(e.target.value as "eth"|"mpls"|"ipv6")}
                className="w-full bg-background border border-border rounded-lg px-3 py-2 text-sm text-foreground focus:border-violet-500 focus:outline-none">
                <option value="eth">Ethernet / IPv4 (54B headers)</option>
                <option value="mpls">MPLS / IPv4 (58B headers)</option>
                <option value="ipv6">IPv6 / Ethernet (74B headers)</option>
              </select>
            </div>
          </div>
        </div>

        {r && (
          <div className="space-y-4">
            <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
              {[
                { label: "Per-Call Bandwidth", value: `${r.kbpsPerCall.toFixed(1)} kbps` },
                { label: `Total (${direction === "bi" ? "both dirs" : "one way"})`, value: r.totalMbps >= 1 ? `${r.totalMbps.toFixed(2)} Mbps` : `${r.totalKbps.toFixed(0)} kbps` },
                { label: "Packets/sec per call", value: `${r.pps} pps` },
                { label: "Packet size", value: `${Math.round(r.pktTotalBytes)} B` },
              ].map(k => (
                <div key={k.label} className="bg-card border border-border rounded-xl p-3">
                  <p className="text-[13px] font-mono text-muted-foreground uppercase tracking-wider mb-1">{k.label}</p>
                  <p className="text-lg font-mono font-bold text-foreground">{k.value}</p>
                </div>
              ))}
            </div>

            <div className="bg-card border border-border rounded-xl p-4 space-y-2">
              <p className="text-xs font-semibold text-foreground/70">Selected codec: {r.c.label}</p>
              <p className="text-xs text-muted-foreground leading-relaxed">{r.c.desc}</p>
              <p className="text-xs text-yellow-300/80">{r.jitterNote}</p>
              {r.recommended && (
                <p className="text-xs text-primary mt-2">Recommended circuit: <strong className="text-foreground">{r.recommended.label}</strong> (at 75% voice utilization rule)</p>
              )}
            </div>

            <div className="bg-card border border-border rounded-xl overflow-hidden">
              <div className="px-4 py-2.5 border-b border-border bg-background/50">
                <p className="text-xs font-mono font-bold text-muted-foreground uppercase tracking-wider">Max concurrent calls by WAN circuit size (75% voice rule)</p>
              </div>
              <div className="divide-y divide-border/50">
                {r.maxCallsTable.map(row => (
                  <div key={row.circuit} className="px-4 py-2.5 flex items-center justify-between text-sm">
                    <span className="font-mono text-foreground/70">{row.circuit}</span>
                    <span className={`font-mono font-bold ${row.maxCalls >= parseInt(calls) ? "text-green-400" : "text-muted-foreground"}`}>
                      {row.maxCalls.toLocaleString()} calls
                    </span>
                  </div>
                ))}
              </div>
            </div>
          </div>
        )}
      </div>
    </div>
  );
}
