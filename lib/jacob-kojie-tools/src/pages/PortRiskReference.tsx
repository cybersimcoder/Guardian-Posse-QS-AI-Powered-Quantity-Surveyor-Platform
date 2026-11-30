import { useState, useMemo } from "react";
import SiteMeta from "@/components/SiteMeta";
import { Layers, Info, AlertTriangle, CheckCircle, XCircle, Search } from "lucide-react";

type Risk = "Critical" | "High" | "Medium" | "Low" | "Safe";
type Action = "Block" | "Allow w/ Auth" | "Restrict to Source" | "Monitor" | "Allow";

interface Port {
  port: number; proto: "TCP" | "UDP" | "TCP/UDP";
  service: string; desc: string; risk: Risk; action: Action;
  exploits: string; nistRef?: string;
}

const PORTS: Port[] = [
  { port: 21,   proto: "TCP",     service: "FTP",           risk: "Critical", action: "Block",          desc: "File Transfer Protocol — cleartext credentials, anonymous access common. Use SFTP (22) or FTPS (990) instead.", exploits: "Anonymous auth, credential sniffing, bounce attacks, FTP-based C2", nistRef: "3.13.8 (encryption in transit)" },
  { port: 22,   proto: "TCP",     service: "SSH",           risk: "Medium",   action: "Restrict to Source", desc: "Secure Shell — encrypted, but brute force and credential stuffing are common. Restrict to bastion/jump host source IPs.", exploits: "Brute force, credential stuffing, SSH key theft, weak algorithms (DSA, 1024-bit RSA)", nistRef: "3.1.12 (remote access)" },
  { port: 23,   proto: "TCP",     service: "Telnet",        risk: "Critical", action: "Block",          desc: "Telnet — cleartext protocol. Any credentials sent over Telnet are visible to any network observer. No acceptable use case in 2024.", exploits: "Credential sniffing, man-in-the-middle, eavesdropping", nistRef: "3.13.8 (encryption in transit)" },
  { port: 25,   proto: "TCP",     service: "SMTP",          risk: "High",     action: "Restrict to Source", desc: "Simple Mail Transfer Protocol — open relays enable spam and phishing campaigns. Inbound only from mail servers; block outbound from endpoints.", exploits: "Open relay abuse, phishing, spam, email spoofing", nistRef: "3.14.6 (malicious code protection)" },
  { port: 53,   proto: "TCP/UDP", service: "DNS",           risk: "Medium",   action: "Restrict to Source", desc: "Domain Name System — DNS tunneling used for C2 exfiltration bypasses most firewalls. Allow only to trusted resolvers.", exploits: "DNS tunneling (C2), cache poisoning (without DNSSEC), amplification DDoS", nistRef: "3.13.1 (network segmentation)" },
  { port: 80,   proto: "TCP",     service: "HTTP",          risk: "Medium",   action: "Allow w/ Auth",  desc: "Hypertext Transfer Protocol — cleartext. All traffic visible to network observers. Should redirect to HTTPS (443). Web app attacks common.", exploits: "SQL injection, XSS, SSRF, credential sniffing, web shell upload", nistRef: "3.13.8 (encryption in transit)" },
  { port: 135,  proto: "TCP",     service: "MS-RPC",        risk: "Critical", action: "Block",          desc: "Microsoft RPC Endpoint Mapper — used by multiple critical Windows vulnerabilities. Should never be internet-facing.", exploits: "MS03-026 (Blaster worm), EternalBlue precursor, DCOM exploitation", nistRef: "3.4.6 (least functionality)" },
  { port: 139,  proto: "TCP",     service: "NetBIOS",       risk: "Critical", action: "Block",          desc: "NetBIOS Session Service — legacy Windows file sharing. Heavily exploited. Block everywhere except trusted LAN segments if absolutely required.", exploits: "SMB relay, NTLM hash capture, credential sniffing", nistRef: "3.4.6 (least functionality)" },
  { port: 143,  proto: "TCP",     service: "IMAP",          risk: "High",     action: "Block",          desc: "IMAP — cleartext email protocol. Use IMAPS (993) instead. Block port 143 inbound at perimeter.", exploits: "Credential sniffing, brute force, IMAP injection", nistRef: "3.13.8" },
  { port: 161,  proto: "UDP",     service: "SNMP",          risk: "High",     action: "Restrict to Source", desc: "SNMP v1/v2c uses cleartext community strings. SNMP v3 required for any exposure. Never expose to internet — full device config readable/writable.", exploits: "Community string brute force, device config extraction, traffic analysis, DDoS amplification (v2c)", nistRef: "3.4.6, 3.13.8" },
  { port: 443,  proto: "TCP",     service: "HTTPS",         risk: "Low",      action: "Allow",          desc: "HTTPS — standard TLS-encrypted web traffic. Monitor for TLS version compliance (TLS 1.2+ required, TLS 1.3 preferred). Ensure valid cert chain.", exploits: "TLS downgrade attacks, expired/invalid certificates, weak cipher suites, certificate pinning bypass", nistRef: "3.13.8 (encryption in transit)" },
  { port: 445,  proto: "TCP",     service: "SMB",           risk: "Critical", action: "Block",          desc: "Server Message Block — most exploited enterprise protocol. EternalBlue (WannaCry/NotPetya), SMBGhost, PrintNightmare all use port 445. Block at all internet edge firewalls.", exploits: "EternalBlue (MS17-010), WannaCry, NotPetya, SMBGhost (CVE-2020-0796), PrintNightmare, NTLM relay", nistRef: "3.4.6 (least functionality), 3.14.1" },
  { port: 1433, proto: "TCP",     service: "MS SQL Server", risk: "Critical", action: "Block",          desc: "Microsoft SQL Server — database port must never be internet-facing. Breach of SQL Server on a public IP is an immediate critical incident.", exploits: "SQL injection escalation, xp_cmdshell code execution, credential brute force, data exfiltration", nistRef: "3.13.1 (network segmentation)" },
  { port: 1521, proto: "TCP",     service: "Oracle DB",     risk: "Critical", action: "Block",          desc: "Oracle Database listener — never internet-facing. Should be on isolated database network segment accessible only from application servers.", exploits: "TNS listener poisoning, brute force, privilege escalation", nistRef: "3.13.1" },
  { port: 2375, proto: "TCP",     service: "Docker (HTTP)", risk: "Critical", action: "Block",          desc: "Docker daemon API — unauthenticated by default. Internet exposure of Docker API = full host compromise. Immediate cryptomining, container escape guaranteed.", exploits: "Unauthenticated container creation, host filesystem mount, cryptomining deployment, lateral movement", nistRef: "3.4.6" },
  { port: 2376, proto: "TCP",     service: "Docker (TLS)",  risk: "High",     action: "Restrict to Source", desc: "Docker TLS API — authenticated but should still be restricted to orchestration hosts only. Mutual TLS certificates required.", exploits: "Certificate theft, MitM on TLS handshake, unauthorized container access", nistRef: "3.13.8" },
  { port: 3306, proto: "TCP",     service: "MySQL",         risk: "Critical", action: "Block",          desc: "MySQL — database port must never be internet-facing. Bind to 127.0.0.1 or internal interface only. Any public exposure is a critical finding.", exploits: "Brute force, UDF injection, INTO OUTFILE code execution, data exfiltration", nistRef: "3.13.1" },
  { port: 3389, proto: "TCP",     service: "RDP",           risk: "Critical", action: "Block",          desc: "Remote Desktop Protocol — #1 ransomware entry vector. BlueKeep (CVE-2019-0708) was wormable. Never expose RDP to the internet. Use VPN + jump host.", exploits: "BlueKeep (CVE-2019-0708), DejaBlue, brute force, credential stuffing, ransomware delivery", nistRef: "3.1.12 (remote access)" },
  { port: 4444, proto: "TCP",     service: "Metasploit",    risk: "Critical", action: "Block",          desc: "Default Metasploit meterpreter listener port — presence of port 4444 open on any host is a strong indicator of compromise.", exploits: "Active Metasploit meterpreter C2, ransomware C2, backdoor", nistRef: "3.14.6" },
  { port: 5432, proto: "TCP",     service: "PostgreSQL",    risk: "Critical", action: "Block",          desc: "PostgreSQL — database port must never be internet-facing. Restrict to application server source IPs only.", exploits: "Brute force, COPY TO/FROM PROGRAM code execution, extension-based privilege escalation", nistRef: "3.13.1" },
  { port: 5900, proto: "TCP",     service: "VNC",           risk: "Critical", action: "Block",          desc: "VNC — older VNC versions have authentication bypasses. Even with password auth, traffic is often cleartext. Use SSH tunnel instead.", exploits: "Authentication bypass (older versions), brute force, cleartext traffic interception", nistRef: "3.13.8, 3.1.12" },
  { port: 6379, proto: "TCP",     service: "Redis",         risk: "Critical", action: "Block",          desc: "Redis — no authentication by default. Publicly exposed Redis instances are immediately compromised. Require AUTH and bind to internal interface.", exploits: "No-auth RCE via config file write (SSH key injection, cron job), data exfiltration, cryptomining", nistRef: "3.13.1, 3.5.1" },
  { port: 8080, proto: "TCP",     service: "HTTP Alt",      risk: "Medium",   action: "Monitor",        desc: "Alternate HTTP port — often used for development servers, proxies, and management interfaces accidentally exposed. Enforce TLS.", exploits: "Web app attacks, admin interface exposure, proxy abuse", nistRef: "3.4.6" },
  { port: 8443, proto: "TCP",     service: "HTTPS Alt",     risk: "Low",      action: "Monitor",        desc: "Alternate HTTPS port — common for management interfaces and development. Acceptable if TLS 1.2+ with valid certificate.", exploits: "Self-signed certificate MitM, TLS misconfiguration", nistRef: "3.13.8" },
  { port: 9200, proto: "TCP",     service: "Elasticsearch", risk: "Critical", action: "Block",          desc: "Elasticsearch — unauthenticated by default in older versions. Massive data breaches from exposed ES instances. Millions of records leaked via shodan-accessible clusters.", exploits: "Unauthenticated data access, data exfiltration, ransomware (kibana-discovered ES wipers)", nistRef: "3.13.1, 3.5.1" },
  { port: 27017, proto: "TCP",    service: "MongoDB",       risk: "Critical", action: "Block",          desc: "MongoDB — no auth by default in early versions. Responsible for billions of records leaked from internet-exposed instances. Always use auth + bind to internal interface.", exploits: "Unauthenticated data access, data deletion ('MongoLock' ransomware), exfiltration", nistRef: "3.13.1, 3.5.1" },
];

