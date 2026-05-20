/**
 * Cobra (Deltek Cobra) CSV / Excel-as-CSV parser.
 *
 * Cobra has no canonical interchange file format the way Primavera P6 has the
 * XER format — most teams export from Cobra to CSV (or Excel saved as CSV)
 * with a "Custom Report" containing activity + EVMS columns.
 *
 * To plug Cobra cleanly into all existing schedule infrastructure, this parser
 * produces output in the **same XerTables shape** that `parseXER()` returns
 * (TASK / PROJECT / WBS / TASKPRED). That lets the existing `analyseSchedule()`
 * and `persistScheduleSnapshot()` pipelines consume Cobra data without any
 * changes — the rest of the system never has to know it came from Cobra.
 *
 * Column header detection is fuzzy + case-insensitive so we accept the many
 * report layouts Cobra users produce. EVMS columns (BCWS / BCWP / ACWP /
 * BAC / EAC) are captured per-activity into a side channel on the analysis
 * blob for downstream cost agents; they don't fit the XER schema.
 */

interface XerRecord { [field: string]: string }
interface XerTables { [tableName: string]: XerRecord[] }

export interface CobraDetection {
  isCobra: boolean;
  /** Why we think it is (or isn't) Cobra — useful in 400 responses. */
  reason: string;
}

/**
 * Pick the header row. Skips:
 *   - UTF-8 BOM
 *   - Blank lines
 *   - `#` comment lines
 *   - Excel's `sep=,` (or `sep=\t`) preamble directive
 *   - One-cell title/metadata rows that have no delimiter at all
 * Returns the first plausible header (>=2 delimited columns).
 */
function findHeaderLine(content: string): string | null {
  const stripped = content.replace(/^\uFEFF/, "");
  for (const raw of stripped.split(/\r?\n/)) {
    const line = raw.trim();
    if (!line) continue;
    if (line.startsWith("#")) continue;
    if (/^sep\s*=/i.test(line)) continue;
    // Must contain a CSV delimiter — single-cell title rows don't.
    if (!line.includes(",") && !line.includes("\t")) continue;
    return line;
  }
  return null;
}

/** Quick signature check before we commit to a full parse. */
export function detectCobra(content: string): CobraDetection {
  const firstLine = findHeaderLine(content);
  if (!firstLine) return { isCobra: false, reason: "No CSV/TSV header row found (need at least one delimited row)." };

  // Must look CSV-ish (at least one delimiter) and must contain at least one
  // identifier column AND one of (date | EVMS) column. We use header tokens —
  // not the activity rows — so a free-text doc never trips this.
  const lower = firstLine.toLowerCase();
  const hasIdCol = /\b(activity\s*id|task\s*id|activity\s*name|task\s*name|wbs|control\s*account|ca\s*code)\b/.test(lower);
  const hasDateOrEvmsCol = /\b(start|finish|end\s*date|bcws|bcwp|acwp|\bpv\b|\bev\b|\bac\b|\bbac\b|\beac\b|planned\s*value|earned\s*value|actual\s*cost)\b/.test(lower);

  if (!hasIdCol) return { isCobra: false, reason: "Header has no Activity ID / WBS / Control Account column." };
  if (!hasDateOrEvmsCol) return { isCobra: false, reason: "Header has no Start/Finish or BCWS/BCWP/ACWP column — not a Cobra schedule or cost export." };

  return { isCobra: true, reason: "CSV header has activity identifier + date/EVMS columns (Cobra-style)." };
}

/**
 * RFC 4180 CSV lexer — handles quoted fields with embedded commas, newlines,
 * and "" escaped quotes. Auto-detects tab vs comma delimiter from the header.
 */
