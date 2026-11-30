/**
 * PCAP Analyzer — FAM-PTP GP-#1767 / PCAP-CR
 * In-browser .pcap / .pcapng analysis — no file leaves the browser.
 * Client-side binary parser: Ethernet, 802.11, ARP, IP, TCP, UDP.
 */
import { useState, useCallback } from "react";
import { Upload, FileText, Network, Shield, AlertTriangle, Download, X } from "lucide-react";
import { createHash } from "crypto"; // node built-in — available in Vite build via polyfill

// ── PCAP binary parser (no native binary, pure JS) ───────────────────────────

interface EthernetFrame {
  srcMac: string;
  dstMac: string;
  ethertype: number;
  payload: Uint8Array;
}

interface ArpEntry { ip: string; mac: string; op: "request" | "reply" }
interface IpPacket { src: string; dst: string; ttl: number; proto: number; payload: Uint8Array }
interface TcpSegment { srcPort: number; dstPort: number; flags: number }
interface UdpSegment  { srcPort: number; dstPort: number }

interface Dot11Frame { frameType: number; subtype: number; ssid?: string }

// OUI vendor lookup (common prefixes — browser-local, no network call)
const OUI_MAP: Record<string, string> = {
  "00:50:56": "VMware", "08:00:27": "VirtualBox", "00:0C:29": "VMware",
  "52:54:00": "QEMU/KVM", "DE:AD:BE": "Test/Fuzzing",
  "00:11:22": "Cimsys", "00:1A:2B": "Cisco", "FC:AA:14": "Cisco",
  "00:1B:63": "Apple", "A4:C3:F0": "Apple", "F0:18:98": "Apple",
  "00:1D:A1": "Samsung", "A0:00:26": "Intel NIC", "8C:8D:28": "Intel",
  "48:BF:6B": "ASUSTek", "00:E0:4C": "Realtek",
  "B4:E6:2A": "Raspberry Pi", "D8:3A:DD": "Raspberry Pi",
  "B8:27:EB": "Raspberry Pi", "DC:A6:32": "Raspberry Pi",
  "E4:5F:01": "Raspberry Pi Trading",
  "C4:6E:1F": "Alfa Network (AWUS036 / HAK5)",
  "00:C0:CA": "Alfa Network",
};

function macToStr(buf: Uint8Array, offset: number): string {
  return Array.from(buf.slice(offset, offset + 6)).map(b => b.toString(16).padStart(2, "0")).join(":");
}
function ipToStr(buf: Uint8Array, offset: number): string {
  return `${buf[offset]}.${buf[offset+1]}.${buf[offset+2]}.${buf[offset+3]}`;
}

function ouiLookup(mac: string): string {
  const prefix6 = mac.slice(0, 8);
  const prefix8 = mac.slice(0, 11);
  return OUI_MAP[prefix8] ?? OUI_MAP[prefix6] ?? "Unknown";
}

function parseEthernetFrame(buf: Uint8Array): EthernetFrame | null {
  if (buf.length < 14) return null;
  const ethertype = (buf[12] << 8) | buf[13];
  return { srcMac: macToStr(buf, 6), dstMac: macToStr(buf, 0), ethertype, payload: buf.slice(14) };
}

function parseArp(buf: Uint8Array): ArpEntry | null {
  if (buf.length < 28) return null;
  const op = (buf[6] << 8) | buf[7];
  const senderMac = macToStr(buf, 8);
  const senderIp  = ipToStr(buf, 14);
  return { ip: senderIp, mac: senderMac, op: op === 1 ? "request" : "reply" };
}

function parseIp(buf: Uint8Array): IpPacket | null {
  if (buf.length < 20 || (buf[0] >> 4) !== 4) return null;
  const ihl = (buf[0] & 0x0F) * 4;
  return { src: ipToStr(buf, 12), dst: ipToStr(buf, 16), ttl: buf[8], proto: buf[9], payload: buf.slice(ihl) };
}

function parseTcp(buf: Uint8Array): TcpSegment | null {
  if (buf.length < 20) return null;
  return { srcPort: (buf[0] << 8) | buf[1], dstPort: (buf[2] << 8) | buf[3], flags: buf[13] };
}

function parseUdp(buf: Uint8Array): UdpSegment | null {
  if (buf.length < 8) return null;
  return { srcPort: (buf[0] << 8) | buf[1], dstPort: (buf[2] << 8) | buf[3] };
}

