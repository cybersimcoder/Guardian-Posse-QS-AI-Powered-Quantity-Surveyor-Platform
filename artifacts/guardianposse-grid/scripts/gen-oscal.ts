/**
 * gen-oscal.ts — emit a NIST OSCAL component-definition from the SAME readiness
 * data the dashboard renders, so the machine-readable export can never drift from
 * the on-screen posture.
 *
 * WHAT THIS IS (honest scope):
 *   A self-asserted, FAMILY-LEVEL posture export in the OSCAL component-definition
 *   model (v1.1.2, NIST's public-domain Open Security Controls Assessment Language).
 *   It states, per NIST SP 800-171 Rev. 2 control family, the rung this system has
 *   earned and which re-derivable artifacts evidence it.
 *
 * WHAT THIS IS NOT:
 *   - Not a System Security Plan and not per-practice (it is family-granular).
 *   - Not validated by NIST oscal-cli here (no Java toolchain in this environment);
 *     consumers should validate it with oscal-cli before relying on it.
 *   - Not a C3PAO assessment and not a compliance claim. L4 (Validated) is never set.
 *
 * SELF-MAINTAINING:
 *   Runs automatically as a build prestep (the artifact `build` script calls
 *   `gen:exports` before `vite build`) and in the post-merge setup script, so the
 *   committed export is refreshed without a manual step after any edit to
 *   readiness.ts. Note the output is NOT byte-identical run to run (timestamps),
 *   so there is no byte-equality drift test — the auto-refresh is the guard.
 *
 * Run manually: pnpm --filter @workspace/guardianposse-grid run gen:oscal
 */
import { createHash } from "node:crypto";
import { mkdirSync, writeFileSync } from "node:fs";
import { dirname, resolve } from "node:path";
import { fileURLToPath } from "node:url";

import {
  READINESS_ITEMS,
  ARTIFACTS,
  RUNGS,
  artifactById,
  type ReadinessItem,
} from "../src/data/readiness";

const HERE = dirname(fileURLToPath(import.meta.url));
const PUBLIC_OUT = resolve(HERE, "../public/oscal/atombeam-cmmc-oscal.json");
const SUMMARY_OUT = resolve(HERE, "../src/data/oscalExport.generated.json");

const OSCAL_VERSION = "1.1.2";
/** Stable document version — bump when the export's shape/policy changes. */
const DOC_VERSION = "2026.06.07";
/** NIST SP 800-171 Rev. 2 family numbers, keyed by our family code. */
const FAMILY_800171: Record<string, string> = {
  AC: "3.1",
  AT: "3.2",
  AU: "3.3",
  CM: "3.4",
  IA: "3.5",
  IR: "3.6",
  MA: "3.7",
  MP: "3.8",
  PS: "3.9",
  PE: "3.10",
  RA: "3.11",
  CA: "3.12",
  SC: "3.13",
  SI: "3.14",
};

/** Map an earned rung to an OSCAL implementation-status token + our own rung prop. */
function statusFor(rung: number): string {
  // OSCAL implementation-status: planned | partial | implemented | alternative | not-applicable
  if (rung >= 3) return "implemented";
  if (rung === 2) return "partial";
  if (rung === 1) return "planned";
  return "planned";
}

/**
 * Deterministic, format-valid UUID derived from a key (SHA-256 → 8-4-4-4-12 with
 * the version nibble and RFC-4122 variant bits set). Stable across runs so the
 * structure does not churn git on regeneration; note the published/last-modified
 * timestamps DO update each run, so output is not byte-identical run to run.
 */
function stableUuid(key: string): string {
  const h = createHash("sha256").update(`atombeam-oscal::${key}`).digest("hex");
  const v = h.slice(0, 32).split("");
  v[12] = "5"; // version 5-style (name-based)
  const variantNibbles = "89ab";
  v[16] = variantNibbles[parseInt(v[16], 16) % 4];
  const s = v.join("");
  return `${s.slice(0, 8)}-${s.slice(8, 12)}-${s.slice(12, 16)}-${s.slice(16, 20)}-${s.slice(20, 32)}`;
}

const NS = "https://kojie.works/ns/oscal";

function evidenceLinks(item: ReadinessItem) {
  return item.evidencedBy
    .map((id) => artifactById(id))
    .filter((a): a is NonNullable<typeof a> => Boolean(a))
    .map((a) => ({
      href: a.href ?? `#${a.id}`,
      rel: "evidence",
      text: `${a.title} — ${a.note}`,
    }));
}

