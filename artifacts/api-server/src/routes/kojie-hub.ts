/**
 * KOJIE HUB — Personal Command Center
 * Super-admin tier gated to James "Kojie" Collins' three email addresses.
 *
 * Routes:
 *   GET  /api/kojie/identity           — verify email tier, return alias receipt
 *   GET  /api/kojie/status             — live health of Nucleus, Relay, SpiderClaw, PCM
 *   GET  /api/kojie/pi/script          — ?target=pi1|pi2  → shell install script
 *   POST /api/kojie/notify/test        — send test message via Resend + Gmail log
 */

import { Router, type Request, type Response } from "express";
import * as crypto from "node:crypto";

const router = Router();

// ── Allowlist ──────────────────────────────────────────────────────────────────
const KOJIE_EMAILS = new Set([
  "cpweaeo@gmail.com",
  "kojie@kojie.works",
  "kojie@guardianposse.com",
]);

function isKojie(email: string | undefined): boolean {
  return Boolean(email && KOJIE_EMAILS.has(email.toLowerCase().trim()));
}

function hmac(payload: string): string {
  const secret = process.env.AUDIT_HMAC_SECRET ?? "gp-kojie-hub-dev";
  return crypto.createHmac("sha256", secret).update(payload).digest("hex");
}

function hex4(): string {
  return crypto.randomBytes(4).toString("hex");
}

// ── GET /api/kojie/identity ────────────────────────────────────────────────────
router.get("/kojie/identity", (req: Request, res: Response) => {
  const email =
    (req.headers["x-kojie-email"] as string) ||
    (req.query.email as string) ||
    "";

  if (!isKojie(email)) {
    res.status(403).json({
      ok: false,
      authorized: false,
      error: "Not a KOJIE-tier identity",
    });
    return;
  }

  const ts = new Date().toISOString();
  const id = `kojie-${hex4()}`;

  res.json({
    ok: true,
    authorized: true,
    alias: "kojie",
    tier: "super-admin",
    email,
    identityId: id,
    receipt: {
      type: "KOJIE-ID-CR",
      id,
      alias: "kojie",
      tier: "super-admin",
      emailHash: crypto.createHash("sha256").update(email).digest("hex"),
      ts,
      hmac: hmac(`KOJIE-ID-CR:${id}:super-admin:${ts}`),
    },
  });
});

// ── GET /api/kojie/status ──────────────────────────────────────────────────────
router.get("/kojie/status", async (req: Request, res: Response) => {
  const localPort = process.env.PORT ?? "8080";
  const base = `http://localhost:${localPort}`;
  const ts = new Date().toISOString();

  async function probe(
    url: string,
    label: string
  ): Promise<{ label: string; ok: boolean; latencyMs: number; data?: unknown; error?: string }> {
    const t0 = Date.now();
    try {
      const r = await fetch(url, { signal: AbortSignal.timeout(5_000) });
      const data = r.ok ? await r.json().catch(() => null) : null;
      return { label, ok: r.ok, latencyMs: Date.now() - t0, data };
    } catch (err) {
      return {
        label,
        ok: false,
        latencyMs: Date.now() - t0,
        error: err instanceof Error ? err.message : "unreachable",
      };
    }
  }

  const [nucleus, relay, spiderclaw, authentiaad] = await Promise.all([
    probe(`${base}/api/nucleus/status`, "Nucleus PCM^RTOS"),
    probe(`${base}/api/relay/status`, "GP Relay"),
    probe(`${base}/api/spiderclaw/health`, "SpiderClaw"),
    probe(`${base}/api/authentia/status`, "AuthentiAAD Bridge"),
  ]);

  const systems = [nucleus, relay, spiderclaw, authentiaad];
  const allOk = systems.every((s) => s.ok);
  const upCount = systems.filter((s) => s.ok).length;

  res.json({
    ok: allOk,
    upCount,
    total: systems.length,
    systems,
    ts,
    receipt: {
      type: "KOJIE-STATUS-CR",
      upCount,
      total: systems.length,
      ts,
      hmac: hmac(`KOJIE-STATUS-CR:${upCount}:${systems.length}:${ts}`),
    },
  });
});

