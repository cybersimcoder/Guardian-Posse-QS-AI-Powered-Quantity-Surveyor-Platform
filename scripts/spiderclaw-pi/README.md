# SpiderClaw™ Pi Deployment Kit
### Guardian Posse · FAM-SW GP-#560–#563

Plug in the Raspberry Pi 5 → SpiderClaw starts automatically.

---

## Hardware Required

| Item | Spec | Where to get |
|------|------|--------------|
| **Raspberry Pi 5** | **8 GB model** | raspberrypi.com |
| MicroSD card | 64 GB+ Class 10 / A2 | Any electronics store |
| USB-C power supply | Official Pi 5 27W PSU | raspberrypi.com |
| Ethernet cable | Cat 5e+ | Any |
| Case (optional) | Pi 5 active cooler case | raspberrypi.com |

**Why 8 GB?** The 8 GB board runs `llama3.1:8b` — the full 8-billion parameter model. The 4 GB board is limited to `llama3.2:3b`. Both work; 8 GB gives noticeably better outputs.

---

## Step-by-Step: Build Your SD Card

### Step 1 — Flash Pi OS
1. Download [Raspberry Pi Imager](https://www.raspberrypi.com/software/)
2. Choose **Raspberry Pi 5** → **Raspberry Pi OS Lite (64-bit)**
3. Click the **gear icon (⚙)** and set:
   - Hostname: `spiderclaw`
   - Enable SSH ✓
   - Username: `guardian` / Password: (your choice)
   - Configure WiFi if needed
4. Flash to your SD card

### Step 2 — Build the App Bundle
From the repo root on your build machine:
```bash
bash scripts/spiderclaw-pi/bundle-app.sh
```
This produces `scripts/spiderclaw-pi/dist/spiderclaw-bundle.tar.gz`.

### Step 3 — Prep the SD Card
SD card is still in your machine (Pi Imager leaves it mounted):
```bash
# macOS (Pi Imager mounts as /Volumes/bootfs and /Volumes/rootfs)
bash scripts/spiderclaw-pi/prep-sdcard.sh /Volumes/bootfs /Volumes/rootfs

# Linux
sudo mount /dev/sdb1 /mnt/boot && sudo mount /dev/sdb2 /mnt/root
bash scripts/spiderclaw-pi/prep-sdcard.sh /mnt/boot /mnt/root
```

### Step 4 — Deliver to Customer
- Eject SD card
- Insert into Pi 5
- Plug in ethernet and power
- **Done.** First-boot setup runs automatically in background.

---

## What Happens on First Boot

| Time | Phase | What's happening |
|------|-------|-----------------|
| 0–2 min | Site Lace | Pi discovers network, detects RAM, selects model |
| 2–5 min | Node + Ollama | Installs Node.js 20 and Ollama (needs internet once) |
| 5–20 min | Model Pull | Downloads `llama3.1:8b` (~5 GB) over ethernet |
| 20–21 min | Key Provision | Generates ECDSA P-256 SCGN genesis signing keys |
| 21 min | Launch | SpiderClaw service starts, runs on every future boot |

After first boot, **no internet is required**. The Pi runs fully offline.

---

## Monitor Progress

SSH in while setup is running:
```bash
ssh guardian@spiderclaw.local
sudo tail -f /var/log/spiderclaw-firstboot.log
```

Or read the status file from any computer (boot partition is readable):
```
cat /boot/firmware/spiderclaw-status.txt
```

When you see `STATUS=READY`, SpiderClaw is running.

---

## Verify It's Working

```bash
# From the Pi or any machine on the same network
curl http://spiderclaw.local:8080/api/spiderclaw/field/status
```

Returns JSON with model health, key status, hardware info, and current boot phase.

---

## File Layout on the Pi

```
/opt/spiderclaw/          ← app bundle
/etc/spiderclaw/keys/     ← SCGN signing keys + genesis bundle
/var/log/spiderclaw-firstboot.log
/boot/firmware/spiderclaw-status.txt   ← readable from any computer
```

---

## Environment Variables

Set in `/opt/spiderclaw/.env` (written automatically by firstboot-setup.sh):

| Variable | Default | Description |
|----------|---------|-------------|
| `AI_PROVIDER_DEFAULT` | `local` | Always `local` on Pi |
| `AI_LOCAL_BASE_URL` | `http://localhost:11434/v1` | Ollama endpoint |
| `AI_LOCAL_MODEL` | auto-selected | `llama3.1:8b` (8GB) or `llama3.2:3b` (4GB) |
| `ENCLAVE_OFFLINE` | `1` | Enables egress guard — no outbound network |
| `PORT` | `8080` | SpiderClaw API port |

---

## Service Commands (on the Pi)

```bash
sudo systemctl status spiderclaw
sudo systemctl restart spiderclaw
sudo journalctl -u spiderclaw -f
```

---

## Security Posture

- **Keys** — ECDSA P-256 signing key pair, stored at `/etc/spiderclaw/keys/`, root-only (chmod 600)
- **SCGN Genesis** — tamper-evident genesis bundle ties the key to this specific node's hardware
- **ENCLAVE_OFFLINE=1** — egress guard blocks all outbound network after first-boot setup completes
- **No data leaves the Pi** — all AI inference runs locally via Ollama
