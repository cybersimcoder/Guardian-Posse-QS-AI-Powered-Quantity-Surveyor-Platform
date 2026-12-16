import { useState, useMemo } from "react";
import SiteMeta from "@/components/SiteMeta";
import { Network, Plus, Trash2, ArrowRight, Info } from "lucide-react";

interface SubnetReq { id: number; name: string; hosts: string }

function ipToInt(ip: string): number {
  return ip.split(".").reduce((acc, oct) => (acc << 8) | parseInt(oct), 0) >>> 0;
}
function intToIp(n: number): string {
  return [(n >>> 24) & 0xff, (n >>> 16) & 0xff, (n >>> 8) & 0xff, n & 0xff].join(".");
}
function prefixToMask(p: number): string {
  const mask = p === 0 ? 0 : (0xffffffff << (32 - p)) >>> 0;
  return intToIp(mask);
}
function hostsForPrefix(p: number): number {
  return p >= 31 ? (32 - p === 1 ? 0 : 2) : Math.pow(2, 32 - p) - 2;
}
function prefixForHosts(h: number): number {
  if (h <= 0) return 32;
  const bits = Math.ceil(Math.log2(h + 2));
  return Math.max(0, 32 - bits);
}

let _id = 1;
const newReq = (name = "", hosts = ""): SubnetReq => ({ id: _id++, name, hosts });

