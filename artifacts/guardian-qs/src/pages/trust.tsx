import { useEffect } from "react";
import { Link } from "wouter";
import {
  ShieldCheck, Network, Shapes, GitBranch, KeySquare, Boxes,
  CheckCircle2, ArrowRight, FileText, Cable, Cpu,
} from "lucide-react";

const teal = "#00c8a0";
const gold = "#d4a843";
const bg = "#080b0d";
const card = "#0f1316";
const border = "rgba(255,255,255,0.08)";
const muted = "rgba(255,255,255,0.55)";
const text = "rgba(255,255,255,0.92)";
const blue = "#60a5fa";
const violet = "#a78bfa";

const standardsLadder: { regime: string; posture: string; color: string; clauses: string; note: string }[] = [
  { regime: "Nuclear D&D", posture: "Built", color: teal, clauses: "MARSSIM · NUREG-1575 · 10 CFR 20.1402 / 50.59 · ASME NQA-1", note: "Each regulated number is computed from the cited clause and unit-tested against the standard's own worked examples; the full Merkle-rooted evidence bundle is partially shipped." },
  { regime: "Industrial automation", posture: "Built", color: teal, clauses: "IEEE 519 · IEC 61511 · LOPA · NEMA", note: "Deterministic calculators coded directly from each standard; the agent layer never generates the regulated number." },
  { regime: "Verified legal AI", posture: "Built", color: teal, clauses: "ABA Model Rules · NIST AI RMF · EU AI Act", note: "Every run emits a per-run regulatory evidence bundle mapping the answer to each framework; citations are corpus-bound." },
  { regime: "Embedded / RTOS edge", posture: "Precondition met on host", color: blue, clauses: "DO-178C +330 / 331 · DO-326A / 356A · IEC 61508 / 62304", note: "A portable freestanding core and a re-derivable codec correctness/determinism gate are proven on the build host. On-target build, WCET/footprint, MC/DC coverage, and independent DER assessment are explicit gaps. DO-254 (hardware) is partner-owned." },
  { regime: "Supply-chain cyber maturity", posture: "Scoped · map published", color: gold, clauses: "CMMC 2.0 Level 2 · NIST SP 800-171", note: "The full 110-control mapping is published; internal policy drafts are not yet org-adopted and no independent C3PAO assessment has been performed." },
  { regime: "Formal methods", posture: "Proven · properties only", color: violet, clauses: "Isabelle/HOL — VeriGate trust · LegalVerify compliance", note: "Machine-checked, sorry-free proofs of the stated properties (monotonicity, severity-gating, no-outvote). A proven property is not a fielded-performance guarantee." },
];

