# Guardian Posse — Offline Installation Instructions

This guide installs the full Guardian Posse platform on your own Mac or Linux
machine, running entirely offline with a local AI model. No Replit account,
no hosted database, no cloud AI calls required after setup.

**Who this is for:** nuclear-industry professionals, operators, and technical
staff who need the platform but are not on the hosted access whitelist, or who
need to run it in a network-restricted environment.

---

## Quick checklist

Work through these in order — each section below has the full detail.

- [ ] Install Git
- [ ] Install Node.js 20+
- [ ] Install Homebrew (macOS only)
- [ ] Clone the repository
- [ ] Run the installer script
- [ ] Fix script permissions (one command)
- [ ] Add `SESSION_SECRET` to `.env.offline`
- [ ] Launch the app
- [ ] Sign in for the first time (offline OTP workaround)
- [ ] Verify the local AI model is active

---

## Step 1 — Install Git

Git is how you download the code. To check if you have it:

```bash
git --version
```

**macOS — Git comes with Xcode Command Line Tools.** If you don't have it,
run:

```bash
xcode-select --install
```

A dialog will appear asking to install the Command Line Tools — click
**Install**. This takes 2–5 minutes. When it finishes, `git --version` should
return a version number.

**Linux:**

```bash
sudo apt-get install git          # Ubuntu/Debian
sudo yum install git              # RHEL/CentOS
```

---

## Step 2 — Install Node.js 20 or newer

Node.js is the runtime the app runs on.

To check if you already have it:

```bash
node -v
```

If the output starts with `v20` or higher, you're good. If not, or if the
command isn't found:

**macOS / Windows:**

