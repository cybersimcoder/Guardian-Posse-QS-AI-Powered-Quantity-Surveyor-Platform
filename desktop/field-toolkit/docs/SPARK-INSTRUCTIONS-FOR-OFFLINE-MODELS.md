# Spark Instructions for Offline Models

How to wire the Kojie Field Toolkit to a local large-language-model
endpoint (NVIDIA DGX Spark, a workstation running Ollama, or any
Ollama-compatible server) so calculators and the AI Console can use it
without sending anything to the internet.

---

## 1. What gets connected

| Component | Where it lives | What it does |
|---|---|---|
| AI Console | Toolkit sidebar → "AI Console (Spark)" | Streaming chat against the detected model |
| Spark badge | Bottom-right of Field Mode | Live status; click to pick a model |
| Local AI card | Settings page (top) | Same picker, plus endpoint + diagnostic info |
| `<SparkAssist>` panels | Embeddable in any calculator | "Generate" button → streams a narrative reply |

All four read from the same detection logic in the Electron main
process. Pick a model once and every surface uses it.

---

## 2. End-to-end setup (Spark or any Ollama host)

### Step 1 — Install / start Ollama on the AI host

On NVIDIA DGX Spark (DGX OS), Ollama is preinstalled. Otherwise:

```bash
curl -fsSL https://ollama.com/install.sh | sh
```

Start the service if it isn't already running:

```bash
ollama serve
```

By default Ollama listens on `0.0.0.0:11434`, which means the toolkit
can reach it from another machine on the same LAN. To keep it
localhost-only, set `OLLAMA_HOST=127.0.0.1:11434` before starting.

### Step 2 — Pull a model

Fast model for round-trip testing:

```bash
ollama pull llama3.1:8b
```

Production-grade model for narrative writing (recommended on Spark's
Grace-Blackwell GB10):

```bash
ollama pull llama3.1:70b
# or
ollama pull mistral-nemo:12b
```

Verify the model is registered:

```bash
curl http://localhost:11434/api/tags
```

You should see JSON listing the model.

### Step 3 — Point the toolkit at the AI host (only if not local)

If Ollama is on the **same machine** as the toolkit, you can skip this
step — the toolkit auto-discovers `127.0.0.1:11434`.

If Ollama is on a **separate Spark or workstation**, set the endpoint
environment variable before launching the toolkit:

**Windows (PowerShell):**
```powershell
$env:KOJIE_AI_ENDPOINT = "http://spark.local:11434"
& "$env:LOCALAPPDATA\Programs\Kojie Field Toolkit\Kojie Field Toolkit.exe"
```

**Windows (persistent, per user):**
```powershell
[Environment]::SetEnvironmentVariable("KOJIE_AI_ENDPOINT", "http://spark.local:11434", "User")
```

**Linux (AppImage):**
```bash
KOJIE_AI_ENDPOINT=http://spark.local:11434 ./KojieFieldToolkit-*.AppImage
```

Use the host's IP if mDNS isn't available:
`KOJIE_AI_ENDPOINT=http://192.168.1.50:11434`.

### Step 4 — Launch the toolkit and verify

1. **Open the toolkit.** The Spark badge in the bottom-right starts as
   an amber pulse ("Detecting Spark…").
2. **Wait ~1.5 seconds.** It should flip to green and show
   `Spark · llama3.1:8b` (or whichever model is first in the list).
3. **Click the badge** to confirm all your pulled models appear. Pick
   any to switch globally — the choice persists across launches.
4. **Open Settings** to see the "Local AI" card with the resolved
   endpoint and the full model list.
5. **Open AI Console** from the sidebar. Type a message → Enter →
   tokens stream into the transcript.

If the badge stays red ("AI offline"):

- Click the retry icon (small refresh) on the badge.
- Confirm `curl http://<host>:11434/api/tags` works from the toolkit
  machine — not just from the AI host itself.
- Confirm your firewall lets traffic out to port 11434 on the AI host.
- Check the toolkit's console output (visible in dev mode) for
  `[field-toolkit] no local AI endpoint detected` and what it tried.

---

## 3. Endpoint resolution order

The toolkit tries these in order, first success wins:

1. `KOJIE_AI_ENDPOINT` env var (if set)
2. `http://127.0.0.1:11434` — Ollama on the same machine
3. `http://spark.local:11434` — DGX Spark via mDNS

Detection happens once at app start. Use the badge's retry button or
the Settings page rescan to re-probe.

---

## 4. Security / procurement notes

- **The browser side of the app never talks to the AI endpoint.** All
  upstream requests originate from the Electron main process (Node
  `http` client) — auditable in `desktop/field-toolkit/src/ai.ts`
  (~150 lines, single file, no third-party deps).
