import { useState } from "react";
import {
  Key, ShieldCheck, Download, RefreshCw, Ban, FileCheck,
  Link2, Layers, Lock, ChevronDown, ChevronRight, Terminal,
  CheckCircle2, AlertTriangle, Zap,
} from "lucide-react";
import { motion, AnimatePresence } from "framer-motion";
import { Link } from "wouter";
import { ChainPageHero } from "@/components/ChainPageHero";

interface Invention {
  code: string;
  gp: string;
  pcm: string;
  title: string;
  icon: React.ReactNode;
  summary: string;
  mechanism: string[];
  standards: string;
  color: string;
}

const INVENTIONS: Invention[] = [
  {
    code: "GDTK-CR",
    gp: "GP-#1065",
    pcm: "PCM-CXXXVIII",
    title: "Governed Distribution Token Key",
    icon: <Key className="w-5 h-5" />,
    summary:
      "HMAC-SHA256 signed, subscriber-identity-bound installer tokens. Verifies active Whop subscription server-side before minting any token.",
    mechanism: [
      "Active subscription confirmed via Whop API before token issuance",
      "Token HMAC binds user_key + IP fingerprint + issued_at epoch",
      "One-way hash stored in DB with 24h TTL — plaintext never persisted",
      "Signed curlCommand returned embeds token as Bearer param",
    ],
    standards: "NIST SP 800-53 SC-12 · CMMC L2 SC.L2-3.13.10 · FIPS 198-1",
    color: "from-primary/10 to-primary/5",
  },
  {
    code: "GDTS-CR",
    gp: "GP-#1066",
    pcm: "PCM-CXXXIX",
    title: "Governed Distribution Subscriber Seal",
    icon: <ShieldCheck className="w-5 h-5" />,
    summary:
      "Every token issuance is sealed to a verified subscription record. Whop membership_id is embedded in the HMAC payload.",
    mechanism: [
      "whop_memberships cross-check before any token is minted",
      "membership_id embedded in HMAC — token is subscription-scoped",
      "Issuance audit row: user_key, membership_id, issued_at, token_id",
      "Membership invalidation triggers immediate bulk token revocation",
    ],
    standards: "NIST SP 800-53 CM-11 · CMMC L2 AC.L2-3.1.1 · FRE 901/902",
    color: "from-green-500/10 to-green-500/5",
  },
  {
    code: "GDTA-CR",
    gp: "GP-#1067",
    pcm: "PCM-CXL",
    title: "Governed Distribution Access Receipt",
    icon: <Download className="w-5 h-5" />,
    summary:
      "Every installer download event becomes a governed evidence record. Redirect only issues after token validation passes.",
    mechanism: [
      "GET /install.sh validates signed token on every request",
      "IP, user_key, token_id, and timestamp captured as receipted row",
      "302 redirect to real installer issued only on valid token",
      "Invalid / expired token returns structured JSON error + audit log",
    ],
    standards: "NIST SP 800-53 AU-2 · CMMC L2 AU.L2-3.3.2 · FRE 803(6)",
    color: "from-blue-500/10 to-blue-500/5",
  },
  {
    code: "GDTV-CR",
    gp: "GP-#1068",
    pcm: "PCM-CXLI",
    title: "Governed Distribution Validity Gate",
    icon: <CheckCircle2 className="w-5 h-5" />,
    summary:
      "Real-time subscription re-verification at every token redemption. A subscription lapsed between issuance and redemption fails the gate.",
    mechanism: [
      "whop_memberships re-queried at redemption — active=TRUE required",
      "TTL check: expires_at vs. current timestamp",
      "token_hash match against stored record",
      "Any failed check → structured error, no redirect",
    ],
    standards: "NIST SP 800-53 IA-5 · CMMC L2 IA.L2-3.5.3 · SP 800-63B",
    color: "from-cyan-500/10 to-cyan-500/5",
  },
  {
    code: "GDTL-CR",
    gp: "GP-#1069",
    pcm: "PCM-CXLII",
    title: "Governed Distribution Lapse Revocation",
    icon: <Ban className="w-5 h-5" />,
    summary:
      "Webhook-driven automatic revocation when a subscription lapses, is cancelled, or expires — no manual intervention required.",
    mechanism: [
      "Handles: membership.went_invalid / deleted / cancelled / expired",
      "Sets active=FALSE in whop_memberships atomically",
      "Bulk-revokes all open tokens with revoke_reason='membership_lapsed'",
      "membership.activated and membership.renewed restore access",
    ],
    standards: "NIST SP 800-53 AC-2(3) · CMMC L2 AC.L2-3.1.3 · SP 800-137",
    color: "from-red-500/10 to-red-500/5",
  },
  {
    code: "GDTR-CR",
    gp: "GP-#1070",
    pcm: "PCM-CXLIII",
    title: "Governed Distribution Revocation Receipt",
    icon: <FileCheck className="w-5 h-5" />,
    summary:
      "CRTA-compatible receipt emitted on every token revocation. Revocation records are immutable — reactivation creates new receipts.",
    mechanism: [
      "revoke_reason, revoked_at, and triggering_event stored in token row",
      "Revocation event linked to subscription receipt chain",
      "Receipts queryable independently of token table",
      "Immutable: reactivation never overwrites prior revocation rows",
    ],
    standards: "NIST SP 800-53 AU-9 · CMMC L2 AU.L2-3.3.1 · FRE 901/902",
    color: "from-orange-500/10 to-orange-500/5",
  },
  {
    code: "GDTP-CR",
    gp: "GP-#1071",
    pcm: "PCM-CXLIV",
    title: "Governed Distribution Provenance",
    icon: <Link2 className="w-5 h-5" />,
    summary:
      "Subscriber-scoped provenance chain recording every install lifecycle event — subscription through redemption, verifiable offline.",
    mechanism: [
      "Issuance + validation + access + revocation receipts chained per user",
      "Merkle-style hash chain: each receipt links to the prior root",
      "Verifiable offline given root hash and event log export",
      "Chain root surfaced in subscriber governance dashboard",
    ],
    standards: "NIST SP 800-53 CM-8 · CMMC L2 CM.L2-3.4.1 · FRE 901/902",
    color: "from-purple-500/10 to-purple-500/5",
  },
  {
    code: "GDTC-CR",
    gp: "GP-#1072",
    pcm: "PCM-CXLV",
    title: "Governed Distribution Chain",
    icon: <Layers className="w-5 h-5" />,
    summary:
      "Complete audit trail from subscription to software distribution to install confirmation — exportable as a self-contained JSON proof package.",
    mechanism: [
      "Whop record → GDTS-CR → GDTK-CR → GDTV-CR → GDTA-CR chained bundle",
      "Self-contained JSON export readable without platform access",
      "Satisfies CMMC SA.L2-3.14.1 supply-chain traceability evidence",
      "Each bundle includes chain root, receipts, and timestamp proofs",
    ],
    standards: "NIST SP 800-53 SA-10 · CMMC L2 SA.L2-3.14.1 · SP 800-161",
    color: "from-violet-500/10 to-violet-500/5",
  },
  {
    code: "GDTD-CR",
    gp: "GP-#1073",
    pcm: "PCM-CXLVI",
    title: "Governed Distribution Defense",
    icon: <Lock className="w-5 h-5" />,
    summary:
      "Replay-attack prevention: single-use enforcement, TTL gate, IP binding, and per-user issuance rate limit.",
    mechanism: [
      "Atomic used_at update: UPDATE … WHERE used_at IS NULL RETURNING id",
      "24h TTL enforced at validation time via expires_at column",
      "IP binding detects cross-IP replay attempts",
      "Rate limit: one token per 60s per user_key",
    ],
    standards: "NIST SP 800-53 SC-8 · CMMC L2 SC.L2-3.13.8 · SP 800-63B",
    color: "from-rose-500/10 to-rose-500/5",
  },
  {
    code: "GDTSD-CR",
    gp: "GP-#1074",
    pcm: "PCM-CXLVII",
    title: "Governed Distribution Standards Delineation",
    icon: <RefreshCw className="w-5 h-5" />,
    summary:
      "Normative framework alignment receipt mapping all nine FAM-GDT inventions to NIST, CMMC L2, and SP 800-161 families.",
    mechanism: [
      "GDTK → SC-12 · GDTS → CM-11 · GDTA → AU-2 · GDTV → IA-5",
      "GDTL → AC-2(3) · GDTR → AU-9 · GDTP → CM-8 · GDTC → SA-10 · GDTD → SC-8",
      "Maps CMMC L2 AC/AU/CM/IA/SA/SC families end-to-end",
      "Machine-readable and human-interpretable without platform access",
    ],
    standards:
      "NIST SP 800-53 rev5 · CMMC L2 · SP 800-161 · FRE 901/902 · FIPS 198-1",
    color: "from-teal-500/10 to-teal-500/5",
  },
];