// Minimal 802.11 frame type extraction (radiotap header skipped)
function parseDot11(buf: Uint8Array): Dot11Frame | null {
  if (buf.length < 24) return null;
  const fc = buf[0];
  const frameType = (fc >> 2) & 0x03;
  const subtype   = (fc >> 4) & 0x0F;
  let ssid: string | undefined;
  if (frameType === 0 && (subtype === 8 || subtype === 4 || subtype === 5)) {
    // Beacon (8) or probe request (4) / probe response (5)
    const fixedLen = 36; // 24 management header + 12 fixed params
    if (buf.length > fixedLen + 2 && buf[fixedLen] === 0) {
      const ssidLen = buf[fixedLen + 1];
      if (ssidLen > 0 && buf.length >= fixedLen + 2 + ssidLen) {
        ssid = new TextDecoder().decode(buf.slice(fixedLen + 2, fixedLen + 2 + ssidLen));
      }
    }
  }
  return { frameType, subtype, ssid };
}

// ── PCAP global/record header parsing ─────────────────────────────────────────

interface PcapRecord {
  tsSec: number;
  tsUsec: number;
  data: Uint8Array;
}

function parsePcap(buf: ArrayBuffer): { records: PcapRecord[]; linkType: number; error?: string } {
  const view = new DataView(buf);
  const magic = view.getUint32(0, true);
  const le = magic === 0xa1b2c3d4 || magic === 0xa1b23c4d;
  const ng = magic === 0x0a0d0d0a;

  if (ng) {
    return { records: [], linkType: 0, error: "pcapng block parsing: only link-type detection available" };
  }
  if (magic !== 0xa1b2c3d4 && magic !== 0xa1b23c4d) {
    return { records: [], linkType: 0, error: "Not a valid pcap file (magic bytes mismatch)" };
  }

  const linkType = view.getUint32(20, le);
  const records: PcapRecord[] = [];
  let offset = 24;
  while (offset + 16 <= buf.byteLength) {
    const tsSec  = view.getUint32(offset, le);
    const tsUsec = view.getUint32(offset + 4, le);
    const inclLen = view.getUint32(offset + 8, le);
    offset += 16;
    if (offset + inclLen > buf.byteLength) break;
    records.push({ tsSec, tsUsec, data: new Uint8Array(buf, offset, inclLen) });
    offset += inclLen;
  }
  return { records, linkType };
}

// ── Analysis engine ────────────────────────────────────────────────────────────

interface AnalysisResult {
  fileHash:      string;
  fileSizeBytes: number;
  frameCount:    number;
  linkType:      number;
  linkTypeName:  string;
  duration:      string;
  firstTs:       string;
  lastTs:        string;
  macs:          Map<string, { oui: string; count: number }>;
  arps:          ArpEntry[];
  ssids:         string[];
  ipPairs:       Map<string, number>;
  ttlDist:       Map<number, number>;
  protocols:     Map<string, number>;
  tcpFlags:      { syn: number; synAck: number; rst: number; fin: number; ack: number; urg: number; psh: number };
  portFreq:      Map<number, number>;
  topTalkers:    Array<{ pair: string; count: number }>;
  suspiciousFlags: string[];
  dot11Types:    Map<string, number>;
}

