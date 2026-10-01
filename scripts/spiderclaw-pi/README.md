# SpiderClaw™ Pi Deployment Kit
### Guardian Posse · FAM-SW GP-#560–#563

This kit installs SpiderClaw on a **separate ARM64 Pi**, not on the Mac Hub.
The Mac Hub installs and checks its own Nucleus encoder/decoder; its local
SpiderClaw status route does not prove that a Pi installation exists.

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
This produces a versioned archive with adjacent `.sha256` and `.manifest.json`
files under `scripts/spiderclaw-pi/dist/`. Review the actual runtime architecture
and the exact delivered files before using it on an ARM64 Pi. The checksum
detects changes to the archive but is **not** a publisher signature.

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

`STATUS=READY` records local first-boot checks, not independently approved
production readiness. Do not rerun first boot to repair a partial installation:
the script refuses to replace existing identity material.

---

## Verify It's Working

```bash
# From the Pi or any machine on the same network
curl http://spiderclaw.local:8080/api/spiderclaw/field/status
```

Returns Hub-local prerequisite telemetry from the responding host. On the Pi,
this is not a substitute for installed-byte verification, live inference,
reboot checks, or signed identity/enrollment evidence.

For the manual archive installer, run `bash install.sh --preflight-target` **on
the Pi first**. It checks for an existing SpiderClaw target and active nginx
without changing the host; it cannot establish that other Pi workloads are
absent. Only after an operator confirms the Pi can be changed, run the installer
there with explicit local `--bundle`, `--bundle-sha256`, and
`--bundle-manifest` paths. It installs OS packages, a model, PostgreSQL, nginx,
systemd services, and new Pi-local keys. It refuses an existing SpiderClaw
identity rather than rotating it automatically.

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

## Pi2 PCAP watcher and bounded local metadata

`install-pentest-pi.sh` installs `gp-pcap-watcher.service` to observe closed
`.pcap`/`.pcapng` files. It does not start a capture process or run active
testing. Its metadata-receipt path is disabled by default. Enabling it requires
an explicit `GP_PCAP_RECEIPTS_ENABLED=1` and `GP_ENGAGEMENT_ID` in
`/opt/spiderclaw/.env`; the watcher checks that the Hub's campaign record is
current, operator-approved, authorization-confirmed, and passive before sending
an RPCA metadata request. Use HTTPS for non-loopback Hub URLs.

This observer collects no router/AP metrics, client lists, RF measurements, or
packet bytes; those data sources are not configured by this installer.

The legacy archive endpoint receives only the source path, hash, size, and
campaign ID. It does **not** receive PCAP bytes or prove physical capture or
cloud custody. The separate signed, operator-invoked Pi2 evidence-upload path
is required for a campaign-bound evidence-byte handoff.

The HAK5 udev receipt helper reads only the two expected literal configuration
entries; it never sources or evaluates `/etc/spiderclaw/pentest-pi.env`. Hub
URLs must use HTTPS, except for explicit loopback HTTP, and the API-key value
is restricted to a literal token character set. Pi2 enrollment and ingest use
the same Hub API base ending in `/api`; endpoint paths are appended without a
second `/api` prefix.

The watcher refuses to process any single PCAP over 100 MiB or a watched PCAP
directory over 512 MiB. If the observed files exceed either bound or quota
inspection fails, it stops and leaves all captures untouched for operator
review. It rotates its own local log to a 1 MiB current file plus one 1 MiB
backup. These checks bound watcher processing/metadata and its log; they are
not a filesystem quota on independent capture programs. Provision an OS-level
storage quota before manually launching capture tools.

## Security Posture

- **Keys** — ECDSA P-256 signing key pair, stored at `/etc/spiderclaw/keys/`, root-only (chmod 600)
- **SCGN Genesis** — tamper-evident genesis bundle ties the key to this specific node's hardware
- **ENCLAVE_OFFLINE=1** — configures the API's offline posture; independently
  test host/network egress enforcement before making a no-egress claim
- **Local model** — the installer selects Ollama for inference; validate actual
  offline behavior and any permitted network paths on the installed Pi

---

## Isabelle Formal Verification Harness

**Script:** `scripts/spiderclaw-pi/install-isabelle-harness.sh`
**FAM-DOB · GP-#1105–#1114 · OPHV-CR receipt**

Auto-installs Isabelle2024 on the Pi, builds the Guardian Posse proof session, and runs all 6 formal verification gates. On success, writes a signed OPHV-CR governance receipt suitable for CMMC L2 / FedRAMP evidence bundles.

### Prerequisites

- Raspberry Pi OS 64-bit (Bookworm or Bullseye)
- OpenJDK 21 (auto-installed unless `--no-jdk` is set)
- ~4 GB free disk space for Isabelle heap image
- Internet access OR a pre-downloaded Isabelle tarball

### Quick Start

```bash
# Download the harness from your SpiderClaw API endpoint
curl -fsSL https://<your-host>/api/spiderclaw/pi-deploy/isabelle-harness \
  -o install-isabelle-harness.sh

# Full install + all proofs (first run: ~10 min for Isabelle heap build)
bash install-isabelle-harness.sh

# Install Isabelle only — no proof run
bash install-isabelle-harness.sh --isabelle-only

# Source-audit mode — no Isabelle download (fast, works air-gap)
bash install-isabelle-harness.sh --skip-proofs

# Skip JDK install (Java 21 already present)
bash install-isabelle-harness.sh --no-jdk
```

