# Google Cloud Deployment Plan

> **HISTORICAL — NOT AUTHORIZED FOR EXECUTION.** This six-SPA plan has stale
> source/project defaults and automatic paid/deployment steps. For the reused
> `creatorvault-467515` project, use the
> [review-only regional design](docs/deployment-design/guardian-platform-regional.md).
> Owner review of the existing project inventory comes first. No billing,
> provisioning, data migration, deployment or receiver change is authorized.

**Guardian Posse / Kojie Works — pnpm Monorepo**
*Prepared: 2026-07-06*

---

## Overview

This plan moves the project from Replit hosting to **Google Cloud Platform (GCP)** using a
**private GitHub repository** as the source of truth for CI/CD. It covers every step from
initial Git push through a live production URL.

The deployment targets **Google Cloud Run** (serverless containers, pay-per-request) backed
by **Cloud SQL** (managed PostgreSQL) and **Secret Manager** (replaces Replit env vars).
No Kubernetes, no VMs, no ops overhead.

---

## Architecture on GCP

```
GitHub (private)
      │  push to main
      ▼
Cloud Build ──────────────────────────────────────────────
      │                                                    │
      │ build + push images                               │ pnpm build (static)
      ▼                                                    ▼
Artifact Registry                              Cloud Storage bucket
      │                                          (6 SPA dist/ folders)
      │
      ├──▶ Cloud Run: api-server   (/api/*)
      │         └── Cloud SQL: PostgreSQL
      │
      └──▶ Cloud Run: web-proxy    (/* → serves SPAs, proxies /api)
                  └── nginx (routes paths to correct SPA dist)

Cloud Load Balancer  (custom domain + managed TLS)
      └── routes all traffic into web-proxy Cloud Run
```

**Why two Cloud Run services?**
The API server needs Node.js + persistent env secrets + DB access.
The web proxy is a lightweight nginx container that serves the 6 static SPAs
and forwards `/api/*` calls upstream — exactly replicating Replit's current
path-based routing.

---

## Phase 1 — Prerequisites (you do this, one time)

