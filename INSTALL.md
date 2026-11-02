# Guardian Posse Platform — Installation Guide

> **Single Mac Hub operator manual:** start with
> [Installation, Operations & Work Instructions](docs/offline-edition/GUARDIAN_POSSE_OPERATIONS_MANUAL.md).
> It orders installation, RTOS harness qualification, daily SOPs and targeted
> tool actions. The older detailed installation reference below is supporting
> material, not an additional operator sequence.

> **Supporting Mac Hub installation/update reference:**
> [Full native Mac Hub — live master through startup](docs/offline-edition/FULL_HUB_INSTALL.md).
> Review and pin the original QS repository's protected `master`, download into
> a new unoccupied root, choose fresh installation or approved existing-Hub
> migration, then install, start and verify. Preserve database recovery, nginx,
> keys and existing Pi roles. The older generic/Pi paths below are not the Mac
> Hub upgrade procedure; do not run them over a working Hub.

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

## Optional integrations (no restart required)

Once the platform is running, open **Settings → Credentials & Secrets** in the browser to enable any of these without editing files:

| Integration | What it unlocks | Where to set |
|------------|----------------|-------------|
| **Gmail** (App Password) | Gmail Triage automation — AI classifies unread email, drafts urgent replies | Settings → Credentials & Secrets → Google Workspace |
| **Google Sheets** (Service Account JSON) | Sheets Pipeline — read rows, AI-enrich, return results | Settings → Credentials & Secrets → Google Workspace |
| **Resend API Key** | Email delivery for automation results and notifications | Settings → Credentials & Secrets → Email & Notifications |
| **OpenAI API Key** | Hosted AI mode — higher quality than local Ollama for complex drafts | Settings → Credentials & Secrets → AI Provider |

### Automations & Chain Builder

After setting Gmail credentials, go to **Automations** (sidebar) to run:

- **Gmail Triage** — classify unread emails as urgent/routine/ignore, get AI draft replies for urgent ones
- **Calendar Prep Brief** — AI-generated daily meeting brief
- **Google Sheets Pipeline** — AI-normalize or classify rows from a Sheet
- **Gmail → Sheet Pipeline** — end-to-end: inbox → classify → sheet rows

Go to **Chain Builder** (sidebar) to compose your own multi-step workflows — AI classify, draft, enrich, extract, score, plus filter/condition/map steps — saved to the database and rerunnable on demand.

---

## Need help?

Email: **kojie@guardianposse.com**

GitHub: **https://github.com/cybersimcoder/Guardian-Posse-QS-AI-Powered-Quantity-Surveyor-Platform**
