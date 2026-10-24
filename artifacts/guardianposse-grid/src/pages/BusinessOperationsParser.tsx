/**
 * /business-operations-parser
 * FAM-BOP — Business Operations Parser (GP-#1944–#1953)
 *
 * 10-receipt translation layer between the Forward Plan Engine's EVM and
 * schedule outputs and sealed business operations. Every billing milestone,
 * vendor scorecard, deliverable certificate, workflow dispatch, invoice, and
 * budget reforecast authorization traces to a specific measured cause in the
 * schedule data — not to a human decision made after the fact.
 * Patent application: GP-NP-103 (provisional, § 119(e)).
 */
import { useState } from "react";
import { Link } from "wouter";
import { motion } from "framer-motion";
import {
  DollarSign, BarChart2, CheckSquare, TrendingDown,
  Send, FileText, Bell, RefreshCw, Users, Layers, ChevronRight,
} from "lucide-react";
import { PageMeta } from "@/components/PageMeta";

const INVENTIONS = [
  {
    abbrev: "BOPM", gp: "GP-#1944", num: "BOP-I",
    icon: <DollarSign className="w-5 h-5" />, color: "emerald",
    title: "Milestone Billing Trigger",
    why: "An invoice claim without a sealed milestone trigger has no machine-verifiable basis",
    desc: "BOPM-CR seals the billing authorization the moment earned value crosses a contract milestone threshold — the exact BAC%, the EV at the crossing, the milestone description hash, the contract line item ID, and the data date. It exists before the invoice is generated, not after. A contract officer asking 'what in the schedule data justifies this billing event?' receives a BOPM-CR chain that traces back to the parsed activity register — not a PDF milestone report.",
    seal: "BOPM-n = HMAC(K, projectId ∥ milestoneId ∥ contractLineItem ∥ evAtTrigger ∥ bacPct ∥ dataDate ∥ issuedAt ∥ prevBopmTag)",
    standard: "ANSI/EIA-748 EVMS § 3.7 · FAR 52.232-5 · DOE-STD-7101",
    feeds: "→ BOPI-CR (invoice assembly)",
  },
  {
    abbrev: "BOPS", gp: "GP-#1945", num: "BOP-II",
    icon: <BarChart2 className="w-5 h-5" />, color: "cyan",
    title: "Subcontractor Scorecard",
    why: "A vendor disputing their performance score is answered by receipts tracing to their own sensor data",
    desc: "BOPS-CR is the per-subproject sealed performance record derived directly from the FPE activity register and RFID sensor harvest: EV/PV ratio, labor hours (harvested) vs planned hours, schedule adherence percentage, and the risk realization rate fed in from SPIR-CR. Every metric traces to a sealed activity record — no discretionary scoring, no spreadsheet. A subcontractor claiming their numbers are wrong has to dispute the sealed sensor data.",
    seal: "BOPS-n = HMAC(K, projectId ∥ subproject ∥ dataDate ∥ evPvRatio ∥ laborHoursPlanned ∥ laborHoursActual ∥ scheduleAdherencePct ∥ riskRealizationRate ∥ issuedAt ∥ prevBopsTag)",
    standard: "ANSI/EIA-748 § 3.4 · DCMA 14-Point · FAR 42.15",
    feeds: "← SPIR-CR (risk realization feed-in)",
  },
  {
    abbrev: "BOPD", gp: "GP-#1946", num: "BOP-III",
    icon: <CheckSquare className="w-5 h-5" />, color: "teal",
    title: "Deliverable Certificate",
    why: "Physical delivery requires a digital receipt traceable to the schedule data date",
    desc: "When an FPE activity reaches 100% complete, BOPD-CR seals the delivery certificate: WBS code, activity ID, completion date, the data date on which completion was recorded, and the accepting party identity hash. A deliverable claimed as submitted without a BOPD-CR has no sealed completion record. More importantly, a BOPD-CR issued on a data date where the activity was still 85% complete in the parsed schedule is immediately detectable — the chain contradicts the claim.",
    seal: "BOPD-n = HMAC(K, projectId ∥ activityId ∥ wbsCode ∥ activityName ∥ completionDate ∥ dataDate ∥ acceptingPartyHash ∥ issuedAt ∥ prevBopdTag)",
    standard: "FAR 52.246-12 · DOE O 413.3B · NRC Design Control",
    feeds: "→ BOPI-CR (invoice justification)",
  },
  {
    abbrev: "BOPV", gp: "GP-#1947", num: "BOP-IV",
    icon: <TrendingDown className="w-5 h-5" />, color: "red",
    title: "Variance Action Trigger",
    why: "A variance that was 'noticed' but not formally actioned is detectable from the absent receipt",
    desc: "When CPI or SPI falls below a sealed threshold, BOPV-CR seals the formal variance action before any response begins: the metric, the threshold crossed, the actual value, the magnitude of breach, and the required response classification — corrective action plan, management reserve drawdown, or contract modification. A cost overrun defense of 'we were monitoring it' is answered by the BOPV-CR chain: which periods had BOPV-CR issued, and which response action was sealed.",
    seal: "BOPV-n = HMAC(K, projectId ∥ dataDate ∥ metric ∥ threshold ∥ actualValue ∥ magnitude ∥ responseClass ∥ issuedAt ∥ prevBopvTag)",
    standard: "ANSI/EIA-748 § 3.8 · DOE-STD-7101 § 4.4 · OMB A-11 Appendix J",
    feeds: "← SPIV-CR (variance trend) → formal CAP",
  },
  {
    abbrev: "BOPW", gp: "GP-#1948", num: "BOP-V",
    icon: <Send className="w-5 h-5" />, color: "violet",
    title: "Workflow Dispatch",
    why: "The dispatch is sealed before the notification — no retrospective 'we sent the review'",
    desc: "When a critical path activity hits zero float, a SPIS-CR slip probability exceeds threshold, or the AI governor returns AT_RISK, BOPW-CR seals the workflow dispatch before the notification is sent: the triggering activity, the assigned reviewer identity hash, the dispatch timestamp, the SLA response window, and the causal receipt tag. Without a BOPW-CR predating the SLA deadline, a claim that the review team was notified is an assertion, not evidence.",
    seal: "BOPW-n = HMAC(K, projectId ∥ activityId ∥ triggerReceiptTag ∥ reviewerHash ∥ slaWindowHours ∥ dispatchedAt ∥ issuedAt ∥ prevBopwTag)",
    standard: "DCMA 14-Point Float · ANSI/EIA-748 § 3.6 · FAR 52.234-4",
    feeds: "← SPIS-CR or FGOV-CR trigger",
  },
  {
    abbrev: "BOPI", gp: "GP-#1949", num: "BOP-VI",
    icon: <FileText className="w-5 h-5" />, color: "primary",
    title: "Invoice Receipt",
    why: "The chain from schedule data to payment request is unbroken and independently verifiable",
    desc: "BOPI-CR links BOPM-CR (milestone billing authorization) and BOPD-CR (deliverable certificates) into a sealed invoice record: invoice amount, billing period, contract line items hash, and recipient identity hash. An invoice without both BOPM-CR and BOPD-CR references is an uncorroborated claim against the contract. A contracting officer verifying the invoice doesn't review a PDF — they verify the receipt chain: is the BOPM-CR tag valid? Is the BOPD-CR activity at 100%?",
    seal: "BOPI-n = HMAC(K, invoiceId ∥ projectId ∥ bopmTag ∥ bopdTagsHash ∥ amount ∥ billingPeriod ∥ contractLineItemsHash ∥ recipientHash ∥ issuedAt ∥ prevBopiTag)",
    standard: "FAR 32.905 · DOE-STD-7101 · ANSI/EIA-748 § 3.7",
    feeds: "← BOPM-CR + BOPD-CR chain",
  },
  {
    abbrev: "BOPA", gp: "GP-#1950", num: "BOP-VII",
    icon: <Bell className="w-5 h-5" />, color: "amber",
    title: "Alert Routing",
    why: "Alert fatigue is measurable — the ratio of alerts issued to formal actions taken is a sealed governance metric",
    desc: "BOPA-CR seals the alert routing decision before any notification is dispatched: severity (INFO/WARN/CRITICAL), the exact metric and value that triggered it, the recipient routing hash, and the SLA for acknowledgement. The alert-to-action rate — the ratio of BOPA-CR issued to BOPV-CR remediation receipts in a period — is itself a sealed governance metric in BOPH-CR. A project where alerts are issued but no BOPV-CR responses follow has a sealed record of unacted warnings.",
    seal: "BOPA-n = HMAC(K, alertId ∥ projectId ∥ severity ∥ triggerMetric ∥ triggerValue ∥ routingHash ∥ slaHours ∥ issuedAt ∥ prevBopaTag)",
    standard: "ANSI/EIA-748 § 3.5 · DOE O 413.3B · NRC IP 88100",
    feeds: "→ BOPH-CR (alert-to-action rate)",
  },
  {
    abbrev: "BOPB", gp: "GP-#1951", num: "BOP-VIII",
    icon: <RefreshCw className="w-5 h-5" />, color: "orange",
    title: "Budget Reforecast Trigger",
    why: "A surprise budget overrun in the final period has a missing BOPB-CR trail in the prior periods",
    desc: "When EAC diverges from BAC by more than a sealed percentage threshold, BOPB-CR seals the formal reforecast authorization before any replanning begins: current EAC, original BAC, divergence percentage, the threshold crossed, and the approving authority hash. A project claiming no one saw the overrun coming is answered by the BOPB-CR chain — or its absence. If EAC was diverging for three periods and no BOPB-CR was issued, the project controls process failed, and that failure is sealed.",
    seal: "BOPB-n = HMAC(K, projectId ∥ dataDate ∥ bac ∥ eac ∥ divergencePct ∥ threshold ∥ approvingAuthorityHash ∥ issuedAt ∥ prevBopbTag)",
    standard: "ANSI/EIA-748 § 3.8 · DOE-STD-7101 § 4.5 · OMB Circular A-11",
    feeds: "← SPIV-CR degrading trend",
  },
  {
    abbrev: "BOPR", gp: "GP-#1952", num: "BOP-IX",
    icon: <Users className="w-5 h-5" />, color: "teal",
    title: "Resource Reallocation",
    why: "The resource move has a provable machine-generated basis — not a verbal instruction",
    desc: "When float consumption rate (SPIF-CR) exceeds threshold and labor hours diverge from planned (sensor harvest), BOPR-CR seals the reallocation recommendation before it is actioned: the at-risk activity, the donor activity with spare float, the labor hours to be moved, the projected float gain, and the schedule impact model. The recommendation is sealed — the PM who takes a different decision than BOPR-CR recommended has a documented deviation from the machine-generated advice.",
    seal: "BOPR-n = HMAC(K, projectId ∥ dataDate ∥ atRiskActivityId ∥ donorActivityId ∥ laborHoursToMove ∥ projectedFloatGain ∥ spifTag ∥ issuedAt ∥ prevBoprTag)",
    standard: "ANSI/EIA-748 § 3.4 · DCMA 14-Point Resources · DOE-STD-7101",
    feeds: "← SPIF-CR float erosion trigger",
  },
  {
    abbrev: "BOPH", gp: "GP-#1953", num: "BOP-X",
    icon: <Layers className="w-5 h-5" />, color: "emerald",
    title: "Operations Head",
    why: "The weekly business operations summary is a signed receipt — not a manually assembled status deck",
    desc: "BOPH-CR is the terminal receipt linking all business events in a reporting period under one HMAC: milestone billing triggers, deliverable certificates, variance actions, workflow dispatches, invoices, alerts, reforecast authorizations, and resource reallocations. It also seals the alert-to-action rate as a governance metric. A project controls officer signing off on BOPH-CR is certifying the sealed summary — not a subjective status report. The artifact submitted to the PMO or program office is machine-assembled, not hand-written.",
    seal: "BOPH-n = HMAC(K, projectId ∥ reportingPeriod ∥ bopmTagsHash ∥ bopdTagsHash ∥ bopvTagsHash ∥ bopwTagsHash ∥ bopiTagsHash ∥ bopaTagsHash ∥ bopbTagsHash ∥ boprTagsHash ∥ issuedAt ∥ prevBophTag)",
    standard: "ANSI/EIA-748 § 3.7/3.8 · DOE-STD-7101 § 5 · OMB A-11 Appendix J",
    feeds: "→ FGOV-CR governor context",
  },
];

