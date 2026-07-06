# Google Cloud Deployment Plan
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
# Repeat for: CLERK_SECRET_KEY, OPENAI_API_KEY, NEURPAC_TELEMETRY_HMAC_KEY,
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

## Phase 5 — Code Changes Needed (agent does this)

Three files need to be added to the repo before Cloud Build can work.

### 5.1 `Dockerfile.api` — containerizes the API server
```dockerfile
FROM node:22-alpine AS builder
WORKDIR /app
COPY pnpm-lock.yaml package.json pnpm-workspace.yaml ./
COPY lib/ lib/
COPY artifacts/api-server/ artifacts/api-server/
RUN corepack enable pnpm && pnpm install --frozen-lockfile
RUN pnpm --filter @workspace/api-server run build

FROM node:22-alpine
WORKDIR /app
COPY --from=builder /app/artifacts/api-server/dist ./dist
COPY --from=builder /app/node_modules ./node_modules
ENV NODE_ENV=production PORT=8080
EXPOSE 8080
CMD ["node", "dist/index.mjs"]
```

### 5.2 `Dockerfile.web` — nginx serving all 6 SPAs
```dockerfile
FROM node:22-alpine AS builder
WORKDIR /app
COPY . .
RUN corepack enable pnpm && pnpm install --frozen-lockfile
RUN pnpm -r --filter "./artifacts/!(api-server)" --if-present run build

FROM nginx:stable-alpine
COPY --from=builder /app/artifacts/guardian-qs/dist/public     /usr/share/nginx/html/
COPY --from=builder /app/artifacts/verified-legal-ai/dist      /usr/share/nginx/html/verified-legal-ai/
COPY --from=builder /app/artifacts/atombeam-grid/dist          /usr/share/nginx/html/atombeam-grid/
COPY --from=builder /app/artifacts/kojie-talent-scout/dist     /usr/share/nginx/html/talent-scout/
COPY --from=builder /app/artifacts/autospec/dist               /usr/share/nginx/html/autospec/
COPY --from=builder /app/artifacts/kojie-tools/dist            /usr/share/nginx/html/kojie-tools/
COPY nginx.conf /etc/nginx/conf.d/default.conf
EXPOSE 8080
```

### 5.3 `nginx.conf` — path routing + API proxy
```nginx
server {
  listen 8080;
  root /usr/share/nginx/html;

  location /api/ {
    proxy_pass http://API_CLOUD_RUN_URL/api/;
    proxy_set_header Host $host;
  }

  location /verified-legal-ai/ { try_files $uri /verified-legal-ai/index.html; }
  location /atombeam-grid/     { try_files $uri /atombeam-grid/index.html; }
  location /talent-scout/      { try_files $uri /talent-scout/index.html; }
  location /autospec/          { try_files $uri /autospec/index.html; }
  location /kojie-tools/       { try_files $uri /kojie-tools/index.html; }
  location /                   { try_files $uri /index.html; }
}
```
*(The `API_CLOUD_RUN_URL` placeholder gets substituted at deploy time by Cloud Build.)*

### 5.4 `cloudbuild.yaml` — CI/CD pipeline
```yaml
steps:
  # Build API image
  - name: 'gcr.io/cloud-builders/docker'
    args: [build, -f, Dockerfile.api, -t, 'REGION-docker.pkg.dev/PROJECT/repo/api-server:$COMMIT_SHA', .]

  # Build Web image
  - name: 'gcr.io/cloud-builders/docker'
    args: [build, -f, Dockerfile.web, -t, 'REGION-docker.pkg.dev/PROJECT/repo/web:$COMMIT_SHA', .]

  # Push both
  - name: 'gcr.io/cloud-builders/docker'
    args: [push, 'REGION-docker.pkg.dev/PROJECT/repo/api-server:$COMMIT_SHA']
  - name: 'gcr.io/cloud-builders/docker'
    args: [push, 'REGION-docker.pkg.dev/PROJECT/repo/web:$COMMIT_SHA']

  # Deploy API
  - name: 'gcr.io/google.com/cloudsdktool/cloud-sdk'
    entrypoint: gcloud
    args:
      - run deploy api-server
      - --image=REGION-docker.pkg.dev/PROJECT/repo/api-server:$COMMIT_SHA
      - --region=us-central1
      - --add-cloudsql-instances=guardian-posse-prod:us-central1:gp-postgres
      - --set-secrets=DATABASE_URL=DATABASE_URL:latest,CLERK_SECRET_KEY=CLERK_SECRET_KEY:latest
      # add remaining secrets here

  # Deploy Web
  - name: 'gcr.io/google.com/cloudsdktool/cloud-sdk'
    entrypoint: gcloud
    args:
      - run deploy web
      - --image=REGION-docker.pkg.dev/PROJECT/repo/web:$COMMIT_SHA
      - --region=us-central1
      - --update-env-vars=API_URL=https://api-server-XXXX-uc.a.run.app

images:
  - 'REGION-docker.pkg.dev/PROJECT/repo/api-server:$COMMIT_SHA'
  - 'REGION-docker.pkg.dev/PROJECT/repo/web:$COMMIT_SHA'
```

---

## Phase 6 — Connect GitHub → Cloud Build

In GCP Console:
1. **Cloud Build → Triggers → Create Trigger**
2. Source: GitHub (connect your private repo)
3. Branch filter: `^main$`
4. Config: `cloudbuild.yaml` (repo root)
5. Service account: use the default Cloud Build SA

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

| Step | Who | Effort |
|------|-----|--------|
| 1. Create GCP project + enable APIs | You (5 min in console) | Low |
| 2. Create private GitHub repo | You (2 min) | Low |
| 3. Push code to GitHub | Agent or you | Low |
| 4. Migrate secrets to Secret Manager | You (inventory) + Agent (automate) | Medium |
| 5. Create Cloud SQL instance | You (gcloud commands above) | Low |
| 6. Add Dockerfile.api, Dockerfile.web, nginx.conf, cloudbuild.yaml | Agent | Medium |
| 7. Connect GitHub trigger in Cloud Build console | You (5 min) | Low |
| 8. First push → watch build logs | Both | Low |
| 9. Custom domain (optional) | You | Low |
| 10. Apply to Google for Startups | You | Medium |

**Total agent work: Steps 3 + 6 — I can do both in one session once you have the GCP project created and the GitHub repo ready.**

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