- The renderer's `webRequest` filter stays locked to `127.0.0.1` —
  even if a future build accidentally added a `fetch()` to a remote
  host, it would be cancelled.
- One outbound endpoint per session, max — the one resolved at boot.
  No model downloads, no telemetry, no fallback to an internet host.
- To lock the toolkit to localhost only (disable LAN discovery), set:

  ```
  KOJIE_AI_ENDPOINT=http://127.0.0.1:11434
  ```

- Verify with Wireshark: localhost-only traffic on the toolkit's
  ephemeral port, plus (if configured) traffic to the single AI
  endpoint. Nothing else.

For a full IT-audit brief, see `resources/legal/SECURITY-BRIEF.md`
inside the installer.

---

## 5. Validating without launching Electron

A headless harness exercises the same `ai.ts` module the toolkit uses:

```bash
pnpm --filter @workspace/field-toolkit run build:main
node desktop/field-toolkit/scripts/smoke-ai.mjs
```

Expected output when no Ollama is running:

```
✓ AI status (no endpoint)        200  /__ai/status
✓ AI chat refused                 503  /__ai/chat
✓ AI Console page (SPA)           200  /ai-console
✓ Field Mode page (SPA)           200  /field-mode
✓ Downloads page (SPA)            200  /downloads
✓ Settings page (SPA)             200  /settings
✓ 6/6 checks passed
```

When Ollama IS running, `/__ai/status` returns
`{ available: true, endpoint: "...", models: [...] }` instead.

---

## 6. Recommended models by use case

| Use case | Model | Why |
|---|---|---|
| Round-trip testing | `llama3.1:8b` | Fast, ~8 GB VRAM, quick to download |
| Narrative reports (DCGL, RWP, LTR) | `llama3.1:70b` | Strong technical writing, fits on Spark GB10 |
| Snappy field assistance | `mistral-nemo:12b` | Low latency, good general reasoning |
| Code/structured-data tasks | `qwen2.5-coder:32b` | Best for parsing/transforming engineering data |
| Vision (radiographs, photos) | `llama3.2-vision:11b` | When `<SparkAssist>` adds image inputs |

Pull whichever fits your hardware and use case; the picker will list
them all.

---

## 7. Embedding `<SparkAssist>` in a calculator

Drop-in component for any guardian-qs calculator. Renders nothing in
the SaaS build (gated on `VITE_DESKTOP_OFFLINE`).

```tsx
import { SparkAssist } from "@/components/SparkAssist";

// after computing your calculator's results:
<SparkAssist
  title="Procurement-grade justification"
  systemPrompt="You are an NRC-licensed health physicist. Cite 10 CFR Part 20 where relevant. Never invent citations."
  prompt="Write a 3-paragraph justification for this DCGL determination suitable for a License Termination Report."
  inputs={{ nuclide, measuredActivity, dcgl, marginOfError, decision }}
/>
```

The `inputs` object is auto-serialized to JSON and appended to the
user prompt as `Context (JSON):\n{...}`. Output streams token-by-token
and has built-in Stop and Copy controls.

---

## 8. Troubleshooting

| Symptom | Likely cause | Fix |
|---|---|---|
| Badge stuck on amber pulse | Detection still in flight | Wait 2s; if it stays, retry |
| Badge shows "AI offline" | Ollama not running or not reachable | `curl http://<host>:11434/api/tags` from the toolkit machine |
| Picker is empty | Endpoint responded but zero models pulled | `ollama pull llama3.1:8b` on the host, then rescan |
| Chat returns 503 | Spark not detected at boot, no auto-refresh | Click the retry icon on the badge |
| Tokens stop mid-stream | Network drop or model OOM | Check Ollama logs on the host; smaller model or longer context |
| Wrong model used | Calculator passed an explicit `model` prop | Remove the prop or change it to honor the global picker |

---

## 9. Where to look in the code

| Concern | File |
|---|---|
| Endpoint detection + proxy | `desktop/field-toolkit/src/ai.ts` |
| Route mounting + lockdown | `desktop/field-toolkit/src/main.ts` |
| Client + streaming generator | `artifacts/guardian-qs/src/lib/sparkAI.ts` |
| Floating badge + picker dropdown | `artifacts/guardian-qs/src/components/SparkStatusBadge.tsx` |
| Reusable picker card | `artifacts/guardian-qs/src/components/SparkModelPicker.tsx` |
| Drop-in calculator panel | `artifacts/guardian-qs/src/components/SparkAssist.tsx` |
| AI Console page | `artifacts/guardian-qs/src/pages/AIConsole.tsx` |
| Headless smoke harness | `desktop/field-toolkit/scripts/smoke-ai.mjs` |
| IT-audit brief (shipped with installer) | `desktop/field-toolkit/resources/legal/SECURITY-BRIEF.md` |
