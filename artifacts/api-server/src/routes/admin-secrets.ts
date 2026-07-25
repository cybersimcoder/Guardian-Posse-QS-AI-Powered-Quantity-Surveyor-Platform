/**
 * Admin Secrets Manager
 *
 * Lets an authenticated admin view the configuration status of optional
 * secrets and set them from the browser — values are written to
 * .env.offline (same file the installer creates) and hot-applied to
 * process.env so the change takes effect without a restart.
 *
 * Security properties:
 *  - requireAuth + requireAdmin on every mutating route
 *  - Strict KEY allowlist — arbitrary env injection is not possible
 *  - GET /status never returns raw values (masked or "not set")
 *  - POST /set validates the key against the allowlist before writing
 *
 * GET  /api/admin/secrets/status        — all known secrets, configured?/masked
 * POST /api/admin/secrets/set           — { key, value } — write + hot-apply
 * POST /api/admin/secrets/test/gmail    — live IMAP connectivity test
 */

import { Router } from "express";
import { existsSync, readFileSync, writeFileSync } from "fs";
import { resolve } from "path";
import { requireAuth, requireAdmin } from "../middleware/security.js";

const router = Router();
const ENV_FILE = resolve(process.cwd(), ".env.offline");

// ── Allowlisted settable keys ────────────────────────────────────────────────
// ONLY these keys can be written via the UI. Adding a key here implies it is
// safe to expose via an admin UI; never add keys whose values would appear in
// client-visible responses.
const SETTABLE_KEYS = new Set([
  "GMAIL_EMAIL",
  "GMAIL_APP_PASSWORD",
  "GMAIL_LABEL",
  "RESEND_API_KEY",
  "CROSS_PLATFORM_SSO_SECRET",
  "GP_RELAY_ID",
  "GP_RELAY_JWT_SECRET",
  "RELAY_OPERATOR_KEY",
  "SESSION_SECRET",
  "OPENAI_API_KEY",
  "OTCOMPLY_API_KEY",
  "GOOGLE_SHEETS_CREDENTIALS",
  "GOOGLE_CALENDAR_CREDENTIALS",
]);

// Human-readable metadata for the UI
const SECRET_META: Record<string, {
  label: string;
  description: string;
  group: string;
  sensitive: boolean;
  required: boolean;
  placeholder?: string;
  setupUrl?: string;
}> = {
  GMAIL_EMAIL: {
    label: "Gmail Address",
    description: "The Gmail or Google Workspace address used for email sync and automation.",
    group: "Google Workspace",
    sensitive: false,
    required: false,
    placeholder: "you@yourdomain.com",
    setupUrl: "https://myaccount.google.com/security",
  },
  GMAIL_APP_PASSWORD: {
    label: "Gmail App Password",
    description: "16-character App Password (not your main password). Create one at myaccount.google.com → Security → App Passwords → Mail → Other device.",
    group: "Google Workspace",
    sensitive: true,
    required: false,
    placeholder: "xxxx xxxx xxxx xxxx",
    setupUrl: "https://myaccount.google.com/apppasswords",
  },
  GMAIL_LABEL: {
    label: "Gmail Sync Label",
    description: "Gmail label whose messages are imported into Intel Notes. Default: Notebook.",
    group: "Google Workspace",
    sensitive: false,
    required: false,
    placeholder: "Notebook",
  },
  GOOGLE_SHEETS_CREDENTIALS: {
    label: "Google Sheets Service Account JSON",
    description: "Service Account JSON key (paste the full JSON string) for Google Sheets automation pipelines.",
    group: "Google Workspace",
    sensitive: true,
    required: false,
    placeholder: '{"type":"service_account",...}',
    setupUrl: "https://console.cloud.google.com/iam-admin/serviceaccounts",
  },
  GOOGLE_CALENDAR_CREDENTIALS: {
    label: "Google Calendar Service Account JSON",
    description: "Service Account JSON key for Calendar prep brief automations.",
    group: "Google Workspace",
    sensitive: true,
    required: false,
    placeholder: '{"type":"service_account",...}',
    setupUrl: "https://console.cloud.google.com/iam-admin/serviceaccounts",
  },
  RESEND_API_KEY: {
    label: "Resend API Key",
    description: "Used to send email notifications and automated replies via Resend.",
    group: "Email & Notifications",
    sensitive: true,
    required: false,
    placeholder: "re_...",
    setupUrl: "https://resend.com/api-keys",
  },
  OPENAI_API_KEY: {
    label: "OpenAI API Key",
    description: "Required when AI_PROVIDER_DEFAULT=hosted. Leave blank for local-only (Ollama/LM Studio) mode.",
    group: "AI Provider",
    sensitive: true,
    required: false,
    placeholder: "sk-...",
    setupUrl: "https://platform.openai.com/api-keys",
  },
  OTCOMPLY_API_KEY: {
    label: "OTComply API Key",
    description: "API key for OTComply compliance bridge.",
    group: "Compliance",
    sensitive: true,
    required: false,
    placeholder: "otc_...",
  },
  CROSS_PLATFORM_SSO_SECRET: {
    label: "Cross-Platform SSO Secret",
    description: "Shared secret for gpcybersecurity.com relay registration and Zapier webhook authentication.",
    group: "Guardian Posse Relay",
    sensitive: true,
    required: false,
    placeholder: "(obtain from gpcybersecurity.com)",
  },
  GP_RELAY_ID: {
    label: "Relay ID",
    description: "Assigned relay node ID after fleet provisioning. Set automatically by Auto-Connect.",
    group: "Guardian Posse Relay",
    sensitive: false,
    required: false,
    placeholder: "relay_...",
  },
  GP_RELAY_JWT_SECRET: {
    label: "Relay JWT Secret",
    description: "JWT signing secret for relay authentication. Set automatically by Auto-Connect.",
    group: "Guardian Posse Relay",
    sensitive: true,
    required: false,
    placeholder: "(set by Auto-Connect)",
  },
  RELAY_OPERATOR_KEY: {
    label: "Relay Operator Key",
    description: "Optional operator key for advanced relay capabilities.",
    group: "Guardian Posse Relay",
    sensitive: true,
    required: false,
  },
  SESSION_SECRET: {
    label: "Session Secret",
    description: "Strong random secret for signing server sessions. Generate with: openssl rand -hex 32",
    group: "Security",
    sensitive: true,
    required: true,
    placeholder: "(generate with: openssl rand -hex 32)",
  },
};

