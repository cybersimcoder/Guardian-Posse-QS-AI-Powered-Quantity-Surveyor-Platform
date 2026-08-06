/**
 * GP-NP-105 — GP OS Pi: Sovereign Operating System for Edge Intelligence Nodes
 * Guardian Posse™ · FAM-GPOS · GP-#1964–#1973
 *
 * Filing stage: preparing
 * Inventions: 10
 * TOTAL_INVENTIONS after this family: 972
 * Next free GP-#: 1974
 */

export interface GposInvention {
  ref: string;
  cdcrId: string;
  name: string;
  family: string;
  claim: string;
  dependsOn: string[];
}

export const GPOS_INVENTIONS: GposInvention[] = [
  {
    ref: "GP-#1964",
    cdcrId: "GPOS-CR",
    name: "GP OS Core Runtime",
    family: "FAM-GPOS",
    claim: "A sovereign operating system bootstrap for edge intelligence nodes comprising: a GP_RTOS API server with a live task registry; a CRTA-anchored manifest endpoint consumed by installation scripts; and an HMAC-signed dispatch log that records every task invocation with a tamper-evident CDCR receipt.",
    dependsOn: ["GP-NP-28", "GP-NP-88"],
  },
  {
    ref: "GP-#1965",
    cdcrId: "GPOSI-CR",
    name: "GP OS Installer Protocol",
    family: "FAM-GPOS",
    claim: "A 16-phase idempotent installation protocol for sovereign Pi nodes that: (1) detects hardware tier and selects AI model from available RAM; (2) provisions a PostgreSQL database with a randomly generated 256-bit password; (3) downloads and verifies the GP bundle against a live manifest endpoint; (4) installs all GP tool layers in dependency order; and (5) generates a CDCR install receipt sealed with SHA-256 that can be independently verified.",
    dependsOn: ["GPOS-CR", "GP-NP-61"],
  },
  {
    ref: "GP-#1966",
    cdcrId: "GPOSNK-CR",
    name: "GP OS Nucleus Kernel Layer",
    family: "FAM-GPOS",
    claim: "Integration of the Nucleus KISS codec (encoder port 7340, decoder port 7341) and PCM^RTOS signal processing (WCET 50 ms) as systemd-managed OS-layer services on a sovereign edge node, with codebook auto-build on first boot and runtime frequency sovereignty attestation.",
    dependsOn: ["GP-NP-61", "GP-NP-63", "GPOS-CR"],
  },
  {
    ref: "GP-#1967",
    cdcrId: "GPOSVG-CR",
    name: "GP OS VeriGate Evidence Layer",
    family: "FAM-GPOS",
    claim: "Provisioning of ECDSA P-256 CRTA anchor keys during OS installation, with VeriGate configuration that binds Merkle depth, replay-gap prevention, and domain-specific evidence rules to the installed node at boot time.",
    dependsOn: ["GP-NP-28", "GPOS-CR"],
  },
  {
    ref: "GP-#1968",
    cdcrId: "GPOSSC-CR",
    name: "GP OS SpiderClaw Agent Layer",
    family: "FAM-GPOS",
    claim: "Provisioning of the SpiderClaw AI agent as an OS-layer service including: ECDSA P-256 SCGN genesis bundle generation; Ollama model selection based on detected RAM tier; background model pull with PID tracking; and relay endpoint binding to the Kojie Hub.",
    dependsOn: ["GP-NP-65", "GPOS-CR"],
  },
  {
    ref: "GP-#1969",
    cdcrId: "GPOSPQ-CR",
    name: "GP OS Post-Quantum Layer",
    family: "FAM-GPOS",
    claim: "Installation-time provisioning of ML-KEM-768 (FIPS 203) and ML-DSA-65 (FIPS 204) seed material into a secured key vault directory, with CNSA 2.0 compliance attestation written to node state.",
    dependsOn: ["GP-NP-98", "GPOS-CR"],
  },
  {
    ref: "GP-#1970",
    cdcrId: "GPOSCM-CR",
    name: "GP OS Compliance Mesh",
    family: "FAM-GPOS",
    claim: "Domain-parameterized compliance baseline provisioning during OS installation, selecting regulatory frameworks (NRC/NERC CIP for nuclear; ABA/EU AI Act for legal; SOX/GLBA for financial; NIST CSF for generic) and writing CMMC L2 practice mapping, STIG baseline, and OSCAL export configuration as node state files.",
    dependsOn: ["GP-NP-93", "GP-NP-94", "GPOS-CR"],
  },
  {
    ref: "GP-#1971",
    cdcrId: "GPOSFP-CR",
    name: "GP OS Forward Plan Engine Node",
    family: "FAM-GPOS",
    claim: "Deployment of a Forward Plan Engine harvest node as an OS service, configured with EVM metrics collection, schedule pattern intelligence ingest, spend forensics CDP pipeline, and Monte Carlo forward projection, bound to the Kojie Hub FPE API endpoint.",
    dependsOn: ["GP-NP-103", "GPOS-CR"],
  },
  {
    ref: "GP-#1972",
    cdcrId: "GPOSRT-CR",
    name: "GP OS RTOS Task Dispatch",
    family: "FAM-GPOS",
    claim: "A real-time task dispatch surface comprising: a named task registry with WCET budgets and priority levels; a state machine (ready/running/blocked/suspended); per-dispatch HMAC-signed CDCR run receipts; and a ring-buffered dispatch log capped at 200 events.",
    dependsOn: ["GPOS-CR"],
  },
  {
    ref: "GP-#1973",
    cdcrId: "GPOSOS-CR",
    name: "GP OS Orchestration Shell",
    family: "FAM-GPOS",
    claim: "A single-script OS orchestration layer that sequences 16 installation phases with: dry-run simulation mode; per-phase skip flags; hardware-adaptive configuration; and a final CDCR installation receipt tied to hostname, architecture, and GP_RTOS version.",
    dependsOn: ["GPOSI-CR", "GPOSRT-CR"],
  },
];

export const GPOS_PATENT = {
  ref: "GP-NP-105",
  title: "GP OS Pi: Sovereign Operating System for Edge Intelligence Nodes",
  family: "FAM-GPOS",
  inventionRefs: GPOS_INVENTIONS.map(i => i.ref),
  claimCount: 10,
  stage: "preparing" as const,
  totalInventionsAfter: 972,
  nextFreeRef: "GP-#1974",
};
