---
name: FAM-LIGF Legal Image Forensics
description: GP-#2003–#2004; LIGF-CR/AIFG-CR; 3-agent AI-generation detection for legal evidence images; patent GP-NP-111; next free GP-#2005
---

## FAM-LIGF — Legal Image Forensics / AI Forgery Detection

**Invention range:** GP-#2003 – GP-#2004
**Patent:** GP-NP-111 (provisional — preparing)
**TOTAL_INVENTIONS after this family:** 1004
**Next free GP-#:** 2005

### Inventions

| Code    | Name                                  | Description |
|---------|---------------------------------------|-------------|
| LIGF-CR | Legal Image Forensics Core Receipt    | 3-agent forgery detection pipeline (GPT-4o + Gemini 2.5 Flash + Claude Sonnet) |
| AIFG-CR | AI Forgery Governance Cross-Attestation | GovernanceWitness cross-examines both primary agents + renders binding verdict |

### Architecture

Three-agent governance pipeline in `artifacts/api-server/src/lib/legalImageForensics.ts`:
- **AuthenticityAnalyst** → GPT-4o: neutral visual observation (noise, physics, edges, fine detail)
- **AIArtifactHunter** → Gemini 2.5 Flash: adversarial AI-artifact hunting (GAN checkerboard, diffusion hallucinations, finger topology, text garbling)
- **GovernanceWitness** → Claude Sonnet: receives both agents' findings as text + sees the image directly; cross-examines discrepancies; renders final verdict

**Why:** agents run independently first (1+2 parallel), then Witness gets both reports AND the raw image — it can challenge either analyst. If agents conflict, Witness elevates suspicion per legal evidence standard (prefer false positives over false negatives).

### Verdict scale

- 0–25 → LIKELY_AI
- 26–50 → SUSPECTED_AI
- 51–74 → INCONCLUSIVE
- 75–100 → AUTHENTIC

Final score weighted: Witness 50%, Analyst 25%, Hunter 25%.

### Receipt

Each analysis produces:
- `imageHash` — SHA-256 of the raw base64 payload
- `governanceHash` — SHA-256 of (finalScore|analystScore|hunterScore|witnessScore|imageHash)

### Endpoint

`POST /api/legal-verify/image-forensics`  
Body: `{ imageBase64, mimeType, filename?, reviewId? }`  
Returns: `{ ok, id, report: ForensicReport }`  
Results stored in `legal_image_forensics` table.

### Frontend

`artifacts/verified-legal-ai/src/components/ImageForensicsPanel.tsx`  
— Drag-drop image zone → 3 collapsible agent cards + verdict banner + governance receipt chip  
— Rendered in `ContractReview.tsx` done phase (above the actions row)

### DB

`legal_image_forensics` table + `idx_legal_image_forensics_user` + `idx_legal_image_forensics_review` indexes (all confirmed `ready` on boot).