// ── File helpers (mirrors guardianPosseRelay.ts logic) ────────────────────────
function setEnvFileLine(key: string, value: string): void {
  let content = existsSync(ENV_FILE) ? readFileSync(ENV_FILE, "utf8") : "";
  const escaped = value.replace(/\r?\n/g, "\\n");
  const pattern = new RegExp(`^${key}=.*$`, "m");
  if (pattern.test(content)) {
    content = content.replace(pattern, `${key}=${escaped}`);
  } else {
    content = content.trimEnd() + `\n${key}=${escaped}\n`;
  }
  writeFileSync(ENV_FILE, content, "utf8");
}

function maskValue(key: string, raw: string): string {
  if (!raw) return "";
  const meta = SECRET_META[key];
  if (!meta?.sensitive) return raw;
  if (raw.length <= 4) return "••••";
  return "••••" + raw.slice(-4);
}

// ── GET /api/admin/secrets/status ─────────────────────────────────────────────
router.get("/admin/secrets/status", requireAuth, requireAdmin, (_req, res) => {
  const groups: Record<string, any[]> = {};

  for (const key of SETTABLE_KEYS) {
    const raw = process.env[key] ?? "";
    const meta = SECRET_META[key] ?? {
      label: key,
      description: "",
      group: "Other",
      sensitive: true,
      required: false,
    };
    const entry = {
      key,
      label: meta.label,
      description: meta.description,
      group: meta.group,
      sensitive: meta.sensitive,
      required: meta.required,
      placeholder: meta.placeholder ?? "",
      setupUrl: meta.setupUrl ?? null,
      configured: Boolean(raw),
      maskedValue: maskValue(key, raw),
    };
    if (!groups[meta.group]) groups[meta.group] = [];
    groups[meta.group].push(entry);
  }

  res.json({ groups });
});

// ── POST /api/admin/secrets/set ───────────────────────────────────────────────
router.post("/admin/secrets/set", requireAuth, requireAdmin, (req, res) => {
  const { key, value } = req.body ?? {};

  if (!key || typeof key !== "string") {
    return res.status(400).json({ error: "key (string) required" });
  }
  if (!SETTABLE_KEYS.has(key)) {
    return res.status(400).json({ error: `Unknown or disallowed key: ${key}` });
  }
  if (typeof value !== "string") {
    return res.status(400).json({ error: "value must be a string (use empty string to clear)" });
  }

  try {
    setEnvFileLine(key, value);
    process.env[key] = value;
    const meta = SECRET_META[key];
    console.log(`[admin-secrets] ${key} ${value ? "set" : "cleared"} by admin`);
    res.json({
      ok: true,
      key,
      configured: Boolean(value),
      maskedValue: maskValue(key, value),
      message: value
        ? `${meta?.label ?? key} saved and active (no restart required)`
        : `${meta?.label ?? key} cleared`,
    });
  } catch (err: any) {
    console.error("[admin-secrets] write failed:", err?.message);
    res.status(500).json({ error: err?.message ?? "Failed to write .env.offline" });
  }
});

// ── POST /api/admin/secrets/test/gmail ────────────────────────────────────────
// Attempts an IMAP LOGIN to imap.gmail.com using current GMAIL_* env vars.
// Returns { ok, message } — safe to call after setting credentials.
router.post("/admin/secrets/test/gmail", requireAuth, requireAdmin, async (_req, res) => {
  const email    = process.env.GMAIL_EMAIL        ?? "";
  const password = process.env.GMAIL_APP_PASSWORD ?? "";

  if (!email || !password) {
    return res.status(400).json({
      ok: false,
      message: "GMAIL_EMAIL and GMAIL_APP_PASSWORD must be set before testing.",
    });
  }

  let ImapFlow: any;
  try {
    const mod = await import("imapflow");
    ImapFlow = mod.ImapFlow;
  } catch {
    return res.status(503).json({ ok: false, message: "imapflow package not available in this environment." });
  }

  const client = new ImapFlow({
    host: "imap.gmail.com",
    port: 993,
    secure: true,
    auth: { user: email, pass: password },
    logger: false,
  });

  try {
    await client.connect();
    const mailbox = await client.getMailboxLock("INBOX");
    mailbox.release();
    await client.logout();
    res.json({ ok: true, message: `Connected as ${email} — IMAP login successful.` });
  } catch (err: any) {
    const msg = err?.message ?? "Unknown IMAP error";
    if (/invalid credentials|authentication failed/i.test(msg)) {
      res.json({ ok: false, message: "Authentication failed — check that the App Password is correct and 2-Step Verification is enabled." });
    } else {
      res.json({ ok: false, message: `IMAP error: ${msg}` });
    }
  }
});

export default router;
