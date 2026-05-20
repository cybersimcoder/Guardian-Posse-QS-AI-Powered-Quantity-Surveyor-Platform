/**
 * Plutonium Shipment Regulatory Map
 *
 * Scoping tool — NOT a how-to. Given a high-level description of a proposed
 * plutonium shipment, it enumerates every regulatory regime the shipper must
 * satisfy (packaging, transport, physical security, safeguards/MC&A, export,
 * worker protection, criticality, emergency, notification) and flags which
 * apply to the user's scenario. Each row carries a citation, a one-paragraph
 * scope, and a deterministic applicability verdict that explains *why* it
 * applies given the answers entered.
 *
 * Deliberately does not produce shipping instructions, package designs,
 * route plans, dose calcs, or anything that could substitute for a licensed
 * shipper's compliance program. The output is a regulatory checklist a QA
 * lead can hand to counsel and a Type B packaging vendor.
 *
 * Regulatory bases catalogued here (non-exhaustive — the tool itself is the
 * canonical list):
 *   • 10 CFR 71              — NRC Packaging & Transportation of RAM
 *   • 49 CFR 171–180         — DOT Hazardous Materials Regulations (HMR)
 *   • IAEA SSR-6 Rev.1 (2018)— Regulations for the Safe Transport of RAM
 *   • 10 CFR 73 (esp. 73.20/25/26/27 for Cat-I, 73.67 for Cat-II/III, 73.72 notice) — Physical Protection of SNM in transit
 *   • DOE O 461.2            — Onsite Packaging and Transfer of Materials of National Security Interest
 *   • DOE O 461.1C           — Packaging and Transportation for Offsite Shipment of Materials of National Security Interest
 *   • DOE O 470.4B / 473.3A  — Safeguards & Security / Protection Program Operations
 *   • IAEA INFCIRC/225 Rev.5 — Nuclear Security Recommendations for Physical Protection
 *   • 10 CFR 74              — Material Control & Accounting of SNM
 *   • DOE O 474.2 Chg 4      — Nuclear Material Control and Accountability
 *   • 10 CFR 110             — Export & Import of Nuclear Equipment & Material (NRC)
 *   • 10 CFR 810             — Assistance to Foreign Atomic Energy Activities (DOE)
 *   • 10 CFR 20 / 10 CFR 835 — Radiation Protection (NRC / DOE)
 *   • ANSI/ANS-8 series      — Nuclear Criticality Safety
 *   • 49 CFR 397.101 et seq. — Class 7 highway routing
 *
 * Category-I/II/III SNM thresholds for plutonium are taken from 10 CFR 73.2
 * ("strategic special nuclear material" definition) and 10 CFR 73 Appendix C.
 */

import { useState, useMemo } from "react";
import { Link } from "wouter";
import SiteMeta from "@/components/SiteMeta";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Label } from "@/components/ui/label";
import {
  Select, SelectContent, SelectItem, SelectTrigger, SelectValue,
} from "@/components/ui/select";
import {
  Atom, Package, Truck, ShieldAlert, FileSearch, Globe2, Activity, Bell,
  AlertTriangle, BookOpen, CheckCircle2, Circle, HelpCircle, XCircle,
  ExternalLink, ClipboardList, RotateCcw,
} from "lucide-react";

// ─── Scenario model ──────────────────────────────────────────────────────────
//
// Every answer is "unknown" by default. The tool produces conservative
// (over-include) verdicts in the face of unknowns — a regulatory map should
// err toward "this might apply, check it" rather than "this doesn't apply".

type Isotope =
  | "unknown"
  | "Pu-238"            // High specific activity, heat source / RTG
  | "Pu-239"            // Weapons-usable, primary SNM concern
  | "Pu-240"            // Reactor-grade indicator, spontaneous fission
  | "Pu-241"            // Decays to Am-241 (builds in over years)
  | "weapons-grade"     // >93% Pu-239
  | "reactor-grade"     // Pu-239 ~55–70%, significant Pu-240/241
  | "fuel-grade"        // 7–19% Pu-240
  | "mixed-am241";      // Aged Pu with significant Am-241 ingrowth

type Form =
  | "unknown"
  | "metal"
  | "oxide-PuO2"
  | "nitrate-solution"
  | "mox-fuel-pellet"
  | "sealed-source"
  | "contaminated-waste"
  | "samples-grams";

type QuantityBand =
  | "unknown"
  | "under-15g"     // Below Cat-III threshold for Pu in 10 CFR 73.2
  | "15g-500g"      // Category III SNM (low strategic significance)
  | "500g-2kg"      // Category II SNM (moderate strategic significance)
  | "over-2kg";     // Category I SNM — Strategic SNM (formula quantity)

type Mode =
  | "unknown"
  | "highway"
  | "rail"
  | "cargo-air"
  | "passenger-air"   // Effectively prohibited for Cat-I/II Pu in normal commerce
  | "vessel-cargo"
  | "doe-secure-transport"; // OST (Office of Secure Transportation) for DOE shipments

type Scope =
  | "unknown"
  | "onsite"           // Within a single licensed site boundary
  | "intrastate"
  | "interstate"
  | "export"
  | "import";

type Endpoint =
  | "unknown"
  | "doe-site"
  | "nrc-licensed-facility"
  | "doe-contractor-lab"
  | "foreign-state"
  | "commercial-disposal";

interface Scenario {
  isotope: Isotope;
  form: Form;
  quantity: QuantityBand;
  mode: Mode;
  scope: Scope;
  endpoint: Endpoint;
}

const INITIAL_SCENARIO: Scenario = {
  isotope: "unknown",
  form: "unknown",
  quantity: "unknown",
  mode: "unknown",
  scope: "unknown",
  endpoint: "unknown",
};

// ─── Helpers: derived booleans about the scenario ────────────────────────────

const isFissile = (s: Scenario): "yes" | "maybe" | "no" => {
  // Per 10 CFR 71.4 and 49 CFR 173.403, "fissile material" means:
  //   Pu-238, Pu-239, Pu-241, U-233, U-235.
  // Pu-240 alone is NOT fissile by regulatory definition (it is fissionable
  // to fast neutrons but not listed in the fissile definition). Any realistic
  // mixture of plutonium isotopes contains Pu-239 (and usually Pu-241), so
  // mixed-grade material is fissile.
  switch (s.isotope) {
    case "unknown":    return "maybe";
    case "Pu-240":     return "no";
    case "Pu-238":
    case "Pu-239":
    case "Pu-241":
    case "weapons-grade":
    case "reactor-grade":
    case "fuel-grade":
    case "mixed-am241": return "yes";
  }
};

const snmCategory = (s: Scenario): "I" | "II" | "III" | "below" | "unknown" => {
  // 10 CFR 73.2 strategic-significance categories for plutonium:
  //   Cat-I  (Strategic SNM / formula quantity):           ≥ 2 kg Pu
  //   Cat-II (SNM of moderate strategic significance):     ≥ 500 g and < 2 kg Pu
  //   Cat-III(SNM of low strategic significance):          ≥ 15 g  and < 500 g Pu
  //   Below: < 15 g Pu
  switch (s.quantity) {
    case "over-2kg":   return "I";
    case "500g-2kg":   return "II";
    case "15g-500g":   return "III";
    case "under-15g":  return "below";
    default:           return "unknown";
  }
};