export default function VLSMPlanner() {
  const [major, setMajor] = useState("192.168.1.0/24");
  const [reqs, setReqs] = useState<SubnetReq[]>([
    newReq("Management VLAN", "14"),
    newReq("Servers", "30"),
    newReq("Workstations", "100"),
    newReq("DMZ", "6"),
    newReq("Guest Wi-Fi", "50"),
  ]);

  const addReq = () => setReqs(r => [...r, newReq()]);
  const removeReq = (id: number) => setReqs(r => r.filter(x => x.id !== id));
  const updateReq = (id: number, field: keyof SubnetReq, val: string) =>
    setReqs(r => r.map(x => x.id === id ? { ...x, [field]: val } : x));

  const result = useMemo(() => {
    const [ipStr, prefixStr] = major.split("/");
    const majorPrefix = parseInt(prefixStr ?? "24");
    let ipInt: number;
    try { ipInt = ipToInt(ipStr ?? "0.0.0.0"); } catch { return null; }
    if (isNaN(majorPrefix) || majorPrefix < 0 || majorPrefix > 30) return null;

    const majorSize = Math.pow(2, 32 - majorPrefix);
    const majorNetInt = (ipInt >>> (32 - majorPrefix)) << (32 - majorPrefix);
    const majorBroadcast = (majorNetInt + majorSize - 1) >>> 0;
    const totalHosts = hostsForPrefix(majorPrefix);

    const sorted = [...reqs]
      .map(r => ({ ...r, hostsNum: parseInt(r.hosts) || 0 }))
      .filter(r => r.hostsNum > 0)
      .sort((a, b) => b.hostsNum - a.hostsNum);

    let nextAddr = majorNetInt;
    const allocations: { name: string; hosts: number; prefix: number; network: string; mask: string; broadcast: string; first: string; last: string; usable: number }[] = [];
    let overflow = false;

    for (const r of sorted) {
      const prefix = prefixForHosts(r.hostsNum);
      const subnetSize = Math.pow(2, 32 - prefix);
      const boundary = subnetSize;
      const aligned = (Math.ceil(nextAddr / boundary) * boundary) >>> 0;
      const netInt = aligned;
      const broadcastInt = (netInt + subnetSize - 1) >>> 0;

      if (broadcastInt > majorBroadcast) { overflow = true; break; }

      allocations.push({
        name: r.name || `Subnet`,
        hosts: r.hostsNum,
        prefix,
        network: intToIp(netInt),
        mask: prefixToMask(prefix),
        broadcast: intToIp(broadcastInt),
        first: intToIp(netInt + 1),
        last: intToIp(broadcastInt - 1),
        usable: hostsForPrefix(prefix),
      });
      nextAddr = (broadcastInt + 1) >>> 0;
    }

    const usedAddrs = allocations.reduce((s, a) => s + Math.pow(2, 32 - a.prefix), 0);
    const remaining = majorSize - usedAddrs;
    const efficiency = Math.round((usedAddrs / majorSize) * 100);

    return { allocations, overflow, totalHosts, remaining, efficiency, majorNet: intToIp(majorNetInt), majorBroadcast: intToIp(majorBroadcast), majorPrefix, majorSize };
  }, [major, reqs]);

  return (
    <div className="min-h-screen bg-background text-foreground">
      <SiteMeta
        title="VLSM Subnet Planner — Variable Length Subnet Mask Calculator | Kojie Tools"
        description="Design a VLSM addressing scheme for any IPv4 network. Enter host requirements per subnet — get optimally-allocated subnets, address ranges, masks, and efficiency score. Part of the commercially licensed calculator bundle."
        keywords="vlsm calculator, variable length subnet mask calculator, subnet planning tool, network addressing, ipv4 subnetting, cidr calculator, network design tool, vlsm subnetting"
      />
      <div className="max-w-4xl mx-auto px-4 py-10 space-y-8">
        <div>
          <div className="flex items-center gap-3 mb-2">
            <div className="p-2 rounded-xl bg-violet-500/10 border border-violet-500/20">
              <Network className="w-6 h-6 text-violet-400" />
            </div>
            <div>
              <h1 className="text-2xl font-bold text-foreground">VLSM Subnet Planner</h1>
              <p className="text-sm text-muted-foreground">Variable Length Subnet Mask — optimal IPv4 address allocation</p>
            </div>
          </div>
          <div className="bg-card border border-violet-500/15 rounded-xl p-3 flex gap-2 text-xs text-muted-foreground mt-3">
            <Info className="w-3.5 h-3.5 text-violet-400 shrink-0 mt-0.5" />
            <span>VLSM allocates the smallest subnet that fits each requirement, sorted largest-first to minimize waste. Subnets are aligned to power-of-2 boundaries as required by RFC 950.</span>
          </div>
        </div>

        <div className="bg-card border border-border rounded-xl p-5 space-y-4">
          <div>
            <label className="text-xs font-mono text-muted-foreground uppercase tracking-wider block mb-1">Major Network (CIDR)</label>
            <input
              value={major}
              onChange={e => setMajor(e.target.value)}
              className="w-full bg-background border border-border rounded-lg px-3 py-2 text-sm font-mono text-foreground focus:border-violet-500 focus:outline-none"
              placeholder="192.168.1.0/24"
            />
          </div>
          <div>
            <div className="flex items-center justify-between mb-2">
              <label className="text-xs font-mono text-muted-foreground uppercase tracking-wider">Subnet Requirements</label>
              <button onClick={addReq} className="flex items-center gap-1 text-xs text-violet-400 hover:text-violet-300 font-mono">
                <Plus className="w-3 h-3" /> Add subnet
              </button>
            </div>
            <div className="space-y-2">
              {reqs.map(r => (
                <div key={r.id} className="flex gap-2">
                  <input value={r.name} onChange={e => updateReq(r.id, "name", e.target.value)}
                    className="flex-1 bg-background border border-border rounded-lg px-3 py-2 text-sm text-foreground focus:border-violet-500 focus:outline-none"
                    placeholder="Subnet name / VLAN label" />
                  <input value={r.hosts} onChange={e => updateReq(r.id, "hosts", e.target.value)}
                    type="number" min="1" max="16777214"
                    className="w-28 bg-background border border-border rounded-lg px-3 py-2 text-sm font-mono text-foreground focus:border-violet-500 focus:outline-none"
                    placeholder="Hosts" />
                  <button onClick={() => removeReq(r.id)} className="text-muted-foreground hover:text-red-400 px-2">
                    <Trash2 className="w-4 h-4" />
                  </button>
                </div>
              ))}
            </div>
          </div>
        </div>

        {result && (
          <div className="space-y-4">
            <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
              {[
                { label: "Major Network", value: `${result.majorNet}/${result.majorPrefix}` },
                { label: "Total Addresses", value: result.majorSize.toLocaleString() },
                { label: "Remaining Free", value: result.remaining.toLocaleString() },
                { label: "Efficiency", value: `${result.efficiency}%`, color: result.efficiency > 80 ? "text-green-400" : result.efficiency > 60 ? "text-yellow-400" : "text-red-400" },
              ].map(k => (
                <div key={k.label} className="bg-card border border-border rounded-xl p-3">
                  <p className="text-[13px] font-mono text-muted-foreground uppercase tracking-wider mb-1">{k.label}</p>
                  <p className={`text-lg font-mono font-bold ${k.color ?? "text-foreground"}`}>{k.value}</p>
                </div>
              ))}
            </div>

            {result.overflow && (
              <div className="bg-red-500/10 border border-red-500/30 rounded-xl p-3 text-sm text-red-400 flex items-center gap-2">
                <Info className="w-4 h-4 shrink-0" /> Address space exhausted — reduce host counts or use a larger major network prefix.
              </div>
            )}

            <div className="bg-card border border-border rounded-xl overflow-hidden">
              <div className="px-4 py-2.5 border-b border-border bg-background/50">
                <p className="text-xs font-mono font-bold text-muted-foreground uppercase tracking-wider">Allocated Subnets (largest-first VLSM order)</p>
              </div>
              <div className="divide-y divide-border/50">
                {result.allocations.map((a, i) => (
                  <div key={i} className="px-4 py-3 flex flex-wrap items-start gap-x-6 gap-y-1">
                    <div className="min-w-[140px]">
                      <p className="text-sm font-semibold text-foreground">{a.name}</p>
                      <p className="text-xs text-muted-foreground">{a.hosts} hosts req · /{a.prefix} ({a.usable} usable)</p>
                    </div>
                    <div className="font-mono text-sm">
                      <span className="text-violet-400">{a.network}/{a.prefix}</span>
                      <span className="text-muted-foreground mx-2">mask</span>
                      <span className="text-foreground/70">{a.mask}</span>
                    </div>
                    <div className="font-mono text-xs text-muted-foreground flex items-center gap-1">
                      <span>{a.first}</span>
                      <ArrowRight className="w-3 h-3" />
                      <span>{a.last}</span>
                      <span className="ml-2 text-foreground/40">bcast {a.broadcast}</span>
                    </div>
                  </div>
                ))}
              </div>
            </div>

            <div className="bg-card border border-border rounded-xl p-4 text-xs text-muted-foreground space-y-1">
              <p className="font-semibold text-foreground/70 text-sm mb-2">How to read this</p>
              <p>Each subnet is the smallest /<em>prefix</em> that provides enough usable host addresses (2<sup>n</sup> − 2). Subnets are allocated sequentially within {result.majorNet}/{result.majorPrefix}, aligned to their natural power-of-2 boundary. The remaining {result.remaining.toLocaleString()} addresses ({100 - result.efficiency}% of the space) can be used for future subnets or left as unallocated space.</p>
            </div>
          </div>
        )}
      </div>
    </div>
  );
}
