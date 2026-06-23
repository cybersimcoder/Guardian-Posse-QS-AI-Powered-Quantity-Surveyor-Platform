import { useEffect, useState } from "react";
import { ShieldCheck, Hash, Terminal, AlertTriangle, CheckCircle2, Copy, Loader2, KeyRound } from "lucide-react";
import Header from "@/components/Header";
import Footer from "@/components/Footer";
import { fetchVerifierHashes, VERIFIER_HASHES_URL, type VerifierHashes } from "@/lib/api";

function CopyButton({ value, label }: { value: string; label: string }) {
  const [copied, setCopied] = useState(false);
  return (
    <button
      type="button"
      onClick={async () => {
        try {
          await navigator.clipboard.writeText(value);
          setCopied(true);
          setTimeout(() => setCopied(false), 1500);
        } catch {
          /* clipboard unavailable — no-op */
        }
      }}
      className="inline-flex items-center gap-1.5 rounded-md border border-border px-2 py-1 text-xs font-medium text-muted-foreground hover:text-foreground hover:border-foreground/30 transition-colors"
      aria-label={`Copy ${label}`}
      data-testid={`button-copy-${label}`}
    >
      {copied ? <CheckCircle2 className="w-3.5 h-3.5 text-primary" /> : <Copy className="w-3.5 h-3.5" />}
      {copied ? "Copied" : "Copy"}
    </button>
  );
}