const isInternational = (s: Scenario): boolean =>
  s.scope === "export" || s.scope === "import";

const isOnsiteOnly = (s: Scenario): boolean => s.scope === "onsite";

const isAirMode = (s: Scenario): boolean =>
  s.mode === "cargo-air" || s.mode === "passenger-air";

// ─── Verdict type & rendering ────────────────────────────────────────────────

type Verdict = "applies" | "likely" | "possibly" | "not-applicable" | "unknown";

const VERDICT_META: Record<Verdict, { label: string; tone: string; icon: typeof Circle }> = {
  applies:         { label: "Applies",          tone: "bg-red-50 text-red-800 border-red-300 dark:bg-red-950/50 dark:text-red-200 dark:border-red-800",                         icon: CheckCircle2 },
  likely:          { label: "Likely applies",   tone: "bg-orange-50 text-orange-800 border-orange-300 dark:bg-orange-950/50 dark:text-orange-200 dark:border-orange-800",       icon: CheckCircle2 },
  possibly:        { label: "Possibly applies", tone: "bg-amber-50 text-amber-800 border-amber-300 dark:bg-amber-950/50 dark:text-amber-200 dark:border-amber-800",             icon: HelpCircle },
  "not-applicable":{ label: "Not applicable",   tone: "bg-emerald-50 text-emerald-800 border-emerald-300 dark:bg-emerald-950/50 dark:text-emerald-200 dark:border-emerald-800", icon: XCircle },
  unknown:         { label: "Answer the scoping questions", tone: "bg-slate-50 text-slate-700 border-slate-300 dark:bg-slate-800 dark:text-slate-300 dark:border-slate-700",    icon: HelpCircle },
};

// ─── Regulatory regimes ──────────────────────────────────────────────────────

type Domain =
  | "packaging"
  | "transport"
  | "security"
  | "safeguards"
  | "export"
  | "worker-safety"
  | "emergency"
  | "criticality"
  | "notification";

const DOMAIN_META: Record<Domain, { label: string; icon: typeof Package; tone: string }> = {
  packaging:     { label: "Packaging & Certification",   icon: Package,      tone: "text-indigo-700 bg-indigo-50 dark:text-indigo-300 dark:bg-indigo-950/50" },
  transport:     { label: "Transport Classification",    icon: Truck,        tone: "text-blue-700 bg-blue-50 dark:text-blue-300 dark:bg-blue-950/50" },
  security:      { label: "Physical Protection",         icon: ShieldAlert,  tone: "text-red-700 bg-red-50 dark:text-red-300 dark:bg-red-950/50" },
  safeguards:    { label: "Safeguards / MC&A",           icon: FileSearch,   tone: "text-purple-700 bg-purple-50 dark:text-purple-300 dark:bg-purple-950/50" },
  export:        { label: "Export / Import Licensing",   icon: Globe2,       tone: "text-teal-700 bg-teal-50 dark:text-teal-300 dark:bg-teal-950/50" },
  "worker-safety":{ label: "Worker & Public Protection", icon: Activity,     tone: "text-orange-700 bg-orange-50 dark:text-orange-300 dark:bg-orange-950/50" },
  emergency:     { label: "Emergency Response",          icon: AlertTriangle,tone: "text-amber-700 bg-amber-50 dark:text-amber-300 dark:bg-amber-950/50" },
  criticality:   { label: "Criticality Safety",          icon: Atom,         tone: "text-pink-700 bg-pink-50 dark:text-pink-300 dark:bg-pink-950/50" },
  notification:  { label: "Advance Notification",        icon: Bell,         tone: "text-cyan-700 bg-cyan-50 dark:text-cyan-300 dark:bg-cyan-950/50" },
};

interface Reg {
  id: string;
  citation: string;
  title: string;
  domain: Domain;
  scope: string;        // Plain-English: who it binds and when
  obligations: string[];// Bullet list of the headline obligations
  applies: (s: Scenario) => Verdict;
  why: (s: Scenario) => string;
  link?: { label: string; href: string };
}

