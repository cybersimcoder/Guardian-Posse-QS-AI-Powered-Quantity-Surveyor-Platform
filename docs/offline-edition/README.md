# Offline Local-Model Export Edition

> **Start here:** [Guardian Posse — Installation, Operations & Work Instructions](GUARDIAN_POSSE_OPERATIONS_MANUAL.md).
> One manual orders all delivered Hub capabilities, including the RTOS harness,
> followed by daily SOPs and targeted tool work instructions. Other files in this
> directory are maintained component sources or engineering references.

The linked Markdown is the controlled assembly source. With the reviewed
toolchain and matching approved dependencies present, first compile the SDK with
`pnpm --filter @guardian-posse/nucleus-sdk run build`, then generate the complete
HTML with `python3 scripts/offline/build-operator-manual.py` from that same
repository root. The builder needs the compiled helpers' hashes; do not copy or
reuse another checkout's `dist`. No runtime is started. Retain
`generated-artifacts/guardian-posse-operator-manual/Guardian-Posse-Operator-Manual.html`
for offline use. This documentation PR does not add public download controls.
The manual's **I-03a** explains temporary Mac Terminal variables without an
`etc` directory; **I-04a** keeps archive review and witnessed recovery ahead
of migration approval. Source comparison alone does not approve installation.

> **Detailed installation reference:** [FULL_HUB_INSTALL.md](FULL_HUB_INSTALL.md),
> beginning with “Live master: download → installation → startup.”
> Review and pin the original QS repository's protected `master`, stage a new
> unoccupied source folder, choose fresh installation or approved migration,
> then install, start and verify. An existing Hub needs tested database recovery
> and a scoped stop; preserve nginx, keys and existing Pi roles.
> Daily operation follows [DAILY_OPERATOR_SOP.md](DAILY_OPERATOR_SOP.md).
> Do not use the older generic Linux setup below as a Mac update procedure.

## Why this exists

The hosted product sits behind an access whitelist. Nuclear-industry
professionals who are not on that list cannot use it at all — even though
the platform (Guardian QS + siblings) would be useful to them. This is a
self-hosted edition: clone the repo, run it entirely on your own machine
(tested target: Apple Silicon Mac, e.g. MacBook Pro M-series with 48GB
unified memory), and point the AI features at a **local** model instead of
the hosted OpenAI/Gemini/Anthropic/OpenRouter integrations.

This is a parallel deployment target, not a bypass of the hosted whitelist
policy — it's a separate copy of the software you run yourself, with your
own database and your own model.

## What "offline" means here — and what it doesn't

- **Does not phone home.** No calls to Replit-hosted services, no
  `AI_INTEGRATIONS_*` proxy, no hosted Postgres. Everything — app, database,
  and model — runs on your machine.
- **Does not include a bundled model.** You install and run Ollama, LM
  Studio, or `mlx_lm.server` yourself; this repo just knows how to talk to
  whichever one you choose (they all speak the same OpenAI-compatible
  `/v1/chat/completions` API).
- **Does not match hosted-model quality.** A 7–14B local model is not
  GPT-5. See [`MODEL_GUIDANCE.md`](./MODEL_GUIDANCE.md) for a realistic
  comparison — this edition trades some draft quality/citation precision
  for full data sovereignty and zero external dependency.
- **Electron app scaffold is included; signing requires a Mac + Apple Developer
  account.** `scripts/offline/macos-app/` contains a full Electron wrapper
  with a native first-run progress window, system-tray integration, and a
  one-shot `build-macos-app.sh` that signs, notarizes, and packages a
  distributable `.dmg`. The build must run on a macOS host with a
  "Developer ID Application" certificate in Keychain. See
  [`docs/offline-edition/MACOS_APP.md`](./MACOS_APP.md) for the complete
  step-by-step packaging guide.
  Source installation is a different delivery path, not an equivalent signed
  app. For the Mac Hub, use [FULL_HUB_INSTALL.md](FULL_HUB_INSTALL.md) and its
  approved service/manual startup distinction.

