// Phase 3.2 — Serialize a ShaclReport as a SHACL ValidationReport in Turtle.
//
// External auditors should be able to re-parse our report with any SHACL
// tool (pyshacl, TopBraid, Apache Jena), so we emit the canonical
// sh:ValidationReport / sh:ValidationResult triples per the SHACL spec
// rather than a bespoke JSON-ish format.
import { DataFactory, Store, Writer } from "n3";
import type { ShaclReport, ShaclSeverity } from "./validate";

const { namedNode, literal, blankNode, quad } = DataFactory;

const SH    = "http://www.w3.org/ns/shacl#";
const RDF   = "http://www.w3.org/1999/02/22-rdf-syntax-ns#";
const XSD   = "http://www.w3.org/2001/XMLSchema#";
const PROV  = "http://www.w3.org/ns/prov#";
const SCHED = "https://guardianposse.qs/ns/schedule#";

function severityIri(s: ShaclSeverity): string {
  switch (s) {
    case "violation": return SH + "Violation";
    case "warning":   return SH + "Warning";
    case "info":      return SH + "Info";
  }
}

/** Build an n3 Store containing the canonical SHACL ValidationReport for
 *  `report`, plus a small PROV provenance block so the report is
 *  self-describing (when it was generated, which engine, which snapshot). */
export function shaclReportToStore(
  report:       ShaclReport,
  opts:         { snapshotIRI?: string; generatedAt?: string } = {},
): Store {
  const store = new Store();
  const reportNode = blankNode("report");

  store.addQuad(quad(reportNode, namedNode(RDF + "type"),       namedNode(SH + "ValidationReport")));
  store.addQuad(quad(reportNode, namedNode(SH + "conforms"),
    literal(report.conforms ? "true" : "false", namedNode(XSD + "boolean"))));

  // Provenance: when, by whom, against what.
  const generatedAt = opts.generatedAt ?? new Date().toISOString();
  store.addQuad(quad(reportNode, namedNode(PROV + "generatedAtTime"),
    literal(generatedAt, namedNode(XSD + "dateTime"))));
  store.addQuad(quad(reportNode, namedNode(PROV + "wasGeneratedBy"),
    literal("guardian-qs/verification@phase-3")));
  if (opts.snapshotIRI) {
    store.addQuad(quad(reportNode, namedNode(PROV + "used"), namedNode(opts.snapshotIRI)));
  }

  for (const f of report.findings) {
    const result = blankNode();
    store.addQuad(quad(reportNode, namedNode(SH + "result"), result));
    store.addQuad(quad(result, namedNode(RDF + "type"),         namedNode(SH + "ValidationResult")));
    store.addQuad(quad(result, namedNode(SH + "resultSeverity"), namedNode(severityIri(f.severity))));
    if (f.focusNode) {
      store.addQuad(quad(result, namedNode(SH + "focusNode"), namedNode(f.focusNode)));
    }
    if (f.path) {
      store.addQuad(quad(result, namedNode(SH + "resultPath"), namedNode(f.path)));
    }
    if (f.sourceShape) {
      store.addQuad(quad(result, namedNode(SH + "sourceShape"), namedNode(f.sourceShape)));
    }
    store.addQuad(quad(result, namedNode(SH + "resultMessage"),
      literal(f.message)));
  }
  return store;
}

/** Serialize the SHACL report as a Turtle string ready for download. */
export function shaclReportToTurtle(
  report: ShaclReport,
  opts:   { snapshotIRI?: string; generatedAt?: string } = {},
): Promise<string> {
  const store = shaclReportToStore(report, opts);
  const writer = new Writer({
    prefixes: { sh: SH, rdf: RDF, xsd: XSD, prov: PROV, sched: SCHED },
  });
  for (const q of store) writer.addQuad(q);
  return new Promise((resolve, reject) => {
    writer.end((err, result) => err ? reject(err) : resolve(result));
  });
}
