/**
 * Universal Data Atom Pipeline
 *
 * POST /api/parse-universal
 *   Accepts any input — photo URL, document text, typed measurement —
 *   and reduces it to typed DataAtom records stored in data_atoms.
 *   Atoms carry full DCGL compliance math computed at parse time.
 *
 * GET /api/projects/:id/atoms
 *   Aggregates atoms from data_atoms PLUS live fieldScansTable /
 *   fieldSmearsTable converted to atom format — giving a single unified
 *   radiological data feed for the MARSSIM circular reporting loop.
 *
 * POST /api/projects/:id/atoms/:atomId/accept
 *   Promotes an accepted atom to a confirmed MARSSIM field scan or smear.
 *
 * DCGL math (Smith-East Lab, KUMC):
 *   C-14  DCGL_W = 5,000 dpm/100 cm²  (beta, NUREG-1757 Vol.2)
 *   H-3   DCGL_W = 15,000 dpm/100 cm² (LSC only, site-specific)
 *   DCGL_EMC = 3 × DCGL_W for both isotopes
 *   fraction = value / dcglW
 *   status:  <0.5 → "below"   0.5–1.0 → "approaching"
 *            >1.0 → "exceeds"  >3.0   → "exceeds_emc"
 *
 * Circular loop:
 *   input → parse-universal → DataAtom → DCGL math → accept →
 *   fieldScan/fieldSmear → WRS test → FSS report →
 *   page-intelligence context → AI recommendations → next input
 */

import { Router } from "express";
import { db } from "@workspace/db";
import {
  dataAtomsTable,
  fieldScansTable,
  fieldSmearsTable,
  photosTable,
  projectsTable,
} from "@workspace/db/schema";
import { eq, desc, and } from "drizzle-orm";
import { sanitizeForPrompt } from "../lib/promptSanitizer.js";
import { fetchWithTimeout } from "../lib/aiUtils.js";
import { resolveOpenAICompatEndpoint, adaptChatBodyForEndpoint, resolveLocalTimeoutMs } from "../lib/localAiConfig.js";

const router = Router();

// ── DCGL constants — Smith-East Lab, KUMC (site-specific) ────────────────────
const DCGL: Record<string, { w: number; emc: number; unit: string }> = {
  "C-14":    { w: 5_000,  emc: 15_000, unit: "dpm/100cm²" },
  "H-3":     { w: 15_000, emc: 45_000, unit: "dpm/100cm²" },
  "default": { w: 5_000,  emc: 15_000, unit: "dpm/100cm²" },
};

// ── DCGL math helper ─────────────────────────────────────────────────────────
function computeDcgl(value: number, isotope: string | null): {
  dcglW: number | null;
  dcglFraction: number | null;
  dcglStatus: string | null;
} {
  const cfg = isotope ? (DCGL[isotope] ?? DCGL["default"]) : null;
  if (!cfg || !isFinite(value) || value <= 0) {
    return { dcglW: null, dcglFraction: null, dcglStatus: null };
  }
  const fraction = value / cfg.w;
  let status: string;
  if (fraction >= 3.0)      status = "exceeds_emc";
  else if (fraction >= 1.0) status = "exceeds";
  else if (fraction >= 0.5) status = "approaching";
  else                      status = "below";
  return { dcglW: cfg.w, dcglFraction: fraction, dcglStatus: status };
}

// ── Photo extraction prompt — radiation instrument reading specialist ─────────
const PHOTO_PARSE_PROMPT = `
You are a radiation survey instrument reading specialist at Smith-East Lab (SEL), a nuclear research facility at KUMC.
Primary isotopes: C-14 (DCGL_W 5,000 dpm/100 cm²) and H-3 (DCGL_W 15,000 dpm/100 cm², LSC only).
All surveys per MARSSIM NUREG-1575 and 10 CFR 20 Subpart E.

Examine this photograph and extract EVERY radiation measurement visible.
Look for: meter displays (Ludlum 2241-2, Mirion RDS-31, Thermo FH-40GL, pancake probes GM-15/HP-270/2241-2),
survey tags, room placards, hand-written and printed data sheets, stickers, calibration labels.

For EACH distinct reading found, return one object.
Return ONLY a JSON array — no prose, no markdown:
[
  {
    "value": <number — the displayed or recorded reading>,
    "unit": "<cpm | mrem/hr | dpm | dpm/100cm2 | mrem | mSv/hr | DAC-hr | Bq | uR/hr>",
    "atomType": "<scan_cpm | dose_rate_mrem | smear_c14 | smear_h3 | background_cpm | net_cpm | air_dac | mda_cpm>",
    "isotope": "<C-14 | H-3 | null>",
    "readingType": "<gross | net | background | mda | null — whether explicitly stated>",
    "backgroundSubtracted": <true | false | null — only true when document confirms subtraction>,
    "room": "<room number if visible e.g. 2007 | null>",
    "floor": "<floor/level number if visible | null>",
    "surveyUnit": "<survey unit ID if visible e.g. SEL-2007-Aa1 | null>",
    "instrument": "<full instrument model if visible e.g. Ludlum 2241-2 | null>",
    "detectorType": "<GM | NaI | proportional | LSC | alpha | beta | null>",
    "probeType": "<probe model or description if visible e.g. Ludlum 44-9 pancake GM | null>",
    "probeSerialNumber": "<probe or instrument serial number if visible | null>",
    "calibrationDate": "<calibration or last-cal date if visible on instrument sticker, ISO format if possible | null>",
    "surveyDate": "<date of the survey if visible on data sheet or tag, ISO format if possible | null>",
    "surveyor": "<surveyor name or initials if visible | null>",
    "probeEfficiency": <probe efficiency as a decimal 0.0–1.0 if stated on data sheet, e.g. 0.25 for 25% | null>,
    "mda": <MDA value in same unit as reading if stated | null>,
    "confidence": <0.0–1.0>,
    "reasoning": "<concise explanation ≤60 words — what you saw and where>",
    "notes": "<any additional flags: alarm threshold, meter-holds, count-time, dose-rate range switch, surface type, smear wipe area, occupancy factor, etc. | null>"
  }
]
If no radiation readings are visible, return an empty array: []
`.trim();

