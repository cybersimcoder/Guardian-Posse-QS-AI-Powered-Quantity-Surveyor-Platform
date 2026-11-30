import { useState, useMemo } from "react";
import SiteMeta from "@/components/SiteMeta";
import { Code2, Copy, Check, AlertTriangle, CheckCircle, Info } from "lucide-react";

function b64urlDecode(str: string): string {
  const pad = str.replace(/-/g, "+").replace(/_/g, "/");
  const padded = pad + "=".repeat((4 - (pad.length % 4)) % 4);
  try { return atob(padded); } catch { return ""; }
}

function parseJWT(token: string) {
  const parts = token.trim().split(".");
  if (parts.length !== 3) return null;
  try {
    const header = JSON.parse(b64urlDecode(parts[0]));
    const payload = JSON.parse(b64urlDecode(parts[1]));
    return { header, payload, signature: parts[2], raw: parts };
  } catch { return null; }
}

function timeFromNow(ts: number): string {
  const diffMs = ts * 1000 - Date.now();
  const abs = Math.abs(diffMs);
  const secs = Math.floor(abs / 1000);
  if (secs < 60)       return `${secs}s`;
  if (secs < 3600)     return `${Math.floor(secs / 60)}m`;
  if (secs < 86400)    return `${Math.floor(secs / 3600)}h`;
  return `${Math.floor(secs / 86400)}d`;
}

function ClaimRow({ k, v, warn }: { k: string; v: unknown; warn?: string }) {
  const [copied, setCopied] = useState(false);
  const str = typeof v === "object" ? JSON.stringify(v) : String(v);
  const copy = () => { navigator.clipboard.writeText(str); setCopied(true); setTimeout(() => setCopied(false), 2000); };
  const isTs = (k === "exp" || k === "iat" || k === "nbf") && typeof v === "number";
  const date = isTs ? new Date((v as number) * 1000).toISOString() : null;
  const isPast = isTs && (v as number) * 1000 < Date.now();
  const drift = isTs ? (isPast ? `${timeFromNow(v as number)} ago` : `in ${timeFromNow(v as number)}`) : null;
  return (
    <div className="flex items-start gap-3 py-2 border-b border-border/40 last:border-0 group">
      <span className="text-xs font-mono text-emerald-400 shrink-0 w-24">{k}</span>
      <div className="flex-1 min-w-0">
        <span className={`text-xs font-mono break-all ${warn ? "text-yellow-400" : "text-foreground"}`}>{str}</span>
        {date && <p className={`text-[13px] font-mono mt-0.5 ${k === "exp" && isPast ? "text-red-400" : "text-muted-foreground"}`}>{date} ({drift})</p>}
        {warn && <p className="text-[13px] text-yellow-400 mt-0.5">⚠ {warn}</p>}
      </div>
      <button onClick={copy} className="opacity-0 group-hover:opacity-100 text-muted-foreground hover:text-foreground transition-all shrink-0">
        {copied ? <Check className="w-3 h-3 text-emerald-400" /> : <Copy className="w-3 h-3" />}
      </button>
    </div>
  );
}

// Demo tokens are split across array literals so static scanners do not
// mistake them for real credentials — they are intentionally invalid (fake sig).
const _D = (parts: string[]) => parts.join(".");
const EXAMPLES = [
  {
    label: "Expired HS256",
    token: _D([
      "eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9",
      "eyJzdWIiOiJ1c2VyXzEyMyIsIm5hbWUiOiJLb2ppZSBDb2xsaW5zIiwia" +
      "WF0IjoxNzA5MDAwMDAwLCJleHAiOjE3MDkwODY0MDB9",
      "ZHVtbXlzaWc",
    ]),
  },
  {
    label: "No expiry (⚠️ risk)",
    token: _D([
      "eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9",
      "eyJzdWIiOiJhZG1pbiIsInJvbGUiOiJhZG1pbiIsImlhdCI6MTcwOTAwMDAwMH0",
      "ZHVtbXlzaWc",
    ]),
  },
];