const COLOR_MAP: Record<string, { badge: string; border: string; bg: string; icon: string }> = {
  emerald: { badge: "text-emerald-400",border: "border-emerald-500/30",bg: "bg-emerald-500/5",icon: "bg-emerald-500/15 border-emerald-500/30 text-emerald-400"},
  cyan:    { badge: "text-cyan-400",   border: "border-cyan-500/30",   bg: "bg-cyan-500/5",   icon: "bg-cyan-500/15 border-cyan-500/30 text-cyan-400"   },
  teal:    { badge: "text-teal-400",   border: "border-teal-500/30",   bg: "bg-teal-500/5",   icon: "bg-teal-500/15 border-teal-500/30 text-teal-400"   },
  red:     { badge: "text-red-400",    border: "border-red-500/30",    bg: "bg-red-500/5",    icon: "bg-red-500/15 border-red-500/30 text-red-400"     },
  violet:  { badge: "text-violet-400", border: "border-violet-500/30", bg: "bg-violet-500/5", icon: "bg-violet-500/15 border-violet-500/30 text-violet-400" },
  primary: { badge: "text-indigo-400", border: "border-indigo-500/30", bg: "bg-indigo-500/5", icon: "bg-indigo-500/15 border-indigo-500/30 text-indigo-400" },
  amber:   { badge: "text-amber-400",  border: "border-amber-500/30",  bg: "bg-amber-500/5",  icon: "bg-amber-500/15 border-amber-500/30 text-amber-400" },
  orange:  { badge: "text-orange-400", border: "border-orange-500/30", bg: "bg-orange-500/5", icon: "bg-orange-500/15 border-orange-500/30 text-orange-400" },
};

