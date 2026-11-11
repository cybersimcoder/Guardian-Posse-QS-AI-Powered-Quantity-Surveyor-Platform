import { useState } from "react";
import SiteMeta from "@/components/SiteMeta";
import SaveToProject from "@/components/SaveToProject";
import { Label } from "@/components/ui/label";
import { Input } from "@/components/ui/input";
import { Button } from "@/components/ui/button";
import { AlertTriangle, Wifi } from "lucide-react";

const BASE = import.meta.env.BASE_URL;
const canonical = `https://kojie.works${BASE}scada-tag-bandwidth`;

function Stat({ label, value, sub, color }: { label: string; value: string; sub?: string; color?: string }) {
  return (
    <div className="p-4 bg-card border border-border rounded-xl text-center">
      <p className={`text-2xl font-mono font-bold ${color ?? "text-foreground"}`}>{value}</p>
      {sub && <p className="text-xs text-muted-foreground font-mono mt-0.5">{sub}</p>}
      <p className="text-xs text-muted-foreground mt-1 leading-tight">{label}</p>
    </div>
  );
}

// Protocol overhead: IP(20) + TCP(20) + application header
const PROTOCOL_OVERHEAD: Record<string, { appHeader: number; name: string }> = {
  "modbus_tcp":  { appHeader: 6,  name: "Modbus TCP (MBAP header = 6 bytes)" },
  "opc_ua":      { appHeader: 64, name: "OPC-UA Binary (typical publish message)" },
  "dnp3":        { appHeader: 10, name: "DNP3 over TCP (data link + transport + app headers)" },
  "ethernetip":  { appHeader: 28, name: "EtherNet/IP (encapsulation + CPF headers)" },
  "s7":          { appHeader: 16, name: "S7 Communication (Siemens proprietary)" },
};

