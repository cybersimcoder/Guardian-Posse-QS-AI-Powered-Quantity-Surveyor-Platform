# Guardian Posse — Offline / Air-Gap Deployment Runbook

> **Legacy container engineering reference, not the native Hub operator manual.**
> Start installation and daily operation with
> [GP-OPS-001](../offline-edition/GUARDIAN_POSSE_OPERATIONS_MANUAL.md).
> This file describes the separate container stack; do not run its commands
> over a working native Mac Hub or treat its older authentication/air-gap
> assumptions as current qualification. The verification-only enclave has a
> different boundary documented in [its own engineering reference](../../deploy/airgap/README.md).

**Version:** 1.0 · July 2026  
**Audience:** Facility IT admin, nuclear operator, or Brown Federal Services AI integration engineer

---

## Prerequisites

| Requirement | Minimum |
|---|---|
| CPU | 8 cores (16 recommended for LLM inference) |
| RAM | 32 GB (64 GB recommended) |
| Disk | 200 GB SSD |
| OS | Ubuntu 22.04 LTS / Rocky Linux 9 / RHEL 9 |
| Docker | ≥ 24.0 |
| Docker Compose | ≥ 2.20 |
| Network | Air-gap capable (no egress required after setup) |

---

## Step 1 — Obtain credentials from Guardian Posse

Before beginning, you need:

1. **`OTCOMPLY_NODE_KEY`** — Request from OTComply admin portal → Nodes → Register Node  
   This authenticates your SpiderClaw node to OTComply's VPS-PT intake.  
   _If fully offline (no OTComply connectivity), leave blank — the pipeline pull will gracefully fail and log the error._

2. **`CLERK_SECRET_KEY` + `CLERK_PUBLISHABLE_KEY`** — From Guardian Posse delivery team.  
   For a fully air-gapped deployment on an internal network, a Clerk dev key is acceptable.  
   For production isolation, Guardian Posse can supply a dedicated Clerk organization.

3. **Container images** — Either pull from the private registry (requires `GP_REGISTRY_TOKEN`) or receive as a tarball:
   ```bash
   # Option A: registry pull
   echo $GP_REGISTRY_TOKEN | docker login ghcr.io -u GP_DEPLOY --password-stdin
   docker compose -f deploy/docker-compose.yml pull

   # Option B: air-gap tarball (provided by GP delivery team)
   docker load -i guardian-posse-images.tar.gz
   ```

---

## Step 2 — Configure environment

```bash
cp deploy/.env.template deploy/.env
chmod 600 deploy/.env
```

Edit `deploy/.env` and fill in every `CHANGE_ME` / `OBTAIN_FROM_*` value.  
Critical fields:

```
POSTGRES_PASSWORD=<strong random password>
CLERK_SECRET_KEY=<from Guardian Posse>
CLERK_PUBLISHABLE_KEY=<from Guardian Posse>
OTCOMPLY_NODE_KEY=<from OTComply admin portal>
```

---

## Step 3 — Pull the local AI model

```bash
# Start Ollama container only first
docker compose -f deploy/docker-compose.yml up -d ollama

# Wait for it to be healthy
docker compose -f deploy/docker-compose.yml ps ollama

# Pull the model (one-time, ~2 GB download)
docker compose -f deploy/docker-compose.yml exec ollama ollama pull llama3.2:3b

# Verify
docker compose -f deploy/docker-compose.yml exec ollama ollama list
```

For higher-quality analysis (requires 16+ GB RAM):
```bash
docker compose -f deploy/docker-compose.yml exec ollama ollama pull llama3.1:8b
# Then set LOCAL_AI_MODEL=llama3.1:8b in deploy/.env
```

---

## Step 4 — Run database migrations

```bash
# Start database only
docker compose -f deploy/docker-compose.yml up -d postgres

# Wait for healthy
docker compose -f deploy/docker-compose.yml ps postgres

# Run migrations via the API server migrate command
docker compose -f deploy/docker-compose.yml run --rm api-server node dist/migrate.js
```

---

## Step 5 — Start the full stack

```bash
docker compose -f deploy/docker-compose.yml up -d

# Verify all services are healthy
docker compose -f deploy/docker-compose.yml ps

# Tail logs
docker compose -f deploy/docker-compose.yml logs -f api-server
```

Expected healthy output:
```
NAME          STATUS
postgres      healthy
ollama        healthy
api-server    healthy
guardian-qs   running
proxy         running
```

---

## Step 6 — Verify OTComply node registration

```bash
curl -s http://localhost:3001/api/spiderclaw/pipeline/status | jq .seals
```

Expected output when fully configured:
```json
{
  "anchor_committed": true,
  "key_provisioned": true,
  "node_key_provisioned": true
}
```

If `node_key_provisioned` is `false`, the `OTCOMPLY_NODE_KEY` is not set. The pipeline will still operate but OTComply's intake API will reject requests with HTTP 401.

---

## Step 7 — Verify the AI provider

```bash
curl -s http://localhost:3001/api/ai-config | jq .
```

Expected in offline mode:
```json
{
  "provider": "local",
  "baseUrl": "http://ollama:11434/v1",
  "model": "llama3.2:3b"
}
```

---

## Step 8 — TLS / certificate configuration

For air-gap deployments on internal networks:

```bash
# Generate a self-signed cert (for internal use only)
mkdir -p deploy/nginx/certs
openssl req -x509 -nodes -days 3650 -newkey rsa:4096 \
  -keyout deploy/nginx/certs/privkey.pem \
  -out deploy/nginx/certs/fullchain.pem \
  -subj "/CN=your-facility-domain.local"
```

For internet-facing deployments, use Let's Encrypt or your facility PKI.

---

## Ongoing operations

### Health check
```bash
curl -s https://your-domain/health
```

### Pull latest compliance records from OTComply
```bash
curl -s -X POST http://localhost:3001/api/spiderclaw/pipeline/pull
```

### View pipeline log
```bash
curl -s http://localhost:3001/api/spiderclaw/pipeline/log | jq .[0:5]
```

### Update the stack
```bash
docker compose -f deploy/docker-compose.yml pull
docker compose -f deploy/docker-compose.yml up -d --no-deps api-server guardian-qs
```

---

## Air-gap checklist

Before disconnecting from the internet:

- [ ] All container images loaded (`docker images | grep guardian-posse`)
- [ ] Local AI model pulled (`docker compose exec ollama ollama list`)
- [ ] Database migrations run successfully
- [ ] `node_key_provisioned: true` in pipeline status (or accepted offline-only posture)
- [ ] TLS certificate installed
- [ ] `ALLOWED_ORIGINS` set to your internal domain
- [ ] `STRIPE_SECRET_KEY` left blank (payments unavailable air-gap — expected)
- [ ] Backup strategy for `pg-data` volume configured

---

## Troubleshooting

| Symptom | Check |
|---|---|
| `503 Service Unavailable` on API | `docker compose logs api-server` — likely DB migration not run |
| AI responses timing out | Model not loaded — run `ollama list` in ollama container |
| OTComply pull returns 401 | `OTCOMPLY_NODE_KEY` not set or expired |
| Auth loop / redirect | Clerk keys misconfigured — verify `CLERK_PUBLISHABLE_KEY` matches `CLERK_SECRET_KEY` |
| Disk full | `docker system prune` — clear build cache; ensure 200 GB minimum |

---

## Contacts

- Guardian Posse delivery: **deploy@guardianposse.com**  
- OTComply node registration: **nodes@otcomply.com**  
- Brown Federal Services AI integration: via partner agreement