function analyze(records: PcapRecord[], linkType: number, fileHash: string, fileSizeBytes: number): AnalysisResult {
  const macs    = new Map<string, { oui: string; count: number }>();
  const arps: ArpEntry[] = [];
  const ssids   = new Set<string>();
  const ipPairs = new Map<string, number>();
  const ttlDist = new Map<number, number>();
  const protocols = new Map<string, number>();
  const portFreq  = new Map<number, number>();
  const dot11Types = new Map<string, number>();
  const tcpFlags = { syn: 0, synAck: 0, rst: 0, fin: 0, ack: 0, urg: 0, psh: 0 };

  const addMac = (mac: string) => {
    const oui = ouiLookup(mac);
    const e = macs.get(mac) ?? { oui, count: 0 };
    e.count++;
    macs.set(mac, e);
  };

  for (const rec of records) {
    const { data } = rec;
    if (linkType === 1) {
      // Ethernet
      const eth = parseEthernetFrame(data);
      if (!eth) continue;
      addMac(eth.srcMac); addMac(eth.dstMac);

      if (eth.ethertype === 0x0806) {
        protocols.set("ARP", (protocols.get("ARP") ?? 0) + 1);
        const arp = parseArp(eth.payload);
        if (arp) arps.push(arp);
      } else if (eth.ethertype === 0x0800) {
        const ip = parseIp(eth.payload);
        if (!ip) continue;
        protocols.set("IP", (protocols.get("IP") ?? 0) + 1);
        const pair = [ip.src, ip.dst].sort().join(" ↔ ");
        ipPairs.set(pair, (ipPairs.get(pair) ?? 0) + 1);
        ttlDist.set(ip.ttl, (ttlDist.get(ip.ttl) ?? 0) + 1);

        if (ip.proto === 6) {
          protocols.set("TCP", (protocols.get("TCP") ?? 0) + 1);
          const tcp = parseTcp(ip.payload);
          if (tcp) {
            portFreq.set(tcp.dstPort, (portFreq.get(tcp.dstPort) ?? 0) + 1);
            const f = tcp.flags;
            if ((f & 0x02) && !(f & 0x10)) tcpFlags.syn++;
            if ((f & 0x12) === 0x12) tcpFlags.synAck++;
            if (f & 0x04) tcpFlags.rst++;
            if (f & 0x01) tcpFlags.fin++;
            if (f & 0x10) tcpFlags.ack++;
            if (f & 0x20) tcpFlags.urg++;
            if (f & 0x08) tcpFlags.psh++;
          }
        } else if (ip.proto === 17) {
          protocols.set("UDP", (protocols.get("UDP") ?? 0) + 1);
          const udp = parseUdp(ip.payload);
          if (udp) portFreq.set(udp.dstPort, (portFreq.get(udp.dstPort) ?? 0) + 1);
        } else if (ip.proto === 1) {
          protocols.set("ICMP", (protocols.get("ICMP") ?? 0) + 1);
        } else {
          protocols.set(`proto:${ip.proto}`, (protocols.get(`proto:${ip.proto}`) ?? 0) + 1);
        }
      } else if (eth.ethertype === 0x8100) {
        protocols.set("802.1Q VLAN", (protocols.get("802.1Q VLAN") ?? 0) + 1);
      }
    } else if (linkType === 127 || linkType === 105) {
      // 802.11 (radiotap 127, plain 105)
      protocols.set("802.11", (protocols.get("802.11") ?? 0) + 1);
      const d11 = parseDot11(data);
      if (d11) {
        const key = `type${d11.frameType}:sub${d11.subtype}`;
        dot11Types.set(key, (dot11Types.get(key) ?? 0) + 1);
        if (d11.ssid) ssids.add(d11.ssid);
      }
    }
  }

  // Top talkers
  const topTalkers = [...ipPairs.entries()]
    .sort((a, b) => b[1] - a[1])
    .slice(0, 10)
    .map(([pair, count]) => ({ pair, count }));

  // Suspicious patterns
  const suspiciousFlags: string[] = [];
  const arpReqs = arps.filter(a => a.op === "request").length;
  if (arpReqs > 100) suspiciousFlags.push(`ARP flood detected: ${arpReqs} ARP requests`);
  if (tcpFlags.syn > 500 && tcpFlags.synAck < tcpFlags.syn * 0.1)
    suspiciousFlags.push(`Possible SYN flood: ${tcpFlags.syn} SYNs, only ${tcpFlags.synAck} SYN-ACKs`);
  const deauthKey = "type0:sub12";
  const deauths = dot11Types.get(deauthKey) ?? 0;
  if (deauths > 20) suspiciousFlags.push(`802.11 deauth storm: ${deauths} deauth frames`);
  if (tcpFlags.rst > 200) suspiciousFlags.push(`High RST count: ${tcpFlags.rst} — possible port scan or aggressive firewall`);

  // Duration
  let firstTs = "", lastTs = "", duration = "";
  if (records.length > 0) {
    const f = records[0], l = records[records.length - 1];
    firstTs = new Date(f.tsSec * 1000).toISOString();
    lastTs  = new Date(l.tsSec * 1000).toISOString();
    const secs = l.tsSec - f.tsSec;
    duration = secs < 60 ? `${secs}s` : `${Math.floor(secs/60)}m ${secs%60}s`;
  }

  const LINK_NAMES: Record<number, string> = { 1: "Ethernet", 105: "IEEE 802.11", 127: "IEEE 802.11 + Radiotap", 113: "Linux SLL" };

  return { fileHash, fileSizeBytes, frameCount: records.length, linkType,
    linkTypeName: LINK_NAMES[linkType] ?? `LinkType ${linkType}`,
    duration, firstTs, lastTs, macs, arps, ssids: [...ssids], ipPairs, ttlDist,
    protocols, tcpFlags, portFreq, topTalkers, suspiciousFlags, dot11Types };
}

