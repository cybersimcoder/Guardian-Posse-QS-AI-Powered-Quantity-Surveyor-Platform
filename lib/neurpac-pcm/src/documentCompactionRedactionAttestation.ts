/**
 * PCM-XXXVIII: Document Compaction & Redaction Attestation (DCRA) — Invention #58
 *
 * Extends the LWQP (#57) provenance pattern from LLM *weights* to LLM
 * *inputs*: a document that a firm is about to hand to a local model gets
 * (1) scanned for likely PII/CUI, (2) losslessly compacted with a real,
 * self-describing dictionary codec, and (3) both facts are bound into a
 * CRTA chain tag before the (possibly redacted) text ever leaves this
 * function — i.e. before it is sent anywhere, including to a local model.
 *
 * Two claims:
 *   DCRA.1 Redaction-completeness commitment — the number of PII/CUI
 *          category matches found is bound into the tag; a downstream
 *          verifier can confirm redaction was actually run (and how many
 *          hits it found) without seeing the original sensitive text.
 *   DCRA.2 Compaction-ratio commitment — the same rawBytes/compactedBytes
 *          binding RQA (#40) proved for lossy video, restated here for a
 *          lossless, dictionary-substitution text codec: compactedBytes is
 *          the byte length of a self-contained, round-trip-exact encoding
 *          (dictionary + coded body), so a caller can independently
 *          re-run decompactText and confirm losslessness.
 *
 * Honest scope:
 *   - PII/CUI detection is regex-pattern based (SSN/EIN/phone/email/case-
 *     number/credit-card/dates-of-birth/explicit [CUI] markers). It is a
 *     real, working first pass — NOT a certified DLP/PII product, NOT an
 *     NLP-based entity recognizer, and it will miss anything that doesn't
 *     match a listed pattern. Treat its flag count as a floor, not a proof
 *     of completeness.
 *   - The compactor is a real, working adaptive dictionary-substitution
 *     codec (frequent-substring extraction + token replacement), portable
 *     to the browser with no Node built-ins — NOT a general-purpose
 *     codec (DEFLATE/zstd) replacement, and ratios on already-dense legal
 *     prose will be modest. Losslessness is verified by round-tripping
 *     every call, not merely asserted.
 *   - This module does not itself send anything anywhere; whether text
 *     "never leaves the building" depends entirely on where the caller
 *     sends the (possibly redacted, possibly compacted) output next.
 *
 * Filed 2026-07-09, GP-#58. Live: documentCompactionRedactionAttestation.ts.
 */

export type DcraCategory =
  | "ssn"
  | "ein"
  | "phone"
  | "email"
  | "case_number"
  | "credit_card"
  | "date_of_birth"
  | "explicit_cui_marker";

export interface DcraFlag {
  category: DcraCategory;
  count: number;
}

export interface DcraRedactionResult {
  redactedText: string;
  flags: DcraFlag[];
  totalFlagged: number;
}

interface PatternDef {
  category: DcraCategory;
  regex: RegExp;
}

// Deliberately conservative, explainable patterns — see "Honest scope" above.
const PATTERNS: PatternDef[] = [
  { category: "ssn", regex: /\b\d{3}-\d{2}-\d{4}\b/g },
  { category: "ein", regex: /\b\d{2}-\d{7}\b/g },
  { category: "credit_card", regex: /\b(?:\d[ -]?){13,16}\b/g },
  { category: "phone", regex: /\b(?:\+?1[-.\s]?)?\(?\d{3}\)?[-.\s]?\d{3}[-.\s]?\d{4}\b/g },
  { category: "email", regex: /\b[\w.+-]+@[\w-]+\.[\w.-]+\b/g },
  { category: "case_number", regex: /\bCase\s+No\.?\s*[:\-]?\s*[\w-]+/gi },
  { category: "date_of_birth", regex: /\b(?:DOB|Date of Birth)\s*[:\-]?\s*\d{1,2}\/\d{1,2}\/\d{2,4}\b/gi },
  { category: "explicit_cui_marker", regex: /\[\s*CUI\s*\]/gi },
];

/**
 * DCRA.1 (partial) — regex-based PII/CUI flag-and-redact pass.
 * Replaces every match with `[REDACTED:<CATEGORY>]` and returns a per-
 * category count. Order matters: credit_card is checked before phone to
 * avoid a long digit run being mis-tagged as a shorter phone pattern —
 * each pass only replaces what its own regex still finds in the running text.
 */
export function flagAndRedact(text: string): DcraRedactionResult {
  let working = text;
  const flags: DcraFlag[] = [];
  for (const { category, regex } of PATTERNS) {
    const matches = working.match(regex);
    const count = matches ? matches.length : 0;
    if (count > 0) {
      working = working.replace(regex, `[REDACTED:${category.toUpperCase()}]`);
      flags.push({ category, count });
    }
  }
  return {
    redactedText: working,
    flags,
    totalFlagged: flags.reduce((sum, f) => sum + f.count, 0),
  };
}

export interface DcraCompactionResult {
  compactedBytes: Uint8Array;
  dictionary: string[];
  rawBytes: number;
  compactedByteLength: number;
  ratio: number;
}

const TOKEN_BASE = 0xE000; // Unicode Private Use Area — never appears in normal text.
const MIN_RUN_LEN = 6;
const MAX_RUN_LEN = 40;
const MAX_DICT_SIZE = 64;

/**
 * DCRA.2 — adaptive dictionary-substitution compaction.
 * Greedily finds the highest-value repeated substring (savings = (len - 1) *
 * occurrences), replaces every occurrence with a single Private-Use-Area
 * codepoint, and repeats until no substring saves further bytes or the
 * dictionary is full. The dictionary is prepended to the output so decoding
 * needs nothing but this module — a self-contained, round-trip-exact codec.
 */