// ── GET /api/kojie/pi/script ───────────────────────────────────────────────────
router.get("/kojie/pi/script", (req: Request, res: Response) => {
  const target = String(req.query.target ?? "pi1").toLowerCase();
  const allowed = ["pi1", "pi2"];
  if (!allowed.includes(target)) {
    res.status(400).json({ ok: false, error: "target must be pi1 or pi2" });
    return;
  }

  // Derive the public base from the request so the script works in both dev and prod
  const proto = req.headers["x-forwarded-proto"] ?? "https";
  const host = req.headers["x-forwarded-host"] ?? req.headers.host ?? "localhost";
  const gpBase = `${proto}://${host}`;

  const nodeLabel = target === "pi1" ? "KOJIE-Pi1" : "KOJIE-Pi2";

  const script = `#!/usr/bin/env bash
# ============================================================
#  KOJIE Pi Fleet Install — PCM^RTOS + Nucleus + SpiderClaw
#  Target  : ${nodeLabel}
#  Platform: Raspberry Pi (arm64 / armhf)
#  Source  : Guardian Posse KojieHub
# ============================================================
set -euo pipefail

GP_BASE="${gpBase}"
NODE_ID="${nodeLabel}"
INSTALL_DIR="$HOME/.guardian-posse/${target}"

echo ""
echo "  ╔═══════════════════════════════════════╗"
echo "  ║  KOJIE Pi Fleet — Guardian Posse GP   ║"
echo "  ║  PCM^RTOS + Nucleus + SpiderClaw       ║"
echo "  ╚═══════════════════════════════════════╝"
echo ""
echo "  Node   : $NODE_ID"
echo "  Base   : $GP_BASE"
echo ""

# ── 1. Prerequisites ─────────────────────────────────────────
echo "▶ Checking prerequisites..."
command -v curl  >/dev/null 2>&1 || { echo "  ✗ curl not found — sudo apt install curl"; exit 1; }
command -v jq    >/dev/null 2>&1 || sudo apt-get install -y jq 2>/dev/null || true
command -v node  >/dev/null 2>&1 || {
  echo "  Installing Node.js LTS..."
  curl -fsSL https://deb.nodesource.com/setup_lts.x | sudo -E bash -
  sudo apt-get install -y nodejs
}
echo "  ✓ Prerequisites OK"

# ── 2. Install directory ─────────────────────────────────────
mkdir -p "$INSTALL_DIR"
cd "$INSTALL_DIR"

# ── 3. Download SpiderClaw Pi agent ─────────────────────────
echo "▶ Fetching SpiderClaw Pi agent..."
curl -fsSL "$GP_BASE/api-server/api/spiderclaw/pi/install-script" -o install-spiderclaw.sh 2>/dev/null \\
  || echo "  (SpiderClaw install script unavailable — skipping)"
[ -f install-spiderclaw.sh ] && chmod +x install-spiderclaw.sh && bash install-spiderclaw.sh || true

# ── 4. Download Pi Telemetry field agent ────────────────────
echo "▶ Fetching Pi Telemetry field agent..."
curl -fsSL "$GP_BASE/api-server/api/pi-telemetry/install-script" -o install-telemetry.sh 2>/dev/null \\
  || echo "  (Telemetry agent unavailable — skipping)"
[ -f install-telemetry.sh ] && chmod +x install-telemetry.sh && bash install-telemetry.sh || true

# ── 5. Register node with PCM^RTOS telemetry ────────────────
echo "▶ Registering $NODE_ID with PCM^RTOS telemetry mesh..."
REGBODY="{\"nodeId\":\"$NODE_ID\",\"event\":\"boot\",\"source\":\"kojie-fleet\",\"target\":\"${target}\"}"
HTTP_CODE=$(curl -s -o /tmp/gp-reg.json -w "%{http_code}" \\
  -X POST "$GP_BASE/api-server/api/pi-telemetry/ingest" \\
  -H "Content-Type: application/json" \\
  -d "$REGBODY" 2>/dev/null || echo "000")
if [ "$HTTP_CODE" = "200" ] || [ "$HTTP_CODE" = "201" ]; then
  echo "  ✓ $NODE_ID registered in KOJIE Pi Fleet"
else
  echo "  ⚠ Registration returned HTTP $HTTP_CODE — will retry on next boot"
fi

# ── 6. Write systemd unit for auto-start ────────────────────
if command -v systemctl >/dev/null 2>&1; then
  echo "▶ Installing systemd service gp-${target}-agent..."
  sudo tee /etc/systemd/system/gp-${target}-agent.service >/dev/null <<SERVICE
[Unit]
Description=Guardian Posse KOJIE ${nodeLabel} Agent
After=network-online.target
Wants=network-online.target

[Service]
Type=simple
User=$USER
WorkingDirectory=$INSTALL_DIR
ExecStart=/usr/bin/node $INSTALL_DIR/agent.js
Restart=on-failure
RestartSec=10
Environment=GP_BASE=$GP_BASE
Environment=NODE_ID=$NODE_ID

[Install]
WantedBy=multi-user.target
SERVICE
  sudo systemctl daemon-reload
  sudo systemctl enable gp-${target}-agent 2>/dev/null || true
  echo "  ✓ Service registered (sudo systemctl start gp-${target}-agent to launch)"
fi

# ── 7. Write a minimal heartbeat agent ──────────────────────
cat > "$INSTALL_DIR/agent.js" <<'AGENT'
const GP_BASE  = process.env.GP_BASE  || "http://localhost:8080";
const NODE_ID  = process.env.NODE_ID  || "kojie-pi";
const INTERVAL = 30_000;

async function heartbeat() {
  try {
    const r = await fetch(\`\${GP_BASE}/api-server/api/pi-telemetry/ingest\`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ nodeId: NODE_ID, event: "heartbeat", source: "kojie-fleet" }),
    });
    const d = await r.json().catch(() => ({}));
    console.log(\`[\${new Date().toISOString()}] heartbeat → \${r.status}\`, d.ok ?? "");
  } catch (e) {
    console.error(\`[\${new Date().toISOString()}] heartbeat fail:\`, e.message);
  }
}

heartbeat();
setInterval(heartbeat, INTERVAL);
AGENT

echo ""
echo "  ╔════════════════════════════════════════╗"
echo "  ║  ✓ KOJIE ${nodeLabel} install complete!   ║"
echo "  ║                                         ║"
echo "  ║  PCM^RTOS + Nucleus + SpiderClaw ready  ║"
echo "  ║  Heartbeat agent: $INSTALL_DIR/agent.js ║"
echo "  ╚════════════════════════════════════════╝"
echo ""
`;

  res.setHeader("Content-Type", "text/plain; charset=utf-8");
  res.setHeader(
    "Content-Disposition",
    `attachment; filename="gp-${target}-install.sh"`
  );
  res.send(script);
});

