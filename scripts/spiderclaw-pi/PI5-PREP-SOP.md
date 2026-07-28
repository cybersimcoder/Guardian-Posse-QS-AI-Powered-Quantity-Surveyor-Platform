# Raspberry Pi 5 — Preparation SOP
### Guardian Posse™ SpiderClaw Field Node
**Document ID:** GP-PI5-PREP-001 · Rev 1.0 · 2026-07-28

This is the authoritative pre-install checklist. Complete every step in order.
Fill in the **Result** column as you go. Do not skip to the installer until every
row in every table is checked.

The installer (SMOKE_TEST_RUNBOOK.md) takes over at the end of this document.

---

## 0 — Hardware checklist

One row per Pi. Confirm before opening the imager.

| Item | Required spec | Pi 1 ✓ | Pi 2 ✓ |
|------|--------------|--------|--------|
| Raspberry Pi 5 | 8 GB model (4 GB minimum) | ☐ | ☐ |
| MicroSD card | 64 GB+, A2-rated (look for A2 on the card) | ☐ | ☐ |
| USB-C power supply | 27W (official Pi 5 PSU strongly recommended) | ☐ | ☐ |
| Ethernet cable | Cat 5e or better, long enough to reach your router | ☐ | ☐ |
| Heatsink / active cooler | Pi 5 active cooler case recommended (board runs hot) | ☐ | ☐ |
| Build machine | Mac or Linux laptop with SD card reader, on same LAN | ☐ | — |

> **Why 8 GB?** The installer auto-selects `llama3.1:8b` on 8 GB boards.
> On 4 GB it drops to `llama3.2:3b`. Both work; 8 GB gives noticeably better output.

> **Why A2?** A2 cards sustain the random I/O the database needs. Cheap cards
> will work but will be measurably slower under load.

**Record board info now** (printed on the board or Raspberry Pi packaging):

| Field | Pi 1 | Pi 2 |
|-------|------|------|
| Board revision (e.g. "Raspberry Pi 5 Model B Rev 1.0") | | |
| RAM (GB) | | |
| SD card brand / size | | |

---

## 1 — Assemble hardware

Do this for each Pi before flashing.

| Step | Action | Pi 1 ✓ | Pi 2 ✓ |
|------|--------|--------|--------|
| 1.1 | Attach heatsink or seat the board in the active cooler case | ☐ | ☐ |
| 1.2 | Insert SD card (do NOT power on yet — card goes in blank) | ☐ | ☐ |
| 1.3 | Connect ethernet cable to Pi (other end to router/switch) | ☐ | ☐ |
| 1.4 | Leave power cable unplugged until Step 3 | ☐ | ☐ |

---

## 2 — Flash the OS (build machine)

Use **Raspberry Pi Imager** (free download at raspberrypi.com/software).
Repeat for each SD card — do one at a time.

### 2.1 Download and open Imager

| Step | Action | Done |
|------|--------|------|
| 2.1.1 | Download Pi Imager for your OS: https://www.raspberrypi.com/software/ | ☐ |
| 2.1.2 | Open Raspberry Pi Imager | ☐ |

### 2.2 Configure Pi 1 SD card

| Step | Setting | Value | Done |
|------|---------|-------|------|
| 2.2.1 | Choose Device | **Raspberry Pi 5** | ☐ |
| 2.2.2 | Choose OS | **Raspberry Pi OS Lite (64-bit)** — Bookworm | ☐ |
| 2.2.3 | Choose Storage | Your SD card (double-check — this will erase it) | ☐ |
| 2.2.4 | Click ⚙ (Edit Settings) → General tab: | | |
| | Hostname | `spiderclaw` | ☐ |
| | Username | `guardian` | ☐ |
| | Password | (choose and record below) | ☐ |
| | Configure WiFi | Only if no ethernet — prefer ethernet | ☐ |
| | Set locale / timezone | Your timezone | ☐ |
| 2.2.5 | Click ⚙ → Services tab: | | |
| | Enable SSH | ✓ checked | ☐ |
| | Use password authentication | ✓ selected | ☐ |
| 2.2.6 | Click Save, then Write | | ☐ |
| 2.2.7 | Wait for flash + verify to complete | "Write Successful" dialog | ☐ |
| 2.2.8 | Eject SD card safely, label it **Pi 1** | | ☐ |

**Pi 1 password (record here — this is the SSH login):** `_______________________`

> **Do NOT use the same password on both Pis.** Each node should have its own
> credential. The installer generates separate cryptographic keys regardless.

### 2.3 Configure Pi 2 SD card

Repeat Step 2.2 with one change:

| Setting | Pi 2 value |
|---------|-----------|
| Hostname | `spiderclaw-2` |
| Username | `guardian` |
| Password | (different from Pi 1 — record below) |

Flash, verify, eject, label **Pi 2**.

**Pi 2 password:** `_______________________`

---

## 3 — First power-on and network verification

### 3.1 Boot Pi 1

