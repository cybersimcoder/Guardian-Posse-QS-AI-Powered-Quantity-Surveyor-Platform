# Installing on Your Own Computer

**Single Mac Hub operator starting point:**
[Installation, Operations & Work Instructions](docs/offline-edition/GUARDIAN_POSSE_OPERATIONS_MANUAL.md).
Use its installation part once, daily SOPs after commissioning, and targeted
work instructions only under the required authority.

For detailed **Mac Hub installation engineering reference**, see
[Full native Mac Hub — live master through startup](docs/offline-edition/FULL_HUB_INSTALL.md).
It covers private source access, reviewed commit pinning, separate download,
fresh installation or approved state migration, startup and target acceptance.
Never use an unpinned clone, generic setup or manual second supervisor to update
a working Hub. Preserve its data, nginx, keys and existing Pi identities.

The remaining generic Linux/Windows setup is separate from the qualified Mac
Hub path. Local execution alone does not establish zero network egress; review
the selected integrations, configuration and actual enforcement evidence.

> **No technical experience needed.** Every command is spelled out exactly as you need to type it.

---

## What you need before starting

| Requirement | Details |
|------------|---------|
| **Operating system** | macOS 13 (Ventura) or later · Ubuntu 22.04 or later · Windows 11 |
| **Internet connection** | Required during setup to download software · not required afterward |
| **RAM** | 8 GB minimum (16 GB recommended) |
| **Disk space** | 15 GB free (the AI model is 4–5 GB) |
| **Time** | 15–25 minutes |

---

## Choose your operating system