// ── Document text extraction — regex atomizer ────────────────────────────────
function atomizeDocumentText(text: string, projectId: number, sourceId: string, sourceLabel: string): Array<Partial<typeof dataAtomsTable.$inferInsert>> {
  const atoms: Array<Partial<typeof dataAtomsTable.$inferInsert>> = [];
  const now = new Date();

  // Per-match context window — find the NEAREST room/floor reference within ±400 chars.
  // Must find closest, not just first, so readings from adjacent sections aren't mis-tagged.
  function nearestRoom(idx: number): string | null {
    const start = Math.max(0, idx - 400);
    const w = text.slice(start, Math.min(text.length, idx + 400));
    const re = /(?:Room|Rm\.?)\s*(\d{3,4})/gi;
    let best: { room: string; dist: number } | null = null;
    let m: RegExpExecArray | null;
    while ((m = re.exec(w)) !== null) {
      const dist = Math.abs((start + m.index) - idx);
      if (!best || dist < best.dist) best = { room: m[1], dist };
    }
    return best ? best.room : null;
  }
  function nearestFloor(idx: number): string | null {
    const start = Math.max(0, idx - 400);
    const w = text.slice(start, Math.min(text.length, idx + 400));
    const re = /(?:Level|Floor)\s*(\d)/gi;
    let best: { floor: string; dist: number } | null = null;
    let m: RegExpExecArray | null;
    while ((m = re.exec(w)) !== null) {
      const dist = Math.abs((start + m.index) - idx);
      if (!best || dist < best.dist) best = { floor: m[1], dist };
    }
    return best ? best.floor : null;
  }
  function locationStr(room: string | null, floor: string | null): string | null {
    return [room && `Rm ${room}`, floor && `Level ${floor}`].filter(Boolean).join(" · ") || null;
  }

  let m: RegExpExecArray | null;

  // ── C-14 smear readings ───────────────────────────────────────────────────
  const c14Pattern = /C-?14[^.\n]{0,80}?(\d[\d,]*(?:\.\d+)?)\s*dpm(?:\/100\s*cm²)?/gi;
  while ((m = c14Pattern.exec(text)) !== null) {
    const raw = parseFloat(m[1].replace(/,/g, ""));
    if (!isFinite(raw) || raw <= 0) continue;
    const room = nearestRoom(m.index); const floor = nearestFloor(m.index);
    atoms.push({
      projectId, source: "document", sourceId, sourceLabel,
      atomType: "smear_c14", value: raw, unit: "dpm/100cm²", isotope: "C-14",
      room, floor, location: locationStr(room, floor),
      measuredAt: now, confidence: 0.85, traceability: sourceId,
      ...computeDcgl(raw, "C-14"),
    });
  }

  // ── H-3 smear readings ────────────────────────────────────────────────────
  const h3Pattern = /(?:H-?3|[Tt]ritium)[^.\n]{0,80}?(\d[\d,]*(?:\.\d+)?)\s*dpm(?:\/100\s*cm²)?/gi;
  while ((m = h3Pattern.exec(text)) !== null) {
    const raw = parseFloat(m[1].replace(/,/g, ""));
    if (!isFinite(raw) || raw <= 0) continue;
    const room = nearestRoom(m.index); const floor = nearestFloor(m.index);
    atoms.push({
      projectId, source: "document", sourceId, sourceLabel,
      atomType: "smear_h3", value: raw, unit: "dpm/100cm²", isotope: "H-3",
      room, floor, location: locationStr(room, floor),
      measuredAt: now, confidence: 0.85, traceability: sourceId,
      ...computeDcgl(raw, "H-3"),
    });
  }

  // ── Background CPM — parsed first so gross+bg pairing can reference them ──
  const bgCpmPat = /(?:[Bb]ackground|[Bb]kg?|BG)\s*[:\-=]?\s*(\d[\d,]*(?:\.\d+)?)\s*cpm/gi;
  const bgAtoms: Array<{ value: number; room: string | null; idx: number }> = [];
  while ((m = bgCpmPat.exec(text)) !== null) {
    const raw = parseFloat(m[1].replace(/,/g, ""));
    if (!isFinite(raw) || raw <= 0 || raw > 500_000) continue;
    const room = nearestRoom(m.index); const floor = nearestFloor(m.index);
    bgAtoms.push({ value: raw, room, idx: m.index });
    atoms.push({
      projectId, source: "document", sourceId, sourceLabel,
      atomType: "background_cpm", value: raw, unit: "cpm", isotope: null,
      room, floor, location: locationStr(room, floor),
      measuredAt: now, confidence: 0.80, traceability: sourceId,
      dcglW: null, dcglFraction: null, dcglStatus: null,
      notes: "Background reading",
    });
  }

  // ── Net CPM — explicitly stated ──────────────────────────────────────────
  const netCpmPat = /[Nn]et\s*[:\-=]?\s*(\d[\d,]*(?:\.\d+)?)\s*cpm/gi;
  while ((m = netCpmPat.exec(text)) !== null) {
    const raw = parseFloat(m[1].replace(/,/g, ""));
    if (!isFinite(raw) || raw <= 0 || raw > 1_000_000) continue;
    const room = nearestRoom(m.index); const floor = nearestFloor(m.index);
    atoms.push({
      projectId, source: "document", sourceId, sourceLabel,
      atomType: "net_cpm", value: raw, unit: "cpm", isotope: null,
      room, floor, location: locationStr(room, floor),
      measuredAt: now, confidence: 0.85, traceability: sourceId,
      dcglW: null, dcglFraction: null, dcglStatus: null,
      notes: "Net reading (stated explicitly in document)",
    });
  }

  // ── Gross scan readings in cpm ────────────────────────────────────────────
  // Only when explicitly labeled as gross/scan/direct to avoid spurious matches.
  const grossCpmPat = /(\d[\d,]*(?:\.\d+)?)\s*cpm\b[^.\n]{0,50}?(?:gross|scan|direct|frisk)/gi;
  const grossAtoms: Array<{ value: number; room: string | null; idx: number }> = [];
  while ((m = grossCpmPat.exec(text)) !== null) {
    const raw = parseFloat(m[1].replace(/,/g, ""));
    if (!isFinite(raw) || raw <= 0 || raw > 1_000_000) continue;
    const room = nearestRoom(m.index); const floor = nearestFloor(m.index);
    grossAtoms.push({ value: raw, room, idx: m.index });
    atoms.push({
      projectId, source: "document", sourceId, sourceLabel,
      atomType: "scan_cpm", value: raw, unit: "cpm", isotope: null,
      room, floor, location: locationStr(room, floor),
      measuredAt: now, confidence: 0.80, traceability: sourceId,
      dcglW: null, dcglFraction: null, dcglStatus: null,
      notes: "Gross scan reading",
    });
  }

  // ── Fallback: standalone cpm values not caught above (lower confidence) ───
  const standaloneCpmPat = /(\d[\d,]*(?:\.\d+)?)\s*cpm\b/gi;
  while ((m = standaloneCpmPat.exec(text)) !== null) {
    const raw = parseFloat(m[1].replace(/,/g, ""));
    if (!isFinite(raw) || raw <= 0 || raw > 1_000_000) continue;
    const alreadyCaptured = atoms.some(a =>
      (a.atomType === "scan_cpm" || a.atomType === "background_cpm" || a.atomType === "net_cpm") &&
      a.value === raw
    );
    if (alreadyCaptured) continue;
    const room = nearestRoom(m.index); const floor = nearestFloor(m.index);
    atoms.push({
      projectId, source: "document", sourceId, sourceLabel,
      atomType: "scan_cpm", value: raw, unit: "cpm", isotope: null,
      room, floor, location: locationStr(room, floor),
      measuredAt: now, confidence: 0.70, traceability: sourceId,
      dcglW: null, dcglFraction: null, dcglStatus: null,
    });
  }

  // ── Dose rates in mrem/hr ─────────────────────────────────────────────────
  const dosePat = /(\d[\d.]*)\s*m[Rr](?:em)?\/(?:hr|h)\b/g;
  while ((m = dosePat.exec(text)) !== null) {
    const raw = parseFloat(m[1]);
    if (!isFinite(raw) || raw <= 0) continue;
    const room = nearestRoom(m.index); const floor = nearestFloor(m.index);
    atoms.push({
      projectId, source: "document", sourceId, sourceLabel,
      atomType: "dose_rate_mrem", value: raw, unit: "mrem/hr", isotope: null,
      room, floor, location: locationStr(room, floor),
      measuredAt: now, confidence: 0.80, traceability: sourceId,
      dcglW: null, dcglFraction: null, dcglStatus: null,
    });
  }

  // ── DCGL values explicitly stated — reference atoms ───────────────────────
  const dcglPat = /DCGL[_\-W]?\s*[=:]\s*([\d,]+(?:\.\d+)?)\s*dpm(?:\/100\s*cm²)?/gi;
  while ((m = dcglPat.exec(text)) !== null) {
    const raw = parseFloat(m[1].replace(/,/g, ""));
    if (!isFinite(raw) || raw <= 0) continue;
    const room = nearestRoom(m.index); const floor = nearestFloor(m.index);
    atoms.push({
      projectId, source: "document", sourceId, sourceLabel,
      atomType: "dcgl_value", value: raw, unit: "dpm/100cm²", isotope: null,
      room, floor, location: locationStr(room, floor),
      measuredAt: now, confidence: 0.95, traceability: sourceId,
      dcglW: null, dcglFraction: null, dcglStatus: null,
      notes: "DCGL reference value extracted from document",
    });
  }

  // ── Gross + Background pairing → computed net atom ────────────────────────
  // For each explicitly-labeled gross cpm, find the NEAREST background within
  // ±600 chars and derive net = gross − background. Uses nearest (not first) so
  // a multi-room document pairs each gross with its own room's background.
  for (const gross of grossAtoms) {
    const nearBg = bgAtoms
      .filter(bg => Math.abs(bg.idx - gross.idx) < 600)
      .sort((a, b) => Math.abs(a.idx - gross.idx) - Math.abs(b.idx - gross.idx))[0];
    if (!nearBg) continue;
    const net = parseFloat((gross.value - nearBg.value).toFixed(2));
    if (net <= 0) continue;
    const alreadyNet = atoms.some(a => a.atomType === "net_cpm" && Math.abs((a.value as number) - net) < 0.5);
    if (alreadyNet) continue;
    const room = gross.room ?? nearBg.room;
    atoms.push({
      projectId, source: "document", sourceId, sourceLabel,
      atomType: "net_cpm", value: net, unit: "cpm", isotope: null,
      room, location: room ? `Rm ${room}` : null,
      measuredAt: now, confidence: 0.85, traceability: sourceId,
      dcglW: null, dcglFraction: null, dcglStatus: null,
      notes: `Computed: ${gross.value.toLocaleString()} cpm gross − ${nearBg.value.toLocaleString()} cpm background`,
    });
  }

  // ── Deduplicate: atomType + value + unit + room (room differentiates
  //    two legitimate readings of the same value from different locations) ───
  const seen = new Set<string>();
  return atoms.filter(a => {
    const key = `${a.atomType}:${a.value}:${a.unit}:${a.room ?? ""}`;
    if (seen.has(key)) return false;
    seen.add(key);
    return true;
  });
}

