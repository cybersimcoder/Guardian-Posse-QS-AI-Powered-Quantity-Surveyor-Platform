import { useState, useMemo } from "react";
import SiteMeta from "@/components/SiteMeta";
import { Network, Info, AlertTriangle, CheckCircle, XCircle } from "lucide-react";

interface IPClass {
  label: string; range: string; rfc: string; color: string;
  firewall: string; routeable: boolean; desc: string;
}

function ipToNum(ip: string): number | null {
  const parts = ip.split(".");
  if (parts.length !== 4) return null;
  const nums = parts.map(Number);
  if (nums.some(n => isNaN(n) || n < 0 || n > 255)) return null;
  return ((nums[0] << 24) | (nums[1] << 16) | (nums[2] << 8) | nums[3]) >>> 0;
}

function cidrToRange(cidr: string): { start: number; end: number } | null {
  const [ip, prefix] = cidr.split("/");
  const n = ipToNum(ip);
  if (n === null) return null;
  const bits = parseInt(prefix);
  if (isNaN(bits) || bits < 0 || bits > 32) return null;
  const mask = bits === 0 ? 0 : (~0 << (32 - bits)) >>> 0;
  const start = (n & mask) >>> 0;
  const end = (start | (~mask >>> 0)) >>> 0;
  return { start, end };
}

function inRange(ip: number, cidr: string): boolean {
  const r = cidrToRange(cidr);
  if (!r) return false;
  return ip >= r.start && ip <= r.end;
}

function numToIp(n: number): string {
  return [(n >>> 24) & 255, (n >>> 16) & 255, (n >>> 8) & 255, n & 255].join(".");
}

function toBinary(n: number): string {
  return n.toString(2).padStart(32, "0").replace(/(.{8})/g, "$1 ").trim();
}

