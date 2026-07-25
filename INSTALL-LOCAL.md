# Installing on Your Own Computer

This guide walks you through installing the Guardian Posse platform on your Mac, Linux, or Windows computer. The platform runs entirely on your machine — no data is sent to the cloud.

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

### Step 6 — Get the codebase

"Cloning" means downloading a complete copy of the platform from GitHub to your computer.

```bash
git clone https://github.com/cybersimcoder/Guardian-Posse-QS-AI-Powered-Quantity-Surveyor-Platform.git
```

> **GitHub password prompt?** GitHub no longer accepts your account password for Git operations. When prompted for a password, use a **Personal Access Token** instead: go to [github.com → Settings → Developer settings → Personal access tokens → Generate new token (classic)](https://github.com/settings/tokens), select the `repo` scope, and paste the generated token as your password.

Navigate into the project folder:

```bash
cd Guardian-Posse-QS-AI-Powered-Quantity-Surveyor-Platform
```

All remaining commands run from inside this folder.

---

### Step 7 — Install project packages

This downloads all the code libraries the project depends on:

```bash
pnpm install
```

This takes 1–3 minutes. A lot of text will scroll past — that is normal.

---

### Step 8 — Run the setup script

This one script takes care of creating the database, configuring the AI model connection, and writing the settings file:

```bash
bash scripts/offline/install.sh
```

This takes 5–15 minutes on first run (mostly the AI model download). You will see progress messages for each step.

---

### Step 9 — Start the platform

```bash
bash scripts/offline/start.sh
```

After a few seconds you will see:
```
Starting api-server on http://localhost:8080 ...
Starting Guardian QS on http://localhost:5173 ...
Offline edition is running. Press Ctrl+C to stop.
```

A browser window will open automatically at `http://localhost:5173`.

**From now on,** every time you want to run the platform, just open a terminal, navigate to the `Guardian-Posse-QS-AI-Powered-Quantity-Surveyor-Platform` folder, and run `bash scripts/offline/start.sh`.

**On macOS you can also double-click** `scripts/offline/start.command` in Finder — no terminal needed.

---

### Verify it is working

In a new terminal tab, run:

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

### Step 2 — Install Git

```bash
sudo apt-get install -y git
```

---

### Step 3 — Install Node.js 22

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

### Step 4 — Install pnpm

```bash
npm install -g pnpm
```

Verify:

```bash
pnpm --version
```

---

### Step 5 — Install PostgreSQL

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

### Step 6 — Install Ollama

```bash
curl -fsSL https://ollama.com/install.sh | sh
```

The installer sets up Ollama as a system service that starts automatically. Verify it is running:

```bash
curl http://localhost:11434/api/version
```

You should see a JSON response like `{"version":"0.x.x"}`. If Ollama is not yet responding, wait 10 seconds and try again.

---

### Step 7 — Get the codebase

```bash
git clone https://github.com/cybersimcoder/Guardian-Posse-QS-AI-Powered-Quantity-Surveyor-Platform.git
```

> **GitHub password prompt?** Use a Personal Access Token — not your account password. See [github.com/settings/tokens](https://github.com/settings/tokens), create a token with the `repo` scope, and paste it as the password.

Navigate into the project folder:

```bash
cd Guardian-Posse-QS-AI-Powered-Quantity-Surveyor-Platform
```

---

### Step 8 — Install project packages

```bash
pnpm install
```

This takes 1–3 minutes.

---

### Step 9 — Run the setup script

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

### Step 10 — Start the platform

```bash
bash scripts/offline/start.sh
```

After a few seconds you will see:
```
Starting api-server on http://localhost:8080 ...
Starting Guardian QS on http://localhost:5173 ...
Offline edition is running. Press Ctrl+C to stop.
```

Open `http://localhost:5173` in your browser.

**Every time** you want to run the platform in the future, navigate to the `Guardian-Posse-Verigate` folder and run `bash scripts/offline/start.sh`.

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
```

> **GitHub password prompt?** Use a Personal Access Token — not your account password. See [github.com/settings/tokens](https://github.com/settings/tokens), create a token with the `repo` scope, and paste it as the password.

Navigate into the folder:

```bash
cd Guardian-Posse-QS-AI-Powered-Quantity-Surveyor-Platform
```

---

### Step 7 — Install project packages

```bash
pnpm install
```

This takes 1–3 minutes.

---

### Step 8 — Run the Windows setup script

Open **PowerShell as Administrator** (right-click the Start menu → Windows PowerShell (Admin) or Terminal (Admin)).

Navigate to the project folder — replace `YOUR_USERNAME` with your Windows username:

```powershell
cd C:\Users\YOUR_USERNAME\Guardian-Posse-Verigate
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

**Every time** you want to run the platform in the future, open PowerShell as Administrator, navigate to the `Guardian-Posse-Verigate` folder, and run the start command above.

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
| **macOS** | `bash scripts/offline/start.sh` in the `Guardian-Posse-QS-AI-Powered-Quantity-Surveyor-Platform` folder — or double-click `scripts/offline/start.command` in Finder |
| **Linux** | `bash scripts/offline/start.sh` in the `Guardian-Posse-QS-AI-Powered-Quantity-Surveyor-Platform` folder |
| **Windows** | `powershell -ExecutionPolicy Bypass -File scripts\offline\start-windows.ps1` (PowerShell as Administrator) |

To stop the platform, press **Ctrl+C** in the terminal window where it is running.

---

## Troubleshooting

### Port 8080 is already in use

If you see an error like "address already in use on port 8080", run the setup script with a different port:

```bash
# macOS / Linux:
bash scripts/offline/install.sh --port 3000
bash scripts/offline/start.sh
```

Then access the platform at `http://localhost:3000`.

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

### "pnpm: command not found"

This means pnpm is not in your terminal's PATH. Fix it:

```bash
npm install -g pnpm
```

Then close and reopen your terminal and try again.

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

### The AI model needs to download again

If you deleted the model or switched computers, the model will be re-downloaded automatically on the next run of `install.sh`. This is normal and takes 5–15 minutes.

---

## Need help?

Email: **kojie@guardianposse.com**

GitHub: **https://github.com/cybersimcoder/Guardian-Posse-QS-AI-Powered-Quantity-Surveyor-Platform**
