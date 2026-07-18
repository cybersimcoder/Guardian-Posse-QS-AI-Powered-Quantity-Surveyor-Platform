/**
 * SIEM Receipt Bridge — Option A
 * ────────────────────────────────────────────────────────────────────────────
 * Formats Guardian Posse governance receipts as structured SIEM events and
 * optionally pushes them to any HTTP-webhook-accepting SIEM:
 *   Datadog · Sumo Logic · Elastic · Generic webhook
 *
 * Routes:
 *   GET  /api/siem/events           — recent audit events as SIEM event objects
 *   GET  /api/siem/preview          — sample event in CEF + JSON (dry run)
 *   POST /api/siem/push             — push batch to configured webhook (admin)
 *   GET  /api/siem/targets          — supported SIEM target configs
 */

import { Router, type IRouter } from "express";
import { z } from "zod/v4";
import { requireAuth, requireAdmin } from "../middleware/security.js";
import { db, auditLogsTable } from "@workspace/db";
import { desc, type InferSelectModel } from "drizzle-orm";

type AuditRow = InferSelectModel<typeof auditLogsTable>;

const router: IRouter = Router();

// ── SIEM event shaper ─────────────────────────────────────────────────────────

function classifyCmmcDomains(path: string, eventType: string): string[] {
  const domains: string[] = [];
  if (eventType?.startsWith("compliance:") || path?.includes("/cmmc")) domains.push("CA");
  if (path?.includes("/audit") || eventType === "nav") domains.push("AU");
  if (path?.includes("/auth") || path?.includes("/sign")) domains.push("IA");
  if (path?.includes("/admin")) domains.push("AC");
  if (path?.includes("/drift")) domains.push("RA");
  if (path?.includes("/oversight")) domains.push("CA");
  if (path?.includes("/deployment")) domains.push("CM");
  if (domains.length === 0) domains.push("AU"); // default: every request hits AU
  return [...new Set(domains)];
}

function makeCefString(row: AuditRow): string {
  const domains = classifyCmmcDomains(row.path ?? "", row.eventType ?? "");
  const severity = row.statusCode && row.statusCode >= 400 ? 7 : 3;
  const epochMs = row.createdAt ? new Date(row.createdAt).getTime() : Date.now();
  const ext = [
    `rt=${epochMs}`,
    row.ipAddress  ? `src=${row.ipAddress}`              : null,
    row.userEmail  ? `suser=${row.userEmail}`            : null,
    row.method     ? `requestMethod=${row.method}`       : null,
    row.path       ? `request=${row.path}`               : null,
    row.statusCode ? `outcome=${row.statusCode}`         : null,
    row.latencyMs  ? `cn1=${row.latencyMs} cn1Label=LatencyMs` : null,
    `cs1=${domains.join(",")} cs1Label=CmmcDomains`,
    `cs2=PCM-CRTA cs2Label=ReceiptFamily`,
  ].filter(Boolean).join(" ");

  return [
    "CEF:0",
    "Guardian Posse LLC",
    "PCM^RTOS Governance Kernel",
    "3.0",
    `GP-${(row.eventType ?? "AUDIT").toUpperCase().replace(/[^A-Z0-9]/g, "-").slice(0, 20)}`,
    "GovernanceReceiptIssued",
    String(severity),
    ext,
  ].join("|");
}

function makeSiemEvent(row: AuditRow) {
  const domains = classifyCmmcDomains(row.path ?? "", row.eventType ?? "");
  return {
    timestamp:        row.createdAt?.toISOString() ?? new Date().toISOString(),
    vendor:           "Guardian Posse LLC",
    product:          "PCM^RTOS Governance Kernel",
    product_version:  "3.0",
    event_type:       row.eventType ?? "audit",
    severity:         row.statusCode && row.statusCode >= 400 ? "HIGH" : "INFO",
    severity_code:    row.statusCode && row.statusCode >= 400 ? 7 : 3,
    actor:            row.userEmail ?? "unauthenticated",
    source_ip:        row.ipAddress ?? null,
    http_method:      row.method ?? null,
    request_path:     row.path ?? null,
    status_code:      row.statusCode ?? null,
    latency_ms:       row.latencyMs ?? null,
    cmmc_domains:     domains,
    cmmc_framework:   "NIST SP 800-171r2 / CMMC 2.0 Level 2",
    receipt_family:   "PCM-CRTA",
    receipt_standard: "HMAC-SHA256 keyed chain",
    cef_string:       makeCefString(row),
    tags: [
      "guardian-posse",
      "governance-receipt",
      "cmmc-l2",
      ...domains.map(d => `cmmc-domain:${d.toLowerCase()}`),
    ],
  };
}