## Generic Linux setup — not the Mac Hub update procedure

For the separate generic Linux path, obtain a complete reviewed source checkout
and satisfy its Node/pnpm/PostgreSQL prerequisites. Mac installation uses scoped
toolchain provisioning through the maintained full-Hub installer; do not append
shell-profile settings or relink global Node installations as a routine setup step.

```bash
bash scripts/offline/install.sh
```

This mutating generic setup script performs the following operations.
It is not a backup, a read-only check or a safe retry against occupied listeners:

1. Checks Node/pnpm (installs pnpm via corepack if missing).
2. Installs PostgreSQL if it isn't already (Homebrew on macOS, `apt` on
   Linux), starts it, and creates the `guardian_posse_local` database.
3. Installs Ollama if it isn't already, starts it, and pulls a default
   model (`llama3.1` — see [`MODEL_GUIDANCE.md`](./MODEL_GUIDANCE.md) if you
   want a different size).
4. Writes `.env.offline` at the repo root with `DATABASE_URL`,
   `AI_PROVIDER_DEFAULT=local`, and the matching `AI_LOCAL_*` vars — this
   file is machine-specific and gitignored, hand-edit it later if you switch
   to LM Studio/MLX or a different model.
5. Runs `pnpm install` and pushes the database schema
   (`pnpm --filter @workspace/db run push`).
6. Creates `.nucleus/state/governed-compression-manifest.v1.json`, a local
   SHA-256 inventory of the NC2 codec and (if present) the optional codebook.
   The manifest contains no payload/source data or secrets. A codebook is
   recorded as **governance-only** and is not applied to lossless NC2-LZ77
   compression. RTOS validation is marked unavailable unless a compatible,
   passing FreeRTOS POSIX-simulator run record is already present; it never
   represents on-target RTOS validation, certification, or a “Full/codebook”
   lossless mode.

**After commissioning:** use the approved startup profile. Mac automatic
startup uses its registered service and assigned user session; do not launch
a second supervisor. For a separately approved manual profile only, from the
installed root with the automatic service not loaded:

```sh
bash scripts/offline/start.sh
```

The start script loads `.env.offline`, makes sure Postgres and Ollama are
running (starting them if not), launches the API server and Guardian QS,
and opens `http://localhost:5173` in your browser. Press Ctrl+C in the
terminal to stop everything.

### Governed NC2 runtime manifest

You can refresh the local artifact inventory independently:

```bash
bash scripts/offline/provision-governed-nucleus-runtime.sh
```

It is idempotent and writes only
`.nucleus/state/governed-compression-manifest.v1.json`. It records SHA-256
fingerprints rather than source/payload data. If `.nucleus/codebook.json`
exists, its fingerprint is included solely as governance metadata; it is not
used by lossless NC2-LZ77. The optional FreeRTOS POSIX simulator record is
accepted only when it identifies `gp-rtos-native` / `NC2-LZ77`, passes its
round trips, and has a PASS summary. This is simulator evidence only—not an
on-target RTOS claim, WCET result, certification, or a lossless “Full/codebook”
mode.

This is a shell-script launcher, not a signed/notarized `.app`. A full
Electron wrapper with a native progress window and system-tray icon is
scaffolded in `scripts/offline/macos-app/` — see
[`MACOS_APP.md`](./MACOS_APP.md) for how to sign and package it on a Mac
with an Apple Developer certificate.

### What the installer doesn't do for you

- It only starts **Guardian QS** + the **api-server** (the primary
  experience). To also run another artifact locally (AutoSpec, Kojie
  Tools, etc.), start it the same way in its own terminal:
  `pnpm --filter @workspace/<artifact> run dev`.
- It does not configure Voice/Twilio integrations — those need real cloud
  credentials regardless of AI provider.
- **Gmail and Google Sheets** can be configured from the browser after the
  installer runs — go to **Settings → Credentials & Secrets → Google Workspace**
  and enter your Gmail App Password and/or a Google Service Account JSON.
  No file editing required; values are written to `.env.offline` and
  applied immediately without a restart.