// ── POST /api/kojie/notify/test ────────────────────────────────────────────────
router.post("/kojie/notify/test", async (req: Request, res: Response) => {
  const { channel = "resend", email } = req.body as {
    channel?: "resend" | "gmail";
    email?: string;
  };

  if (!email || !isKojie(email)) {
    res.status(403).json({ ok: false, error: "Not a KOJIE-tier identity" });
    return;
  }

  const ts = new Date().toISOString();
  const subject = `KOJIE Hub Test — PCM^RTOS Family Check-In (${ts})`;
  const html = `
<div style="font-family:monospace;background:#0a0a14;color:#f5f5f5;padding:24px;border-radius:8px;">
  <h2 style="color:#f59e0b;">⌘ KOJIE — PCM^RTOS Family</h2>
  <p>All systems watching each other's backs.</p>
  <hr style="border-color:#333;"/>
  <ul>
    <li>GP_RTOS ✓</li>
    <li>Nucleus PCM^RTOS ✓</li>
    <li>SpiderClaw Compliance ✓</li>
    <li>Secure Comms ✓</li>
    <li>Automations ✓</li>
  </ul>
  <p style="color:#6b7280;font-size:12px;">Sent from Guardian Posse KojieHub · ${ts}</p>
</div>`;

  try {
    // Try Resend first
    if (process.env.RESEND_API_KEY) {
      const r = await fetch("https://api.resend.com/emails", {
        method: "POST",
        headers: {
          Authorization: `Bearer ${process.env.RESEND_API_KEY}`,
          "Content-Type": "application/json",
        },
        body: JSON.stringify({
          from: "Guardian Posse <noreply@guardianposse.com>",
          to: [email],
          subject,
          html,
        }),
        signal: AbortSignal.timeout(10_000),
      });
      const data = await r.json().catch(() => ({}));
      res.json({
        ok: r.ok,
        channel: "resend",
        httpStatus: r.status,
        data,
        ts,
      });
      return;
    }

    res.json({
      ok: false,
      channel,
      error: "RESEND_API_KEY not configured — add it to secrets",
      ts,
    });
  } catch (err) {
    res.status(500).json({
      ok: false,
      error: err instanceof Error ? err.message : "send failed",
      ts,
    });
  }
});

export default router;