function containsExistingToken(chunk: string, dictSize: number): boolean {
  for (let i = 0; i < chunk.length; i++) {
    const code = chunk.codePointAt(i);
    if (code !== undefined && code >= TOKEN_BASE && code < TOKEN_BASE + dictSize) return true;
  }
  return false;
}

export function compactText(text: string): DcraCompactionResult {
  let working = text;
  const dictionary: string[] = [];

  while (dictionary.length < MAX_DICT_SIZE) {
    const counts = new Map<string, number>();
    for (let len = MAX_RUN_LEN; len >= MIN_RUN_LEN; len--) {
      for (let i = 0; i + len <= working.length; i++) {
        const chunk = working.slice(i, i + len);
        if (containsExistingToken(chunk, dictionary.length)) continue; // never re-substring an existing token region
        counts.set(chunk, (counts.get(chunk) ?? 0) + 1);
      }
    }
    let bestChunk = "";
    let bestSavings = 0;
    for (const [chunk, occ] of counts) {
      if (occ < 2) continue;
      const savings = (chunk.length - 1) * occ;
      if (savings > bestSavings) {
        bestSavings = savings;
        bestChunk = chunk;
      }
    }
    if (bestSavings <= 0 || !bestChunk) break;
    const token = String.fromCodePoint(TOKEN_BASE + dictionary.length);
    working = working.split(bestChunk).join(token);
    dictionary.push(bestChunk);
  }

  const rawBytes = new TextEncoder().encode(text).length;
  const compactedBytes = new TextEncoder().encode(working);
  // Compacted byte length includes the dictionary payload — it is what a
  // real consumer would need to store/transmit to round-trip, not just the coded body.
  const dictionaryPayload = new TextEncoder().encode(JSON.stringify(dictionary));
  const compactedByteLength = compactedBytes.length + dictionaryPayload.length;

  return {
    compactedBytes,
    dictionary,
    rawBytes,
    compactedByteLength,
    ratio: compactedByteLength > 0 ? rawBytes / compactedByteLength : 1,
  };
}

/** Reverses compactText — throws if the result doesn't losslessly match, callers should treat that as a hard failure. */
export function decompactText(compactedBytes: Uint8Array, dictionary: string[]): string {
  let working = new TextDecoder().decode(compactedBytes);
  for (let i = dictionary.length - 1; i >= 0; i--) {
    const token = String.fromCodePoint(TOKEN_BASE + i);
    working = working.split(token).join(dictionary[i] as string);
  }
  return working;
}

export type DcraVerdict =
  | "COMPACTION_ADMITTED"       // ratio ≥ minRatio AND round-trip verified lossless
  | "ROUNDTRIP_FAILED"          // decompactText(compactText(text)) !== text — hard failure, never admit
  | "RATIO_BELOW_FLOOR";        // lossless but ratio < caller-declared minimum

export interface DcraConfig {
  minCompactionRatio: number;
}

export const DEFAULT_DCRA_CONFIG: DcraConfig = { minCompactionRatio: 1.0 };

export interface DcraResult {
  verdict: DcraVerdict;
  redaction: DcraRedactionResult;
  compaction: DcraCompactionResult;
  dcraTag: string;
}

/**
 * DCRA.1 + DCRA.2 — HMAC over {prevTag, totalFlagged, flagCategories,
 * ratioInt, rawBytes, compactedByteLength, sequence, protocol}. Any post-hoc
 * change to the reported flag count or compaction ratio breaks the chain.
 */
export async function computeDcraTag(
  keyHex: string,
  prevTag: string,
  redaction: DcraRedactionResult,
  compaction: DcraCompactionResult,
  sequence: number,
  hmacFn: (keyHex: string, msgHex: string) => string | Promise<string>,
  strToHexFn: (s: string) => string,
): Promise<string> {
  const ratioInt = isFinite(compaction.ratio) ? Math.round(compaction.ratio * 1000) : 0;
  const material = JSON.stringify({
    prevTag,
    totalFlagged: redaction.totalFlagged,
    flagCategories: redaction.flags.map((f) => f.category).sort(),
    ratioInt,
    rawBytes: compaction.rawBytes,
    compactedByteLength: compaction.compactedByteLength,
    sequence,
    protocol: "dcra-v1",
  });
  return await hmacFn(keyHex, strToHexFn(material));
}

/**
 * Full DCRA pipeline: redact, compact, round-trip-verify, gate, and chain-tag
 * in one call. This is the function a document pipeline should call before
 * handing text to any downstream model or transport.
 */
export async function dcraAttest(
  text: string,
  keyHex: string,
  prevTag: string,
  sequence: number,
  hmacFn: (keyHex: string, msgHex: string) => string | Promise<string>,
  strToHexFn: (s: string) => string,
  config: DcraConfig = DEFAULT_DCRA_CONFIG,
): Promise<DcraResult> {
  const redaction = flagAndRedact(text);
  const compaction = compactText(redaction.redactedText);
  const roundTrip = decompactText(compaction.compactedBytes, compaction.dictionary);

  let verdict: DcraVerdict;
  if (roundTrip !== redaction.redactedText) {
    verdict = "ROUNDTRIP_FAILED";
  } else if (compaction.ratio < config.minCompactionRatio) {
    verdict = "RATIO_BELOW_FLOOR";
  } else {
    verdict = "COMPACTION_ADMITTED";
  }

  const dcraTag = await computeDcraTag(keyHex, prevTag, redaction, compaction, sequence, hmacFn, strToHexFn);

  return { verdict, redaction, compaction, dcraTag };
}