const CLASSES: Array<{ cidr: string; info: IPClass }> = [
  { cidr: "10.0.0.0/8",      info: { label: "Private (Class A)",  range: "10.0.0.0 – 10.255.255.255",     rfc: "RFC 1918",  color: "text-blue-400",     routeable: false, firewall: "Block at internet edge — never route to internet", desc: "RFC 1918 private network range. 16,777,216 addresses. Used for internal corporate networks, data centers, and Kubernetes pod networks." } },
  { cidr: "172.16.0.0/12",   info: { label: "Private (Class B)",  range: "172.16.0.0 – 172.31.255.255",   rfc: "RFC 1918",  color: "text-blue-400",     routeable: false, firewall: "Block at internet edge — never route to internet", desc: "RFC 1918 private range. 1,048,576 addresses. Common for Docker bridge networks (172.17.0.0/16) and enterprise subnets." } },
  { cidr: "192.168.0.0/16",  info: { label: "Private (Class C)",  range: "192.168.0.0 – 192.168.255.255", rfc: "RFC 1918",  color: "text-blue-400",     routeable: false, firewall: "Block at internet edge — never route to internet", desc: "RFC 1918 private range. 65,536 addresses. Most common for home routers and small office networks." } },
  { cidr: "127.0.0.0/8",     info: { label: "Loopback",           range: "127.0.0.0 – 127.255.255.255",   rfc: "RFC 5735",  color: "text-violet-400",   routeable: false, firewall: "Block everywhere — should never appear on any network interface", desc: "Loopback range. 127.0.0.1 is the standard loopback address (localhost). Packets to this range are handled entirely within the OS network stack." } },
  { cidr: "169.254.0.0/16",  info: { label: "Link-Local / APIPA", range: "169.254.0.0 – 169.254.255.255", rfc: "RFC 3927",  color: "text-yellow-400",   routeable: false, firewall: "Block at all router interfaces — indicates DHCP failure", desc: "APIPA (Automatic Private IP Addressing) — assigned by Windows/macOS when DHCP fails. A device with a 169.254.x.x address cannot reach the internet or other subnets. Indicates a configuration problem." } },
  { cidr: "100.64.0.0/10",   info: { label: "CGNAT / Shared",     range: "100.64.0.0 – 100.127.255.255",  rfc: "RFC 6598",  color: "text-orange-400",   routeable: false, firewall: "Block at internet edge — used by ISPs for carrier-grade NAT", desc: "Carrier-Grade NAT (CGNAT) range. Used by ISPs to share a single public IP among many residential subscribers. Not routeable on public internet. Also used by Tailscale VPN." } },
  { cidr: "192.0.2.0/24",    info: { label: "Documentation",      range: "192.0.2.0 – 192.0.2.255",       rfc: "RFC 5737",  color: "text-muted-foreground", routeable: false, firewall: "Block — documentation range, should never appear in production traffic", desc: "TEST-NET-1: reserved for documentation and examples (RFCs, books, labs). Should never appear in production traffic." } },
  { cidr: "198.51.100.0/24", info: { label: "Documentation",      range: "198.51.100.0 – 198.51.100.255", rfc: "RFC 5737",  color: "text-muted-foreground", routeable: false, firewall: "Block — documentation range", desc: "TEST-NET-2: documentation range. Should never appear in production traffic." } },
  { cidr: "203.0.113.0/24",  info: { label: "Documentation",      range: "203.0.113.0 – 203.0.113.255",   rfc: "RFC 5737",  color: "text-muted-foreground", routeable: false, firewall: "Block — documentation range", desc: "TEST-NET-3: documentation range. Should never appear in production traffic." } },
  { cidr: "224.0.0.0/4",     info: { label: "Multicast",          range: "224.0.0.0 – 239.255.255.255",   rfc: "RFC 5771",  color: "text-pink-400",     routeable: true,  firewall: "Block multicast at internet edge; allow only needed multicast groups internally (mDNS 224.0.0.251, OSPF 224.0.0.5, PIM 224.0.0.13)", desc: "Multicast range. Used for one-to-many communications: mDNS (224.0.0.251), OSPF (224.0.0.5/6), PIM, IPTV. Not routeable on public internet by default." } },
  { cidr: "240.0.0.0/4",     info: { label: "Reserved",           range: "240.0.0.0 – 255.255.255.254",   rfc: "RFC 1112",  color: "text-muted-foreground", routeable: false, firewall: "Block — reserved, must not appear in production traffic", desc: "Reserved for future use. Some modern OS kernels treat this as usable private space, but most network equipment drops these packets." } },
  { cidr: "255.255.255.255/32", info: { label: "Broadcast",       range: "255.255.255.255",               rfc: "RFC 919",   color: "text-red-400",      routeable: false, firewall: "Block at router — limited broadcast should never cross router boundaries", desc: "Limited broadcast address. Sent to all hosts on the local network. Routers do not forward this address. Commonly used for DHCP discovery." } },
  { cidr: "0.0.0.0/8",       info: { label: "Unspecified / This", range: "0.0.0.0 – 0.255.255.255",       rfc: "RFC 1122",  color: "text-muted-foreground", routeable: false, firewall: "Block — source address 0.0.0.0 indicates DHCP or uninitialized network", desc: "0.0.0.0 as a source address means 'this host on this network' — typically seen only in DHCP requests before an address is assigned. Should never appear as a routable source." } },
];

const EXAMPLES = ["10.0.0.1", "192.168.1.100", "172.31.5.40", "169.254.1.1", "100.64.0.1", "127.0.0.1", "8.8.8.8", "224.0.0.251", "203.0.113.5"];

