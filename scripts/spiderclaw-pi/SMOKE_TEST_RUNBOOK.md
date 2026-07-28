# SpiderClaw™ Pi Smoke Test Runbook
### Two-Node Production Readiness Check
Guardian Posse · FAM-SW GP-#560–#563

---

## What this runbook covers

End-to-end procedure to take two Raspberry Pis from raw Pi OS to a
fully verified, production-packaged SpiderClaw deployment. Every step
is recordable — fill in the **Result** column of each table as you go.

**Target hardware:** Raspberry Pi 5 (8 GB recommended) or Pi 4 (4 GB minimum).
Pi OS (64-bit Bookworm) already flashed with SSH enabled.

---

## Pre-flight checklist (build machine)

| # | Check | Status |
|---|-------|--------|
| B1 | Repo is up to date (`git pull`) | ☐ |
| B2 | `pnpm install` runs clean in repo root | ☐ |
| B3 | API server builds: `pnpm --filter @workspace/api-server run build` | ☐ |
| B4 | `node --version` ≥ 20 on build machine | ☐ |
| B5 | Both Pis are powered on, SSH accessible from build machine | ☐ |
| B6 | Both Pis are on the same LAN as the build machine | ☐ |

---

## Step 1 — Build the app bundle (build machine)

Run once; both Pis use the same bundle.

```bash
# Full bundle: API + all web apps (Guardian QS, PCM^RTOS, Nuclear Tools, Verified Legal AI)
bash scripts/spiderclaw-pi/bundle-app.sh

# API-only bundle (faster, skip web apps):
# bash scripts/spiderclaw-pi/bundle-app.sh --api-only
```

**Expected output:**
```
▶ Building API server (production)
  ✓ API server build complete
▶ Building Guardian Posse QS …
  ✓ guardian-qs → …/stage-web/guardian-qs
▶ Building Guardian Posse PCM^RTOS …
  ✓ guardianposse-grid → …
▶ Building Nuclear Decommissioning Tools …
  ✓ kojie-tools (nuclear) → …
▶ Building Verified Legal AI …
  ✓ verified-legal-ai → …
▶ Packaging bundle
  ✓ Bundle: scripts/spiderclaw-pi/dist/spiderclaw-bundle.tar.gz (NNN MB)
```

| Check | Expected | Result |
|-------|----------|--------|
| `scripts/spiderclaw-pi/dist/spiderclaw-bundle.tar.gz` exists | ✓ | ☐ |
| Bundle size > 50 MB (confirms web apps included) | ✓ | ☐ |

---

## Step 2 — Copy bundle to both Pis

Replace `guardian@pi-1.local` and `guardian@pi-2.local` with the actual
hostnames or IPs shown by `ping spiderclaw.local` (or the IP on your router).

```bash
BUNDLE=scripts/spiderclaw-pi/dist/spiderclaw-bundle.tar.gz

# Pi 1
scp "$BUNDLE" guardian@pi-1.local:/tmp/spiderclaw-bundle.tar.gz
scp scripts/spiderclaw-pi/install.sh guardian@pi-1.local:/tmp/install.sh
scp scripts/spiderclaw-pi/provision-keys.mjs guardian@pi-1.local:/tmp/provision-keys.mjs
scp scripts/spiderclaw-pi/spiderclaw-nginx.conf guardian@pi-1.local:/tmp/spiderclaw-nginx.conf
scp scripts/spiderclaw-pi/spiderclaw.service guardian@pi-1.local:/tmp/spiderclaw.service
scp scripts/spiderclaw-pi/wait-for-ollama.sh guardian@pi-1.local:/tmp/wait-for-ollama.sh
scp scripts/spiderclaw-pi/smoke-test.sh guardian@pi-1.local:/tmp/smoke-test.sh

# Pi 2 (repeat)
scp "$BUNDLE" guardian@pi-2.local:/tmp/spiderclaw-bundle.tar.gz
scp scripts/spiderclaw-pi/install.sh guardian@pi-2.local:/tmp/install.sh
scp scripts/spiderclaw-pi/provision-keys.mjs guardian@pi-2.local:/tmp/provision-keys.mjs
scp scripts/spiderclaw-pi/spiderclaw-nginx.conf guardian@pi-2.local:/tmp/spiderclaw-nginx.conf
scp scripts/spiderclaw-pi/spiderclaw.service guardian@pi-2.local:/tmp/spiderclaw.service
scp scripts/spiderclaw-pi/wait-for-ollama.sh guardian@pi-2.local:/tmp/wait-for-ollama.sh
scp scripts/spiderclaw-pi/smoke-test.sh guardian@pi-2.local:/tmp/smoke-test.sh
```

