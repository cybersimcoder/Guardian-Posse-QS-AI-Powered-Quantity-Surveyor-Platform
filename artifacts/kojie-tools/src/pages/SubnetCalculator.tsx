import { useState, useMemo } from "react";
import { Network, Info, ChevronDown, ChevronUp } from "lucide-react";
import SiteMeta from "@/components/SiteMeta";
import { useCalcParams } from "@/lib/useCalcParams";

const BASE_URL = import.meta.env.BASE_URL?.replace(/\/$/, "") ?? "";

function ipToInt(ip: string): number | null {
  const parts = ip.split(".").map(Number);
  if (parts.length !== 4 || parts.some(p => isNaN(p) || p < 0 || p > 255)) return null;
  return (parts[0] << 24) | (parts[1] << 16) | (parts[2] << 8) | parts[3];
}

function intToIp(n: number): string {
  return [
    (n >>> 24) & 255,
    (n >>> 16) & 255,
    (n >>> 8) & 255,
    n & 255,
  ].join(".");
}

export default function SubnetCalculator() {
  const [ip, setIp] = useCalcParams("ip", "192.168.1.100");
  const [cidr, setCidr] = useCalcParams("cidr", "24");
  const [showRef, setShowRef] = useState(false);

  const r = useMemo(() => {
    const ipInt = ipToInt(ip);
    const prefix = parseInt(cidr);
    if (ipInt === null || isNaN(prefix) || prefix < 0 || prefix > 32) return null;
    const mask = prefix === 0 ? 0 : (0xffffffff << (32 - prefix)) >>> 0;
    const network = (ipInt & mask) >>> 0;
    const broadcast = (network | ~mask) >>> 0;
    const firstHost = prefix < 31 ? network + 1 : network;
    const lastHost = prefix < 31 ? broadcast - 1 : broadcast;
    const hostCount = prefix >= 31 ? Math.pow(2, 32 - prefix) : Math.max(0, broadcast - network - 1);
    const classes = [
      { name: "A", range: "1–126", def: "/8" },
      { name: "B", range: "128–191", def: "/16" },
      { name: "C", range: "192–223", def: "/24" },
    ];
    const octet1 = (ipInt >>> 24) & 255;
    const cls = octet1 >= 1 && octet1 <= 126 ? "A" : octet1 >= 128 && octet1 <= 191 ? "B" : octet1 >= 192 && octet1 <= 223 ? "C" : octet1 >= 224 ? "D/E" : "—";
    const binaryIp = [
      ((ipInt >>> 24) & 255).toString(2).padStart(8, "0"),
      ((ipInt >>> 16) & 255).toString(2).padStart(8, "0"),
      ((ipInt >>> 8) & 255).toString(2).padStart(8, "0"),
      (ipInt & 255).toString(2).padStart(8, "0"),
    ].join(".");
    return { mask: intToIp(mask), network: intToIp(network), broadcast: intToIp(broadcast), firstHost: intToIp(firstHost), lastHost: intToIp(lastHost), hostCount, cls, binaryIp, prefix };
  }, [ip, cidr]);

  return (
    <>
      <SiteMeta
        title="IP Subnet / CIDR Calculator | Network Address, Host Range, Broadcast — Kojie Tools"
        description="Calculate network address, subnet mask, broadcast address, first/last host IP, and usable host count from any IP address and CIDR prefix notation (/8 through /32)."
        canonical={`https://kojie.works${BASE_URL}/subnet-calculator`}
      />
      <div className="max-w-3xl mx-auto px-4 py-10 space-y-6">
        <div>
          <p className="text-xs font-mono uppercase tracking-widest text-primary mb-1">Computer Engineering</p>
          <h1 className="text-3xl font-display font-bold text-foreground">IP Subnet / CIDR Calculator</h1>
          <p className="text-muted-foreground mt-2">Network address, broadcast, host range, and usable hosts from any IPv4 address and CIDR prefix length.</p>
        </div>

        <div className="rounded-2xl border border-border bg-card p-6 space-y-4">
          <p className="text-xs font-mono uppercase tracking-widest text-muted-foreground">Network Inputs</p>
          <div className="grid grid-cols-2 gap-4">
            <div>
              <label className="text-sm font-semibold text-foreground">IP Address</label>
              <p className="text-xs text-muted-foreground mb-1">Any host IP on the network (e.g. 192.168.1.100)</p>
              <input type="text" value={ip} onChange={e => setIp(e.target.value)} placeholder="192.168.1.100" className="w-full rounded-xl border border-border bg-background px-3 py-2 text-sm font-mono" />
            </div>
            <div>
              <label className="text-sm font-semibold text-foreground">CIDR Prefix Length</label>
              <p className="text-xs text-muted-foreground mb-1">8–32 (e.g. /24 = 255.255.255.0)</p>
              <div className="flex items-center gap-2">
                <span className="text-sm text-muted-foreground font-mono">/</span>
                <input type="number" min="0" max="32" value={cidr} onChange={e => setCidr(e.target.value)} className="flex-1 rounded-xl border border-border bg-background px-3 py-2 text-sm font-mono" />
              </div>
            </div>
          </div>
        </div>

        {r && (
          <div className="space-y-4">
            <div className="rounded-2xl border border-border bg-card p-6 space-y-4">
              <p className="text-xs font-mono uppercase tracking-widest text-muted-foreground">Subnet Results</p>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                {[
                  { label: "Subnet Mask", value: r.mask },
                  { label: "Network Address", value: r.network },
                  { label: "Broadcast Address", value: r.broadcast },
                  { label: "First Usable Host", value: r.firstHost },
                  { label: "Last Usable Host", value: r.lastHost },
                  { label: "Usable Host Count", value: r.hostCount.toLocaleString() },
                  { label: "IP Class", value: `Class ${r.cls}` },
                  { label: "CIDR Notation", value: `${r.network}/${r.prefix}` },
                ].map(({ label, value }) => (
                  <div key={label} className="flex items-center justify-between px-4 py-3 rounded-xl border border-border bg-background">
                    <span className="text-xs text-muted-foreground">{label}</span>
                    <span className="text-sm font-bold text-primary font-mono">{value}</span>
                  </div>
                ))}
              </div>
            </div>
            <div className="rounded-2xl border border-border bg-card p-5">
              <p className="text-xs font-mono uppercase tracking-widest text-muted-foreground mb-2">Binary Representation</p>
              <p className="text-xs font-mono text-muted-foreground break-all">{r.binaryIp}</p>
            </div>
          </div>
        )}

        <div className="rounded-2xl border border-border bg-card overflow-hidden">
          <button onClick={() => setShowRef(v => !v)} className="w-full flex items-center justify-between px-6 py-4 text-sm font-semibold text-muted-foreground hover:text-foreground transition-colors">
            <span className="flex items-center gap-2"><Info className="w-4 h-4" /> Subnetting Reference</span>
            {showRef ? <ChevronUp className="w-4 h-4" /> : <ChevronDown className="w-4 h-4" />}
          </button>
          {showRef && (
            <div className="px-6 pb-6 pt-4 border-t border-border text-sm text-muted-foreground space-y-3">
              <p>Common CIDR blocks: /8 = Class A (16.7M hosts), /16 = Class B (65,534 hosts), /24 = Class C (254 hosts), /30 = point-to-point (2 hosts), /32 = single host.</p>
              <p>Private ranges (RFC 1918): 10.0.0.0/8, 172.16.0.0/12, 192.168.0.0/16. APIPA: 169.254.0.0/16. Loopback: 127.0.0.0/8.</p>
              <p>VLSM (Variable Length Subnet Masking): subnet a network into multiple sizes. Start with the largest subnet requirement and work down to avoid waste.</p>
            </div>
          )}
        </div>
      </div>
    </>
  );
}