export default function IPClassifier() {
  const [input, setInput] = useState("");

  const result = useMemo(() => {
    const ip = input.trim();
    if (!ip) return null;
    const n = ipToNum(ip);
    if (n === null) return { error: "Invalid IPv4 address — enter in dotted-decimal format (e.g. 192.168.1.1)" };
    const match = CLASSES.find(c => inRange(n, c.cidr));
    const binary = toBinary(n);
    const hex = n.toString(16).toUpperCase().padStart(8, "0");
    const dec = n >>> 0;
    const classLetter = n >= ipToNum("0.0.0.0")! && n <= ipToNum("127.255.255.255")! ? "A" :
                        n >= ipToNum("128.0.0.0")! && n <= ipToNum("191.255.255.255")! ? "B" :
                        n >= ipToNum("192.0.0.0")! && n <= ipToNum("223.255.255.255")! ? "C" :
                        n >= ipToNum("224.0.0.0")! && n <= ipToNum("239.255.255.255")! ? "D" : "E";
    const isPublic = !match || match.info.routeable;
    const reversePtr = ip.split(".").reverse().join(".") + ".in-addr.arpa";
    return { n, binary, hex, dec, classLetter, match: match?.info ?? null, isPublic, reversePtr, cidr: match?.cidr };
  }, [input]);

  return (
    <div className="min-h-screen bg-background text-foreground">
      <SiteMeta
        title="IP Address Classifier — RFC Private/Public/APIPA/Multicast Lookup | Kojie Tools"
        description="Classify any IPv4 address: private (RFC 1918), loopback, APIPA, CGNAT, multicast, documentation, or public. Shows binary, hex, reverse PTR, firewall recommendations. Free, client-side."
        keywords="ip address classifier, private vs public ip calculator, ip address lookup tool, rfc 1918 calculator, apipa ip address, cgnat ip range, ip address binary converter, ip firewall rule"
      />
      <div className="max-w-3xl mx-auto px-4 py-10 space-y-8">
        <div>
          <div className="flex items-center gap-3 mb-2">
            <div className="p-2 rounded-xl bg-emerald-500/10 border border-emerald-500/20">
              <Network className="w-6 h-6 text-emerald-400" />
            </div>
            <div>
              <h1 className="text-2xl font-bold text-foreground">IP Address Classifier</h1>
              <p className="text-sm text-muted-foreground">RFC 1918 · APIPA · CGNAT · Multicast · Loopback · Firewall implications · Binary / Hex</p>
            </div>
          </div>
          <div className="bg-card border border-emerald-500/15 rounded-xl p-3 flex gap-2 text-xs text-muted-foreground mt-3">
            <Info className="w-3.5 h-3.5 text-emerald-400 shrink-0 mt-0.5" />
            <span>Instant classification of any IPv4 address against all RFC-defined special-purpose ranges. Useful for firewall rule review, incident response, network troubleshooting, and compliance validation. NIST 800-171 3.13.1 requires subnetworks for publicly accessible system components — knowing which ranges should never be internet-routable is step one.</span>
          </div>
        </div>

        <div>
          <label className="text-xs font-mono text-muted-foreground uppercase tracking-wider block mb-1">IPv4 Address</label>
          <input value={input} onChange={e => setInput(e.target.value)}
            className="w-full bg-card border border-border rounded-xl px-4 py-3 text-lg font-mono text-foreground focus:border-emerald-500 focus:outline-none"
            placeholder="192.168.1.1" autoComplete="off" />
          <div className="flex flex-wrap gap-2 mt-3">
            {EXAMPLES.map(ex => (
              <button key={ex} onClick={() => setInput(ex)}
                className="text-xs px-2.5 py-1 rounded-full bg-emerald-500/5 border border-emerald-500/20 text-emerald-400 hover:bg-emerald-500/15 font-mono transition-colors">
                {ex}
              </button>
            ))}
          </div>
        </div>

        {"error" in (result ?? {}) && (
          <div className="bg-red-500/10 border border-red-500/30 rounded-xl p-4 flex gap-2">
            <XCircle className="w-4 h-4 text-red-400 shrink-0" />
            <p className="text-sm text-red-300">{(result as { error: string }).error}</p>
          </div>
        )}

        {result && !("error" in result) && (
          <>
            <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
              {[
                { label: "Category", value: result.match?.label ?? "Public / Routable", color: result.match ? "text-blue-400" : "text-green-400" },
                { label: "Class", value: `Class ${result.classLetter}`, color: "text-foreground" },
                { label: "Decimal", value: String(result.dec), color: "text-foreground" },
                { label: "Hex", value: "0x" + result.hex, color: "text-emerald-400" },
              ].map(k => (
                <div key={k.label} className="bg-card border border-border rounded-xl p-3">
                  <p className="text-[13px] font-mono text-muted-foreground uppercase tracking-wider mb-1">{k.label}</p>
                  <p className={`text-sm font-mono font-bold ${k.color}`}>{k.value}</p>
                </div>
              ))}
            </div>

            <div className="bg-card border border-border rounded-xl p-4 space-y-2">
              <p className="text-[13px] font-mono text-muted-foreground uppercase tracking-wider">Binary Representation</p>
              <p className="text-sm font-mono text-foreground tracking-wider">{result.binary}</p>
              <div className="flex gap-4 text-[13px] font-mono text-muted-foreground">
                {input.trim().split(".").map((o, i) => <span key={i} className="w-[72px] text-center">{o}</span>)}
              </div>
              <p className="text-xs font-mono text-muted-foreground mt-2">Reverse PTR: <span className="text-emerald-400">{result.reversePtr}</span></p>
            </div>

            {result.match ? (
              <div className={`bg-card border rounded-xl p-4 space-y-2 ${result.match.routeable ? "border-yellow-500/30" : "border-blue-500/20"}`}>
                <div className="flex items-start gap-2">
                  {result.match.routeable
                    ? <AlertTriangle className="w-4 h-4 text-yellow-400 shrink-0 mt-0.5" />
                    : <CheckCircle className="w-4 h-4 text-blue-400 shrink-0 mt-0.5" />}
                  <div>
                    <p className={`text-sm font-semibold ${result.match.color}`}>{result.match.label}</p>
                    <p className="text-xs text-muted-foreground">{result.match.rfc} · {result.match.range}</p>
                  </div>
                </div>
                <p className="text-sm text-muted-foreground leading-relaxed">{result.match.desc}</p>
                <div className="bg-black/30 rounded-lg px-3 py-2">
                  <p className="text-[13px] font-mono text-muted-foreground uppercase tracking-wider mb-0.5">Firewall Recommendation</p>
                  <p className="text-xs text-orange-300">{result.match.firewall}</p>
                </div>
              </div>
            ) : (
              <div className="bg-card border border-green-500/20 rounded-xl p-4 space-y-2">
                <div className="flex items-start gap-2">
                  <CheckCircle className="w-4 h-4 text-green-400 shrink-0 mt-0.5" />
                  <div>
                    <p className="text-sm font-semibold text-green-400">Public / Globally Routable</p>
                    <p className="text-xs text-muted-foreground">Not in any RFC-defined special-purpose range</p>
                  </div>
                </div>
                <p className="text-sm text-muted-foreground">This address is publicly routable on the internet. It is not a private, reserved, or special-purpose address. Apply your standard internet-facing firewall policy — restrict inbound access to only required ports and source ranges.</p>
              </div>
            )}
          </>
        )}

        <div className="bg-card border border-border rounded-xl overflow-hidden">
          <div className="px-4 py-2.5 border-b border-border bg-background/50">
            <p className="text-xs font-mono font-bold text-muted-foreground uppercase tracking-wider">RFC Special-Purpose Ranges Quick Reference</p>
          </div>
          <div className="divide-y divide-border/40">
            {CLASSES.slice(0, 6).map(({ cidr, info }) => (
              <div key={cidr} className="px-4 py-2.5 flex items-center gap-3">
                <span className={`text-xs font-mono shrink-0 w-36 ${info.color}`}>{cidr}</span>
                <span className="text-xs text-foreground shrink-0 w-28">{info.label}</span>
                <span className="text-xs text-muted-foreground font-mono">{info.rfc}</span>
              </div>
            ))}
          </div>
        </div>
      </div>
    </div>
  );
}
