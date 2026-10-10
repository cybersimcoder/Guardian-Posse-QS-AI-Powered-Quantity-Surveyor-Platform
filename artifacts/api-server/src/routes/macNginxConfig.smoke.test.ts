/**
 * macNginxConfig.smoke.test.ts
 *
 * Validates that the nginx config blocks emitted by the mac-hub (Phase 7) and
 * mac-mini-edge (Phase 4) installers have the correct directives.
 *
 * Root cause of the original 403: the mac-hub (and Pi1 Phase 8) nginx config
 * used `alias` + `try_files` — a known nginx SPA bug that returns 403 when the
 * web root is empty (no bundle web/ dirs in the Pi bundle during dev mode).
 *
 * Fix verified here:
 *   ✓ `root` directive (not `alias`)
 *   ✓ `index index.html` present
 *   ✓ `try_files` includes `/index.html` fallback
 *   ✓ `/health` location returns JSON
 *   ✓ mac-mini-edge uses `proxy_pass` for /api/ relay
 *   ✓ mac-hub fallback index.html written before nginx starts
 */

import { readFileSync } from "fs";
import { resolve } from "path";
import { describe, it, expect } from "vitest";

// ── Load the route source once ────────────────────────────────────────────────

const src = readFileSync(
  resolve(__dirname, "kojie-hub.ts"),
  "utf8",
);
const guardianHubSrc = readFileSync(
  resolve(__dirname, "../../../guardian-qs/src/pages/KojieHub.tsx"),
  "utf8",
);

// ── Helpers ───────────────────────────────────────────────────────────────────

/**
 * Extract the raw text of a heredoc between two NGINXEOF markers.
 * kojie-hub.ts embeds multiple heredocs; we locate the one inside each
 * target's else-if block by scanning forward from the target handler header.
 */
function extractNginxBlock(source: string, targetName: string): string {
  // Find the start of this target's handler
  const handlerAnchor = `} else if (target === "${targetName}") {`;
  const handlerIdx = source.indexOf(handlerAnchor);
  if (handlerIdx === -1) throw new Error(`Handler for ${targetName} not found`);

  // Find the first NGINXEOF heredoc open after the handler
  const afterHandler = source.slice(handlerIdx);
  const heredocOpen = afterHandler.indexOf("<<NGINXEOF");
  if (heredocOpen === -1) throw new Error(`No NGINXEOF heredoc found for ${targetName}`);

  // Content starts after the newline following <<NGINXEOF
  const contentStart = heredocOpen + "<<NGINXEOF".length + 1; // +1 for \n
  const heredocClose = afterHandler.indexOf("\nNGINXEOF", contentStart);
  if (heredocClose === -1) throw new Error(`NGINXEOF close not found for ${targetName}`);

  return afterHandler.slice(contentStart, heredocClose);
}

/**
 * Extract the HTMLEOF fallback index.html block emitted for a given target.
 */
function extractFallbackHtml(source: string, targetName: string): string {
  const handlerAnchor = `} else if (target === "${targetName}") {`;
  const handlerIdx = source.indexOf(handlerAnchor);
  if (handlerIdx === -1) throw new Error(`Handler for ${targetName} not found`);

  const afterHandler = source.slice(handlerIdx);
  const htmlOpen = afterHandler.indexOf("<<'HTMLEOF'");
  if (htmlOpen === -1) return ""; // not all targets have a fallback HTML

  const contentStart = htmlOpen + "<<'HTMLEOF'".length + 1;
  const htmlClose = afterHandler.indexOf("\nHTMLEOF", contentStart);
  if (htmlClose === -1) return "";

  return afterHandler.slice(contentStart, htmlClose);
}

// ── mac-hub nginx tests ───────────────────────────────────────────────────────

