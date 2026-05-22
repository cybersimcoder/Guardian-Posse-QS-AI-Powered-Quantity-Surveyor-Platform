// Thin wrapper around N3.Store for the verification layer.
// Phase 1.1: just enough to load the ontology + count triples for a smoke test.
// Phase 1.3 will expand this with scheduleToRdf().
import { Parser, Store } from "n3";
import scheduleOntologyTtl from "./ontology/schedule.ttl?raw";

/** Parse a Turtle string into an N3 Store. Throws on syntax errors. */
export function parseTurtle(ttl: string, baseIRI?: string): Store {
  const parser = new Parser({ format: "Turtle", baseIRI });
  const store  = new Store();
  store.addQuads(parser.parse(ttl));
  return store;
}

/** Load the bundled Guardian QS schedule ontology into a fresh store. */
export function loadOntology(): Store {
  return parseTurtle(scheduleOntologyTtl, "https://guardianposse.qs/ns/schedule");
}

/** Pretty stats for a store — used by the smoke test and the UI later. */
export function storeStats(store: Store): {
  triples:   number;
  subjects:  number;
  predicates: number;
  objects:   number;
} {
  return {
    triples:    store.size,
    subjects:   new Set(store.getSubjects(null, null, null).map(n => n.value)).size,
    predicates: new Set(store.getPredicates(null, null, null).map(n => n.value)).size,
    objects:    new Set(store.getObjects(null, null, null).map(n => n.value)).size,
  };
}