function parseCSV(content: string): string[][] {
  // Strip BOM + Excel's `sep=,` / `sep=\t` preamble so the header row
  // detected here is the same one detectCobra() saw.
  let body = content.replace(/^\uFEFF/, "");
  const firstRawLine = body.split(/\r?\n/, 1)[0] ?? "";
  if (/^sep\s*=/i.test(firstRawLine.trim())) {
    body = body.slice(body.indexOf("\n") + 1);
  }
  const delim = (() => {
    const headerLine = findHeaderLine(body) ?? "";
    const tabs = (headerLine.match(/\t/g) ?? []).length;
    const commas = (headerLine.match(/,/g) ?? []).length;
    return tabs > commas ? "\t" : ",";
  })();
  // Drop any leading non-header preamble lines (blank, comment, single-cell
  // title) BEFORE the lexer runs so row[0] is guaranteed to be the header.
  const lines = body.split(/\r?\n/);
  let start = 0;
  for (let i = 0; i < lines.length; i++) {
    const t = lines[i].trim();
    if (!t) { start = i + 1; continue; }
    if (t.startsWith("#")) { start = i + 1; continue; }
    if (!t.includes(delim)) { start = i + 1; continue; }
    break;
  }
  content = lines.slice(start).join("\n");

  const rows: string[][] = [];
  let row: string[] = [];
  let field = "";
  let inQuotes = false;
  let i = 0;
  while (i < content.length) {
    const c = content[i];
    if (inQuotes) {
      if (c === '"') {
        if (content[i + 1] === '"') { field += '"'; i += 2; continue; }
        inQuotes = false; i++; continue;
      }
      field += c; i++; continue;
    }
    if (c === '"') { inQuotes = true; i++; continue; }
    if (c === delim) { row.push(field); field = ""; i++; continue; }
    if (c === "\r") { i++; continue; }
    if (c === "\n") {
      row.push(field); field = "";
      if (row.some(v => v.length > 0)) rows.push(row);
      row = []; i++; continue;
    }
    field += c; i++;
  }
  // Trailing field / row
  if (field.length > 0 || row.length > 0) {
    row.push(field);
    if (row.some(v => v.length > 0)) rows.push(row);
  }
  return rows;
}

/** Normalize header for matching: lowercase, strip non-alphanumerics. */
function normalizeHeader(h: string): string {
  return h.toLowerCase().replace(/[^a-z0-9]/g, "");
}

/**
 * Column resolver. Matches headers in two passes:
 *   1. Exact normalized-token match (preferred — no ambiguity).
 *   2. Substring match — ONLY for distinctive long tokens; short ambiguous
 *      aliases ("ac", "ca", "end", "id", "name") are exact-only so we don't
 *      grab e.g. "Activity Code" as ACWP, "Calendar" as CA/WBS, or "Pending
 *      Vendor" as End-date.
 */
type ColumnMap = Record<string, number>;
function buildColumnMap(headerRow: string[]): ColumnMap {
  const norm = headerRow.map(normalizeHeader);
  /**
   * @param exact candidates that must equal the normalized header exactly.
   * @param substring candidates that may match anywhere in the normalized header.
   *                  Use only for tokens distinctive enough not to collide.
   */
  const find = (exact: string[], substring: string[] = []): number => {
    for (const cand of exact) {
      const idx = norm.indexOf(cand);
      if (idx >= 0) return idx;
    }
    for (const cand of substring) {
      const idx = norm.findIndex(h => h.includes(cand));
      if (idx >= 0) return idx;
    }
    return -1;
  };
  return {
    activityId:      find(["activityid","taskid","activitycode","taskcode","id"],
                          ["activityid","taskid","activitycode","taskcode"]),
    activityName:    find(["activityname","taskname","description","title","name","workpackage","wpname","activitydescription"],
                          ["activityname","taskname","activitydescription","workpackagename"]),
    wbs:             find(["wbscode","wbs","controlaccount","cacode","ca","wbsid"],
                          ["wbscode","controlaccount"]),
    status:          find(["status","activitystatus","taskstatus"],
                          ["activitystatus","taskstatus"]),
    start:           find(["actualstart","earlystart","startdate","start","begin","plannedstart"],
                          ["earlystart","actualstart","startdate"]),
    finish:          find(["actualfinish","earlyfinish","finishdate","finish","end","enddate","plannedfinish"],
                          ["earlyfinish","actualfinish","finishdate","enddate"]),
    baselineStart:   find(["baselinestart","blstart","plannedstart","planstart"],
                          ["baselinestart"]),
    baselineFinish:  find(["baselinefinish","blfinish","plannedfinish","planfinish","baselineend"],
                          ["baselinefinish","baselineend"]),
    duration:        find(["originalduration","duration","remainingduration","durationdays","atcompletionduration"],
                          ["originalduration","remainingduration","durationdays","atcompletionduration"]),
    pctComplete:     find(["percentcomplete","pctcomplete","complete","completion","percentdone","pctdone"],
                          ["percentcomplete","pctcomplete","percentdone"]),
    totalFloat:      find(["totalfloat","float","slack","totalslack","floatdays","floathours"],
                          ["totalfloat","totalslack"]),
    isMilestone:     find(["milestone","ismilestone","type","activitytype","tasktype"],
                          ["ismilestone","activitytype","tasktype"]),
    // EVMS columns — exact-only for the short aliases (PV/EV/AC) so we don't
    // grab "Activity Code" / "Account" / "Vendor".
    bcws:            find(["bcws","pv","plannedvalue"], ["plannedvalue"]),
    bcwp:            find(["bcwp","ev","earnedvalue"], ["earnedvalue"]),
    acwp:            find(["acwp","actualcost"], ["actualcost"]),
    bac:             find(["bac","budgetatcompletion","budget"], ["budgetatcompletion"]),
    eac:             find(["eac","estimateatcompletion"], ["estimateatcompletion"]),
  };
}