1. Go to [nodejs.org](https://nodejs.org)
2. Click the **LTS** download button (the left one)
3. Open the downloaded `.pkg` (macOS) or `.msi` (Windows) and follow the
   installer
4. Open a **new** Terminal window (important — the old one won't see the new
   PATH) and run `node -v` to confirm

**Linux:**

```bash
curl -fsSL https://deb.nodesource.com/setup_20.x | sudo -E bash -
sudo apt-get install -y nodejs
node -v    # should say v20.x.x or higher
```

---

## Step 3 — Install Homebrew (macOS only, skip on Linux)

Homebrew is the package manager the installer uses to set up Postgres and
Ollama on macOS.

To check if you have it:

```bash
brew -v
```

If that returns a version number, skip to Step 4.

If not, install it:

```bash
/bin/bash -c "$(curl -fsSL https://raw.githubusercontent.com/Homebrew/install/HEAD/install.sh)"
```

This will ask for your Mac login password and may prompt for your Apple ID to
accept Xcode license terms. Follow the prompts — it takes 3–10 minutes. When
it finishes, follow any "Next steps" it prints (usually adding Homebrew to
your PATH by running one `echo` command it shows you).

Verify:

```bash
brew -v    # should print a version like "Homebrew 4.x.x"
```

---

## Step 4 — Clone the repository

Open Terminal. On the repo's main page, click the **Code** button (GitHub)
or **Clone** button (GitLab/Bitbucket) and copy the URL shown. Then run:

```bash
git clone <paste the URL here>
cd <the folder it created>
```

If you're not sure which folder name was created, `ls` will show you — it
matches the repo name.

> **All remaining commands in this guide are run from inside that folder.**
> If you open a new Terminal window later, `cd` back into it first.

---

## Step 5 — Run the installer

One script installs and configures everything — Postgres, Ollama, the
database, and your environment file:

```bash
bash scripts/offline/install.sh
```

**What it does, step by step:**

1. Checks Node.js 20+ and pnpm. Installs pnpm via corepack if missing.
2. Installs PostgreSQL via Homebrew (macOS) or `apt` (Linux), starts it, and
   creates a local database called `guardian_posse_local`.
3. Installs Ollama, starts it, and pulls the default model (`llama3.1` — about
   4 GB, so expect 5–15 minutes on the first run depending on your connection).
4. Writes `.env.offline` at the repo root with your database URL, AI provider,
   model name, and server port.
5. Runs `pnpm install` to install all app dependencies (~2–5 minutes).
6. Pushes the database schema — creates all the app's tables.

**What you'll see:** mostly green progress lines. The model download shows an
Ollama progress bar. This is normal.

**If it exits with an error:** the message will tell you exactly what's
missing. Common ones:

- `Node.js not found` → go back to Step 2
- `Homebrew not found` → go back to Step 3
- `command not found: pnpm` → open a new Terminal and re-run the script

---

## Step 5a — PostgreSQL in detail

The installer handles Postgres automatically, but here's what to do if
something goes wrong.

### How Postgres gets installed

**macOS (what the installer does):**

```bash
brew install postgresql@15
brew services start postgresql@15
```

Postgres runs as a background service and starts automatically at login.

**macOS alternative — Postgres.app (GUI, no Terminal needed):**

Download from [postgresapp.com](https://postgresapp.com), open it, click
**Initialize**. A menu-bar elephant icon confirms it's running. Then add its
CLI tools to your PATH (run the command Postgres.app shows you under
"Configure your `$PATH`").

**Linux:**

```bash
sudo apt-get update && sudo apt-get install -y postgresql postgresql-contrib
sudo service postgresql start
```

**Any platform — Docker:**

```bash
docker run -d \
  --name guardian-postgres \
  -e POSTGRES_DB=guardian_posse_local \
  -e POSTGRES_HOST_AUTH_METHOD=trust \
  -p 5432:5432 \
  postgres:15
```

This creates the database for you — skip the `createdb` step below if you use
Docker.

### Creating the database (if the installer didn't)

```bash
createdb guardian_posse_local
```

**"role does not exist" error:**

```bash
createdb -U postgres guardian_posse_local
# or
createdb -U $(whoami) guardian_posse_local
```

### The connection URL

The installer writes this to `.env.offline`:

```
DATABASE_URL=postgresql://localhost:5432/guardian_posse_local
```

**If Postgres requires a password** (common on Linux):

```
DATABASE_URL=postgresql://postgres:yourpassword@localhost:5432/guardian_posse_local
```

### Verify Postgres is running

```bash
pg_isready
# Good: /tmp/.s.PGSQL.5432 - accepting connections
# Bad:  /tmp/.s.PGSQL.5432 - no response  ← Postgres isn't running
```

Start it if needed:

```bash
brew services start postgresql@15    # macOS Homebrew
sudo service postgresql start        # Linux
# or just open Postgres.app           # Postgres.app
```

### Connect with a GUI (optional)

Create a PostgreSQL connection in **TablePlus**, **pgAdmin**, or **DBeaver**
with: host `localhost`, port `5432`, database `guardian_posse_local`, no
username/password (local trust auth).

### Common errors

| Error | Fix |
|---|---|
| `could not connect to server: No such file or directory` | Start Postgres (see above) |
| `database "guardian_posse_local" does not exist` | `createdb guardian_posse_local` |
| `role "username" does not exist` | `createdb -U postgres guardian_posse_local` |
| `password authentication failed` | Add `:password` to `DATABASE_URL` in `.env.offline` |
| `FATAL: Peer authentication failed` (Linux) | Add `?sslmode=disable` to `DATABASE_URL` |

---

## Step 6 — Fix script permissions

After cloning, the launcher scripts may not have execute permission set. Run
this once:

```bash
chmod +x scripts/offline/start.sh scripts/offline/start.command
```

You only need to do this once. It has no effect if permissions are already
correct.

---

## Step 7 — Add SESSION_SECRET to `.env.offline`

The app needs a secret key to sign login sessions. The installer doesn't set
one automatically. Open `.env.offline` in any text editor:

**macOS — open in TextEdit:**

```bash
open -e .env.offline
```

**Any platform — edit in the terminal:**

```bash
nano .env.offline
```

Add this line anywhere in the file (the value can be any long random string —
just make it something unique to your machine):

```
SESSION_SECRET=change-this-to-any-long-random-string-you-like
```

For example:

```
SESSION_SECRET=guardian-posse-offline-2026-myname-xk29qr
```

Save and close the file. (`nano`: press Ctrl+O to save, Ctrl+X to exit.
TextEdit: ⌘S to save.)

---

## Step 8 — Launch the app

**macOS — double-click in Finder:**

Open Finder, navigate to `scripts/offline/` inside the repo folder, and
double-click **`start.command`**.

> **First time only — macOS security warning:**
> macOS may block the script with a message like *"start.command cannot be
> opened because it is from an unidentified developer."*
>
> **Fix:** Right-click (or Ctrl+click) `start.command` → **Open** → click
> **Open** in the dialog. You only need to do this once — after that,
> double-clicking works normally.

**macOS or Linux — from Terminal:**

```bash
bash scripts/offline/start.sh
```

### What happens next

The script starts two background services (if they're not already running):

- **PostgreSQL** — your local database
- **Ollama** — the local AI model server

Then it launches two app processes:

- **API server** on `http://localhost:8080` (handles all data and AI requests)
- **Guardian QS** on `http://localhost:5000` (the user interface)

After a few seconds, your browser opens automatically to
**`http://localhost:5000`**.

**To stop the app:** press **Ctrl+C** in the Terminal window.

### Every day after this

macOS: double-click `start.command` in Finder.
Linux: `bash scripts/offline/start.sh`

That's it. The script checks that Postgres and Ollama are running (starting
them if not) before launching the app.

---

## Step 9 — Sign in for the first time

The app uses email sign-in with a one-time code. In offline mode, the code
can't be emailed to you (that requires Gmail/email integration), so you'll
retrieve it directly from your local database instead.

### Sign up

1. In the browser, you'll see the Guardian Posse sign-in page.
2. Enter your name and email address, then click **Get started** (or
   **Sign up**).
3. The sign-up succeeds even without email delivery — you'll see a
   "Check your email" prompt. Your account has been created.

### Get your code from the database

Open a new Terminal window (leave the app running) and run:

```bash
psql guardian_posse_local -c "SELECT email, code FROM otp_codes;"
```

You'll see a table like:

```
       email        |  code
--------------------+--------
 you@example.com    | 847291
```

That 6-digit number is your sign-in code.

> If `psql` isn't on your PATH (common after Homebrew Postgres install), try:
> ```bash
> /opt/homebrew/opt/postgresql@15/bin/psql guardian_posse_local \
>   -c "SELECT email, code FROM otp_codes;"
> ```

### Enter the code

Back in the browser, enter that 6-digit code in the sign-in screen and click
**Verify**. You're now signed in.

**Codes expire after 10 minutes** and are single-use. If it's expired or you
need a new one: go back to the sign-in page, enter your email, and run the
`psql` query again to get the new code.

---

## Step 10 — Verify the local AI model is active

1. In the app, open any document builder (e.g., PSDAR).
2. Click **AI Draft** on any section.
3. Watch the Terminal window where the app is running — requests should go to
   `localhost:11434` (Ollama), not `api.openai.com`.
4. In the Terminal, Ollama also logs each request it receives.

If no AI output appears, see `docs/offline-edition/README.md` →
"Troubleshooting".

---

## Swapping in a different AI model

The default model (`llama3.1`) is a solid general-purpose choice. To use
something different:

### Option A — Change models within Ollama (easiest)

Browse models at [ollama.com/library](https://ollama.com/library), then pull
the one you want:

```bash
ollama pull mistral          # fast, compact 7B
ollama pull llama3.1:70b     # larger, higher quality — needs 48GB+ RAM
ollama pull phi3             # Microsoft's small model, very fast
ollama pull llama3.2:3b      # tiny, runs on almost any hardware
```

Open `.env.offline` and change the model line:

```
AI_LOCAL_MODEL=mistral
```

Save and restart the app (Ctrl+C, then relaunch).

To list models you've pulled: `ollama list`

### Option B — Use LM Studio (GUI model browser)

1. Download from [lmstudio.ai](https://lmstudio.ai) and install.
2. Open LM Studio, browse and download a model.
3. Go to **Developer** tab (⌘D on Mac), click **Start Server**. Default port
   is `1234`.
4. Open `.env.offline` and update:
   ```
   AI_LOCAL_BASE_URL=http://localhost:1234/v1
   AI_LOCAL_API_KEY=lm-studio
   AI_LOCAL_MODEL=mistral-7b-instruct
   ```
5. Save and restart the app.

> LM Studio's server must be running before you start the app each time.

### Option C — Use MLX (Apple Silicon, fastest)

Requires Python 3.10+ and an M-series Mac.

```bash
pip install mlx-lm
mlx_lm.server --model mlx-community/Meta-Llama-3.1-8B-Instruct-4bit --port 8080
```

Open `.env.offline` and update:

```
AI_LOCAL_BASE_URL=http://localhost:8080/v1
AI_LOCAL_API_KEY=mlx
AI_LOCAL_MODEL=mlx-community/Meta-Llama-3.1-8B-Instruct-4bit
```

Save and restart the app. Run `mlx_lm.server` in a separate Terminal tab
before launching each time.

### Model sizing quick reference

| RAM | What fits comfortably | Notes |
|---|---|---|
| 8 GB | 3B–7B models | Fast, shorter drafts |
| 16 GB | 7B–8B models | Good balance |
| 32 GB | 13B–14B models | Noticeably better |
| 48 GB (M3 Max etc.) | Up to 30B | Recommended target |
| 64 GB+ | 70B models | High quality, slower |

See `docs/offline-edition/MODEL_GUIDANCE.md` for specific model
recommendations and honest quality comparisons.

---

## Updating when new code is released

```bash
git pull
bash scripts/offline/install.sh   # safe to re-run — updates deps and schema
```

Then relaunch the app as normal.

---

## Delivering on an iPad — gaps and setup

### What's actually possible

iPadOS cannot run Node.js, PostgreSQL, or Ollama. These are the core processes
that make the app work, and Apple's iOS/iPadOS sandbox does not allow them to
run natively on an iPad.

**What works instead:** the iPad runs Safari and connects over local WiFi to a
Mac that is running the full stack. From the user's perspective it feels like
a local app — they open Safari, go to an address, and use the platform. The
Mac handles all the computation in the background.

This means delivering the software on an iPad requires **two devices**:

| Device | Role |
|---|---|
| Mac (Apple Silicon recommended) | Runs the app, database, and local AI model |
| iPad | Browser — the user's interface |

---

### Setting up the Mac as a local server

Follow Steps 1–9 of this guide on the Mac first. The app must be running on
the Mac before the iPad can connect.

Then make two changes on the Mac so that devices on the same WiFi network can
reach it:

#### 1. Find the Mac's local IP address

Open Terminal on the Mac and run:

```bash
ipconfig getifaddr en0      # WiFi
# or
ipconfig getifaddr en1      # Ethernet (if plugged in)
```

This returns something like `192.168.1.42`. That's the address the iPad will
use. Write it down.

Alternatively: **System Settings → Wi-Fi → (your network) → Details → IP
Address**.

#### 2. Open the Mac firewall to allow iPad connections

By default, macOS may block incoming connections to the app's ports.

**System Settings → Network → Firewall → Options**

Either:
- Turn the firewall off temporarily (simplest for a controlled/trusted local
  network), or
- Click **+**, find the `node` executable in `/usr/local/bin/` or
  `/opt/homebrew/bin/`, add it, and set it to **Allow incoming connections**

The app uses two ports — both must be reachable:

| Port | Service |
|---|---|
| `5000` | Guardian QS (the user interface) |
| `8080` | API server (handles data and AI) |

#### 3. Tell the app to bind to all network interfaces

By default, the start script binds to `localhost` only, which means other
devices on the network can't reach it. Open `.env.offline` on the Mac and add:

```
HOST=0.0.0.0
```

This tells the app to accept connections from any device on the local network,
not just the Mac itself. Save the file and restart the app.

---

### Connecting from the iPad

Open **Safari** on the iPad and navigate to:

```
http://<mac-ip-address>:5000
```

For example: `http://192.168.1.42:5000`

The Guardian Posse sign-in page will appear. Sign in using the same OTP
workaround from Step 9 (run the `psql` command on the Mac, not the iPad — the
iPad has no terminal).

**Bookmark it:** once the page loads, tap the **Share** icon → **Add to Home
Screen**. This puts a bookmark on the iPad home screen that opens directly to
the app, giving it a near-app-like feel.

---

### Gaps and honest limits of the iPad delivery

#### The Mac must always be on and running

The iPad is a thin client — it has no local processing. If the Mac sleeps,
restarts, or the app stops, the iPad immediately loses access. There is no
offline-on-iPad fallback.

**Fix:** disable sleep on the Mac while in use.

- **System Settings → Displays → Advanced → Prevent automatic sleeping when
  the display is off** (M-series Macs)
- Or: **System Settings → Battery → Power Adapter → Turn display off after →
  Never**

The display can sleep; the machine should not.

#### Both devices must be on the same WiFi network

The iPad connects to the Mac by local IP. If the iPad leaves that WiFi network
(walks to another building, switches to cellular), it loses access. There is
no cloud fallback in offline mode.

This means the effective range of the "iPad delivery" is the WiFi coverage of
the room or building where the Mac is running.

#### The local IP address can change

DHCP assigns the Mac's local IP address and can reassign it after a router
reboot or network change. If the iPad suddenly can't connect, the Mac's IP
may have changed.

**Fix (recommended):** assign the Mac a static local IP in the router's DHCP
settings (look for "DHCP reservation" or "static lease" in your router's
admin panel — enter the Mac's MAC address and a fixed IP like `192.168.1.10`).
After that, the iPad bookmark never breaks.

To find the Mac's MAC address, run this in Terminal:

```bash
ifconfig en0 | grep ether
```

The output looks like: `ether a4:83:e7:2c:1f:9a` — that string of six
colon-separated pairs is the MAC address to enter in your router.

#### OTP sign-in requires the Mac's Terminal

The offline sign-in workaround (retrieving the OTP code from the database)
requires running a `psql` command on the Mac. The iPad cannot do this itself.
Whoever sets up the iPad for a recipient needs to either:

- Complete sign-in on the Mac before handing the iPad over, or
- Stay available to run the `psql` command when the recipient first signs in

#### Safari on iPad vs. desktop browser

The app was designed and tested in a desktop browser. On iPad Safari, expect:

- **No right-click menus** — long-press may bring up a context menu, or the
  feature may not be accessible at all
- **File uploads** work via the iOS Files app picker, not drag-and-drop
- **Keyboard behavior** — the on-screen keyboard covers part of the screen;
  some input areas may shift or be harder to reach
- **Landscape orientation** recommended — the app's layout is wide; portrait
  mode on a smaller iPad will feel cramped
- **No developer tools** — if something looks broken, there's no easy way to
  inspect it from the iPad itself

#### The local AI model runs on the Mac, not the iPad

Ollama (or LM Studio/MLX) runs on the Mac. The iPad sends AI requests to the
Mac over the network, the Mac runs inference, and the response comes back. A
larger model = slower response on the iPad because the Mac is doing more work.
If the Mac has limited RAM, this is where it shows.

#### No true App Store install

The "Add to Home Screen" bookmark in Safari looks like an app icon but is just
a browser shortcut. It is not a native iOS app, does not appear in the App
Store, cannot receive push notifications, and does not have offline caching.
Each tap opens Safari to the local URL.

#### Summary of iPad delivery gaps

| Gap | Impact | Mitigation |
|---|---|---|
| Mac must stay on | App unavailable if Mac sleeps/restarts | Disable Mac sleep; keep it plugged in |
| Same-WiFi requirement | iPad loses access off that network | Dedicated WiFi router for the deployment |
| Dynamic local IP | Bookmark breaks after router reboot | Static DHCP lease for the Mac |
| OTP setup needs Mac Terminal | Can't self-onboard from iPad alone | Admin completes sign-in before handoff |
| No native iOS app | Home screen icon is just a bookmark | Acceptable for most internal deployments |
| Safari quirks | Some UI may behave differently | Landscape mode; test before handing over |
| AI runs on Mac, not iPad | Latency depends on Mac hardware | M-series Mac with 16 GB+ recommended |
| Can't install/update from iPad | All maintenance done on the Mac | Document who manages the Mac |

---

## Known limits

- **OTP emails don't work without Gmail configured.** Use the `psql` workaround
  in Step 9 to get your code directly from the database.
- **Two AI features stay cloud-only** regardless of the offline setting:
  the vision DataWizard agent (shows `[offline]` when unavailable) and the
  RTOS SDK check advisory layer (returns `null` cleanly — not a failure).
- **Voice, SMS, and Gmail features** require real cloud credentials — they
  won't work in a network-restricted environment.
- **Live regulatory lookups** (IAEA NuDat, USGS, NIST, etc.) still call the
  public internet. Only the AI-provider dependency is removed.
- **Fine-tuning** is a separate process on your own machine — see
  `docs/offline-edition/FINE_TUNING.md`.

---

## Where to find things

| File | What it is |
|---|---|
| `scripts/offline/install.sh` | One-shot installer — safe to re-run |
| `scripts/offline/start.command` | macOS double-click launcher |
| `scripts/offline/start.sh` | Terminal launcher (any platform) |
| `.env.offline` | Your local settings — edit to change model, ports, passwords |
| `docs/offline-edition/README.md` | Full technical detail and troubleshooting |
| `docs/offline-edition/MODEL_GUIDANCE.md` | Model sizing and quality guide |
| `docs/offline-edition/FINE_TUNING.md` | Fine-tuning walkthrough |

---

## What this is and what it's not

**What it is:** a full, self-contained run of the same Guardian Posse platform
that nuclear professionals use, running on your own hardware with your own
local AI model and local database. No data leaves your machine.

**What it's not:** a signed, App-Store-style Mac application. Setup requires
running a few Terminal commands once. After that, daily use is a double-click.
It also does not include a bundled AI model — you install Ollama (or LM
Studio/MLX) and choose your own model.

This is a parallel deployment option, not a bypass of the hosted whitelist —
it's a separate copy of the software you run yourself.