| Step | Action | Result |
|------|--------|--------|
| 3.1.1 | Insert the Pi 1 SD card | ☐ |
| 3.1.2 | Plug in ethernet (confirmed connected to router in Step 1.3) | ☐ |
| 3.1.3 | Plug in USB-C power — green power LED should light immediately | ☐ |
| 3.1.4 | Wait 60 seconds for first-boot expansion and SSH to come up | ☐ |
| 3.1.5 | From build machine: `ping -c 3 spiderclaw.local` — should reply | ☐ |
| 3.1.6 | SSH in: `ssh guardian@spiderclaw.local` — accept host key, enter password | ☐ |
| 3.1.7 | Run: `uname -m` — should print `aarch64` | ☐ |
| 3.1.8 | Run: `free -m \| awk '/Mem/{print $2}'` — record total RAM below | ☐ |
| 3.1.9 | Run: `df -h /` — confirm at least 50 GB free | ☐ |

**Pi 1 — observed values:**

| Field | Value |
|-------|-------|
| IP address (`hostname -I`) | |
| Total RAM (MB) | |
| Free disk space | |
| OS version (`cat /etc/os-release \| grep PRETTY`) | |

> If `ping spiderclaw.local` fails: check your router's DHCP table for a new
> device named "spiderclaw", or connect a monitor to the Pi's HDMI port to see
> if it booted. Most failures here are a bad SD card write — re-flash.

### 3.2 Boot Pi 2

| Step | Action | Result |
|------|--------|--------|
| 3.2.1 | Insert the Pi 2 SD card, plug in ethernet and power | ☐ |
| 3.2.2 | Wait 60 seconds | ☐ |
| 3.2.3 | `ping -c 3 spiderclaw-2.local` — should reply | ☐ |
| 3.2.4 | `ssh guardian@spiderclaw-2.local` | ☐ |
| 3.2.5 | `uname -m` → `aarch64` | ☐ |
| 3.2.6 | Record IP, RAM, free disk | ☐ |

**Pi 2 — observed values:**

| Field | Value |
|-------|-------|
| IP address | |
| Total RAM (MB) | |
| Free disk space | |

---

## 4 — OS update (on each Pi)

Run on Pi 1 first, then Pi 2. This takes 2–5 minutes each with a fast connection.
Do this while the other Pi is booting.

```bash
# SSH into the Pi, then:
sudo apt update
sudo apt upgrade -y
sudo apt autoremove -y
```

| Check | Pi 1 | Pi 2 |
|-------|------|------|
| `apt update` completed without errors | ☐ | ☐ |
| `apt upgrade -y` completed | ☐ | ☐ |
| No broken packages reported | ☐ | ☐ |

> **Do not reboot yet.** The installer will manage any reboot timing.
> If apt says a reboot is required, note it but continue — the installer handles it.

---

## 5 — Verify connectivity from build machine

Run these from your build machine (not on the Pi) to confirm both Pis are
reachable for the scp steps in the installer runbook.

```bash
# Ping both Pis
ping -c 1 spiderclaw.local && echo "Pi 1 OK"
ping -c 1 spiderclaw-2.local && echo "Pi 2 OK"

# Confirm SSH works without entering password (optional but speeds things up)
# If you haven't set up SSH keys, skip this — password auth is fine
ssh-keygen -R spiderclaw.local 2>/dev/null; true
ssh-keygen -R spiderclaw-2.local 2>/dev/null; true
```

| Check | Result |
|-------|--------|
| Pi 1 responds to ping from build machine | ☐ PASS / ☐ FAIL |
| Pi 2 responds to ping from build machine | ☐ PASS / ☐ FAIL |
| SSH to Pi 1 works (no auth errors) | ☐ PASS / ☐ FAIL |
| SSH to Pi 2 works (no auth errors) | ☐ PASS / ☐ FAIL |

---

## 6 — Build the app bundle (build machine)

This step happens on the build machine. It compiles the Guardian Posse software
and packages it into a single file that will be copied to both Pis.

Run from the repo root:

```bash
bash scripts/spiderclaw-pi/bundle-app.sh
```

This builds:
- SpiderClaw API server (Node.js backend)
- Guardian Posse QS web app
- Guardian Posse PCM^RTOS web app
- Nuclear Decommissioning Tools
- Verified Legal AI

Expected time: **5–15 minutes** (web apps take most of the time).

Expected output ends with:
```
  ✓ Bundle: scripts/spiderclaw-pi/dist/spiderclaw-bundle.tar.gz (NNN MB)
```

| Check | Expected | Result |
|-------|----------|--------|
| `bundle-app.sh` exits 0 | ✓ | ☐ |
| `scripts/spiderclaw-pi/dist/spiderclaw-bundle.tar.gz` exists | ✓ | ☐ |
| Bundle size > 50 MB | Confirms web apps included | ☐ |

---

## 7 — Copy bundle to both Pis

Replace the hostnames below with your actual Pi hostnames or IP addresses.

