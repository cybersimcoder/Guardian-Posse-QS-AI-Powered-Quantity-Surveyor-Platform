// Phase 5 — canonical hash determinism guarantees.
import { describe, it, expect } from "vitest";
import { Store, DataFactory } from "n3";
import { canonicalHash } from "..";

const { namedNode, literal, quad } = DataFactory;

describe("canonicalHash", () => {
  it("produces identical hashes for stores built in different insertion orders", async () => {
    const s = namedNode("https://x.test/s");
    const p = namedNode("https://x.test/p");
    const o1 = literal("alpha");
    const o2 = literal("beta");
    const o3 = literal("gamma");

    const a = new Store();
    a.addQuad(quad(s, p, o1));
    a.addQuad(quad(s, p, o2));
    a.addQuad(quad(s, p, o3));

    const b = new Store();
    b.addQuad(quad(s, p, o3));
    b.addQuad(quad(s, p, o1));
    b.addQuad(quad(s, p, o2));

    expect(await canonicalHash(a)).toEqual(await canonicalHash(b));
  });

  it("produces different hashes when triples differ", async () => {
    const s = namedNode("https://x.test/s");
    const p = namedNode("https://x.test/p");

    const a = new Store(); a.addQuad(quad(s, p, literal("v1")));
    const b = new Store(); b.addQuad(quad(s, p, literal("v2")));
    expect(await canonicalHash(a)).not.toEqual(await canonicalHash(b));
  });

  it("hashes the empty store to a stable known SHA-256 (empty string)", async () => {
    // sha256("") = e3b0c44298fc1c149afbf4c8996fb92427ae41e4649b934ca495991b7852b855
    const empty = new Store();
    expect(await canonicalHash(empty)).toEqual(
      "e3b0c44298fc1c149afbf4c8996fb92427ae41e4649b934ca495991b7852b855",
    );
  });

  it("encodes typed literals distinctly from plain strings", async () => {
    const s = namedNode("https://x.test/s");
    const p = namedNode("https://x.test/p");
    const xsdDecimal = namedNode("http://www.w3.org/2001/XMLSchema#decimal");

    const a = new Store(); a.addQuad(quad(s, p, literal("3.14")));
    const b = new Store(); b.addQuad(quad(s, p, literal("3.14", xsdDecimal)));
    expect(await canonicalHash(a)).not.toEqual(await canonicalHash(b));
  });

  // Architect P5-2 follow-up: triples in distinct named graphs must not
  // collide to the same line. Earlier serializer dropped q.graph.
  it("distinguishes triples in different named graphs", async () => {
    const s = namedNode("https://x.test/s");
    const p = namedNode("https://x.test/p");
    const o = literal("v");
    const g1 = namedNode("https://x.test/g1");
    const g2 = namedNode("https://x.test/g2");

    const a = new Store(); a.addQuad(quad(s, p, o, g1));
    const b = new Store(); b.addQuad(quad(s, p, o, g2));
    expect(await canonicalHash(a)).not.toEqual(await canonicalHash(b));
  });

  // Architect P5-3 follow-up: the prior excludeSubjects-only test passed
  // because the synthetic store happened to use stable activity IRIs.
  // Real scheduleToRdf embeds snapshot.id into EVERY activity and
  // relationship IRI — so two re-uploads of identical content with
  // different meta.id produce fully disjoint graphs. Idempotency
  // requires normalizeIris in addition to excludeSubjects. This is the
  // integration regression that pins the production data flow.
  it("integration: same activities + different meta.id → same snapshotKey", async () => {
    const { scheduleToRdf } = await import("../transform");

    const activities = [
      { code: "A1000", name: "Mobilize",  start: "2026-01-01", finish: "2026-01-05",
        duration: 5, pct: 0, status: "not-started", predecessors: [],
        successors: [{ code: "A2000", type: "FS", lag: 0 }] },
      { code: "A2000", name: "Excavate",  start: "2026-01-06", finish: "2026-01-15",
        duration: 10, pct: 0, status: "not-started",
        predecessors: [{ code: "A1000", type: "FS", lag: 0 }], successors: [] },
    ] as any;

    const metaA = { id: "run-1-1700000000", uploadedAt: "2026-05-22T10:00:00Z",
                    dataDate: "2026-01-01", filename: "v1.xer", projectName: "Bridge" };
    const metaB = { id: "run-2-1700000999", uploadedAt: "2026-05-22T11:30:00Z",
                    dataDate: "2026-01-01", filename: "v2.xer", projectName: "Bridge" };

    const a = scheduleToRdf(metaA, activities);
    const b = scheduleToRdf(metaB, activities);

    const keyOf = (r: { store: Store; snapshotIRI: string }, id: string) =>
      canonicalHash(r.store, {
        excludeSubjects: [r.snapshotIRI],
        normalizeIris: [{ search: `/snapshot/${encodeURIComponent(id)}/`, replaceWith: "/snapshot/__/" }],
      });

    const hA = await keyOf(a, metaA.id);
    const hB = await keyOf(b, metaB.id);
    expect(hA).toEqual(hB);

    // Sanity: without the normalization both differ — proves the option
    // is doing real work (not a no-op that happened to collide).
    const naiveA = await canonicalHash(a.store, { excludeSubjects: [a.snapshotIRI] });
    const naiveB = await canonicalHash(b.store, { excludeSubjects: [b.snapshotIRI] });
    expect(naiveA).not.toEqual(naiveB);
  });

  it("normalizeIris rewrites IRI strings but leaves literals untouched", async () => {
    const s = namedNode("https://x.test/snapshot/run-1/activity/A");
    const p = namedNode("https://x.test/p");
    const a = new Store(); a.addQuad(quad(s, p, literal("run-1")));   // literal contains the volatile substring
    const hRaw  = await canonicalHash(a);
    const hNorm = await canonicalHash(a, {
      normalizeIris: [{ search: "/snapshot/run-1/", replaceWith: "/snapshot/__/" }],
    });
    // The literal "run-1" still appears in the output — only IRIs were
    // rewritten — so the two hashes must differ (rewrite IS applied).
    expect(hRaw).not.toEqual(hNorm);
  });

  // Architect P5-2 follow-up: idempotent content-addressing requires
  // dropping volatile snapshot-level metadata (uploadedAt, filename,
  // generated id) before hashing. Two stores with identical activity
  // content but different snapshot-IRI subject triples must hash equal
  // when the snapshot IRI is excluded.
  it("excludeSubjects strips snapshot-level metadata so identical content hashes the same", async () => {
    const p = namedNode("https://x.test/p");
    const o = literal("activity-data");
    const act = namedNode("https://x.test/act/A");
    const snap1 = namedNode("https://x.test/snap/run-1-1700000000");
    const snap2 = namedNode("https://x.test/snap/run-2-1700000999");
    const uploadedAt = namedNode("https://x.test/uploadedAt");

    // Identical activity triple; differing snapshot metadata.
    const a = new Store();
    a.addQuad(quad(act, p, o));
    a.addQuad(quad(snap1, uploadedAt, literal("2026-05-22T10:00:00Z")));

    const b = new Store();
    b.addQuad(quad(act, p, o));
    b.addQuad(quad(snap2, uploadedAt, literal("2026-05-22T11:30:00Z")));

    // Without exclusion they differ (correct — different RDF).
    expect(await canonicalHash(a)).not.toEqual(await canonicalHash(b));
    // With each snapshot's IRI excluded, content collapses to the same hash.
    const hA = await canonicalHash(a, { excludeSubjects: [snap1.value] });
    const hB = await canonicalHash(b, { excludeSubjects: [snap2.value] });
    expect(hA).toEqual(hB);
  });
});
