import { useState } from "react";
import SiteMeta from "@/components/SiteMeta";
import SaveToProject from "@/components/SaveToProject";
import { Label } from "@/components/ui/label";
import { Input } from "@/components/ui/input";
import { Button } from "@/components/ui/button";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { AlertTriangle, CheckCircle, XCircle, Network } from "lucide-react";

const BASE = import.meta.env.BASE_URL;
const canonical = `https://kojie.works${BASE}industrial-ethernet`;

const PROTOCOLS: Record<string, { name: string; overhead: number; minCycle: number; standard: string }> = {
  "ethernetip": { name: "EtherNet/IP (ODVA)",       overhead: 66, minCycle: 1,    standard: "ODVA Vol. 2" },
  "profinet_rt":{ name: "PROFINET RT (IRT capable)", overhead: 46, minCycle: 0.25, standard: "IEC 61158-6-10" },
  "profinet_cba":{ name: "PROFINET CBA",             overhead: 66, minCycle: 5,    standard: "IEC 61158-6-10" },
  "modbus_tcp": { name: "Modbus TCP",                overhead: 46, minCycle: 1,    standard: "Modbus App Protocol V1.1b3" },
  "ethercat":   { name: "EtherCAT",                  overhead: 32, minCycle: 0.1,  standard: "IEC 61158-3-12" },
  "powerlink":  { name: "POWERLINK",                 overhead: 46, minCycle: 0.2,  standard: "IEC 61158-3-13" },
};

function Stat({ label, value, sub, color }: { label: string; value: string; sub?: string; color?: string }) {
  return (
    <div className="p-4 bg-card border border-border rounded-xl text-center">
      <p className={`text-2xl font-mono font-bold ${color ?? "text-foreground"}`}>{value}</p>
      {sub && <p className="text-xs text-muted-foreground font-mono mt-0.5">{sub}</p>}
      <p className="text-xs text-muted-foreground mt-1 leading-tight">{label}</p>
    </div>
  );
}