```bash
BUNDLE=scripts/spiderclaw-pi/dist/spiderclaw-bundle.tar.gz

# Pi 1
scp "$BUNDLE"                                   guardian@spiderclaw.local:/tmp/spiderclaw-bundle.tar.gz
scp scripts/spiderclaw-pi/install.sh            guardian@spiderclaw.local:/tmp/install.sh
scp scripts/spiderclaw-pi/provision-keys.mjs    guardian@spiderclaw.local:/tmp/provision-keys.mjs
scp scripts/spiderclaw-pi/spiderclaw-nginx.conf guardian@spiderclaw.local:/tmp/spiderclaw-nginx.conf
scp scripts/spiderclaw-pi/spiderclaw.service    guardian@spiderclaw.local:/tmp/spiderclaw.service
scp scripts/spiderclaw-pi/wait-for-ollama.sh    guardian@spiderclaw.local:/tmp/wait-for-ollama.sh
scp scripts/spiderclaw-pi/smoke-test.sh         guardian@spiderclaw.local:/tmp/smoke-test.sh

# Pi 2 (same files, different host)
scp "$BUNDLE"                                   guardian@spiderclaw-2.local:/tmp/spiderclaw-bundle.tar.gz
scp scripts/spiderclaw-pi/install.sh            guardian@spiderclaw-2.local:/tmp/install.sh
scp scripts/spiderclaw-pi/provision-keys.mjs    guardian@spiderclaw-2.local:/tmp/provision-keys.mjs
scp scripts/spiderclaw-pi/spiderclaw-nginx.conf guardian@spiderclaw-2.local:/tmp/spiderclaw-nginx.conf
scp scripts/spiderclaw-pi/spiderclaw.service    guardian@spiderclaw-2.local:/tmp/spiderclaw.service
scp scripts/spiderclaw-pi/wait-for-ollama.sh    guardian@spiderclaw-2.local:/tmp/wait-for-ollama.sh
scp scripts/spiderclaw-pi/smoke-test.sh         guardian@spiderclaw-2.local:/tmp/smoke-test.sh
```

| Check | Pi 1 | Pi 2 |
|-------|------|------|
| All 7 `scp` commands completed with no errors | ☐ | ☐ |
| `ls /tmp/spiderclaw-bundle.tar.gz` on Pi confirms file present | ☐ | ☐ |

---

## 8 — Hand off to installer runbook

All pre-install steps are now complete. Continue with:

```
scripts/spiderclaw-pi/SMOKE_TEST_RUNBOOK.md — Steps 3 through 9
```

That document covers:
- Running the installer on each Pi (Steps 3–4)
- Running the smoke test (Step 5)
- Reboot verification (Step 6)
- Key isolation check (Step 7)
- Air-gap test (Step 8)
- Isabelle formal verification, if needed (Step 9)

---

## Quick reference — what the installer does

So you know what to expect during the 10–20 minute install:

| Phase | What's happening | Approx time |
|-------|-----------------|-------------|
| Phase 1 — Site Lace | Detects Pi model and RAM, selects AI model | < 1 min |
| Phase 2 — Dependencies | Installs Node.js 20, nginx, Ollama | 2–5 min |
| Phase 2b — Database | Installs PostgreSQL, creates DB and user | 1–2 min |
| Phase 3 — Model pull | Downloads `llama3.1:8b` (~5 GB) or `llama3.2:3b` (~2 GB) | 5–15 min |
| Phase 4 — Keys | Generates ECDSA P-256 SCGN genesis signing keys | < 1 min |
| Phase 5 — .env | Writes config file (locked 600) | < 1 min |
| Phase 6 — Web apps | Deploys static files to nginx | < 1 min |
| Phase 7 — Launch | Starts SpiderClaw systemd service | < 1 min |
| Phase 8 — Source audit | Runs CRTA chain source audit | < 1 min |

Model pull (Phase 3) is the long step. On a fast ethernet connection to a good
router, llama3.1:8b takes about 8–12 minutes. On WiFi or a slow connection, it
can take 30+ minutes. Use wired ethernet.

---

## Troubleshooting

| Symptom | Most likely cause | Fix |
|---------|-----------------|-----|
| `ping spiderclaw.local` fails | Pi hasn't booted or SD not seated | Wait 2 more min; reseat SD; check power LED |
| SSH hangs or refuses | SSHD not started yet / wrong hostname | Try by IP: `ssh guardian@<IP>` |
| `apt upgrade` shows errors | Mirror down or corrupted | `sudo apt --fix-broken install` then retry |
| Bundle build fails | Missing dependency in repo | Check `pnpm install` ran clean; re-run |
| `scp` fails with "no such file" | SD card space issue | `df -h /` on Pi — clear space or use bigger card |
| Phase 3 stalls at model pull | Slow / interrupted network | Use wired ethernet; if pull dies, re-run installer |

---

## Sign-off

| Field | Pi 1 | Pi 2 |
|-------|------|------|
| Hostname confirmed | | |
| IP address confirmed | | |
| OS updated | ☐ | ☐ |
| Bundle copied successfully | ☐ | ☐ |
| Ready for installer | ☐ | ☐ |
| Prepared by | | |
| Date | | |
