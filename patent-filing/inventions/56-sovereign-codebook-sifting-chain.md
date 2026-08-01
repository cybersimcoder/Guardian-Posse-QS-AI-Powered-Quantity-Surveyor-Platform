# Invention Disclosure #56 — Sovereign Codebook Sifting Chain (FAM-CBS)

**Inventor:** James Michael Collins  
**Assignee:** Guardian Posse, LLC  
**Conception date:** 2026-08-01  
**Disclosure date:** 2026-08-01  
**Status:** preparing → submit tonight

---

## One-sentence description

A ten-receipt cryptographic chain that governs every step of deriving a compression codebook from a raw corpus — from domain ingestion through frequency analysis, candidate selection, validation, conflict pruning, and codebook packaging — culminating in a Codebook Sovereignty Declaration (CBSSD-CR) that binds the AI-router's dispatch provenance into the codebook's genesis anchor.

---

## The problem

Existing compression codebook construction pipelines (Huffman, Lempel-Ziv variants, vector quantization) produce a binary artifact — the codebook — with no verifiable record of *how* that artifact was derived. There is no cryptographic binding between the source corpus and the final codeword assignments, no proof that frequency analysis was performed honestly, and no anchor tying the AI system that tuned or validated the codebook to the resulting artifact. An adversary who substitutes a codebook that was sifted from different data, or that omits specific symbol patterns, cannot be detected by examining the codebook alone.

---

## The solution (10 inventions)

| Receipt | GP# | What it governs |
|---------|-----|-----------------|
| CBSDI-CR | #1653 | Domain Ingestion — corpus hash + domain metadata; first anchor in chain |
| CBSFT-CR | #1654 | Frequency Tabulation — symbol histogram committed as Merkle leaf |
| CBSCS-CR | #1655 | Candidate Selection — top-N candidates selected under CBSDI entropy gate |
| CBSEC-CR | #1656 | Entropy Compression — Kraft–McMillan inequality verified; prefix-free gate |
| CBSVA-CR | #1657 | Validation Receipt — sample decode→encode roundtrip; mismatch fails closed |
| CBSCP-CR | #1658 | Conflict Pruning — collision detection; ambiguous symbols pruned and logged |
| CBSPK-CR | #1659 | Package Receipt — codebook binary serialized; SHA-256 of artifact committed |
| CBSRV-CR | #1660 | Registry Versioning — version token + deprecated-codeword tombstone chain |
| CBSGF-CR | #1661 | Genesis Fusion — 8-head HMAC fusion: K_cbs = HMAC(CBSDI-CR.head, domain_secret) |
| CBSSD-CR | #1662 | Sovereignty Declaration = SHA-256(CBSGF-CR ∥ AIRSD-CR ∥ codebookRoot ∥ domainHash) |

**Key architectural claim:** CBSSD-CR embeds AIRSD-CR (the AI Intelligence Router's sovereignty declaration from FAM-AIR, GP-#1643–#1652). The AI router's dispatch decision is therefore cryptographically bound into the codebook's genesis anchor — closing the loop: sifting → codebook → codewords → VGS → SPN → AIR → back to sifting.

---

## Live implementation

- `artifacts/api-server/src/routes/cbs.ts` — POST /cbs/sift (full 10-receipt chain), GET /cbs/registry
- `artifacts/guardian-qs/src/pages/SovereignCodebookSuite.tsx` — full page
- `artifacts/atombeam-grid/src/lib/patent.ts` — PATENT_1653–PATENT_1662

---

## Overlap / honesty notes

- SHA-256 and HMAC are commodity primitives; the claim is the specific 10-step applied combination and the AIRSD-CR embedding.
- Huffman coding and Kraft–McMillan are prior art; CBSEC-CR claims the receipt-based enforcement gate, not the inequality itself.
- Cross-reference: FAM-AIR (GP-#1643–#1652), FAM-CWE (#57), FAM-NCA (GP-#1673–#1682).
