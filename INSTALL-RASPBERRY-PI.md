# DHCP and LAN addressing

Guardian Posse uses the address assigned by DHCP on the default-route interface
for ordinary Hub-to-Pi management traffic. You do not need a `10.0.0.x`
network. The Hub and Pis may use any reachable private LAN range.

For a multi-interface Hub, select the management network during Mac Hub setup:

```bash
bash scripts/offline/install-mac-hub.sh --network-interface en1
bash scripts/offline/install-mac-hub.sh --network-subnet 192.168.50.0/24
```

You can also advertise a stable DNS/mDNS name or a reserved DHCP address:

```bash
bash scripts/offline/install-mac-hub.sh --advertise-host guardian-hub.local
bash scripts/offline/install-mac-hub.sh --hub-ip 192.168.50.10
```

The generated `hub-info.env` is the source of truth for Pi installers. Copy it
to each Pi after changing the Hub address, DHCP reservation, hostname, or
management subnet. Services bind on all required LAN interfaces, while printed
monitoring links use the selected advertised address. Ollama remains local to
the Hub and is not advertised as a Pi-facing LAN service.

The separate MINT crossover/enclave link intentionally remains static; do not
replace that point-to-point security link with DHCP.

# Installing a Kojie Pi Fleet Node

This guide walks you through connecting a Raspberry Pi to the Guardian Posse KOJIE Command network. When complete, the Pi runs a PCM^RTOS + Nucleus + SpiderClaw agent that heartbeats back to your Kojie Hub dashboard automatically.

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

---

## Step 1 — Flash the operating system

Do this on your regular computer (Mac, Windows, or Linux).

1. Go to **https://www.raspberrypi.com/software/** and install **Raspberry Pi Imager**
2. Insert your microSD card into your computer
3. Open Raspberry Pi Imager and configure:
   - **Device:** Raspberry Pi 5
   - **OS:** Raspberry Pi OS Lite (64-bit) — found under *Raspberry Pi OS (other)*
   - **Storage:** your SD card
4. Click the **pencil/edit icon (✏)** before writing to set:
   - **Hostname:** `kojie-pi1` (or `kojie-pi2` for your second Pi)
   - **Enable SSH:** ✓ checked
   - **Username:** `guardian`
   - **Password:** choose any password and write it down
   - **Configure wireless LAN:** only needed if not using ethernet
5. Click **Save → Write** and wait for it to finish
6. Eject the SD card, insert it into the Pi, connect ethernet, then power on

---

## Step 2 — SSH into the Pi

Wait about 60 seconds after powering on, then from your computer:

```bash
ssh guardian@kojie-pi1.local
```

When prompted "Are you sure you want to continue connecting?" type `yes` and press Enter, then enter your password.

> **Can't connect?** Try using the IP address instead. Log into your router's admin page, find the device named `kojie-pi1`, and use: `ssh guardian@192.168.1.X`

---

## Step 3 — Download the install script from Kojie Hub