/** Convert MM/DD/YYYY or M/D/YYYY or YYYY-MM-DD to YYYY-MM-DD (XER format). */
function normalizeDate(raw: string | undefined): string {
  if (!raw) return "";
  const s = raw.trim();
  if (!s) return "";
  // Already ISO-ish?
  const iso = s.match(/^(\d{4})-(\d{1,2})-(\d{1,2})/);
  if (iso) return `${iso[1]}-${iso[2].padStart(2, "0")}-${iso[3].padStart(2, "0")}`;
  // US: MM/DD/YYYY or M/D/YY
  const us = s.match(/^(\d{1,2})\/(\d{1,2})\/(\d{2,4})/);
  if (us) {
    let yr = us[3];
    if (yr.length === 2) yr = (parseInt(yr, 10) > 50 ? "19" : "20") + yr;
    return `${yr}-${us[1].padStart(2, "0")}-${us[2].padStart(2, "0")}`;
  }
  // DD-MMM-YYYY (P6 sometimes exports this)
  const months: Record<string, string> = {jan:"01",feb:"02",mar:"03",apr:"04",may:"05",jun:"06",jul:"07",aug:"08",sep:"09",oct:"10",nov:"11",dec:"12"};
  const dmy = s.match(/^(\d{1,2})[- ]([A-Za-z]{3})[- ](\d{2,4})/);
  if (dmy && months[dmy[2].toLowerCase()]) {
    let yr = dmy[3]; if (yr.length === 2) yr = (parseInt(yr, 10) > 50 ? "19" : "20") + yr;
    return `${yr}-${months[dmy[2].toLowerCase()]}-${dmy[1].padStart(2, "0")}`;
  }
  return s; // give up — let downstream display it as-is
}

function num(raw: string | undefined): number {
  if (!raw) return NaN;
  // Strip currency symbols, commas, parentheses (accounting negatives), whitespace
  const cleaned = raw.replace(/[$,\s]/g, "").replace(/^\((.*)\)$/, "-$1");
  const n = parseFloat(cleaned);
  return isNaN(n) ? NaN : n;
}

export interface CobraParseResult {
  tables: XerTables;
  /** Per-activity EVMS rows for downstream cost agents — not in XER shape. */
  evmsRows: Array<{
    taskId: string; taskName: string; wbsId: string | null;
    bcws: number | null; bcwp: number | null; acwp: number | null;
    bac: number | null; eac: number | null;
  }>;
  /** Diagnostic — which columns we matched, for the UI. */
  columnsMatched: string[];
  /** Diagnostic — total non-header rows seen. */
  rowCount: number;
}

