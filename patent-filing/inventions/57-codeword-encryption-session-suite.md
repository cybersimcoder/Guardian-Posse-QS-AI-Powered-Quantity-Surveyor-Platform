# Invention Disclosure #57 — Codeword Encryption & Session Verification Suite (FAM-CWE)

**Inventor:** James Michael Collins  
**Assignee:** Guardian Posse, LLC  
**Conception date:** 2026-08-01  
**Disclosure date:** 2026-08-01  
**Status:** preparing → submit tonight

---

## One-sentence description

A ten-receipt system that encrypts every variable-length (4–10 bit) GP codeword with a session key derived from the codebook's sovereignty declaration (CBSSD-CR), enforces position-binding to prevent reorder and substitution attacks, gates 100% symbol-space coverage, seals a round-trip lossless proof, and produces a Codeword Encryption Sovereignty Declaration (CWESD-CR) that is embedded in every Nucleus stream header.

---

## The problem

A compression codec that shrinks data to 4–10 bit symbols presents a specific class of integrity risk not addressed by existing stream encryption schemes. Standard block or stream ciphers operate on bytes or larger units; they do not bind an encrypted symbol to the specific position it occupies in the codeword stream, to the codebook version that generated it, or to the session that encrypted it. An adversary who captures an encrypted 4-bit codeword can substitute it with a different 4-bit codeword that happens to decode to a structurally valid but semantically wrong value. No existing cipher provides a per-position, per-session, codebook-sovereign authentication tag for variable-bit-length symbols. Furthermore, there is no existing mechanism to prove that every symbol in a codebook's symbol space has been encrypted under a single session key (100% coverage), preventing an adversary from substituting an unencrypted legacy symbol for an encrypted one.

---

## The solution (10 inventions)

| Receipt | GP# | What it governs |
|---------|-----|-----------------|
| CWEGK-CR | #1663 | Genesis Key — K_codeword = HMAC(CBSSD-CR, domainId ∥ nonce); key is codebook-sovereign |
| CWESC-CR | #1664 | Symbol Cipher — AES-256-GCM(K, symbol_id ∥ **bit_length** ∥ stratum ∥ position); bit_length sealed in auth tag |
| CWESP-CR | #1665 | Substitution Prevention — HMAC(K_pos, position ∥ E(symbol) ∥ session_id); reorder breaks both symbols' tags |
| CWECV-CR | #1666 | Coverage Verification — 100% symbol-space coverage gate; Merkle proof over full symbol set |
| CWERT-CR | #1667 | Round-Trip Receipt — decode(encode(x)) = x sealed; independently reproducible |
| CWECC-CR | #1668 | Chain Continuity — HMAC-linked sequential chain; remove/reorder any symbol → downstream breaks |
| CWEVL-CR | #1669 | Volume Lock — total codeword count sealed; injection impossible |
| CWEAK-CR | #1670 | Key Agility — ML-KEM-768 / CNSA 2.0 rotation; chain re-anchored to new CBSSD-CR |
| CWEGF-CR | #1671 | Governance Fusion — 8-head HMAC: K_cwe = HMAC(CBSSD-CR, nonce) |
| CWESD-CR | #1672 | Sovereignty Declaration = SHA-256(CWEGF-CR ∥ CBSSD-CR ∥ session_id ∥ total_codewords) |

**Key architectural invariant:** bit_length ∉ [4, 10] causes CWESC-CR to refuse issuance — the 4-10 bit GP codec invariant is enforced cryptographically, not merely by convention.

**Key coupling:** CWEGK-CR's key is derived from CBSSD-CR (codebook sovereignty). An encryption key not traceable to CBSSD-CR cannot produce a valid CWESD-CR. The codeword encryption layer and the codebook sovereignty layer are architecturally inseparable.

**Nucleus integration:** CWESD-CR is embedded in every Nucleus stream header. The decoder verifies CWESD-CR before decoding the first symbol; a missing or tampered header causes the decoder to fail closed.

---

## Live implementation

- `artifacts/api-server/src/routes/cwe.ts` — POST /cwe/encrypt-session (full 10-receipt chain), GET /cwe/sessions
- `artifacts/guardian-qs/src/pages/SovereignCodewordEncryption.tsx` — full page
- `artifacts/atombeam-grid/src/lib/patent.ts` — PATENT_1663–PATENT_1672

---

## Overlap / honesty notes

- AES-256-GCM and HMAC are commodity primitives; the claim is the specific applied combination: bit_length-sealed authenticated encryption of variable-length symbols with codebook-sovereign key derivation and position binding.
- ML-KEM-768 is a NIST PQC standard (FIPS 203); CWEAK-CR claims the receipt-preserving rotation mechanism, not the KEM itself.
- Cross-reference: FAM-CBS (#56), FAM-AIR (GP-#1643–#1652), FAM-NCA (GP-#1673–#1682).