### 1.1 Accounts & billing
- [ ] GitHub account with private repo access (free tier is fine)
- [ ] Google Cloud account at [console.cloud.google.com](https://console.cloud.google.com)
- [ ] Billing enabled on GCP (required for Cloud Run + Cloud SQL)
- [ ] Install [Google Cloud CLI](https://cloud.google.com/sdk/docs/install) locally
      *or* use the Cloud Shell in the browser — no local install needed

### 1.2 Create a GCP project
```bash
gcloud projects create guardian-posse-prod --name="Guardian Posse"
gcloud config set project guardian-posse-prod
gcloud services enable \
  run.googleapis.com \
  cloudbuild.googleapis.com \
  sqladmin.googleapis.com \
  secretmanager.googleapis.com \
  artifactregistry.googleapis.com
```

### 1.3 Create a private GitHub repository
- Name it (example): `guardian-posse` — visibility: **Private**
- Do NOT initialize with a README (we push from here)

---

## Phase 2 — Push Code to GitHub

No code changes needed for this step.

```bash
git remote add origin git@github.com:YOUR_ORG/guardian-posse.git
git push -u origin main
```

**`.gitignore` check — before pushing:**
The following must NOT be committed (verify they are already ignored):
- `.env`, `.env.*` — all environment variable files
- `.local/` — Replit agent memory and skills
- `node_modules/` — dependency trees
- `attached_assets/` — any uploaded confidential files
- `*.pem`, `*.key` — any private key material

---

## Phase 3 — Secrets Migration (Replit → GCP Secret Manager)

Every environment variable currently set in Replit needs to move to Secret Manager.
This is a one-time migration; Cloud Build and Cloud Run read them automatically.

### 3.1 Inventory secrets
Run in Cloud Shell or locally:
```bash
gcloud secrets list --project=guardian-posse-prod
```
Initially empty — create one per Replit env var:
```bash
gcloud secrets create DATABASE_URL --replication-policy="automatic"
echo -n "postgres://..." | gcloud secrets versions add DATABASE_URL --data-file=-
# Repeat for: CLERK_SECRET_KEY, OPENAI_API_KEY, NUCLEUS_TELEMETRY_HMAC_KEY,
# ELEVENLABS_API_KEY, TWILIO_AUTH_TOKEN, etc.
```

### 3.2 Grant Cloud Run access to secrets
```bash
PROJECT_NUMBER=$(gcloud projects describe guardian-posse-prod --format='value(projectNumber)')
gcloud projects add-iam-policy-binding guardian-posse-prod \
  --member="serviceAccount:${PROJECT_NUMBER}-compute@developer.gserviceaccount.com" \
  --role="roles/secretmanager.secretAccessor"
```

---

## Phase 4 — Database (Cloud SQL)

### 4.1 Create the instance
```bash
gcloud sql instances create gp-postgres \
  --database-version=POSTGRES_15 \
  --tier=db-f1-micro \        # cheapest tier — upgrade when needed
  --region=us-central1 \
  --storage-auto-increase
```

### 4.2 Create database & user
```bash
gcloud sql databases create guardian_posse --instance=gp-postgres
gcloud sql users create app_user --instance=gp-postgres --password=STRONG_PASSWORD
```

### 4.3 Get the connection string
Cloud Run connects via the **Cloud SQL Auth Proxy** (automatic when you set
`--add-cloudsql-instances` on the Cloud Run service — no manual proxy needed).

Connection string format for the app:
```
postgresql://app_user:PASSWORD@localhost/guardian_posse?host=/cloudsql/guardian-posse-prod:us-central1:gp-postgres
```
Store this as the `DATABASE_URL` secret (step 3.1 above).

### 4.4 Run migrations
After first deploy, run migrations once via Cloud Run job or from a local
connection through the Cloud SQL proxy.

---

## Phase 5 — Deployment Files ✅ (committed to repo)

All four files have been written to the repository root. Here is what each does:

### `Dockerfile.api`
Two-stage build using **Node 24 Alpine**.
- Stage 1: installs the full monorepo, runs `pnpm --filter @workspace/api-server run build`
  (esbuild with code splitting → `dist/index.mjs` + lazy chunks)
- Uses `pnpm deploy --prod` to create a clean prod-only `node_modules` tree
  (resolves workspace:* deps; includes native externals: `pg`, `sharp`, `twilio`, etc.)
- Stage 2: copies only `node_modules` + `dist/` — no source code in the image
- Health probe matches `artifact.toml`: `GET /api/healthz`

### `Dockerfile.web`
Two-stage build using **Node 24 Alpine → nginx:stable-alpine**.
- Stage 1: builds all 6 web SPAs in one pass via
  `pnpm -r --filter "./artifacts/!(api-server)" run build`
- Each artifact outputs to `dist/public/` (verified against all `artifact.toml` files)
- Stage 2: copies each SPA's `dist/public` to its nginx path prefix:

| SPA | nginx path |
|-----|-----------|
| guardian-qs | `/` (root) |
| verified-legal-ai | `/verified-legal-ai/` |
| guardianposse-grid | `/guardianposse-grid/` |
| kojie-talent-scout | `/talent-scout/` |
| autospec | `/autospec/` |
| kojie-tools | `/kojie-tools/` |

### `nginx.conf.template`
- nginx's official image auto-runs `envsubst` on files in `/etc/nginx/templates/` at
  startup — no custom entrypoint needed
- `${API_URL}` is the only substitution variable; Cloud Build injects the API Cloud Run URL
- Handles: SPA client-side routing (`try_files`), WebSocket upgrade for `/api/voice/`,
  static asset cache headers (1yr immutable), gzip compression
- Listens on port **8080** (Cloud Run requirement)

### `cloudbuild.yaml`
Six-step pipeline with parallel builds:

```
build-api ──▶ push-api ──▶ deploy-api ──┐
                                         ├──▶ deploy-web
build-web ──▶ push-web ──────────────────┘
```

- API and Web Docker images build **in parallel** (saves ~3–5 min per deploy)
- After `deploy-api`, Cloud Build reads the API service URL via `gcloud run services describe`
  and injects it as `API_URL` into the web service — no hardcoded URLs anywhere
- All secrets passed via `--set-secrets` (reads from Secret Manager at runtime)
- Uses `E2_HIGHCPU_8` machine (parallel Docker builds are CPU-intensive)

### Substitution variables to set in the Cloud Build trigger
Before the first build, update these four values in `cloudbuild.yaml` substitutions
(or override them in the trigger settings — trigger values take precedence):

| Variable | Default value in file | What to set |
|----------|----------------------|-------------|
| `_REGION` | `us-central1` | Your chosen GCP region |
| `_PROJECT` | `guardian-posse-prod` | Your actual GCP project ID |
| `_REPO` | `guardian-posse` | Your Artifact Registry repo name |
| `_SQL_INSTANCE` | `guardian-posse-prod:us-central1:gp-postgres` | Your Cloud SQL instance path |

---

## Phase 6 — One-time GCP Setup (before first build)

### 6.1 Create the Artifact Registry repository
Cloud Build pushes Docker images here. Run once:
```bash
gcloud artifacts repositories create guardian-posse \
  --repository-format=docker \
  --location=us-central1 \
  --description="Guardian Posse container images"
```

### 6.2 Grant Cloud Build permissions
The default Cloud Build service account needs rights to deploy to Cloud Run and
access secrets:
```bash
PROJECT_NUMBER=$(gcloud projects describe guardian-posse-prod --format='value(projectNumber)')
SA="${PROJECT_NUMBER}@cloudbuild.gserviceaccount.com"

gcloud projects add-iam-policy-binding guardian-posse-prod \
  --member="serviceAccount:${SA}" --role="roles/run.admin"
gcloud projects add-iam-policy-binding guardian-posse-prod \
  --member="serviceAccount:${SA}" --role="roles/iam.serviceAccountUser"
gcloud projects add-iam-policy-binding guardian-posse-prod \
  --member="serviceAccount:${SA}" --role="roles/secretmanager.secretAccessor"
gcloud projects add-iam-policy-binding guardian-posse-prod \
  --member="serviceAccount:${SA}" --role="roles/artifactregistry.writer"
```

### 6.3 Connect GitHub → Cloud Build trigger
In GCP Console:
1. **Cloud Build → Triggers → Create Trigger**
2. Source: **GitHub (Cloud Build GitHub App)** — connect your private repo
3. Branch filter: `^main$`
4. Config type: **Cloud Build configuration file** → `cloudbuild.yaml`
5. Substitution variables: override `_PROJECT`, `_REGION`, `_REPO`, `_SQL_INSTANCE`
   if they differ from the defaults in the file
6. Service account: leave as default Cloud Build SA

From this point, every `git push origin main` automatically builds and deploys.

---

## Phase 7 — Custom Domain (optional but recommended)

1. **Cloud Run → Manage Custom Domains**
2. Add your domain (e.g. `app.kojie.works`)
3. Add the DNS records GCP provides (CNAME or A record)
4. GCP manages TLS automatically — certificate issued within minutes

---

## Phase 8 — Google for Startups Application

Once the project is live on GCP (even just a small workload), it strengthens the
startup program application. Apply at:
**[cloud.google.com/startup](https://cloud.google.com/startup)**

Have ready:
- Incorporated entity name + EIN
- Brief description of innovations (patents submitted 2026-06-22, formal proofs, AI verification engine)
- Current GCP project ID (shows you're already using the platform)
- Estimated monthly spend (even $10/mo qualifies you as an active GCP user)

---

## Execution Order Summary

| Step | Status | Who | Notes |
|------|--------|-----|-------|
| 1. Create GCP project + enable 5 APIs | ⬜ You | 5 min in GCP Console | Commands in Phase 1 |
| 2. Create private GitHub repo | ⬜ You | 2 min on GitHub | No README, empty |
| 3. Create Cloud SQL instance + DB user | ⬜ You | gcloud commands in Phase 4 | Store password safely |
| 4. Migrate secrets to Secret Manager | ⬜ You | One `gcloud secrets` command per var | Phase 3 has the full list |
| 5. Create Artifact Registry repo | ⬜ You | 1 gcloud command in Phase 6.1 | Run once |
| 6. Grant Cloud Build IAM permissions | ⬜ You | 4 gcloud commands in Phase 6.2 | Run once |
| 7. Push code to GitHub | ⬜ Agent | `git remote add` + `git push` | Ready when repo exists |
| 8. Connect GitHub trigger in Cloud Build | ⬜ You | Phase 6.3 — console UI | Needs GitHub App install |
| 9. First `git push origin main` → watch build | ⬜ Both | Cloud Build logs show progress | ~10–15 min first build |
| 10. Verify live URLs, run smoke tests | ⬜ Both | Check `/api/healthz` + each SPA | Fix any env var gaps |
| 11. Custom domain (optional) | ⬜ You | Phase 7 | DNS + GCP managed TLS |
| 12. Apply to Google for Startups | ⬜ You | Phase 8 | After workload is live |

**Deployment files already committed to repo:** ✅ `Dockerfile.api` · `Dockerfile.web` · `nginx.conf.template` · `cloudbuild.yaml` · `.dockerignore`

**Remaining agent work (Step 7):** Push to GitHub — ready to do the moment you share the repo URL.

---

## Cost Estimate (early stage)

| Service | Estimated monthly cost |
|---------|----------------------|
| Cloud Run (API + Web, low traffic) | ~$0–$5 |
| Cloud SQL db-f1-micro | ~$7–$10 |
| Artifact Registry | ~$0.10/GB |
| Cloud Build (120 free min/day) | ~$0 |
| Secret Manager | ~$0.06/10K accesses |
| **Total** | **~$10–$20/mo** |

With Google for Startups credits, this is effectively free for 1–2 years.

---

*Next step: Let me know when you have the GCP project created and the GitHub repo ready,
and I will implement Steps 3 + 6 (push code + add all four deployment files).*
