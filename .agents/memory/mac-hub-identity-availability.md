---
name: Mac Hub identity availability
description: Native identity provisioning, cloud permission separation and customer access acceptance
---

The operator confirmed that their earlier working Command and Pi-installation access used Google/cloud sign-in, not a pre-existing Mac-local password account.

**Why:** This distinction matters when a native local-account endpoint reports first setup incomplete: that observation alone is not evidence that the earlier cloud account was deleted.

**How to apply:** Explain the separate local administrator provisioning step and its database write before proceeding. Do not copy Google passwords, join authority by matching email, or describe local setup as restoring cloud-owned records. Check actual native workflow authorization after setup.

The user requires automated customer identity setup and dependable authorized
application access, rather than manual Clerk configuration blocking installations.
Native local identity must be chosen explicitly, independent of optional hosted
Clerk credentials. Preserve existing signing keys and accounts during updates.

**Why:** The operator explicitly rejected installations that leave applications
inaccessible because authentication was not provisioned. Optional hosted keys
must not unexpectedly change a native Hub's identity authority.

**How to apply:** Qualify local identity separately from each application's data
ownership and permission model. A local login never proves access to Clerk-owned
records; no email matching, anonymous fallback or universal admin bypass is
allowed. The user has since selected Hub-computer-only automatic installation
operator access; see [the login-free boundary](offline-hub-login-free-boundary.md).
Native delivery needs real first-boot access under the selected authority, reload,
expiry/revocation, internet-loss and verified recovery acceptance. Source
checks and successful key provisioning do not establish those results.

Offline and white-label installation owners need deployment-scoped administrator
access, not only the non-human login-free operator session. Existing Hub users
must retain their identities, privileges and historical record custody.

**Why:** The operator explicitly requested an engineered local/white-label access
solution after broken login blocked the Hub, and stated that offline installation
owners need administrator access.

**How to apply:** Provide an authenticated local administrator path with recovery
and consistent app integration, independent of cloud login. The operator explicitly
selected automatic unlock for the trusted Mac owner, not a recurring local-password
prompt. Require a device-bound owner proof and reviewed existing-account binding.
Do not promote arbitrary loopback clients, infer
historical ownership from email, or grant customer owners cloud-wide authority.

Keep an administration-recovery destination discoverable even when owner
verification fails; navigation must not grant administrator authority.

**Why:** The operator reported missing administrative tabs after prior local
owner-access work. Hiding every entry also hides the authorized recovery path.

**How to apply:** Use verified installation roles for controls, provide a locked
recovery view for ordinary operators, and preserve existing accounts and keys.

Existing password-authenticated installation accounts must remain usable in
login-free builds, including admin and superAdmin accounts. An installation
operator notice must not hide credential inputs. Failed or expired personal
sessions must require recovery, not silently replace the person with a guest.

**Why:** The operator repeatedly reported being locked out by an admin-only
banner while the verification page offered no inputs, and explicitly requires
retaining admin/super-admin roles and Command tabs throughout the full offline Hub.

**How to apply:** Verify identity and role against the local server before
committing all local transport aliases. Preserve native Keychain/pin proof as
a separate authority and transfer owner sessions only to enrolled local origins.
Never package private keys or use cloud email matching to invent local privileges.

Keep administrator navigation consistent on the Guardian QS MARSSIM landing
path as well as the outer Hub and Command menus.

**Why:** After the blocking banner disappeared, the operator again reported
missing tabs and administrative pages when entering through the MARSSIM button.
Fixing only an outer navigation surface does not satisfy that access requirement.

**How to apply:** Audit landing-page shortcuts against the same verified
installation authority, distinguish project-selected tabs from administrative
permissions, and keep recovery discoverable without granting privileges.

Do not use the presence of a Clerk secret alone to select native local
authorization. When explicit local mode is absent, select only exact native loopback paths with no cookies and
either no bearer (deny locally) or a signature-verified platform bearer.
Unknown/SSO bearers retain hosted authorization; never select local authority
from an unverified JWT claim.

**Why:** The operator reported Nucleus and VeriGate summary reads matching Clerk
key-configuration errors while local account endpoints responded normally. Partial
hosted configuration must not obstruct an independently authorized native
operator or promote that operator into cloud identity.

**How to apply:** Keep both middleware passes and route-level authorization
consistent. Simulated host eligibility tests must explicitly prevent field
endpoint execution; passing those tests is not native activation or flow proof.

Keep native VeriGate legacy-ledger summaries under the existing local
super-administrator evidence boundary, not an anonymous or namespace-wide
Clerk exemption.

**Why:** Legacy ledger summaries span records without verified owner/issuer
binding. Restoring availability must not grant a local installation identity
access merely because that identity exists, nor imply trusted issuance.

**How to apply:** Preserve privileged local read authority and separate native
deployment acceptance from source tests. Do not copy cloud keys or create
replacement accounts to bypass a summary-read configuration error.

The operator requires fixing recurring Clerk-key failures across offline
installations as one authentication boundary, not continuing per-endpoint fixes.
Explicit native local mode must avoid cloud middleware and cloud session reads,
while retaining local roles, receipt checks, enrollment and CRTA authority.
This includes browser bootstrap and shared navigation: local account pages must
render without a cloud provider, and optional Clerk keys must not change native
identity selection. Do not repair offline availability by making it depend on
internet access to Clerk.

**Why:** Multiple offline governance reads repeatedly failed on cloud key
configuration even when the local account interfaces worked. The operator
identified VeriGate as the heart of the product and required a comprehensive
repair without weakening governance.

**How to apply:** Audit direct SDK calls as well as outer middleware and every
native launcher. Cloud-only ownership stays explicitly unavailable without a
separate local adapter; never join owners by email. Source tests do not prove
that a physical Mac's compiled API loaded the repaired bytes.

## Human-account UI recovery is a bounded acceptance

The operator confirmed that isolating provider-bound UI hooks and explicitly
selecting local human-account mode restored the native sign-in/account-setup
screen without adding Clerk keys.

**Why:** A blank frontend did not justify restarting the working API, copying
cloud credentials, recreating accounts, or enabling automatic operator access.

**How to apply:** Preserve this bounded repair posture. Rendering the local
account screen does not prove successful authentication, all-app navigation,
cloud ownership, command authority, or full native workflow acceptance. It does
not replace the separate default Hub-computer access policy.