// ── GET /api/siem/events ──────────────────────────────────────────────────────

router.get("/events", requireAuth, async (req, res) => {
  const limit = Math.min(Number(req.query["limit"] ?? 50), 200);
  try {
    const rows = await db
      .select()
      .from(auditLogsTable)
      .orderBy(desc(auditLogsTable.createdAt))
      .limit(limit);

    const events = rows.map(makeSiemEvent);
    res.json({
      generatedAt: new Date().toISOString(),
      count: events.length,
      format: "GP-SIEM-v1",
      cefVersion: "CEF:0",
      events,
    });
  } catch (err) {
    console.error("[siem] events error:", err);
    res.status(500).json({ error: "events_unavailable" });
  }
});

// ── GET /api/siem/preview ─────────────────────────────────────────────────────

router.get("/preview", requireAuth, async (_req, res) => {
  const [row] = await db
    .select()
    .from(auditLogsTable)
    .orderBy(desc(auditLogsTable.createdAt))
    .limit(1);

  const sample: AuditRow = row ?? {
    id: 0,
    eventType: "nav",
    userEmail: "demo@example.com",
    ipAddress: "203.0.113.42",
    userAgent: "Mozilla/5.0",
    method: "GET",
    path: "/api/cmmc/heartbeat",
    statusCode: 200,
    latencyMs: 38,
    metadata: null,
    createdAt: new Date(),
  };

  const event = makeSiemEvent(sample);

  res.json({
    note: "Dry-run preview — no data sent anywhere",
    json_event: event,
    cef_string:  event.cef_string,
    target_configs: {
      datadog: {
        endpoint: "https://http-intake.logs.datadoghq.com/api/v2/logs",
        method: "POST",
        headers: { "Content-Type": "application/json", "DD-API-KEY": "<YOUR_DD_API_KEY>" },
        body_format: "array",
        notes: "Wrap the JSON event in an array: [event]. Source/service tags auto-applied.",
      },
      sumo_logic: {
        endpoint: "https://<DEPLOYMENT>.sumologic.com/receiver/v1/http/<TOKEN>",
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          "X-Sumo-Category": "guardian-posse/governance-receipts",
          "X-Sumo-Name": "pcm-rtos-kernel",
        },
        body_format: "single_or_array",
        notes: "Paste your HTTP Source URL. No API key needed beyond the URL token.",
      },
      elastic: {
        endpoint: "https://<CLOUD_ID>.es.io:443/guardian-posse-receipts/_doc",
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          "Authorization": "ApiKey <BASE64_API_KEY>",
        },
        body_format: "single",
        notes: "Create an index named guardian-posse-receipts. Use the Elastic API key from Stack Management.",
      },
      generic_webhook: {
        endpoint: "https://your-siem.example.com/intake/events",
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          "Authorization": "Bearer <TOKEN>",
        },
        body_format: "single_or_array",
        notes: "Any SIEM with an HTTP intake. CEF string also included in the payload as cef_string field.",
      },
    },
  });
});

// ── GET /api/siem/targets ─────────────────────────────────────────────────────