export default function IndustrialEthernet() {
  const [protocol,   setProtocol]   = useState("ethernetip");
  const [nodes,      setNodes]      = useState("20");
  const [payloadBytes,setPayload]   = useState("16");
  const [cycleMsReq, setCycleMsReq] = useState("10");
  const [linkMbps,   setLinkMbps]   = useState("100");
  const [switchDelay,setSwitchDelay]= useState("10");

  type Result = {
    frameBytes: number; frameBits: number; txTimeUs: number;
    totalTxUs: number; switchOverheadUs: number; cycleTimeUs: number;
    bwMbps: number; utilization: number; cycleMet: boolean; minCycleMs: number;
    maxNodes: number;
  };
  const [result, setResult] = useState<null | Result>(null);
  const [error,  setError]  = useState("");

  function calculate() {
    setError(""); setResult(null);
    const n      = parseInt(nodes);
    const pl     = parseFloat(payloadBytes);
    const cycReq = parseFloat(cycleMsReq);
    const link   = parseFloat(linkMbps);
    const swDel  = parseFloat(switchDelay);
    const proto  = PROTOCOLS[protocol];

    if (!n  || n  <= 0) { setError("Node count must be > 0."); return; }
    if (!pl || pl <= 0) { setError("Payload per node must be > 0 bytes."); return; }
    if (!cycReq || cycReq <= 0) { setError("Requested cycle time must be > 0 ms."); return; }
    if (cycReq < proto.minCycle) { setError(`${proto.name} minimum cycle time is ${proto.minCycle} ms. Your request of ${cycReq} ms is too fast.`); return; }

    const frameBytes      = pl + proto.overhead + 18; // payload + app overhead + Ethernet frame (preamble+SFD+dst+src+type+FCS)
    const frameBits       = frameBytes * 8;
    const txTimeUs        = frameBits / (link * 1000); // µs per frame at link speed (Mbps → bits/µs)
    const totalTxUs       = txTimeUs * n;
    const switchOverheadUs= swDel * (n > 1 ? 1 : 0); // switch latency once per cycle for a ring
    const cycleTimeUs     = totalTxUs + switchOverheadUs;
    const bwMbps          = (frameBytes * 8 * n) / (cycReq * 1000); // bits per cycle / cycle duration in µs → Mbps
    const utilization     = bwMbps / link * 100;
    const cycleMet        = cycleTimeUs / 1000 <= cycReq;
    const maxNodes        = Math.floor(((cycReq * 1000) - switchOverheadUs) / txTimeUs);

    setResult({ frameBytes, frameBits, txTimeUs, totalTxUs, switchOverheadUs, cycleTimeUs, bwMbps, utilization, cycleMet, minCycleMs: proto.minCycle, maxNodes });
  }

  const proto = PROTOCOLS[protocol];

  return (
    <>
      <SiteMeta
        title="Industrial Ethernet Calculator — EtherNet/IP, PROFINET, EtherCAT Cycle Time"
        description="Calculate industrial Ethernet cycle time, bandwidth utilization, and maximum node count for EtherNet/IP, PROFINET, EtherCAT, Modbus TCP, and POWERLINK."
        keywords="industrial Ethernet calculator, EtherNet/IP cycle time, PROFINET bandwidth, EtherCAT, SCADA network, IEC 61158"
        canonical={canonical}
        jsonLd={{ "@context": "https://schema.org", "@type": "SoftwareApplication", "name": "Industrial Ethernet Calculator", "applicationCategory": "Engineering", "url": canonical, "isAccessibleForFree": true }}
      />
      <div className="max-w-3xl mx-auto px-4 py-10 space-y-8">
        <div className="flex items-start gap-4">
          <div className="p-3 rounded-xl bg-sky-400/10 text-sky-400 border border-sky-400/20 shrink-0">
            <Network className="w-6 h-6" />
          </div>
          <div>
            <div className="flex items-center gap-2 flex-wrap mb-1">
              <h1 className="text-2xl font-display font-bold">Industrial Ethernet Calculator</h1>
              <span className="text-[13px] font-mono uppercase tracking-widest border rounded-full px-2 py-0.5 bg-sky-400/10 text-sky-400 border-sky-400/20">Licensed Bundle</span>
            </div>
            <p className="text-muted-foreground text-sm">Cycle time, bandwidth utilization, and maximum node count for EtherNet/IP (ODVA), PROFINET RT/IRT (IEC 61158), EtherCAT, Modbus TCP, and POWERLINK industrial Ethernet protocols.</p>
          </div>
        </div>

        <div className="bg-card border border-border rounded-2xl p-6 space-y-5">
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div className="space-y-1.5">
              <Label>Industrial Ethernet Protocol</Label>
              <Select value={protocol} onValueChange={setProtocol}>
                <SelectTrigger><SelectValue /></SelectTrigger>
                <SelectContent>
                  {Object.entries(PROTOCOLS).map(([k, v]) => (
                    <SelectItem key={k} value={k}>{v.name} — min {v.minCycle} ms</SelectItem>
                  ))}
                </SelectContent>
              </Select>
              <p className="text-xs text-muted-foreground">{proto.standard} · min cycle: {proto.minCycle} ms</p>
            </div>
            <div className="space-y-1.5">
              <Label>Number of Field Nodes / Devices</Label>
              <Input value={nodes} onChange={e => setNodes(e.target.value)} placeholder="e.g. 20" />
            </div>
            <div className="space-y-1.5">
              <Label>Process Data Payload per Node (bytes)</Label>
              <Input value={payloadBytes} onChange={e => setPayload(e.target.value)} placeholder="e.g. 16" />
              <p className="text-xs text-muted-foreground">I/O data per device: typical 8–64 bytes for drives, 4–16 for I/O modules</p>
            </div>
            <div className="space-y-1.5">
              <Label>Required Cycle Time (ms)</Label>
              <Input value={cycleMsReq} onChange={e => setCycleMsReq(e.target.value)} placeholder="e.g. 10 ms" />
              <p className="text-xs text-muted-foreground">Motion: 1–4 ms · Process control: 10–100 ms · Monitoring: &gt;100 ms</p>
            </div>
            <div className="space-y-1.5">
              <Label>Link Speed (Mbps)</Label>
              <Select value={linkMbps} onValueChange={setLinkMbps}>
                <SelectTrigger><SelectValue /></SelectTrigger>
                <SelectContent>
                  <SelectItem value="10">10 Mbps (legacy field devices)</SelectItem>
                  <SelectItem value="100">100 Mbps (Fast Ethernet — standard OT)</SelectItem>
                  <SelectItem value="1000">1000 Mbps (Gigabit — spine/aggregation)</SelectItem>
                </SelectContent>
              </Select>
            </div>
            <div className="space-y-1.5">
              <Label>Managed Switch Port Delay (µs)</Label>
              <Input value={switchDelay} onChange={e => setSwitchDelay(e.target.value)} placeholder="e.g. 10 µs" />
              <p className="text-xs text-muted-foreground">Typical industrial switch store-and-forward: 5–30 µs; cut-through: &lt;5 µs</p>
            </div>
          </div>

          {error && (
            <div className="flex items-center gap-2 text-sm text-red-400 bg-red-400/10 border border-red-400/20 rounded-lg px-3 py-2">
              <AlertTriangle className="w-4 h-4 shrink-0" /> {error}
            </div>
          )}
          <Button onClick={calculate} className="w-full bg-sky-500 hover:bg-sky-400 text-black font-bold">
            Calculate Cycle & Bandwidth
          </Button>
        </div>

        {result && (
          <div className="space-y-4">
            <div className={`p-5 rounded-2xl border text-center ${result.cycleMet ? "bg-emerald-400/10 border-emerald-400/30" : "bg-red-400/10 border-red-400/30"}`}>
              <div className="flex items-center justify-center gap-2 mb-1">
                {result.cycleMet ? <CheckCircle className="w-5 h-5 text-emerald-400" /> : <XCircle className="w-5 h-5 text-red-400" />}
                <span className="text-xs font-mono uppercase tracking-widest text-muted-foreground">
                  {result.cycleMet ? `Cycle requirement met — ${parseFloat(cycleMsReq)} ms achievable` : `Cycle too tight — actual ${result.cycleTimeUs.toFixed(0)} µs > ${parseFloat(cycleMsReq) * 1000} µs`}
                </span>
              </div>
              <p className={`text-5xl font-mono font-bold ${result.cycleMet ? "text-sky-400" : "text-red-400"}`}>{result.cycleTimeUs.toFixed(1)} µs</p>
              <p className="text-sm text-muted-foreground mt-1">Actual network cycle time for {nodes} nodes × {payloadBytes}B payload on {linkMbps} Mbps link</p>
            </div>

            <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
              <Stat label="Frame Size" value={`${result.frameBytes} B`} sub={`${result.frameBits} bits`} />
              <Stat label="Tx Time / Node" value={`${result.txTimeUs.toFixed(2)} µs`} sub="at link speed" />
              <Stat label="Bandwidth Used" value={`${result.bwMbps.toFixed(2)} Mbps`} color={result.utilization < 50 ? "text-emerald-400" : result.utilization < 70 ? "text-yellow-400" : "text-red-400"} />
              <Stat label="Max Nodes @ Cycle" value={`${result.maxNodes}`} sub={`at ${parseFloat(cycleMsReq)} ms`} color="text-sky-400" />
            </div>

            <div className="bg-card border border-border rounded-2xl p-5 space-y-2">
              <p className="text-xs font-mono text-muted-foreground uppercase tracking-widest border-b border-border pb-2">Cycle Time Budget</p>
              {[
                { label: `Frame transmission (${nodes} nodes)`,   value: `${result.totalTxUs.toFixed(1)} µs`,      note: `${nodes} × ${result.txTimeUs.toFixed(2)} µs per frame` },
                { label: "Switch propagation delay",              value: `${result.switchOverheadUs.toFixed(1)} µs`, note: `${switchDelay} µs (store-and-forward)` },
                { label: "Total cycle time",                      value: `${result.cycleTimeUs.toFixed(1)} µs`,     note: `= ${(result.cycleTimeUs / 1000).toFixed(3)} ms` },
                { label: "Requested cycle time",                  value: `${parseFloat(cycleMsReq) * 1000} µs`,    note: `= ${parseFloat(cycleMsReq)} ms` },
                { label: "Protocol minimum cycle",                value: `${proto.minCycle * 1000} µs`,            note: `${proto.name}` },
                { label: "Link utilization",                      value: `${result.utilization.toFixed(2)}%`,      note: `${result.bwMbps.toFixed(3)} Mbps of ${linkMbps} Mbps link` },
              ].map(r => (
                <div key={r.label} className="flex justify-between items-start text-xs py-1.5 border-b border-border/40 last:border-0 gap-4">
                  <div><p className="font-semibold text-foreground">{r.label}</p><p className="text-muted-foreground/70">{r.note}</p></div>
                  <span className="font-mono font-bold text-sm shrink-0">{r.value}</span>
                </div>
              ))}
            </div>

            <div className="p-4 bg-sky-400/5 border border-sky-400/20 rounded-xl text-xs text-muted-foreground">
              <p className="font-semibold text-sky-400 text-[13px] uppercase tracking-widest mb-1">Standard Reference</p>
              <p>EtherNet/IP per ODVA Vol. 2 — RPI (Requested Packet Interval) sets connection update rate. PROFINET RT per IEC 61158-6-10; IRT (Isochronous Real-Time) achieves &lt;1 ms via time-slot scheduling. EtherCAT per IEC 61158-3-12 uses on-the-fly frame processing for sub-100 µs cycle times. Recommended OT network utilization: ≤ 50% to maintain determinism under burst traffic and RSTP reconvergence events.</p>
            </div>
            <SaveToProject
              tool="industrial-ethernet"
              toolLabel="Industrial Ethernet Cycle Time"
              inputs={{ protocol, nodes, payloadBytes, cycleMsReq, linkMbps, switchDelay }}
              outputs={{ cycleTime_us: +result.cycleTimeUs.toFixed(1), utilization_pct: +result.utilization.toFixed(2), cycleMet: result.cycleMet, maxNodes: result.maxNodes }}
              resultSummary={`${nodes} nodes · ${(result.cycleTimeUs/1000).toFixed(2)} ms cycle · ${result.cycleMet ? "PASS" : "FAIL"}`}
            />
          </div>
        )}
      </div>
    </>
  );
}
