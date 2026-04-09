import { useState, useMemo } from "react";
import SiteMeta from "@/components/SiteMeta";
import { Lock, Info, AlertTriangle, CheckCircle } from "lucide-react";

const CHARSETS = [
  { label: "Lowercase (a–z)",     size: 26,  key: "lower" },
  { label: "Uppercase (A–Z)",     size: 26,  key: "upper" },
  { label: "Digits (0–9)",        size: 10,  key: "digits" },
  { label: "Symbols (!@#…)",      size: 32,  key: "symbols" },
  { label: "Extended ASCII",      size: 95,  key: "extended" },
  { label: "Unicode / emoji",     size: 65536, key: "unicode" },
];

const HASH_RATES: { label: string; hps: number; note: string }[] = [
  { label: "Online (throttled)",    hps: 10,           note: "Login rate limiting / account lockout" },
  { label: "Slow hash (bcrypt)",    hps: 10_000,       note: "bcrypt/scrypt/Argon2 — GPU cluster" },
  { label: "NTLM (GPU farm)",       hps: 100_000_000_000, note: "NTLM hash — high-end GPU rig (100 Gh/s)" },
  { label: "MD5 (GPU farm)",        hps: 200_000_000_000, note: "MD5 hash — 200 Gh/s modern GPU" },
  { label: "SHA-256 (GPU farm)",    hps: 22_000_000_000,  note: "SHA-256 — ~22 Gh/s" },
  { label: "SHA-1 (GPU farm)",      hps: 60_000_000_000,  note: "SHA-1 — ~60 Gh/s" },
];

function timeStr(secs: number): string {
  if (secs < 1)        return "Instant";
  if (secs < 60)       return `${secs.toFixed(1)} seconds`;
  if (secs < 3600)     return `${(secs/60).toFixed(1)} minutes`;
  if (secs < 86400)    return `${(secs/3600).toFixed(1)} hours`;
  if (secs < 2.628e6)  return `${(secs/86400).toFixed(1)} days`;
  if (secs < 3.154e7)  return `${(secs/2.628e6).toFixed(1)} months`;
  if (secs < 3.154e10) return `${(secs/3.154e7).toFixed(1)} years`;
  if (secs < 3.154e13) return `${(secs/3.154e10).toFixed(0)}K years`;
  if (secs < 3.154e16) return `${(secs/3.154e13).toFixed(0)}M years`;
  return "> heat death of universe";
}

function detectSets(pwd: string) {
  const sets = {
    lower: /[a-z]/.test(pwd),
    upper: /[A-Z]/.test(pwd),
    digits: /[0-9]/.test(pwd),
    symbols: /[^a-zA-Z0-9]/.test(pwd),
  };
  const size = (sets.lower ? 26 : 0) + (sets.upper ? 26 : 0) + (sets.digits ? 10 : 0) + (sets.symbols ? 32 : 0);
  return { sets, size: Math.max(size, 1) };
}

function grade(bits: number) {
  if (bits < 28)  return { label: "Terrible", color: "text-red-500", bg: "bg-red-500" };
  if (bits < 36)  return { label: "Weak",     color: "text-red-400", bg: "bg-red-400" };
  if (bits < 60)  return { label: "Fair",     color: "text-yellow-400", bg: "bg-yellow-400" };
  if (bits < 80)  return { label: "Good",     color: "text-primary", bg: "bg-primary" };
  if (bits < 100) return { label: "Strong",   color: "text-green-400", bg: "bg-green-400" };
  return               { label: "Very Strong", color: "text-green-300", bg: "bg-green-300" };
}