export default function SCADATagBandwidth() {
  const [protocol,    setProtocol]    = useState("modbus_tcp");
  const [tagCount,    setTagCount]    = useState("200");
  const [tagsPerMsg,  setTagsPerMsg]  = useState("20");
  const [bytesPerTag, setBytesPerTag] = useState("4");
  const [updateRateMs,setUpdateRate]  = useState("1000");
  const [linkSpeed,   setLinkSpeed]   = useState("100");

  type Result = {
    msgsPerSec: number; payloadPerMsg: number; totalPerMsg: number;
    bwKbps: number; bwMbps: number; utilization: number; linkOk: boolean;
    tagsPerUpdate: number; actualUpdateMs: number; maxTagsAtRate: number;
  };
  const [result, setResult] = useState<null | Result>(null);
  const [error,  setError]  = useState("");

  function calculate() {
    setError(""); setResult(null);
    const tags   = parseInt(tagCount);
    const tpm    = parseInt(tagsPerMsg);
    const bpt    = parseFloat(bytesPerTag);
    const rateMs = parseFloat(updateRateMs);
    const speed  = parseFloat(linkSpeed);

    if (!tags || tags <= 0)  { setError("Tag count must be > 0."); return; }
    if (!tpm  || tpm  <= 0)  { setError("Tags per message must be > 0."); return; }
    if (!bpt  || bpt  <= 0)  { setError("Bytes per tag must be > 0."); return; }
    if (!rateMs||rateMs<= 0) { setError("Update rate must be > 0 ms."); return; }
    if (!speed|| speed <= 0) { setError("Link speed must be > 0 Mbps."); return; }

    const proto = PROTOCOL_OVERHEAD[protocol];
    const msgsToUpdate = Math.ceil(tags / tpm);
    const msgsPerSec   = msgsToUpdate / (rateMs / 1000);
    const payloadPerMsg = tpm * bpt;
    const ipTcpOverhead = 40; // IP + TCP headers
    const totalPerMsg   = payloadPerMsg + proto.appHeader + ipTcpOverhead;
    const bwBps         = msgsPerSec * totalPerMsg * 8;
    const bwKbps        = bwBps / 1000;
    const bwMbps        = bwBps / 1_000_000;
    const linkBps       = speed * 1_000_000;
    const utilization   = (bwBps / linkBps) * 100;
    const maxTagsAtRate = Math.floor((linkBps * 0.7 / 8) / (totalPerMsg * (1000 / rateMs)) * tpm);

    setResult({ msgsPerSec, payloadPerMsg, totalPerMsg, bwKbps, bwMbps, utilization, linkOk: utilization < 70, tagsPerUpdate: msgsToUpdate, actualUpdateMs: rateMs, maxTagsAtRate });
  }

  return (
    <>
      <SiteMeta
        title="SCADA Tag Bandwidth Calculator — OPC-UA, Modbus TCP, DNP3, EtherNet/IP"
        description="Calculate SCADA network bandwidth from tag count, update rate, and protocol overhead. Supports OPC-UA, Modbus TCP, DNP3, EtherNet/IP, and S7. Licensed SCADA network planning tool."
        keywords="SCADA bandwidth calculator, OPC-UA bandwidth, Modbus TCP bandwidth, tag update rate, SCADA network design, industrial Ethernet"
        canonical={canonical}
        jsonLd={{ "@context": "https://schema.org", "@type": "SoftwareApplication", "name": "SCADA Tag Bandwidth Calculator", "applicationCategory": "Engineering", "url": canonical, "isAccessibleForFree": true }}
      />
      <div className="max-w-3xl mx-auto px-4 py-10 space-y-8">
        <div className="flex items-start gap-4">
          <div className="p-3 rounded-xl bg-sky-400/10 text-sky-400 border border-sky-400/20 shrink-0">
            <Wifi className="w-6 h-6" />
          </div>
          <div>
            <div className="flex items-center gap-2 flex-wrap mb-1">
              <h1 className="text-2xl font-display font-bold">SCADA Tag Bandwidth Calculator</h1>
              <span className="text-[13px] font-mono uppercase tracking-widest border rounded-full px-2 py-0.5 bg-sky-400/10 text-sky-400 border-sky-400/20">Licensed Bundle</span>
            </div>
            <p className="text-muted-foreground text-sm">Estimates SCADA network bandwidth from tag count, update rate, bytes per tag, and protocol overhead for OPC-UA, Modbus TCP, DNP3, EtherNet/IP, and S7. Used to size OT network links and verify update rate feasibility.</p>
          </div>
        </div>

        <div className="bg-card border border-border rounded-2xl p-6 space-y-5">
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div className="space-y-1.5">
              <Label>SCADA Protocol</Label>
              <select value={protocol} onChange={e => setProtocol(e.target.value)}
                className="w-full h-9 rounded-lg border border-input bg-background px-3 text-sm">
                {Object.entries(PROTOCOL_OVERHEAD).map(([k, v]) => (
                  <option key={k} value={k}>{v.name}</option>
                ))}
              </select>
            </div>
            <div className="space-y-1.5">
              <Label>Total Tag Count</Label>
              <Input value={tagCount} onChange={e => setTagCount(e.target.value)} placeholder="e.g. 200" />
              <p className="text-xs text-muted-foreground">Total number of process variables / data points</p>
            </div>
            <div className="space-y-1.5">
              <Label>Tags per Message / Request</Label>
              <Input value={tagsPerMsg} onChange={e => setTagsPerMsg(e.target.value)} placeholder="e.g. 20 (Modbus: max 125 regs)" />
              <p className="text-xs text-muted-foreground">Modbus TCP: max 125 holding registers per request</p>
            </div>
            <div className="space-y-1.5">
              <Label>Bytes per Tag (data payload)</Label>
              <Input value={bytesPerTag} onChange={e => setBytesPerTag(e.target.value)} placeholder="e.g. 4 (float32 / INT32)" />
              <p className="text-xs text-muted-foreground">2 bytes = INT16 Modbus register · 4 bytes = FLOAT/DINT · 8 bytes = DOUBLE</p>
            </div>
            <div className="space-y-1.5">
              <Label>Target Update Rate (ms / complete scan)</Label>
              <Input value={updateRateMs} onChange={e => setUpdateRate(e.target.value)} placeholder="e.g. 1000 ms (1 Hz scan)" />
            </div>
            <div className="space-y-1.5">
              <Label>Network Link Speed (Mbps)</Label>
              <Input value={linkSpeed} onChange={e => setLinkSpeed(e.target.value)} placeholder="e.g. 100" />
              <p className="text-xs text-muted-foreground">OT networks: 10 or 100 Mbps · modern plant: 1000 Mbps</p>
            </div>
          </div>

          {error && (
            <div className="flex items-center gap-2 text-sm text-red-400 bg-red-400/10 border border-red-400/20 rounded-lg px-3 py-2">
              <AlertTriangle className="w-4 h-4 shrink-0" /> {error}
            </div>
          )}
          <Button onClick={calculate} className="w-full bg-sky-500 hover:bg-sky-400 text-black font-bold">
            Calculate Bandwidth
          </Button>
        </div>

        {result && (
          <div className="space-y-4">
            <div className={`p-5 rounded-2xl border text-center ${result.linkOk ? "bg-emerald-400/10 border-emerald-400/30" : "bg-red-400/10 border-red-400/30"}`}>
              <p className="text-xs font-mono uppercase tracking-widest text-muted-foreground mb-1">
                {result.linkOk ? `Link utilization OK — ${parseFloat(linkSpeed)} Mbps link` : "High utilization — reduce tags, increase link speed, or slow update rate"}
              </p>
              <p className={`text-5xl font-mono font-bold ${result.linkOk ? "text-sky-400" : "text-red-400"}`}>{result.bwMbps.toFixed(3)} Mbps</p>
              <p className="text-sm text-muted-foreground mt-1">{result.utilization.toFixed(2)}% of {parseFloat(linkSpeed)} Mbps link · {result.bwKbps.toFixed(1)} kbps</p>
            </div>

            <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
              <Stat label="Messages / sec" value={result.msgsPerSec.toFixed(1)} sub={`${result.tagsPerUpdate} msgs per scan`} />
              <Stat label="Bytes / message" value={`${result.totalPerMsg}`} sub={`${result.payloadPerMsg}B payload + ${result.totalPerMsg - result.payloadPerMsg}B overhead`} />
              <Stat label="Link Utilization" value={`${result.utilization.toFixed(2)}%`} color={result.utilization < 30 ? "text-emerald-400" : result.utilization < 70 ? "text-yellow-400" : "text-red-400"} />
              <Stat label="Max Tags @ 70% util." value={`${result.maxTagsAtRate}`} sub={`at ${parseFloat(updateRateMs)} ms rate`} color="text-sky-400" />
            </div>

            <div className="bg-card border border-border rounded-2xl p-5 space-y-2">
              <p className="text-xs font-mono text-muted-foreground uppercase tracking-widest border-b border-border pb-2">Bandwidth at Different Update Rates</p>
              {[100, 250, 500, 1000, 2000, 5000].map(rMs => {
                const proto = PROTOCOL_OVERHEAD[protocol];
                const msgsPerScanR = Math.ceil(parseInt(tagCount) / parseInt(tagsPerMsg));
                const bwR = (msgsPerScanR / (rMs / 1000)) * result.totalPerMsg * 8 / 1_000_000;
                const utilR = bwR / parseFloat(linkSpeed) * 100;
                return (
                  <div key={rMs} className={`flex justify-between text-xs py-0.5 border-b border-border/30 last:border-0 ${rMs === parseFloat(updateRateMs) ? "text-sky-400 font-semibold" : "text-muted-foreground"}`}>
                    <span>{rMs} ms ({(1000/rMs).toFixed(1)} Hz)</span>
                    <span className="font-mono">{bwR.toFixed(3)} Mbps</span>
                    <span className={`font-mono ${utilR < 30 ? "text-emerald-400" : utilR < 70 ? "text-yellow-400" : "text-red-400"}`}>{utilR.toFixed(2)}%</span>
                  </div>
                );
              })}
            </div>

            <div className="p-4 bg-sky-400/5 border border-sky-400/20 rounded-xl text-xs text-muted-foreground">
              <p className="font-semibold text-sky-400 text-[13px] uppercase tracking-widest mb-1">Standard Reference</p>
              <p>Protocol overhead: IP header 20 bytes + TCP header 20 bytes + application layer per protocol. OPC-UA Part 14 (PubSub) reduces overhead vs. client-server model. ISA-99 / IEC 62443 recommends OT network utilization ≤ 30% to maintain determinism and accommodate burst traffic. Layer 2 Industrial Ethernet switches must be managed with VLAN segmentation between OT and IT zones.</p>
            </div>
            <SaveToProject
              tool="scada-tag-bandwidth"
              toolLabel="SCADA Tag Bandwidth Calculator"
              inputs={{ protocol, tagCount, tagsPerMsg, bytesPerTag, updateRateMs, linkSpeed }}
              outputs={{ bwMbps: +result.bwMbps.toFixed(3), utilization_pct: +result.utilization.toFixed(2), linkOk: result.linkOk, msgsPerSec: +result.msgsPerSec.toFixed(1) }}
              resultSummary={`${tagCount} tags · ${result.bwMbps.toFixed(2)} Mbps · ${result.utilization.toFixed(1)}% utilization`}
            />
          </div>
        )}
      </div>
    </>
  );
}