const REGS: Reg[] = [
  // ── PACKAGING ──────────────────────────────────────────────────────────────
  {
    id: "10cfr71",
    citation: "10 CFR Part 71",
    title: "NRC — Packaging and Transportation of Radioactive Material",
    domain: "packaging",
    scope:
      "Binds any NRC licensee that transports licensed material or delivers it to a carrier for transport. Establishes the package-certification regime (Type A, Type B, Type C, fissile) and adopts most DOT requirements by reference.",
    obligations: [
      "Use a package whose design has an NRC Certificate of Compliance (CoC) for the contents and quantity (§71.12, §71.17)",
      "Maintain a Quality Assurance program per Subpart H for design, fabrication, use, maintenance, and repair of Type B and fissile packages",
      "Register as a user of each CoC before first use (§71.17(c))",
      "Report defects and noncompliances under §71.95",
    ],
    applies: (s) => {
      if (s.endpoint === "doe-site" || s.mode === "doe-secure-transport") return "possibly"; // DOE-to-DOE often runs under DOE orders instead
      if (isFissile(s) === "yes") return "applies";
      return "likely";
    },
    why: (s) =>
      s.endpoint === "doe-site"
        ? "DOE-to-DOE moves can fall under DOE O 461.1C / 461.2 rather than NRC Part 71, but commercial-carrier legs and any handoff to an NRC licensee bring Part 71 back in."
        : isFissile(s) === "yes"
        ? "Selected isotope/grade is fissile under 10 CFR 71.4, which triggers Part 71's Type B + fissile package CoC and QA requirements."
        : "Even a non-fissile Pu-240 stream still requires a Part 71-certified package because the activity per package exceeds Type A limits — only the fissile subpart of Part 71 drops out.",
    link: { label: "NRC — 10 CFR Part 71", href: "https://www.nrc.gov/reading-rm/doc-collections/cfr/part071/" },
  },
  {
    id: "iaea-ssr6",
    citation: "IAEA SSR-6 Rev.1 (2018)",
    title: "IAEA — Regulations for the Safe Transport of Radioactive Material",
    domain: "packaging",
    scope:
      "International equivalent of 10 CFR 71 + 49 CFR. Required for any cross-border movement; competent authorities (US: NRC + DOT) issue equivalent or revalidated certificates.",
    obligations: [
      "Use a package certified by competent authorities of countries of origin, transit, and destination",
      "Type B(U) — Unilateral approval; Type B(M) — Multilateral approval required when design departs from SSR-6",
      "Fissile package: criticality safety index (CSI) on each package and conveyance",
    ],
    applies: (s) => (isInternational(s) ? "applies" : "not-applicable"),
    why: (s) =>
      isInternational(s)
        ? "International shipment — SSR-6 governs the package certificate and its multilateral revalidation in each transit/destination state."
        : "Domestic shipments are governed by 10 CFR 71 and 49 CFR, which already implement SSR-6 in substance.",
    link: { label: "IAEA SSR-6 Rev.1", href: "https://www.iaea.org/publications/12288/regulations-for-the-safe-transport-of-radioactive-material" },
  },
  {
    id: "type-b-cert",
    citation: "10 CFR 71.51 / 71.61 / 71.64 / 71.74",
    title: "Type B(U), Type B(M), Type C, and Fissile Package Standards",
    domain: "packaging",
    scope:
      "Plutonium quantities in commerce overwhelmingly exceed Type A limits (Pu-239 A2 = 0.001 TBq) and must ship in a Type B package. Air shipment of large quantities triggers the more stringent Type C standard. Fissile packages must demonstrate subcriticality under hypothetical accident conditions.",
    obligations: [
      "Type B: survive 9 m drop + 1 m punch + 30 min @ 800 °C fire + 15 m immersion (hypothetical accident conditions)",
      "Type C (air): enhanced thermal and impact tests for air transport of >3000 A1/A2 or 100,000 A2 unirradiated solids",
      "Fissile (§71.55): subcritical with water in-leakage under normal and accident conditions; CSI per §71.59",
      "Pu metal in shipping container limited to 20 Ci per §71.63 unless approved otherwise",
    ],
    applies: (s) => {
      if (isAirMode(s) && (snmCategory(s) === "I" || snmCategory(s) === "II")) return "applies";
      return "applies";
    },
    why: (s) =>
      isAirMode(s)
        ? "Air mode + Pu in any meaningful quantity → Type C package likely required in addition to fissile CoC."
        : "Pu-239/Pu-238 A2 limits (0.001 TBq) mean even gram quantities exceed Type A — Type B is essentially mandatory.",
  },

  // ── TRANSPORT ──────────────────────────────────────────────────────────────
  {
    id: "49cfr-hmr",
    citation: "49 CFR 171–180 (HMR)",
    title: "DOT Hazardous Materials Regulations — Class 7 (Radioactive)",
    domain: "transport",
    scope:
      "DOT/PHMSA rules for offering, packaging, communicating, and transporting Class 7 hazmat. Applies to every offeror and carrier in commerce, regardless of NRC licensure.",
    obligations: [
      "Hazmat Employee training per §172.704 within 90 days of assignment, refreshed every 3 years",
      "Shipping papers per §172.200 with proper shipping name, UN ID, Class 7, package category, activity, TI, CSI",
      "Marking, labeling, placarding per §172 Subparts D/E/F (RADIOACTIVE labels + UN 2916/2917/3324/3325 etc.)",
      "Emergency response info per §172.602; HM-232 security plan per §172.800 (almost certainly required for Pu)",
    ],
    applies: (s) => (isOnsiteOnly(s) ? "not-applicable" : "applies"),
    why: (s) =>
      isOnsiteOnly(s)
        ? "Strictly onsite transfers are exempt from the HMR (§171.1(d)). Any movement on public ROW pulls the full HMR back in."
        : "Any move in commerce — even a single drum on a flatbed across a public road — is Class 7 hazmat and fully HMR-regulated.",
    link: { label: "PHMSA — Class 7 RAM", href: "https://www.phmsa.dot.gov/standards-rulemaking/transport-radioactive-materials" },
  },
  {
    id: "49cfr-routing",
    citation: "49 CFR 397.101–397.103",
    title: "Highway Routing of Class 7 Materials",
    domain: "transport",
    scope:
      "Routing requirements for HRCQ (Highway Route Controlled Quantity) shipments — defined at §173.403 as ≥3000 A1 or A2 (per package), which most Pu shipments hit immediately. State route-designation authority lives here.",
    obligations: [
      "Preferred routes: Interstate System or state-designated alternate",
      "State and tribal route-designation notice to MCSAP/PHMSA",
      "Driver training, HRCQ placards, and route plan in cab",
    ],
    applies: (s) => {
      if (s.mode !== "highway" && s.mode !== "doe-secure-transport") return "not-applicable";
      return "likely";
    },
    why: (s) =>
      s.mode === "highway"
        ? "Highway mode + plutonium → HRCQ thresholds almost always tripped; preferred-route rule applies."
        : s.mode === "doe-secure-transport"
        ? "DOE OST uses its own route-planning under DOE orders, but state notifications and preferred-route principles still apply on shared infrastructure."
        : "Highway routing rules only apply to highway mode.",
  },
  {
    id: "ti-csi",
    citation: "49 CFR 173.403 / 173.457 (TI, CSI)",
    title: "Transport Index & Criticality Safety Index",
    domain: "transport",
    scope:
      "Every fissile package must carry both a Transport Index (TI, dose-rate based) and a Criticality Safety Index (CSI, criticality-safety based). Conveyance totals are limited.",
    obligations: [
      "TI per package ≤ 10 (else Exclusive Use required)",
      "Sum of CSI in a non-exclusive-use conveyance ≤ 50; exclusive-use ≤ 100",
      "Surface dose ≤ 200 mrem/h (closed transport vehicle, exclusive use) — see §173.441",
    ],
    applies: (s) => {
      const f = isFissile(s);
      if (f === "yes") return "applies";
      if (f === "no") return "possibly";   // Pu-240 alone is non-fissile, but any real-world Pu stream contains fissile isotopes
      return "likely";
    },
    why: (s) => {
      const f = isFissile(s);
      if (f === "yes") return "Selected isotope/grade is fissile under 10 CFR 71.4 / 49 CFR 173.403 — TI and CSI both required on each package.";
      if (f === "no") return "Pu-240 alone is not in the regulatory fissile definition (10 CFR 71.4 lists Pu-238/239/241, U-233/235). Real-world Pu-240 streams almost always carry fissile contaminants — confirm assay before claiming non-fissile.";
      return "Isotope not yet specified — assume fissile (CSI required) until the assay shows otherwise.";
    },
    link: { label: "RAM Transport Index Calculator", href: "/transport-index-calculator" },
  },

  // ── SECURITY ───────────────────────────────────────────────────────────────
  {
    id: "10cfr73-cat1",
    citation: "10 CFR 73.20, 73.25, 73.26, 73.27",
    title: "Physical Protection of Cat-I SNM (Strategic SNM) — In Transit",
    domain: "security",
    scope:
      "Governing in-transit physical-protection regime for Category I (formula quantity) SNM, including ≥2 kg of plutonium. §73.20 sets general performance objectives; §73.25 covers transportation requirements; §73.26 sets out specific transportation physical-protection systems; §73.27 covers notification and reporting. 10 CFR 73.37 is a separate regime for spent fuel and is not the controlling Pu-shipment citation.",
    obligations: [
      "Armed escorts (typically OST agents for DOE shipments; cleared armed escorts for NRC-licensee shipments)",
      "Pre-coordinated route with NRC concurrence; vehicle immobilization features; intrusion-resistant cargo compartment per §73.26",
      "Two-way continuous communication with movement control center; periodic position reporting",
      "Background-checked, access-authorized drivers and escorts; Safeguards Information (SGI) protection of route/schedule per §73.21",
    ],
    applies: (s) => {
      const cat = snmCategory(s);
      if (cat === "I") return "applies";
      if (cat === "unknown") return "possibly";
      return "not-applicable";
    },
    why: (s) => {
      const cat = snmCategory(s);
      if (cat === "I") return "Category I SNM (≥2 kg Pu) → Strategic SNM; full §73.20/73.25/73.26/73.27 in-transit physical-protection regime.";
      if (cat === "unknown") return "Quantity unknown — if ≥2 kg of Pu is in scope, this entire regime engages.";
      return "Below the Cat-I threshold — Cat-II/III physical-protection regime under §73.67 applies instead (see next row).";
    },
    link: { label: "NRC — 10 CFR Part 73", href: "https://www.nrc.gov/reading-rm/doc-collections/cfr/part073/" },
  },
  {
    id: "10cfr73-67",
    citation: "10 CFR 73.67",
    title: "Physical Protection of Cat-II / Cat-III SNM — Fixed Site and In Transit",
    domain: "security",
    scope:
      "Physical-protection regime for SNM of moderate strategic significance (Cat-II: ≥500 g and <2 kg Pu) and low strategic significance (Cat-III: ≥15 g and <500 g Pu). §73.67(d) governs Cat-II in transit; §73.67(g) governs Cat-III in transit. Less prescriptive than §73.20 et seq., but still requires written protection program.",
    obligations: [
      "Cat-II in transit (§73.67(d)): tamper-indicating sealing, written transportation procedures, periodic in-route check-ins",
      "Cat-III in transit (§73.67(g)): tamper-indicating seals + receipt confirmation by receiver within 7 days",
      "Documented Physical Security Plan accepted by NRC as part of the materials license",
    ],
    applies: (s) => {
      const cat = snmCategory(s);
      if (cat === "II" || cat === "III") return "applies";
      if (cat === "unknown") return "possibly";
      return "not-applicable";
    },
    why: (s) => {
      const cat = snmCategory(s);
      if (cat === "II") return "Category II SNM (≥500 g and <2 kg Pu) → §73.67(d) in-transit physical protection.";
      if (cat === "III") return "Category III SNM (≥15 g and <500 g Pu) → §73.67(g) lower-threshold protection regime.";
      if (cat === "I") return "Cat-I supersedes — §73.20/73.25/73.26 govern instead of §73.67.";
      if (cat === "below") return "Below Cat-III formula quantity — license conditions may still impose physical-protection measures.";
      return "Quantity unknown — assume some §73.67 obligations once you cross the 15 g Pu Cat-III floor.";
    },
    link: { label: "NRC — 10 CFR 73.67", href: "https://www.nrc.gov/reading-rm/doc-collections/cfr/part073/part073-0067.html" },
  },
  {
    id: "infcirc-225",
    citation: "IAEA INFCIRC/225 Rev.5",
    title: "Nuclear Security Recommendations for Physical Protection of Nuclear Material",
    domain: "security",
    scope:
      "International physical-protection baseline. The destination state's competent authority must be satisfied that the shipper's protection regime meets INFCIRC/225 Rev.5 for the relevant category.",
    obligations: [
      "Category I Pu shipments: armed escort, response force engagement, real-time tracking",
      "Threat assessment and design basis threat (DBT) coordination with receiving state",
      "Information security for transport plan (transport details are classified or sensitive in most jurisdictions)",
    ],
    applies: (s) => (isInternational(s) ? "applies" : "not-applicable"),
    why: (s) =>
      isInternational(s)
        ? "International shipment of Pu — receiving and transit states will require demonstration of INFCIRC/225 Rev.5 conformance."
        : "Domestic protection is governed by 10 CFR 73 (or DOE O 470.4B for DOE shipments).",
    link: { label: "IAEA INFCIRC/225 Rev.5", href: "https://www.iaea.org/publications/8629/nuclear-security-recommendations-on-physical-protection-of-nuclear-material-and-nuclear-facilities" },
  },
  {
    id: "doe-o-461",
    citation: "DOE O 461.1C / 461.2",
    title: "DOE Packaging & Transportation Orders (Offsite / Onsite Materials of National Security Interest)",
    domain: "security",
    scope:
      "DOE-system equivalents to NRC Part 71 and 10 CFR 73 for DOE-owned plutonium. Office of Secure Transportation (OST) generally executes Cat-I/II SNM moves under these orders.",
    obligations: [
      "Use OST (Office of Secure Transportation) Safe Secure Trailers / SGT-equivalent for Cat-I SNM",
      "Transportation Safety Document (TSD) per DOE-STD-5002 for offsite shipments",
      "Federal Agent escorts, Federal protective force response coordination",
    ],
    applies: (s) =>
      s.endpoint === "doe-site" || s.endpoint === "doe-contractor-lab" || s.mode === "doe-secure-transport"
        ? "applies"
        : "not-applicable",
    why: (s) =>
      s.endpoint === "doe-site" || s.endpoint === "doe-contractor-lab"
        ? "DOE-to-DOE move → DOE O 461 series applies; OST is the default for Cat-I/II."
        : s.mode === "doe-secure-transport"
        ? "OST mode selected → DOE orders govern."
        : "Commercial / NRC-licensee endpoint → NRC + DOT regime instead of DOE orders.",
  },

  // ── SAFEGUARDS / MC&A ──────────────────────────────────────────────────────
  {
    id: "10cfr74",
    citation: "10 CFR Part 74",
    title: "NRC — Material Control & Accounting of Special Nuclear Material",
    domain: "safeguards",
    scope:
      "Shipper-receiver difference resolution, item accounting, tamper-indicating devices (TIDs), and timely confirmation of receipt. Subpart B (general), Subpart C (low strategic), Subpart D (moderate strategic), Subpart E (strategic).",
    obligations: [
      "Issue ship/receive documentation; investigate any shipper-receiver difference (SRD) beyond limits of error",
      "Apply tamper-indicating devices and record their identities",
      "Receiver confirms receipt to shipper within timeframes scaled to category",
      "DOE shipments use NMMSS (Nuclear Materials Management & Safeguards System) reporting",
    ],
    applies: (s) => {
      const cat = snmCategory(s);
      if (cat === "below") return "possibly";   // Below formula but still SNM — basic accounting still required
      if (cat === "unknown") return "possibly";
      return "applies";
    },
    why: (s) =>
      snmCategory(s) === "below"
        ? "Below the Cat-III formula threshold, but all SNM remains subject to baseline accountancy under §74.19 and your facility license conditions."
        : "Pu is SNM under §70.4 — MC&A subpart selected by category drives shipper/receiver accountancy and SRD investigation.",
    link: { label: "NRC — 10 CFR Part 74", href: "https://www.nrc.gov/reading-rm/doc-collections/cfr/part074/" },
  },
  {
    id: "doe-o-474",
    citation: "DOE O 474.2 Chg 4",
    title: "DOE — Nuclear Material Control and Accountability",
    domain: "safeguards",
    scope:
      "DOE-system MC&A equivalent. Required for any DOE site or DOE contractor handling the material at either end of the move.",
    obligations: [
      "Material balance reporting to NMMSS at prescribed intervals",
      "TID application and verification at transfer points",
      "Loss/diversion incident reporting per DOE O 232.2",
    ],
    applies: (s) =>
      s.endpoint === "doe-site" || s.endpoint === "doe-contractor-lab"
        ? "applies"
        : "not-applicable",
    why: (s) =>
      s.endpoint === "doe-site" || s.endpoint === "doe-contractor-lab"
        ? "Move terminates at a DOE site/lab → DOE O 474.2 governs the receiving end's accountancy."
        : "Non-DOE endpoint → NRC 10 CFR 74 instead.",
  },

  // ── EXPORT / IMPORT ────────────────────────────────────────────────────────
  {
    id: "10cfr110",
    citation: "10 CFR Part 110",
    title: "NRC — Export and Import of Nuclear Equipment and Material",
    domain: "export",
    scope:
      "Specific NRC license required to export plutonium. Imports of plutonium also require NRC approval. Reviews coordinated with Executive Branch (State, DOE, DOD, Commerce).",
    obligations: [
      "Submit NRC Form 7 specific license application well in advance (months, often >1 year for Pu)",
      "Demonstrate consistency with US export-control policy, peaceful-use assurances, and IAEA safeguards in the recipient state",
      "Country-specific 123 Agreement coverage; subsequent arrangements may be required",
    ],
    applies: (s) => (isInternational(s) ? "applies" : "not-applicable"),
    why: (s) =>
      isInternational(s)
        ? "Cross-border move of plutonium → Part 110 specific export/import license; expect long lead times."
        : "Domestic-only shipment — no NRC export/import license needed.",
    link: { label: "NRC — Part 110 Export/Import", href: "https://www.nrc.gov/reading-rm/doc-collections/cfr/part110/" },
  },
  {
    id: "10cfr810",
    citation: "10 CFR Part 810",
    title: "DOE — Assistance to Foreign Atomic Energy Activities",
    domain: "export",
    scope:
      "Authorization (general or specific) required when US persons engage in production or development of SNM outside the US. Often interacts with Part 110 for tangible exports.",
    obligations: [
      "Specific authorization from DOE/NNSA for sensitive countries or activities",
      "Compliance with Atomic Energy Act §57b and country-specific restrictions",
    ],
    applies: (s) =>
      s.scope === "export" ? "likely" : "not-applicable",
    why: (s) =>
      s.scope === "export"
        ? "Any US-person assistance accompanying the exported material (training, technology transfer, installation) layers Part 810 on top of Part 110."
        : "No foreign-assistance dimension — not triggered.",
  },

  // ── WORKER & PUBLIC PROTECTION ─────────────────────────────────────────────
  {
    id: "10cfr20",
    citation: "10 CFR Part 20",
    title: "NRC — Standards for Protection Against Radiation",
    domain: "worker-safety",
    scope:
      "Occupational dose limits, public dose limits, posting, surveys, respiratory protection, and waste-disposal baseline. Applies to any NRC licensee handling the material end-to-end.",
    obligations: [
      "TEDE ≤ 5 rem/yr occupational, 0.1 rem/yr public (§20.1201, §20.1301)",
      "Pu inhalation: extremely restrictive Annual Limit on Intake (ALI) → respiratory protection program per §20.1703",
      "Surveys per §20.1501 at every package handling step",
    ],
    applies: (s) =>
      s.endpoint === "doe-site" || s.endpoint === "doe-contractor-lab"
        ? "not-applicable"
        : "applies",
    why: (s) =>
      s.endpoint === "doe-site" || s.endpoint === "doe-contractor-lab"
        ? "DOE worker protection runs under 10 CFR 835; NRC Part 20 governs NRC-licensee personnel."
        : "NRC licensee → Part 20 governs everyone touching the material in transit and at the dock.",
    link: { label: "NRC — 10 CFR Part 20", href: "https://www.nrc.gov/reading-rm/doc-collections/cfr/part020/" },
  },
  {
    id: "10cfr835",
    citation: "10 CFR Part 835",
    title: "DOE — Occupational Radiation Protection",
    domain: "worker-safety",
    scope:
      "DOE-system worker protection. Same numerical limits as Part 20 in most respects, plus DOE-specific implementation (ALARA goals, internal-dosimetry program for actinides).",
    obligations: [
      "Internal dosimetry program required for workers with reasonable likelihood of intakes (§835.402)",
      "Pu inhalation: bioassay program (urine, fecal, in-vivo lung counting)",
      "Posting, contamination control, and access authorization per Subparts L–P",
    ],
    applies: (s) =>
      s.endpoint === "doe-site" || s.endpoint === "doe-contractor-lab" || s.mode === "doe-secure-transport"
        ? "applies"
        : "not-applicable",
    why: (s) =>
      s.endpoint === "doe-site" || s.endpoint === "doe-contractor-lab"
        ? "DOE endpoint → DOE workers and DOE contractor staff are covered by Part 835."
        : "Non-DOE endpoint and non-OST move → NRC Part 20 governs instead.",
  },

  // ── EMERGENCY ──────────────────────────────────────────────────────────────
  {
    id: "49cfr172-600",
    citation: "49 CFR 172.600–172.606",
    title: "Emergency Response Information & ER Telephone Number",
    domain: "emergency",
    scope:
      "Shipping papers must carry an emergency response telephone number monitored 24/7 by a person knowledgeable of the hazards, plus an Emergency Response Information document (often Emergency Response Guidebook reference or shipper-prepared sheet).",
    obligations: [
      "24/7 monitored ER phone number on shipping papers",
      "ER information immediately available to the driver",
      "CHEMTREC or equivalent contract acceptable for the phone-number requirement",
    ],
    applies: (s) => (isOnsiteOnly(s) ? "not-applicable" : "applies"),
    why: (s) =>
      isOnsiteOnly(s)
        ? "Onsite-only transfer is outside the HMR."
        : "Any commerce shipment must carry the 24/7 ER number and ER information sheet.",
  },

  // ── CRITICALITY ────────────────────────────────────────────────────────────
  {
    id: "ans-8-series",
    citation: "ANSI/ANS-8.1, 8.7, 8.17",
    title: "Nuclear Criticality Safety — Single-Parameter Limits & Storage of Fissile Materials",
    domain: "criticality",
    scope:
      "Industry consensus standards underpinning the criticality-safety basis for any fissile package and its handling/storage. Referenced by NRC inspection guidance and incorporated by reference into many license conditions.",
    obligations: [
      "Document a criticality safety evaluation (CSE) for the package + contents combination",
      "Apply single-parameter limits or validated calculations for the configuration",
      "Procedure controls and operator training per ANS-8.19 for handling at shipper/receiver docks",
    ],
    applies: (s) => {
      const f = isFissile(s);
      if (f === "yes") return "applies";
      if (f === "no") return "likely";   // Even non-fissile Pu-240 in practice carries fissile isotopes; CSE still expected
      return "likely";
    },
    why: (s) => {
      const f = isFissile(s);
      if (f === "yes") return "Fissile content present — a documented Criticality Safety Evaluation is required for the package + contents combination and for handling procedures at both docks.";
      return "Pu-240-only is non-fissile by regulatory definition, but criticality safety screening is still expected practice for any plutonium-bearing stream — assays drift and Pu-240 streams typically carry Pu-239/241 contaminants.";
    },
    link: { label: "ANSI/ANS-8.1 background", href: "/blog/ansi-ans-8-1-nuclear-criticality-safety-single-parameter-limits" },
  },

  // ── ADVANCE NOTIFICATION ───────────────────────────────────────────────────
  {
    id: "10cfr73-72",
    citation: "10 CFR 73.72",
    title: "Requirement for Advance Notice of Shipment of Formula Quantities of Strategic SNM, SSNM of Moderate Strategic Significance, or Spent Fuel",
    domain: "notification",
    scope:
      "Written advance notice to the NRC (and to affected governors / state-designated officials) before shipment of Cat-I/II SNM. Schedules and routes are Safeguards Information and are protected from public disclosure.",
    obligations: [
      "Advance written notification to NRC Director of Nuclear Material Safety and Safeguards",
      "Notice timing (typically 10 days before shipment for Cat-I/II) and contents per §73.72",
      "Schedule and route handled as Safeguards Information (SGI) per §73.21",
    ],
    applies: (s) => {
      const cat = snmCategory(s);
      if (cat === "I" || cat === "II") return "applies";
      if (cat === "unknown") return "possibly";
      return "not-applicable";
    },
    why: (s) => {
      const cat = snmCategory(s);
      if (cat === "I" || cat === "II") return "Cat-I/II SNM → §73.72 advance notice to NRC required.";
      if (cat === "III") return "Cat-III is below the §73.72 trigger, but state notification may still apply under license conditions or DOE order.";
      return "Quantity unknown — confirm whether Cat-I/II thresholds are met.";
    },
  },
];