| Check | Pi 1 | Pi 2 |
|-------|------|------|
| `scp` all files completed without errors | ☐ | ☐ |

---

## Step 3 — Install on Pi 1

SSH into Pi 1 and run the installer.

```bash
# SSH in
ssh guardian@pi-1.local

# On Pi 1:
# Move bundle to expected location
sudo mkdir -p /boot/firmware
sudo cp /tmp/spiderclaw-bundle.tar.gz /boot/firmware/spiderclaw-bundle.tar.gz

# Create the script directory structure the installer expects
mkdir -p /tmp/spiderclaw-install
cp /tmp/install.sh /tmp/spiderclaw-install/install.sh
cp /tmp/provision-keys.mjs /tmp/spiderclaw-install/provision-keys.mjs
cp /tmp/spiderclaw-nginx.conf /tmp/spiderclaw-install/spiderclaw-nginx.conf
cp /tmp/spiderclaw.service /tmp/spiderclaw-install/spiderclaw.service
cp /tmp/wait-for-ollama.sh /tmp/spiderclaw-install/wait-for-ollama.sh

# Run installer (this takes 10–20 min for model pull)
sudo bash /tmp/spiderclaw-install/install.sh
```

> **Tip:** Monitor progress in a second terminal:
> ```bash
> ssh guardian@pi-1.local sudo journalctl -u spiderclaw -f
> ```

### Pi 1 install log — record results

| Phase | Description | Time (mm:ss) | Result |
|-------|-------------|--------------|--------|
| Phase 1 | Site Lace: hardware detected, model selected | — | ☐ |
| Phase 2 | Node.js 20, nginx, Ollama installed | — | ☐ |
| Phase 2b | PostgreSQL installed + DB provisioned | — | ☐ |
| Phase 3 | Model pull complete (`llama3.1:8b` or `llama3.2:3b`) | — | ☐ |
| Phase 4 | SCGN keys generated | — | ☐ |
| Phase 5 | `.env` written | — | ☐ |
| Phase 6 | Web apps deployed via nginx | — | ☐ |
| Phase 7 | SpiderClaw service started | — | ☐ |
| Phase 8 | Isabelle source-audit complete | — | ☐ |
| Summary | "SpiderClaw™ Deployment Complete" printed | — | ☐ |

**Record the Pi 1 summary output:**

```
Board  : ___________________________________________
Model  : ___________________________________________
IP     : ___________________________________________
API    : http://___________:8080/api/spiderclaw/field/status
```

---

## Step 4 — Install on Pi 2

Same procedure as Step 3 with Pi 2. Each Pi generates its own unique SCGN
genesis key — do not copy key material between nodes.

```bash
ssh guardian@pi-2.local

sudo mkdir -p /boot/firmware
sudo cp /tmp/spiderclaw-bundle.tar.gz /boot/firmware/spiderclaw-bundle.tar.gz

mkdir -p /tmp/spiderclaw-install
cp /tmp/install.sh /tmp/spiderclaw-install/install.sh
cp /tmp/provision-keys.mjs /tmp/spiderclaw-install/provision-keys.mjs
cp /tmp/spiderclaw-nginx.conf /tmp/spiderclaw-install/spiderclaw-nginx.conf
cp /tmp/spiderclaw.service /tmp/spiderclaw-install/spiderclaw.service
cp /tmp/wait-for-ollama.sh /tmp/spiderclaw-install/wait-for-ollama.sh

sudo bash /tmp/spiderclaw-install/install.sh
```