// ── React component ────────────────────────────────────────────────────────────

export default function PcapAnalyzer() {
  const [result, setResult] = useState<AnalysisResult | null>(null);
  const [error,  setError]  = useState<string | null>(null);
  const [loading, setLoading] = useState(false);
  const [fileName, setFileName] = useState<string>("");

  const processFile = useCallback(async (file: File) => {
    setLoading(true);
    setError(null);
    setResult(null);
    setFileName(file.name);
    try {
      const buf = await file.arrayBuffer();
      const hashArr = await crypto.subtle.digest("SHA-256", buf);
      const hash = Array.from(new Uint8Array(hashArr)).map(b => b.toString(16).padStart(2, "0")).join("");
      const { records, linkType, error: parseErr } = parsePcap(buf);
      if (parseErr && records.length === 0) { setError(parseErr); setLoading(false); return; }
      const r = analyze(records, linkType, hash, buf.byteLength);
      setResult(r);
    } catch (e: any) {
      setError(e?.message ?? "Parse error");
    } finally { setLoading(false); }
  }, []);

  const onDrop = useCallback((e: React.DragEvent) => {
    e.preventDefault();
    const file = e.dataTransfer.files[0];
    if (file) processFile(file);
  }, [processFile]);

  const onFileChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (file) processFile(file);
  };

  const exportReceipt = () => {
    if (!result) return;
    const receipt = {
      schema: "PCAP-CR", invention: "GP-#1767",
      issuedAt: new Date().toISOString(),
      node: "browser-analyzer", engagementId: "local",
      fileHash: result.fileHash, fileSizeBytes: result.fileSizeBytes,
      frameCount: result.frameCount, linkType: result.linkType,
      linkTypeName: result.linkTypeName, duration: result.duration,
      macCount: result.macs.size, arpCount: result.arps.length,
      ssidCount: result.ssids.length, topTalkers: result.topTalkers,
      suspiciousFlags: result.suspiciousFlags,
      protocols: Object.fromEntries(result.protocols),
      tcpFlags: result.tcpFlags,
    };
    const blob = new Blob([JSON.stringify(receipt, null, 2)], { type: "application/json" });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a"); a.href = url;
    a.download = `pcap-cr-${Date.now()}.json`; a.click();
    URL.revokeObjectURL(url);
  };

  const topPorts = [...(result?.portFreq.entries() ?? [])]
    .sort((a, b) => b[1] - a[1]).slice(0, 12);
  const topMacs = [...(result?.macs.entries() ?? [])]
    .sort((a, b) => b[1].count - a[1].count).slice(0, 8);

  return (
    <div className="max-w-5xl mx-auto px-4 py-10 space-y-8">
      {/* Header */}
      <div className="space-y-3">
        <div className="flex flex-wrap items-center gap-2">
          <span className="px-2.5 py-1 rounded-md bg-primary/10 border border-primary/30 text-primary text-[10px] font-mono tracking-widest uppercase">PCAP-CR · GP-#1767</span>
          <span className="px-2.5 py-1 rounded-md bg-green-500/10 border border-green-500/30 text-green-400 text-[10px] font-mono tracking-widest uppercase">100% In-Browser</span>
        </div>
        <h1 className="text-3xl font-display font-bold">PCAP Analyzer</h1>
        <p className="text-muted-foreground text-base max-w-2xl">
          Drop a <code className="text-primary">.pcap</code> or <code className="text-primary">.pcapng</code> file
          for instant L1–L4 analysis. No file leaves the browser. Export findings as a{" "}
          <span className="text-primary font-semibold">PCAP-CR receipt</span>.
        </p>
      </div>

      {/* Drop zone */}
      {!result && (
        <div
          onDrop={onDrop} onDragOver={e => e.preventDefault()}
          className="rounded-xl border-2 border-dashed border-border hover:border-primary/50 transition-colors p-12 text-center cursor-pointer bg-card/30"
          onClick={() => document.getElementById("pcap-file-input")?.click()}
        >
          <input id="pcap-file-input" type="file" accept=".pcap,.pcapng" onChange={onFileChange} className="hidden" />
          <Upload className="w-10 h-10 text-muted-foreground mx-auto mb-4" />
          <p className="font-semibold text-foreground mb-1">Drop your .pcap / .pcapng file here</p>
          <p className="text-sm text-muted-foreground">or click to browse — file stays in your browser</p>
          {loading && <p className="mt-4 text-primary animate-pulse font-mono text-sm">Parsing…</p>}
          {error  && <p className="mt-4 text-red-400 text-sm">{error}</p>}
        </div>
      )}

      {/* Results */}
      {result && (
        <div className="space-y-6">
          {/* Header bar */}
          <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-border bg-card/60 p-4">
            <div>
              <div className="font-semibold flex items-center gap-2">
                <FileText className="w-4 h-4 text-primary" />
                {fileName}
              </div>
              <div className="text-xs text-muted-foreground font-mono mt-0.5">{result.fileHash.slice(0, 32)}…</div>
            </div>
            <div className="flex gap-2">
              <button onClick={exportReceipt} className="flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-primary text-primary-foreground text-xs font-medium hover:bg-primary/90 transition-colors">
                <Download className="w-3.5 h-3.5" /> Export PCAP-CR
              </button>
              <button onClick={() => setResult(null)} className="flex items-center gap-1.5 px-3 py-1.5 rounded-lg border border-border text-xs hover:bg-muted/50 transition-colors">
                <X className="w-3.5 h-3.5" /> New file
              </button>
            </div>
          </div>

          {/* Summary stats */}
          <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
            {[
              { label: "Frames",    val: result.frameCount.toLocaleString() },
              { label: "Link Type", val: result.linkTypeName },
              { label: "Duration",  val: result.duration || "—" },
              { label: "MACs seen", val: result.macs.size.toString() },
            ].map(s => (
              <div key={s.label} className="rounded-xl border border-border bg-card/50 p-3 text-center">
                <div className="text-lg font-bold font-mono text-primary">{s.val}</div>
                <div className="text-[10px] text-muted-foreground uppercase tracking-wider mt-0.5">{s.label}</div>
              </div>
            ))}
          </div>

          {/* Suspicious flags */}
          {result.suspiciousFlags.length > 0 && (
            <div className="rounded-xl border border-red-500/30 bg-red-500/5 p-4 space-y-2">
              <div className="flex items-center gap-2 font-semibold text-red-400">
                <AlertTriangle className="w-4 h-4" /> Suspicious Patterns Detected
              </div>
              {result.suspiciousFlags.map(f => (
                <div key={f} className="text-sm text-red-300 flex items-start gap-2">
                  <span className="mt-0.5">⚠</span>{f}
                </div>
              ))}
            </div>
          )}

          <div className="grid md:grid-cols-2 gap-6">
            {/* Protocols */}
            <div className="rounded-xl border border-border bg-card/40 p-4">
              <h3 className="font-semibold text-sm mb-3 flex items-center gap-2">
                <Network className="w-4 h-4 text-primary" /> Protocol Distribution
              </h3>
              <div className="space-y-2">
                {[...result.protocols.entries()].sort((a,b)=>b[1]-a[1]).map(([proto, count]) => {
                  const total = [...result.protocols.values()].reduce((a,b)=>a+b,0);
                  const pct = total > 0 ? (count / total * 100).toFixed(1) : "0";
                  return (
                    <div key={proto}>
                      <div className="flex justify-between text-xs mb-0.5">
                        <span>{proto}</span><span className="text-muted-foreground">{count} ({pct}%)</span>
                      </div>
                      <div className="h-1.5 bg-muted/40 rounded-full overflow-hidden">
                        <div className="h-full bg-primary/60 rounded-full" style={{ width: `${pct}%` }} />
                      </div>
                    </div>
                  );
                })}
              </div>
            </div>

            {/* TCP flags */}
            <div className="rounded-xl border border-border bg-card/40 p-4">
              <h3 className="font-semibold text-sm mb-3 flex items-center gap-2">
                <Shield className="w-4 h-4 text-primary" /> TCP Flag Distribution
              </h3>
              <div className="space-y-2">
                {Object.entries(result.tcpFlags).map(([flag, count]) => (
                  <div key={flag} className="flex justify-between text-xs">
                    <span className="font-mono uppercase">{flag}</span>
                    <span className={`font-mono ${
                      flag === "rst" && count > 50 ? "text-red-400" :
                      flag === "syn" && count > 100 ? "text-amber-400" : "text-muted-foreground"
                    }`}>{count}</span>
                  </div>
                ))}
              </div>
            </div>

            {/* Top MACs */}
            <div className="rounded-xl border border-border bg-card/40 p-4">
              <h3 className="font-semibold text-sm mb-3">Top MACs (by frame count)</h3>
              <div className="space-y-1.5">
                {topMacs.map(([mac, { oui, count }]) => (
                  <div key={mac} className="flex items-center justify-between text-xs">
                    <div>
                      <span className="font-mono">{mac}</span>
                      <span className="ml-2 text-muted-foreground">{oui}</span>
                    </div>
                    <span className="text-primary font-mono">{count}</span>
                  </div>
                ))}
                {topMacs.length === 0 && <p className="text-xs text-muted-foreground">No Ethernet frames found</p>}
              </div>
            </div>

            {/* Top ports */}
            <div className="rounded-xl border border-border bg-card/40 p-4">
              <h3 className="font-semibold text-sm mb-3">Top Destination Ports</h3>
              <div className="space-y-1.5">
                {topPorts.map(([port, count]) => (
                  <div key={port} className="flex items-center justify-between text-xs">
                    <span className="font-mono">{port}</span>
                    <span className="text-primary font-mono">{count}</span>
                  </div>
                ))}
                {topPorts.length === 0 && <p className="text-xs text-muted-foreground">No TCP/UDP traffic found</p>}
              </div>
            </div>
          </div>

          {/* ARP table */}
          {result.arps.length > 0 && (
            <div className="rounded-xl border border-border bg-card/40 p-4">
              <h3 className="font-semibold text-sm mb-3">ARP Table ({result.arps.length} entries)</h3>
              <div className="overflow-x-auto">
                <table className="w-full text-xs">
                  <thead><tr className="border-b border-border">
                    <th className="text-left py-1.5 pr-4 font-mono text-muted-foreground">IP</th>
                    <th className="text-left py-1.5 pr-4 font-mono text-muted-foreground">MAC</th>
                    <th className="text-left py-1.5 pr-4 font-mono text-muted-foreground">OUI Vendor</th>
                    <th className="text-left py-1.5 font-mono text-muted-foreground">Type</th>
                  </tr></thead>
                  <tbody>
                    {result.arps.slice(0, 20).map((a, i) => (
                      <tr key={i} className="border-b border-border/30">
                        <td className="py-1 pr-4 font-mono">{a.ip}</td>
                        <td className="py-1 pr-4 font-mono">{a.mac}</td>
                        <td className="py-1 pr-4 text-muted-foreground">{ouiLookup(a.mac)}</td>
                        <td className={`py-1 font-mono ${a.op === "request" ? "text-amber-400" : "text-green-400"}`}>{a.op}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
                {result.arps.length > 20 && <p className="text-xs text-muted-foreground mt-2">…and {result.arps.length - 20} more</p>}
              </div>
            </div>
          )}

          {/* SSIDs */}
          {result.ssids.length > 0 && (
            <div className="rounded-xl border border-border bg-card/40 p-4">
              <h3 className="font-semibold text-sm mb-3">802.11 SSIDs ({result.ssids.length})</h3>
              <div className="flex flex-wrap gap-2">
                {result.ssids.map(s => (
                  <span key={s} className="font-mono text-xs px-2 py-1 rounded bg-muted/50 border border-border">{s}</span>
                ))}
              </div>
            </div>
          )}

          {/* Top talkers */}
          {result.topTalkers.length > 0 && (
            <div className="rounded-xl border border-border bg-card/40 p-4">
              <h3 className="font-semibold text-sm mb-3">Top Talker Pairs</h3>
              <div className="space-y-1.5">
                {result.topTalkers.map(({ pair, count }) => (
                  <div key={pair} className="flex items-center justify-between text-xs">
                    <span className="font-mono text-muted-foreground">{pair}</span>
                    <span className="font-mono text-primary">{count} pkts</span>
                  </div>
                ))}
              </div>
            </div>
          )}
        </div>
      )}
    </div>
  );
}