// ─── Component ───────────────────────────────────────────────────────────────

export default function PlutoniumShipmentRegMap() {
  const [s, setS] = useState<Scenario>(INITIAL_SCENARIO);

  const verdicts = useMemo(
    () => REGS.map((r) => ({ reg: r, verdict: r.applies(s), why: r.why(s) })),
    [s],
  );

  const counts = useMemo(() => {
    const c: Record<Verdict, number> = { applies: 0, likely: 0, possibly: 0, "not-applicable": 0, unknown: 0 };
    for (const v of verdicts) c[v.verdict]++;
    return c;
  }, [verdicts]);

  const grouped = useMemo(() => {
    const g: Record<Domain, typeof verdicts> = {
      packaging: [], transport: [], security: [], safeguards: [],
      export: [], "worker-safety": [], emergency: [], criticality: [], notification: [],
    };
    for (const v of verdicts) g[v.reg.domain].push(v);
    return g;
  }, [verdicts]);

  const cat = snmCategory(s);
  const allUnknown = Object.values(s).every((v) => v === "unknown");

  return (
    <div className="min-h-screen bg-slate-50 dark:bg-slate-950">
      <SiteMeta
        title="Plutonium Shipment Regulatory Map — Kojie AI"
        description="Regulatory scoping tool for plutonium shipments. Catalogues every NRC, DOT, DOE, and IAEA regime that applies — 10 CFR 71, 49 CFR 173, 10 CFR 73.20/25/26/27 (Cat-I) and 73.67 (Cat-II/III), §73.72 advance notice, IAEA SSR-6, INFCIRC/225 Rev.5, DOE O 461.2, 10 CFR Part 110/810, 10 CFR 74, ANS-8 — and flags applicability against your shipment profile."
        keywords="plutonium shipment regulations, Pu-238 transport, Pu-239 transport, 10 CFR 71, 49 CFR 173, IAEA SSR-6, 10 CFR 73.20, 10 CFR 73.67, §73.72 advance notification, INFCIRC/225, DOE O 461.2, NRC Part 110, NRC Part 74, criticality safety index, Type B package plutonium, strategic SNM transport, Category I SNM"
      />

      <div className="max-w-7xl mx-auto px-4 sm:px-6 py-10">
        {/* Header */}
        <div className="mb-8">
          <Link href="/" className="text-sm text-slate-500 hover:text-slate-700 dark:text-slate-400 dark:hover:text-slate-200">← All tools</Link>
          <div className="flex items-start gap-4 mt-3">
            <div className="p-3 bg-indigo-100 rounded-lg dark:bg-indigo-950/50">
              <Atom className="w-7 h-7 text-indigo-700 dark:text-indigo-300" />
            </div>
            <div>
              <h1 className="text-3xl font-bold text-slate-900 dark:text-slate-100">Plutonium Shipment Regulatory Map</h1>
              <p className="text-slate-600 mt-2 max-w-3xl dark:text-slate-400">
                A regulatory scoping tool — not a how-to. Answer six questions about a proposed
                plutonium shipment and the tool will enumerate every NRC, DOT, DOE, and IAEA
                regime that applies, with citations and a one-paragraph scope for each. Use the
                output to brief counsel, scope a Type-B packaging vendor, and build a compliance
                matrix. It does not produce package designs, route plans, dose calculations, or
                anything that substitutes for a licensed shipper's compliance program.
              </p>
            </div>
          </div>
        </div>

        {/* Scoping form */}
        <Card className="mb-6">
          <CardHeader>
            <CardTitle className="flex items-center gap-2 text-lg">
              <ClipboardList className="w-5 h-5 text-indigo-600 dark:text-indigo-300" />
              Scoping questions
            </CardTitle>
          </CardHeader>
          <CardContent>
            <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
              <Field label="Isotope / material grade">
                <Select value={s.isotope} onValueChange={(v) => setS({ ...s, isotope: v as Isotope })}>
                  <SelectTrigger><SelectValue /></SelectTrigger>
                  <SelectContent>
                    <SelectItem value="unknown">Unknown / not yet specified</SelectItem>
                    <SelectItem value="Pu-238">Pu-238 (heat source / RTG)</SelectItem>
                    <SelectItem value="Pu-239">Pu-239 (weapons-usable)</SelectItem>
                    <SelectItem value="Pu-240">Pu-240</SelectItem>
                    <SelectItem value="Pu-241">Pu-241 (Am-241 ingrowth)</SelectItem>
                    <SelectItem value="weapons-grade">Weapons-grade Pu (&gt;93% Pu-239)</SelectItem>
                    <SelectItem value="reactor-grade">Reactor-grade Pu</SelectItem>
                    <SelectItem value="fuel-grade">Fuel-grade Pu</SelectItem>
                    <SelectItem value="mixed-am241">Aged Pu with significant Am-241</SelectItem>
                  </SelectContent>
                </Select>
              </Field>

              <Field label="Chemical / physical form">
                <Select value={s.form} onValueChange={(v) => setS({ ...s, form: v as Form })}>
                  <SelectTrigger><SelectValue /></SelectTrigger>
                  <SelectContent>
                    <SelectItem value="unknown">Unknown / not yet specified</SelectItem>
                    <SelectItem value="metal">Metal (button / ingot)</SelectItem>
                    <SelectItem value="oxide-PuO2">Oxide (PuO₂)</SelectItem>
                    <SelectItem value="nitrate-solution">Nitrate solution</SelectItem>
                    <SelectItem value="mox-fuel-pellet">MOX fuel pellet / pin</SelectItem>
                    <SelectItem value="sealed-source">Sealed source (special form)</SelectItem>
                    <SelectItem value="contaminated-waste">Pu-contaminated waste / TRU</SelectItem>
                    <SelectItem value="samples-grams">Analytical samples (gram scale)</SelectItem>
                  </SelectContent>
                </Select>
              </Field>

              <Field label="Quantity per shipment (Pu mass)">
                <Select value={s.quantity} onValueChange={(v) => setS({ ...s, quantity: v as QuantityBand })}>
                  <SelectTrigger><SelectValue /></SelectTrigger>
                  <SelectContent>
                    <SelectItem value="unknown">Unknown / not yet specified</SelectItem>
                    <SelectItem value="under-15g">&lt; 15 g (below Cat-III)</SelectItem>
                    <SelectItem value="15g-500g">≥ 15 g and &lt; 500 g (Cat-III SNM)</SelectItem>
                    <SelectItem value="500g-2kg">≥ 500 g and &lt; 2 kg (Cat-II SNM)</SelectItem>
                    <SelectItem value="over-2kg">≥ 2 kg (Cat-I Strategic SNM)</SelectItem>
                  </SelectContent>
                </Select>
              </Field>

              <Field label="Transport mode">
                <Select value={s.mode} onValueChange={(v) => setS({ ...s, mode: v as Mode })}>
                  <SelectTrigger><SelectValue /></SelectTrigger>
                  <SelectContent>
                    <SelectItem value="unknown">Unknown / not yet decided</SelectItem>
                    <SelectItem value="highway">Highway (commercial carrier)</SelectItem>
                    <SelectItem value="rail">Rail</SelectItem>
                    <SelectItem value="cargo-air">Cargo aircraft</SelectItem>
                    <SelectItem value="passenger-air">Passenger aircraft</SelectItem>
                    <SelectItem value="vessel-cargo">Vessel (cargo)</SelectItem>
                    <SelectItem value="doe-secure-transport">DOE Office of Secure Transportation (OST)</SelectItem>
                  </SelectContent>
                </Select>
              </Field>

              <Field label="Scope of movement">
                <Select value={s.scope} onValueChange={(v) => setS({ ...s, scope: v as Scope })}>
                  <SelectTrigger><SelectValue /></SelectTrigger>
                  <SelectContent>
                    <SelectItem value="unknown">Unknown / not yet specified</SelectItem>
                    <SelectItem value="onsite">Onsite only (within a single licensed site)</SelectItem>
                    <SelectItem value="intrastate">Intrastate (one state)</SelectItem>
                    <SelectItem value="interstate">Interstate (US only)</SelectItem>
                    <SelectItem value="export">Export (US → foreign state)</SelectItem>
                    <SelectItem value="import">Import (foreign state → US)</SelectItem>
                  </SelectContent>
                </Select>
              </Field>

              <Field label="Endpoint type">
                <Select value={s.endpoint} onValueChange={(v) => setS({ ...s, endpoint: v as Endpoint })}>
                  <SelectTrigger><SelectValue /></SelectTrigger>
                  <SelectContent>
                    <SelectItem value="unknown">Unknown / not yet specified</SelectItem>
                    <SelectItem value="doe-site">DOE site (SRS, INL, PANTEX, ORNL, …)</SelectItem>
                    <SelectItem value="doe-contractor-lab">DOE M&O contractor lab</SelectItem>
                    <SelectItem value="nrc-licensed-facility">NRC-licensed commercial facility</SelectItem>
                    <SelectItem value="foreign-state">Foreign state recipient</SelectItem>
                    <SelectItem value="commercial-disposal">Commercial disposal site (e.g. WIPP via DOE chain)</SelectItem>
                  </SelectContent>
                </Select>
              </Field>
            </div>

            <div className="flex items-center gap-3 mt-5 pt-5 border-t border-slate-200 dark:border-slate-700">
              <Button variant="outline" size="sm" onClick={() => setS(INITIAL_SCENARIO)}>
                <RotateCcw className="w-4 h-4 mr-2" /> Reset answers
              </Button>
              <div className="text-sm text-slate-600 ml-auto flex flex-wrap items-center gap-2 dark:text-slate-400">
                {cat !== "unknown" && cat !== "below" && (
                  <Badge className="bg-red-100 text-red-800 border-red-300 dark:bg-red-950/60 dark:text-red-200 dark:border-red-800">SNM Category: {cat}</Badge>
                )}
                {cat === "below" && (
                  <Badge className="bg-emerald-100 text-emerald-800 border-emerald-300 dark:bg-emerald-950/60 dark:text-emerald-200 dark:border-emerald-800">Below Cat-III formula threshold</Badge>
                )}
                {isInternational(s) && (
                  <Badge className="bg-teal-100 text-teal-800 border-teal-300 dark:bg-teal-950/60 dark:text-teal-200 dark:border-teal-800">International shipment</Badge>
                )}
                {isFissile(s) === "yes" && (
                  <Badge className="bg-pink-100 text-pink-800 border-pink-300 dark:bg-pink-950/60 dark:text-pink-200 dark:border-pink-800">Fissile (CSI required)</Badge>
                )}
              </div>
            </div>
          </CardContent>
        </Card>

        {/* Summary band */}
        <div className="grid grid-cols-2 md:grid-cols-5 gap-3 mb-6">
          <SummaryTile label="Applies" count={counts.applies} tone="bg-red-100 text-red-800 dark:bg-red-950/60 dark:text-red-200" />
          <SummaryTile label="Likely applies" count={counts.likely} tone="bg-orange-100 text-orange-800 dark:bg-orange-950/60 dark:text-orange-200" />
          <SummaryTile label="Possibly applies" count={counts.possibly} tone="bg-amber-100 text-amber-800 dark:bg-amber-950/60 dark:text-amber-200" />
          <SummaryTile label="Not applicable" count={counts["not-applicable"]} tone="bg-emerald-100 text-emerald-800 dark:bg-emerald-950/60 dark:text-emerald-200" />
          <SummaryTile label="Awaiting answer" count={counts.unknown} tone="bg-slate-100 text-slate-700 dark:bg-slate-800 dark:text-slate-300" />
        </div>

        {allUnknown && (
          <div className="mb-6 p-4 bg-blue-50 border border-blue-200 rounded-lg flex gap-3 dark:bg-blue-950/40 dark:border-blue-900">
            <HelpCircle className="w-5 h-5 text-blue-700 mt-0.5 shrink-0 dark:text-blue-300" />
            <div className="text-sm text-blue-900 dark:text-blue-200">
              <strong>Conservative default:</strong> until you answer the scoping questions
              above, the map shows every regime as "possibly applies." That is intentional —
              a regulatory scoping tool should err toward over-inclusion, never toward
              quietly dropping a citation.
            </div>
          </div>
        )}

        {/* Domains */}
        <div className="space-y-6">
          {(Object.keys(DOMAIN_META) as Domain[]).map((d) => {
            const items = grouped[d];
            if (items.length === 0) return null;
            const meta = DOMAIN_META[d];
            const Icon = meta.icon;
            return (
              <section key={d}>
                <div className="flex items-center gap-2 mb-3">
                  <div className={`p-2 rounded ${meta.tone}`}><Icon className="w-5 h-5" /></div>
                  <h2 className="text-xl font-semibold text-slate-900 dark:text-slate-100">{meta.label}</h2>
                  <Badge variant="outline" className="ml-2">{items.length}</Badge>
                </div>
                <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
                  {items.map(({ reg, verdict, why }) => (
                    <RegCard key={reg.id} reg={reg} verdict={verdict} why={why} />
                  ))}
                </div>
              </section>
            );
          })}
        </div>

        {/* Disclaimer */}
        <div className="mt-10 p-5 bg-amber-50 border border-amber-200 rounded-lg dark:bg-amber-950/40 dark:border-amber-900">
          <div className="flex gap-3">
            <AlertTriangle className="w-5 h-5 text-amber-700 shrink-0 mt-0.5 dark:text-amber-300" />
            <div className="text-sm text-amber-900 dark:text-amber-200">
              <strong>Scoping tool, not legal or compliance advice.</strong> Plutonium shipment
              compliance requires a licensed shipper, NRC- and DOT-approved package CoCs, a
              documented QA program (10 CFR 71 Subpart H), a Physical Security Plan accepted
              by NRC, advance notifications to NRC/states, and — for Cat-I/II — typically a
              DOE Office of Secure Transportation move. This page enumerates the regulatory
              regimes you must satisfy; it does not satisfy any of them.
            </div>
          </div>
        </div>

        {/* Related tools */}
        <div className="mt-6 p-5 bg-white border border-slate-200 rounded-lg dark:bg-slate-900 dark:border-slate-700">
          <h3 className="text-base font-semibold text-slate-900 mb-3 flex items-center gap-2 dark:text-slate-100">
            <BookOpen className="w-4 h-4" /> Related tools on this platform
          </h3>
          <div className="grid grid-cols-1 md:grid-cols-3 gap-3 text-sm">
            <RelatedLink href="/transport-index-calculator" title="RAM Transport Index Calculator" desc="A1/A2 lookup (incl. Pu-238/Pu-239), TI, CSI, package category" />
            <RelatedLink href="/waste-classification" title="Waste Classification (10 CFR 61)" desc="LLW Class A/B/C determination for Pu-contaminated waste streams" />
            <RelatedLink href="/regulations-library" title="Regulations Library" desc="Citations and quick reference for 10 CFR / 49 CFR / IAEA" />
            <RelatedLink href="/dac-calculator" title="DAC Calculator" desc="Pu inhalation DAC and bioassay screening per 10 CFR 20 App. B" />
            <RelatedLink href="/shielding-calculator" title="Shielding Calculator" desc="HVL/TVL for the gammas you'd survey at the package surface" />
            <RelatedLink href="/nuclear-cyber-screener" title="10 CFR 73.54 CDA Screener" desc="Cyber-asset determination for any digital protection systems" />
          </div>
        </div>
      </div>
    </div>
  );
}