### Pi 2 install log — record results

| Phase | Description | Time (mm:ss) | Result |
|-------|-------------|--------------|--------|
| Phase 1 | Site Lace: hardware detected, model selected | — | ☐ |
| Phase 2 | Node.js 20, nginx, Ollama installed | — | ☐ |
| Phase 2b | PostgreSQL installed + DB provisioned | — | ☐ |
| Phase 3 | Model pull complete | — | ☐ |
| Phase 4 | SCGN keys generated | — | ☐ |
| Phase 5 | `.env` written | — | ☐ |
| Phase 6 | Web apps deployed via nginx | — | ☐ |
| Phase 7 | SpiderClaw service started | — | ☐ |
| Phase 8 | Isabelle source-audit complete | — | ☐ |
| Summary | "SpiderClaw™ Deployment Complete" printed | — | ☐ |

**Record the Pi 2 summary output:**

```
Board  : ___________________________________________
Model  : ___________________________________________
IP     : ___________________________________________
API    : http://___________:8080/api/spiderclaw/field/status
```

---

## Step 5 — Run smoke-test.sh on both Pis

```bash
# Pi 1
ssh guardian@pi-1.local
sudo bash /tmp/smoke-test.sh --json
# Copy the JSON report back:
# scp guardian@pi-1.local:/tmp/sc-smoke-*.json ./pi-1-smoke-result.json

# Pi 2
ssh guardian@pi-2.local
sudo bash /tmp/smoke-test.sh --json
# scp guardian@pi-2.local:/tmp/sc-smoke-*.json ./pi-2-smoke-result.json
```

### Smoke test results — Pi 1

Record the final summary printed by `smoke-test.sh`:

| Check ID | Description | Result |
|----------|-------------|--------|
| SCSL-CR arch | Receipt arch matches kernel | ☐ PASS / ☐ FAIL |
| SCSL-CR model | Selected model recorded | ☐ PASS / ☐ FAIL |
| Node.js ≥ 20 | Node version confirmed | ☐ PASS / ☐ FAIL |
| PostgreSQL service active | pg_isready OK | ☐ PASS / ☐ FAIL |
| Ollama service responding | /api/version HTTP 200 | ☐ PASS / ☐ FAIL |
| nginx service active | systemd unit running | ☐ PASS / ☐ FAIL |
| spiderclaw systemd active | service running | ☐ PASS / ☐ FAIL |
| Ollama model present | Expected model in `ollama list` | ☐ PASS / ☐ FAIL |
| Private key (PKCS8) | chmod 600 | ☐ PASS / ☐ FAIL |
| Public key (SPKI) | File present | ☐ PASS / ☐ FAIL |
| SCGN genesis bundle | Valid JSON | ☐ PASS / ☐ FAIL |
| CRTA governance key | chmod 600 | ☐ PASS / ☐ FAIL |
| Genesis node matches hostname | No key transplant | ☐ PASS / ☐ FAIL |
| .env AI_PROVIDER_DEFAULT=local | Offline AI confirmed | ☐ PASS / ☐ FAIL |
| .env ENCLAVE_OFFLINE=1 | Egress guard on | ☐ PASS / ☐ FAIL |
| .env NODE_ENV=production | Prod mode | ☐ PASS / ☐ FAIL |
| .env DATABASE_URL | DB URL present | ☐ PASS / ☐ FAIL |
| .env permissions 600 | Secrets protected | ☐ PASS / ☐ FAIL |
| Guardian Posse QS HTTP 200 | Port 80 / | ☐ PASS / ☐ FAIL |
| PCM^RTOS HTTP 200 | Port 80 /guardianposse-grid/ | ☐ PASS / ☐ FAIL |
| Nuclear Tools HTTP 200 | Port 80 /nuclear/ | ☐ PASS / ☐ FAIL |
| nginx config syntax valid | nginx -t | ☐ PASS / ☐ FAIL |
| /health HTTP 200 | API health endpoint | ☐ PASS / ☐ FAIL |
| /api/spiderclaw/field/status JSON | Field status endpoint | ☐ PASS / ☐ FAIL |
| field status.model present | Model reported | ☐ PASS / ☐ FAIL |
| field status.keyStatus present | Key status reported | ☐ PASS / ☐ FAIL |
| Ollama inference response | Model generates output | ☐ PASS / ☐ FAIL |
| ENCLAVE_OFFLINE=1 in .env | Egress config confirmed | ☐ PASS / ☐ FAIL |
| PostgreSQL reachable | Direct pg_isready | ☐ PASS / ☐ FAIL |
| Isabelle source audit | --skip-proofs PASSED | ☐ PASS / ☐ SKIP |
| spiderclaw unit enabled | Auto-start on reboot | ☐ PASS / ☐ FAIL |
| nginx unit enabled | Auto-start on reboot | ☐ PASS / ☐ FAIL |
| ollama unit enabled | Auto-start on reboot | ☐ PASS / ☐ FAIL |

