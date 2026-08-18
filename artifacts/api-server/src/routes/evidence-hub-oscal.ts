/**
 * OSCAL System Security Plan (SSP) Generator — GP Invention
 *
 * Generates machine-readable NIST OSCAL 1.1.2 JSON System Security Plans
 * from the live GP compliance evidence hub control data.
 * FedRAMP, CMMC, and NIST RMF authorization packages ingest this format.
 *
 * GET /api/evidence-hub/oscal/frameworks          — list supported frameworks
 * GET /api/evidence-hub/oscal/ssp/:frameworkId    — full OSCAL SSP JSON
 * GET /api/evidence-hub/oscal/component-definition — GP platform component definition
 */
import { Router } from "express";
import * as crypto from "node:crypto";
import { requireAuth } from "../middleware/security.js";

export const oscalRouter = Router();

const OSCAL_VERSION = "1.1.2";
const CATALOG_HREFS: Record<string, string> = {
  FEDRAMP:      "https://raw.githubusercontent.com/usnistgov/oscal-content/main/nist.gov/SP800-53/rev5/json/NIST_SP-800-53_rev5_catalog.json",
  CMMC:         "https://raw.githubusercontent.com/usnistgov/oscal-content/main/nist.gov/SP800-171/json/NIST_SP-800-171_rev2_catalog.json",
  "NIST-800-171": "https://raw.githubusercontent.com/usnistgov/oscal-content/main/nist.gov/SP800-171/json/NIST_SP-800-171_rev2_catalog.json",
  HIPAA:        "https://csrc.nist.gov/extensions/oscal/catalogs/hipaa",
  "NERC-CIP":   "https://csrc.nist.gov/extensions/oscal/catalogs/nerc-cip",
  SOC2:         "https://csrc.nist.gov/extensions/oscal/catalogs/aicpa-tsc",
  "PCI-DSS-4.0": "https://csrc.nist.gov/extensions/oscal/catalogs/pci-dss-4",
  "ISO-27001":  "https://csrc.nist.gov/extensions/oscal/catalogs/iso-27001-2022",
};

const FRAMEWORK_META: Record<string, { name: string; version: string; endpoint: string; controlsKey: string; controlsPath: string }> = {
  FEDRAMP:       { name: "FedRAMP Moderate",        version: "NIST SP 800-53 Rev 5",       endpoint: "fedramp-hub",    controlsKey: "controls",  controlsPath: "/controls" },
  CMMC:          { name: "CMMC Level 2",             version: "NIST SP 800-171 Rev 2",      endpoint: "cmmc-hub",       controlsKey: "practices", controlsPath: "/evidence" },
  "NIST-800-171":{ name: "NIST SP 800-171 Rev 2",   version: "NIST SP 800-171 Rev 2",      endpoint: "nist800171-hub", controlsKey: "controls",  controlsPath: "/controls" },
  HIPAA:         { name: "HIPAA Security Rule",      version: "45 CFR Part 164 Subpart C",  endpoint: "hipaa-hub",      controlsKey: "controls",  controlsPath: "/controls" },
  "NERC-CIP":    { name: "NERC CIP",                 version: "CIP-002 through CIP-014",    endpoint: "nerc-hub",       controlsKey: "controls",  controlsPath: "/controls" },
  SOC2:          { name: "SOC 2 Type II",            version: "AICPA TSC 2017",             endpoint: "soc2-hub",       controlsKey: "controls",  controlsPath: "/controls" },
  "PCI-DSS-4.0": { name: "PCI DSS 4.0",             version: "PCI DSS v4.0",               endpoint: "pci-hub",        controlsKey: "controls",  controlsPath: "/controls" },
  "ISO-27001":   { name: "ISO/IEC 27001:2022",       version: "ISO/IEC 27001:2022",         endpoint: "iso27001-hub",   controlsKey: "controls",  controlsPath: "/controls" },
};

export function oscalUuid(seed: string): string {
  return crypto.createHash("sha256").update(seed).digest("hex")
    .replace(/^(.{8})(.{4})(.{4})(.{4})(.{12}).*$/, "$1-$2-$3-$4-$5");
}

