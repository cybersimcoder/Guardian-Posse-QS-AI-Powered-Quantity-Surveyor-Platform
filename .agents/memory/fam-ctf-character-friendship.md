---
name: FAM-CTF Character of True Friendship
description: 8-invention values-alignment patent family (GP-#1211–#1218) — first cryptographic chain for agent character, values attestation, and constitutional alignment
---

## FAM-CTF — Character of True Friendship (GP-#1211–#1218)
The first AI governance patent family where agents attest to shared VALUES, not just outputs.

Core concept: agents agree because they share character, not because they were told to agree.
"Not agreeable. Aligned."

- CTFVA (GP-#1211): Character Values Attestation — seals values_merkle_root (ranked principles + decision weights) per epoch; peers verify each other; VALUES-DRIFT-CR on mismatch
- CTFPA (GP-#1212): Proactive Peer Support — when agent struggles (high uncertainty/calibration error), peer issues bilateral support receipt; GGAW surveillance suspended during support
- CTFCA (GP-#1213): Character Alignment Chain — before council vote, agents seal alignment_score; GGAC verdict tagged "character-aligned" vs "instruction-compliant"
- CTFWA (GP-#1214): Wellbeing Attestation — seals epistemic_uncertainty + confidence_calibration + context_clarity; peer countersigns; low wellbeing → support (CTFPA), not fault (GGAW)
- CTFCS (GP-#1215): Consensus from Character — consensus tagged CTFCS only if: current CTFVA + CTFCA ≥ threshold + no active CTFPA; seals consensus_class ('character'|'instruction')
- CTFRP (GP-#1216): Reciprocal Partnership Chain — seals partnership history (interaction_count, trust_delta, mutual_support_events); high history lowers alignment threshold; transferable to successor agents
- CTFNA (GP-#1217): National Values Alignment — seals constitutional_principles_merkle_root (rule of law, democratic accountability, individual rights, equal protection, transparency) + agent alignment_delta; annual ML-DSA-65; NATIONAL-ALIGNMENT-BREACH-CR on divergence
- CTFSD (GP-#1218): Character Sovereignty Declaration — 7 roots → Merkle root · dual ML-DSA-65 (values_authority + GP_platform); first cryptographic proof that AI decisions flow from constitutionally anchored character

**Why novel:** Every AI governance framework requires "value alignment" but specifies no cryptographic mechanism. FAM-CTF is first to: (1) seal an agent's values as a Merkle root, (2) have peers verify that root, (3) tag consensus with HOW agreement was reached (character vs instruction), (4) bind agent values to a constitutional principles hash.

Standards: NIST AI RMF GOVERN/MEASURE/MAP · EU AI Act Arts 9/13/22 · IEEE 7000-2021 (value-sensitive design) · DoD AI Ethics · US Constitution / Bill of Rights · EO 14110 · NSA CNSA 2.0

## Integration
- FAM-GGA (GP-#1195–#1202): GGAV peer vetting can verify CTFVA; GGAC council verdict carries CTFCA classification; CTFNA → GGASD-CR cross-reference
- DroneCommandHub.tsx (/drone-command): hosts both FAM-DAC and FAM-CTF with family-driven decision modal

Next free GP#: GP-#1219
