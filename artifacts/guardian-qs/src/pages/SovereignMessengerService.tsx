/**
 * FAM-SMC — Sovereign Messenger C2 Chain
 * GP-#1161–#1170 · SecureCommsHub 12th family (indigo #818CF8)
 *
 * SMVG-CR  GP-#1161 — VeriGate Messenger Bridge
 * SMRR-CR  GP-#1162 — Relay Routing Receipt
 * SMAG-CR  GP-#1163 — Agent Governance Receipt
 * SMSA-CR  GP-#1164 — Sovereign Authentication Receipt
 * SMC2-CR  GP-#1165 — C2 Integration Receipt
 * SMCC-CR  GP-#1166 — Command & Control Comms Receipt
 * SMKO-CR  GP-#1167 — Key Operations Receipt
 * SMID-CR  GP-#1168 — Identity Receipt
 * SMAU-CR  GP-#1169 — Audit Chain Receipt
 * SMSD-CR  GP-#1170 — Standard Deployment Receipt (SD)
 */

import { useState } from "react";
import { Shield, Radio, Network, Lock, Users, Terminal, Key, Fingerprint, FileText, CheckCircle2, ChevronDown, ChevronUp, ExternalLink } from "lucide-react";
import { Link } from "wouter";

const INDIGO = "#818CF8";

const inventions = [
  {
    code: "SMVG-CR",
    gp: "GP-#1161",
    name: "VeriGate Messenger Bridge",
    icon: Shield,
    summary: "Every message transiting the Sovereign Messenger is passed through VeriGate dual-gate verification before delivery. Gate A (7-layer structural) + Gate B (6-layer semantic) produce a cryptographic verdict bound to the message payload.",
    fields: ["messageHash", "gateAVerdict", "gateBVerdict", "transitTimestamp", "routePath"],
  },
  {
    code: "SMRR-CR",
    gp: "GP-#1162",
    name: "Relay Routing Receipt",
    icon: Radio,
    summary: "Each relay hop is recorded with a cryptographic receipt identifying the ingress relay, routing decision, egress relay, and latency. No message can travel an unwitnessed path.",
    fields: ["ingressRelay", "routingDecision", "egressRelay", "hopLatencyMs", "routeHash"],
  },
  {
    code: "SMAG-CR",
    gp: "GP-#1163",
    name: "Agent Governance Receipt",
    icon: Network,
    summary: "AI agents operating within the Sovereign Messenger environment must attest to their governance posture before being permitted to send or receive messages. Posture is anchored to the Gov^rnd live loop.",
    fields: ["agentId", "postureScore", "govLoop", "attestationExpiry", "agentHash"],
  },
  {
    code: "SMSA-CR",
    gp: "GP-#1164",
    name: "Sovereign Authentication Receipt",
    icon: Lock,
    summary: "End-to-end sovereign authentication using ECDSA P-256 + SCGN genesis key material. No third-party IdP. The authentication event itself is sealed with the node's signing key.",
    fields: ["principalId", "authMethod", "scgnKeyRef", "sessionExpiry", "authHash"],
  },
  {
    code: "SMC2-CR",
    gp: "GP-#1165",
    name: "C2 Integration Receipt",
    icon: Terminal,
    summary: "Command and Control integration seal. Confirms that C2 instructions transmitted through the messenger are cryptographically bound to the authorizing C2 principal and the authorized command scope.",
    fields: ["c2Principal", "commandScope", "instructionHash", "executionWindow", "c2Hash"],
  },
  {
    code: "SMCC-CR",
    gp: "GP-#1166",
    name: "Command & Control Comms Receipt",
    icon: Radio,
    summary: "Communications channel attestation for C2 traffic. Each C2 communication thread is sealed with channel metadata, encryption parameters, and QoS guarantees that are co-signed by the relay operator.",
    fields: ["channelId", "encryptionAlg", "qosClass", "relayCoSig", "channelHash"],
  },
  {
    code: "SMKO-CR",
    gp: "GP-#1167",
    name: "Key Operations Receipt",
    icon: Key,
    summary: "Cryptographic key lifecycle events (generation, rotation, revocation, destruction) are sealed as governance receipts. Every key operation is non-repudiable and time-bound.",
    fields: ["keyId", "operation", "keyAlgorithm", "operatorPrincipal", "keyOpHash"],
  },
  {
    code: "SMID-CR",
    gp: "GP-#1168",
    name: "Identity Receipt",
    icon: Fingerprint,
    summary: "Persistent identity binding for Sovereign Messenger participants. Combines SCGN genesis anchor + principal attestation + relay-registered identity into a single verifiable identity receipt.",
    fields: ["identityHash", "scgnAnchor", "principalAttestation", "relayRegistration", "identityVersion"],
  },
  {
    code: "SMAU-CR",
    gp: "GP-#1169",
    name: "Audit Chain Receipt",
    icon: FileText,
    summary: "Append-only audit chain binding all message events in a cryptographic sequence. Each audit record references the previous record's hash, creating a tamper-evident log that satisfies CMMC AC-2 and FedRAMP AU-2.",
    fields: ["auditSeq", "prevAuditHash", "eventType", "principalId", "auditTimestamp"],
    satisfies: ["CMMC L2 AC.2.006 — Account Management", "FedRAMP AU-2 — Audit Events", "NIST 800-53 AU-9 — Audit Record Protection"],
  },
  {
    code: "SMSD-CR",
    gp: "GP-#1170",
    name: "Standard Deployment Receipt",
    icon: CheckCircle2,
    summary: "Closing deployment receipt for the Sovereign Messenger C2 Chain. Confirms all 9 preceding receipts are present, the relay operator has co-signed the full chain, and the deployment passes formal posture verification.",
    fields: ["chainVersion", "receiptCount", "relayCoSig", "postureGate", "deployedAt"],
  },
];

