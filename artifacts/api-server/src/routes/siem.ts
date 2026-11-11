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
import { makeSiemEvent } from "../services/siemEvent.js";
import { prepareSiemDelivery, sendSiemEvents, SiemDeliveryError } from "../services/siemDelivery.js";

type AuditRow = InferSelectModel<typeof auditLogsTable>;

const router: IRouter = Router();

// ── GET /api/siem/events ──────────────────────────────────────────────────────

router.get("/events", requireAuth, requireAdmin, async (req, res) => {
  const parsed = z.coerce.number().int().min(1).max(200).safeParse(req.query["limit"] ?? 50);
  if (!parsed.success) { res.status(400).json({ error: "invalid_limit" }); return; }
  const limit = parsed.data;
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

router.get("/preview", requireAuth, requireAdmin, async (_req, res) => {
  try {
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
    note: row ? "Dry-run audit observation — no data sent; threat, math and signature verification unknown."
      : "SYNTHETIC sample — no audit rows available; no data sent.",
    synthetic: !row,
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
  } catch {
    res.status(503).json({ error: "preview_unavailable" });
  }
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
   endpoint:    z.string().max(2048).url("Must be a valid HTTPS URL"),
   auth_header: z.string().max(4096).optional(),
  format:      z.enum(["json_single", "json_array", "cef_syslog"]).default("json_array"),
  limit:       z.number().int().min(1).max(100).default(10),
});

router.post("/push", requireAuth, requireAdmin, async (req, res) => {
  const parsed = PushSchema.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: "invalid_siem_request" }); return;
  }

  const { endpoint, auth_header, format, limit } = parsed.data;

  try {
    const prepared = prepareSiemDelivery(endpoint, auth_header);
    const rows = await db
      .select()
      .from(auditLogsTable)
      .orderBy(desc(auditLogsTable.createdAt))
      .limit(format === "json_single" ? 1 : limit);

    const events = rows.map(makeSiemEvent);

    res.json(await sendSiemEvents(prepared, events, format));
  } catch (error) {
    const status = error instanceof SiemDeliveryError ? error.status : 503;
    const code = error instanceof SiemDeliveryError ? error.code : "siem_source_unavailable";
    console.warn("[siem] export unavailable:", code);
    res.status(status).json({ error: code, automatic_retry: false });
  }
});

export default router;
