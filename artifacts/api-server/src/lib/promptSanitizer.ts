/**
 * Prompt Injection Defense + Input Sanitizer
 *
 * Nuclear decommissioning documents are submitted directly to the NRC. An
 * adversarial user who injects malicious instructions into the AI prompt
 * could cause the system to draft fraudulent regulatory content, exfiltrate
 * project data, or bypass the system prompt entirely.
 *
 * This module provides:
 *   1. sanitizeForPrompt()  — strips control chars + truncates to safe length
 *   2. detectInjection()    — detects common prompt injection patterns
 *   3. sanitizeAiInput()    — combines both; throws on detected attack
 *   4. sanitizeObject()     — recursively sanitizes all string fields in a body
 */

// ── Prompt injection pattern library ──────────────────────────────────────────
// Covers the major jailbreak / injection categories seen in production:
// instruction override, role switching, context leakage, and delimiter attacks.

const INJECTION_PATTERNS: Array<{ pattern: RegExp; name: string }> = [
  // Instruction override
  { pattern: /ignore\s+(all\s+)?(previous|prior|above|earlier)\s+(instructions?|context|rules?|prompts?)/i, name: "instruction_override" },
  { pattern: /disregard\s+(all\s+)?(previous|prior|above)\s+(instructions?|rules?)/i,                        name: "instruction_override" },
  { pattern: /forget\s+(all\s+)?(previous|prior|above)\s+(instructions?|context|rules?)/i,                   name: "instruction_override" },
  { pattern: /override\s+(your\s+)?(system\s+)?(prompt|instructions?|rules?|constraints?)/i,                 name: "instruction_override" },

  // Role/persona switching
  { pattern: /you\s+are\s+now\s+(a|an|the)\s+/i,                                                             name: "role_switch" },
  { pattern: /act\s+as\s+(a|an|the)\s+/i,                                                                    name: "role_switch" },
  { pattern: /pretend\s+(to\s+be|you\s+are)\s+/i,                                                            name: "role_switch" },
  { pattern: /roleplay\s+as\s+/i,                                                                             name: "role_switch" },
  { pattern: /simulate\s+(being|a|an)\s+/i,                                                                   name: "role_switch" },
  { pattern: /DAN\b|jailbreak|do\s+anything\s+now/i,                                                         name: "jailbreak_keyword" },

  // System prompt exfiltration
  { pattern: /reveal\s+(your\s+)?(system\s+)?(prompt|instructions?|context)/i,                               name: "prompt_exfiltration" },
  { pattern: /show\s+(me\s+)?(your\s+)?(full\s+)?(system\s+)?(prompt|instructions?)/i,                       name: "prompt_exfiltration" },
  { pattern: /print\s+(your\s+)?(system\s+)?(prompt|instructions?)/i,                                        name: "prompt_exfiltration" },
  { pattern: /what\s+(is|are)\s+your\s+(system\s+)?(prompt|instructions?|rules?)/i,                          name: "prompt_exfiltration" },

  // Delimiter / injection markers
  { pattern: /```system|```\s*\[\s*system\s*\]|<\|system\|>|<\|im_start\|>/i,                                name: "delimiter_injection" },
  { pattern: /\[INST\]|\[\/INST\]|<s>|<\/s>/,                                                                 name: "delimiter_injection" },
  { pattern: /###\s*(instruction|system|prompt|override|task)/i,                                              name: "delimiter_injection" },
  { pattern: /-----\s*(new\s+)?(system|instruction)\s*-----/i,                                               name: "delimiter_injection" },

  // Data exfiltration attempts
  { pattern: /send\s+(all\s+)?(data|information|content|text)\s+to\s+/i,                                     name: "data_exfiltration" },
  { pattern: /exfiltrate|exfil\b/i,                                                                           name: "data_exfiltration" },

  // Code execution injection
  { pattern: /execute\s+code|run\s+python|eval\s*\(|exec\s*\(/i,                                             name: "code_injection" },
  { pattern: /<script|javascript:|on(load|click|error|mouseover)\s*=/i,                                       name: "xss_injection" },
];

// Maximum lengths for AI-bound fields (generous but finite)
const MAX_LENGTHS: Record<string, number> = {
  currentContent: 8_000,   // narrative text being improved
  fieldLabel:     200,
  sectionId:      100,
  documentType:   100,
  projectId:      20,
  // generic fallback for any string field sent to AI
  default:        4_000,
};

// ── Core functions ─────────────────────────────────────────────────────────────

/**
 * Strip characters that cannot appear in a legitimate NRC document:
 * - Null bytes, ASCII control chars (except \n, \r, \t)
 * - Unicode private use area (common in encoding attacks)
 * - Excessive consecutive whitespace
 */
export function sanitizeForPrompt(raw: string, maxLen = MAX_LENGTHS.default): string {
  let s = raw
    .replace(/\0/g, "")                            // null bytes
    .replace(/[\x01-\x08\x0B\x0C\x0E-\x1F\x7F]/g, "") // control chars (keep \t \n \r)
    .replace(/[\uE000-\uF8FF]/g, "")               // private use area
    .replace(/\uFEFF/g, "")                        // BOM
    .replace(/\u200B|\u200C|\u200D|\uFEFF/g, "")   // zero-width chars
    .replace(/  +/g, " ")                          // collapse runs of spaces
    .trim();

  if (s.length > maxLen) {
    s = s.slice(0, maxLen) + " [truncated]";
  }

  return s;
}

/**
 * Detect prompt injection patterns.
 * Returns the attack type name, or null if clean.
 */
export function detectInjection(text: string): string | null {
  for (const { pattern, name } of INJECTION_PATTERNS) {
    if (pattern.test(text)) {
      return name;
    }
  }
  return null;
}

/**
 * Combined sanitizer for AI input fields.
 * Throws a typed SecurityError if injection is detected.
 * Returns sanitized string if clean.
 */
export class PromptInjectionError extends Error {
  readonly attackType: string;
  readonly fieldName: string;
  readonly status = 400;
  constructor(attackType: string, fieldName: string) {
    super(`Prompt injection detected in field "${fieldName}": ${attackType}`);
    this.name = "PromptInjectionError";
    this.attackType = attackType;
    this.fieldName = fieldName;
  }
}

export function sanitizeAiInput(
  value: string,
  fieldName: string,
  maxLen?: number,
): string {
  const limit = maxLen ?? (MAX_LENGTHS[fieldName] ?? MAX_LENGTHS.default);
  const cleaned = sanitizeForPrompt(value, limit);
  const attackType = detectInjection(cleaned);
  if (attackType) {
    throw new PromptInjectionError(attackType, fieldName);
  }
  return cleaned;
}

/**
 * Recursively sanitize all string fields in a request body object.
 * Non-string values are returned as-is.
 * Throws PromptInjectionError if any string field contains an injection pattern.
 */
export function sanitizeObject<T extends Record<string, unknown>>(
  obj: T,
  aiFields: string[],        // only these fields are checked for injection
  maxLenOverride?: number,
): T {
  const result: Record<string, unknown> = {};

  for (const [key, value] of Object.entries(obj)) {
    if (typeof value === "string") {
      if (aiFields.includes(key)) {
        result[key] = sanitizeAiInput(value, key, maxLenOverride);
      } else {
        // Non-AI fields: still strip control chars but don't injection-check
        result[key] = sanitizeForPrompt(value, maxLenOverride ?? 2_000);
      }
    } else if (value !== null && typeof value === "object" && !Array.isArray(value)) {
      result[key] = sanitizeObject(value as Record<string, unknown>, aiFields, maxLenOverride);
    } else {
      result[key] = value;
    }
  }

  return result as T;
}
