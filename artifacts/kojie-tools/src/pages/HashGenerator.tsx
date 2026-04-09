import { useState, useCallback } from "react";
import SiteMeta from "@/components/SiteMeta";
import { Hash, Copy, Check, Upload, Info, AlertTriangle } from "lucide-react";

type Algo = "SHA-256" | "SHA-512" | "SHA-1" | "SHA-384";
const ALGOS: Algo[] = ["SHA-256", "SHA-512", "SHA-384", "SHA-1"];

async function digest(algo: Algo, data: ArrayBuffer): Promise<string> {
  const hash = await crypto.subtle.digest(algo, data);
  return Array.from(new Uint8Array(hash)).map(b => b.toString(16).padStart(2, "0")).join("");
}

function toBase64(hex: string): string {
  const bytes = new Uint8Array(hex.match(/.{1,2}/g)!.map(h => parseInt(h, 16)));
  return btoa(String.fromCharCode(...bytes));
}

interface HashResult { algo: Algo; hex: string; base64: string }

const KNOWN_HASHES: Record<string, string> = {
  "e3b0c44298fc1c149afbf4c8996fb92427ae41e4649b934ca495991b7852b855": "SHA-256 of empty string",
  "a69f73cca23a9ac5c8b567dc185a756e97c982164fe25859e0d1dcc1475c80a615b2123af1f5f94c11e3e9402c3ac558f500199d95b6d3e301758586281dcd26": "SHA-512 of empty string",
  "da39a3ee5e6b4b0d3255bfef95601890afd80709": "SHA-1 of empty string",
};

const WELL_KNOWN = [
  { label: "empty string", text: "" },
  { label: `"hello world"`, text: "hello world" },
  { label: `"admin"`, text: "admin" },
  { label: `"password"`, text: "password" },
];