**Pi 1 PASS / FAIL / SKIP totals: ___ / ___ / ___**

---

### Smoke test results — Pi 2

| Check ID | Description | Result |
|----------|-------------|--------|
| SCSL-CR arch | Receipt arch matches kernel | ☐ PASS / ☐ FAIL |
| SCSL-CR model | Selected model recorded | ☐ PASS / ☐ FAIL |
| Node.js ≥ 20 | Node version confirmed | ☐ PASS / ☐ FAIL |
| PostgreSQL service active | pg_isready OK | ☐ PASS / ☐ FAIL |
| Ollama service responding | /api/version HTTP 200 | ☐ PASS / ☐ FAIL |
| nginx service active | systemd unit running | ☐ PASS / ☐ FAIL |
| spiderclaw systemd active | service running | ☐ PASS / ☐ FAIL |
| Ollama model present | Expected model in `ollama list` | ☐ PASS / ☐ FAIL |
| Private key (PKCS8) | chmod 600 | ☐ PASS / ☐ FAIL |
| Public key (SPKI) | File present | ☐ PASS / ☐ FAIL |
| SCGN genesis bundle | Valid JSON | ☐ PASS / ☐ FAIL |
| CRTA governance key | chmod 600 | ☐ PASS / ☐ FAIL |
| Genesis node matches hostname | No key transplant | ☐ PASS / ☐ FAIL |
| .env AI_PROVIDER_DEFAULT=local | Offline AI confirmed | ☐ PASS / ☐ FAIL |
| .env ENCLAVE_OFFLINE=1 | Egress guard on | ☐ PASS / ☐ FAIL |
| .env NODE_ENV=production | Prod mode | ☐ PASS / ☐ FAIL |
| .env DATABASE_URL | DB URL present | ☐ PASS / ☐ FAIL |
| .env permissions 600 | Secrets protected | ☐ PASS / ☐ FAIL |
| Guardian Posse QS HTTP 200 | Port 80 / | ☐ PASS / ☐ FAIL |
| PCM^RTOS HTTP 200 | Port 80 /guardianposse-grid/ | ☐ PASS / ☐ FAIL |
| Nuclear Tools HTTP 200 | Port 80 /nuclear/ | ☐ PASS / ☐ FAIL |
| nginx config syntax valid | nginx -t | ☐ PASS / ☐ FAIL |
| /health HTTP 200 | API health endpoint | ☐ PASS / ☐ FAIL |
| /api/spiderclaw/field/status JSON | Field status endpoint | ☐ PASS / ☐ FAIL |
| field status.model present | Model reported | ☐ PASS / ☐ FAIL |
| field status.keyStatus present | Key status reported | ☐ PASS / ☐ FAIL |
| Ollama inference response | Model generates output | ☐ PASS / ☐ FAIL |
| ENCLAVE_OFFLINE=1 in .env | Egress config confirmed | ☐ PASS / ☐ FAIL |
| PostgreSQL reachable | Direct pg_isready | ☐ PASS / ☐ FAIL |
| Isabelle source audit | --skip-proofs PASSED | ☐ PASS / ☐ SKIP |
| spiderclaw unit enabled | Auto-start on reboot | ☐ PASS / ☐ FAIL |
| nginx unit enabled | Auto-start on reboot | ☐ PASS / ☐ FAIL |
| ollama unit enabled | Auto-start on reboot | ☐ PASS / ☐ FAIL |