function InventionCard({ inv, index }: { inv: typeof inventions[0]; index: number }) {
  const [open, setOpen] = useState(false);
  const Icon = inv.icon;

  return (
    <div
      className="rounded-xl border transition-all duration-200"
      style={{
        borderColor: open ? `${INDIGO}40` : "hsl(var(--border))",
        background: open ? `${INDIGO}08` : "hsl(var(--card))",
      }}
    >
      <button
        onClick={() => setOpen(!open)}
        className="w-full flex items-start gap-4 p-5 text-left"
      >
        <div
          className="shrink-0 w-9 h-9 rounded-lg flex items-center justify-center mt-0.5"
          style={{ background: `${INDIGO}18` }}
        >
          <Icon className="w-4 h-4" style={{ color: INDIGO }} />
        </div>
        <div className="flex-1 min-w-0">
          <div className="flex items-center gap-2 flex-wrap mb-0.5">
            <span className="font-mono text-[11px] font-semibold" style={{ color: INDIGO }}>
              {inv.code}
            </span>
            <span className="text-[10px] font-mono text-muted-foreground/50">{inv.gp}</span>
          </div>
          <div className="text-sm font-semibold text-foreground">{inv.name}</div>
          {!open && (
            <div className="text-xs text-muted-foreground mt-1 line-clamp-1">{inv.summary}</div>
          )}
        </div>
        <div className="shrink-0 mt-1 text-muted-foreground/40">
          {open ? <ChevronUp className="w-4 h-4" /> : <ChevronDown className="w-4 h-4" />}
        </div>
      </button>

      {open && (
        <div className="px-5 pb-5 space-y-4">
          <p className="text-sm text-muted-foreground leading-relaxed">{inv.summary}</p>

          <div>
            <div className="text-[10px] font-mono uppercase tracking-widest text-muted-foreground/50 mb-2">
              Receipt fields
            </div>
            <div className="flex flex-wrap gap-1.5">
              {inv.fields.map((f) => (
                <span
                  key={f}
                  className="px-2 py-0.5 rounded text-[11px] font-mono border"
                  style={{
                    color: INDIGO,
                    borderColor: `${INDIGO}30`,
                    background: `${INDIGO}08`,
                  }}
                >
                  {f}
                </span>
              ))}
            </div>
          </div>

          {"satisfies" in inv && inv.satisfies && (
            <div>
              <div className="text-[10px] font-mono uppercase tracking-widest text-muted-foreground/50 mb-2">
                Satisfies
              </div>
              <ul className="space-y-1">
                {inv.satisfies.map((r: string) => (
                  <li key={r} className="text-xs text-muted-foreground flex items-start gap-2">
                    <CheckCircle2 className="w-3.5 h-3.5 shrink-0 mt-0.5" style={{ color: INDIGO }} />
                    {r}
                  </li>
                ))}
              </ul>
            </div>
          )}
        </div>
      )}
    </div>
  );
}

