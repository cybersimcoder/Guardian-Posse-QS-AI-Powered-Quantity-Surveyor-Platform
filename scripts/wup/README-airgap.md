# GP Air-Gap Update Protocol — Operator Guide

**FAM-WUP air-gap extension** | GP Internal SOP

---

## Overview

Three deployment tiers share one universal bundle (one build per release):

| Tier | Connectivity | Update mechanism |
|------|-------------|-----------------|
| **1 — Connected** | Full internet | Pi polls hub every 15 min — automatic |
| **2 — LAN-only** | Local network, no internet | Set `HUB_URL` to on-prem hub IP — same auto-pull |
| **3 — Air-gapped** | No network at all | USB stick delivery ← **this guide** |

`WL_ID` in each Pi's `.env.offline` controls which white-label config is applied.
**You cut one bundle at GP HQ. Every Pi self-selects its variant.**

---

## GP HQ: cutting a signed USB bundle

### Prerequisites
- `RELAY_OPERATOR_KEY` in your shell (or in `scripts/offline/.env.offline`)
- The current Pi bundle at `.pi-bundle-cache.tar.gz`  
  (build it: `bash scripts/spiderclaw-pi/bundle-app.sh`)
- A USB stick mounted (e.g. `/Volumes/GP-UPDATE` on macOS, `/mnt/usb` on Linux)

### Export command

```bash
bash scripts/wup/export-to-usb.sh \
  --version  2.4.1 \
  --bundle   .pi-bundle-cache.tar.gz \
  --usb      /Volumes/GP-UPDATE \
  --type     security \
  --notes    "Patch for CVE-2026-XXXX"
```

**Optional flags:**
- `--wl-id <id>` — target a specific white-label (default `all`)
- `--dry-run` — preview what would be written without touching the USB

### What gets written to the USB

```
/Volumes/GP-UPDATE/
  gp-update/
    manifest.json       ← signed release metadata + full WUP receipt chain
    gp-bundle.tar.gz    ← the GP application bundle (exact copy)
    CHECKSUM            ← SHA-256 of bundle for manual verification
```

### Safely eject
```bash
# macOS
diskutil eject /Volumes/GP-UPDATE

# Linux
umount /mnt/usb && udisksctl power-off -b /dev/sdb
```

---

## Air-gapped Pi: applying the update

### Automatic (daemon running)

1. Insert the USB stick
2. The `gp-usb-watcher` service detects it within 30 seconds
3. Verifies all 6 WUP receipts + SHA-256 of the bundle
4. Backs up current install, extracts new bundle, restarts service
5. Writes a signed receipt to `gp-update-audit.log`
6. The USB can be removed once the log shows `"event":"applied"`

**Confirm on Pi:**
```bash
tail -1 scripts/offline/gp-update-audit.log | python3 -m json.tool
```

### Manual (no daemon / testing)

```bash
# Mount the USB first, then:
bash scripts/offline/usb-update-watcher.sh \
  --once \
  --usb-dir /mnt/usb/gp-update
```

---

## Installing the USB watcher daemon

Run once on first Pi setup (or add to the offline installer):

```bash
# Linux / Raspberry Pi (installs systemd unit)
sudo bash scripts/offline/install-usb-watcher.sh

# macOS hub (installs launchd plist)
sudo bash scripts/offline/install-usb-watcher.sh

# No systemd/launchd (patches start.sh)
bash scripts/offline/install-usb-watcher.sh

# Remove
sudo bash scripts/offline/install-usb-watcher.sh --uninstall
```

---

## Syncing receipts back to GP hub (when connectivity returns)

Air-gapped Pis write every update receipt locally. When a Pi eventually
connects (even briefly), sync receipts so the hub fleet view stays current:

```bash
bash scripts/wup/sync-pending-acks.sh

# Or specify the hub URL explicitly:
bash scripts/wup/sync-pending-acks.sh --hub-url https://gpcybersecurity.com/api-server

# Preview without posting:
bash scripts/wup/sync-pending-acks.sh --dry-run
```

Synced receipts appear in the **WUP Fleet view** at `/api-server/wup/fleet`
with `wl_id = "airgap"`.

---

## Security model

Every USB bundle is protected by a full 6-receipt WUP HMAC chain:

```
WUPRL-CR  release identity    HMAC(K, "WUPRL|releaseId|version|type|wlId|ts")
WUPBM-CR  bundle manifest     HMAC(K, "WUPBM|bundleHash|sizeKb|WUPRL-CR")
WUPDS-CR  distributor seal    HMAC(K, "WUPDS|manifestHash|operator|WUPBM-CR")
WUPNN-CR  network node auth   HMAC(K, "WUPNN|wlId|all|WUPDS-CR")
WUPGF-CR  governance fusion   HMAC(K, "WUPGF|WUPRL|WUPBM|WUPDS|WUPNN||||")
WUPSD-CR  sovereignty decl    SHA-256("WUPGF-CR|bundleHash|releaseId|all")
```

`K = RELAY_OPERATOR_KEY` — provisioned on every Pi at install time via `.env.offline`.

The Pi re-derives all 6 receipts before extracting a single byte.
A tampered bundle or forged manifest is rejected before any file is touched.

---

## Version downgrade protection

The watcher compares the bundle version against the current `GP_VERSION` in
`.env.offline`. Bundles with equal or lower versions are silently skipped
(logged but not applied). To force a rollback to a prior version, set
`GP_VERSION=0.0.0` in `.env.offline` before inserting the USB.

---

## Troubleshooting

| Symptom | Check |
|---------|-------|
| Watcher not triggering | `systemctl status gp-usb-watcher` · check USB mount path vs `USB_MOUNT_ROOTS` |
| "RELAY_OPERATOR_KEY not set" | Confirm key is in `.env.offline` — same key used at export |
| "WUPRL-CR mismatch" | Wrong `RELAY_OPERATOR_KEY` on Pi, or bundle was exported with a different key |
| "HASH MISMATCH" | Bundle file was corrupted in transit — re-export |
| "Version check: ... <= current" | Bundle version ≤ installed version — use a newer `--version` |
| Health check unknown | Service may still be starting — check `systemctl status gp-hub` after 30s |

---

*This SOP covers FAM-WUP air-gap extension scripts. For connected-Pi updates see `scripts/offline/update-checker.sh`.*