- If you're not on macOS/Linux, or prefer to wire things up by hand (a
  Docker Postgres, LM Studio instead of Ollama, etc.), see
  [Manual setup](#manual-setup) below.

## Manual setup

Use this path if the installer above doesn't fit your setup (Windows,
Docker-based Postgres, LM Studio/MLX instead of Ollama, etc).

### 1. Prerequisites

- Node.js 20+, pnpm (see root `package.json` `"packageManager"` field for
  the pinned version)
- PostgreSQL 15+ running locally (Postgres.app, Homebrew `postgres`, or
  Docker — any local instance works; the app only needs a `DATABASE_URL`)
- One local model runtime:
  - **Ollama** (simplest) — `brew install ollama`, then `ollama serve`
  - **LM Studio** — enable "Local Server" in its Developer tab
  - **MLX-LM** (Apple Silicon native, fastest on M-series) —
    `pip install mlx-lm`, then `mlx_lm.server --model <repo-id>`

### 2. Database

```bash
createdb guardian_posse_local
export DATABASE_URL="postgresql://localhost:5432/guardian_posse_local"
pnpm --filter @workspace/db run push   # pushes the Drizzle schema — see lib/db/package.json
```

### 3. Environment variables

Copy the variables your hosted `.env` normally gets from Replit's
integrations system into a local `.env` (see the `environment-secrets`
conventions in this repo — locally you manage this file yourself, it is
never committed). The one that matters for this edition:

```bash
# Switches EVERY AI call in api-server (aiClient.ts + the shared
# resolveOpenAICompatEndpoint() helper) to a local OpenAI-compatible
# endpoint, with no other code changes.
AI_PROVIDER_DEFAULT=local

# Defaults shown — override only if you're not running plain Ollama on
# its default port.
AI_LOCAL_BASE_URL=http://localhost:11434/v1
AI_LOCAL_API_KEY=ollama
AI_LOCAL_MODEL=llama3.1
```

For LM Studio, `AI_LOCAL_BASE_URL` is typically
`http://localhost:1234/v1`. For `mlx_lm.server`, it's whatever host/port you
passed to `--port` (default `http://localhost:8080/v1`).

### 4. Run it

```bash
pnpm install
pnpm --filter @workspace/api-server run dev     # API + AI proxy
pnpm --filter @workspace/guardian-qs run dev     # Guardian QS frontend
# repeat for any other artifact you need locally (autospec, kojie-tools, etc.)
```

## Verify the local model is actually being used

Open Guardian QS locally, go to any document builder (e.g. PSDAR), and
click "AI Draft" on a section (`AIAssistButton` →
`POST /api/document-assist`). Watch the api-server terminal — with
`AI_PROVIDER_DEFAULT=local` set, requests go to `AI_LOCAL_BASE_URL`, not
`api.openai.com`. If your local model server logs requests (Ollama does,
via `ollama serve` output), you should see the request land there.

## How the local-model switch is wired (for anyone extending this)

- `artifacts/api-server/src/lib/aiClient.ts` — the shared multi-provider
  client (`chat()`/`chatWithFallback()`) now has a `"local"` provider
  alongside `openai`/`grok`/`grok-fast`. `AI_PROVIDER_DEFAULT=local`
  overrides every call site that goes through this client.
- `artifacts/api-server/src/lib/localAiConfig.ts` — a second, smaller
  resolver (`resolveOpenAICompatEndpoint()`) for the AI routes that build
  their own `fetch()` call directly against `AI_INTEGRATIONS_OPENAI_BASE_URL`
  instead of going through `aiClient.ts`. All of these (~24 routes plus the
  vision/tiling/prediction lib helpers) have now been migrated to
  `resolveOpenAICompatEndpoint()` + `adaptChatBodyForEndpoint()`, so
  `AI_PROVIDER_DEFAULT=local` switches every hosted-OpenAI-shaped call site
  in the codebase, not just "AI Draft". Hosted-path behavior is unchanged
  when `AI_PROVIDER_DEFAULT` is unset — every route still falls back to
  `AI_INTEGRATIONS_OPENAI_BASE_URL`/`OPENAI_API_KEY` exactly as before.