// ── Photo parse via GPT-4o vision ─────────────────────────────────────────────
async function parsePhotoAtoms(imageUrl: string, projectId: number, photoId: string, photoLabel: string): Promise<Array<Partial<typeof dataAtomsTable.$inferInsert>>> {
  const endpoint = resolveOpenAICompatEndpoint();
  if (!endpoint.apiKey && !endpoint.isLocal) return [];

  // Build absolute URL for internal paths
  const absolute = imageUrl.startsWith("/")
    ? `http://localhost:${process.env.PORT ?? 8080}${imageUrl}`
    : imageUrl;

  let imgContent: { type: "image_url"; image_url: { url: string; detail: "high" } };

  if (imageUrl.startsWith("http://localhost") || imageUrl.startsWith("/")) {
    // Convert internal to base64
    try {
      const imgRes = await fetch(absolute, { signal: AbortSignal.timeout(15_000) });
      if (!imgRes.ok) throw new Error(`img fetch ${imgRes.status}`);
      const buf = Buffer.from(await imgRes.arrayBuffer());
      const mime = imgRes.headers.get("content-type") ?? "image/jpeg";
      const b64 = `data:${mime};base64,${buf.toString("base64")}`;
      imgContent = { type: "image_url", image_url: { url: b64, detail: "high" } };
    } catch (e) {
      console.warn(`[parse-universal] photo fetch failed: ${e}`);
      return [];
    }
  } else {
    imgContent = { type: "image_url", image_url: { url: imageUrl, detail: "high" } };
  }

  let raw: string;
  try {
    const resp = await fetchWithTimeout(`${endpoint.baseUrl}/chat/completions`, {
      method: "POST",
      headers: { "Content-Type": "application/json", Authorization: `Bearer ${endpoint.apiKey}` },
      body: JSON.stringify(adaptChatBodyForEndpoint({
        model: endpoint.model,
        max_completion_tokens: 1500,
        messages: [
          { role: "system", content: PHOTO_PARSE_PROMPT },
          { role: "user", content: [
            imgContent,
            { type: "text", text: "Extract all radiation readings from this image now." },
          ]},
        ],
      }, endpoint)),
    }, endpoint.isLocal ? resolveLocalTimeoutMs(150_000) : 35_000);
    const data = await resp.json() as { choices?: { message?: { content?: string } }[] };
    raw = data?.choices?.[0]?.message?.content ?? "[]";
  } catch (e) {
    console.warn(`[parse-universal] GPT-4o vision call failed: ${e}`);
    return [];
  }

  // Parse JSON array from response
  let parsed: any[];
  try {
    const jsonMatch = raw.match(/\[[\s\S]*\]/);
    parsed = jsonMatch ? JSON.parse(jsonMatch[0]) : [];
  } catch {
    console.warn("[parse-universal] JSON parse failed for photo response");
    return [];
  }

  const now = new Date();
  const atoms: Array<Partial<typeof dataAtomsTable.$inferInsert>> = [];

  for (const item of parsed) {
    const value = parseFloat(item.value);
    if (!isFinite(value) || value < 0) continue;

    const unit    = String(item.unit ?? "cpm").trim();
    const isotope = item.isotope && item.isotope !== "null" ? String(item.isotope) : null;
    const atomType = String(item.atomType ?? "scan_cpm");

    // DCGL math only for dpm-based smear atoms with known isotope
    const isDpmAtom = unit.toLowerCase().includes("dpm") && isotope;
    const dcgl = isDpmAtom ? computeDcgl(value, isotope) : { dcglW: null, dcglFraction: null, dcglStatus: null };

    // ── Build a rich notes string from all extracted instrument context ────
    const noteParts: string[] = [];
    if (item.instrument)        noteParts.push(`Instrument: ${item.instrument}`);
    if (item.detectorType && item.detectorType !== "null")
                                noteParts.push(`Detector: ${item.detectorType}`);
    if (item.probeType && item.probeType !== "null")
                                noteParts.push(`Probe: ${item.probeType}`);
    if (item.probeSerialNumber && item.probeSerialNumber !== "null")
                                noteParts.push(`S/N: ${item.probeSerialNumber}`);
    if (item.calibrationDate && item.calibrationDate !== "null")
                                noteParts.push(`Cal: ${item.calibrationDate}`);
    if (item.surveyDate && item.surveyDate !== "null")
                                noteParts.push(`Survey date: ${item.surveyDate}`);
    if (item.surveyor && item.surveyor !== "null")
                                noteParts.push(`Surveyor: ${item.surveyor}`);
    if (item.probeEfficiency != null && item.probeEfficiency !== "null") {
      const eff = parseFloat(item.probeEfficiency);
      if (isFinite(eff)) noteParts.push(`Efficiency: ${Math.round(eff * 100)}%`);
    }
    if (item.readingType && item.readingType !== "null")
                                noteParts.push(`Reading type: ${item.readingType}`);
    if (item.backgroundSubtracted === true)
                                noteParts.push("Background subtracted");
    if (item.mda != null && item.mda !== "null") {
      const mdaVal = parseFloat(item.mda);
      if (isFinite(mdaVal))   noteParts.push(`MDA: ${mdaVal} ${unit}`);
    }
    if (item.notes && item.notes !== "null") noteParts.push(item.notes);

    atoms.push({
      projectId,
      source:      "photo",
      sourceId:    photoId,
      sourceLabel: photoLabel,
      atomType,
      value,
      unit,
      isotope,
      room:        item.room ? String(item.room) : null,
      floor:       item.floor ? String(item.floor) : null,
      surveyUnit:  item.surveyUnit ? String(item.surveyUnit) : null,
      location:    [item.room && `Rm ${item.room}`, item.floor && `Level ${item.floor}`].filter(Boolean).join(" · ") || null,
      measuredAt:  item.surveyDate ? new Date(item.surveyDate) : now,
      confidence:  Math.min(1, Math.max(0, parseFloat(item.confidence) || 0.75)),
      traceability: photoId,
      notes:       noteParts.length ? noteParts.join(" · ") : null,
      ...dcgl,
    });
  }

  return atoms;
}