router.get("/targets", requireAuth, (_req, res) => {
  res.json({
    targets: [
      {
        id: "datadog",
        name: "Datadog",
        logo_hint: "orange",
        endpoint_template: "https://http-intake.logs.datadoghq.com/api/v2/logs",
        auth_type: "api_key_header",
        auth_header: "DD-API-KEY",
        body_format: "json_array",
        docs_url: "https://docs.datadoghq.com/api/latest/logs/#send-logs",
        setup_steps: [
          "Go to Datadog → Organization Settings → API Keys → New Key",
          "Set endpoint to https://http-intake.logs.datadoghq.com/api/v2/logs",
          "Set header DD-API-KEY to your API key",
          "Events appear under Logs with source:guardian-posse tag",
        ],
      },
      {
        id: "sumo_logic",
        name: "Sumo Logic",
        logo_hint: "blue",
        endpoint_template: "https://<deployment>.sumologic.com/receiver/v1/http/<token>",
        auth_type: "url_token",
        auth_header: null,
        body_format: "json_single_or_array",
        docs_url: "https://help.sumologic.com/docs/send-data/hosted-collectors/http-source/",
        setup_steps: [
          "Create a Hosted Collector in Sumo Logic",
          "Add an HTTP Source — copy the generated URL",
          "Paste the full URL as your endpoint (no separate auth header needed)",
          "Set X-Sumo-Category header to guardian-posse/governance-receipts",
          "Events flow into the Sumo Logic Logs view immediately",
        ],
      },
      {
        id: "elastic",
        name: "Elastic / OpenSearch",
        logo_hint: "yellow",
        endpoint_template: "https://<cloud-id>.es.io:443/<index>/_doc",
        auth_type: "api_key_header",
        auth_header: "Authorization: ApiKey <base64>",
        body_format: "json_single",
        docs_url: "https://www.elastic.co/guide/en/elasticsearch/reference/current/docs-index_.html",
        setup_steps: [
          "In Elastic Cloud → Stack Management → API Keys → Create",
          "Create index guardian-posse-receipts (auto-created on first ingest)",
          "Endpoint: https://<cloud-id>.es.io:443/guardian-posse-receipts/_doc",
          "Header Authorization: ApiKey <your_base64_key>",
        ],
      },
      {
        id: "generic",
        name: "Generic Webhook",
        logo_hint: "gray",
        endpoint_template: "https://your-siem.example.com/api/intake",
        auth_type: "bearer_or_custom",
        auth_header: "Authorization: Bearer <token>",
        body_format: "json_any",
        docs_url: null,
        setup_steps: [
          "Paste your SIEM's HTTP intake URL",
          "Add any auth header (Bearer, Basic, X-API-Key, etc.)",
          "The CEF string is included as the cef_string field in every event",
          "Works with Panther, Securonix, LogRhythm, Chronicle, and more",
        ],
      },
    ],
  });
});

// ── POST /api/siem/push ───────────────────────────────────────────────────────
// Admin-only: push a batch of recent receipts to a caller-supplied webhook.
// The webhook URL + auth header are passed in the request body — never stored.

const PushSchema = z.object({
  endpoint:    z.string().url("Must be a valid HTTPS URL"),
  auth_header: z.string().optional(),  // e.g. "DD-API-KEY: abc123" or "Authorization: Bearer xyz"
  format:      z.enum(["json_single", "json_array", "cef_syslog"]).default("json_array"),
  limit:       z.number().int().min(1).max(100).default(10),
});

router.post("/push", requireAdmin, async (req, res) => {
  const parsed = PushSchema.safeParse(req.body);
  if (!parsed.success) {
    return res.status(400).json({ error: "Invalid request", issues: parsed.error.issues });
  }

  const { endpoint, auth_header, format, limit } = parsed.data;

  // Only allow HTTPS
  if (!endpoint.startsWith("https://")) {
    return res.status(400).json({ error: "Endpoint must use HTTPS" });
  }

  try {
    const rows = await db
      .select()
      .from(auditLogsTable)
      .orderBy(desc(auditLogsTable.createdAt))
      .limit(limit);

    const events = rows.map(makeSiemEvent);

    // Build headers
    const headers: Record<string, string> = { "Content-Type": "application/json" };
    if (auth_header) {
      const colonIdx = auth_header.indexOf(":");
      if (colonIdx > 0) {
        headers[auth_header.slice(0, colonIdx).trim()] = auth_header.slice(colonIdx + 1).trim();
      }
    }

    // Build body
    let body: string;
    if (format === "json_array") {
      body = JSON.stringify(events);
    } else if (format === "json_single") {
      body = JSON.stringify(events[0] ?? {});
    } else {
      // cef_syslog: one CEF line per event, newline-delimited
      body = events.map(e => e.cef_string).join("\n");
      headers["Content-Type"] = "text/plain";
    }

    const pushRes = await fetch(endpoint, { method: "POST", headers, body });

    return res.json({
      success: pushRes.ok,
      status:  pushRes.status,
      events_sent: events.length,
      endpoint,
      format,
      note: pushRes.ok
        ? `${events.length} event(s) delivered to ${endpoint} (HTTP ${pushRes.status})`
        : `Delivery failed — HTTP ${pushRes.status}. Check your endpoint URL and auth credentials.`,
    });
  } catch (err: any) {
    console.error("[siem] push error:", err);
    return res.status(502).json({
      error: "push_failed",
      detail: err?.message ?? "Network error reaching SIEM endpoint",
    });
  }
});

export default router;