const RISK_ORDER: Risk[] = ["Critical", "High", "Medium", "Low", "Safe"];
const RISK_COLORS: Record<Risk, string> = { Critical: "text-red-400", High: "text-orange-400", Medium: "text-yellow-400", Low: "text-primary", Safe: "text-green-400" };
const RISK_BG: Record<Risk, string> = { Critical: "bg-red-500/10 border-red-500/30", High: "bg-orange-500/10 border-orange-500/30", Medium: "bg-yellow-500/10 border-yellow-500/30", Low: "bg-primary/10 border-primary/30", Safe: "bg-green-500/10 border-green-500/30" };
const ACTION_ICON: Record<Action, React.ReactNode> = {
  "Block": <XCircle className="w-3.5 h-3.5 text-red-400" />,
  "Allow w/ Auth": <AlertTriangle className="w-3.5 h-3.5 text-yellow-400" />,
  "Restrict to Source": <AlertTriangle className="w-3.5 h-3.5 text-orange-400" />,
  "Monitor": <CheckCircle className="w-3.5 h-3.5 text-primary" />,
  "Allow": <CheckCircle className="w-3.5 h-3.5 text-green-400" />,
};

export default function PortRiskReference() {
  const [query, setQuery] = useState("");
  const [filter, setFilter] = useState<Risk | "All">("All");

  const results = useMemo(() => {
    const q = query.trim().toLowerCase();
    return PORTS.filter(p => {
      const matchRisk = filter === "All" || p.risk === filter;
      const matchQ = !q || String(p.port).includes(q) || p.service.toLowerCase().includes(q) || p.desc.toLowerCase().includes(q) || p.exploits.toLowerCase().includes(q);
      return matchRisk && matchQ;
    }).sort((a, b) => RISK_ORDER.indexOf(a.risk) - RISK_ORDER.indexOf(b.risk));
  }, [query, filter]);

  const portNum = parseInt(query);
  const exactMatch = !isNaN(portNum) ? PORTS.find(p => p.port === portNum) : null;

  return (
    <div className="min-h-screen bg-background text-foreground">
      <SiteMeta
        title="Firewall Port Risk Reference — Common Ports, Exploits & Block Recommendations | Kojie Tools"
        description="Search any TCP/UDP port: service, risk level (Critical/High/Medium/Low), common exploits, and firewall recommendations. 26 critical ports including RDP, SMB, Redis, MongoDB, Docker API. NIST 800-171 mapped."
        keywords="firewall port reference, port risk level, tcp udp port security, port 445 smb security, port 3389 rdp risk, port 6379 redis security, firewall rules guide, common port exploits"
      />
      <div className="max-w-4xl mx-auto px-4 py-10 space-y-8">
        <div>
          <div className="flex items-center gap-3 mb-2">
            <div className="p-2 rounded-xl bg-emerald-500/10 border border-emerald-500/20">
              <Layers className="w-6 h-6 text-emerald-400" />
            </div>
            <div>
              <h1 className="text-2xl font-bold text-foreground">Firewall Port Risk Reference</h1>
              <p className="text-sm text-muted-foreground">26 critical ports · Exploit history · Block/Allow recommendations · NIST 800-171 mapping</p>
            </div>
          </div>
          <div className="bg-card border border-emerald-500/15 rounded-xl p-3 flex gap-2 text-xs text-muted-foreground mt-3">
            <Info className="w-3.5 h-3.5 text-emerald-400 shrink-0 mt-0.5" />
            <span>Quick reference for firewall rule reviews, incident response, and penetration test scope validation. Risk levels reflect real-world exploitation frequency and impact. NIST 800-171 control references map each recommendation to the specific CUI protection requirement.</span>
          </div>
        </div>

        <div className="flex gap-3 flex-col sm:flex-row">
          <div className="relative flex-1">
            <Search className="w-4 h-4 absolute left-3 top-1/2 -translate-y-1/2 text-muted-foreground" />
            <input value={query} onChange={e => setQuery(e.target.value)}
              className="w-full bg-card border border-border rounded-xl pl-9 pr-3 py-2.5 text-sm font-mono text-foreground focus:border-emerald-500 focus:outline-none"
              placeholder="Search port, service, or keyword…" />
          </div>
          <div className="flex gap-1.5 flex-wrap">
            {(["All", ...RISK_ORDER.slice(0, 4)] as const).map(r => (
              <button key={r} onClick={() => setFilter(r as Risk | "All")}
                className={`text-xs px-3 py-2 rounded-xl border font-mono transition-colors ${filter === r ? (r === "All" ? "bg-muted border-border text-foreground font-semibold" : `${RISK_BG[r as Risk]} ${RISK_COLORS[r as Risk]}`) : "bg-background border-border text-muted-foreground hover:border-border"}`}>
                {r}
              </button>
            ))}
          </div>
        </div>

        {exactMatch && (
          <div className={`rounded-xl border p-4 space-y-2 ${RISK_BG[exactMatch.risk]}`}>
            <div className="flex items-center gap-3 flex-wrap">
              <span className={`text-2xl font-mono font-black ${RISK_COLORS[exactMatch.risk]}`}>{exactMatch.port}</span>
              <span className="text-lg font-semibold text-foreground">{exactMatch.service}</span>
              <span className={`text-xs px-2 py-0.5 rounded-full border font-mono ${RISK_BG[exactMatch.risk]} ${RISK_COLORS[exactMatch.risk]}`}>{exactMatch.risk} Risk</span>
              <span className="text-xs font-mono text-muted-foreground">{exactMatch.proto}</span>
            </div>
            <p className="text-sm text-muted-foreground leading-relaxed">{exactMatch.desc}</p>
            <div className="bg-black/30 rounded-lg px-3 py-2">
              <p className="text-[13px] font-mono text-muted-foreground uppercase tracking-wider mb-0.5">Known Exploits / Attack Vectors</p>
              <p className="text-xs text-red-300">{exactMatch.exploits}</p>
            </div>
            <div className="flex items-center gap-2">
              {ACTION_ICON[exactMatch.action]}
              <span className="text-xs font-semibold text-foreground">{exactMatch.action}</span>
              {exactMatch.nistRef && <span className="text-[13px] text-muted-foreground font-mono">NIST 800-171 req. {exactMatch.nistRef}</span>}
            </div>
          </div>
        )}

        <div className="space-y-2">
          {results.map(p => (
            <div key={p.port} className="bg-card border border-border rounded-xl p-4">
              <div className="flex items-start gap-3">
                <div className="shrink-0">
                  <p className={`text-lg font-mono font-bold ${RISK_COLORS[p.risk]} w-14`}>{p.port}</p>
                  <p className="text-[13px] font-mono text-muted-foreground">{p.proto}</p>
                </div>
                <div className="flex-1 min-w-0">
                  <div className="flex items-center gap-2 flex-wrap mb-1">
                    <p className="text-sm font-semibold text-foreground">{p.service}</p>
                    <span className={`text-[13px] px-1.5 py-0.5 rounded-full border font-mono ${RISK_BG[p.risk]} ${RISK_COLORS[p.risk]}`}>{p.risk}</span>
                    <span className="flex items-center gap-1 text-[13px] text-muted-foreground">{ACTION_ICON[p.action]} {p.action}</span>
                  </div>
                  <p className="text-xs text-muted-foreground leading-relaxed">{p.desc}</p>
                  <p className="text-[13px] text-red-400/70 mt-1">{p.exploits}</p>
                </div>
              </div>
            </div>
          ))}
          {results.length === 0 && (
            <div className="text-center py-12 text-muted-foreground text-sm">
              No ports match "{query}" — try a port number or service name
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