export default function SovereignMessengerService() {
  return (
    <div className="min-h-screen bg-background pt-16">
      <div className="max-w-5xl mx-auto px-4 sm:px-6 lg:px-8 py-12">

        {/* Header */}
        <div className="mb-10">
          <div className="flex items-center gap-2 flex-wrap mb-4">
            <span
              className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full text-[11px] font-mono border"
              style={{ color: INDIGO, borderColor: `${INDIGO}40`, background: `${INDIGO}10` }}
            >
              FAM-SMC · SOVEREIGN MESSENGER C2 CHAIN · GP-#1161–#1170
            </span>
            <span className="flex items-center gap-1.5 px-2.5 py-1 rounded-full bg-emerald-500/10 border border-emerald-500/25 text-emerald-400 text-[11px] font-mono">
              <span className="relative flex w-1.5 h-1.5">
                <span className="absolute inset-0 rounded-full bg-emerald-400 animate-ping opacity-60" />
                <span className="relative w-1.5 h-1.5 rounded-full bg-emerald-400" />
              </span>
              OPERATIONAL
            </span>
          </div>

          <h1 className="text-4xl font-bold text-foreground mb-3">
            Sovereign Messenger{" "}
            <span style={{ color: INDIGO }}>C2 Service</span>
          </h1>
          <p className="text-muted-foreground max-w-3xl leading-relaxed">
            Every message is cryptographically witnessed. Sender identity, relay path, C2
            authority, key lifecycle, and audit chain — all sealed as GP receipts. No message
            can travel an unwitnessed path. No command can be issued without a signed authority
            chain. No key can be rotated without an audit receipt.
          </p>

          {/* stat strip */}
          <div className="mt-6 flex flex-wrap gap-6">
            {[
              { label: "GP Inventions", value: "10" },
              { label: "Receipt Types", value: "10" },
              { label: "SecureCommsHub Family", value: "12th" },
              { label: "Color Token", value: "#818CF8 Indigo" },
            ].map((s) => (
              <div key={s.label}>
                <div className="text-xl font-bold text-foreground" style={{ color: INDIGO }}>
                  {s.value}
                </div>
                <div className="text-xs text-muted-foreground">{s.label}</div>
              </div>
            ))}
          </div>
        </div>

        {/* Architecture card */}
        <div
          className="rounded-2xl border p-6 mb-10"
          style={{ borderColor: `${INDIGO}25`, background: `${INDIGO}06` }}
        >
          <div className="text-[10px] font-mono uppercase tracking-widest mb-4" style={{ color: INDIGO }}>
            Message flow · SMRR-CR GP-#1162
          </div>
          <div className="grid sm:grid-cols-3 gap-4 text-xs font-mono">
            {[
              { step: "01", label: "Auth", desc: "SMSA-CR — ECDSA P-256 auth, SCGN key anchor" },
              { step: "02", label: "Identity", desc: "SMID-CR — genesis-anchored identity binding" },
              { step: "03", label: "VeriGate", desc: "SMVG-CR — dual-gate structural + semantic" },
              { step: "04", label: "Route", desc: "SMRR-CR — relay hop receipt, no dark paths" },
              { step: "05", label: "C2 Gate", desc: "SMC2-CR — C2 authority + command scope" },
              { step: "06", label: "Comms", desc: "SMCC-CR — channel seal, relay co-sig" },
              { step: "07", label: "Key Ops", desc: "SMKO-CR — key lifecycle sealed, non-repudiable" },
              { step: "08", label: "Audit", desc: "SMAU-CR — append-only audit chain" },
              { step: "09", label: "Agent Gov", desc: "SMAG-CR — Gov^rnd posture attestation" },
              { step: "10", label: "Deploy", desc: "SMSD-CR — closing chain seal, relay co-sig" },
            ].map((s) => (
              <div key={s.step} className="flex items-start gap-2">
                <span className="shrink-0 font-bold" style={{ color: INDIGO }}>{s.step}</span>
                <div>
                  <div className="font-semibold text-foreground">{s.label}</div>
                  <div className="text-muted-foreground/70 text-[10px] leading-tight">{s.desc}</div>
                </div>
              </div>
            ))}
          </div>
        </div>

        {/* Invention cards */}
        <div className="mb-8">
          <div className="text-[10px] font-mono uppercase tracking-widest text-muted-foreground/50 mb-4">
            10 chain inventions · click to expand
          </div>
          <div className="space-y-3">
            {inventions.map((inv, i) => (
              <InventionCard key={inv.code} inv={inv} index={i} />
            ))}
          </div>
        </div>

        {/* Footer CTA */}
        <div className="border-t border-border/40 pt-6 flex flex-wrap items-center gap-4">
          <a
            href="/guardianposse-grid/secure-comms"
            className="inline-flex items-center gap-1.5 px-4 py-2 rounded-lg text-sm font-mono border transition-colors hover:opacity-80"
            style={{ color: INDIGO, borderColor: `${INDIGO}30`, background: `${INDIGO}08` }}
          >
            <Radio className="w-3.5 h-3.5" /> SecureCommsHub
          </a>
          <a
            href="/guardianposse-grid/pq-messenger"
            className="inline-flex items-center gap-1.5 px-4 py-2 rounded-lg text-sm font-mono border border-border text-muted-foreground transition-colors hover:border-primary/40"
          >
            PQ Messenger
          </a>
          <Link
            href="/verigate-squared"
            className="inline-flex items-center gap-1.5 px-4 py-2 rounded-lg text-sm font-mono border border-border text-muted-foreground transition-colors hover:border-primary/40"
          >
            VeriGate²
          </Link>
          <a
            href="https://gpcybersecurity.com"
            target="_blank"
            rel="noopener noreferrer"
            className="inline-flex items-center gap-1 text-xs font-mono text-muted-foreground/50 hover:text-muted-foreground ml-auto transition-colors"
          >
            gpcybersecurity.com <ExternalLink className="w-3 h-3" />
          </a>
        </div>
      </div>
    </div>
  );
}