**Pi 2 PASS / FAIL / SKIP totals: ___ / ___ / ___**

---

## Step 6 — Reboot test (auto-start verification)

Each Pi must survive a clean reboot and come back online automatically.

```bash
# Pi 1 reboot
ssh guardian@pi-1.local sudo reboot
# Wait 2–3 minutes, then:
curl http://pi-1.local:8080/api/spiderclaw/field/status

# Pi 2 reboot
ssh guardian@pi-2.local sudo reboot
curl http://pi-2.local:8080/api/spiderclaw/field/status
```

| Check | Pi 1 | Pi 2 |
|-------|------|------|
| Pi comes back online after reboot | ☐ | ☐ |
| `/api/spiderclaw/field/status` responds after reboot | ☐ | ☐ |
| Guardian Posse QS loads at `http://<pi-ip>/` | ☐ | ☐ |
| All four web apps accessible | ☐ | ☐ |
| `ENCLAVE_OFFLINE=1` still set after reboot | ☐ | ☐ |

---

## Step 7 — Key isolation check

**Critical:** Each node must have independently generated keys. Do not copy
key material between Pis — each SCGN genesis bundle must name its own hostname.

```bash
# On each Pi, check that the genesis hostname matches
ssh guardian@pi-1.local grep '"node"' /etc/spiderclaw/keys/genesis.json
ssh guardian@pi-2.local grep '"node"' /etc/spiderclaw/keys/genesis.json
```

The two `"node"` values must be **different**. If they are the same, the Pi 2
install reused Pi 1's key material — re-run Phase 4 on Pi 2:

```bash
ssh guardian@pi-2.local
sudo node /opt/spiderclaw/scripts/provision-keys.mjs --keys-dir /etc/spiderclaw/keys
sudo systemctl restart spiderclaw
```

| Check | Result |
|-------|--------|
| Pi 1 genesis `"node"` value | `___________________________` |
| Pi 2 genesis `"node"` value | `___________________________` |
| Both values are different | ☐ YES  ☐ NO — re-provision Pi 2 keys |

---

## Step 8 — Offline air-gap test

Disconnect the ethernet cable from Pi 1 (or remove WiFi) and verify it
continues operating in fully offline mode.

```bash
# From another device on the LAN while Pi 1 is still connected:
# (capture the IP first — you lose SSH after disconnecting ethernet)
PI1_IP=$(ssh guardian@pi-1.local hostname -I | awk '{print $1}')
echo "Pi 1 IP: $PI1_IP"

# Disconnect Pi 1 ethernet / WiFi, then immediately:
curl http://${PI1_IP}:8080/api/spiderclaw/field/status
# Should still respond — SpiderClaw serves from localhost
curl http://${PI1_IP}/
# Should serve Guardian Posse QS from nginx static files
```

| Check | Result |
|-------|--------|
| API `/field/status` responds without network | ☐ PASS / ☐ FAIL |
| Guardian Posse QS loads without network | ☐ PASS / ☐ FAIL |
| AI inference still works offline (Ollama local) | ☐ PASS / ☐ FAIL |

Reconnect ethernet before proceeding.

---

## Step 9 — Full Isabelle proof gates (optional, takes 10–20 min)

For CMMC L2 / FedRAMP evidence packages, run the full Isabelle harness to
produce an OPHV-CR receipt.