export default function Trust() {
  useEffect(() => {
    const prev = document.title;
    document.title = "Verification & Trust — Guardian Posse QS";

    const ensureMeta = (name: string, content: string) => {
      let el = document.querySelector(`meta[name="${name}"]`) as HTMLMetaElement | null;
      if (!el) {
        el = document.createElement("meta");
        el.setAttribute("name", name);
        document.head.appendChild(el);
      }
      el.setAttribute("content", content);
      return el;
    };
    const m1 = ensureMeta(
      "description",
      "Guardian Posse QS verification model: ontology-aligned typed model, SHACL-style constraint shapes, PROV-O provenance graph, and SHA-256 Merkle-rooted evidence bundles for nuclear D&D engineering reports."
    );
    const m2 = ensureMeta(
      "robots",
      "index,follow"
    );
    return () => {
      document.title = prev;
      m1.remove();
      m2.remove();
    };
  }, []);

  return (
    <div style={{
      background: bg, color: text, minHeight: "100vh",
      fontFamily: "'DM Sans', system-ui, sans-serif",
    }}>
      {/* ── Public top bar ───────────────────────────────────────────── */}
      <header style={{
        position: "sticky", top: 0, zIndex: 50,
        background: "rgba(8,11,13,0.85)", backdropFilter: "blur(10px)",
        borderBottom: `1px solid ${border}`,
        padding: "14px 28px",
        display: "flex", alignItems: "center", justifyContent: "space-between", gap: 16,
      }}>
        <div style={{ display: "flex", alignItems: "center", gap: 10 }}>
          <div style={{
            width: 32, height: 32, borderRadius: 8,
            background: `${gold}15`, border: `1px solid ${gold}55`,
            display: "flex", alignItems: "center", justifyContent: "center",
          }}>
            <ShieldCheck size={16} color={gold} />
          </div>
          <div>
            <div style={{ fontWeight: 700, fontSize: 13, letterSpacing: "0.04em", lineHeight: 1 }}>
              GUARDIAN POSSE QS
            </div>
            <div style={{ fontSize: 10, color: muted, fontFamily: "ui-monospace, monospace", marginTop: 2 }}>
              VERIFIED · NUCLEAR D&amp;D ENGINEERING
            </div>
          </div>
        </div>
        <nav style={{ display: "flex", alignItems: "center", gap: 18, fontSize: 13 }}>
          <Link href="/about" style={{ color: muted, textDecoration: "none" }}>About</Link>
          <Link
            href="/intelligence"
            style={{
              display: "inline-flex", alignItems: "center", gap: 6,
              padding: "8px 14px", borderRadius: 8,
              background: teal, color: "#001310", fontWeight: 600,
              textDecoration: "none",
            }}
          >
            See the live platform <ArrowRight size={14} />
          </Link>
        </nav>
      </header>

      {/* ── Hero ─────────────────────────────────────────────────────── */}
      <section style={{ padding: "72px 28px 40px", maxWidth: 1100, margin: "0 auto" }}>
        <div style={{
          display: "inline-flex", alignItems: "center", gap: 8,
          padding: "6px 12px", borderRadius: 999,
          background: `${teal}10`, border: `1px solid ${teal}44`,
          fontSize: 11, color: teal, fontFamily: "ui-monospace, monospace",
          letterSpacing: "0.12em", marginBottom: 28,
        }}>
          <span style={{ width: 6, height: 6, borderRadius: 999, background: teal }} />
          VERIFICATION &amp; TRUST · ZERO TRUST POSTURE
        </div>
        <h1 style={{
          fontFamily: "'Cormorant Garamond', serif",
          fontSize: 56, fontWeight: 500, lineHeight: 1.05,
          margin: "0 0 18px", maxWidth: 900,
        }}>
          The audit trail is the product. <em style={{ color: gold }}>Everything else is presentation.</em>
        </h1>
        <p style={{ color: muted, maxWidth: 720, fontSize: 16, lineHeight: 1.6, margin: 0 }}>
          Guardian Posse QS is a nuclear decommissioning platform built on an{" "}
          <strong style={{ color: text }}>ontology-aligned typed model</strong> of the regs and instruments,
          gated by <strong style={{ color: text }}>SHACL-style constraint shapes</strong>, anchored in{" "}
          <strong style={{ color: text }}>4× independent verification</strong>, and sealed with a{" "}
          <strong style={{ color: text }}>SHA-256 Merkle root</strong> — so any auditor can re-derive the
          proof from the evidence bundle that ships with the report.
        </p>
      </section>

      {/* ── Three-pillar promise strip ───────────────────────────────── */}
      <section style={{ padding: "16px 28px 48px", maxWidth: 1100, margin: "0 auto" }}>
        <div style={{
          display: "grid",
          gridTemplateColumns: "repeat(auto-fit, minmax(260px, 1fr))",
          gap: 14,
        }}>
          {[
            {
              icon: Network, color: teal, eyebrow: "OWL · RDF aligned",
              title: "Domain Ontology",
              body: "NUREG, MARSSIM, 10 CFR, instrument families, isotopes and survey units are modeled as typed concepts in a queryable schema — same vocabulary across every project.",
            },
            {
              icon: Shapes, color: teal, eyebrow: "W3C SHACL-style",
              title: "Constraint Shapes",
              body: "Every value passes shape rules (units, range, instrument-class fit, MDA threshold) before it can be cited downstream. Failures are surfaced and logged.",
            },
            {
              icon: GitBranch, color: gold, eyebrow: "W3C PROV-O-style",
              title: "Provenance Graph",
              body: "Every report value carries a provenance edge: which measurement → which calculator version → which cited regulation clause. Re-derivation isn't a feature; it's a graph traversal.",
            },
            {
              icon: KeySquare, color: gold, eyebrow: "SHA-256 · Merkle root",
              title: "Tamper-Evident Receipts",
              body: "Each shape-validated value is hashed into a Merkle tree. The root accompanies the report; auditors verify it and re-derive any branch on their own machine.",
            },
            {
              icon: Boxes, color: teal, eyebrow: "Map · Reduce · Verify",
              title: "Sharded Analysis",
              body: "No single LLM call is trusted with a whole document or calc set. Inputs are split into clause- or tile-level shards; each shard runs SHACL-gated 4× consensus and emits its own receipt. Failed shards are quarantined.",
            },
            {
              icon: ShieldCheck, color: gold, eyebrow: "Audit · Re-derive · Cite",
              title: "Evidence Bundle",
              body: "Every report ships with a manifest + shapes + provenance + per-clause receipts + the Merkle root. Auditors don't take screenshots — they re-run the proof.",
            },
          ].map((c) => {
            const Ico = c.icon;
            return (
              <div key={c.title} style={{
                padding: "20px 18px", borderRadius: 14,
                background: card, border: `1px solid ${border}`,
                display: "flex", flexDirection: "column", gap: 10,
              }}>
                <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between" }}>
                  <div style={{
                    width: 34, height: 34, borderRadius: 9,
                    background: `${c.color}14`, border: `1px solid ${c.color}55`,
                    display: "flex", alignItems: "center", justifyContent: "center", color: c.color,
                  }}>
                    <Ico size={16} />
                  </div>
                  <span style={{
                    fontFamily: "ui-monospace, monospace", fontSize: 9.5,
                    letterSpacing: "1.2px", color: muted, opacity: 0.85,
                  }}>{c.eyebrow}</span>
                </div>
                <div style={{
                  fontFamily: "'Cormorant Garamond', serif", fontSize: 22,
                  fontWeight: 600, lineHeight: 1.15, color: text,
                }}>{c.title}</div>
                <div style={{ fontSize: 13, color: muted, lineHeight: 1.55 }}>{c.body}</div>
              </div>
            );
          })}
        </div>
      </section>

      {/* ── What "4× consensus" actually means ───────────────────────── */}
      <section style={{ padding: "8px 28px 48px", maxWidth: 1100, margin: "0 auto" }}>
        <div style={{
          background: card, border: `1px solid ${border}`, borderRadius: 18,
          padding: "32px 28px 28px",
        }}>
          <div style={{ marginBottom: 22, textAlign: "center" }}>
            <div style={{ fontSize: 11, letterSpacing: "0.2em", color: gold, marginBottom: 10 }}>
              WHAT "4× CONSENSUS" ACTUALLY MEANS
            </div>
            <h2 style={{
              fontFamily: "'Cormorant Garamond', serif", fontSize: 32, fontWeight: 500,
              margin: "0 0 8px", lineHeight: 1.2,
            }}>
              Three mechanisms working together — <em style={{ color: gold }}>not LLMs nodding at each other.</em>
            </h2>
            <p style={{ color: muted, maxWidth: 680, margin: "0 auto", fontSize: 14, lineHeight: 1.55 }}>
              Due-diligence teams reasonably ask <em>which kind</em> of "verification" we mean. Here is the honest answer.
            </p>
          </div>

          <div style={{ display: "grid", gap: 10, maxWidth: 860, margin: "0 auto" }}>
            {[
              {
                ok: false, color: "#ef4444",
                label: "Agents reviewing each other's answers",
                body: "We do not count this as verification on its own. It comes free with any LLM tool and tells you nothing the model didn't already believe.",
              },
              {
                ok: true, color: teal,
                label: "Closed-form formulas coded directly from the cited NUREG / MARSSIM clause",
                body: "Each regulated calculation (WRS, Sign Test, DCGL_W, EMC, MDA) is implemented from the source standard and unit-tested against the worked examples in the standard itself. The math is deterministic; what we add is making the inputs and the clause-fit verifiable.",
              },
              {
                ok: true, color: teal,
                label: "Shape-validated inputs and outputs against the cited 10 CFR / NUREG / MARSSIM clause",
                body: "Each value is checked for required units, range, method and clause-fit before it can be cited downstream. Failures are surfaced and never reach the receipt that seals the report.",
              },
            ].map((row) => (
              <div key={row.label} style={{
                display: "flex", gap: 14, alignItems: "flex-start",
                padding: "14px 18px", borderRadius: 12,
                background: bg, border: `1px solid ${border}`,
              }}>
                <div style={{
                  flex: "0 0 auto", marginTop: 2,
                  width: 28, height: 28, borderRadius: 8,
                  background: `${row.color}12`, border: `1px solid ${row.color}55`,
                  display: "flex", alignItems: "center", justifyContent: "center", color: row.color,
                }}>
                  {row.ok ? <CheckCircle2 size={15} /> : <span style={{ fontSize: 16, lineHeight: 1, fontWeight: 700 }}>✕</span>}
                </div>
                <div style={{ flex: 1, minWidth: 0 }}>
                  <div style={{ color: text, fontSize: 14, fontWeight: 600, marginBottom: 3 }}>{row.label}</div>
                  <div style={{ color: muted, fontSize: 12.5, lineHeight: 1.55 }}>{row.body}</div>
                </div>
              </div>
            ))}
          </div>

          <div style={{
            marginTop: 18, padding: "12px 16px", borderRadius: 10,
            background: `${gold}08`, border: `1px solid ${gold}26`,
            maxWidth: 860, marginLeft: "auto", marginRight: "auto",
            fontSize: 12.5, color: muted, lineHeight: 1.55, textAlign: "center",
          }}>
            The four-LLM agent layer rides on top of all three — used to cross-check inputs and interpret
            free-text fields (operator notes, ADAMS narrative). It is <strong style={{ color: text }}>never</strong> the
            generator of a regulated number.
          </div>
        </div>
      </section>

      {/* ── The intelligence layer ───────────────────────────────────── */}
      <section style={{ padding: "8px 28px 48px", maxWidth: 1100, margin: "0 auto" }}>
        <div style={{ marginBottom: 16, textAlign: "center" }}>
          <div style={{ fontSize: 11, letterSpacing: "0.2em", color: teal, marginBottom: 8 }}>
            THE INTELLIGENCE LAYER
          </div>
          <h2 style={{
            fontFamily: "'Cormorant Garamond', serif", fontSize: 30, fontWeight: 500,
            margin: "0 0 8px", lineHeight: 1.2,
          }}>
            One verification engine, <em style={{ color: gold }}>start to seal.</em>
          </h2>
          <p style={{ color: muted, maxWidth: 720, margin: "0 auto", fontSize: 14, lineHeight: 1.55 }}>
            The regulated number itself is computed deterministically from the cited clause — the LLM layer never generates it. This is the verification engine that rides on top: it corroborates the inputs, gates the agreement, and seals the result before anything can be cited. Each stage is a real gate — not a label.
          </p>
        </div>
        <div style={{
          display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(240px, 1fr))", gap: 12,
        }}>
          {[
            { icon: Network, color: teal, step: "01 · PANEL", title: "Four-agent corroboration",
              body: "Four independent frontier models cross-check the inputs and interpret free-text (operator notes, ADAMS narrative) in parallel — SecuritySentinel (Grok), AiOracle (GPT-5), DataWizard (Gemini), ComplianceChief (Claude). They corroborate the work; they are never the generator of the regulated number." },
            { icon: CheckCircle2, color: teal, step: "02 · MATH GATES", title: "Four statistical gates",
              body: "Agent agreement must clear four gates before it counts: Coefficient of Variation (CV), Modified Z-score, Fleiss' Kappa (κ) and Quorum. Any failure is surfaced UNVERIFIED — never silently published." },
            { icon: ShieldCheck, color: gold, step: "03 · VERIGATE", title: "Two-tier verification gate",
              body: "An edge tier renders a fast, deterministic hot-path verdict; a deferred core re-derives the verdict from the source payload, fails closed on any mismatch, and never trusts a receipt's self-report." },
            { icon: Cable, color: gold, step: "04 · EVIDENCE RELAY", title: "Cross-platform audit",
              body: "Each sealed receipt can be relayed to the Guardian Posse platform (gpcybersecurity.com) for cross-platform audit. The relay transports and ledgers evidence — it does not re-derive — and stays dormant (local-only, nothing transmitted) until the cross-platform credential is configured." },
          ].map((c) => {
            const Ico = c.icon;
            return (
              <div key={c.step} style={{
                padding: "16px 18px", borderRadius: 12,
                background: card, border: `1px solid ${border}`,
              }}>
                <div style={{ display: "flex", alignItems: "center", gap: 10, marginBottom: 10 }}>
                  <div style={{
                    width: 30, height: 30, borderRadius: 8,
                    background: `${c.color}12`, border: `1px solid ${c.color}55`,
                    display: "flex", alignItems: "center", justifyContent: "center", color: c.color,
                  }}>
                    <Ico size={15} />
                  </div>
                  <span style={{
                    fontFamily: "ui-monospace, monospace", fontSize: 10,
                    letterSpacing: "1.2px", color: c.color,
                  }}>{c.step}</span>
                </div>
                <div style={{
                  fontFamily: "'Cormorant Garamond', serif", fontSize: 19,
                  fontWeight: 600, lineHeight: 1.15, color: text, marginBottom: 6,
                }}>{c.title}</div>
                <div style={{ fontSize: 12.5, color: muted, lineHeight: 1.55 }}>{c.body}</div>
              </div>
            );
          })}
        </div>
      </section>

      {/* ── Standards we are reaching for ────────────────────────────── */}
      <section style={{ padding: "8px 28px 48px", maxWidth: 1100, margin: "0 auto" }}>
        <div style={{ marginBottom: 16, textAlign: "center" }}>
          <div style={{ fontSize: 11, letterSpacing: "0.2em", color: teal, marginBottom: 8 }}>
            STANDARDS WE ARE REACHING FOR
          </div>
          <h2 style={{
            fontFamily: "'Cormorant Garamond', serif", fontSize: 30, fontWeight: 500,
            margin: "0 0 8px", lineHeight: 1.2,
          }}>
            Guardian Posse QS is the nuclear instance. <em style={{ color: gold }}>The same evidence discipline reaches further.</em>
          </h2>
          <p style={{ color: muted, maxWidth: 760, margin: "0 auto", fontSize: 14, lineHeight: 1.55 }}>
            The verification primitives — constraint shapes, provenance edges, a Merkle-rooted evidence bundle, a
            hash-chained audit trail, and machine-checked proofs — are standard-agnostic. What changes per regime is how
            far we have honestly earned the claim. Here is where each stands.
          </p>
        </div>
        <div style={{ display: "grid", gap: 10, maxWidth: 920, margin: "0 auto" }}>
          {standardsLadder.map((r) => (
            <div key={r.regime} style={{
              padding: "14px 18px", borderRadius: 12,
              background: card, border: `1px solid ${border}`, borderLeft: `2px solid ${r.color}`,
            }}>
              <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between", flexWrap: "wrap", gap: 8, marginBottom: 6 }}>
                <span style={{ fontFamily: "'Cormorant Garamond', serif", fontSize: 20, fontWeight: 600, color: text }}>{r.regime}</span>
                <span style={{
                  display: "inline-flex", alignItems: "center", gap: 6,
                  padding: "3px 10px", borderRadius: 999,
                  background: `${r.color}1f`, border: `1px solid ${r.color}`,
                  fontSize: 9.5, fontFamily: "ui-monospace, monospace", fontWeight: 700,
                  letterSpacing: "1px", color: r.color, textTransform: "uppercase",
                }}>{r.posture}</span>
              </div>
              <div style={{ fontSize: 10.5, color: muted, fontFamily: "ui-monospace, monospace", letterSpacing: "0.06em", marginBottom: 6 }}>{r.clauses}</div>
              <p style={{ fontSize: 13, color: muted, lineHeight: 1.55, margin: 0 }}>{r.note}</p>
            </div>
          ))}
        </div>
        <div style={{
          marginTop: 16, padding: "12px 16px", borderRadius: 10,
          background: `${gold}08`, border: `1px solid ${gold}26`,
          maxWidth: 920, marginLeft: "auto", marginRight: "auto",
          fontSize: 12.5, color: muted, lineHeight: 1.55, textAlign: "center",
        }}>
          These postures may or may not require updates as operational data and independent assessment arrive.
          "Built" runs now; "precondition met on host" means the host-side proof is in hand but on-target execution
          and third-party certification are not; "proven" applies only to the stated mathematical properties — never to
          fielded performance.
        </div>
      </section>

      {/* ── Integrity at every layer (compact strip) ─────────────────── */}
      <section style={{ padding: "8px 28px 48px", maxWidth: 1100, margin: "0 auto" }}>
        <div style={{ marginBottom: 14, textAlign: "center" }}>
          <div style={{ fontSize: 11, letterSpacing: "0.2em", color: teal, marginBottom: 6 }}>
            INTEGRITY AT EVERY LAYER
          </div>
          <h2 style={{
            fontFamily: "'Cormorant Garamond', serif", fontSize: 26, fontWeight: 500,
            margin: 0, lineHeight: 1.2,
          }}>
            Same defensive instinct, <em style={{ color: gold }}>three layers deep.</em>
          </h2>
        </div>
        <div style={{
          display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(240px, 1fr))",
          gap: 12,
        }}>
          {[
            { icon: Cable, color: teal, layer: "01 · WIRE", std: "RDMA · RoCE · GPUDirect",
              body: "Kernel-bypass, reliable-ordered transport with explicit queue-pair binding and per-frame error detection." },
            { icon: Cpu, color: teal, layer: "02 · COMPUTE", std: "Tensor + pipeline parallelism",
              body: "For frontier deployments the model is partitioned across many GPUs — no single chip holds the full working state." },
            { icon: ShieldCheck, color: gold, layer: "03 · RECORDS", std: "SHACL · PROV-O · Merkle",
              body: "Constraint shapes, provenance edges and a published Merkle root carry integrity from the NIC up to the cited regulation clause." },
          ].map((c) => {
            const Ico = c.icon;
            return (
              <div key={c.layer} style={{
                padding: "16px 18px", borderRadius: 12,
                background: card, border: `1px solid ${border}`,
              }}>
                <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between", marginBottom: 10 }}>
                  <div style={{ display: "flex", alignItems: "center", gap: 10 }}>
                    <div style={{
                      width: 30, height: 30, borderRadius: 8,
                      background: `${c.color}12`, border: `1px solid ${c.color}55`,
                      display: "flex", alignItems: "center", justifyContent: "center", color: c.color,
                    }}>
                      <Ico size={15} />
                    </div>
                    <span style={{
                      fontFamily: "ui-monospace, monospace", fontSize: 10,
                      letterSpacing: "1.4px", color: c.color,
                    }}>{c.layer}</span>
                  </div>
                  <span style={{
                    fontFamily: "ui-monospace, monospace", fontSize: 9,
                    letterSpacing: "1.1px", color: muted, opacity: 0.85,
                  }}>{c.std}</span>
                </div>
                <div style={{ fontSize: 12.5, color: muted, lineHeight: 1.55 }}>{c.body}</div>
              </div>
            );
          })}
        </div>
      </section>

      {/* ── Evidence bundle anatomy (file tree preview) ──────────────── */}
      <section style={{ padding: "8px 28px 56px", maxWidth: 1100, margin: "0 auto" }}>
        <div style={{
          background: card, border: `1px solid ${border}`, borderRadius: 18,
          padding: "28px 28px 24px",
        }}>
          <div style={{ marginBottom: 18 }}>
            <div style={{ display: "flex", flexWrap: "wrap", alignItems: "center", gap: 10, marginBottom: 8 }}>
              <div style={{ fontSize: 11, letterSpacing: "0.2em", color: teal }}>
                EVIDENCE BUNDLE · TARGET ANATOMY
              </div>
              <span style={{
                fontSize: 9.5, fontFamily: "ui-monospace, monospace",
                letterSpacing: "1.2px", color: gold,
                padding: "3px 8px", borderRadius: 999,
                background: `${gold}10`, border: `1px solid ${gold}55`,
              }}>
                ● ROADMAP · PARTIALLY SHIPPED
              </span>
            </div>
            <h2 style={{
              fontFamily: "'Cormorant Garamond', serif", fontSize: 26, fontWeight: 500,
              margin: "0 0 6px", lineHeight: 1.2,
            }}>
              Auditors don't take screenshots. <em style={{ color: gold }}>They re-run the proof.</em>
            </h2>
            <p style={{ color: muted, fontSize: 13.5, lineHeight: 1.55, margin: 0, maxWidth: 720 }}>
              The verifiable evidence bundle below is the schema we ship toward. Today, reports already
              carry per-record SHA-256 hashes, shape-validated inputs, and clause-attributed citations;
              the full Merkle-rooted bundle (manifest, ordered hash chain, PROV-O graph, per-shard
              consensus receipts, regs snapshots) is being built out clause-by-clause. We'd rather show
              partners the target shape honestly than ship marketing fiction.
            </p>
          </div>

          <div style={{
            background: bg, border: `1px solid ${border}`, borderRadius: 10,
            padding: "16px 18px",
            fontFamily: "ui-monospace, 'JetBrains Mono', monospace", fontSize: 12.5,
            color: muted, lineHeight: 1.85,
          }}>
            {[
              { line: "evidence-bundle.zip",                                 c: text,  note: "" },
              { line: "├─ manifest.json",                                    c: text,  note: "bundle index, hashes, schema versions" },
              { line: "├─ merkle.root",                                      c: gold,  note: "SHA-256 root hash sealing the bundle" },
              { line: "├─ sha256.chain",                                     c: gold,  note: "ordered leaf hashes, one per validated value" },
              { line: "├─ shapes/",                                          c: teal,  note: "" },
              { line: "│   ├─ marssim.dcgl.shape.ttl",                       c: muted, note: "DCGL constraint shape" },
              { line: "│   ├─ nureg-1575.fss.shape.ttl",                     c: muted, note: "FSS report shape" },
              { line: "│   └─ 10cfr20-1402.shape.ttl",                       c: muted, note: "release criteria shape" },
              { line: "├─ provenance.jsonld",                                c: teal,  note: "PROV-O graph: measurement → calc → clause" },
              { line: "├─ consensus/",                                       c: teal,  note: "" },
              { line: "│   ├─ {shard-id}.csv",                               c: muted, note: "per-shard 4× outputs · κ · CV · status" },
              { line: "│   └─ quarantined/",                                 c: muted, note: "shards that failed validation, never cited" },
              { line: "├─ regs/",                                            c: teal,  note: "" },
              { line: "│   ├─ nureg/{document-id}.json",                     c: muted, note: "cited NUREG clause snapshots" },
              { line: "│   └─ cfr/{title-part}.json",                        c: muted, note: "cited 10 CFR clause snapshots" },
              { line: "├─ pano/{tile-roots}.json",                           c: muted, note: "panorama tile hashes for chain-of-custody" },
              { line: "└─ report.pdf",                                       c: text,  note: "the human-readable rendering" },
            ].map((r, i) => (
              <div key={i} style={{ display: "flex", gap: 16, alignItems: "baseline", whiteSpace: "nowrap" }}>
                <span style={{ color: r.c, flex: "0 0 auto" }}>{r.line}</span>
                {r.note && (
                  <span style={{ color: muted, opacity: 0.6, fontSize: 11.5, overflow: "hidden", textOverflow: "ellipsis" }}>
                    · {r.note}
                  </span>
                )}
              </div>
            ))}
          </div>
        </div>
      </section>

      {/* ── CTA ───────────────────────────────────────────────────────── */}
      <section style={{ padding: "24px 28px 96px", maxWidth: 1100, margin: "0 auto" }}>
        <div style={{
          background: `linear-gradient(135deg, ${card} 0%, ${bg} 100%)`,
          border: `1px solid ${gold}33`, borderRadius: 18,
          padding: "40px 32px", textAlign: "center",
        }}>
          <div style={{ fontSize: 11, letterSpacing: "0.2em", color: gold, marginBottom: 10 }}>
            FOR PARTNERS &amp; AUDITORS
          </div>
          <h2 style={{
            fontFamily: "'Cormorant Garamond', serif", fontSize: 36, fontWeight: 500,
            margin: "0 0 12px", lineHeight: 1.15,
          }}>
            See the live intelligence layer.
          </h2>
          <p style={{ color: muted, maxWidth: 600, margin: "0 auto 24px", fontSize: 14, lineHeight: 1.6 }}>
            Walk through the closed-loop platform, the typed knowledge graph, sample partner-grade
            reports, and the audit chain — on real fixtures, not slides.
          </p>
          <div style={{ display: "inline-flex", gap: 10, flexWrap: "wrap", justifyContent: "center" }}>
            <Link
              href="/intelligence"
              style={{
                display: "inline-flex", alignItems: "center", gap: 8,
                padding: "12px 22px", borderRadius: 10,
                background: teal, color: "#001310", fontWeight: 700, fontSize: 14,
                textDecoration: "none",
              }}
            >
              See the live platform <ArrowRight size={15} />
            </Link>
            <Link
              href="/about"
              style={{
                display: "inline-flex", alignItems: "center", gap: 8,
                padding: "12px 22px", borderRadius: 10,
                background: "transparent", color: text, fontWeight: 600, fontSize: 14,
                border: `1px solid ${border}`, textDecoration: "none",
              }}
            >
              <FileText size={15} /> About Guardian Posse QS
            </Link>
          </div>
        </div>
      </section>

      {/* ── BFS AI Services — Featured Deployment Partner ── */}
      <section style={{ padding: "8px 28px 48px", maxWidth: 1100, margin: "0 auto" }}>
        <div style={{
          background: `linear-gradient(135deg, rgba(0,200,160,0.07) 0%, ${card} 50%, ${bg} 100%)`,
          border: `1px solid rgba(0,200,160,0.2)`, borderRadius: 16, padding: "28px 32px",
        }}>
          <div style={{ display: "flex", alignItems: "flex-start", gap: 20, flexWrap: "wrap" }}>
            <div style={{ flex: 1, minWidth: 260 }}>
              <div style={{
                display: "inline-flex", alignItems: "center", gap: 6,
                padding: "3px 10px", borderRadius: 999,
                border: `1px solid rgba(0,200,160,0.3)`, background: "rgba(0,200,160,0.08)",
                fontSize: 10, fontFamily: "ui-monospace, monospace", letterSpacing: "0.18em",
                color: teal, textTransform: "uppercase", marginBottom: 10,
              }}>
                ★ Featured Deployment Partner · AI Services
              </div>
              <h3 style={{
                fontSize: 22, fontFamily: "'Cormorant Garamond', serif", fontWeight: 600,
                margin: "0 0 6px", lineHeight: 1.2,
              }}>
                <span style={{ color: teal }}>BFS AI Services</span>
                <span style={{ color: muted, fontSize: 14, fontFamily: "inherit", fontWeight: 400, marginLeft: 8 }}>
                  — Brown Federal Services
                </span>
              </h3>
              <p style={{ color: muted, fontSize: 13.5, lineHeight: 1.6, margin: "0 0 16px", maxWidth: 560 }}>
                Brown Federal Services deploys Guardian Posse's AI-governed stack directly into DOE program offices
                and nuclear D&amp;D sites — MARSSIM surveys, radiation telemetry, project controls, and
                VeriGate-sealed compliance evidence. Every deployment CMMC, FedRAMP, FISMA-ready from day one.
              </p>
              <div style={{ display: "flex", gap: 8, flexWrap: "wrap" }}>
                {["4-phase AI services delivery", "DOE · NRC", "CMMC L1 + L2", "FedRAMP · FISMA", "On-prem & air-gap"].map(tag => (
                  <span key={tag} style={{
                    padding: "3px 10px", borderRadius: 6,
                    border: `1px solid rgba(0,200,160,0.2)`, background: "rgba(0,200,160,0.06)",
                    fontSize: 11, fontFamily: "ui-monospace, monospace", color: teal,
                  }}>
                    {tag}
                  </span>
                ))}
              </div>
            </div>
            <div style={{ display: "flex", flexDirection: "column", gap: 10, alignItems: "flex-end", minWidth: 200 }}>
              <a
                href="https://brownfederalservices.com"
                target="_blank" rel="noreferrer"
                style={{
                  display: "inline-flex", alignItems: "center", gap: 6,
                  padding: "9px 18px", borderRadius: 8,
                  background: "rgba(0,200,160,0.12)", border: `1px solid rgba(0,200,160,0.35)`,
                  color: teal, fontSize: 12.5, fontWeight: 600, textDecoration: "none",
                }}
              >
                brownfederalservices.com →
              </a>
              <a
                href="/partners/brown-ai"
                style={{
                  display: "inline-flex", alignItems: "center", gap: 6,
                  padding: "9px 18px", borderRadius: 8,
                  background: "transparent", border: `1px solid ${border}`,
                  color: muted, fontSize: 12.5, textDecoration: "none",
                }}
              >
                Partner deployment story →
              </a>
            </div>
          </div>
        </div>
      </section>

      <footer style={{
        borderTop: `1px solid ${border}`, padding: "20px 28px",
        textAlign: "center", color: muted, fontSize: 11,
        fontFamily: "ui-monospace, monospace", letterSpacing: "0.05em",
      }}>
        GUARDIAN POSSE QS · ZERO TRUST
      </footer>
    </div>
  );
}
