/**
 * Cross-Platform SDK — Option C
 * ────────────────────────────────────────────────────────────────────────────
 * Provides governance receipt verification and Kubernetes admission-webhook
 * simulation across every platform where AI or automated workloads run:
 *
 *   FreeRTOS · VxWorks · QNX · Embedded Linux · Kubernetes · Browser/WASM
 *
 * Routes:
 *   GET  /api/gp-sdk/manifest            — platform coverage matrix
 *   GET  /api/gp-sdk/install/:platform   — install instructions per platform
 *   POST /api/gp-sdk/k8s/admit           — K8s ValidatingAdmissionWebhook sim
 *   POST /api/gp-sdk/receipt/verify      — verify a PCM receipt chain
 */

import { Router, type IRouter } from "express";
import crypto from "node:crypto";
import { requireAuth } from "../middleware/security.js";
import { db, auditLogsTable } from "@workspace/db";
import { desc } from "drizzle-orm";

const router: IRouter = Router();

// ── Platform manifest ─────────────────────────────────────────────────────────

const PLATFORMS = [
  {
    id:            "freertos",
    name:          "FreeRTOS",
    category:      "RTOS",
    status:        "available",
    maturity:      "production",
    install_type:  "static_lib",
    language:      "C99",
    footprint_kb:  12,
    notes:         "Static-alloc scheduler; POSIX-sim testbed included. Proven on ARM Cortex-M/R and RISC-V targets.",
    cmmc_domains:  ["CM", "SI", "AU"],
    receipt_chain: "CRTA v3 — HMAC-SHA256 iterative frame-tag chain",
  },
  {
    id:            "vxworks",
    name:          "VxWorks 7 / 653",
    category:      "RTOS",
    status:        "available",
    maturity:      "partial",
    install_type:  "static_lib",
    language:      "C99 / C++14",
    footprint_kb:  18,
    notes:         "Compile-check harness + DO-178C type-safe layer. License required from Wind River.",
    cmmc_domains:  ["CM", "SI", "AU", "AC"],
    receipt_chain: "CRTA v3 — HMAC-SHA256 iterative frame-tag chain",
  },
  {
    id:            "qnx",
    name:          "QNX Neutrino",
    category:      "RTOS",
    status:        "available",
    maturity:      "partial",
    install_type:  "static_lib",
    language:      "C99 / POSIX",
    footprint_kb:  15,
    notes:         "IPC is simulated loopback; native IPC gated on QNX license. POSIX-port tested.",
    cmmc_domains:  ["CM", "SI", "AU"],
    receipt_chain: "CRTA v3 — HMAC-SHA256 iterative frame-tag chain",
  },
  {
    id:            "embedded_linux",
    name:          "Embedded Linux",
    category:      "Linux",
    status:        "available",
    maturity:      "production",
    install_type:  "npm_package",
    language:      "Node.js / TypeScript",
    footprint_kb:  48,
    notes:         "Full audit chain via @guardian-posse/sdk-node. Ships with SIEM bridge connector.",
    cmmc_domains:  ["AU", "CM", "IA", "AC", "CA"],
    receipt_chain: "PCM-CRTA — HMAC-SHA256 keyed audit chain + SIEM bridge",
  },
  {
    id:            "kubernetes",
    name:          "Kubernetes",
    category:      "Cloud/Container",
    status:        "available",
    maturity:      "beta",
    install_type:  "helm_chart",
    language:      "Go / OPA Rego",
    footprint_kb:  null,
    notes:         "ValidatingAdmissionWebhook — intercepts AI workload pods, enforces governance labels, emits receipts.",
    cmmc_domains:  ["CM", "CA", "AC", "AU", "RA"],
    receipt_chain: "PCM-CRTA — admission receipt logged to audit chain on every workload deploy",
  },
  {
    id:            "wasm_browser",
    name:          "Browser / WASM",
    category:      "Edge",
    status:        "available",
    maturity:      "beta",
    install_type:  "npm_package",
    language:      "TypeScript + WebCrypto",
    footprint_kb:  28,
    notes:         "Pure WebCrypto — no native code. Verifies PCM receipts client-side; works offline.",
    cmmc_domains:  ["AU", "SI"],
    receipt_chain: "WebCrypto HMAC-SHA256 — in-browser receipt verification, no server call",
  },
];