const CHAIN_FLOW = [
  { label: "Subscription\nVerified", icon: <ShieldCheck className="w-4 h-4" />, color: "text-green-400" },
  { label: "Token\nIssued", icon: <Key className="w-4 h-4" />, color: "text-primary" },
  { label: "Gate\nValidated", icon: <CheckCircle2 className="w-4 h-4" />, color: "text-cyan-400" },
  { label: "Access\nReceipted", icon: <Download className="w-4 h-4" />, color: "text-blue-400" },
  { label: "Provenance\nChained", icon: <Link2 className="w-4 h-4" />, color: "text-purple-400" },
];

export default function GovernedDistribution() {
  const [expanded, setExpanded] = useState<string | null>(null);

  return (
    <div className="min-h-screen bg-background text-foreground">
      <ChainPageHero
        title="Governed Distribution Token Chain"
        subtitle="FAM-GDT · GP-#1065–#1074 · PCM-CXXXVIII–CXLVII"
        description="Every SpiderClaw installer download is a governed evidence event. Subscriber identity is cryptographically bound to every token, every redemption is receipted, and every subscription lapse triggers automatic revocation — server-side, not UI-side."
        accentColor="primary"
      />

      <div className="max-w-6xl mx-auto px-4 py-12 space-y-16">

        {/* Chain flow diagram */}
        <section>
          <h2 className="text-xl font-bold mb-6 text-primary uppercase tracking-widest text-sm">
            Evidence Chain Flow
          </h2>
          <div className="flex items-center justify-between bg-card border border-border rounded-2xl px-6 py-6 gap-2 overflow-x-auto">
            {CHAIN_FLOW.map((step, i) => (
              <div key={i} className="flex items-center gap-2">
                <div className="flex flex-col items-center gap-1.5 min-w-[72px]">
                  <div className={`p-2 rounded-full bg-primary/10 ${step.color}`}>
                    {step.icon}
                  </div>
                  <span className="text-[10px] font-mono text-center text-muted-foreground whitespace-pre-line leading-tight">
                    {step.label}
                  </span>
                </div>
                {i < CHAIN_FLOW.length - 1 && (
                  <ChevronRight className="w-4 h-4 text-primary/40 flex-shrink-0" />
                )}
              </div>
            ))}
          </div>
        </section>

        {/* Revocation summary panel */}
        <section className="grid grid-cols-1 md:grid-cols-3 gap-4">
          {[
            {
              icon: <Key className="w-5 h-5 text-primary" />,
              label: "Server-Side Gate",
              body: "UI paywall alone cannot grant access. The installer itself only runs after a signed, server-validated token is redeemed.",
            },
            {
              icon: <Ban className="w-5 h-5 text-red-400" />,
              label: "Automatic Revocation",
              body: "Whop webhook events instantly revoke all open installer tokens when a subscription lapses, cancels, or expires.",
            },
            {
              icon: <Layers className="w-5 h-5 text-violet-400" />,
              label: "Full Chain Export",
              body: "The complete install evidence bundle — subscription seal through access receipt — is exportable as a self-contained JSON proof package.",
            },
          ].map((card) => (
            <div
              key={card.label}
              className="border border-border bg-card rounded-xl p-5 space-y-2"
            >
              <div className="flex items-center gap-2">
                {card.icon}
                <span className="font-semibold text-sm">{card.label}</span>
              </div>
              <p className="text-sm text-muted-foreground leading-relaxed">
                {card.body}
              </p>
            </div>
          ))}
        </section>

        {/* Invention accordion */}
        <section>
          <h2 className="text-xl font-bold mb-6 text-primary uppercase tracking-widest text-sm">
            10 Governed Distribution Inventions
          </h2>
          <div className="space-y-3">
            {INVENTIONS.map((inv) => {
              const open = expanded === inv.code;
              return (
                <motion.div
                  key={inv.code}
                  layout
                  className="border border-border bg-card rounded-xl overflow-hidden"
                >
                  <button
                    onClick={() => setExpanded(open ? null : inv.code)}
                    className="w-full flex items-center gap-4 px-5 py-4 text-left hover:bg-primary/5 transition-colors"
                  >
                    <div className={`p-2 rounded-lg bg-gradient-to-br ${inv.color} text-primary shrink-0`}>
                      {inv.icon}
                    </div>
                    <div className="flex-1 min-w-0">
                      <div className="flex items-center gap-2 flex-wrap">
                        <span className="font-mono text-xs font-bold text-primary">
                          {inv.code}
                        </span>
                        <span className="text-xs text-muted-foreground">{inv.gp}</span>
                        <span className="text-xs text-muted-foreground">{inv.pcm}</span>
                      </div>
                      <div className="font-semibold text-sm mt-0.5">{inv.title}</div>
                    </div>
                    <ChevronDown
                      className={`w-4 h-4 text-muted-foreground shrink-0 transition-transform duration-200 ${open ? "rotate-180" : ""}`}
                    />
                  </button>

                  <AnimatePresence initial={false}>
                    {open && (
                      <motion.div
                        key="body"
                        initial={{ height: 0, opacity: 0 }}
                        animate={{ height: "auto", opacity: 1 }}
                        exit={{ height: 0, opacity: 0 }}
                        transition={{ duration: 0.2, ease: "easeInOut" }}
                        className="overflow-hidden"
                      >
                        <div className="px-5 pb-5 border-t border-border/60 pt-4 space-y-4">
                          <p className="text-sm text-muted-foreground leading-relaxed">
                            {inv.summary}
                          </p>
                          <div className="space-y-1.5">
                            {inv.mechanism.map((m, i) => (
                              <div key={i} className="flex items-start gap-2 text-sm">
                                <CheckCircle2 className="w-3.5 h-3.5 text-primary mt-0.5 shrink-0" />
                                <span className="text-foreground/80">{m}</span>
                              </div>
                            ))}
                          </div>
                          <div className="font-mono text-[11px] text-muted-foreground/60 border-t border-border/40 pt-3">
                            {inv.standards}
                          </div>
                        </div>
                      </motion.div>
                    )}
                  </AnimatePresence>
                </motion.div>
              );
            })}
          </div>
        </section>

        {/* Security gate architecture */}
        <section className="border border-primary/20 bg-primary/5 rounded-2xl p-6 space-y-4">
          <div className="flex items-center gap-3">
            <Terminal className="w-5 h-5 text-primary" />
            <h2 className="font-bold text-primary uppercase tracking-widest text-sm">
              Server-Side Architecture
            </h2>
          </div>
          <div className="grid grid-cols-1 md:grid-cols-2 gap-4 text-sm">
            {[
              {
                label: "Token Issuance",
                code: "POST /api/spiderclaw/installer-token",
                desc: "Requires Clerk Bearer auth + active Whop subscription. Returns HMAC-signed curlCommand with 24h TTL.",
              },
              {
                label: "Installer Gate",
                code: "GET /api/spiderclaw/install.sh?token=…",
                desc: "Validates token hash, TTL, IP, and membership status. Issues 302 redirect on pass; JSON error on fail.",
              },
              {
                label: "Lapse Webhook",
                code: "POST /api/whop/webhook",
                desc: "HMAC-verified Whop events. membership.went_invalid → bulk revoke. membership.activated → restore.",
              },
              {
                label: "Evidence Anchor",
                code: "spiderclaw_installer_tokens table",
                desc: "Stores token_hash, user_key, expires_at, used_at, revoked, revoke_reason — full audit trail.",
              },
            ].map((item) => (
              <div key={item.label} className="bg-background/60 rounded-xl p-4 border border-border/60 space-y-1">
                <div className="flex items-center gap-2">
                  <Zap className="w-3.5 h-3.5 text-primary" />
                  <span className="font-semibold text-xs uppercase tracking-wide text-primary">
                    {item.label}
                  </span>
                </div>
                <code className="block text-[11px] font-mono text-primary/70 break-all">{item.code}</code>
                <p className="text-xs text-muted-foreground leading-relaxed">{item.desc}</p>
              </div>
            ))}
          </div>
        </section>

        {/* Compliance coverage */}
        <section>
          <h2 className="text-xl font-bold mb-5 text-primary uppercase tracking-widest text-sm">
            Framework Coverage
          </h2>
          <div className="grid grid-cols-2 md:grid-cols-4 gap-3">
            {[
              { label: "CMMC L2", families: "AC · AU · CM · IA · SA · SC", pct: "6 families" },
              { label: "NIST SP 800-53", families: "SC-12, CM-11, AU-2, IA-5, AC-2, SA-10, SC-8", pct: "7 controls" },
              { label: "SP 800-161", families: "Supply-chain risk management", pct: "Full chain" },
              { label: "FIPS 198-1", families: "HMAC-SHA256 token signing", pct: "Token layer" },
            ].map((f) => (
              <div key={f.label} className="border border-border bg-card rounded-xl p-4 space-y-1">
                <div className="font-bold text-sm">{f.label}</div>
                <div className="text-xs text-muted-foreground leading-snug">{f.families}</div>
                <div className="text-[10px] font-mono text-primary mt-1">{f.pct}</div>
              </div>
            ))}
          </div>
        </section>

        {/* CTA */}
        <section className="flex flex-col sm:flex-row gap-3 items-center justify-center pt-4">
          <Link
            href="/get-spiderclaw"
            className="inline-flex items-center justify-center gap-2 px-7 py-4 bg-primary text-primary-foreground font-bold rounded hover:bg-primary/90 transition-all uppercase tracking-wide text-sm"
          >
            <Key className="w-4 h-4" />
            Get SpiderClaw
          </Link>
          <Link
            href="/cmmc-l1-readiness"
            className="inline-flex items-center justify-center gap-2 px-7 py-4 border border-primary/40 bg-primary/5 text-foreground font-bold rounded hover:bg-primary/10 transition-all uppercase tracking-wide text-sm"
          >
            CMMC L1 Readiness
          </Link>
        </section>

        {/* Patent footer */}
        <p className="text-[12px] text-muted-foreground/40 leading-relaxed text-center">
          FAM-GDT · GDTK-CR (GP-#1065) · GDTS-CR (GP-#1066) · GDTA-CR (GP-#1067) ·
          GDTV-CR (GP-#1068) · GDTL-CR (GP-#1069) · GDTR-CR (GP-#1070) · GDTP-CR (GP-#1071) ·
          GDTC-CR (GP-#1072) · GDTD-CR (GP-#1073) · GDTSD-CR (GP-#1074) ·
          PCM-CXXXVIII–CXLVII · stage: preparing · Guardian Posse LLC
        </p>
      </div>
    </div>
  );
}
