---
name: Committed .env credential exposure — May 2026
description: A .env file with real credentials from a prior project was committed to git in May 2026 and removed from HEAD in July 2026 but remained in history. Local history scrubbed; GitHub push pending user action.
---

# Credential exposure — May 2026 .env commit

## What happened
Commit `2b80c7ca` (2026-05-19) added `attached_assets/_1779184656685.env` containing real credentials from a previous time-tracking application. The file was deleted in commit `1b345ef9` (2026-07-04) from HEAD but remained readable in git history.

## Credentials exposed (all must be rotated)
- PostgreSQL DATABASE_URL for `db-9642d966a.db001.hosteddb.reai.io` (Replit-hosted, old project)
- NEXTAUTH_SECRET (old NextAuth project)
- ABACUSAI_API_KEY
- NOTIF_ID_PASSWORD_RESET

## What was done
- `git filter-repo --path "attached_assets/_1779184656685.env" --invert-paths --force` — ran 2026-08-12, rewrote all 8888 local commits; verified 0 commits reference the file
- `git remote set-url github ...` — sanitized the `github` remote URL (PAT that was embedded in plain text is now removed)

## Pending — requires user action
1. **Rotate all 4 credentials listed above**
2. **Allow force push on GitHub** (Settings → Branches → master → Edit → Allow force pushes), then run:
   ```bash
   git push github master --force
   ```
   Then re-enable branch protection
3. **Request GitHub secret cache clearing** via https://support.github.com/contact/private-information

## Task refs
- #1228 — force push clean history to GitHub
- #1229 — add .gitignore guard for attached_assets .env files

## Why this matters for future work
The local master and github/master now have DIVERGED SHAs after filter-repo. Any `git push github master` (normal, non-force) will fail with "rejected (non-fast-forward)". Force push is required to reconcile.