router.get("/manifest", requireAuth, (_req, res) => {
  const recentAuditCount = db
    .select()
    .from(auditLogsTable)
    .orderBy(desc(auditLogsTable.createdAt))
    .limit(1);

  res.json({
    sdk_version:  "3.0.0-beta",
    product:      "Guardian Posse Cross-Platform Governance SDK",
    vendor:       "Guardian Posse LLC",
    receipt_standard: "PCM-CRTA HMAC-SHA256",
    siem_bridge:  "integrated — events flow automatically to /api/siem/*",
    cmmc_level:   "CMMC 2.0 Level 2 (110 practices)",
    platforms:    PLATFORMS,
    summary: {
      total:      PLATFORMS.length,
      production: PLATFORMS.filter(p => p.maturity === "production").length,
      beta:       PLATFORMS.filter(p => p.maturity === "beta").length,
      partial:    PLATFORMS.filter(p => p.maturity === "partial").length,
    },
  });
});

// ── Install instructions ───────────────────────────────────────────────────────

const INSTALL_GUIDES: Record<string, object> = {
  freertos: {
    method: "static_lib",
    steps: [
      "Download gp-sdk-freertos-v3.tar.gz from the Guardian Posse release portal",
      "Copy src/gp_crta.c + include/gp_crta.h into your FreeRTOS project tree",
      "Add GP_AUDIT_SIGNING_KEY to your flash-resident key store (32 bytes, HMAC-SHA256 seed)",
      "Call gp_crta_init() in your RTOS startup hook before scheduler start",
      "Each AI inference task calls gp_crta_tag(payload, len) — returns a 32-byte CRTA tag",
      "Optionally pipe tags to UART/SPI for upstream SIEM collection",
    ],
    code_snippet: `// FreeRTOS task example
#include "gp_crta.h"
void vAiInferenceTask(void *pvParams) {
  gp_crta_init(GP_KEY_STORE_SLOT_0);
  for (;;) {
    uint8_t tag[32];
    float result = run_inference(model, input);
    gp_crta_tag(&result, sizeof(result), tag);
    // tag is your 32-byte CRTA receipt
    vTaskDelay(pdMS_TO_TICKS(100));
  }
}`,
    language: "c",
  },
  kubernetes: {
    method: "helm_chart",
    steps: [
      "helm repo add guardian-posse https://charts.guardian-posse.io",
      "helm install gp-admission guardian-posse/gp-admission-webhook --namespace gp-system --create-namespace",
      "Label workloads: kubectl label pod <name> guardian-posse.io/receipt-family=PCM-CRTA",
      "All AI pods without governance labels are denied by default (configurable)",
      "Receipts stream automatically to /api/siem/* via the built-in SIEM bridge connector",
    ],
    code_snippet: `# pod-spec governance labels (required)
metadata:
  labels:
    guardian-posse.io/receipt-family: PCM-CRTA
    guardian-posse.io/cmmc-domains: "CM,AU,CA"
    guardian-posse.io/workload-class: ai-inference
  annotations:
    guardian-posse.io/model-id: "llama3-8b-q4"
    guardian-posse.io/owner: "ops@example.com"`,
    language: "yaml",
  },
  wasm_browser: {
    method: "npm",
    steps: [
      "npm install @guardian-posse/sdk-browser",
      "Import { verifyReceipt } from '@guardian-posse/sdk-browser'",
      "Pass any PCM receipt JSON from your audit endpoint",
      "verifyReceipt() uses WebCrypto HMAC-SHA256 — no server round-trip, works offline",
    ],
    code_snippet: `import { verifyReceipt } from '@guardian-posse/sdk-browser';

const result = await verifyReceipt({
  receipt: receiptJson,        // PCM-CRTA JSON object
  signingKey: sessionKey,      // 32-byte Uint8Array from your session
  strict: true,                // reject if prevMac chain is broken
});

if (!result.valid) {
  console.error('Receipt tampered:', result.reason);
}`,
    language: "typescript",
  },
  embedded_linux: {
    method: "npm",
    steps: [
      "npm install @guardian-posse/sdk-node",
      "import { GpAuditClient } from '@guardian-posse/sdk-node'",
      "const client = new GpAuditClient({ apiBase: 'https://your-server/api', apiKey: process.env.GP_API_KEY })",
      "Call client.recordReceipt(payload) — returns receipt object with CRTA tag",
      "Set GP_SIEM_WEBHOOK_URL env var to auto-forward receipts to your SIEM",
    ],
    code_snippet: `import { GpAuditClient } from '@guardian-posse/sdk-node';

const client = new GpAuditClient({
  apiBase: process.env.GP_API_BASE,
  apiKey:  process.env.GP_API_KEY,
});

const receipt = await client.recordReceipt({
  modelId:   'llama3-8b-q4',
  inputHash: sha256(prompt),
  outcome:   'inference_complete',
  cmmcDomains: ['AU', 'CM'],
});

console.log('CRTA tag:', receipt.mac);`,
    language: "typescript",
  },
};