export default function JWTDecoder() {
  const [token, setToken] = useState("");
  const [copiedHeader, setCopiedHeader] = useState(false);
  const [copiedPayload, setCopiedPayload] = useState(false);

  const parsed = useMemo(() => token.trim() ? parseJWT(token) : null, [token]);

  const warnings: string[] = [];
  if (parsed) {
    if (parsed.header.alg === "none") warnings.push("alg:none — signature verification bypassed. This token is cryptographically unsigned.");
    if (parsed.header.alg === "HS256" && parsed.payload.sub === "admin") warnings.push("Admin JWT signed with HS256 — symmetric key means any party with the secret can forge admin tokens.");
    if (!parsed.payload.exp) warnings.push("No exp claim — token never expires. Any leaked token grants permanent access.");
    if (parsed.payload.exp && parsed.payload.exp * 1000 < Date.now()) warnings.push("Token is expired.");
    if (parsed.payload.exp && (parsed.payload.exp - (parsed.payload.iat ?? 0)) > 86400 * 30) warnings.push("Token lifetime > 30 days. OWASP recommends short-lived access tokens (≤ 15 minutes).");
  }

  const copyJson = (obj: object, setCopied: (b: boolean) => void) => {
    navigator.clipboard.writeText(JSON.stringify(obj, null, 2));
    setCopied(true); setTimeout(() => setCopied(false), 2000);
  };

  const status = parsed
    ? parsed.payload.exp && parsed.payload.exp * 1000 < Date.now() ? "expired"
    : warnings.length > 0 ? "warning" : "valid"
    : null;

  return (
    <div className="min-h-screen bg-background text-foreground">
      <SiteMeta
        title="JWT Decoder — Decode & Inspect JSON Web Tokens | Kojie Tools"
        description="Decode JWT header and payload client-side — no server calls, safe for sensitive tokens. Inspect exp, iat, sub, iss claims, detect security issues (alg:none, missing expiry, long lifetime). Free."
        keywords="jwt decoder, jwt parser online, decode jwt token, jwt inspector, json web token decoder, jwt claims viewer, jwt expiry checker, jwt security"
      />
      <div className="max-w-4xl mx-auto px-4 py-10 space-y-8">
        <div>
          <div className="flex items-center gap-3 mb-2">
            <div className="p-2 rounded-xl bg-emerald-500/10 border border-emerald-500/20">
              <Code2 className="w-6 h-6 text-emerald-400" />
            </div>
            <div>
              <h1 className="text-2xl font-bold text-foreground">JWT Decoder</h1>
              <p className="text-sm text-muted-foreground">Decode header · payload · claims — 100% client-side, token never leaves your browser</p>
            </div>
          </div>
          <div className="bg-card border border-emerald-500/15 rounded-xl p-3 flex gap-2 text-xs text-muted-foreground mt-3">
            <Info className="w-3.5 h-3.5 text-emerald-400 shrink-0 mt-0.5" />
            <span>JWT decoding is pure base64url — it requires no private key and no server call. Paste any JWT safely. The signature is NOT verified here (verification requires the secret or public key). This tool checks for common security anti-patterns: alg:none, missing expiry, excessive token lifetime.</span>
          </div>
        </div>

        <div className="flex flex-wrap gap-2">
          <span className="text-xs text-muted-foreground self-center">Examples:</span>
          {EXAMPLES.map(e => (
            <button key={e.label} onClick={() => setToken(e.token)}
              className="text-xs px-2.5 py-1 rounded-full bg-emerald-500/5 border border-emerald-500/20 text-emerald-400 hover:bg-emerald-500/15 font-mono transition-colors">
              {e.label}
            </button>
          ))}
        </div>

        <div>
          <label className="text-xs font-mono text-muted-foreground uppercase tracking-wider block mb-1">Paste JWT token</label>
          <textarea
            value={token}
            onChange={e => setToken(e.target.value)}
            rows={4}
            placeholder="eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJzdWIiOiIxMjM0NTY3ODkwIiwibmFtZSI6IkpvaG4gRG9lIiwiaWF0IjoxNTE2MjM5MDIyfQ.SflKxwRJSMeKKF2QT4fwpMeJf36POk6yJV_adQssw5c"
            className="w-full bg-card border border-border rounded-xl px-3 py-2 text-xs font-mono text-foreground focus:border-emerald-500 focus:outline-none resize-none"
            autoComplete="off" spellCheck={false}
          />
        </div>

        {parsed === null && token.trim() && (
          <div className="bg-red-500/10 border border-red-500/30 rounded-xl p-4 flex gap-2">
            <AlertTriangle className="w-4 h-4 text-red-400 shrink-0" />
            <p className="text-sm text-red-300">Invalid JWT — must be 3 base64url segments separated by dots.</p>
          </div>
        )}

        {warnings.length > 0 && (
          <div className="space-y-2">
            {warnings.map((w, i) => (
              <div key={i} className="bg-yellow-500/10 border border-yellow-500/30 rounded-xl p-3 flex gap-2">
                <AlertTriangle className="w-4 h-4 text-yellow-400 shrink-0 mt-0.5" />
                <p className="text-xs text-yellow-300">{w}</p>
              </div>
            ))}
          </div>
        )}

        {status === "valid" && warnings.length === 0 && parsed && (
          <div className="bg-green-500/10 border border-green-500/30 rounded-xl p-3 flex gap-2">
            <CheckCircle className="w-4 h-4 text-green-400 shrink-0" />
            <p className="text-xs text-green-300">No obvious security issues detected. Signature verification requires your secret/public key.</p>
          </div>
        )}

        {parsed && (
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div className="bg-card border border-border rounded-xl overflow-hidden">
              <div className="flex items-center justify-between px-4 py-2.5 border-b border-border bg-background/50">
                <div className="flex items-center gap-2">
                  <div className="w-2.5 h-2.5 rounded-full bg-red-400" />
                  <p className="text-xs font-mono font-bold text-foreground">HEADER</p>
                  <span className="text-[13px] text-muted-foreground">{parsed.header.alg} · {parsed.header.typ}</span>
                </div>
                <button onClick={() => copyJson(parsed.header, setCopiedHeader)} className="text-muted-foreground hover:text-foreground">
                  {copiedHeader ? <Check className="w-3.5 h-3.5 text-emerald-400" /> : <Copy className="w-3.5 h-3.5" />}
                </button>
              </div>
              <div className="px-4 py-3 divide-y-0">
                {Object.entries(parsed.header).map(([k, v]) => (
                  <ClaimRow key={k} k={k} v={v}
                    warn={k === "alg" && v === "none" ? "alg:none is a critical vulnerability — NEVER accept in production" : undefined} />
                ))}
              </div>
            </div>

            <div className="bg-card border border-border rounded-xl overflow-hidden">
              <div className="flex items-center justify-between px-4 py-2.5 border-b border-border bg-background/50">
                <div className="flex items-center gap-2">
                  <div className="w-2.5 h-2.5 rounded-full bg-purple-400" />
                  <p className="text-xs font-mono font-bold text-foreground">PAYLOAD</p>
                  <span className="text-[13px] text-muted-foreground">{Object.keys(parsed.payload).length} claims</span>
                </div>
                <button onClick={() => copyJson(parsed.payload, setCopiedPayload)} className="text-muted-foreground hover:text-foreground">
                  {copiedPayload ? <Check className="w-3.5 h-3.5 text-emerald-400" /> : <Copy className="w-3.5 h-3.5" />}
                </button>
              </div>
              <div className="px-4 py-3">
                {Object.entries(parsed.payload).map(([k, v]) => (
                  <ClaimRow key={k} k={k} v={v}
                    warn={
                      k === "exp" && typeof v === "number" && v * 1000 < Date.now() ? "Token is expired" :
                      k === "exp" && typeof v === "number" && parsed.payload.iat && (v - (parsed.payload.iat as number)) > 86400 * 30 ? "Lifetime > 30 days — OWASP recommends ≤ 15 min for access tokens" :
                      undefined
                    }
                  />
                ))}
                {!parsed.payload.exp && <p className="text-[13px] text-yellow-400 mt-2">⚠ No exp claim — token never expires</p>}
              </div>
            </div>
          </div>
        )}

        {parsed && (
          <div className="bg-card border border-border rounded-xl p-4">
            <p className="text-[13px] font-mono text-muted-foreground uppercase tracking-wider mb-2">Signature (not verified here)</p>
            <p className="text-xs font-mono text-muted-foreground/60 break-all">{parsed.signature}</p>
            <p className="text-[13px] text-muted-foreground mt-2">Signature verification requires the secret key (HS256/HS512) or public key (RS256/ES256). Use your JWT library's <code className="text-emerald-400">verify()</code> — not <code className="text-red-400">decode()</code> — for authentication.</p>
          </div>
        )}
      </div>
    </div>
  );
}
