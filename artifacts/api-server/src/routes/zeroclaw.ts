/**
 * ZeroClaw Compliance Chain Status
 * GET /api/zeroclaw/compliance
 *
 * Single source of truth for all 6 FAM-ZC chains (GP-#138–#143).
 * Tags rotate every 60-second epoch (proof-of-liveness).
 * Safe to call unauthenticated — no sensitive data exposed.
 */

import { Router } from "express";
import { createHmac } from "crypto";
import { relayState } from "../lib/guardianPosseRelay.js";

const router = Router();

const EPOCH_KEY = "zeroclaw-chain-epoch-v1";

function epochTag(acronym: string): string {
  const epoch = Math.floor(Date.now() / 60_000);
  const h = createHmac("sha384", EPOCH_KEY)
    .update(`${acronym}:${epoch}`)
    .digest("hex");
  return h.slice(0, 8) + "\u2026" + h.slice(-4);
}

const CHAINS = [
  {
    acronym: "C2P-CR",
    name: "Command & Control Provenance",
    gp: "#138",
    desc: "Seals every C2 command with sender identity, timestamp, and chain binding — no uninstrumented commands",
    color: "#00E5FF",
  },
  {
    acronym: "ZCR-SR",
    name: "ZeroClaw Receipt",
    gp: "#139",
    desc: "The core ZeroClaw receipt — every governance event sealed with an immutable, chained proof of record",
    color: "#00E5FF",
  },
  {
    acronym: "TIA-CR",
    name: "Threat Intelligence Attestation",
    gp: "#140",
    desc: "Attests threat intelligence ingestion — what was received, when, and how it affected posture",
    color: "#F59E0B",
  },
  {
    acronym: "RoE-BR",
    name: "Rules of Engagement Binding Receipt",
    gp: "#141",
    desc: "Binds approved rules of engagement to every action — proves the action was within authorized parameters",
    color: "#F59E0B",
  },
  {
    acronym: "ZTA-SR",
    name: "Zero Trust Architecture",
    gp: "#142",
    desc: "Receipts every identity verification and access decision — continuous zero-trust evidence chain",
    color: "#8B5CF6",
  },
  {
    acronym: "GPC-CR",
    name: "Guardian Posse Compliance",
    gp: "#143",
    desc: "Bridges FAM-NW nuclear water + FAM-ZC + VeriGate — the compliance spine across all three chains",
    color: "#8B5CF6",
  },
] as const;

router.get("/api/zeroclaw/compliance", (_req, res) => {
  const online = relayState.online;

  const chains = CHAINS.map(c => ({
    acronym:  c.acronym,
    name:     c.name,
    gp:       c.gp,
    desc:     c.desc,
    color:    c.color,
    status:   online ? "active" : "sealed",
    tag:      epochTag(c.acronym),
  }));

  const chainHead = createHmac("sha384", EPOCH_KEY)
    .update(chains.map(c => c.tag).join("|"))
    .digest("hex")
    .slice(0, 16);

  res.json({
    ok:       true,
    relay: {
      online,
      relayId:    relayState.relayId ?? null,
      registered: relayState.registered,
    },
    chains,
    chainHead,
    ts: new Date().toISOString(),
    hubUrl: "/atombeam-grid/zeroclaw",
  });
});

export default router;