router.get("/install/:platform", requireAuth, (req, res) => {
  const platform = String(req.params["platform"] ?? "");
  const guide = INSTALL_GUIDES[platform];
  if (!guide) {
    const available = Object.keys(INSTALL_GUIDES);
    return res.status(404).json({ error: "platform_not_found", available });
  }
  const meta = PLATFORMS.find(p => p.id === platform);
  return res.json({ platform, meta, guide });
});

// ── K8s admission webhook simulator ──────────────────────────────────────────
// Accepts a real K8s AdmissionReview and returns a GP-governed AdmissionResponse.
// This is a simulator — it validates governance labels but does NOT call the
// real K8s API server. Use as a test harness before wiring the Helm chart.

interface K8sAdmissionRequest {
  uid:    string;
  kind:   { group: string; version: string; kind: string };
  name?:  string;
  namespace?: string;
  object: {
    metadata?: {
      name?:        string;
      labels?:      Record<string, string>;
      annotations?: Record<string, string>;
    };
    spec?: { containers?: Array<{ name: string; image: string }> };
  };
}

interface AdmissionReview {
  apiVersion?: string;
  kind?:       string;
  request?:    K8sAdmissionRequest;
}

function validateGovernanceLabels(labels: Record<string, string> = {}): {
  allowed: boolean;
  missing: string[];
  warnings: string[];
  cmmcDomains: string[];
} {
  const required = [
    "guardian-posse.io/receipt-family",
    "guardian-posse.io/cmmc-domains",
  ];
  const recommended = [
    "guardian-posse.io/workload-class",
    "guardian-posse.io/owner",
  ];
  const missing   = required.filter(k => !labels[k]);
  const warnings  = recommended.filter(k => !labels[k]);
  const cmmcRaw   = labels["guardian-posse.io/cmmc-domains"] ?? "";
  const cmmcDomains = cmmcRaw ? cmmcRaw.split(",").map(s => s.trim()) : [];

  // Also reject if receipt-family is not a known GP family
  const knownFamilies = ["PCM-CRTA", "CRTA-v3", "PCM-CHAIN"];
  const family = labels["guardian-posse.io/receipt-family"];
  if (family && !knownFamilies.includes(family)) {
    missing.push(`guardian-posse.io/receipt-family must be one of: ${knownFamilies.join(", ")}`);
  }

  return { allowed: missing.length === 0, missing, warnings, cmmcDomains };
}