- Every one of those routes that requests `response_format:
  {type:"json_object"}` — `document-assist.ts`, `watchdog.ts`, `triad.ts`,
  `supply-chain.ts`, `reg-assist.ts`, `recommend-calculators.ts`,
  `page-intelligence.ts`, `nuclear-ai.ts`, `data-normalize.ts`,
  `baselines.ts` (compliance-scan), `autospec-ai.ts`, and
  `compliance-review.ts` — now also carries the `withoutJsonMode()` retry +
  `extractJsonObject()` recovery pattern described in the "Verification
  pass" section below, not
  just `document-assist.ts`. If a local server rejects JSON mode outright,
  each of these routes retries once without it and recovers the JSON object
  from the (possibly fenced/preambled) raw text instead of hard-failing the
  request. Routes whose only AI calls go through `aiClient.ts`'s `chat()`
  helper (`recruiter-agent.ts`, `recruiting.ts`, `voice.ts`,
  `lead-on-pipe-ai.ts`, `nda-isotope-id.ts`, `schedules.ts`) don't need this
  — that helper already normalizes the local-model path itself.
- Gemini-specific routes (`geminiClient.ts`, used directly via the
  `@google/genai` SDK rather than a plain HTTP call) are **not** covered by
  this switch — the Gemini SDK doesn't speak the OpenAI-compat surface a
  local server exposes, and Gemini fills a genuinely different role in each
  caller (a fourth, distinct-model-family agent in the Guardian Posse vision
  consensus; an optional advisory layer in `rtos-sdk-check.ts`). Both
  existing callers already document this and degrade honestly rather than
  failing silently:
  - `visionAnalysis.ts`'s DataWizard agent calls Gemini directly (not through
    this resolver) so the four-agent consensus keeps four genuinely
    different model families; if Gemini env vars are absent it is marked
    `[offline]` and excluded from consensus (never silently swapped for the
    local model).
  - `rtos-sdk-check.ts` treats its Gemini-generated remediation plan as a
    clearly-labeled ADVISORY layer on top of a deterministic scan; if Gemini
    is not configured, `guidance` is `null` with an honest note — never
    reported as a pass, never silently retried against the local model.
  - Net effect for the offline edition: `AI_PROVIDER_DEFAULT=local` will not
    make these two Gemini-backed pieces "go local" — they simply stay
    disabled offline (DataWizard shows `[offline]`, RTOS guidance is
    `null`), same as they already behave when the hosted Gemini key is
    unset. This is a deliberate scope boundary, not an oversight.

## Verification pass — proving the local-model wiring actually works

This sandboxed dev environment cannot run a real Ollama/LM Studio/MLX
process (no GPU, and pulling a model binary exceeds the sandbox's disk
quota), so the switch was verified two ways instead:

1. **Contract-level integration test** (`document-assist.local-model.integration.test.ts`)
   spins up a real local HTTP server that speaks the same
   OpenAI-compatible `/v1/chat/completions` shape a real Ollama/LM Studio
   instance does, points `AI_PROVIDER_DEFAULT=local` at it, and drives the
   actual `document-assist.ts` route over real HTTP. It reproduces two
   documented local-server quirks and confirms the route recovers from
   both instead of just working in the one happy-path shape a hosted GPT-5
   response always takes:
   - A server that rejects `response_format: {type:"json_object"}` outright
     (some older llama.cpp-based servers do this) — the route now retries
     once with `response_format` stripped instead of failing the draft.
   - A server that answers with the right JSON but wraps it in a markdown
     code fence with a sentence of preamble (a common local-model habit
     even when told to "return ONLY JSON") — the route now recovers the
     JSON object instead of throwing on `JSON.parse`.
   A fourth test confirms a genuinely broken local server still fails
   cleanly (502, no hang, no crash) rather than something worse.
