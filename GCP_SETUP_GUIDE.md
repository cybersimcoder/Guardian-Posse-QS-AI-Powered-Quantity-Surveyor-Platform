# GCP Setup Guide — Step-by-Step Execution

> **HISTORICAL — DO NOT RUN THESE STEPS FOR THE PLATFORM TARGET.** They assume
> an empty project and authorize no current action. Start with the
> [review-only regional design](docs/deployment-design/guardian-platform-regional.md)
> and its reused-project inventory review gate. The selected project is
> `creatorvault-467515`; the separate receiver in `cpwe-ai-pcaas` stays untouched.

**Guardian Posse / Kojie Works — Run these in order**
*Work through Steps 1–6 yourself, then hand back to the agent for Step 7.*

---

## Before You Start

You need:
- A Google account with billing enabled at [console.cloud.google.com](https://console.cloud.google.com)
- A GitHub account at [github.com](https://github.com)
- The **Google Cloud CLI** (`gcloud`) installed — OR just use
  **[Cloud Shell](https://shell.cloud.google.com)** in your browser (no install needed)

All `gcloud` commands below can be run in Cloud Shell. Open it by clicking the
`>_` terminal icon at the top-right of the GCP Console.

---

## Step 1 — Create the GCP Project and Enable APIs *(~5 min)*

Run these commands **once**, in order:

```bash
# 1a. Create the project
gcloud projects create guardian-posse-prod --name="Guardian Posse"

# 1b. Set it as your active project
gcloud config set project guardian-posse-prod

# 1c. Enable all 5 required services in one command
gcloud services enable \
  run.googleapis.com \
  cloudbuild.googleapis.com \
  sqladmin.googleapis.com \
  secretmanager.googleapis.com \
  artifactregistry.googleapis.com
```

**Expected output:** Each service shows `Operation ... finished successfully.`

> If `guardian-posse-prod` is taken (project IDs are globally unique), use
> `guardian-posse-2026` or any unique name — just replace it consistently in
> every command below and in `cloudbuild.yaml`.

---

## Step 2 — Create a Private GitHub Repository *(~2 min)*

1. Go to [github.com/new](https://github.com/new)
2. Repository name: `guardian-posse` (or any name you prefer)
3. Visibility: **Private**
4. **Leave everything else unchecked** — no README, no .gitignore, no license
5. Click **Create repository**
6. Copy the SSH URL shown: `git@github.com:YOUR_ORG/guardian-posse.git`

You will give this URL to the agent in Step 7.

---

## Step 3 — Create the Cloud SQL Database *(~10 min)*

```bash
# 3a. Create the PostgreSQL instance (this takes 5–8 min)
gcloud sql instances create gp-postgres \
  --database-version=POSTGRES_15 \
  --tier=db-f1-micro \
  --region=us-central1 \
  --storage-auto-increase \
  --storage-size=10GB

# 3b. Create the database
gcloud sql databases create guardian_posse --instance=gp-postgres

# 3c. Create the app user — REPLACE the password with something strong
gcloud sql users create app_user \
  --instance=gp-postgres \
  --password=REPLACE_WITH_STRONG_PASSWORD
```

**Write down the password** — you will need it in Step 4.

After Step 3a completes, get the instance connection name:
```bash
gcloud sql instances describe gp-postgres --format='value(connectionName)'
# Output will look like: guardian-posse-prod:us-central1:gp-postgres
```
Keep this string — it goes into `cloudbuild.yaml` as `_SQL_INSTANCE`.

---

## Step 4 — Add Secrets to Secret Manager *(~10 min)*

Run one `gcloud secrets create` command per secret. Replace every value
between the quotes with the real value.

```bash
# ── Database ──────────────────────────────────────────────────────────────────
# Connection string using Cloud SQL socket path (used by Cloud Run):
gcloud secrets create DATABASE_URL --replication-policy="automatic"
echo -n "postgresql://app_user:REPLACE_WITH_STRONG_PASSWORD@localhost/guardian_posse?host=/cloudsql/guardian-posse-prod:us-central1:gp-postgres" \
  | gcloud secrets versions add DATABASE_URL --data-file=-

# ── Clerk Auth ────────────────────────────────────────────────────────────────
gcloud secrets create CLERK_SECRET_KEY --replication-policy="automatic"
echo -n "sk_live_XXXX" | gcloud secrets versions add CLERK_SECRET_KEY --data-file=-

gcloud secrets create CLERK_PUBLISHABLE_KEY --replication-policy="automatic"
echo -n "pk_live_XXXX" | gcloud secrets versions add CLERK_PUBLISHABLE_KEY --data-file=-

# ── AI ────────────────────────────────────────────────────────────────────────
gcloud secrets create OPENAI_API_KEY --replication-policy="automatic"
echo -n "sk-XXXX" | gcloud secrets versions add OPENAI_API_KEY --data-file=-

# ── Session ───────────────────────────────────────────────────────────────────
gcloud secrets create SESSION_SECRET --replication-policy="automatic"
echo -n "REPLACE_WITH_LONG_RANDOM_STRING_32_CHARS_MIN" \
  | gcloud secrets versions add SESSION_SECRET --data-file=-

# ── ElevenLabs ────────────────────────────────────────────────────────────────
gcloud secrets create ELEVENLABS_API_KEY --replication-policy="automatic"
echo -n "XXXX" | gcloud secrets versions add ELEVENLABS_API_KEY --data-file=-

# ── Twilio ────────────────────────────────────────────────────────────────────
gcloud secrets create TWILIO_ACCOUNT_SID --replication-policy="automatic"
echo -n "ACXXXX" | gcloud secrets versions add TWILIO_ACCOUNT_SID --data-file=-

gcloud secrets create TWILIO_AUTH_TOKEN --replication-policy="automatic"
echo -n "XXXX" | gcloud secrets versions add TWILIO_AUTH_TOKEN --data-file=-

# ── Nucleus Telemetry HMAC ────────────────────────────────────────────────────
gcloud secrets create NUCLEUS_TELEMETRY_HMAC_KEY --replication-policy="automatic"
echo -n "XXXX" | gcloud secrets versions add NUCLEUS_TELEMETRY_HMAC_KEY --data-file=-
```

> **Tip:** To avoid your terminal history capturing secrets, you can create a
> temp file instead:
> ```bash
> printf 'your-secret-value' > /tmp/s.txt
> gcloud secrets versions add SECRET_NAME --data-file=/tmp/s.txt
> rm /tmp/s.txt
> ```

**Verify all secrets are loaded:**
```bash
gcloud secrets list --project=guardian-posse-prod
# Should show 9 secrets
```

---

## Step 5 — Create the Artifact Registry Repository *(~1 min)*

```bash
gcloud artifacts repositories create guardian-posse \
  --repository-format=docker \
  --location=us-central1 \
  --description="Guardian Posse container images"
```

**Verify:**
```bash
gcloud artifacts repositories list --location=us-central1
```

---

## Step 6 — Grant Cloud Build Permissions *(~2 min)*

```bash
# Get your project number
PROJECT_NUMBER=$(gcloud projects describe guardian-posse-prod \
  --format='value(projectNumber)')

SA="${PROJECT_NUMBER}@cloudbuild.gserviceaccount.com"

# Grant the 4 required roles
gcloud projects add-iam-policy-binding guardian-posse-prod \
  --member="serviceAccount:${SA}" --role="roles/run.admin"

gcloud projects add-iam-policy-binding guardian-posse-prod \
  --member="serviceAccount:${SA}" --role="roles/iam.serviceAccountUser"

gcloud projects add-iam-policy-binding guardian-posse-prod \
  --member="serviceAccount:${SA}" --role="roles/secretmanager.secretAccessor"

gcloud projects add-iam-policy-binding guardian-posse-prod \
  --member="serviceAccount:${SA}" --role="roles/artifactregistry.writer"
```

**Verify:**
```bash
gcloud projects get-iam-policy guardian-posse-prod \
  --flatten="bindings[].members" \
  --filter="bindings.members:cloudbuild" \
  --format="table(bindings.role)"
# Should list 4 roles
```

---

## ✅ Checklist Before Handing Back to Agent

Check off each item before giving the GitHub URL to the agent:

- [ ] Step 1: `gcloud services list --enabled` shows all 5 services
- [ ] Step 2: GitHub private repo created — have the SSH URL ready
- [ ] Step 3: `gcloud sql instances describe gp-postgres` shows `RUNNABLE`
- [ ] Step 4: `gcloud secrets list` shows 9 secrets
- [ ] Step 5: Artifact Registry repo `guardian-posse` exists in `us-central1`
- [ ] Step 6: Cloud Build SA has 4 IAM roles

---

## Step 7 — Hand Back to Agent *(agent does this)*

Reply with:
> "The GitHub repo URL is `git@github.com:YOUR_ORG/guardian-posse.git`"

The agent will then:
1. Add the remote and push all code to GitHub
2. Update the substitution variables in `cloudbuild.yaml` with your actual
   project ID if it differs from `guardian-posse-prod`

---

## Step 8 — Connect GitHub to Cloud Build *(~5 min, after Step 7)*

1. Go to **Cloud Build → Triggers** in the GCP Console
2. Click **Create Trigger**
3. **Name:** `deploy-on-push`
4. **Event:** Push to a branch
5. **Source:** Click **Connect new repository** → select **GitHub (Cloud Build GitHub App)**
   → authenticate → select your `guardian-posse` private repo
6. **Branch:** `^main$`
7. **Configuration:** Cloud Build configuration file → leave as `cloudbuild.yaml`
8. **Substitution variables** (click Add Variable for each):
   - `_PROJECT` = `guardian-posse-prod` *(or your actual project ID)*
   - `_REGION` = `us-central1`
   - `_REPO` = `guardian-posse`
   - `_SQL_INSTANCE` = *(the connection name from Step 3a)*
9. Click **Create**

---

## Step 9 — First Build *(~10–15 min)*

After the trigger is connected, every push to `main` triggers a build.
The agent's push from Step 7 may already have queued one — check:

**Cloud Build → History** — you should see a build running within 30 seconds
of the trigger being connected.

Watch the build logs. The 6 steps in `cloudbuild.yaml` run as:
```
build-api  ──▶  push-api  ──▶  deploy-api  ──┐
                                               ├──▶  deploy-web
build-web  ──▶  push-web  ──────────────────────┘
```

First build takes ~10–15 min (downloading base images, installing pnpm deps).
Subsequent builds: ~5–7 min.

**On success**, GCP Console shows two Cloud Run services:
- `api-server` — at `https://api-server-XXXX-uc.a.run.app`
- `web` — at `https://web-XXXX-uc.a.run.app`

---

## Step 10 — Smoke Tests *(agent does this)*

After the first successful build, give the agent the two Cloud Run URLs.
The agent will:
1. Curl `/api/healthz` to verify the API is live
2. Check each SPA path (`/verified-legal-ai/`, `/talent-scout/`, etc.)
3. Flag any secrets that are missing or misconfigured

---

## Step 11 — Custom Domain *(optional)*

Once the `web` Cloud Run service is live:
1. **Cloud Run → web → Manage Custom Domains**
2. Add `app.kojie.works` (or whichever subdomain you choose)
3. Copy the CNAME record GCP gives you
4. Add it to your DNS provider (Cloudflare, Route 53, etc.)
5. GCP issues a managed TLS certificate automatically — takes 15–30 min

---

## Step 12 — Google for Startups Application

Once any workload is running on GCP, apply at:
**[cloud.google.com/startup](https://cloud.google.com/startup)**

Have ready:
- Incorporated entity name + EIN
- GCP project ID (`guardian-posse-prod`)
- Brief description: *AI verification engine, 28-patent portfolio, formal proof system, data center compression, humanoid sensorimotor codec*
- Monthly GCP spend (even $10/mo shows active usage)

---

*Start at Step 1. Come back with the GitHub repo SSH URL when Steps 1–6 are done.*