```bash
ssh guardian@pi-1.local
# Download Isabelle2024 ARM tarball first if air-gap:
#   wget https://isabelle.in.tum.de/dist/Isabelle2024_linux_arm.tar.gz
#   scp Isabelle2024_linux_arm.tar.gz guardian@pi-1.local:/tmp/

# Full proof run (downloads Isabelle if not pre-loaded):
sudo bash /opt/spiderclaw/scripts/install-isabelle-harness.sh

# With pre-downloaded tarball:
# ISABELLE_TARBALL=/tmp/Isabelle2024_linux_arm.tar.gz \
# ISABELLE_SKIP_HASH=1 \
# sudo bash /opt/spiderclaw/scripts/install-isabelle-harness.sh
```

Expected OPHV-CR receipt at `/tmp/ophv-cr-receipt-<timestamp>.json` with
`"gatesPassed": 6` and `"result": "PASS"`.

| Check | Pi 1 | Pi 2 |
|-------|------|------|
| GATE-01 Isabelle session build | ☐ PASS / ☐ SKIP | ☐ PASS / ☐ SKIP |
| GATE-02 SMT Z3 arithmetic core | ☐ PASS / ☐ SKIP | ☐ PASS / ☐ SKIP |
| GATE-03 CRTA chain source audit | ☐ PASS / ☐ SKIP | ☐ PASS / ☐ SKIP |
| GATE-04 Trust monoid non-vacuity | ☐ PASS / ☐ SKIP | ☐ PASS / ☐ SKIP |
| GATE-05 HMAC-SHA256 key derivation | ☐ PASS / ☐ SKIP | ☐ PASS / ☐ SKIP |
| GATE-06 Formal proof coverage | ☐ PASS / ☐ SKIP | ☐ PASS / ☐ SKIP |
| OPHV-CR receipt written | ☐ YES / ☐ NO | ☐ YES / ☐ NO |

---

## Final sign-off

Complete this table and keep it with the Pi hardware record.

| Field | Pi 1 | Pi 2 |
|-------|------|------|
| Pi serial / board rev | | |
| Hostname | | |
| IP address | | |
| RAM (MB) | | |
| Model selected by installer | | |
| Genesis key fingerprint (first 16 hex chars) | | |
| Install completed (date/time) | | |
| Smoke test result (PASS/FAIL) | | |
| Smoke test PASS count | | |
| Reboot test | ☐ PASS | ☐ PASS |
| Key isolation confirmed | ☐ YES | ☐ YES |
| Offline air-gap test | ☐ PASS | ☐ PASS |
| Isabelle OPHV-CR receipt | ☐ Obtained / ☐ Skipped | ☐ Obtained / ☐ Skipped |
| Signed off by | | |
| Sign-off date | | |

---

## Troubleshooting quick reference

| Symptom | First check | Fix |
|---------|-------------|-----|
| `spiderclaw` service not starting | `journalctl -u spiderclaw -n 50` | Usually missing `.env` or `dist/index.js` |
| `ollama` not responding | `systemctl status ollama` | `systemctl enable ollama --now` |
| Model not found | `ollama list` | `ollama pull llama3.1:8b` or `llama3.2:3b` |
| Port 80 not responding | `systemctl status nginx` `nginx -t` | Check `/etc/nginx/sites-enabled/spiderclaw` exists |
| `/health` returns 000 | Service not on port 8080 | Check `PORT=8080` in `.env` |
| Genesis node mismatch | Wrong keys copied | Re-run `provision-keys.mjs --keys-dir /etc/spiderclaw/keys` |
| `pg_isready` fails | `systemctl status postgresql` | `systemctl enable postgresql --now` |
| Model pull too slow | Network speed | Use wired ethernet; or pre-pull on LAN with `ollama pull` |
| `.env` permissions wrong | `stat /opt/spiderclaw/.env` | `chmod 600 /opt/spiderclaw/.env` |
| Web apps 404 | `ls /var/www/spiderclaw/` | Re-run `bundle-app.sh` without `--api-only` and re-copy |