2. **Unit tests** (`localAiConfig.test.ts`) cover the endpoint-resolution
   priority order (env override → Ollama defaults → hosted fallback) and
   the new `withoutJsonMode()` / `extractJsonObject()` helpers in
   isolation.

**What this does and doesn't prove:** it proves the request/response
plumbing — endpoint resolution, body adaptation, the JSON-mode retry, JSON
recovery, and the 120s local timeout budget — is exercised end-to-end over
real HTTP and handles the two known local-server incompatibilities. It does
**not** prove drafting quality or that every possible local model/server
combination behaves identically; run the manual check below against your
actual setup once you have Ollama (or LM Studio/MLX) running to confirm
your specific model/server pair works, especially if you're using a
server other than Ollama.

**Manual check against a real local server**, once you have one running
locally (this repo's sandboxed dev environment cannot do this step for
you):

```bash
ollama serve &
ollama pull llama3.1        # or a smaller model — see MODEL_GUIDANCE.md
export AI_PROVIDER_DEFAULT=local
pnpm --filter @workspace/api-server run dev
# then, from another terminal:
curl -s -X POST http://localhost:<api-server-port>/api/document-assist \
  -H "Content-Type: application/json" \
  -d '{"documentType":"psdar","sectionId":"phase1Activities","fieldLabel":"Phase 1 Activities"}' | jq
```

A successful response is a JSON object with a non-empty `draft` string and
a `confidence` field. Watch `ollama serve`'s own log output — you should
see the request land there, not at `api.openai.com`.

## Recovering DATABASE_URL after a PostgreSQL upgrade

When you upgrade PostgreSQL to a new major version (e.g. 15 → 16 or 16 → 17),
the socket directory on Linux changes (e.g. `/var/run/postgresql/15-main` →
`/var/run/postgresql/16-main`), and on macOS Homebrew may switch the service
name. Either way the `DATABASE_URL` recorded in `.env.offline` can become stale
and the app will fail to connect on next launch.

Both installers ship a dedicated flag that **re-detects the PostgreSQL transport
and updates only `DATABASE_URL` in `.env.offline`**, then exits — nothing else
is installed or changed.

### macOS / Linux — `--update-url` / `--repair`

```bash
bash scripts/offline/install.sh --update-url
# or, equivalently:
bash scripts/offline/install.sh --repair
```

What it does:

1. Runs the Node/pnpm version checks (read-only — nothing is installed if they
   already pass).
2. Starts PostgreSQL if it is not already running, then probes the socket
   directory using the same detection logic as the initial install (honours
   `PGHOST` if set, then checks `/var/run/postgresql`, then `pg_lsclusters`,
   then `/tmp`).
3. Writes the freshly-derived `DATABASE_URL` to `.env.offline`
   unconditionally — even if you previously customised it.
4. Exits before the Ollama, `pnpm install`, and schema-push steps — those are
   unchanged.

After running it, restart the app:

```bash
bash scripts/offline/start.sh
# or double-click start.command on macOS
```

If you need to point at a completely different cluster (different host, port, or
database name), use `--db-url` instead:

```bash
bash scripts/offline/install.sh --db-url "postgresql://localhost:5433/guardian_posse_local"
```

### Windows — `-UpdateUrl` / `-Repair`

```powershell
powershell -ExecutionPolicy Bypass -File scripts\offline\install-windows.ps1 -UpdateUrl
# or, equivalently:
powershell -ExecutionPolicy Bypass -File scripts\offline\install-windows.ps1 -Repair
```

What it does:

1. Probes TCP (`localhost:5432`) and Windows named-pipe transports in sequence.
2. Writes the freshly-derived `DATABASE_URL` to `.env.offline`
   unconditionally.
3. Prints the new value and exits.  Ollama, Node, pnpm, and the schema are
   untouched.

After running it, restart the app:

```powershell
powershell -ExecutionPolicy Bypass -File scripts\offline\start-windows.ps1
```

To point at a different cluster entirely, use `-DbUrl`:

```powershell
powershell -ExecutionPolicy Bypass -File scripts\offline\install-windows.ps1 `
    -DbUrl "postgresql://localhost:5433/guardian_posse_local"