// ── POST /api/parse-universal ─────────────────────────────────────────────────
// Accepts any input type and returns stored DataAtom records.
//
// Body:
//   { source: "photo", projectId, imageUrl, photoId?, sourceLabel? }
//   { source: "document", projectId, text, documentId?, sourceLabel? }
//   { source: "measurement", projectId, atomType, value, unit, isotope?,
//     room?, floor?, surveyUnit?, notes?, sourceLabel? }
router.post("/parse-universal", async (req, res) => {
  try {
    const { source, projectId: rawProjectId } = req.body;
    if (!source || !rawProjectId) {
      return res.status(400).json({ error: "source and projectId are required" });
    }

    const projectId = Number(rawProjectId);
    if (isNaN(projectId)) return res.status(400).json({ error: "invalid projectId" });

    let rawAtoms: Array<Partial<typeof dataAtomsTable.$inferInsert>> = [];

    // ── Photo source ──────────────────────────────────────────────────────
    if (source === "photo") {
      const { imageUrl, photoId, sourceLabel } = req.body;
      if (!imageUrl) return res.status(400).json({ error: "imageUrl required for photo source" });

      const label = sanitizeForPrompt(sourceLabel ?? `Photo ${photoId ?? imageUrl.slice(-20)}`, 120);
      rawAtoms = await parsePhotoAtoms(
        String(imageUrl),
        projectId,
        photoId ? String(photoId) : imageUrl,
        label,
      );
    }

    // ── Document source ───────────────────────────────────────────────────
    else if (source === "document") {
      const { text, documentId, sourceLabel } = req.body;
      if (!text) return res.status(400).json({ error: "text required for document source" });

      const safeText  = sanitizeForPrompt(String(text), 10_000);
      const label     = sanitizeForPrompt(sourceLabel ?? `Document ${documentId ?? "upload"}`, 120);
      rawAtoms = atomizeDocumentText(safeText, projectId, String(documentId ?? ""), label);
    }

    // ── Manual measurement source ─────────────────────────────────────────
    else if (source === "manual" || source === "measurement") {
      const {
        atomType, value: rawValue, unit, isotope,
        room, floor, surveyUnit, notes, sourceLabel, measuredAt,
      } = req.body;
      if (!atomType || rawValue === undefined || !unit) {
        return res.status(400).json({ error: "atomType, value, and unit required for measurement source" });
      }
      const value   = parseFloat(rawValue);
      if (!isFinite(value)) return res.status(400).json({ error: "value must be numeric" });

      const iso     = isotope ?? null;
      const dcgl    = computeDcgl(value, iso);

      rawAtoms = [{
        projectId, source: "manual",
        sourceId: null, sourceLabel: sanitizeForPrompt(sourceLabel ?? "Manual entry", 120),
        atomType: sanitizeForPrompt(atomType, 50),
        value, unit: sanitizeForPrompt(unit, 30), isotope: iso,
        room: room ? sanitizeForPrompt(room, 40) : null,
        floor: floor ? sanitizeForPrompt(String(floor), 10) : null,
        surveyUnit: surveyUnit ? sanitizeForPrompt(surveyUnit, 60) : null,
        location: [room && `Rm ${room}`, floor && `Level ${floor}`].filter(Boolean).join(" · ") || null,
        measuredAt: measuredAt ? new Date(measuredAt) : new Date(),
        confidence: 1.0,
        traceability: "manual-entry",
        notes: notes ? sanitizeForPrompt(notes, 300) : null,
        ...dcgl,
      }];
    }

    // ── Calc session source ───────────────────────────────────────────────
    else if (source === "calc") {
      const {
        atomType, value: rawValue, unit, isotope,
        room, floor, surveyUnit, notes, sourceLabel, sessionId,
      } = req.body;
      const value = parseFloat(rawValue);
      if (!isFinite(value)) return res.status(400).json({ error: "value must be numeric" });

      const iso  = isotope ?? null;
      const dcgl = computeDcgl(value, iso);

      rawAtoms = [{
        projectId, source: "calc",
        sourceId: sessionId ? String(sessionId) : null,
        sourceLabel: sanitizeForPrompt(sourceLabel ?? "Calculator session", 120),
        atomType: sanitizeForPrompt(atomType ?? "dcgl_value", 50),
        value, unit: sanitizeForPrompt(unit ?? "dpm/100cm²", 30), isotope: iso,
        room: room ? sanitizeForPrompt(room, 40) : null,
        floor: floor ? sanitizeForPrompt(String(floor), 10) : null,
        surveyUnit: surveyUnit ? sanitizeForPrompt(surveyUnit, 60) : null,
        location: [room && `Rm ${room}`, floor && `Level ${floor}`].filter(Boolean).join(" · ") || null,
        measuredAt: new Date(),
        confidence: 1.0,
        traceability: sessionId ? `calc-session:${sessionId}` : "calc",
        notes: notes ? sanitizeForPrompt(notes, 300) : null,
        ...dcgl,
      }];
    }

    else {
      return res.status(400).json({ error: `Unknown source type: ${source}. Use photo|document|measurement|calc.` });
    }

    // ── Persist all atoms ─────────────────────────────────────────────────
    if (!rawAtoms.length) {
      return res.json({ atoms: [], count: 0, message: "No measurable radiation values detected in input" });
    }

    const toInsert = rawAtoms.map(a => ({
      ...a,
      projectId,
      accepted:    false,
      acceptedAt:  null,
      acceptedBy:  null,
      promotedToId: null,
    })) as typeof dataAtomsTable.$inferInsert[];

    const inserted = await db.insert(dataAtomsTable).values(toInsert).returning();

    console.log(`[parse-universal] Stored ${inserted.length} DataAtoms for project ${projectId} (source: ${source})`);

    return res.status(201).json({ atoms: inserted, count: inserted.length });
  } catch (err) {
    console.error("[parse-universal] Error:", err);
    return res.status(500).json({ error: "parse_failed", message: String(err) });
  }
});