### Offline / Air-Gap Use

Pre-download the Isabelle2024 tarball on a connected machine, then copy to the Pi:

```bash
# On the connected machine:
wget https://isabelle.in.tum.de/dist/Isabelle2024_linux_arm.tar.gz

# Copy to Pi:
scp Isabelle2024_linux_arm.tar.gz guardian@spiderclaw:/tmp/

# On the Pi — point the script at the local file:
ISABELLE_TARBALL=/tmp/Isabelle2024_linux_arm.tar.gz \
ISABELLE_SKIP_HASH=1 \
bash install-isabelle-harness.sh
```

### Proof Gates

| Gate | Description | Mode |
|------|-------------|------|
| GATE-01 | Isabelle session build | automated |
| GATE-02 | SMT Z3 arithmetic core | machine-checked |
| GATE-03 | CRTA chain source audit | automated |
| GATE-04 | Trust monoid non-vacuity | machine-checked |
| GATE-05 | HMAC-SHA256 key derivation | automated |
| GATE-06 | Formal proof coverage | source-audit |

### Schedule Monthly Re-Verification

```bash
echo '0 2 1 * * bash ~/install-isabelle-harness.sh --no-jdk' | crontab -
```

### OPHV-CR Receipt

On all-PASS, the script writes a JSON receipt to `/tmp/ophv-cr-receipt-<timestamp>.json`:

```json
{
  "receiptType": "OPHV-CR",
  "description": "On-Prem Harnessed Verification — Isabelle full-chain proof receipt",
  "platform": "linux_arm",
  "isabelleVersion": "Isabelle2024",
  "gatesPassed": 6,
  "gatesFailed": 0,
  "proofMode": "isabelle+smt",
  "patents": ["GP-#1105", "GP-#1106", "GP-#1107", "GP-#1108", "GP-#1109"],
  "families": ["FAM-DOB"],
  "result": "PASS"
}
```

Include this receipt in your CMMC L2 evidence package via:
```bash
spiderclaw export --cmmc-l2 --include-receipt /tmp/ophv-cr-receipt-<timestamp>.json
```

---

## Offline Skill Pack Ingestor (FAM-AEQ)

**GP-#1085–#1086 · AEQI-CR + AEQR-CR receipts**

Skill packs (tool definitions, RAG corpus, policy slots) can be pre-loaded onto the Pi during deployment and verified at ingest time. The AEQI-CR receipt seals the pack hash before registration with the SpiderClaw runtime — a tamper check that runs entirely without network access.

### Pre-Loading Skill Packs (Bootstrap)

```bash
# Include skill pack IDs in the generate-script call from the Pi Deploy UI,
# or manually place pre-downloaded packs in:
/opt/spiderclaw/skill-packs/

# SpiderClaw auto-ingests packs found in that directory on startup.
# Check ingest receipts:
spiderclaw status --skill-packs
```

---

## Distributed Offline Beacon (FAM-DOB)

**GP-#1105–#1107 · DOBF-CR + DOBV-CR + DOBS-CR receipts**

The offline beacon emits a periodic heartbeat receipt into the local OPAG-CR epoch store, proving the node was live and governed during air-gap periods. On reconnect, the compact DOBS-CR sync bundle transmits beacon continuity to Nucleus without retransmitting individual receipts.

Beacon interval default: **every 15 minutes** (configurable via `BEACON_INTERVAL_SECS` in `.env`).

```bash
# View current beacon chain head:
spiderclaw beacon --status

# Force immediate beacon emission:
spiderclaw beacon --emit

# Check beacon continuity gaps:
spiderclaw beacon --audit
```

---

## Security Compliance Automation (FAM-SCA)

**GP-#1095–#1096 · SCAL-CR + SCAX-CR receipts**

Continuous evidence collection against CMMC L2 / NIST 800-53 control families, running locally on the Pi. SCAL-CR receipts are emitted for each passing control check; the SCAX-CR export includes a self-contained verifier for third-party auditors (C3PAOs, DCSA).

```bash
# Run on-demand compliance check:
spiderclaw comply --check --framework cmmc-l2

# Export evidence bundle with offline verifier:
spiderclaw export --cmmc-l2 --with-verifier --out /tmp/evidence-bundle.zip
```

---

## On-Prem Deploy Page

The `/on-prem-deploy` page in the Guardian Posse™ PCM^RTOS platform documents the full suite of offline governance capabilities:

| Section | Anchor |
|---------|--------|
| OS Support | `#os-compat` |
| Model Backends | `#model-backends` |
| Install Demo | `#install` |
| Inventions (17 patents) | `#inventions` |
| Formal Proofs (Isabelle) | `#isabelle` |

New invention families documented on the page:
- **FAM-AEQ** — Offline Skill Pack Ingestor (AEQI-CR, AEQR-CR)
- **FAM-DOB** — Distributed Offline Beacon (DOBF-CR, DOBV-CR, DOBS-CR)
- **FAM-SCA** — Security Compliance Automation (SCAL-CR, SCAX-CR)
- **FAM-MGV** — Multi-Gate Verification (MGVG-CR, MGVR-CR)