- [macOS](#macos)
- [Ubuntu / Debian Linux](#ubuntu--debian-linux)
- [Windows 11](#windows-11)

---

## macOS

### Step 1 — Install Homebrew

Homebrew is a free tool that makes installing software on macOS much easier. Open **Terminal** (press Command+Space, type "Terminal", press Enter) and paste this:

```bash
/bin/bash -c "$(curl -fsSL https://raw.githubusercontent.com/Homebrew/install/HEAD/install.sh)"
```

Follow the on-screen instructions. When it finishes, run:

```bash
eval "$(/opt/homebrew/bin/brew shellenv)"
```

This adds Homebrew to your current terminal session. To make it permanent, also add that same line to your `~/.zprofile` file:

```bash
echo 'eval "$(/opt/homebrew/bin/brew shellenv)"' >> ~/.zprofile
```

**If Homebrew is already installed:** skip this step.

---

### Step 2 — Install Node.js 22

Node.js is the program that runs the Guardian Posse server. Check if you already have it:

```bash
node --version
```

If you see `v22.x.x` or higher, skip to Step 3. Otherwise:

```bash
brew install node@22
brew link node@22 --force
```

Verify it installed:

```bash
node --version
```

You should see `v22.x.x`.

> **Already have Node.js 20?** You need to upgrade. Run `brew unlink node@20` then `brew install node@22 && brew link node@22 --force`.

---

### Step 3 — Install pnpm

pnpm is the package manager this project uses to install its dependencies.

```bash
npm install -g pnpm
```

Verify:

```bash
pnpm --version
```

---

### Step 4 — Install PostgreSQL

PostgreSQL is the database the platform uses to store evidence records, logs, and audit data.

```bash
brew install postgresql@15
brew services start postgresql@15
```

Wait about 10 seconds, then verify it is running:

```bash
pg_isready
```

You should see: `localhost:5432 - accepting connections`

---

### Step 5 — Install Ollama

Ollama runs the local AI model on your computer. No AI queries ever leave your machine.

```bash
brew install ollama
brew services start ollama
```

Wait about 10 seconds, then verify:

```bash
curl http://localhost:11434/api/version
```

You should see a JSON response like `{"version":"0.x.x"}`.

---

### Step 6 — Install the GitHub CLI (gh)

The GitHub CLI (`gh`) handles authentication automatically — no more password prompts or PAT copy-paste errors.

```bash
brew install gh
```

Authenticate with your GitHub account:

```bash
gh auth login
```

When prompted:
1. Choose **GitHub.com**
2. Choose **HTTPS**
3. Choose **Login with a web browser** (recommended) — it opens a page, you paste a code, done.

   **— or —** if you have a Personal Access Token already:
   ```bash
   gh auth login --with-token <<< "ghp_YOUR_TOKEN_HERE"
   ```

Verify authentication worked:

```bash
gh auth status
```

---

### Step 7 — Get the codebase

Clone (download) the platform to your computer using the GitHub CLI:

```bash
gh repo clone cybersimcoder/Guardian-Posse-QS-AI-Powered-Quantity-Surveyor-Platform
```

This handles authentication automatically. Navigate into the project folder:

```bash
cd Guardian-Posse-QS-AI-Powered-Quantity-Surveyor-Platform
```

> **Every command from this point forward must be run from inside this folder.**
> Your terminal prompt should show `Guardian-Posse-QS-AI-Powered-Quantity-Surveyor-Platform` in it.
> If it shows `~` (your home directory), you are in the wrong place. Run the `cd` command above.

---

### Step 8 — Install project packages

This downloads all the code libraries the project depends on, **including the Nucleus Codec**:

```bash
pnpm install
```

This takes 1–3 minutes. A lot of text will scroll past — that is normal. The Nucleus encoder/decoder and all codec dependencies are installed automatically as part of this step.

---

### Step 9 — Run the setup script

This one script creates the database, configures the AI model connection, and writes the settings file:

```bash
bash scripts/offline/install.sh
```

This takes 5–15 minutes on first run (mostly the AI model download). You will see progress messages for each step.

When it finishes you will see:
```
All done. Run the platform with: bash scripts/offline/start.sh
```

---

### Step 10 — Start the platform

```bash
bash scripts/offline/start.sh
```

This starts **four services** at once:
- **API server** on `http://localhost:8080` — handles data, relay, and AI
- **Nucleus Encoder** on `http://localhost:7340` — GCQ codec encoder with CRTA receipt chain
- **Nucleus Decoder** on `http://localhost:7341` — GCQ codec decoder with CRTA chain verification
- **Guardian QS interface** on `http://localhost:5173` — the main browser UI

After a few seconds you will see:
```
Offline edition is running (4 services). Press Ctrl+C to stop.
```

Then open `http://localhost:5173` in your browser.

> **Do not press Ctrl+C while using the app** — that shuts both services down.
>
> **Terminal must stay open** — keep the terminal window open while you use the app. The services run inside it.

---

### Step 11 — Build the Nucleus Codebook

The Nucleus Codec starts with a uniform initial codebook. Running the GCQ (Geometric Centroid Quantization) algorithm builds an optimised codebook from training data, reducing initial encoding distortion. **Run this once before or after starting the platform.**

```bash
cd ~/Guardian-Posse-QS-AI-Powered-Quantity-Surveyor-Platform
bash scripts/offline/build-codebook.sh
```

This takes 5–30 seconds. It prints 16 centroid values and confirms `.nucleus/codebook.json` was written. The encoder and decoder field servers load it automatically on next startup.

**Self-check — verify the codebook file:**

```bash
cat .nucleus/codebook.json | python3 -m json.tool | grep codebookSize
```

Expected output: `"codebookSize": 16`

---

### Step 11.5 — Verify the Nucleus Field Servers

The encoder (`:7340`) and decoder (`:7341`) start automatically with `start.sh`. To verify they are live, open a second terminal tab while `start.sh` is running:

```bash
curl http://localhost:7340/health
curl http://localhost:7341/health
```

Both return `{"ok":true,...}`. Then smoke-test the full encode/decode path through the API proxy:

```bash
curl -s -X POST http://localhost:8080/api/nucleus/encode \
  -H "Content-Type: application/json" \
  -d '{"data":"SGVsbG8gTnVjbGV1cw==","encoding":"base64"}' \
  | python3 -m json.tool
```

Expected: a JSON object with `"codewords"` (array of 4-bit indices) and `"blocks"` (each with a `"crtaTag"` HMAC-SHA256 field). This confirms the full CRTA receipt chain is operating.

> **What is the Nucleus Codec?** The encoder compresses data using GCQ (Geometric Centroid Quantization — Guardian Posse Invention GP-#34) with APWR wear-levelling (GP-#36) and attaches a CRTA (Keyed Round-Trip Attestation) cryptographic tag per block. The decoder verifies the entire CRTA chain before decompressing. 100% Guardian Posse IP — no third-party codec SDK required.

> **Access the Nucleus Grid testbed:** Start it separately with `PORT=5174 pnpm --filter @workspace/guardianposse-grid run dev` then open `http://localhost:5174/nucleus-testbed` to run all 110 PCM formal-property test runners in your browser.

---

### Step 12 — Connect to the gpcybersecurity.com Relay

The relay connects your local platform to **gpcybersecurity.com** (the Guardian Posse partner platform). When configured, it lets the cloud platform dispatch jobs to your local instance and receive results.

**Without relay credentials** the platform runs in local-only mode — fully functional, but no cloud connection.

**Option A — Connect from the browser (recommended):**

1. Open `http://localhost:5173` and sign in
2. Go to **Settings** in the sidebar → **Kojie Core** section
3. Find **Auto-Connect** and enter your `CROSS_PLATFORM_SSO_SECRET`
4. Click **Auto-Connect** — credentials are written to `.env.offline` and activated immediately, no restart needed
5. Verify: the relay status card shows **online**

**Option B — Edit `.env.offline` directly:**

1. Open `.env.offline` in a text editor:
   ```bash
   open -e ~/Guardian-Posse-QS-AI-Powered-Quantity-Surveyor-Platform/.env.offline
   ```

2. Fill in the relay section (already templated at the bottom of the file):
   ```bash
   CROSS_PLATFORM_SSO_SECRET=your_sso_secret_here
   GP_RELAY_ID=your_relay_id_here
   GP_RELAY_JWT_SECRET=your_jwt_secret_here
   RELAY_OPERATOR_KEY=your_operator_key_here
   ```

3. Save the file, then restart the platform:
   ```bash
   bash scripts/offline/start.sh
   ```

4. Verify: open `http://localhost:8080/relay/status` — you should see `"online": true`.

> **Relay credentials are issued per node.** Contact the Guardian Posse team at kojie@guardianposse.com or via gpcybersecurity.com to obtain your credentials.

---

### Step 12.5 — Connect Google Workspace (optional)

The platform includes a built-in Credentials manager so you can connect Gmail, Google Sheets, and other services directly from the browser — no file editing required. All values are saved to `.env.offline` and take effect immediately.

**From the browser:**

1. Open `http://localhost:5173` and sign in
2. Go to **Settings** → scroll down to **Credentials & Secrets**
3. Under **Google Workspace**, fill in:
   - **Gmail Address** — your Gmail or Google Workspace email
   - **Gmail App Password** — a 16-character App Password *(not your main password — see below)*
   - **Gmail Sync Label** — label to sync from (default: `Notebook`)
4. Click **Save** next to each field, then click **Test** next to Gmail App Password to verify the IMAP connection

**Creating a Gmail App Password (required — your main password won't work):**

1. Go to [myaccount.google.com/security](https://myaccount.google.com/security)
2. Under "How you sign in to Google", enable **2-Step Verification** (required before App Passwords appear)
3. Search for "App Passwords" at the top of the security page
4. Choose **Mail** → **Other device** → type `Guardian Posse` as the name → click **Create**
5. Google shows a 16-character code — copy it immediately (it is only shown once)
6. Paste it as **Gmail App Password** in Settings and click **Save**

**Run your first automation:**

1. Go to **Automations** in the sidebar
2. Click **Run now** on **Gmail Triage** — the AI reads your unread emails in the `Notebook` label, classifies each as urgent/routine/ignore, and drafts reply suggestions for urgent ones
3. Try **Calendar Prep Brief** — enter today's meeting context for a structured daily prep brief

**Build a custom chain (optional):**

Go to **Chain Builder** in the sidebar to compose your own multi-step AI workflows:
- Pick from 12 step types: AI classify, draft, enrich, extract, summarize, score, transform, filter, map, merge, condition, pass-through
- Chain them in any order, configure each step, and run with a single click
- Chains are saved to the database — schedule them or trigger from automations

---

### Step 13 — Survive reboots (auto-start at login)

By default, the platform only runs when you start it manually. To have it start automatically every time your Mac turns on:

```bash
cd ~/Guardian-Posse-QS-AI-Powered-Quantity-Surveyor-Platform
bash scripts/offline/install-autostart.sh
```

This installs a macOS login service (launchd). After installation:
- The platform starts automatically at every login
- It restarts automatically if it crashes
- Logs go to `/tmp/guardianposse-offline.log`

**To view live logs after a reboot:**
```bash
tail -f /tmp/guardianposse-offline.log
```

**To remove the auto-start:**
```bash
bash scripts/offline/install-autostart.sh --remove
```

---

### Verify everything is working

In a new terminal tab (while the platform is running):

```bash
curl http://localhost:8080/api/health
```

You should see `{"status":"ok"}` or similar.

---

---

## Ubuntu / Debian Linux

### Step 1 — Update your system

Open a terminal and run:

```bash
sudo apt-get update -y
sudo apt-get upgrade -y
```

---

### Step 2 — Install Git and curl

```bash
sudo apt-get install -y git curl
```

---

### Step 3 — Install the GitHub CLI

```bash
type -p curl >/dev/null || sudo apt install curl -y
curl -fsSL https://cli.github.com/packages/githubcli-archive-keyring.gpg | sudo dd of=/usr/share/keyrings/githubcli-archive-keyring.gpg
sudo chmod go+r /usr/share/keyrings/githubcli-archive-keyring.gpg
echo "deb [arch=$(dpkg --print-architecture) signed-by=/usr/share/keyrings/githubcli-archive-keyring.gpg] https://cli.github.com/packages stable main" | sudo tee /etc/apt/sources.list.d/github-cli.list > /dev/null
sudo apt update
sudo apt install gh -y
```

Authenticate:

```bash
gh auth login
```

Choose **GitHub.com → HTTPS → Login with a web browser** (or use `--with-token` with a PAT).

---

### Step 4 — Install Node.js 22

Ubuntu's default repositories often have older versions of Node.js. This command installs Node.js 22 from the official NodeSource repository:

```bash
curl -fsSL https://deb.nodesource.com/setup_22.x | sudo bash -
sudo apt-get install -y nodejs
```

Verify:

```bash
node --version
```

You should see `v22.x.x`.

---

### Step 5 — Install pnpm

```bash
npm install -g pnpm
```

Verify:

```bash
pnpm --version
```

---

### Step 6 — Install PostgreSQL

```bash
sudo apt-get install -y postgresql postgresql-contrib
sudo service postgresql start
```

Verify:

```bash
pg_isready
```

You should see: `/var/run/postgresql:5432 - accepting connections`

---

### Step 7 — Install Ollama

```bash
curl -fsSL https://ollama.com/install.sh | sh
```

The installer sets up Ollama as a system service that starts automatically. Verify it is running:

```bash
curl http://localhost:11434/api/version
```

You should see a JSON response like `{"version":"0.x.x"}`. If Ollama is not yet responding, wait 10 seconds and try again.

---

### Step 8 — Get the codebase

```bash
gh repo clone cybersimcoder/Guardian-Posse-QS-AI-Powered-Quantity-Surveyor-Platform
cd Guardian-Posse-QS-AI-Powered-Quantity-Surveyor-Platform
```

---

### Step 9 — Install project packages (includes Nucleus Codec)

```bash
pnpm install
```

This takes 1–3 minutes. The Nucleus encoder/decoder and codec dependencies install automatically.

---

### Step 10 — Run the setup script

```bash
bash scripts/offline/install.sh
```

This creates the database, downloads the AI model, and writes the settings file. The first run takes 5–15 minutes.

If PostgreSQL asks about peer authentication (a message saying "both direct and 'sudo -u postgres' createdb attempts failed"), run this one command and then re-run the setup script:

```bash
sudo -u postgres createdb guardian_posse_local
bash scripts/offline/install.sh
```

---

### Step 11 — Start the platform

```bash
bash scripts/offline/start.sh
```

After a few seconds you will see:
```
Offline edition is running. Press Ctrl+C to stop.
```

Open `http://localhost:5173` in your browser.

---

### Step 12 — Connect to the gpcybersecurity.com Relay

Same as the macOS steps above. Edit `.env.offline`, add the four relay env vars, and restart.

```bash
nano .env.offline
# Add the four GP_RELAY_* lines at the bottom, then save (Ctrl+O, Ctrl+X)
bash scripts/offline/start.sh
```

---

### Step 13 — Auto-start on login (survive reboots)

```bash
bash scripts/offline/install-autostart.sh
```

This installs a systemd user unit. Status and logs:

```bash
systemctl --user status guardianposse-offline
journalctl --user -u guardianposse-offline -f
```

**To remove:**
```bash
bash scripts/offline/install-autostart.sh --remove
```

---

### Verify it is working

```bash
curl http://localhost:8080/api/health
```

---

---

## Windows 11

On Windows, the installer uses PowerShell and Git Bash. All commands below are run in **Git Bash** (a Linux-compatible terminal for Windows) unless specified otherwise.

### Step 1 — Install Git for Windows

1. Go to **https://gitforwindows.org/**
2. Click **Download** and run the installer
3. Accept all defaults — this installs both `git` and **Git Bash**
4. After installation, right-click on your desktop and you will see **"Open Git Bash here"**

---

### Step 2 — Install Node.js 22

1. Go to **https://nodejs.org/**
2. Download **version 22** (click "Other Downloads" if only LTS 20 is shown, or search for "22 LTS")
3. Run the installer and accept all defaults
4. When you see the option to "Automatically install the necessary tools," you can check or skip it — not required

Verify (open a new Git Bash window):

```bash
node --version
```

You should see `v22.x.x`.

---

### Step 3 — Install pnpm

In Git Bash:

```bash
npm install -g pnpm
```

Verify:

```bash
pnpm --version
```

---

### Step 4 — Install PostgreSQL

1. Go to **https://www.postgresql.org/download/windows/**
2. Click **Download the installer** (from EDB)
3. Choose the latest **PostgreSQL 15** or **16** installer for Windows x86-64
4. Run the installer:
   - Accept the default installation directory
   - Select all components (PostgreSQL Server, pgAdmin, Stack Builder, Command Line Tools)
   - **Set a password for the `postgres` user** — write this password down, you will need it
   - Accept the default port (5432)
   - Accept the default locale
5. Click through to finish. PostgreSQL will start as a Windows service automatically.

Verify (in Git Bash):

```bash
pg_isready
```

You should see: `localhost:5432 - accepting connections`

---

### Step 5 — Install Ollama

1. Go to **https://ollama.com/download**
2. Click **Download for Windows**
3. Run `OllamaSetup.exe` and follow the installer
4. Ollama starts automatically as a background process

Verify (in Git Bash):

```bash
curl http://localhost:11434/api/version
```

---

### Step 6 — Get the codebase

In Git Bash:

```bash
git clone https://github.com/cybersimcoder/Guardian-Posse-QS-AI-Powered-Quantity-Surveyor-Platform.git
cd Guardian-Posse-QS-AI-Powered-Quantity-Surveyor-Platform
```

> **GitHub password prompt?** Use a Personal Access Token — not your account password. See [github.com/settings/tokens](https://github.com/settings/tokens), create a token with the `repo` scope, and paste it as the password.

---

### Step 7 — Install project packages (includes Nucleus Codec)

```bash
pnpm install
```

This takes 1–3 minutes.

---

### Step 8 — Run the Windows setup script

Open **PowerShell as Administrator** (right-click the Start menu → Windows PowerShell (Admin) or Terminal (Admin)).

Navigate to the project folder — replace `YOUR_USERNAME` with your Windows username:

```powershell
cd C:\Users\YOUR_USERNAME\Guardian-Posse-QS-AI-Powered-Quantity-Surveyor-Platform
```

Run the setup script:

```powershell
powershell -ExecutionPolicy Bypass -File scripts\offline\install-windows.ps1
```

If PostgreSQL was installed with the `postgres` user (the EDB installer default), add the database URL:

```powershell
powershell -ExecutionPolicy Bypass -File scripts\offline\install-windows.ps1 -DbUrl "postgresql://postgres:YOURPASSWORD@localhost:5432/guardian_posse_local"
```

Replace `YOURPASSWORD` with the password you set in Step 4.

This takes 5–15 minutes (mostly the AI model download).

---

### Step 9 — Start the platform

In the same PowerShell (Administrator) window:

```powershell
powershell -ExecutionPolicy Bypass -File scripts\offline\start-windows.ps1
```

After a few seconds, a browser window opens at `http://localhost:5173`.

**Every time** you want to run the platform in the future, open PowerShell as Administrator, navigate to the project folder, and run the start command above.

---

### Verify it is working

In Git Bash:

```bash
curl http://localhost:8080/api/health
```

---

---

## Starting the platform after the initial setup

You only run the setup steps once. After that, starting the platform is a single command.

| Operating system | Command |
|-----------------|---------|
| **macOS** | `bash scripts/offline/start.sh` in the project folder — or double-click `scripts/offline/start.command` in Finder |
| **Linux** | `bash scripts/offline/start.sh` in the project folder |
| **Windows** | `powershell -ExecutionPolicy Bypass -File scripts\offline\start-windows.ps1` (PowerShell as Administrator) |

To stop the platform, press **Ctrl+C** in the terminal window where it is running.

**Quick navigation shortcut (macOS / Linux):**
```bash
# Add this alias once to avoid typing the full path every time:
echo 'alias gpqs="cd ~/Guardian-Posse-QS-AI-Powered-Quantity-Surveyor-Platform"' >> ~/.zprofile
```
After opening a new terminal, type `gpqs` to jump straight to the project folder.

---

## Updating the platform from GitHub

When a new version is published, pull the updates and restart:

```bash
cd ~/Guardian-Posse-QS-AI-Powered-Quantity-Surveyor-Platform
git pull
pnpm install
bash scripts/offline/start.sh
```

If `git pull` asks for a password, see the **GitHub rescue** section below. Your `.env.offline` file (with your database URL and relay credentials) is never overwritten by a pull.

---

---

## Troubleshooting

### GitHub repo rescue — password prompt or authentication failure

GitHub no longer accepts account passwords for Git operations. Use the GitHub CLI for a one-time fix:

```bash
# Install the CLI if you haven't already
brew install gh          # macOS
# sudo apt install gh    # Ubuntu

# Authenticate (opens a browser page — paste the code shown)
gh auth login

# From then on, use gh to clone — auth is automatic
gh repo clone cybersimcoder/Guardian-Posse-QS-AI-Powered-Quantity-Surveyor-Platform
```

**If you already have a clone but `git pull` keeps asking for a password:**

```bash
# Option A — switch the remote to use the GitHub CLI credential helper
gh auth setup-git

# Option B — embed a Personal Access Token directly in the remote URL
#   (go to github.com → Settings → Developer settings → Personal access tokens → Generate new token → select repo scope)
git remote set-url origin https://YOUR_PAT_TOKEN@github.com/cybersimcoder/Guardian-Posse-QS-AI-Powered-Quantity-Surveyor-Platform.git
```

**Create a PAT at:** https://github.com/settings/tokens
Select scope: `repo` (full repository access). Copy and save it somewhere safe — GitHub only shows it once.

---

### "PORT environment variable is required but was not provided"

This happens when you run pnpm commands manually and the environment variables from `.env.offline` are not exported to subprocesses. The fix:

```bash
# WRONG — source sets vars in the shell but does NOT export them to pnpm
source .env.offline
pnpm --filter @workspace/api-server run dev

# CORRECT — set -a forces all vars to be exported before sourcing
set -a; source .env.offline; set +a
PORT=8080 pnpm --filter @workspace/api-server run dev
```

When using `start.sh` directly (`bash scripts/offline/start.sh`), this is handled for you automatically — you do not need to source `.env.offline` yourself.

---

### Platform won't open in browser (connection refused on localhost:5173)

Run the two servers separately so you can see any error messages:

**Terminal 1 — API server:**
```bash
cd ~/Guardian-Posse-QS-AI-Powered-Quantity-Surveyor-Platform
set -a; source .env.offline; set +a
PORT=8080 pnpm --filter @workspace/api-server run dev
```

**Terminal 2 — Frontend (open after Terminal 1 is running):**
```bash
cd ~/Guardian-Posse-QS-AI-Powered-Quantity-Surveyor-Platform
set -a; source .env.offline; set +a
PORT=5173 pnpm --filter @workspace/guardian-qs run dev
```

Watch Terminal 2 for the Vite ready message:
```
Local:   http://localhost:5173/
```
Then open that URL. Any crash message from Vite will appear directly in Terminal 2.

---

### Port 8080 is already in use

If you see an error like "address already in use on port 8080", run the setup script with a different port:

```bash
# macOS / Linux:
bash scripts/offline/install.sh --port 3001
bash scripts/offline/start.sh
```

Then access the platform at `http://localhost:5173` (the frontend port is always 5173 regardless).

---

### PostgreSQL won't connect

If you see "Cannot reach the database" when starting, PostgreSQL may not be running.

**macOS:**
```bash
brew services start postgresql@15
```

**Linux:**
```bash
sudo service postgresql start
```

**Windows:** Open Services (press Win+R, type `services.msc`, press Enter), find `postgresql-x64-15` (or similar), right-click → Start.

Then try starting the platform again.

---

### "pnpm: command not found"

This means pnpm is not in your terminal's PATH. Fix it:

```bash
npm install -g pnpm
```

Then close and reopen your terminal and try again.

---

### Ollama is not responding

If the AI features are not working, Ollama may not be running.

**macOS:**
```bash
brew services start ollama
```

**Linux:**
```bash
sudo systemctl start ollama
```

**Windows:** Search for "Ollama" in the Start menu and launch it. It runs as a tray icon.

Wait 10 seconds, then start the platform again.

---

### The AI model needs to download again

If you deleted the model or switched computers, the model will be re-downloaded automatically on the next run of `install.sh`. This is normal and takes 5–15 minutes.

---

### Relay shows "offline" or "not registered"

Check that the four relay env vars are set in `.env.offline`:

```bash
grep "GP_RELAY\|CROSS_PLATFORM\|RELAY_OPERATOR" .env.offline
```

If the lines are missing or contain placeholder text (`your_*_here`), contact the Guardian Posse team for your node's credentials. After adding them, restart with `bash scripts/offline/start.sh`.

---

### Auto-start not working after reboot (macOS)

Check the launchd log for errors:

```bash
cat /tmp/guardianposse-offline-err.log
```

The most common cause is that Homebrew's bin directory is not in the PATH inside the launchd service. Reinstall the auto-start after confirming Homebrew is at `/opt/homebrew/bin`:

```bash
ls /opt/homebrew/bin/brew   # should exist
bash scripts/offline/install-autostart.sh
```

---

## Need help?

Email: **kojie@guardianposse.com**

GitHub: **https://github.com/cybersimcoder/Guardian-Posse-QS-AI-Powered-Quantity-Surveyor-Platform**

gpcybersecurity.com: **https://gpcybersecurity.com**