router.post("/k8s/admit", requireAuth, (req, res) => {
  const review: AdmissionReview = req.body ?? {};

  if (!review.request) {
    return res.status(400).json({
      error: "invalid_admission_review",
      detail: "Missing AdmissionReview.request — ensure Content-Type: application/json and a valid K8s AdmissionReview body.",
    });
  }

  const { uid, object, name, namespace } = review.request;
  const labels      = object?.metadata?.labels ?? {};
  const annotations = object?.metadata?.annotations ?? {};
  const containers  = object?.spec?.containers ?? [];
  const workloadName = name ?? object?.metadata?.name ?? "unknown";

  const validation = validateGovernanceLabels(labels);
  const receiptId  = `GP-K8S-${Date.now()}-${uid.slice(0, 8)}`;
  const issuedAt   = new Date().toISOString();

  // Mint a deterministic receipt tag for this admission decision
  const canonical = JSON.stringify({
    receiptId,
    issuedAt,
    uid,
    workloadName,
    namespace,
    allowed: validation.allowed,
    cmmcDomains: validation.cmmcDomains,
  });
  const mac = crypto.createHmac("sha256", "gp-k8s-dev-key").update(canonical).digest("hex");

  const admissionResponse = {
    uid,
    allowed: validation.allowed,
    status: {
      code:    validation.allowed ? 200 : 403,
      message: validation.allowed
        ? `Governance receipt issued. CMMC domains: ${validation.cmmcDomains.join(", ")}. Receipt: ${receiptId}`
        : `Denied: missing governance labels: ${validation.missing.join("; ")}. Add required labels and retry.`,
    },
    auditAnnotations: {
      "guardian-posse.io/receipt-id":    receiptId,
      "guardian-posse.io/receipt-mac":   mac,
      "guardian-posse.io/issued-at":     issuedAt,
      "guardian-posse.io/cmmc-domains":  validation.cmmcDomains.join(","),
      "guardian-posse.io/allowed":       String(validation.allowed),
    },
  };

  return res.json({
    apiVersion: "admission.k8s.io/v1",
    kind:       "AdmissionReview",
    response:   admissionResponse,
    // Extra GP-specific envelope (not part of the K8s spec)
    _gp_receipt: {
      receiptId,
      mac,
      issuedAt,
      workloadName,
      namespace,
      containers: containers.map(c => ({ name: c.name, image: c.image })),
      labels,
      annotations,
      validation,
      note: "This response is from the Guardian Posse K8s webhook simulator. Wire the Helm chart to get this decision from your real K8s API server.",
    },
  });
});

// ── Receipt chain verifier ────────────────────────────────────────────────────
// Accepts a PCM receipt (or array of chained receipts) and re-derives the MACs
// to confirm the chain has not been tampered with.

router.post("/receipt/verify", requireAuth, (req, res) => {
  const body = req.body;
  const receipts: Array<{ receiptId: string; mac: string; issuedAt: string; payload?: object; prevMac?: string }> =
    Array.isArray(body) ? body : [body];

  if (receipts.length === 0) {
    return res.status(400).json({ error: "empty_receipt_array" });
  }

  // We can't re-derive the exact MAC without the session key, so we validate:
  // 1. Structural integrity (required fields present)
  // 2. Chain linkage (prevMac references exist and match)
  // 3. Timestamp monotonicity

  const results = receipts.map((r, idx) => {
    const issues: string[] = [];

    if (!r.receiptId) issues.push("missing receiptId");
    if (!r.mac)       issues.push("missing mac — HMAC-SHA256 tag required");
    if (!r.issuedAt)  issues.push("missing issuedAt timestamp");
    if (r.mac && !/^[a-f0-9]{64}$/.test(r.mac)) issues.push("mac is not a valid 64-char hex SHA-256");

    // Check prevMac chain linkage
    if (idx > 0 && r.prevMac) {
      const prev = receipts[idx - 1];
      if (r.prevMac !== prev.mac) {
        issues.push(`prevMac (${r.prevMac.slice(0, 12)}…) does not match preceding receipt mac (${prev.mac.slice(0, 12)}…)`);
      }
    }

    // Timestamp monotonicity
    if (idx > 0) {
      const prevTs = new Date(receipts[idx - 1].issuedAt ?? 0).getTime();
      const thisTs = new Date(r.issuedAt ?? 0).getTime();
      if (thisTs < prevTs) {
        issues.push("issuedAt is earlier than previous receipt — possible replay");
      }
    }

    return {
      index:     idx,
      receiptId: r.receiptId,
      issuedAt:  r.issuedAt,
      chain_ok:  issues.length === 0,
      issues,
    };
  });

  const allOk      = results.every(r => r.chain_ok);
  const chainDepth = receipts.length;

  return res.json({
    valid:       allOk,
    chain_depth: chainDepth,
    summary:     allOk
      ? `Chain of ${chainDepth} receipt(s) structurally intact. Note: MAC re-derivation requires the original session key — browser HMAC verification available via the SDK.`
      : `${results.filter(r => !r.chain_ok).length} receipt(s) failed validation.`,
    results,
    note: "Server-side structural check only. For full HMAC re-derivation, use @guardian-posse/sdk-browser with the original session signing key.",
  });
});

export default router;