function implementedRequirement(item: ReadinessItem) {
  const family = FAMILY_800171[item.code] ?? item.code;
  const rung = RUNGS[item.rung];
  const needs = item.nextRungNeeds
    .map((id) => artifactById(id)?.title ?? id)
    .join("; ");
  return {
    uuid: stableUuid(`ir::${item.id}`),
    "control-id": `c-${family.replace(/\./g, "_")}`,
    description: `NIST SP 800-171 Rev. 2 family ${family} (${item.code} — ${item.name}). Self-asserted, family-level posture: ${item.note}`,
    props: [
      { ns: NS, name: "family-code", value: item.code },
      { ns: NS, name: "family-800-171", value: family },
      { ns: NS, name: "readiness-rung", value: rung.key },
      { ns: NS, name: "readiness-rung-label", value: rung.label },
      { ns: NS, name: "practice-weight", value: String(item.weight) },
      { name: "implementation-status", value: statusFor(item.rung) },
    ],
    links: evidenceLinks(item),
    remarks: needs
      ? `To reach the next rung (${rung.label} → up): ${needs}.`
      : "At the top of the earned ladder for this family in this self-assessment.",
  };
}

const cmmcItems = READINESS_ITEMS.filter((it) => it.domain === "cmmc");
const now = new Date().toISOString().replace(/\.\d{3}Z$/, "Z");

const componentUuid = stableUuid("component::atombeam-edge-verification-gate");
const orgUuid = stableUuid("party::guardian-posse");
const ciUuid = stableUuid("ci::nist-800-171-r2");

const oscal = {
  "component-definition": {
    uuid: stableUuid(`doc::${DOC_VERSION}`),
    metadata: {
      title:
        "AtomBeam Edge Verification Gate — NIST SP 800-171 Rev. 2 self-asserted component definition",
      published: now,
      "last-modified": now,
      version: DOC_VERSION,
      "oscal-version": OSCAL_VERSION,
      roles: [
        { id: "provider", title: "Software provider (self-assessor)" },
        { id: "assessor", title: "Independent assessor (C3PAO) — none engaged" },
      ],
      parties: [
        {
          uuid: orgUuid,
          type: "organization",
          name: "Guardian Posse, LLC (Kojie.Works)",
          links: [{ href: "https://kojie.works", rel: "website" }],
        },
      ],
      remarks:
        "SELF-ASSERTED, FAMILY-LEVEL readiness export generated from the same source of truth as the Unified Readiness Dashboard. It is NOT a System Security Plan, NOT per-practice, NOT validated by NIST oscal-cli in this environment, and NOT a C3PAO assessment. No control is represented at L4 (independently Validated). Validate with NIST oscal-cli before relying on this document.",
    },
    components: [
      {
        uuid: componentUuid,
        type: "software",
        title: "AtomBeam × Energration Edge Verification Gate (reference)",
        description:
          "Deterministic, offline verification enclave: integrity gate (verified/caveated/rejected), hash-chained audit log, default-deny egress, and a freestanding portability + codec-correctness harness. Demonstrates the verification methodology; the reference codec is not AtomBeam's proprietary codec.",
        purpose:
          "Provide a re-derivable, self-assessed readiness posture against NIST SP 800-171 Rev. 2 for a CMMC 2.0 Level 2 readiness target.",
        "responsible-roles": [
          { "role-id": "provider", "party-uuids": [orgUuid] },
        ],
        "control-implementations": [
          {
            uuid: ciUuid,
            source:
              "https://csrc.nist.gov/pubs/sp/800/171/r2/upd1/final",
            description:
              "Family-level self-assessed implementation posture against NIST SP 800-171 Rev. 2, as enforced for CMMC 2.0 Level 2 readiness (Rev. 2 remains the enforced baseline).",
            "implemented-requirements": cmmcItems.map(implementedRequirement),
          },
        ],
      },
    ],
  },
};

mkdirSync(dirname(PUBLIC_OUT), { recursive: true });
writeFileSync(PUBLIC_OUT, JSON.stringify(oscal, null, 2) + "\n", "utf8");

const evidenceCount = cmmcItems.reduce(
  (n, it) => n + evidenceLinks(it).length,
  0,
);
const summary = {
  model: "component-definition",
  oscalVersion: OSCAL_VERSION,
  docVersion: DOC_VERSION,
  generatedAt: now,
  familyCount: cmmcItems.length,
  evidenceLinkCount: evidenceCount,
  href: "/guardianposse-grid/oscal/atombeam-cmmc-oscal.json",
  bytes: Buffer.byteLength(JSON.stringify(oscal, null, 2) + "\n", "utf8"),
};
writeFileSync(SUMMARY_OUT, JSON.stringify(summary, null, 2) + "\n", "utf8");

console.log(
  `OSCAL component-definition written: ${cmmcItems.length} families, ${evidenceCount} evidence links -> ${PUBLIC_OUT}`,
);