export function implementationStatus(status: string): { state: string; remarks: string } {
  switch (status) {
    case "MET":     return { state: "implemented",         remarks: "Control fully implemented and evidence collected." };
    case "PARTIAL": return { state: "partially-implemented", remarks: "Control partially implemented; POA&M item open." };
    case "NOT_MET": return { state: "planned",             remarks: "Control implementation planned; POA&M item open with scheduled completion date." };
    case "N/A":     return { state: "not-applicable",      remarks: "Control determined not applicable to this system boundary." };
    default:        return { state: "not-implemented",     remarks: "Implementation status unknown." };
  }
}

// ── GET /oscal/frameworks ─────────────────────────────────────────────────────

oscalRouter.get("/frameworks", requireAuth, (_req, res) => {
  res.json({
    ok: true,
    supported: Object.entries(FRAMEWORK_META).map(([id, m]) => ({
      frameworkId: id, name: m.name, version: m.version,
      sspUrl:               `/api/evidence-hub/oscal/ssp/${id}`,
    })),
  });
});

// ── GET /oscal/ssp/:frameworkId ───────────────────────────────────────────────

oscalRouter.get("/ssp/:frameworkId", requireAuth, async (req, res) => {
  const fwId = String(req.params["frameworkId"] ?? "").toUpperCase().replace(/_/g, "-");
  const meta = FRAMEWORK_META[fwId];
  if (!meta) {
    return void res.status(404).json({
      error: "Unknown framework",
      supported: Object.keys(FRAMEWORK_META),
    });
  }

  const PORT    = process.env["PORT"] ?? 5000;
  const baseUrl = `http://127.0.0.1:${PORT}`;
  const token   = String(req.headers["authorization"] ?? "");

  let controls: Record<string, unknown>[] = [];
  try {
    const r = await fetch(`${baseUrl}/api/${meta.endpoint}${meta.controlsPath}`, {
      headers: { authorization: token },
      signal: AbortSignal.timeout(8000),
    });
    if (r.ok) {
      const data = await r.json() as Record<string, unknown>;
      controls = ((data[meta.controlsKey] ?? []) as Record<string, unknown>[]);
    }
  } catch { /* proceed with empty controls — still generates valid OSCAL skeleton */ }

  const now       = new Date().toISOString();
  const systemUuid = oscalUuid(`gp-ssp-${fwId}`);
  const sspUuid    = oscalUuid(`gp-ssp-doc-${fwId}-${now}`);
  const compUuid   = oscalUuid("gp-platform-component");

  const implementedRequirements = controls.map(c => ({
    uuid:            oscalUuid(`req-${fwId}-${String(c["id"] ?? c["practiceId"] ?? "")}`),
    "control-id":   String(c["id"] ?? c["practiceId"] ?? ""),
    "by-components": [{
      "component-uuid": compUuid,
      uuid:             oscalUuid(`by-comp-${fwId}-${String(c["id"] ?? c["practiceId"] ?? "")}`),
      description:      String(c["mechanism"] ?? c["requirement"] ?? ""),
      "implementation-status": implementationStatus(String(c["status"] ?? "")),
      remarks:          String(c["artifact"] ?? ""),
    }],
    remarks: `GP Receipt: ${String(c["gpReceipt"] ?? "CRTA-CR")} · Family: ${String(c["family"] ?? c["domain"] ?? "")} · ${String(c["title"] ?? "")}`,
  }));

  const ssp = {
    "system-security-plan": {
      uuid: sspUuid,
      metadata: {
        title:         `Guardian Posse — ${meta.name} System Security Plan`,
        "last-modified": now,
        version:       "1.0",
        "oscal-version": OSCAL_VERSION,
        remarks:       `Auto-generated by GP AI Governance Evidence Platform · VOSB — Guardian Posse, LLC · CRTA-CR anchored`,
        parties: [{
          uuid:  oscalUuid("gp-org"),
          type:  "organization",
          name:  "Guardian Posse, LLC",
          "email-addresses": ["compliance@gpcybersecurity.com"],
          remarks: "VOSB — Veteran-Owned Small Business · AI Governance Evidence Platform",
        }],
        roles: [
          { id: "prepared-by",   title: "Prepared By" },
          { id: "information-system-security-officer", title: "Information System Security Officer" },
        ],
        "responsible-parties": [
          { "role-id": "prepared-by",   "party-uuids": [oscalUuid("gp-org")] },
          { "role-id": "information-system-security-officer", "party-uuids": [oscalUuid("gp-org")] },
        ],
      },
      "import-profile": {
        href: CATALOG_HREFS[fwId] ?? `https://csrc.nist.gov/oscal/${fwId.toLowerCase()}`,
      },
      "system-characteristics": {
        "system-ids": [{
          identifier: `GP-${fwId}-SSP-001`,
          "identifier-type": "https://ietf.org/rfc/rfc4122",
        }],
        "system-name": `Guardian Posse AI Governance Evidence Platform`,
        "system-name-short": "GP-AIGE",
        description: `The GP AI Governance Evidence Platform provides provable compliance evidence across ${meta.name} (${meta.version}). All control evidence is chain-anchored via CRTA-CR receipts, persisted in tamper-evident ledgers, and exportable in machine-readable OSCAL format.`,
        "security-sensitivity-level": "moderate",
        "system-information": {
          "information-types": [{
            uuid:        oscalUuid("gp-info-compliance"),
            title:       "Compliance Evidence Data",
            description: "CRTA-anchored compliance evidence, POAM records, posture trend snapshots, and chain custody events.",
            categorizations: [{ system: "https://doi.org/10.6028/NIST.SP.800-60v2r1", "information-type-ids": ["C.3.5.8"] }],
            "confidentiality-impact": { base: "moderate" },
            "integrity-impact":       { base: "high" },
            "availability-impact":    { base: "moderate" },
          }],
        },
        "security-impact-level": {
          "security-objective-confidentiality": "fips-199-moderate",
          "security-objective-integrity":       "fips-199-high",
          "security-objective-availability":    "fips-199-moderate",
        },
        status: { state: "operational" },
        "authorization-boundary": {
          description: "The GP platform boundary encompasses the API server, evidence hubs, chain custody ledger, and all AI governance evidence services hosted on Replit infrastructure.",
        },
      },
      "system-implementation": {
        remarks: `${meta.name} implementation across ${controls.length} controls. ${controls.filter(c => c["status"] === "MET").length} fully implemented · ${controls.filter(c => c["status"] === "PARTIAL").length} partially implemented · ${controls.filter(c => c["status"] === "NOT_MET").length} planned.`,
        users: [{
          uuid:   oscalUuid("gp-isso"),
          title:  "Information System Security Officer",
          "role-ids": ["information-system-security-officer"],
          remarks: "Responsible for compliance posture maintenance and evidence collection.",
        }],
        components: [{
          uuid:        compUuid,
          type:        "software",
          title:       "Guardian Posse AI Governance Evidence Platform",
          description: "GP platform providing CRTA-anchored compliance evidence, POAM management, posture trend analysis, and OSCAL SSP generation for all supported frameworks.",
          status:      { state: "operational" },
          "responsible-roles": [{ "role-id": "information-system-security-officer", "party-uuids": [oscalUuid("gp-org")] }],
        }],
      },
      "control-implementation": {
        description: `Implementation of ${meta.name} (${meta.version}) controls by the Guardian Posse AI Governance Evidence Platform. Evidence is chain-anchored via CRTA-CR receipts and persisted in the Evidence Chain Custody Ledger (ECCL).`,
        "implemented-requirements": implementedRequirements,
      },
    },
  };

  const filename = `gp-oscal-ssp-${fwId.toLowerCase()}-${new Date().toISOString().slice(0, 10)}.json`;
  res.setHeader("Content-Type", "application/json");
  res.setHeader("Content-Disposition", `attachment; filename="${filename}"`);
  res.json(ssp);
});