```

### When to use which flag

| Situation | Recommended flag |
|---|---|
| PG major-version upgrade (socket path changed) | `--update-url` / `-UpdateUrl` |
| Switched from TCP to Unix socket (or vice versa) | `--update-url` / `-UpdateUrl` |
| Custom cluster (different port, host, or DB name) | `--db-url <url>` / `-DbUrl <url>` |
| Full reinstall from scratch | run installer without any flag |

## Troubleshooting

Quick-reference for the five most common failures on first launch or after an upgrade.

| Symptom | Likely cause | Copy-paste fix |
|---|---|---|
| **App fails to connect to DB after a PostgreSQL upgrade** | The socket path changed when PG moved to a new major version (e.g. 15→16); `DATABASE_URL` in `.env.offline` is stale. | **macOS/Linux:** `bash scripts/offline/install.sh --update-url` <br>**Windows:** `powershell -ExecutionPolicy Bypass -File scripts\offline\install-windows.ps1 -UpdateUrl` <br>Then restart: `bash scripts/offline/start.sh` |
| **`pg_isready` returns "peer authentication failed" or "role does not exist"** | The `guardian_posse_local` database or your OS user role has not been created yet. This happens on manual setups where `install.sh` was skipped. | Run `createdb guardian_posse_local` as a PostgreSQL superuser, then re-push the schema: `pnpm --filter @workspace/db run push` |
| **Ollama did not respond / AI requests time out immediately** | Ollama is not running. The start script tries to start it, but it can silently fail if Ollama is not on your PATH in a login shell. | Start Ollama manually in a separate terminal: `ollama serve` <br>Confirm it is listening: `curl http://localhost:11434` (should return `Ollama is running`) |
| **"Port already in use" / app won't start** | Another process is already bound to the default port (usually 5173 for the frontend or 3001 for the API server). | Pass a different port when starting: `bash scripts/offline/start.sh --port 5174` <br>**Windows:** `powershell -ExecutionPolicy Bypass -File scripts\offline\start-windows.ps1 -Port 5174` <br>Or kill the conflicting process: `lsof -ti :5173 | xargs kill` |
| **AI calls are reaching `api.openai.com` instead of the local model** | `AI_PROVIDER_DEFAULT` is not set or is being overridden. The variable must be present in `.env.offline` **before** the app starts — it is read at startup, not at request time. | Check the value in `.env.offline`: `grep AI_PROVIDER_DEFAULT .env.offline` <br>It must read `AI_PROVIDER_DEFAULT=local`. If missing or wrong, set it and restart: `echo 'AI_PROVIDER_DEFAULT=local' >> .env.offline && bash scripts/offline/start.sh` |

> **Still stuck?** Run `bash scripts/offline/install.sh` again — it is safe to re-run and will repair the most common setup issues without touching your data.

## Limits, honestly

- **Voice** (`voiceClient.ts`/ElevenLabs) and **Twilio** have no local
  equivalent — they need real cloud credentials regardless of AI provider.
- **Gmail and Google Sheets** are now configurable directly from the browser
  after install — go to Settings → Credentials & Secrets. Gmail works over
  IMAP (App Password) so it does not require any cloud AI proxy. If you do
  not configure Gmail credentials, Gmail-based automations (Gmail Triage,
  Gmail → Sheet Pipeline) will return a clear "not configured" message
  rather than failing silently.
- **Automations and Chain Builder** run fully locally — all AI steps use
  your local Ollama model. No Zapier or cloud workflow engine is involved.
- Live regulatory data lookups (IAEA NuDat, USGS, NIST WebBook, etc. — see
  `replit.md` → External Dependencies) still call the public internet. This
  edition removes the *AI-provider* dependency on Replit's hosted proxy; it
  does not turn off unrelated external API calls the tools already made.
- Fine-tuning is covered separately in
  [`FINE_TUNING.md`](./FINE_TUNING.md) — it requires running training on
  your own machine; nothing here executes a training run for you.