export default function PasswordEntropyCalculator() {
  const [mode, setMode] = useState<"auto"|"manual">("auto");
  const [pwd, setPwd] = useState("Tr0ub4dor&3");
  const [manualSize, setManualSize] = useState(95);
  const [manualLen, setManualLen] = useState(12);
  const [showPwd, setShowPwd] = useState(false);

  const r = useMemo(() => {
    let charsetSize: number;
    let length: number;

    if (mode === "auto") {
      const { size } = detectSets(pwd);
      charsetSize = size;
      length = pwd.length;
    } else {
      charsetSize = manualSize;
      length = manualLen;
    }

    const bits = length * Math.log2(charsetSize);
    const combinations = Math.pow(charsetSize, length);
    const g = grade(bits);

    const crackTimes = HASH_RATES.map(hr => {
      const avgAttempts = combinations / 2;
      const secs = avgAttempts / hr.hps;
      return { ...hr, secs, timeStr: timeStr(secs) };
    });

    const { sets } = mode === "auto" ? detectSets(pwd) : { sets: { lower: false, upper: false, digits: false, symbols: false } };

    return { bits, charsetSize, length, combinations, g, crackTimes, sets };
  }, [mode, pwd, manualSize, manualLen]);

  return (
    <div className="min-h-screen bg-background text-foreground">
      <SiteMeta
        title="Password Entropy Calculator — Crack Time & Bit Strength | Kojie Tools"
        description="Calculate password entropy in bits, character set size, and estimated crack time at various hash rates (bcrypt, NTLM, MD5, SHA-256). Understand real password strength beyond arbitrary complexity rules. Free."
        keywords="password entropy calculator, password strength calculator entropy, how long to crack password, password bits of entropy, password security calculator, bcrypt crack time, ntlm crack time, password analysis"
      />
      <div className="max-w-3xl mx-auto px-4 py-10 space-y-8">
        <div>
          <div className="flex items-center gap-3 mb-2">
            <div className="p-2 rounded-xl bg-emerald-500/10 border border-emerald-500/20">
              <Lock className="w-6 h-6 text-emerald-400" />
            </div>
            <div>
              <h1 className="text-2xl font-bold text-foreground">Password Entropy Calculator</h1>
              <p className="text-sm text-muted-foreground">Shannon entropy · Crack time · Character set analysis · Hash rate comparison</p>
            </div>
          </div>
          <div className="bg-card border border-emerald-500/15 rounded-xl p-3 flex gap-2 text-xs text-muted-foreground mt-3">
            <Info className="w-3.5 h-3.5 text-emerald-400 shrink-0 mt-0.5" />
            <span>Entropy = length × log₂(charset size). A password is only as strong as the worst realistic attack against it — not against brute force alone, but against dictionary attacks with the appropriate hash rate for the storage mechanism protecting it. NIST SP 800-63B recommends ≥ 80 bits of entropy for high-security credentials.</span>
          </div>
        </div>

        <div className="bg-card border border-border rounded-xl p-5 space-y-4">
          <div className="flex gap-2">
            {(["auto", "manual"] as const).map(m => (
              <button key={m} onClick={() => setMode(m)}
                className={`px-3 py-1.5 rounded-lg border text-xs font-mono transition-colors ${mode === m ? "bg-emerald-500/15 border-emerald-500/40 text-emerald-300" : "bg-background border-border text-muted-foreground hover:border-emerald-500/30"}`}>
                {m === "auto" ? "Auto-detect from password" : "Manual (length + charset)"}
              </button>
            ))}
          </div>

          {mode === "auto" ? (
            <div>
              <label className="text-xs font-mono text-muted-foreground uppercase tracking-wider block mb-1">Password</label>
              <div className="flex gap-2">
                <input
                  type={showPwd ? "text" : "password"}
                  value={pwd}
                  onChange={e => setPwd(e.target.value)}
                  className="flex-1 bg-background border border-border rounded-lg px-3 py-2 text-sm font-mono text-foreground focus:border-emerald-500 focus:outline-none"
                  placeholder="Enter a password to analyze..."
                  autoComplete="off"
                />
                <button onClick={() => setShowPwd(s => !s)} className="px-3 py-2 rounded-lg border border-border text-xs text-muted-foreground hover:text-foreground transition-colors">
                  {showPwd ? "Hide" : "Show"}
                </button>
              </div>
              <p className="text-[10px] text-muted-foreground mt-1">Password stays in your browser — never sent to any server.</p>
              <div className="flex flex-wrap gap-2 mt-3">
                {[
                  { k: "lower",   l: "a–z (26)" },
                  { k: "upper",   l: "A–Z (26)" },
                  { k: "digits",  l: "0–9 (10)" },
                  { k: "symbols", l: "Symbols (32)" },
                ].map(({ k, l }) => (
                  <span key={k} className={`text-xs px-2 py-0.5 rounded-full border font-mono ${(r.sets as Record<string,boolean>)[k] ? "bg-emerald-500/10 border-emerald-500/30 text-emerald-400" : "bg-white/5 border-border text-muted-foreground/40"}`}>
                    {(r.sets as Record<string,boolean>)[k] ? "✓" : "·"} {l}
                  </span>
                ))}
                <span className="text-xs text-muted-foreground self-center">= {r.charsetSize} chars</span>
              </div>
            </div>
          ) : (
            <div className="grid grid-cols-2 gap-4">
              <div>
                <label className="text-xs font-mono text-muted-foreground uppercase tracking-wider block mb-1">Password Length</label>
                <input type="number" value={manualLen} onChange={e => setManualLen(parseInt(e.target.value)||1)} min="1" max="200"
                  className="w-full bg-background border border-border rounded-lg px-3 py-2 text-sm font-mono text-foreground focus:border-emerald-500 focus:outline-none" />
              </div>
              <div>
                <label className="text-xs font-mono text-muted-foreground uppercase tracking-wider block mb-1">Charset Size</label>
                <div className="flex flex-wrap gap-1.5 mb-2">
                  {[26, 36, 62, 72, 95].map(n => (
                    <button key={n} onClick={() => setManualSize(n)}
                      className={`text-xs px-2 py-0.5 rounded-full border font-mono transition-colors ${manualSize === n ? "bg-emerald-500/15 border-emerald-500/40 text-emerald-300" : "bg-background border-border text-muted-foreground"}`}>
                      {n}
                    </button>
                  ))}
                </div>
                <input type="number" value={manualSize} onChange={e => setManualSize(parseInt(e.target.value)||1)} min="2" max="65536"
                  className="w-full bg-background border border-border rounded-lg px-3 py-2 text-sm font-mono text-foreground focus:border-emerald-500 focus:outline-none" />
              </div>
            </div>
          )}
        </div>

        <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
          {[
            { label: "Entropy", value: `${r.bits.toFixed(1)} bits`, color: r.g.color },
            { label: "Strength", value: r.g.label, color: r.g.color },
            { label: "Length", value: `${r.length} chars` },
            { label: "Charset", value: `${r.charsetSize} chars` },
          ].map(k => (
            <div key={k.label} className="bg-card border border-border rounded-xl p-3">
              <p className="text-[10px] font-mono text-muted-foreground uppercase tracking-wider mb-1">{k.label}</p>
              <p className={`text-lg font-mono font-bold ${k.color ?? "text-foreground"}`}>{k.value}</p>
            </div>
          ))}
        </div>

        <div className="bg-card border border-border rounded-xl p-4">
          <div className="flex items-center gap-2 mb-2">
            <div className="flex-1 h-2.5 bg-white/10 rounded-full overflow-hidden">
              <div className={`h-full rounded-full transition-all duration-500 ${r.g.bg}`} style={{ width: `${Math.min(100, r.bits * 100/128)}%` }} />
            </div>
            <span className="text-xs font-mono text-muted-foreground">{r.bits.toFixed(1)} / 128 bits</span>
          </div>
          <p className="text-xs text-muted-foreground">
            {r.bits < 40 ? <span className="flex items-center gap-1 text-red-400"><AlertTriangle className="w-3.5 h-3.5" /> Very weak — trivially cracked offline. Use a password manager to generate ≥ 80 bits.</span>
            : r.bits < 60 ? <span className="flex items-center gap-1 text-yellow-400"><AlertTriangle className="w-3.5 h-3.5" /> Marginal — at risk from offline attack on fast hashes. Increase length or charset.</span>
            : r.bits < 80 ? <span className="flex items-center gap-1 text-primary">Acceptable for low-risk accounts. For high-value systems, target ≥ 80 bits (NIST SP 800-63B).</span>
            : <span className="flex items-center gap-1 text-green-400"><CheckCircle className="w-3.5 h-3.5" /> Meets NIST SP 800-63B high-security credential entropy guidance (≥ 80 bits).</span>}
          </p>
        </div>

        <div className="bg-card border border-border rounded-xl overflow-hidden">
          <div className="px-4 py-2.5 border-b border-border bg-background/50">
            <p className="text-xs font-mono font-bold text-muted-foreground uppercase tracking-wider">Estimated crack time by attack scenario</p>
          </div>
          <div className="divide-y divide-border/50">
            {r.crackTimes.map(row => (
              <div key={row.label} className="px-4 py-3">
                <div className="flex items-start justify-between gap-4">
                  <div>
                    <p className="text-sm font-semibold text-foreground">{row.label}</p>
                    <p className="text-[10px] text-muted-foreground">{row.note}</p>
                  </div>
                  <p className={`text-sm font-mono font-bold shrink-0 ${row.secs < 86400 ? "text-red-400" : row.secs < 31_536_000 ? "text-yellow-400" : "text-green-400"}`}>
                    {row.timeStr}
                  </p>
                </div>
              </div>
            ))}
          </div>
        </div>

        <div className="bg-card border border-border rounded-xl p-4 text-xs text-muted-foreground space-y-1.5">
          <p className="font-semibold text-foreground/80">NIST SP 800-63B & 800-171 Guidance</p>
          <p>NIST 800-63B §5.1.1 requires memorized secrets (passwords) to be at least 8 characters. NIST explicitly <em>discourages</em> complexity requirements (mixed case, symbols) in favor of length — a 20-character passphrase of common words has more entropy than an 8-character "complex" password. NIST 800-171 req. 3.13.10 mandates employing cryptographic mechanisms to protect CUI-relevant credentials — bcrypt (work factor ≥ 12), scrypt, or Argon2id are compliant; MD5 and SHA-1 are not.</p>
        </div>
      </div>
    </div>
  );
}