export function parseCobra(content: string, filename: string): CobraParseResult {
  const grid = parseCSV(content);
  if (grid.length < 2) {
    throw new Error("Cobra CSV has no data rows.");
  }
  const header = grid[0];
  const cols = buildColumnMap(header);

  if (cols.activityId < 0 && cols.activityName < 0 && cols.wbs < 0) {
    throw new Error("Cobra CSV: could not find an Activity ID, Activity Name, or WBS column in the header. Got headers: " + header.join(" | "));
  }

  const matched = Object.entries(cols).filter(([, v]) => v >= 0).map(([k]) => k);

  // Build XER-shaped TASK rows from CSV rows.
  const tasks: XerRecord[] = [];
  const wbsSet = new Map<string, string>();         // wbs_id -> wbs_name
  const evmsRows: CobraParseResult["evmsRows"] = [];

  for (let r = 1; r < grid.length; r++) {
    const row = grid[r];
    const get = (idx: number) => (idx >= 0 && idx < row.length ? row[idx] : "");

    const id = (get(cols.activityId) || `${filename}-${r}`).trim();
    const name = (get(cols.activityName) || id).trim();
    if (!id && !name) continue;

    const wbsRaw = get(cols.wbs).trim();
    const wbsId = wbsRaw || null;
    if (wbsId && !wbsSet.has(wbsId)) wbsSet.set(wbsId, wbsRaw);

    const start = normalizeDate(get(cols.start));
    const finish = normalizeDate(get(cols.finish));
    const baselineStart = normalizeDate(get(cols.baselineStart)) || start;
    const baselineFinish = normalizeDate(get(cols.baselineFinish)) || finish;

    const pct = num(get(cols.pctComplete));
    // Cobra often stores % complete as 0..1 or 0..100 — normalize to 0..100.
    const pctPct = isNaN(pct) ? 0 : (pct <= 1 ? pct * 100 : pct);

    const floatDays = num(get(cols.totalFloat));
    const floatHr = isNaN(floatDays) ? "" : String(floatDays * 8);

    const durDays = num(get(cols.duration));
    const durHr = isNaN(durDays) ? "0" : String(durDays * 8);

    // Status: map Cobra/free-text values to XER status codes.
    // Negative-form guards are critical: "not started" contains "started",
    // and "not complete" / "incomplete" contain "complete" — both would
    // otherwise misclassify. Guard the negatives first; only then trust the
    // positive matches.
    const statusRaw = get(cols.status).trim().toLowerCase();
    const isNotStarted = /not\s*start|notstart|pending|planned|todo|to\s*do/.test(statusRaw);
    const isNotComplete = /not\s*complete|incomplete|not\s*done|not\s*finish/.test(statusRaw);
    const looksComplete = !isNotComplete && (pctPct >= 100 || /\b(complete|completed|done|finished)\b/.test(statusRaw));
    const looksActive   = !isNotStarted && (pctPct > 0 || /progress|active|in.?work|\bstarted\b/.test(statusRaw));
    const statusCode = looksComplete ? "TK_Complete"
      : looksActive ? "TK_Active"
      : "TK_NotStart";

    // Type: detect milestone from explicit column or zero-duration heuristic.
    const typeRaw = get(cols.isMilestone).trim().toLowerCase();
    const isMilestone = /^(y|yes|true|1|milestone|m)$/.test(typeRaw) || (durDays === 0 && !isNaN(durDays) && /milestone/.test(name.toLowerCase()));
    const taskType = isMilestone ? "TT_Mile" : "TT_Task";

    tasks.push({
      task_id: id,
      task_code: id,
      task_name: name,
      wbs_id: wbsId ?? "",
      status_code: statusCode,
      task_type: taskType,
      total_float_hr_cnt: floatHr,
      phys_complete_pct: String(Math.round(pctPct * 10) / 10),
      target_complete_pct: String(Math.round(pctPct * 10) / 10),
      target_drtn_hr_cnt: durHr,
      early_start_date: start,
      early_end_date: finish,
      target_start_date: baselineStart,
      target_end_date: baselineFinish,
      act_start_date: pctPct > 0 ? start : "",
      act_end_date: pctPct >= 100 ? finish : "",
      clndr_id: "",
      cstr_type: "",
      cstr_date: "",
    });

    // Capture EVMS values if present.
    const bcws = num(get(cols.bcws));
    const bcwp = num(get(cols.bcwp));
    const acwp = num(get(cols.acwp));
    const bac = num(get(cols.bac));
    const eac = num(get(cols.eac));
    if (![bcws, bcwp, acwp, bac, eac].every(v => isNaN(v))) {
      evmsRows.push({
        taskId: id, taskName: name, wbsId,
        bcws: isNaN(bcws) ? null : bcws,
        bcwp: isNaN(bcwp) ? null : bcwp,
        acwp: isNaN(acwp) ? null : acwp,
        bac: isNaN(bac) ? null : bac,
        eac: isNaN(eac) ? null : eac,
      });
    }
  }

  if (tasks.length === 0) {
    throw new Error("Cobra CSV: no parseable activity rows found.");
  }

  // Project header row — derive from filename + min/max dates.
  const allStarts = tasks.map(t => t.early_start_date).filter(Boolean).sort();
  const allFinishes = tasks.map(t => t.early_end_date).filter(Boolean).sort();
  const projectName = filename.replace(/\.(csv|txt|xlsx?|tsv)$/i, "");
  const project: XerRecord = {
    proj_id: "COBRA-1",
    proj_short_name: projectName,
    plan_start_date: allStarts[0] ?? "",
    plan_end_date: allFinishes[allFinishes.length - 1] ?? "",
    last_recalc_date: new Date().toISOString().split("T")[0],
  };

  // WBS rows — flat list (Cobra CSVs rarely include parent hierarchy).
  const wbsRows: XerRecord[] = Array.from(wbsSet.entries()).map(([id, name]) => ({
    wbs_id: id, wbs_short_name: id, wbs_name: name, wbs_type: "WT_WBS", parent_wbs_id: "",
  }));

  // ERMHDR sentinel so downstream code that reads version doesn't NPE.
  const ermhdr: XerRecord[] = [{ version: "Cobra-CSV" }];

  const tables: XerTables = {
    ERMHDR: ermhdr,
    PROJECT: [project],
    WBS: wbsRows,
    TASK: tasks,
    TASKPRED: [],        // Cobra CSV exports rarely include relationships
    TASKRSRC: [],
    RSRC: [],
    CALENDAR: [],
  };

  return { tables, evmsRows, columnsMatched: matched, rowCount: grid.length - 1 };
}