// ── GET /oscal/component-definition ──────────────────────────────────────────

/** Exported for smoke-testing: converts a raw control record into an OSCAL
 *  implemented-requirement object. Pure — no I/O. */
export function buildImplementedRequirement(fwId: string, c: Record<string, unknown>) {
  const ctrlId = String(c["id"] ?? c["practiceId"] ?? "");
  return {
    uuid:           oscalUuid(`comp-req-${fwId}-${ctrlId}`),
    "control-id":  ctrlId,
    description:   String(c["mechanism"] ?? c["requirement"] ?? ""),
    "implementation-status": implementationStatus(String(c["status"] ?? "")),
    remarks: `GP Receipt: ${String(c["gpReceipt"] ?? "CRTA-CR")} · Family: ${String(c["family"] ?? c["domain"] ?? "")} · Artifact: ${String(c["artifact"] ?? "")}`,
  };
}

oscalRouter.get("/component-definition", requireAuth, async (req, res) => {
  const PORT    = process.env["PORT"] ?? 5000;
  const baseUrl = `http://127.0.0.1:${PORT}`;
  const token   = String(req.headers["authorization"] ?? "");
  const now     = new Date().toISOString();
  const compUuid = oscalUuid("gp-platform-component");

  // ── Fetch controls for all 8 frameworks in parallel ──────────────────────
  const fetched = await Promise.all(
    Object.entries(FRAMEWORK_META).map(async ([fwId, meta]) => {
      try {
        const r = await fetch(`${baseUrl}/api/${meta.endpoint}${meta.controlsPath}`, {
          headers: { authorization: token },
          signal: AbortSignal.timeout(8000),
        });
        if (!r.ok) return { fwId, meta, controls: [] as Record<string, unknown>[] };
        const data = await r.json() as Record<string, unknown>;
        return {
          fwId, meta,
          controls: (data[meta.controlsKey] ?? []) as Record<string, unknown>[],
        };
      } catch {
        return { fwId, meta, controls: [] as Record<string, unknown>[] };
      }
    }),
  );

  const controlImplementations = fetched.map(({ fwId, meta, controls }) => ({
    uuid:        oscalUuid(`ci-${fwId}`),
    source:      CATALOG_HREFS[fwId] ?? `https://csrc.nist.gov/oscal/${fwId.toLowerCase()}`,
    description: `${meta.name} (${meta.version}) control implementations by the GP AI Governance Evidence Platform. ${controls.length} controls · ${controls.filter(c => c["status"] === "MET").length} implemented · ${controls.filter(c => c["status"] === "PARTIAL").length} partially implemented · ${controls.filter(c => c["status"] === "NOT_MET").length} planned. Evidence chain-anchored via CRTA-CR receipts.`,
    "implemented-requirements": controls.map(c => buildImplementedRequirement(fwId, c)),
  }));

  const totalControls = fetched.reduce((a, { controls }) => a + controls.length, 0);

  const componentDef = {
    "component-definition": {
      uuid: oscalUuid("gp-component-definition"),
      metadata: {
        title:           "Guardian Posse Platform — OSCAL Component Definition",
        "last-modified": now,
        version:         "1.0",
        "oscal-version": OSCAL_VERSION,
        remarks:         `Defines GP platform components and their control implementation claims across all 8 supported frameworks. Total controls: ${totalControls}. Generated: ${now}.`,
        parties: [{
          uuid:  oscalUuid("gp-org"),
          type:  "organization",
          name:  "Guardian Posse, LLC",
          "email-addresses": ["compliance@gpcybersecurity.com"],
          remarks: "VOSB — Veteran-Owned Small Business · AI Governance Evidence Platform",
        }],
        roles: [
          { id: "provider",  title: "Component Provider" },
          { id: "prepared-by", title: "Prepared By" },
        ],
        "responsible-parties": [
          { "role-id": "provider",    "party-uuids": [oscalUuid("gp-org")] },
          { "role-id": "prepared-by", "party-uuids": [oscalUuid("gp-org")] },
        ],
      },
      components: [{
        uuid:        compUuid,
        type:        "software",
        title:       "Guardian Posse AI Governance Evidence Platform",
        description: `Multi-framework compliance evidence platform providing CRTA-anchored control evidence, chain custody ledger, posture trend analytics, and machine-readable OSCAL export across CMMC, FedRAMP, HIPAA, NERC CIP, SOC 2, PCI DSS, ISO 27001, and NIST 800-171. Total: ${totalControls} controls tracked.`,
        "responsible-roles": [{ "role-id": "provider", "party-uuids": [oscalUuid("gp-org")] }],
        "control-implementations": controlImplementations,
      }],
    },
  };

  const filename = `gp-oscal-component-definition-${new Date().toISOString().slice(0, 10)}.json`;
  res.setHeader("Content-Type", "application/json");
  res.setHeader("Content-Disposition", `attachment; filename="${filename}"`);
  res.json(componentDef);
});