1. Open your browser and go to **Kojie Hub** → [guardianposse.com/kojie](https://guardianposse.com/kojie)
2. Scroll to the **Pi Fleet** section
3. Click **Download Pi1 Script** (or **Pi2 Script** for your second Pi) — this saves `gp-pi1-install.sh` to your computer

---

## Step 4 — Copy the script to the Pi

From your computer, open a new terminal window (keep your SSH session open in the other one) and run:

**macOS / Linux:**
```bash
scp ~/Downloads/gp-pi1-install.sh guardian@kojie-pi1.local:~
```

**Windows (PowerShell):**
```powershell
scp $env:USERPROFILE\Downloads\gp-pi1-install.sh guardian@kojie-pi1.local:~
```

> **Alternative — run without saving:** If you prefer, you can pipe it directly from the hub without downloading the file first:
> ```bash
> curl -fsSL "https://guardianposse.com/api-server/api/kojie/pi/script?target=pi1" | bash
> ```
> Both methods do exactly the same thing. Use whichever is more convenient.

---

## Step 5 — Run the install script

Back in your SSH session on the Pi:

```bash
chmod +x gp-pi1-install.sh
bash gp-pi1-install.sh
```

The script takes 2–5 minutes and will:

| Phase | What is happening |
|-------|------------------|
| Prerequisites | Installs Node.js if not present |
| SpiderClaw agent | Downloads and installs the SpiderClaw Pi agent |
| Pi Telemetry agent | Downloads and installs the telemetry field agent |
| Registration | Registers this node with the PCM^RTOS telemetry mesh |
| Systemd service | Installs `gp-pi1-agent` as an auto-start background service |
| Heartbeat agent | Writes the heartbeat script that pings Kojie Hub every 30 seconds |

When complete you will see:

```
  ╔════════════════════════════════════════╗
  ║  ✓ KOJIE KOJIE-Pi1 install complete!  ║
  ║                                         ║
  ║  PCM^RTOS + Nucleus + SpiderClaw ready  ║
  ╚════════════════════════════════════════╝
```

---

## Step 6 — Start the agent

The service is installed and enabled for auto-start on every boot. Start it manually this first time:

**Pi 1:**
```bash
sudo systemctl start gp-pi1-agent
```

**Pi 2:**
```bash
sudo systemctl start gp-pi2-agent
```

Confirm it is running:

```bash
sudo systemctl status gp-pi1-agent
```

You should see `Active: active (running)`.

---

## Step 7 — Access the GUI and verify the Pi is online

The Pi does not host a local web interface. The GUI is your **Kojie Hub** dashboard at:

**[guardianposse.com/kojie](https://guardianposse.com/kojie)**

1. Open Kojie Hub in your browser
2. Scroll to the **Family Status — Live Health** panel
3. Click **Refresh**
4. Your Pi node (`KOJIE-Pi1` / `KOJIE-Pi2`) will appear with a green status dot once it has checked in

The agent heartbeats every 30 seconds so the status updates quickly after the first start.

---

## Ongoing service commands

SSH into the Pi (`ssh guardian@kojie-pi1.local`) then run:

```bash
# Check if the agent is running
sudo systemctl status gp-pi1-agent

# Start the agent
sudo systemctl start gp-pi1-agent

# Stop the agent
sudo systemctl stop gp-pi1-agent

# Restart after a change
sudo systemctl restart gp-pi1-agent

# View live logs
sudo journalctl -u gp-pi1-agent -f

# Check the last 50 log lines
sudo journalctl -u gp-pi1-agent -n 50
```

The agent starts automatically on every boot — you only need `start` manually the first time.

---

## File locations on the Pi

```
~/.guardian-posse/pi1/          ← install directory
~/.guardian-posse/pi1/agent.js  ← heartbeat agent script
/etc/systemd/system/gp-pi1-agent.service  ← systemd service unit
```

---

## Troubleshooting

**Pi is not found on the network (`ssh: Could not resolve hostname kojie-pi1.local`)**
- Make sure the ethernet cable is firmly connected at both ends
- Wait 2–3 minutes after powering on for the Pi to get a network address
- Log into your router, find the device, and SSH using its IP address directly

**`Permission denied` when running the install script**
```bash
chmod +x gp-pi1-install.sh
bash gp-pi1-install.sh
```
Make sure you are running as the `guardian` user, not root.

**Agent service fails to start**
```bash
sudo journalctl -u gp-pi1-agent -n 50
```
The output will show the exact error. Most common cause is Node.js not being on the PATH — re-run the install script to fix it.

**Pi node not appearing in Kojie Hub after starting**
- Confirm the service is running: `sudo systemctl status gp-pi1-agent`
- Confirm the Pi has internet access: `curl -I https://guardianposse.com`
- Click **Refresh** on the Family Status panel — it may take up to 60 seconds for the first heartbeat to register

**Re-running the install (safe to repeat)**
The script is idempotent — you can run it again at any time to re-register, update the agent, or fix a broken install. It will not duplicate the systemd service.

---

Need help? **kojie@guardianposse.com**