// ── GET /api/projects/:id/atoms ───────────────────────────────────────────────
// Unified radiological data feed — atoms from data_atoms table PLUS
// live fieldScansTable + fieldSmearsTable entries converted to atom format.
router.get("/projects/:id/atoms", async (req, res) => {
  try {
    const projectId = Number(req.params.id);
    if (isNaN(projectId)) return res.status(400).json({ error: "invalid project id" });

    const sourceFilter = req.query.source as string | undefined;
    const statusFilter = req.query.status as string | undefined;  // "below" | "approaching" | "exceeds" | "exceeds_emc"
    const isotopeFilter = req.query.isotope as string | undefined;
    const acceptedFilter = req.query.accepted as string | undefined; // "true" | "false"

    // ── Fetch stored DataAtoms ────────────────────────────────────────────
    let atomQuery = db.select().from(dataAtomsTable)
      .where(eq(dataAtomsTable.projectId, projectId))
      .orderBy(desc(dataAtomsTable.createdAt));

    const storedAtoms = await atomQuery;

    // ── Fetch live fieldScans → convert to atom format ────────────────────
    const fieldScans = await db.select().from(fieldScansTable)
      .where(eq(fieldScansTable.projectId, projectId))
      .orderBy(desc(fieldScansTable.createdAt));

    const scanAtoms = fieldScans.map(s => {
      const netCpm   = s.readingCpm - s.bgCpm;
      const elevated = s.elevated || (s.readingCpm > s.bgCpm * 3);
      return {
        id:           -(s.id),   // negative IDs = live scan atoms (not persisted in data_atoms)
        projectId,
        source:       "scan" as const,
        sourceId:     String(s.id),
        sourceLabel:  `Field Scan #${s.id} — Rm ${s.room}`,
        atomType:     "scan_cpm",
        value:        s.readingCpm,
        unit:         "cpm",
        isotope:      null,
        location:     `Rm ${s.room} · Level ${s.floor}`,
        surveyUnit:   s.surveyUnit || null,
        floor:        s.floor || null,
        room:         s.room || null,
        measuredAt:   s.createdAt,
        dcglW:        null,
        dcglFraction: null,
        dcglStatus:   null,
        confidence:   1.0,
        traceability: `field-scan:${s.id}`,
        accepted:     true,   // already in MARSSIM — treated as accepted
        acceptedAt:   s.createdAt,
        acceptedBy:   s.surveyor || null,
        promotedToId: s.id,
        notes:        `Bg: ${s.bgCpm} cpm · Net: ${netCpm.toFixed(1)} cpm${elevated ? " · ELEVATED" : ""} · ${s.instrument}`,
        createdAt:    s.createdAt,
      };
    });

    // ── Fetch live fieldSmears → convert to atom format ───────────────────
    const fieldSmears = await db.select().from(fieldSmearsTable)
      .where(eq(fieldSmearsTable.projectId, projectId))
      .orderBy(desc(fieldSmearsTable.createdAt));

    // Smears produce up to 2 atoms each: one for C-14, one for H-3
    const smearAtoms: any[] = [];
    for (const s of fieldSmears) {
      if (s.c14Dpm > 0) {
        const dcgl = computeDcgl(s.c14Dpm, "C-14");
        smearAtoms.push({
          id:           -(s.id * 100 + 1),
          projectId,
          source:       "smear",
          sourceId:     String(s.id),
          sourceLabel:  `Field Smear #${s.id} — Rm ${s.room} (C-14)`,
          atomType:     "smear_c14",
          value:        s.c14Dpm,
          unit:         "dpm/100cm²",
          isotope:      "C-14",
          location:     `Rm ${s.room} · Level ${s.floor}`,
          surveyUnit:   s.surveyUnit || null,
          floor:        s.floor || null,
          room:         s.room || null,
          measuredAt:   s.createdAt,
          ...dcgl,
          confidence:   1.0,
          traceability: `field-smear:${s.id}`,
          accepted:     true,
          acceptedAt:   s.createdAt,
          acceptedBy:   s.surveyor || null,
          promotedToId: s.id,
          notes:        `LSC Batch: ${s.lscBatch || "—"} · Bg: ${s.bgDpm} dpm`,
          createdAt:    s.createdAt,
        });
      }
      if (s.h3Dpm > 0) {
        const dcgl = computeDcgl(s.h3Dpm, "H-3");
        smearAtoms.push({
          id:           -(s.id * 100 + 2),
          projectId,
          source:       "smear",
          sourceId:     String(s.id),
          sourceLabel:  `Field Smear #${s.id} — Rm ${s.room} (H-3)`,
          atomType:     "smear_h3",
          value:        s.h3Dpm,
          unit:         "dpm/100cm²",
          isotope:      "H-3",
          location:     `Rm ${s.room} · Level ${s.floor}`,
          surveyUnit:   s.surveyUnit || null,
          floor:        s.floor || null,
          room:         s.room || null,
          measuredAt:   s.createdAt,
          ...dcgl,
          confidence:   1.0,
          traceability: `field-smear:${s.id}`,
          accepted:     true,
          acceptedAt:   s.createdAt,
          acceptedBy:   s.surveyor || null,
          promotedToId: s.id,
          notes:        `LSC Batch: ${s.lscBatch || "—"} · Bg: ${s.bgDpm} dpm`,
          createdAt:    s.createdAt,
        });
      }
    }

    // ── Merge and filter ──────────────────────────────────────────────────
    let all = [...storedAtoms, ...scanAtoms, ...smearAtoms];

    if (sourceFilter) all = all.filter(a => a.source === sourceFilter);
    if (isotopeFilter) all = all.filter(a => a.isotope === isotopeFilter);
    if (statusFilter)  all = all.filter(a => a.dcglStatus === statusFilter);
    if (acceptedFilter === "true")  all = all.filter(a => a.accepted);
    if (acceptedFilter === "false") all = all.filter(a => !a.accepted);

    // ── Aggregate summary stats for the circular reporting loop ──────────
    const pending   = all.filter(a => !a.accepted);
    const exceeding = all.filter(a => a.dcglStatus === "exceeds" || a.dcglStatus === "exceeds_emc");
    const c14Atoms  = all.filter(a => a.isotope === "C-14" && a.dcglFraction != null);
    const h3Atoms   = all.filter(a => a.isotope === "H-3"  && a.dcglFraction != null);

    const maxC14Fraction = c14Atoms.length
      ? Math.max(...c14Atoms.map(a => a.dcglFraction as number))
      : null;
    const maxH3Fraction  = h3Atoms.length
      ? Math.max(...h3Atoms.map(a => a.dcglFraction as number))
      : null;

    // WRS-compatible dataset: accepted C-14 smear values for this project
    const wrsDataset = all
      .filter(a => a.accepted && a.isotope === "C-14" && a.atomType === "smear_c14")
      .map(a => a.value as number)
      .sort((a, b) => a - b);

    return res.json({
      atoms:       all,
      count:       all.length,
      pending:     pending.length,
      exceeding:   exceeding.length,
      summary: {
        totalAtoms:      all.length,
        pendingReview:   pending.length,
        accepted:        all.filter(a => a.accepted).length,
        exceedingDcglW:  exceeding.filter(a => a.dcglStatus === "exceeds").length,
        exceedingEmC:    exceeding.filter(a => a.dcglStatus === "exceeds_emc").length,
        maxC14Fraction:  maxC14Fraction !== null ? parseFloat(maxC14Fraction.toFixed(4)) : null,
        maxH3Fraction:   maxH3Fraction  !== null ? parseFloat(maxH3Fraction.toFixed(4))  : null,
        wrsDataset,      // ready for Sign Test / Wilcoxon computation
        sources: {
          photo:    all.filter(a => a.source === "photo").length,
          document: all.filter(a => a.source === "document").length,
          scan:     all.filter(a => a.source === "scan").length,
          smear:    all.filter(a => a.source === "smear").length,
          calc:     all.filter(a => a.source === "calc").length,
          manual:   all.filter(a => a.source === "manual").length,
        },
      },
    });
  } catch (err) {
    console.error("[atoms] Error:", err);
    return res.status(500).json({ error: "fetch_failed", message: String(err) });
  }
});

