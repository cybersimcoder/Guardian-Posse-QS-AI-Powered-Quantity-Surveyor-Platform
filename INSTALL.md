# Guardian Posse Platform — Installation Guide

Guardian Posse is a governed AI platform for regulatory compliance, secure communications, and evidence chain management. You can run it on a **Raspberry Pi** (plug-in-and-forget field node) or on your **own computer** (laptop or server with internet).

---

## Which path is right for you?

| | Raspberry Pi | Local Machine |
|---|---|---|
| **Best for** | Always-on field node, delivering the platform to others | Development, demos, personal use |
| **Hardware needed** | Raspberry Pi 5 (8 GB), SD card, PSU | macOS, Linux, or Windows computer |
| **Setup time** | ~25 minutes (mostly automatic) | ~15 minutes |
| **Internet required after setup?** | No — runs fully offline | No — runs fully offline once set up |
| **AI model** | Automatically selected for your board's RAM | `llama3.1` (configurable) |
| **Guide** | [INSTALL-RASPBERRY-PI.md](INSTALL-RASPBERRY-PI.md) | [INSTALL-LOCAL.md](INSTALL-LOCAL.md) |

---

## What you will end up with

After following either guide, the following services will be running on your device:

| Service | What it does | Default URL |
|---------|-------------|-------------|
| **Guardian Posse QS** | Main platform interface | `http://localhost:5173` (local) or `http://spiderclaw.local/` (Pi) |
| **Guardian Posse PCM^RTOS** | PCM / RTOS governance hub | `http://spiderclaw.local/guardianposse-grid/` (Pi) |
| **Nuclear Tools** | Decommissioning calculators | `http://spiderclaw.local/nuclear/` (Pi) |
| **Verified Legal AI** | Document verification | `http://spiderclaw.local/verified-legal-ai/` (Pi) |
| **API Server** | Backend — handles all data, AI queries, audit logs | `http://localhost:8080/api/` (local) |
| **Ollama** | Local AI model runtime — no data leaves your device | Internal only |

---

## Need help?

Email: **kojie@guardianposse.com**

GitHub: **https://github.com/cybersimcoder/Guardian-Posse-QS-AI-Powered-Quantity-Surveyor-Platform**