const DATA_FLOW = [
  { from: "XER / P6 / CSV", to: "FPE Activity Register", arrow: true },
  { from: "RFID / Weather / Power Sensors", to: "Harvest Data", arrow: true },
  { from: "FPE EVM Engine", to: "SV · SPI · CPI · EAC", arrow: true },
  { from: "SV · SPI · CPI · EAC", to: "FAM-BOP Receipts", arrow: true },
  { from: "FAM-BOP Receipts", to: "BOPH-CR Operations Head", arrow: true },
  { from: "BOPH-CR Operations Head", to: "FGOV-CR AI Governor", arrow: false },
];

export default function BusinessOperationsParser() {
  const [active, setActive] = useState<string | null>(null);
  const activeInv = INVENTIONS.find((i) => i.abbrev === active);

  return (
    <div className="min-h-screen bg-background text-foreground">
      <PageMeta
        title="FAM-BOP — Business Operations Parser — Guardian Posse"
        description="10-receipt translation layer: EVM schedule outputs → sealed billing triggers, vendor scorecards, deliverable certificates, invoice receipts, and workflow dispatches — every automation attributable to a measured cause."
      />

      <section className="relative overflow-hidden border-b border-border/30 pt-16 pb-14 px-6">
        <div className="absolute inset-0 bg-gradient-to-br from-emerald-950/20 via-background to-background pointer-events-none" />
        <div className="relative max-w-4xl mx-auto text-center space-y-5">
          <div className="flex flex-wrap gap-2 justify-center">
            <span className="text-[12px] font-mono border border-emerald-500/50 text-emerald-400 rounded px-2 py-0.5">10 INVENTIONS</span>
            <span className="text-[12px] font-mono border border-border/40 text-muted-foreground/70 rounded px-2 py-0.5">GP-#1944–#1953</span>
            <span className="text-[12px] font-mono border border-border/40 text-muted-foreground/70 rounded px-2 py-0.5">GP-NP-103 · § 119(e)</span>
            <span className="text-[12px] font-mono border border-border/40 text-muted-foreground/70 rounded px-2 py-0.5">ANSI/EIA-748 · DOE-STD-7101 · FAR</span>
          </div>
          <h1 className="text-4xl sm:text-5xl font-black tracking-tight leading-none">
            FAM-BOP<br />
            <span className="text-emerald-400">Business Operations<br />Parser</span>
          </h1>
          <p className="text-base text-muted-foreground max-w-2xl mx-auto leading-relaxed">
            Ten receipts that seal the translation from Forward Plan Engine EVM outputs into business operations —
            billing milestones, vendor scorecards, deliverable certificates, workflow dispatches, and invoice records.
            Every automated business action has a sealed, schedule-derived cause. Every claim traces to the parsed
            activity register. Nothing is asserted — everything is sealed.
          </p>
          <div className="flex flex-wrap gap-4 justify-center">
            {[
              { val: "10", sub: "receipts", label: "BOPM → BOPH full chain" },
              { val: "0", sub: "manual assembly", label: "BOPH-CR replaces the status deck" },
              { val: "EVM", sub: "causal chain", label: "schedule data → sealed business event" },
            ].map((s) => (
              <div key={s.label} className="rounded-xl border border-emerald-500/20 bg-emerald-500/5 p-4 min-w-[130px] text-center">
                <p className="text-2xl font-black text-emerald-400">{s.val}</p>
                <p className="text-[12px] text-muted-foreground/60 mt-0.5">{s.sub}</p>
                <p className="text-[10px] font-mono text-muted-foreground/40 mt-0.5">{s.label}</p>
              </div>
            ))}
          </div>
        </div>
      </section>

      {/* Data flow diagram */}
      <section className="max-w-5xl mx-auto px-6 pt-8">
        <div className="rounded-xl border border-border/30 bg-muted/5 p-5">
          <p className="text-[11px] font-mono uppercase tracking-widest text-muted-foreground mb-3">
            Causal Chain — Schedule Data to Business Event
          </p>
          <div className="flex flex-wrap items-center gap-1.5 text-[11px] font-mono">
            {DATA_FLOW.map((s, i) => (
              <span key={i} className="flex items-center gap-1.5">
                <span className="rounded bg-card border border-border/30 px-2 py-0.5 text-foreground/70">{s.from}</span>
                {s.arrow && <span className="text-muted-foreground/30">→</span>}
              </span>
            ))}
            <span className="rounded bg-card border border-border/30 px-2 py-0.5 text-foreground/70">
              {DATA_FLOW[DATA_FLOW.length - 1].to}
            </span>
          </div>
        </div>
      </section>

      <section className="max-w-5xl mx-auto px-6 py-10">
        <p className="text-[11px] font-mono uppercase tracking-widest text-muted-foreground mb-6">
          Select a receipt to expand →
        </p>
        <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-5">
          {INVENTIONS.map((inv, i) => {
            const c = COLOR_MAP[inv.color];
            const isActive = active === inv.abbrev;
            return (
              <motion.button
                key={inv.abbrev}
                initial={{ opacity: 0, y: 12 }}
                animate={{ opacity: 1, y: 0 }}
                transition={{ delay: i * 0.06 }}
                onClick={() => setActive(isActive ? null : inv.abbrev)}
                className={`rounded-xl border p-4 text-left transition-all ${c.border} ${c.bg} ${isActive ? "ring-2 ring-current" : "hover:brightness-110"}`}
              >
                <div className={`w-8 h-8 rounded-lg border flex items-center justify-center mb-2.5 ${c.icon}`}>
                  {inv.icon}
                </div>
                <div className={`font-mono text-[9px] font-bold uppercase tracking-wider mb-0.5 ${c.badge}`}>{inv.num}</div>
                <div className="text-sm font-bold text-foreground leading-tight">{inv.abbrev}-CR</div>
                <div className="text-[11px] text-muted-foreground mt-1 leading-snug">{inv.title}</div>
              </motion.button>
            );
          })}
        </div>

        {activeInv && (() => {
          const c = COLOR_MAP[activeInv.color];
          return (
            <motion.div key={activeInv.abbrev} initial={{ opacity: 0, y: 8 }} animate={{ opacity: 1, y: 0 }}
              className={`mt-6 rounded-xl border p-6 ${c.border} ${c.bg}`}>
              <div className={`font-mono text-[10px] font-bold uppercase tracking-widest mb-2 ${c.badge}`}>
                {activeInv.abbrev}-CR · {activeInv.gp} · {activeInv.num}
              </div>
              <h2 className="text-xl font-black text-foreground mb-1">{activeInv.title}</h2>
              <p className={`text-sm font-semibold mb-3 ${c.badge}`}>{activeInv.why}</p>
              <p className="text-sm text-muted-foreground leading-relaxed mb-4">{activeInv.desc}</p>
              <div className="rounded-lg bg-black/30 border border-border/20 px-4 py-3 mb-3">
                <p className="font-mono text-[10px] text-muted-foreground/60 mb-1">RECEIPT CONSTRUCTION</p>
                <code className="font-mono text-[11px] text-emerald-400 break-all">{activeInv.seal}</code>
              </div>
              <div className="flex flex-wrap gap-4 text-[10px] font-mono">
                <p className="text-muted-foreground/60">
                  REGULATORY: <span className="text-foreground/60">{activeInv.standard}</span>
                </p>
                <p className="text-muted-foreground/60">
                  CHAIN: <span className="text-emerald-400/70">{activeInv.feeds}</span>
                </p>
              </div>
            </motion.div>
          );
        })()}
      </section>

      <section className="max-w-5xl mx-auto px-6 pb-16 flex flex-wrap gap-3">
        <Link href="/ot-network-sovereignty">
          <a className="inline-flex items-center gap-1.5 text-sm text-muted-foreground hover:text-foreground transition-colors">
            <ChevronRight className="w-3.5 h-3.5 rotate-180" /> FAM-OTN OT Network
          </a>
        </Link>
        <Link href="/schedule-pattern-intelligence">
          <a className="inline-flex items-center gap-1.5 text-sm text-muted-foreground hover:text-foreground transition-colors">
            FAM-SPI Schedule Pattern Intelligence <ChevronRight className="w-3.5 h-3.5" />
          </a>
        </Link>
        <Link href="/patent-wall">
          <a className="inline-flex items-center gap-1.5 text-sm text-muted-foreground hover:text-foreground transition-colors">
            Full IP Moat · 962 inventions <ChevronRight className="w-3.5 h-3.5" />
          </a>
        </Link>
      </section>
    </div>
  );
}