// ── POST /api/projects/:id/atoms/:atomId/accept ───────────────────────────────
// Promotes a pending DataAtom into the confirmed MARSSIM field record.
// Accepts either a scan or smear entry depending on atomType.
router.post("/projects/:id/atoms/:atomId/accept", async (req, res) => {
  try {
    const projectId = Number(req.params.id);
    const atomId    = Number(req.params.atomId);
    if (isNaN(projectId) || isNaN(atomId)) {
      return res.status(400).json({ error: "invalid ids" });
    }

    const { acceptedBy, overrides } = req.body;

    const [atom] = await db.select().from(dataAtomsTable)
      .where(and(eq(dataAtomsTable.id, atomId), eq(dataAtomsTable.projectId, projectId)))
      .limit(1);

    if (!atom) return res.status(404).json({ error: "atom not found" });
    if (atom.accepted) return res.status(409).json({ error: "atom already accepted", atom });

    const now = new Date();
    const today = now.toISOString().slice(0, 10);

    // ── Determine promotion target: scan vs smear ─────────────────────────
    const isScanAtom  = atom.atomType === "scan_cpm" || atom.atomType === "background_cpm" || atom.atomType === "net_cpm" || atom.atomType === "dose_rate_mrem";
    const isSmearAtom = atom.atomType === "smear_c14" || atom.atomType === "smear_h3";

    let promotedToId: number | null = null;

    if (isScanAtom) {
      const [scan] = await db.insert(fieldScansTable).values({
        projectId,
        scanDate:     today,
        building:     overrides?.building ?? "Smith-East Lab",
        floor:        atom.floor ?? overrides?.floor ?? "2",
        room:         atom.room ?? overrides?.room ?? "",
        grid:         overrides?.grid ?? "",
        surveyUnit:   atom.surveyUnit ?? overrides?.surveyUnit ?? "",
        surface:      overrides?.surface ?? "Floor",
        instrument:   overrides?.instrument ?? "Unknown (from atom)",
        serial:       overrides?.serial ?? "",
        surveyor:     acceptedBy ?? overrides?.surveyor ?? "",
        calDate:      overrides?.calDate ?? today,
        bgCpm:        overrides?.bgCpm ?? 0,
        readingCpm:   atom.value,
        areaCovered:  overrides?.areaCovered ?? 3,
        scanType:     atom.atomType === "scan_cpm" ? "direct_scan" : "time_frisk",
        elevated:     (atom.dcglFraction ?? 0) >= 1.0,
        surveyClass:  overrides?.surveyClass ?? "3",
        unitType:     overrides?.unitType ?? "general",
        notes:        [atom.notes, `Promoted from DataAtom #${atom.id} (source: ${atom.source})`].filter(Boolean).join(" · "),
      }).returning();
      promotedToId = scan.id;
    } else if (isSmearAtom) {
      const c14Dpm = atom.atomType === "smear_c14" ? atom.value : (overrides?.c14Dpm ?? 0);
      const h3Dpm  = atom.atomType === "smear_h3"  ? atom.value : (overrides?.h3Dpm  ?? 0);

      const [smear] = await db.insert(fieldSmearsTable).values({
        projectId,
        smearDate:  today,
        building:   overrides?.building ?? "Smith-East Lab",
        floor:      atom.floor ?? overrides?.floor ?? "2",
        room:       atom.room ?? overrides?.room ?? "",
        grid:       overrides?.grid ?? "",
        surveyUnit: atom.surveyUnit ?? overrides?.surveyUnit ?? "",
        surface:    overrides?.surface ?? "Floor",
        surveyor:   acceptedBy ?? overrides?.surveyor ?? "",
        calDate:    overrides?.calDate ?? today,
        bgDpm:      overrides?.bgDpm ?? 0,
        alphaDpm:   overrides?.alphaDpm ?? 0,
        betaDpm:    overrides?.betaDpm ?? 0,
        c14Dpm,
        h3Dpm,
        elevated:   (atom.dcglFraction ?? 0) >= 1.0,
        surveyClass: overrides?.surveyClass ?? "3",
        unitType:   overrides?.unitType ?? "general",
        lscBatch:   overrides?.lscBatch ?? "",
        notes:      [atom.notes, `Promoted from DataAtom #${atom.id} (source: ${atom.source})`].filter(Boolean).join(" · "),
      }).returning();
      promotedToId = smear.id;
    }

    // ── Mark atom as accepted ─────────────────────────────────────────────
    const [updated] = await db.update(dataAtomsTable).set({
      accepted:     true,
      acceptedAt:   now,
      acceptedBy:   acceptedBy ?? null,
      promotedToId: promotedToId ?? undefined,
    }).where(eq(dataAtomsTable.id, atomId)).returning();

    console.log(`[parse-universal] Atom #${atomId} accepted → ${isScanAtom ? "fieldScan" : "fieldSmear"} #${promotedToId}`);

    return res.json({
      atom:           updated,
      promotedTo:     isScanAtom ? "fieldScan" : isSmearAtom ? "fieldSmear" : "none",
      promotedToId,
      dcglStatus:     atom.dcglStatus,
      dcglFraction:   atom.dcglFraction,
      requiresNcr:    (atom.dcglStatus === "exceeds" || atom.dcglStatus === "exceeds_emc"),
    });
  } catch (err) {
    console.error("[atoms/accept] Error:", err);
    return res.status(500).json({ error: "accept_failed", message: String(err) });
  }
});

// ── DELETE /api/projects/:id/atoms/:atomId ────────────────────────────────────
// Remove a pending (unaccepted) atom from the feed.
router.delete("/projects/:id/atoms/:atomId", async (req, res) => {
  try {
    const projectId = Number(req.params.id);
    const atomId    = Number(req.params.atomId);
    if (isNaN(projectId) || isNaN(atomId)) {
      return res.status(400).json({ error: "invalid ids" });
    }

    const [atom] = await db.select().from(dataAtomsTable)
      .where(and(eq(dataAtomsTable.id, atomId), eq(dataAtomsTable.projectId, projectId)))
      .limit(1);

    if (!atom) return res.status(404).json({ error: "atom not found" });
    if (atom.accepted) return res.status(409).json({ error: "cannot delete an accepted atom — it has been promoted to a MARSSIM entry" });

    await db.delete(dataAtomsTable).where(eq(dataAtomsTable.id, atomId));
    return res.json({ deleted: true, atomId });
  } catch (err) {
    console.error("[atoms/delete] Error:", err);
    return res.status(500).json({ error: "delete_failed", message: String(err) });
  }
});

export default router;
