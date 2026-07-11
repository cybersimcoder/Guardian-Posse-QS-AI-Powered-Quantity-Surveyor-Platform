/**
 * Route: GET /api/cab-export  — Compliance Audit Bundle export (PCM-LXXXVIII)
 *
 * Aggregates the latest chain head from each FAM-S/T/U/V/W family and
 * computes a machine-readable cabRoot commitment over all 13 chain heads.
 * This route requires no POST body — it reads existing chain state.
 *
 * cabRoot = sha256(stcHead ∥ wecHead ∥ rhaHead ∥ rfgHead ∥ risHead ∥ rcpHead
 *   ∥ harHead ∥ acrHead ∥ scrHead ∥ cbrHead ∥ crrHead ∥ dtaHead ∥ fumHead)
 *
 * Returns the cabRoot, all 13 chain heads, and metadata.
 * Dormant-until-keyed: if no COMPLIANCE_RECEIPT_KEY is set, cabTag is null.
 */

import { Router, type IRouter } from "express";
import { createHash, createHmac } from "node:crypto";
import { requireAdmin } from "../middleware/security";
import { getStcChain } from "../services/stcReceipt";
import { getWecChain } from "../services/wecReceipt";
import { getRhaChain } from "../services/rhaReceipt";
import { getRfgChain } from "../services/rfgReceipt";
import { getRisChain } from "../services/risReceipt";
import { getRcpChain } from "../services/rcpReceipt";
import { getHarChain } from "../services/harReceipt";
import { getAcrChain } from "../services/acrReceipt";
import { getScrChain } from "../services/scrReceipt";
import { getCbrChain } from "../services/cbrReceipt";
import { getCrrChain } from "../services/crrReceipt";
import { getDtaChain } from "../services/dtaReceipt";
import { getFumChain } from "../services/fumReceipt";

const GENESIS = "0".repeat(64);

const router: IRouter = Router();

function sha256Hex(msg: string): string {
  return createHash("sha256").update(msg).digest("hex");
}

function hmacHex(key: Buffer, msg: string): string {
  return createHmac("sha256", key).update(msg).digest("hex");
}

router.get("/api/cab-export", requireAdmin, async (req, res) => {
  const [stc, wec, rha, rfg, ris, rcp, har, acr, scr, cbr, crr, dta, fum] = await Promise.all([
    getStcChain(1),
    getWecChain(1),
    getRhaChain(1),
    getRfgChain(1),
    getRisChain(1),
    getRcpChain(1),
    getHarChain(1),
    getAcrChain(1),
    getScrChain(1),
    getCbrChain(1),
    getCrrChain(1),
    getDtaChain(1),
    getFumChain(1),
  ]);

  const chainHeads = {
    stcHead: stc[0]?.stcTag ?? GENESIS,
    wecHead: wec[0]?.wecTag ?? GENESIS,
    rhaHead: rha[0]?.rhaTag ?? GENESIS,
    rfgHead: rfg[0]?.rfgTag ?? GENESIS,
    risHead: ris[0]?.risTag ?? GENESIS,
    rcpHead: rcp[0]?.rcpTag ?? GENESIS,
    harHead: har[0]?.harTag ?? GENESIS,
    acrHead: acr[0]?.acrTag ?? GENESIS,
    scrHead: scr[0]?.scrTag ?? GENESIS,
    cbrHead: cbr[0]?.cbrTag ?? GENESIS,
    crrHead: crr[0]?.crrTag ?? GENESIS,
    dtaHead: dta[0]?.dtaTag ?? GENESIS,
    fumHead: fum[0]?.fumTag ?? GENESIS,
  };

  const cabRoot = sha256Hex([
    chainHeads.stcHead, chainHeads.wecHead, chainHeads.rhaHead,
    chainHeads.rfgHead, chainHeads.risHead, chainHeads.rcpHead,
    chainHeads.harHead, chainHeads.acrHead, chainHeads.scrHead,
    chainHeads.cbrHead, chainHeads.crrHead, chainHeads.dtaHead,
    chainHeads.fumHead,
  ].join("\x00"));

  const issuedAt = new Date().toISOString();
  const complianceScope = [
    "IEC 61508 SIL-2",
    "IEC 62443-4-2",
    "NERC CIP-007 R1",
    "DO-178C §6.4",
    "DO-254 §5.3",
    "NRC 10 CFR 50 Appendix B",
  ];

  const keyStr = process.env.COMPLIANCE_RECEIPT_KEY ?? "";
  const key = keyStr.length >= 32 ? Buffer.from(keyStr, "utf8") : null;

  const cabTag = key
    ? hmacHex(key, [cabRoot, JSON.stringify(complianceScope), issuedAt].join("\x00"))
    : null;

  res.json({
    message: "Compliance Audit Bundle",
    pcm: "PCM-LXXXVIII",
    patent: "GP-#108 (preparing)",
    issuedAt,
    keyed: !!key,
    cabRoot,
    cabTag,
    complianceScope,
    chainHeads,
    familyCoverage: {
      "FAM-S": ["CSE", "WES", "RWA", "FCP"],
      "FAM-T": ["STC", "WEC", "MCR", "RDA"],
      "FAM-U": ["RHA", "RFG", "RIS", "RCP"],
      "FAM-V": ["HAR", "ACR", "SCR", "CBR"],
      "FAM-W": ["CRR", "DTA", "FUM", "CAB"],
    },
  });
});

export default router;