export default function Verify() {
  const [data, setData] = useState<VerifierHashes | null>(null);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    document.title = "Verifier integrity — Verified Legal AI";
    fetchVerifierHashes()
      .then(setData)
      .catch((e) => setError(e?.message ?? "Failed to load verifier hashes."));
  }, []);

  return (
    <div className="min-h-[100dvh] flex flex-col bg-background">
      <Header />
      <main className="flex-1">
        <div className="container mx-auto px-4 md:px-8 py-12 md:py-16 max-w-3xl">
          <div className="flex items-center gap-2.5 mb-3">
            <ShieldCheck className="w-5 h-5 text-primary" />
            <span className="text-xs font-semibold uppercase tracking-wider text-muted-foreground">
              Verifier integrity
            </span>
          </div>
          <h1 className="font-serif text-3xl md:text-4xl font-semibold tracking-tight mb-4">
            Don&apos;t trust our verifier — check it.
          </h1>
          <p className="text-muted-foreground leading-relaxed mb-3">
            The compliance audit-pack download ships two zero-dependency offline verifiers
            (<code className="text-foreground">verify-bundle.html</code> and{" "}
            <code className="text-foreground">verify-bundle.mjs</code>) alongside the run data, so an
            auditor can re-verify every run with no repo access and no network calls.
          </p>
          <p className="text-muted-foreground leading-relaxed mb-8">
            But a careful auditor should ask: <em>how do I know the verifier you handed me wasn&apos;t
            doctored to always say PASS?</em> Below are the <strong className="text-foreground">canonical
            sha256 hashes</strong> of those exact files, served live from this site — independent of any
            archive you downloaded. Recompute the hashes of the files in your download and confirm they
            match these. If they don&apos;t, don&apos;t trust the result.
          </p>

          {/* Published hashes */}
          <section className="rounded-xl border border-border bg-card p-5 md:p-6 mb-8">
            <div className="flex items-center gap-2 mb-4">
              <Hash className="w-4 h-4 text-primary" />
              <h2 className="font-serif text-lg font-medium">Canonical hashes (sha256)</h2>
            </div>

            {error && (
              <div className="space-y-3" data-testid="text-error">
                <div className="flex items-start gap-2.5 rounded-lg border border-destructive/40 bg-destructive/10 p-3 text-sm">
                  <AlertTriangle className="w-4 h-4 text-destructive shrink-0 mt-0.5" />
                  <div className="space-y-1.5">
                    <p className="text-foreground font-medium">
                      Could not confirm the canonical hashes — treat the bundled verifier as
                      unverified.
                    </p>
                    <p className="text-muted-foreground">
                      Do <strong className="text-foreground">not</strong> trust a PASS from the
                      offline verifier until you confirm its hashes independently. The absence of
                      these published hashes does not mean the verifier is fine — it means this site
                      could not vouch for it right now.
                    </p>
                    <p className="text-muted-foreground text-xs">Reason: {error}</p>
                  </div>
                </div>
                <div className="rounded-lg border border-border bg-background p-3 text-xs text-muted-foreground space-y-2">
                  <p>
                    Fetch the canonical hashes directly (this may load even when the page&apos;s live
                    fetch failed — e.g. CORS or a transient error):
                  </p>
                  <a
                    href={VERIFIER_HASHES_URL}
                    target="_blank"
                    rel="noreferrer"
                    className="text-foreground underline decoration-muted-foreground/40 underline-offset-4 hover:decoration-foreground break-all block"
                    data-testid="link-hashes-json-fallback"
                  >
                    {VERIFIER_HASHES_URL}
                  </a>
                  <p>
                    Then recompute your downloaded files&apos; hashes (commands below) and compare by
                    hand. If you cannot reach the URL above either, do not rely on the bundled
                    verifier.
                  </p>
                </div>
              </div>
            )}

            {!error && !data && (
              <div className="flex items-center gap-2 text-sm text-muted-foreground">
                <Loader2 className="w-4 h-4 animate-spin" /> Loading published hashes…
              </div>
            )}

            {data && (
              <div className="space-y-4">
                {data.verifiers.map((v) => (
                  <div key={v.file} className="rounded-lg border border-border bg-background p-4" data-testid={`row-hash-${v.file}`}>
                    <div className="flex items-center justify-between gap-3 mb-2">
                      <code className="text-sm font-medium text-foreground">{v.file}</code>
                      <span className="text-[11px] text-muted-foreground">{v.bytes.toLocaleString()} bytes</span>
                    </div>
                    <div className="flex items-center gap-3">
                      <code className="text-xs break-all text-muted-foreground flex-1" data-testid={`text-sha256-${v.file}`}>
                        {v.sha256}
                      </code>
                      <CopyButton value={v.sha256} label={v.file} />
                    </div>
                  </div>
                ))}
                <p className="text-xs text-muted-foreground pt-1">
                  Machine-readable JSON:{" "}
                  <a
                    href={VERIFIER_HASHES_URL}
                    target="_blank"
                    rel="noreferrer"
                    className="text-foreground underline decoration-muted-foreground/40 underline-offset-4 hover:decoration-foreground break-all"
                    data-testid="link-hashes-json"
                  >
                    {VERIFIER_HASHES_URL}
                  </a>
                </p>
              </div>
            )}
          </section>

          {/* Detached signature */}
          {data?.signature && (
            <section className="rounded-xl border border-border bg-card p-5 md:p-6 mb-8" data-testid="section-signature">
              <div className="flex items-center gap-2 mb-3">
                <KeyRound className="w-4 h-4 text-primary" />
                <h2 className="font-serif text-lg font-medium">Signed, not just served</h2>
              </div>
              <p className="text-sm text-muted-foreground leading-relaxed mb-4">
                Hashes only help if you trust the surface serving them. The list above is also
                covered by a detached <strong className="text-foreground">{data.signature.algorithm}</strong>{" "}
                signature, so swapping in a doctored verifier <em>and</em> matching hashes also
                requires forging the signature. The signing key&apos;s public half is published in
                version control — verify against that, not the value in the live response.
              </p>

              <div className="space-y-3">
                <div className="rounded-lg border border-border bg-background p-4">
                  <div className="text-[11px] uppercase tracking-wider text-muted-foreground mb-1">Key ID (sha256 of SPKI DER)</div>
                  <div className="flex items-center gap-3">
                    <code className="text-xs break-all text-muted-foreground flex-1" data-testid="text-key-id">{data.signature.keyId}</code>
                    <CopyButton value={data.signature.keyId} label="key-id" />
                  </div>
                </div>
                <div className="rounded-lg border border-border bg-background p-4">
                  <div className="text-[11px] uppercase tracking-wider text-muted-foreground mb-1">Signature (base64)</div>
                  <div className="flex items-center gap-3">
                    <code className="text-xs break-all text-muted-foreground flex-1" data-testid="text-signature">{data.signature.signature}</code>
                    <CopyButton value={data.signature.signature} label="signature" />
                  </div>
                </div>
                <p className="text-xs text-muted-foreground">
                  Public key (fixed, version-controlled):{" "}
                  <a
                    href={data.signature.publicKeyUrl}
                    target="_blank"
                    rel="noreferrer"
                    className="text-foreground underline decoration-muted-foreground/40 underline-offset-4 hover:decoration-foreground break-all"
                    data-testid="link-public-key"
                  >
                    {data.signature.publicKeyUrl}
                  </a>
                </p>
              </div>

              <div className="mt-4">
                <p className="text-sm text-foreground font-medium mb-2">Verify offline (Node — built-in crypto only):</p>
                <pre className="rounded-lg border border-border bg-background p-3 overflow-x-auto text-xs text-foreground">
{`# 1. Save the live response and the published public key locally
curl -s ${VERIFIER_HASHES_URL} > resp.json
curl -s <origin>${data.signature.publicKeyUrl} > verifier-signing-key.pub.pem

# 2. Verify the detached signature (exit 0 = valid)
node -e "const c=require('crypto'),fs=require('fs');\\
const r=JSON.parse(fs.readFileSync('resp.json'));\\
const k=c.createPublicKey(fs.readFileSync('verifier-signing-key.pub.pem'));\\
process.exit(c.verify(null,Buffer.from(r.signature.signedMessage),k,\\
  Buffer.from(r.signature.signature,'base64'))?0:1)"`}
                </pre>
                <p className="text-xs text-muted-foreground mt-2 leading-relaxed">
                  {data.signature.signedMessageSpec}
                </p>
              </div>
            </section>
          )}

          {/* How to cross-check */}
          <section className="rounded-xl border border-border bg-card p-5 md:p-6 mb-8">
            <div className="flex items-center gap-2 mb-4">
              <Terminal className="w-4 h-4 text-primary" />
              <h2 className="font-serif text-lg font-medium">Recompute &amp; compare</h2>
            </div>
            <ol className="space-y-4 text-sm text-muted-foreground">
              <li>
                <span className="text-foreground font-medium">1.</span> Unzip the audit pack you
                downloaded so <code className="text-foreground">verify-bundle.html</code> and{" "}
                <code className="text-foreground">verify-bundle.mjs</code> sit in the current folder.
              </li>
              <li>
                <span className="text-foreground font-medium">2.</span> Recompute their sha256:
                <pre className="mt-2 rounded-lg border border-border bg-background p-3 overflow-x-auto text-xs text-foreground">
{`# macOS / Linux
shasum -a 256 verify-bundle.html verify-bundle.mjs
# Linux (alternative)
sha256sum verify-bundle.html verify-bundle.mjs
# Windows
certutil -hashfile verify-bundle.html SHA256
certutil -hashfile verify-bundle.mjs SHA256`}
                </pre>
              </li>
              <li>
                <span className="text-foreground font-medium">3.</span> Confirm each value matches the
                canonical hash above (and the JSON endpoint). All three must agree: this page == the
                bundled README == your own recompute. Only then trust a PASS from the bundled verifier.
              </li>
            </ol>
          </section>

          <div className="rounded-lg border border-border bg-muted/40 p-4 text-xs text-muted-foreground leading-relaxed">
            <strong className="text-foreground">Honesty:</strong> publishing these hashes lets you detect a
            tampered verifier; it is not a substitute for a trusted distribution channel. The hashes are
            served over HTTPS from this deployment — verify the connection is genuine. The audit pack
            itself is tamper-<em>evident</em>, not tamper-proof.
          </div>
        </div>
      </main>
      <Footer />
    </div>
  );
}
