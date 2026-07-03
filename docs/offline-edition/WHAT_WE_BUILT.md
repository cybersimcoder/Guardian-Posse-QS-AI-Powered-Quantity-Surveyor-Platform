# Offline Edition — What We Just Built

## The problem this solves

The hosted product only works for people on an access whitelist. Nuclear
professionals who aren't on that list couldn't use it at all, even though
they'd benefit from it. This gives you a second way to run the same
software: **entirely on your own Mac, with your own local AI model,
disconnected from Replit's hosted services.**

This is a parallel option, not a change to how the hosted app works or who's
allowed on the whitelist. Nothing about the live, hosted product changed.

## What you can now do

1. **Run the whole app on your Mac.** Clone the code, run your own local
   Postgres database, and start the app — no Replit account or hosted
   database required.
2. **Swap in a local AI model.** Instead of calling OpenAI/Gemini/OpenRouter
   over the internet, the app can send its AI requests to a model running
   on your own machine via Ollama, LM Studio, or MLX (Apple's tool for
   Apple Silicon Macs). One environment variable (`AI_PROVIDER_DEFAULT=local`)
   makes the switch — no other setup needed on the app side.
3. **Get sized model recommendations for your hardware.** With 48GB of
   memory on an M-series Mac, there's guidance on which model sizes will run
   comfortably (roughly 8–14B models) versus which are too large
   (70B+ models won't fit well).
4. **Pull your own data out for fine-tuning.** A script exports the real
   documents your team has uploaded (from the Knowledge Bank) plus the
   prompt templates the "AI Draft" feature uses, so you have a starting
   point if you want to teach a local model your organization's style.
5. **Follow a fine-tuning recipe.** There's a step-by-step guide and a
   ready-to-run script for doing a LoRA fine-tune (a lightweight, laptop-
   friendly way to specialize an open model) using Apple's MLX toolkit.

---

## Step-by-step: installing the offline edition

### Before you start — what you need

- A Mac (Apple Silicon recommended) or Linux machine
- **Node.js 20 or newer** — download from [nodejs.org](https://nodejs.org) if you don't have it
  (`node -v` in Terminal to check)
- **Homebrew** (macOS only) — install from [brew.sh](https://brew.sh) if you
  don't have it (`brew -v` to check)
- ~10 GB of free disk space (the app + Postgres + a ~4 GB model)
- A network connection the first time only (to download dependencies and pull
  the model — after that, everything runs offline)

---

### Step 1 — Get the code

Open Terminal. On the repo's main page, click the **Code** button (GitHub)
or **Clone** button (GitLab/Bitbucket) and copy the URL shown. Then run:

```bash
git clone <paste the URL here>
cd <the folder it created>
```

If you're not sure which folder name was created, `ls` will show you — it
matches the repo name.

---

### Step 2 — Run the installer

One script handles everything else — Postgres, Ollama, the database, and the
environment file:

```bash
bash scripts/offline/install.sh
```

It will:

1. Check that Node.js 20+ and pnpm are available (installs pnpm automatically
   via corepack if it's missing).
2. Install PostgreSQL if it isn't already on your machine (via Homebrew on
   macOS, `apt` on Linux), start it, and create a local database called
   `guardian_posse_local`.
3. Install Ollama if it isn't already, start it, and pull the default model
   (`llama3.1` — a solid general-purpose choice; see the model-swapping section
   below to use a different one).
4. Write a file called `.env.offline` at the root of the repo with all the
   settings the app needs (database URL, AI provider, model name). You never
   have to touch this file unless you want to change something.
5. Run `pnpm install` to install app dependencies.
6. Push the database schema so the app has all its tables ready.

The first run takes a few minutes because it downloads the model (~4 GB for
`llama3.1`). The progress bar comes from Ollama — this is normal.

**If the installer exits with an error,** check the message it prints — it
will tell you exactly what's missing (e.g. "Node.js not found" or "Homebrew
not found") and what to install first.

---

### PostgreSQL in detail — installing, running, and connecting

The installer handles this automatically, but here's exactly what it does and
how to verify it or fix it if something goes wrong.

#### What Postgres is used for

The app stores all of its data — documents, users, knowledge bank files,
audit records, settings — in a PostgreSQL database. In the hosted product,
Replit manages that database for you. In the offline edition, you run your
own Postgres instance locally and the app connects to it via a
`DATABASE_URL` environment variable.

#### How Postgres gets installed

**macOS (via Homebrew — what the installer does):**

```bash
brew install postgresql@15
brew services start postgresql@15
```

Homebrew installs Postgres as a background service that starts automatically
when you log in. After installation, the `psql`, `createdb`, and `pg_isready`
commands are available in your terminal.

**Alternative for macOS — Postgres.app (GUI, no Homebrew needed):**

Download from [postgresapp.com](https://postgresapp.com). Open it, click
"Initialize", and Postgres starts immediately. It puts a menu-bar icon on
your Mac. Add its CLI tools to your PATH by running the command shown in the
Postgres.app instructions (something like
`sudo mkdir -p /etc/paths.d && echo /Applications/Postgres.app/Contents/Versions/latest/bin | sudo tee /etc/paths.d/postgresapp`).

**Linux (via apt — what the installer does):**

```bash
sudo apt-get update
sudo apt-get install -y postgresql postgresql-contrib
sudo service postgresql start
```

**Any platform — Docker (if you prefer not to install Postgres directly):**

```bash
docker run -d \
  --name guardian-postgres \
  -e POSTGRES_DB=guardian_posse_local \
  -e POSTGRES_HOST_AUTH_METHOD=trust \
  -p 5432:5432 \
  postgres:15
```

This runs Postgres in a container on port 5432, creates the database for you,
and requires no password for local connections (the `trust` auth method is
fine for a local dev database — don't use it in production). If you use this
approach, skip the `createdb` step below.

#### Creating the database

The installer runs this automatically, but you can also do it by hand:

```bash
createdb guardian_posse_local
```

If you get a "role does not exist" error, your Postgres install uses a
different default user. Try:

```bash
createdb -U postgres guardian_posse_local
# or, if your Mac username is the Postgres superuser:
createdb -U $(whoami) guardian_posse_local
```

#### The connection string the app uses

The app connects using a single `DATABASE_URL` environment variable in the
format:

```
postgresql://<user>:<password>@<host>:<port>/<database>
```

The installer writes this to `.env.offline` for you:

```
DATABASE_URL=postgresql://localhost:5432/guardian_posse_local
```

This means: connect to Postgres running on this machine (`localhost`), on the
default port (`5432`), with no username/password (local peer/trust auth), and
use the `guardian_posse_local` database.

**If your Postgres requires a password** (common on Linux installs), update
the URL:

```
DATABASE_URL=postgresql://postgres:yourpassword@localhost:5432/guardian_posse_local
```

**If you're running Postgres on a non-default port,** change `5432` to
match. Check with:

```bash
pg_lsclusters        # Linux
brew services list   # macOS Homebrew
```

#### Pushing the database schema

After Postgres is running and the database exists, the installer runs:

```bash
pnpm --filter @workspace/db run push
```

This creates all of the app's tables (users, documents, knowledge bank files,
audit logs, settings, etc.) from the schema definition in `packages/db/`.
It's safe to re-run — it only adds things that are missing, never drops
existing data.

#### Testing the connection manually

To confirm Postgres is running and the database exists before starting the app:

```bash
pg_isready
# Expected output: /tmp/.s.PGSQL.5432 - accepting connections

psql guardian_posse_local
# Opens a Postgres prompt — type \q to exit
```

If `pg_isready` says "no response", Postgres isn't running. Start it with:

```bash
brew services start postgresql@15     # macOS Homebrew
# or
sudo service postgresql start         # Linux
# or open Postgres.app and click Initialize   # Postgres.app
```

#### Connecting with a GUI (optional)

If you prefer a visual database browser rather than the command line:

- **TablePlus** (macOS/Windows/Linux, free tier available) — create a new
  PostgreSQL connection, host `localhost`, port `5432`, database
  `guardian_posse_local`, leave username/password blank for a local trust
  connection.
- **pgAdmin** (free, all platforms) — same settings as above.
- **DBeaver** (free, all platforms) — same settings.

These let you browse tables, inspect rows, and run SQL queries — useful for
debugging if something in the app isn't saving correctly.

#### Common Postgres errors and fixes

| Error | What it means | Fix |
|---|---|---|
| `could not connect to server: No such file or directory` | Postgres isn't running | `brew services start postgresql@15` or open Postgres.app |
| `database "guardian_posse_local" does not exist` | Database wasn't created | `createdb guardian_posse_local` |
| `role "username" does not exist` | Postgres user doesn't match your Mac username | `createdb -U postgres guardian_posse_local` |
| `password authentication failed` | Your Postgres requires a password | Add `:password` to `DATABASE_URL` in `.env.offline` |
| `FATAL: Peer authentication failed` | Linux auth config | Add `?sslmode=disable` to DATABASE_URL or edit `pg_hba.conf` to use `md5` auth |

---

### Step 3 — Start the app

After the installer finishes:

- **macOS:** double-click `scripts/offline/start.command` in Finder, or run
  `bash scripts/offline/start.sh` in Terminal.
- **Linux:** `bash scripts/offline/start.sh`

The start script loads `.env.offline`, makes sure Postgres and Ollama are
running (starting them if not), launches the API server and Guardian QS, and
opens `http://localhost:5000` in your browser.

To stop the app, press **Ctrl+C** in the terminal where you ran the start
script.

**Every time after the first** you only need Step 3 — just run
`start.command` (or `start.sh`) and you're up.

---

### Step 4 — Verify the local model is actually being used

Open the app in your browser, go to any document builder (e.g. PSDAR), and
click **AI Draft** on any section. Watch the Terminal window where you ran
the start script — you should see the request go to `localhost:11434` (Ollama's
address), not `api.openai.com`. In Ollama's own output you'll also see the
request land.

If you don't see any AI output at all, see the "Troubleshooting" section in
`docs/offline-edition/README.md`.

---

## Step-by-step: swapping in a different local AI model

The default model (`llama3.1`) is a good starting point, but you may want
something smaller (faster, less memory), larger (higher quality), or
specialized. Here are the three ways to change it.

---

### Option A — Change models within Ollama (easiest)

Ollama has a library of models at [ollama.com/library](https://ollama.com/library).

**1. Pull the new model:**

```bash
ollama pull mistral          # a fast, compact 7B model
ollama pull llama3.1:70b     # larger, higher quality — needs 48GB+ RAM
ollama pull phi3             # Microsoft's small model, very fast
ollama pull llama3.2:3b      # tiny, runs on almost anything
```

**2. Tell the app to use it** — open `.env.offline` in a text editor and
change the `AI_LOCAL_MODEL` line:

```
AI_LOCAL_MODEL=mistral
```

Save the file. **Restart the app** (Ctrl+C, then run start.command / start.sh
again) for the change to take effect.

That's it. The app will now send all AI requests to the model you named.

To see what models you've pulled: `ollama list`

---

### Option B — Use LM Studio instead of Ollama

LM Studio is a desktop app with a GUI model browser — useful if you prefer
clicking to command-line.

**1.** Download and install LM Studio from [lmstudio.ai](https://lmstudio.ai).

**2.** Open LM Studio, browse the model library, and download a model (e.g.
`Mistral 7B Instruct`, `Llama 3.1 8B`, or anything in the GGUF format).

**3.** In LM Studio, go to the **Developer** tab (⌘D), click **Start Server**.
By default it listens on `http://localhost:1234/v1`.

**4.** Open `.env.offline` and update these three lines:

```
AI_LOCAL_BASE_URL=http://localhost:1234/v1
AI_LOCAL_API_KEY=lm-studio
AI_LOCAL_MODEL=mistral-7b-instruct   # match the model name shown in LM Studio
```

**5.** Save `.env.offline` and restart the app.

The app will now route AI requests to LM Studio instead of Ollama.

> **Note:** LM Studio's server must be running before you start the app. It
> does not start automatically — you need to open LM Studio and click
> "Start Server" each time.

---

### Option C — Use MLX (Apple Silicon, fastest option)

MLX is Apple's own machine-learning framework for M-series chips. It's faster
than Ollama on Apple Silicon because it runs the model natively in the GPU
cores. Requires Python 3.10+.

**1.** Install mlx-lm:

```bash
pip install mlx-lm
```

**2.** Start the model server (pick any model from Hugging Face's MLX
collection — search "mlx-community" there):

```bash
mlx_lm.server --model mlx-community/Meta-Llama-3.1-8B-Instruct-4bit --port 8080
```

The first run downloads the model weights. After that it starts in a few
seconds.

**3.** Open `.env.offline` and update:

```
AI_LOCAL_BASE_URL=http://localhost:8080/v1
AI_LOCAL_API_KEY=mlx
AI_LOCAL_MODEL=mlx-community/Meta-Llama-3.1-8B-Instruct-4bit
```

**4.** Save `.env.offline` and restart the app.

> **Tip:** MLX's server must be running before you start the app. Run the
> `mlx_lm.server` command in a separate Terminal tab and leave it open.

---

### Checking which model + runtime you're using at any time

Open `.env.offline` — the three lines that matter are:

```
AI_PROVIDER_DEFAULT=local      # must be "local" — this is what activates offline mode
AI_LOCAL_BASE_URL=...          # which runtime (Ollama / LM Studio / MLX)
AI_LOCAL_MODEL=...             # which model within that runtime
```

If `AI_PROVIDER_DEFAULT` is not set to `local`, the app will try to use the
hosted cloud API (which won't work offline).

---

### Model sizing quick reference

| RAM available | What fits comfortably | Notes |
|---|---|---|
| 8 GB | 3B–7B models | Fast, lower draft quality |
| 16 GB | 7B–8B models | Good balance for most uses |
| 32 GB | 13B–14B models | Noticeably better drafts |
| 48 GB (M3 Max etc.) | Up to 30B models | Recommended target |
| 64 GB+ | 70B models | High quality, slower |

See `docs/offline-edition/MODEL_GUIDANCE.md` for a full comparison including
specific model recommendations and realistic quality expectations.

---

## What's NOT done yet — please read this before relying on it

- **The local-model connection has not been tested against a real running
  model** in this environment (no GPU or large-model download available here).
  The wiring is code-verified and integration-tested with a mock server, but
  the first time you try it against a real Ollama/LM Studio instance there
  may be small adjustments needed (timeout settings, a model-specific quirk).
- **Two AI features stay cloud-only regardless of this setting:**
  - The vision-consensus DataWizard agent (uses Gemini directly, shows
    `[offline]` when Gemini isn't configured — this is intentional)
  - The RTOS SDK check advisory guidance (same Gemini path — returns `null`
    cleanly, not a failure)
- **Voice, Twilio, and Gmail features have no local equivalent** — they need
  real cloud credentials regardless of AI provider.
- **Live regulatory data lookups** (IAEA NuDat, USGS, NIST WebBook, etc.)
  still call the public internet — only the AI provider dependency is removed.
- **This isn't a double-click Mac app yet.** It's a developer-style local
  setup (run a couple of commands in Terminal), not a packaged, signed
  application you install like normal Mac software.
- **There's no ready-made training dataset** for fine-tuning — the app
  doesn't save AI draft text (intentionally, since every draft needs human
  review). The export script gives you reference documents and prompt
  templates as a starting point; reviewed examples come from you.

---

## Where to find things

- `docs/offline-edition/README.md` — full technical setup and troubleshooting
- `docs/offline-edition/MODEL_GUIDANCE.md` — which local models fit your Mac
- `docs/offline-edition/FINE_TUNING.md` — the fine-tuning walkthrough
- `scripts/offline/install.sh` — the one-shot installer (safe to re-run)
- `scripts/offline/start.sh` / `start.command` — daily launcher
- `.env.offline` — your local settings file (created by the installer,
  hand-edit to change models or runtime)