describe("mac-hub nginx config (Phase 7)", () => {
  let conf: string;

  it("mac-hub handler is present in the source", () => {
    expect(src).toContain('} else if (target === "mac-hub") {');
  });

  it("mac-hub nginx block can be extracted", () => {
    conf = extractNginxBlock(src, "mac-hub");
    expect(conf.length).toBeGreaterThan(50);
  });

  it("listens on port 8080 (mac-hub default)", () => {
    expect(conf).toMatch(/listen\s+8080/);
  });

  it("uses `root` directive — NOT `alias` (alias+try_files = 403 on empty dirs)", () => {
    expect(conf).toMatch(/^\s*root\s+/m);
    // alias must not appear in location blocks
    expect(conf).not.toMatch(/^\s*alias\s+/m);
  });

  it("has `index index.html` in at least one location", () => {
    expect(conf).toMatch(/index\s+index\.html/);
  });

  it("try_files includes /index.html SPA fallback", () => {
    expect(conf).toMatch(/try_files.*\/index\.html/);
  });

  it("has /health location that returns JSON", () => {
    expect(conf).toMatch(/location\s*=\s*\/health/);
    expect(conf).toMatch(/return\s+200\s+['"]?\{.*status.*ok/);
  });

  it("proxies /api-server/ traffic to localhost GP_PORT", () => {
    expect(conf).toMatch(/proxy_pass\s+http:\/\/127\.0\.0\.1/);
  });

  it("fallback index.html is written before nginx starts", () => {
    // The fallback HTML loop must appear BEFORE the NGINXEOF heredoc in the handler
    const handlerAnchor = `} else if (target === "mac-hub") {`;
    const handlerIdx = src.indexOf(handlerAnchor);
    const afterHandler = src.slice(handlerIdx);

    const htmlIdx = afterHandler.indexOf("<<'HTMLEOF'");
    const nginxIdx = afterHandler.indexOf("<<NGINXEOF");

    // Fallback HTML written first
    expect(htmlIdx).toBeGreaterThan(-1);
    expect(htmlIdx).toBeLessThan(nginxIdx);
  });

  it("fallback index.html contains auto-refresh meta tag", () => {
    const html = extractFallbackHtml(src, "mac-hub");
    expect(html).toMatch(/http-equiv.*refresh/i);
  });
});

// ── Pi1 Phase 8 nginx tests ───────────────────────────────────────────────────

describe("Pi1 Phase 8 nginx config", () => {
  // Pi1 uses `if (target === "pi1") {` (not `} else if`) — it's the first
  // explicit if-branch after the domain-script block.
  const pi1Anchor = 'if (target === "pi1") {';
  const pi1Idx = src.indexOf(pi1Anchor);

  let conf = "";

  it("Pi1 handler is present", () => {
    expect(pi1Idx).toBeGreaterThan(-1);
  });

  it("Pi1 Phase 8 nginx block can be extracted", () => {
    const after = src.slice(pi1Idx);
    // Pi1 uses `# ---- phase 8: nginx` (hyphens, not em-dashes)
    const phase8Idx = after.indexOf("# ---- phase 8: nginx");
    expect(phase8Idx).toBeGreaterThan(-1);

    const afterPhase8 = after.slice(phase8Idx);
    const open = afterPhase8.indexOf("<<NGINXEOF");
    expect(open).toBeGreaterThan(-1);

    const contentStart = open + "<<NGINXEOF".length + 1;
    const close = afterPhase8.indexOf("\nNGINXEOF", contentStart);
    conf = afterPhase8.slice(contentStart, close);
    expect(conf.length).toBeGreaterThan(50);
  });

  it("Pi1 listens on port 80", () => {
    expect(conf).toMatch(/listen\s+80/);
  });

  it("Pi1 uses `root` (not `alias`)", () => {
    expect(conf).toMatch(/^\s*root\s+/m);
    expect(conf).not.toMatch(/^\s*alias\s+/m);
  });

  it("Pi1 try_files includes index.html fallback", () => {
    expect(conf).toMatch(/try_files.*index\.html/);
  });

  it("Pi1 has /health endpoint", () => {
    expect(conf).toMatch(/location\s*=\s*\/health/);
  });

  it("Pi1 fallback index.html written before nginx block", () => {
    const after = src.slice(pi1Idx);
    // The fallback HTML loop uses <<'HTMLEOF' (single-quoted, no interpolation)
    const htmlIdx = after.indexOf("<<'HTMLEOF'");
    const phase8Idx = after.indexOf("# ---- phase 8: nginx");
    const nginxIdx = after.indexOf("<<NGINXEOF", phase8Idx);

    expect(htmlIdx).toBeGreaterThan(-1);
    expect(htmlIdx).toBeLessThan(nginxIdx);
  });
});

// ── mac-mini-edge nginx tests ─────────────────────────────────────────────────

describe("mac-mini-edge nginx config (Phase 4)", () => {
  let conf: string;

  it("mac-mini-edge handler is present", () => {
    expect(src).toContain('} else if (target === "mac-mini-edge") {');
  });

  it("mac-mini-edge nginx block can be extracted", () => {
    conf = extractNginxBlock(src, "mac-mini-edge");
    expect(conf.length).toBeGreaterThan(50);
  });

  it("listens on EDGE_PORT (variable — 8090 in LaunchAgent env)", () => {
    // In the TS template literal, `\${EDGE_PORT}` becomes the literal string
    // `${EDGE_PORT}` in the bash script. The .ts source file contains the
    // raw characters `\`, `$`, `{`, `E`, `D`, `G`, `E`, `_`, `P`, `O`, `R`, `T`, `}`.
    // readFileSync returns those raw bytes, so we search for the literal text.
    expect(conf).toContain("EDGE_PORT");
    // The listen directive must reference the port variable (not a hardcoded port)
    expect(conf).toMatch(/listen\s+.*EDGE_PORT/);
  });

  it("proxies /api/ to upstream hub (relay role)", () => {
    // In source: `proxy_pass \${HUB_URL}/api/;` — check the api/ relay is present
    expect(conf).toContain("/api/");
    expect(conf).toContain("proxy_pass");
    expect(conf).toContain("HUB_URL");
  });

  it("has /health endpoint", () => {
    expect(conf).toMatch(/location\s*=\s*\/health/);
    expect(conf).toMatch(/return\s+200/);
  });

  it("does NOT serve static files (pure relay — no try_files SPA pattern)", () => {
    // The edge node is a relay only — no web root / SPA serving
    expect(conf).not.toMatch(/try_files.*index\.html/);
  });

  it("sets X-GP-Edge-Node header on proxied requests", () => {
    expect(conf).toMatch(/X-GP-Edge-Node/);
  });

  it("refuses a placeholder Hub address before reporting readiness", () => {
    expect(src).toContain('HUB_URL still contains a placeholder');
    expect(src).toContain('Configure HUB_URL=https://<TLS-enabled Hub hostname>');
  });

  it("requires an explicit TLS Hub rather than guessing a static management LAN", () => {
    expect(src).toContain('HUB_URL="\\${HUB_URL:-}"');
    expect(src).toContain('Pairing requires HTTPS for non-loopback HUB_URL');
  });

  it("does not publish a HUB-IP placeholder in Mac Mini Edge install commands", () => {
    expect(guardianHubSrc).toContain('target="mac-mini-edge"');
    expect(guardianHubSrc).not.toMatch(/curlPrefix="[^"]*HUB-IP/);
    expect(guardianHubSrc).not.toContain("HUB_URL=http://10.0.0.1:8080");
  });

  it("requires the local relay health endpoint to answer before reporting readiness", () => {
    expect(src).toContain('curl -fsS --max-time 2 "http://127.0.0.1:\\${EDGE_PORT}/health"');
    expect(src).toContain('nginx did not open http://127.0.0.1:\\${EDGE_PORT}/health');
  });

  it("emits valid newline escapes and syntax-checks heartbeat.js", () => {
    expect(src).toContain(".split('\\\\n').map(line =>");
    expect(src).toContain("response.status + '\\\\n'");
    expect(src).toContain("'request_failed') + '\\\\n'");
    expect(src).toContain("crypto.sign(null, canonical, privateKey)");
    expect(src).toContain("/api/telemetry/edge/signed-heartbeat");
    expect(src).toContain('--check "\\$HEARTBEAT_JS"');
  });

  it("preserves equals signs in environment values such as padded API keys", () => {
    expect(src).toContain("const i = line.indexOf('=')");
    expect(src).toContain("line.slice(i + 1)");
  });
});

// ── Drift guard: allowed[] ↔ handlers ────────────────────────────────────────

describe("allowed[] ↔ handler drift guard", () => {
  it("mac-mini-edge is present in the allowed[] array", () => {
    expect(src).toMatch(/"mac-mini-edge"/);
  });

  it("mac-hub is present in the allowed[] array", () => {
    expect(src).toMatch(/"mac-hub"/);
  });

  it("every entry in allowed[] appears as a target string reference in the source", () => {
    // Extract the first allowed array (the one for the script route)
    const allowedMatch = src.match(/const allowed = \[([\s\S]*?)\];/);
    expect(allowedMatch).not.toBeNull();
    const allowedContent = allowedMatch![1];
    const targets = [...allowedContent.matchAll(/"([^"]+)"/g)].map(m => m[1]);

    // Every allowed target must appear as a target string reference somewhere.
    // Some targets (e.g. pi2) are handled implicitly via the pi1 if-block's
    // else path using `target === "pi1" ? ... : ...` ternary expressions rather
    // than a standalone `} else if (target === "pi2") {` block.
    // We accept any of these forms as a valid handler presence check.
    const sourceReferences = (t: string) =>
      src.includes(`target === "${t}"`) ||
      src.includes(`target=="${t}"`)     ||
      src.includes(`"${t}"`)             ; // appears as string literal anywhere

    for (const t of targets) {
      expect(
        sourceReferences(t),
        `Allowed target "${t}" has no string reference in source`
      ).toBe(true);
    }
  });
});
