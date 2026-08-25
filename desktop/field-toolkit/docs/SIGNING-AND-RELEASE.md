# Signing and Release — Kojie Field Toolkit

This document is the single source of truth for **how the Kojie Field
Toolkit gets signed and released**, and **what secrets you must add to
the GitHub repo** to enable each layer of trust. It exists so a new
maintainer can cut a release without asking anyone for help, and so a
DOE / NRC / CMMC procurement reviewer can audit the trust chain end to
end without reading the source.

If you're reading this because Sectigo just sent you a quote and you're
deciding what to buy — skip to [Windows signing — pick a path](#windows-signing--pick-a-path).

---

## TL;DR

| Layer | Purpose | Required secret(s) | Without it |
|---|---|---|---|
| **Windows code-sign** (Authenticode) | SmartScreen + Group Policy trust | One of: `AZURE_TRUSTED_SIGNING_*` (preferred) **or** `WINDOWS_CERT_PFX_BASE64` + `WINDOWS_CERT_PASSWORD` | Installer ships unsigned. SmartScreen warns the user. |
| **Linux GPG sign** | `gpg --verify` trust on the AppImage + SHA256SUMS | `GPG_PRIVATE_KEY_BASE64`, `GPG_PASSPHRASE`, `GPG_KEY_ID` | AppImage ships unsigned. `sha256sum -c` still works. |
| **macOS code-sign / notarize** | Gatekeeper trust for Apple Silicon + Intel DMGs | `APPLE_CERTIFICATE_BASE64`, `APPLE_CERTIFICATE_PASSWORD`, `APPLE_ID`, `APPLE_APP_SPECIFIC_PASSWORD`, `APPLE_TEAM_ID` | DMGs still ship with SHA-256 hashes, but macOS may show an unidentified-developer warning. |
| **GitHub Release** | Durable download URL for `/downloads` page | none — uses default `GITHUB_TOKEN` | Workflow fails on `softprops/action-gh-release` step. |
| **Update check** | `Help → Check for Updates…` menu item | none — public GitHub API | User can still download manually from the Releases page. |

Every signing step is **gated** on its secrets being present. If a secret
is missing, the workflow keeps running and ships an unsigned artifact
rather than failing — so you can start releasing immediately and turn on
signing one layer at a time as procurement catches up.

### macOS signing and notarization

The macOS job produces two DMGs: one for `arm64` Apple Silicon Macs and one
for `x64` Intel Macs. Each release includes `MAC-SHA256SUMS.txt`, which can
be checked with:

```bash
shasum -a 256 -c MAC-SHA256SUMS.txt
```

Before Apple Developer credentials are provisioned, the DMG is intentionally
released as an unsigned, hash-verifiable build. For a normal end-user
release, add the five Apple secrets shown in the table above. The workflow
passes them to electron-builder so the same native artifacts can be
code-signed and notarized without changing the app's offline runtime
behavior.

---

## Windows signing — pick a path

There are two routes to a valid Authenticode signature. **Pick one. Do
not try to run both.** The CI workflow chooses Azure Trusted Signing
if its secrets are set and falls back to PFX otherwise.

### Path A — Azure Trusted Signing (recommended)

**What it is.** Microsoft's modern Authenticode service. Certificates
are **minted per-signing-call** from a Trusted Signing Account, so
there's no long-lived `.pfx` to leak. Pricing as of 2026 is roughly
**$10/month** for unlimited signings in a single account, plus a
one-time identity validation (Microsoft Partner status or DUNS-backed
business verification).

**Why we prefer it.**
- No `.pfx` file living on a CI runner or in someone's email.
- No two-year renewal panic — the underlying root is rotated by Azure.
- Hardware-backed keys held in the Azure HSM, never exposed to GitHub.
- Cheaper than Sectigo / DigiCert OV (~$300–600/year).
- Microsoft's own root, so SmartScreen reputation builds faster.

**One-time setup.**
1. Create an Azure subscription if you don't have one.
2. In the Azure portal, search for **Trusted Signing** → create a
   _Trusted Signing Account_ in a region near your CI (e.g. `eastus`).
3. Complete identity validation (Microsoft Partner ID or business
   verification with a DUNS number — takes 1–3 business days).
4. Create a **certificate profile** inside the account. Pick **Public
   Trust** for production binaries.
5. Create an **App Registration** in Microsoft Entra ID (Azure AD) and
   give it the `Trusted Signing Certificate Profile Signer` role on
   the certificate profile from step 4.

**Repo secrets to add** (Settings → Secrets and variables → Actions):

| Secret | Where to find it |
|---|---|
| `AZURE_TRUSTED_SIGNING_TENANT_ID` | Entra ID → Overview → Tenant ID |
| `AZURE_TRUSTED_SIGNING_CLIENT_ID` | App Registration → Overview → Application (client) ID |
| `AZURE_TRUSTED_SIGNING_CLIENT_SECRET` | App Registration → Certificates & secrets → New client secret |
| `AZURE_TRUSTED_SIGNING_ENDPOINT` | Trusted Signing Account → Overview (e.g. `https://eus.codesigning.azure.net/`) |
| `AZURE_TRUSTED_SIGNING_ACCOUNT_NAME` | The account name you picked in step 2 |
| `AZURE_TRUSTED_SIGNING_CERT_PROFILE_NAME` | The certificate profile name from step 4 |

That's it — push a `v*` tag, the next release is signed.

### Path B — PFX certificate (Sectigo / DigiCert OV)

**When to use it.** You already bought a Sectigo / DigiCert OV cert and
need to use it before it expires. New deployments should use Path A.

**Repo secrets to add:**

| Secret | Value |
|---|---|
| `WINDOWS_CERT_PFX_BASE64` | `base64 -w 0 < kojie-codesigning.pfx` |
| `WINDOWS_CERT_PASSWORD` | The password you set on the PFX |

`electron-builder` reads `CSC_LINK` + `CSC_KEY_PASSWORD` from env (the
workflow sets these from the secrets above) and Authenticode-signs the
NSIS installer + portable .exe during the build.

> ⚠️  **EV certificates require a USB HSM** and cannot run unattended
> in GitHub Actions. If your cert is EV, sign locally on a developer
> machine instead — the rest of the pipeline still works for the Linux
> path.

---

## Linux GPG signing

Linux doesn't have Authenticode. The equivalent trust anchor is a
detached **GPG signature** on the AppImage plus a **signed SHA256SUMS
manifest**. Procurement / IT vetters run:

```bash
gpg --recv-keys 0xKOJIE_KEY_ID                        # one-time
gpg --verify SHA256SUMS.asc SHA256SUMS                # trust the manifest
sha256sum -c SHA256SUMS                               # trust every file
gpg --verify KojieFieldToolkit-*-linux-x86_64.AppImage.asc \
            KojieFieldToolkit-*-linux-x86_64.AppImage
```

### One-time key generation

```bash
gpg --batch --full-generate-key <<EOF
Key-Type: EDDSA
Key-Curve: ed25519
Subkey-Type: ECDH
Subkey-Curve: cv25519
Name-Real: Kojie.works Release Signing
Name-Email: release@kojie.works
Expire-Date: 2y
Passphrase: <strong-passphrase>
%commit
EOF

# Get the long key ID (looks like 0x1234567890ABCDEF).
gpg --list-secret-keys --keyid-format=long release@kojie.works

# Publish the public key so verifiers can `gpg --recv-keys`.
gpg --send-keys 0xYOURKEYID

# Export the private key for CI (DO NOT commit this anywhere).
gpg --export-secret-keys --armor 0xYOURKEYID | base64 -w 0 > release-key.b64
```

### Repo secrets to add

| Secret | Value |
|---|---|
| `GPG_PRIVATE_KEY_BASE64` | Contents of `release-key.b64` |
| `GPG_PASSPHRASE` | The passphrase from the keygen step |
| `GPG_KEY_ID` | Long key ID without the `0x` prefix |

`scripts/sign-linux.sh` imports the key into an ephemeral `GNUPGHOME`,
signs every `.AppImage` in `release/`, generates `SHA256SUMS`, and
signs the manifest itself. The ephemeral keyring is destroyed at the
end of the step.

---

## Cutting a release

```bash
# 1. Bump version
cd desktop/field-toolkit
npm version patch        # or `minor` / `major`
# (this also commits + tags)

# 2. Push tag — triggers .github/workflows/release-installer.yml
git push origin main --tags

# 3. Watch the workflow
gh run watch

# 4. CI creates a DRAFT release at
#    https://github.com/<owner>/<repo>/releases — DO NOT publish yet.

# 5. Smoke test
#    Windows: download Setup .exe, install on a clean Win11 VM, verify
#             SmartScreen says "Verified publisher: Kojie.works".
#    Linux:   wget the AppImage + .asc + SHA256SUMS + SHA256SUMS.asc.
#             Run the gpg + sha256sum chain shown on the Downloads page.
#    macOS:   download the matching arm64 or x64 DMG, run
#             `shasum -a 256 -c MAC-SHA256SUMS.txt`, mount it, and launch
#             the app on a clean Mac. If Apple secrets are absent, record
#             the expected Gatekeeper unidentified-developer warning.

# 6. Update the SHA-256 hashes on kojie.works/downloads (Downloads.tsx
#    hero/verify cards).

# 7. Promote the draft → Published on GitHub Releases.
```

---

## Update channel — how the toolkit checks for new versions

The toolkit ships **with no background update polling**. It does
*not* run `electron-updater` and does *not* phone home on a timer.

What it does ship:
- `Help → Check for Updates…` menu item (see
  `src/main.ts → buildAppMenu`).
- When the user clicks it, the main process makes **one** HTTPS request
  to `https://api.github.com/repos/<owner>/<repo>/releases/latest`,
  compares `tag_name` to `app.getVersion()`, and shows a dialog.
- If a newer version exists the dialog has an "Open Release Page" button
  that opens the GitHub Releases page in the user's default browser.
  The toolkit **never downloads or installs the update itself**.

This is by design. DOE / NRC / CMMC procurement requires that no
background process from a desktop app initiates outbound traffic to
the internet. The user-initiated click is auditable and shows up in
network logs as a one-off request rather than periodic chatter.

If you ever need fully-automatic updates for a non-regulated audience,
add `electron-updater` behind an opt-in toggle and document the trade-off
here. Do not flip it on by default.

---

## Threat model — what each signature protects against

| Threat | Mitigation |
|---|---|
| Attacker replaces the .exe on a mirror | Authenticode sig invalid → SmartScreen blocks |
| Attacker replaces the .AppImage on a mirror | `gpg --verify` fails → user sees "BAD signature" |
| Attacker swaps one file inside the release | `sha256sum -c SHA256SUMS` fails on that file |
| Attacker swaps `SHA256SUMS` itself | `gpg --verify SHA256SUMS.asc` fails |
| GitHub account compromise | Out of scope — covered by branch protection + 2FA on the org |
| GPG private key compromise | Revoke key, publish revocation cert, rotate `GPG_KEY_ID` secret |
| Azure Trusted Signing creds leak | Rotate client secret in Entra ID; old signatures stay valid (cert was time-limited) |

The two layers are independent on purpose — if one root is compromised
(GPG private key leak, or Microsoft pulls a signing cert), the other
still anchors trust for that platform.
