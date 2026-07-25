# Installing on a Raspberry Pi

This guide walks you through deploying the Guardian Posse platform onto a Raspberry Pi 5. When complete, the Pi will boot automatically and run the full platform — no screen, keyboard, or mouse required after the initial setup.

> **No technical experience needed.** Every command is spelled out exactly as you need to type it.

---

## Hardware you need

| Item | Exact specification | Where to buy |
|------|-------------------|-------------|
| **Raspberry Pi 5** | **8 GB RAM model** (preferred) or 4 GB (minimum) | [raspberrypi.com](https://www.raspberrypi.com/products/raspberry-pi-5/) |
| MicroSD card | 64 GB or larger, **Class 10 / A2** rated | Any electronics store (SanDisk, Samsung, Lexar all work) |
| USB-C power supply | **Official Raspberry Pi 27 W PSU** | [raspberrypi.com](https://www.raspberrypi.com/products/27w-power-supply/) |
| Ethernet cable | Cat 5e or better | Any hardware store |
| Case (optional but recommended) | Pi 5 active cooler case | [raspberrypi.com](https://www.raspberrypi.com/products/active-cooler/) |

### Why 8 GB is preferred

The 8 GB board runs the `llama3.1:8b` model — a full 8-billion-parameter AI that gives noticeably better responses. The 4 GB board is automatically limited to `llama3.2:3b`. Both work; 8 GB gives better quality.

If you have less than 4 GB of RAM, the installer falls back to `tinyllama:1.1b`, which is lightweight but less capable.

---

## Before you start — on your own computer

You will do the first few steps on your regular computer (Mac or Linux). The Pi itself only needs power and ethernet during setup.

### Step 1 — Flash an operating system onto the SD card

The platform supports two operating systems on the Pi. Choose one:

| Option | Choose this if… |
|--------|----------------|
| **Raspberry Pi OS Lite 64-bit** (recommended) | You are setting up a dedicated field node and want the simplest, most tested path |
| **Ubuntu Server 24.04 LTS ARM64** | Your organisation standardises on Ubuntu, or you need Ubuntu-specific tooling alongside the platform |

Both options produce an identical end result. The installer script works the same way on both.

---

**Option A — Raspberry Pi OS Lite (recommended)**

1. Go to **https://www.raspberrypi.com/software/**
2. Download and install **Raspberry Pi Imager** for your operating system (macOS or Windows)
3. Insert your microSD card into your computer (use a USB adapter if your computer doesn't have a card slot)
4. Open Raspberry Pi Imager
5. Click **"Choose Device"** → select **Raspberry Pi 5**
6. Click **"Choose OS"** → **Raspberry Pi OS (other)** → **Raspberry Pi OS Lite (64-bit)**
   - "Lite" means no desktop — this is correct. The platform runs as a background service.
7. Click **"Choose Storage"** → select your SD card
8. Click the **pencil/edit icon (✏)** (or press Ctrl+Shift+X) to open the settings panel and configure:
   - **Hostname:** `spiderclaw`
   - **Enable SSH:** check this box
   - **Username:** `guardian`
   - **Password:** choose any password and write it down
   - **Configure wireless LAN:** only fill this in if you are using Wi-Fi instead of ethernet (ethernet is preferred for reliability)
9. Click **Save**, then click **Write**. Wait for the write and verification to complete (this takes a few minutes).

**Do not eject the SD card yet.** Keep it in your computer for Step 7.

---

**Option B — Ubuntu Server 24.04 LTS ARM64**

1. Go to **https://www.raspberrypi.com/software/**
2. Download and install **Raspberry Pi Imager**
3. Insert your microSD card into your computer
4. Open Raspberry Pi Imager
5. Click **"Choose Device"** → select **Raspberry Pi 5**
6. Click **"Choose OS"** → **Other general-purpose OS** → **Ubuntu** → **Ubuntu Server 24.04 LTS (64-bit)**
   - If you do not see Ubuntu Server in the list, scroll down — it may be near the bottom of the Ubuntu section
7. Click **"Choose Storage"** → select your SD card
8. Click the **pencil/edit icon (✏)** (or press Ctrl+Shift+X) to open the settings panel and configure:
   - **Hostname:** `spiderclaw`
   - **Enable SSH:** check this box
   - **Username:** `guardian`
   - **Password:** choose any password and write it down
   - **Configure wireless LAN:** only fill this in if you are using Wi-Fi instead of ethernet (ethernet is preferred for reliability)
9. Click **Save**, then click **Write**. Wait for the write and verification to complete.

**Ubuntu-specific notes:**
- Ubuntu Server uses `systemd` exclusively — the installer detects this automatically and no extra steps are required
- Ubuntu Server includes `snap` by default; the installer uses `apt` and does not install or modify any snap packages
- First-boot on Ubuntu may take 2–3 minutes longer than Pi OS because Ubuntu runs `cloud-init` on first start — this is normal

**Do not eject the SD card yet.** Keep it in your computer for Step 7.

---

---

### Step 2 — Get the codebase onto your computer

"Cloning the repository" means downloading a complete copy of the Guardian Posse codebase from GitHub onto your computer. You only do this once.

**Open a Terminal** (on macOS: press Command+Space, type "Terminal", press Enter):

```bash
git clone https://github.com/cybersimcoder/Guardian-Posse-QS-AI-Powered-Quantity-Surveyor-Platform.git
```

> **GitHub password prompt?** GitHub no longer accepts your account password for Git operations. When prompted for a password, use a **Personal Access Token** instead: go to [github.com/settings/tokens](https://github.com/settings/tokens), create a token with the `repo` scope, and paste it as the password.

This creates a folder called `Guardian-Posse-QS-AI-Powered-Quantity-Surveyor-Platform` wherever your terminal is currently open (usually your home folder). Now navigate into it:

```bash
cd Guardian-Posse-QS-AI-Powered-Quantity-Surveyor-Platform
```

You are now inside the project folder. All subsequent commands run from here.

---

### Step 3 — Install Node.js on your computer (if you don't have it)

The bundle-building step requires Node.js 20 or newer on your computer.

**Check if you already have it:**
```bash
node --version
```

If you see `v20.x.x` or higher, skip to Step 4.

If you see an error or a version below 20:

**macOS:**
```bash
# Install Homebrew first (if you don't have it):
/bin/bash -c "$(curl -fsSL https://raw.githubusercontent.com/Homebrew/install/HEAD/install.sh)"

# Then install Node.js 20:
brew install node@20
brew link node@20 --force
```

**Linux (Ubuntu/Debian):**
```bash
curl -fsSL https://deb.nodesource.com/setup_20.x | sudo bash -
sudo apt-get install -y nodejs
```

---

### Step 4 — Install pnpm on your computer (if you don't have it)

pnpm is the package manager this project uses. Check if you have it:

```bash
pnpm --version
```

If you see a version number, skip to Step 5. If not:

```bash
npm install -g pnpm
```

---

### Step 5 — Install project packages

This downloads all the code dependencies the project needs. Run this inside the `Guardian-Posse-Verigate` folder:

```bash
pnpm install
```

This takes 1–3 minutes. You will see a lot of text scrolling — that is normal.

---

### Step 6 — Build the app bundle

This packages everything the Pi needs into a single compressed file. Run:

```bash
bash scripts/spiderclaw-pi/bundle-app.sh
```

When it finishes, it will have created the file `scripts/spiderclaw-pi/dist/spiderclaw-bundle.tar.gz`. This is everything the Pi needs.

---

### Step 7 — Copy the bundle onto the SD card

The SD card is still in your computer from Step 1. Now copy the bundle and the setup scripts onto the SD card's boot partition.

**On macOS** (Raspberry Pi Imager leaves the card mounted as `/Volumes/bootfs` and `/Volumes/rootfs`):
```bash
bash scripts/spiderclaw-pi/prep-sdcard.sh /Volumes/bootfs /Volumes/rootfs
```

**On Linux** (you may need to mount the card first):
```bash
sudo mount /dev/sdb1 /mnt/boot
sudo mount /dev/sdb2 /mnt/root
bash scripts/spiderclaw-pi/prep-sdcard.sh /mnt/boot /mnt/root
```

> **Note:** On Linux, `/dev/sdb` is a common SD card device name, but yours might be different (e.g. `/dev/sdc`, `/dev/mmcblk0`). Run `lsblk` to see your devices listed and find the correct one.

**On Windows:** Skip this step. Instead, after the Pi boots for the first time, SSH in and run the installer directly (see the troubleshooting section at the bottom for details).

When the command finishes, safely eject the SD card from your computer.

---

## Plugging in the Pi

1. Insert the microSD card into the slot on the bottom of the Raspberry Pi 5
2. Connect the ethernet cable from the Pi to your router or network switch
3. Connect the USB-C power supply

**That's it.** The first-boot setup runs automatically in the background. You do not need to attach a monitor or keyboard.

---

## What happens during first boot

The Pi automatically runs through 7 phases. The whole process takes about 20–25 minutes on a good internet connection.

| Approximate time | Phase | What is happening |
|-----------------|-------|------------------|
| 0–2 minutes | Site Lace | Pi detects its hardware, checks RAM, picks the right AI model |
| 2–5 minutes | Dependencies | Installs Node.js 20 and the Ollama AI runtime (requires internet) |
| 5–20 minutes | Model Download | Downloads the AI model (2–5 GB depending on your board's RAM) |
| 20–21 minutes | Key Provisioning | Generates secure ECDSA signing keys unique to this Pi |
| 21–22 minutes | Service Setup | Installs the SpiderClaw service to auto-start on every boot |
| 22–23 minutes | Web Apps | Deploys the web application files |
| 23–24 minutes | Launch | Starts all services |

After first boot completes, **no internet is ever required again**. The Pi runs entirely offline.

---

## Monitoring first-boot progress

SSH into the Pi from your computer while it is setting up. Open a terminal and type:

```bash
ssh guardian@spiderclaw.local
```

When asked "Are you sure you want to continue connecting?" type `yes` and press Enter. Enter the password you set in Step 1.

Then watch the setup log:

```bash
sudo tail -f /var/log/spiderclaw-firstboot.log
```

You will see live output as each phase completes.

### Reading the status file

From any computer on the same network, you can check the status without SSH by reading the status file (the SD card's boot partition is network-readable):

```
cat /boot/firmware/spiderclaw-status.txt
```

When you see:
```
STATUS=READY
```

Setup is complete and SpiderClaw is running.

---

## Verifying it works

From any computer on your network, run:

```bash
curl http://spiderclaw.local:8080/api/spiderclaw/field/status
```

You should get a JSON response that includes:
- `"status": "healthy"` or `"running"`
- The model name (`llama3.1:8b` or `llama3.2:3b`)
- Hardware info and current uptime

The web apps are available at:

| App | URL |
|-----|-----|
| Guardian Posse QS (main interface) | `http://spiderclaw.local/` |
| Guardian Posse PCM^RTOS | `http://spiderclaw.local/guardianposse-grid/` |
| Nuclear Tools | `http://spiderclaw.local/nuclear/` |
| Verified Legal AI | `http://spiderclaw.local/verified-legal-ai/` |

Open any of these in your browser from any computer on the same network.

---

## Ongoing service commands

SSH into the Pi (`ssh guardian@spiderclaw.local`) then run:

```bash
# Check if SpiderClaw is running
sudo systemctl status spiderclaw

# Restart SpiderClaw (after a config change)
sudo systemctl restart spiderclaw

# View live logs
sudo journalctl -u spiderclaw -f

# View nginx (web server) logs
sudo journalctl -u nginx -f
```

SpiderClaw starts automatically on every boot. You do not need to run any commands after the initial setup.

---

## File locations on the Pi

```
/opt/spiderclaw/              ← app bundle (server code)
/etc/spiderclaw/keys/         ← signing keys (root-only, chmod 600)
/var/log/spiderclaw-firstboot.log  ← first-boot setup log
/boot/firmware/spiderclaw-status.txt  ← status readable from any computer
/var/www/spiderclaw/          ← web app static files
```

---

## Troubleshooting

**Pi is not found on the network (`ssh: Could not resolve hostname spiderclaw.local`)**
- Make sure the ethernet cable is firmly connected at both ends
- Wait 3–5 minutes after powering on — the Pi needs time to get an IP address
- Try using the Pi's IP address instead: log into your router's admin page, find the device named `spiderclaw`, and use that IP address: `ssh guardian@192.168.1.X`
- Some routers don't support `.local` hostnames — the IP address method always works

**Model download is very slow or appears stalled**
- The download is 2–5 GB and can take 20+ minutes on a slow connection
- Do not power off the Pi — let it finish
- Check progress: `sudo tail -f /var/log/spiderclaw-firstboot.log`
- If it truly stalled (no progress for 30+ minutes), you can safely re-run the installer: `sudo bash /boot/firmware/install.sh`

**SpiderClaw service won't start**
```bash
sudo journalctl -u spiderclaw -n 50
```
This shows the last 50 lines of the service log. The error message will tell you what is wrong. Email kojie@guardianposse.com with the output if you are stuck.

**Windows build machine — can't run `prep-sdcard.sh`**
After Step 1 (flashing the SD card), insert the SD card into the Pi and boot it up. Wait 2 minutes for basic boot to complete, then SSH in:
```
ssh guardian@spiderclaw.local
```
Then manually run the installer on the Pi:
```bash
sudo bash /boot/firmware/install.sh
```

---

## Security

- **Signing keys** are stored at `/etc/spiderclaw/keys/`, owned by root, permission `600` — only the root user can read them
- **SCGN Genesis bundle** ties the keys to this specific node's hardware fingerprint — keys cannot be reused on another device
- **Egress guard** (`ENCLAVE_OFFLINE=1`) blocks all outbound network traffic after first-boot completes — no data leaves the Pi
- **No data leaves the device** — all AI inference runs locally through Ollama

---

Need help? **kojie@guardianposse.com**
