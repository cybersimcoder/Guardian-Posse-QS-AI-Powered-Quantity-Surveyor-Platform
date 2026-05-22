// Canonical IRIs for the verification layer. Centralised so the ontology,
// the XER→RDF transformer, the SHACL shapes, and the SPARQL queries all
// agree on prefixes.
import { DataFactory } from "n3";

const { namedNode } = DataFactory;

/** Helper: build a prefix function that returns NamedNodes for a base IRI. */
function ns(base: string) {
  const fn = (local: string) => namedNode(`${base}${local}`);
  fn.iri = base;
  return fn;
}

export const SCHED = ns("https://guardianposse.qs/ns/schedule#");
export const RDF   = ns("http://www.w3.org/1999/02/22-rdf-syntax-ns#");
export const RDFS  = ns("http://www.w3.org/2000/01/rdf-schema#");
export const OWL   = ns("http://www.w3.org/2002/07/owl#");
export const XSD   = ns("http://www.w3.org/2001/XMLSchema#");
export const SH    = ns("http://www.w3.org/ns/shacl#");
export const PROV  = ns("http://www.w3.org/ns/prov#");
export const TIME  = ns("http://www.w3.org/2006/time#");
export const SKOS  = ns("http://www.w3.org/2004/02/skos/core#");

/** Mint an IRI for a Guardian QS snapshot. */
export const snapshotIri = (id: string) => namedNode(`https://guardianposse.qs/data/snapshot/${encodeURIComponent(id)}`);

/** Mint an IRI for an activity within a snapshot. */
export const activityIri = (snapshotId: string, code: string) =>
  namedNode(`https://guardianposse.qs/data/snapshot/${encodeURIComponent(snapshotId)}/activity/${encodeURIComponent(code)}`);

/** Mint an IRI for a relationship within a snapshot. */
export const relationshipIri = (snapshotId: string, from: string, to: string, type: string) =>
  namedNode(`https://guardianposse.qs/data/snapshot/${encodeURIComponent(snapshotId)}/rel/${encodeURIComponent(from)}__${encodeURIComponent(type)}__${encodeURIComponent(to)}`);