// ─── Small presentational pieces ─────────────────────────────────────────────

function Field({ label, children }: { label: string; children: React.ReactNode }) {
  return (
    <div>
      <Label className="text-xs font-medium text-slate-700 mb-1.5 block dark:text-slate-300">{label}</Label>
      {children}
    </div>
  );
}

function SummaryTile({ label, count, tone }: { label: string; count: number; tone: string }) {
  return (
    <div className={`px-4 py-3 rounded-lg ${tone}`}>
      <div className="text-2xl font-bold">{count}</div>
      <div className="text-xs font-medium uppercase tracking-wide opacity-80">{label}</div>
    </div>
  );
}

function RegCard({
  reg, verdict, why,
}: { reg: Reg; verdict: Verdict; why: string }) {
  const v = VERDICT_META[verdict];
  const VIcon = v.icon;
  return (
    <Card className="h-full">
      <CardContent className="p-5">
        <div className="flex items-start justify-between gap-3 mb-2">
          <div>
            <div className="text-xs font-mono text-slate-500 dark:text-slate-400">{reg.citation}</div>
            <h3 className="text-base font-semibold text-slate-900 mt-0.5 leading-snug dark:text-slate-100">{reg.title}</h3>
          </div>
          <span className={`inline-flex items-center gap-1 text-xs font-medium px-2 py-1 rounded border whitespace-nowrap ${v.tone}`}>
            <VIcon className="w-3.5 h-3.5" /> {v.label}
          </span>
        </div>
        <p className="text-sm text-slate-700 mt-2 dark:text-slate-300">{reg.scope}</p>
        <div className="mt-3">
          <div className="text-xs font-semibold text-slate-600 uppercase tracking-wide mb-1.5 dark:text-slate-400">Headline obligations</div>
          <ul className="text-sm text-slate-700 space-y-1 list-disc pl-5 dark:text-slate-300">
            {reg.obligations.map((o, i) => <li key={i}>{o}</li>)}
          </ul>
        </div>
        {verdict !== "unknown" && (
          <div className="mt-3 pt-3 border-t border-slate-200 dark:border-slate-700">
            <div className="text-xs font-semibold text-slate-600 uppercase tracking-wide mb-1 dark:text-slate-400">Why this verdict</div>
            <p className="text-sm text-slate-600 dark:text-slate-400">{why}</p>
          </div>
        )}
        {reg.link && (
          <div className="mt-3">
            {reg.link.href.startsWith("/") ? (
              <Link href={reg.link.href} className="inline-flex items-center gap-1 text-sm text-indigo-700 hover:underline dark:text-indigo-300">
                {reg.link.label} <ExternalLink className="w-3.5 h-3.5" />
              </Link>
            ) : (
              <a href={reg.link.href} target="_blank" rel="noopener noreferrer" className="inline-flex items-center gap-1 text-sm text-indigo-700 hover:underline dark:text-indigo-300">
                {reg.link.label} <ExternalLink className="w-3.5 h-3.5" />
              </a>
            )}
          </div>
        )}
      </CardContent>
    </Card>
  );
}

function RelatedLink({ href, title, desc }: { href: string; title: string; desc: string }) {
  return (
    <Link href={href} className="block p-3 rounded border border-slate-200 hover:border-indigo-400 hover:bg-indigo-50/30 transition-colors dark:border-slate-700 dark:hover:border-indigo-500 dark:hover:bg-indigo-950/30">
      <div className="text-sm font-medium text-slate-900 dark:text-slate-100">{title}</div>
      <div className="text-xs text-slate-600 mt-0.5 dark:text-slate-400">{desc}</div>
    </Link>
  );
}
