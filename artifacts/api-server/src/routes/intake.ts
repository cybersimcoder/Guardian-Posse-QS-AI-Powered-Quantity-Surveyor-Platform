import { Router } from "express";

const router = Router();

// ── Field extraction helpers ─────────────────────────────────────────────────

function extractLicenseNumber(text: string): string | null {
  const patterns = [
    /(?:license|licence|lic\.?)\s*(?:no\.?|number|#)?\s*[:—\-]?\s*([A-Z0-9\-]{4,20})/i,
    /([A-Z]{2,4}-\d{2}-\d{4,6})/,
    /(?:NRC|KDHE|SNM|byproduct)\s*(?:license)?\s*#?\s*([\w\-]{6,20})/i,
  ];
  for (const p of patterns) {
    const m = text.match(p);
    if (m?.[1]) return m[1].trim();
  }
  return null;
}

function extractIsotopes(text: string): string[] {
  const isotopes: string[] = [];
  const checks: [RegExp, string][] = [
    [/\b(?:[Cc]arbon[- ]?14|C-14|14C)\b/, "C-14"],
    [/\b(?:[Tt]ritium|[Hh]-3|H-3|3H|hydrogen[- ]?3)\b/, "H-3"],
    [/\b(?:[Cc]esium[- ]?137|[Cc]s-?137|Cs-137)\b/, "Cs-137"],
    [/\b(?:[Cc]obalt[- ]?60|[Cc]o-?60|Co-60)\b/, "Co-60"],
    [/\b(?:[Ss]trontium[- ]?90|[Ss]r-?90|Sr-90)\b/, "Sr-90"],
    [/\b(?:[Ii]odine[- ]?131|[Ii]-?131|I-131)\b/, "I-131"],
    [/\b(?:[Pp]hosphorus[- ]?32|[Pp]-?32|P-32)\b/, "P-32"],
    [/\b(?:[Ss]ulfur[- ]?35|[Ss]-?35|S-35)\b/, "S-35"],
  ];
  for (const [re, label] of checks) {
    if (re.test(text)) isotopes.push(label);
  }
  return [...new Set(isotopes)];
}

function extractRooms(text: string): string[] {
  const rooms: Set<string> = new Set();
  const patterns = [
    /\b[Rr]m\.?\s*(\d{3,4}[A-Za-z]?)\b/g,
    /\b[Rr]oom\s+(\d{3,4}[A-Za-z]?)\b/g,
    /\b[Ll]ab(?:oratory)?\s+(\d{3,4}[A-Za-z]?)\b/g,
  ];
  for (const p of patterns) {
    let m: RegExpExecArray | null;
    while ((m = p.exec(text)) !== null) {
      rooms.add(`Rm ${m[1]}`);
    }
  }
  return [...rooms].slice(0, 10);
}

function extractSqFt(text: string): number | null {
  const m = text.match(/([0-9,]+)\s*(?:sq\.?\s*ft\.?|square\s+feet|SF\b)/i);
  if (m) return parseInt(m[1].replace(/,/g, ""), 10);
  return null;
}

function extractFloors(text: string): number | null {
  const m = text.match(/(\d+)\s+(?:floor|level|stor(?:e|ey))/i);
  if (m) return parseInt(m[1], 10);
  return null;
}

function extractAddress(text: string): string | null {
  const m = text.match(/(\d+\s+[A-Za-z0-9\s]+(?:Blvd|Blvd\.|Ave|Avenue|St|Street|Dr|Drive|Rd|Road|Way|Pkwy|Parkway|Lane|Ln))/i);
  return m?.[1]?.trim() ?? null;
}

function extractDcgl(text: string): Record<string, number> | null {
  const vals: Record<string, number> = {};
  const m = text.matchAll(/(?:DCGL_?W?\s*(?:for|:)?\s*)?([A-Za-z0-9\-]+)\s*[:=]?\s*([0-9,]+)\s*dpm\/?100\s*cm/gi);
  for (const match of m) {
    const iso = match[1].trim();
    const val = parseInt(match[2].replace(/,/g, ""), 10);
    if (!isNaN(val) && val > 0) vals[iso] = val;
  }
  return Object.keys(vals).length > 0 ? vals : null;
}

function extractRps(text: string): string | null {
  const patterns = [
    /[Rr]adiation\s+[Pp]rotection\s+[Ss]upervisor[:\s]+([A-Z][a-z]+(?:\s+[A-Z][a-z]+){1,3})/,
    /RPS[:\s]+([A-Z][a-z]+(?:\s+[A-Z][a-z]+){1,3})/,
    /HP[:\s]+([A-Z][a-z]+(?:\s+[A-Z][a-z]+){1,3})/,
  ];
  for (const p of patterns) {
    const m = text.match(p);
    if (m?.[1]) return m[1].trim();
  }
  return null;
}

function extractOrg(text: string): string | null {
  const patterns = [
    /(?:client|owner|facility)[:\s]+([A-Z][A-Za-z\s&,\.]+(?:LLC|Inc\.|Corp\.|University|Lab|Laboratory|Center|Centre))/i,
  ];
  for (const p of patterns) {
    const m = text.match(p);
    if (m?.[1]) return m[1].trim();
  }
  return null;
}

function extractPhase(text: string): string | null {
  const phases: [RegExp, string][] = [
    [/final\s+status\s+surv/i, "Final Status Survey (FSS)"],
    [/remediat/i, "Decontamination & Remediation"],
    [/characteris/i, "Site Characterisation"],
    [/decommission/i, "Decommissioning — Phase TBD"],
    [/scoping/i, "Scoping Survey"],
  ];
  for (const [re, label] of phases) {
    if (re.test(text)) return label;
  }
  return null;
}

// ── POST /api/intake/parse ──────────────────────────────────────────────────
router.post("/intake/parse", async (req, res) => {
  try {
    const { content, filename = "" } = req.body as { content: string; filename: string };

    if (!content || typeof content !== "string") {
      return res.status(400).json({ error: "content (string) is required" });
    }

    const text = content;

    const extracted: Record<string, any> = {};
    const confidence: Record<string, "high" | "medium" | "low"> = {};

    const licenseNumber = extractLicenseNumber(text);
    if (licenseNumber) { extracted.licenseNumber = licenseNumber; confidence.licenseNumber = "high"; }

    const isotopes = extractIsotopes(text);
    if (isotopes.length > 0) { extracted.isotopes = isotopes; confidence.isotopes = "high"; }

    const hotRooms = extractRooms(text);
    if (hotRooms.length > 0) { extracted.hotRooms = hotRooms; confidence.hotRooms = "medium"; }

    const sqft = extractSqFt(text);
    if (sqft) { extracted.sqft = sqft; confidence.sqft = "high"; }

    const floors = extractFloors(text);
    if (floors) { extracted.floors = floors; confidence.floors = "high"; }

    const address = extractAddress(text);
    if (address) { extracted.address = address; confidence.address = "medium"; }

    const dcglValues = extractDcgl(text);
    if (dcglValues) { extracted.dcglValues = dcglValues; confidence.dcglValues = "high"; }

    const rpsName = extractRps(text);
    if (rpsName) { extracted.rpsName = rpsName; confidence.rpsName = "high"; }

    const clientOrg = extractOrg(text);
    if (clientOrg) { extracted.clientOrg = clientOrg; confidence.clientOrg = "medium"; }

    const phase = extractPhase(text);
    if (phase) { extracted.phase = phase; confidence.phase = "medium"; }

    const fieldCount = Object.keys(extracted).length;

    return res.json({
      success: true,
      filename,
      fieldsExtracted: fieldCount,
      extracted,
      confidence,
      message: fieldCount > 0
        ? `Extracted ${fieldCount} field${fieldCount > 1 ? "s" : ""} from document.`
        : "No structured data detected. Paste document text or try a text-based PDF.",
    });
  } catch (err: any) {
    console.error("intake/parse error:", err);
    return res.status(500).json({ error: "parse_failed", message: err?.message });
  }
});

export default router;