export default function HashGenerator() {
  const [input, setInput] = useState("");
  const [results, setResults] = useState<HashResult[]>([]);
  const [copied, setCopied] = useState<string | null>(null);
  const [computing, setComputing] = useState(false);
  const [fileName, setFileName] = useState<string | null>(null);
  const [compareHash, setCompareHash] = useState("");
  const [matchAlgo, setMatchAlgo] = useState<Algo | null>(null);

  const computeFromBuffer = useCallback(async (buf: ArrayBuffer, name?: string) => {
    setComputing(true);
    if (name) setFileName(name);
    const r: HashResult[] = [];
    for (const algo of ALGOS) {
      const hex = await digest(algo, buf);
      r.push({ algo, hex, base64: toBase64(hex) });
    }
    setResults(r);
    setComputing(false);
  }, []);

  const computeFromText = useCallback(async (text: string) => {
    setFileName(null);
    const enc = new TextEncoder();
    await computeFromBuffer(enc.encode(text).buffer, undefined);
  }, [computeFromBuffer]);

  const handleFile = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    const reader = new FileReader();
    reader.onload = ev => computeFromBuffer(ev.target!.result as ArrayBuffer, file.name);
    reader.readAsArrayBuffer(file);
  };

  const copy = (str: string, key: string) => {
    navigator.clipboard.writeText(str);
    setCopied(key); setTimeout(() => setCopied(null), 2000);
  };

  const compare = compareHash.trim().toLowerCase();
  const matchResult = compare.length > 10 ? results.find(r => r.hex === compare) : null;
  const knownMatch = compare ? KNOWN_HASHES[compare] : null;

  return (
    <div className="min-h-screen bg-background text-foreground">
      <SiteMeta
        title="Hash Generator — SHA-256, SHA-512, SHA-384, SHA-1 | Kojie Tools"
        description="Generate SHA-256, SHA-512, SHA-384, and SHA-1 hashes from text or files. Compare against known hashes for file integrity verification. All computation is client-side using the Web Crypto API. Free."
        keywords="sha256 calculator online, hash generator, sha256 hash generator, file hash checker, sha512 calculator, hash integrity checker, checksum calculator, web crypto hash"
      />
      <div className="max-w-3xl mx-auto px-4 py-10 space-y-8">
        <div>
          <div className="flex items-center gap-3 mb-2">
            <div className="p-2 rounded-xl bg-emerald-500/10 border border-emerald-500/20">
              <Hash className="w-6 h-6 text-emerald-400" />
            </div>
            <div>
              <h1 className="text-2xl font-bold text-foreground">Hash Generator</h1>
              <p className="text-sm text-muted-foreground">SHA-256 · SHA-512 · SHA-384 · SHA-1 · File integrity · Web Crypto API (client-side only)</p>
            </div>
          </div>
          <div className="bg-card border border-emerald-500/15 rounded-xl p-3 flex gap-2 text-xs text-muted-foreground mt-3">
            <Info className="w-3.5 h-3.5 text-emerald-400 shrink-0 mt-0.5" />
            <span>All hashing is performed client-side using the browser's built-in Web Crypto API — no data is sent to any server. SHA-256 and SHA-512 are FIPS 180-4 compliant. Use SHA-256 or SHA-512 for new systems — SHA-1 is deprecated (collision attacks demonstrated 2017) but shown for legacy verification.</span>
          </div>
        </div>

        <div className="bg-card border border-border rounded-xl p-5 space-y-4">
          <div>
            <label className="text-xs font-mono text-muted-foreground uppercase tracking-wider block mb-1">Input text</label>
            <textarea value={input} onChange={e => { setInput(e.target.value); if (e.target.value) computeFromText(e.target.value); else setResults([]); }}
              rows={3} placeholder="Paste text to hash..."
              className="w-full bg-background border border-border rounded-lg px-3 py-2 text-sm font-mono text-foreground focus:border-emerald-500 focus:outline-none resize-none" />
          </div>
          <div className="flex flex-wrap gap-2">
            <span className="text-xs text-muted-foreground self-center">Quick:</span>
            {WELL_KNOWN.map(w => (
              <button key={w.label} onClick={() => { setInput(w.text); computeFromText(w.text); }}
                className="text-xs px-2 py-1 rounded-full bg-emerald-500/5 border border-emerald-500/20 text-emerald-400 hover:bg-emerald-500/15 font-mono transition-colors">
                {w.label}
              </button>
            ))}
          </div>
          <div className="border-t border-border/50 pt-3">
            <label className="text-xs font-mono text-muted-foreground uppercase tracking-wider block mb-2">Or hash a file</label>
            <label className="flex items-center gap-2 cursor-pointer px-3 py-2 rounded-lg border border-dashed border-border hover:border-emerald-500/40 bg-background transition-colors w-fit">
              <Upload className="w-4 h-4 text-emerald-400" />
              <span className="text-xs text-muted-foreground">{fileName ?? "Choose file…"}</span>
              <input type="file" className="hidden" onChange={handleFile} />
            </label>
          </div>
        </div>

        {computing && (
          <div className="flex items-center gap-2 text-sm text-muted-foreground">
            <div className="w-4 h-4 border-2 border-emerald-500/30 border-t-emerald-400 rounded-full animate-spin" />
            Computing hashes…
          </div>
        )}

        {results.length > 0 && (
          <div className="space-y-3">
            {results.map(r => (
              <div key={r.algo} className="bg-card border border-border rounded-xl p-4 space-y-2">
                <div className="flex items-center gap-2">
                  <span className="text-xs font-mono font-bold text-emerald-400 w-20">{r.algo}</span>
                  <span className="text-[10px] text-muted-foreground">{r.hex.length * 4} bits · {r.hex.length / 2} bytes</span>
                  {r.algo === "SHA-1" && <span className="text-[9px] px-1.5 py-0.5 rounded-full bg-red-500/10 border border-red-500/30 text-red-400 font-mono">DEPRECATED</span>}
                </div>
                {(["hex", "base64"] as const).map(fmt => (
                  <div key={fmt} className="flex items-center gap-2 bg-background rounded-lg px-3 py-2">
                    <span className="text-[10px] font-mono text-muted-foreground w-10 shrink-0">{fmt}</span>
                    <code className="text-xs font-mono text-foreground/80 flex-1 break-all">{fmt === "hex" ? r.hex : r.base64}</code>
                    <button onClick={() => copy(fmt === "hex" ? r.hex : r.base64, `${r.algo}-${fmt}`)} className="text-muted-foreground hover:text-foreground shrink-0">
                      {copied === `${r.algo}-${fmt}` ? <Check className="w-3.5 h-3.5 text-emerald-400" /> : <Copy className="w-3.5 h-3.5" />}
                    </button>
                  </div>
                ))}
              </div>
            ))}
          </div>
        )}

        <div className="bg-card border border-border rounded-xl p-5 space-y-3">
          <p className="text-xs font-semibold text-emerald-400 uppercase tracking-wider">Hash Compare / File Integrity Verification</p>
          <p className="text-xs text-muted-foreground">Paste an expected hash from a download page to verify a file or value matches.</p>
          <input value={compareHash} onChange={e => setCompareHash(e.target.value)}
            className="w-full bg-background border border-border rounded-lg px-3 py-2 text-xs font-mono text-foreground focus:border-emerald-500 focus:outline-none"
            placeholder="Paste expected hash here…" />
          {compare.length > 10 && (
            <div className={`rounded-lg p-3 flex gap-2 text-xs ${matchResult ? "bg-green-500/10 border border-green-500/30 text-green-300" : results.length > 0 ? "bg-red-500/10 border border-red-500/30 text-red-300" : "bg-white/5 border border-border text-muted-foreground"}`}>
              {matchResult
                ? <><Check className="w-3.5 h-3.5 shrink-0 mt-0.5" /> MATCH — {matchResult.algo} verified. File/value integrity confirmed.</>
                : results.length > 0
                ? <><AlertTriangle className="w-3.5 h-3.5 shrink-0 mt-0.5" /> NO MATCH — hash does not match any computed value. The file may be corrupted or tampered.</>
                : "Enter text or a file above to compare."}
            </div>
          )}
          {knownMatch && <p className="text-xs text-yellow-400">⚠ Known pattern: {knownMatch}</p>}
        </div>

        <div className="bg-card border border-border rounded-xl p-4 text-xs text-muted-foreground space-y-1.5">
          <p className="font-semibold text-foreground/80">Security Guidance</p>
          <p>Use SHA-256 (256-bit) for checksums, digital signatures, HMAC, and certificate fingerprints. Use SHA-512 (512-bit) for maximum security margin or when hashing large files. SHA-1 is deprecated by NIST (SP 800-131A Rev 2) — use only for legacy compatibility verification, never for new designs. NIST 800-171 req. 3.13.8 mandates FIPS-approved cryptographic algorithms — SHA-256 and SHA-512 are FIPS 140-3 approved; MD5 and SHA-1 are not approved for new use.</p>
        </div>
      </div>
    </div>
  );
}

