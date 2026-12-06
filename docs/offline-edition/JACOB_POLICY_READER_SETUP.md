# Jacob source-policy reader — prepared, not installed

## Status and authority

This is a reviewable setup plan and manual diagnostic, **not activation**.
No App, installation, permission grant, key, secret or variable was created.
No manual workflow was dispatched, source admitted, native signature produced or
working Hub changed. Do not treat this document as approval of those operations.

The normal GitHub workflow token can read check runs and the REST environment
bypass field. Its full source-protection read was denied. GraphQL does not
avoid that permission requirement. The proposed reader supplies only the
missing read authority; it does not replace independent source approval.

**The signing workflow remains unchanged by this preparation.** Validate the
reader separately, then review its integration into native source admission.
The complete Jacob application still requires canonical reconciliation and
qualification. Private environment-reviewer plan eligibility is still unresolved.

## Proposed App boundary

| Setting | Required proposal |
| --- | --- |
| Owner | `cybersimcoder`, matching the current canonical personal repository |
| Installation availability | **Only on this account**, not a public cross-account App |
| Repository selection | **Only select repositories**, exactly `Guardian-Posse-QS-AI-Powered-Quantity-Surveyor-Platform` |
| Repository permission | **Administration: Read-only** |
| Implicit permission | Metadata read, assigned by GitHub |
| Other repository permissions | No access; do not add Contents, Actions or Checks permissions |
| Organization/user permissions | None |
| Webhooks | Inactive; no event subscriptions or webhook secret |
| User OAuth flow | Not used; no callback or user-authorization flow is needed for this diagnostic |
| Native authority | None: no signing certificates, notarization, Azure roles, write permission or workflow dispatch |

The installation-token request is separately narrowed to Administration read
and this single repository. The diagnostic also reads its token's repository
listing and refuses any other/multiple/public repository. That proves the
**issued token's** repository scope, not every installation or permission
available to the long-lived App key. The owner must verify the App's original
permission and installation scope too; do not register/install it broadly and
rely only on token narrowing.

Do not create this private App under a different organization and silently
change source ownership. A future organization transfer changes exact source
identity and needs its own approval and reviewed configuration transition.
The Enterprise billing/setup contact does not change GitHub or signing identities.

## Owner checklist — actions require separate approval

1. Review the restricted adapter, its tests and
   `.github/workflows/verify-jacob-policy-reader.yml`. Review a tool-only change
   separately from full Jacob application admission. Neither merging nor
   installation is authorized by this preparation.
2. After approval, the repository owner registers the private GitHub App in
   GitHub's developer settings, using the boundary above. Select
   **Administration → Read-only**, not read/write. Install on the one named
   repository only. Stop if GitHub requests additional authority.
3. **Before generating or storing a key**, separately approve and establish the
   `jacob-source-policy-reader` GitHub environment. Its actual rules must require
   an independent reviewer, prevent self-review, disallow administrator bypass,
   and allow exactly the `master` **branch**, not tags/wildcards/all protected
   branches. The preflight verifies these rules with the ordinary workflow token.
   The name alone is not protection.
4. The current private-repository reviewer-plan rejection applies to this proposed
   protected key store too. **Stop if the plan cannot enforce these rules.**
   Do not leave an unprotected replacement, move the key to repository secrets,
   waive review, start a paid plan/trial or transfer the repository to continue.
5. Only after the tool commit is independently reviewed, merged under separate
   authorization, and key storage qualified, configure these public repository
   variables through the approved GitHub configuration process:

   | Variable | Meaning |
   | --- | --- |
   | `JACOB_POLICY_READER_CLIENT_ID` | App's non-secret Client ID from GitHub |
   | `JACOB_POLICY_READER_REVIEWED_COMMIT` | Exact lower-case 40-character tool commit on canonical master |

   This is a **tool-only** pin, not `JACOB_RELEASE_SOURCE_COMMIT`. Do not
   self-compute approval from the workflow head or relabel source/recovery pins.
   A later master commit requires renewed review and a separately approved pin.
6. With separate credential-provisioning approval, the owner generates a new
   App key and enters it directly into the **protected environment's** GitHub
   secret `JACOB_POLICY_READER_PRIVATE_KEY`. Never send it in chat, upload it to
   this workspace, commit it, or copy an existing integration/PAT/signing key.
   Do not use a repository-wide secret or reuse this key for native signing.
   No key is requested or configured by this preparation.
7. Select an independent approver. The person initiating a run cannot approve
   that same run when self-review is prevented. If there is no eligible distinct
   approver, stop; do not disable the restriction.
8. After separate **read-only diagnostic dispatch** approval, choose canonical
   `master`, supply the exact reviewed tool commit and explicitly approve policy
   reading. This workflow has no push/PR trigger. It first checks the independent
   tool pin and actual key-store protection, then waits for environment approval.
   No native runner, signing environment or publication step is involved.
9. Inspect the bounded diagnostic artifact. Success must be
   `READ_ACCESS_VERIFIED_NOT_SOURCE_ADMISSION`, with the expected commit and
   repository, one token-visible private repository, enforced/admin-bound strict
   source checks, and `sourceAdmitted: false`. Its response checksum is unsigned:
   it is not a receipt signature, source admission, a native signature or target
   acceptance. Do not suppress a failure or credit synthetic test success as
   live App verification.

## Prepared execution boundaries

- The official token action is pinned to the inspected v3 commit
  `f418cff399f7aef4c2f0ad47e25ca7a6abbdd6fc`. Its inputs request only the named
  owner/repository and Administration read. Automatic token revocation at job end
  remains enabled. Reassess action/tool compatibility before activation.
- The private key is passed only to that action. Its short-lived token is passed
  only to the restricted adapter, not emitted as a job output or artifact.
- The adapter's HTTP calls are fixed to `api.github.com`, use GET only, reject
  redirects, have a timeout and never print response bodies or credentials.
  They read the installation repository listing and exact master-protection
  endpoint only. Normal workflow-token reads stay separate.
- The official action independently creates and revokes its short-lived token;
  those credential-lifecycle operations do not grant repository write authority.
- The inspected master must match the reviewed tool commit before and after
  policy inspection. Changed master, unbound check issuers, non-strict checks,
  administrator exemptions or unavailable reads refuse.
- This diagnostic intentionally does **not** wire the key into native signing.
  After a successful owner-approved live test, review a separate adapter handoff
  into the complete source-admission workflow. The existing workflow remains
  blocked on source-policy access until then.

## Revocation and retained evidence

The owner can uninstall the App and revoke its key, then remove its protected
environment secret after checking no authorized run is active. Do not delete
source history, reviewed pins, audit evidence or signing credentials as part of
reader revocation. Do not delete a preexisting environment to undo this plan.

## Provider references

- [Registering a GitHub App](https://docs.github.com/en/apps/creating-github-apps/registering-a-github-app/registering-a-github-app)
- [GitHub App authentication in Actions](https://docs.github.com/en/apps/creating-github-apps/authenticating-with-a-github-app/making-authenticated-api-requests-with-a-github-app-in-a-github-actions-workflow)
- [Official token action at the preparation pin](https://github.com/actions/create-github-app-token/tree/f418cff399f7aef4c2f0ad47e25ca7a6abbdd6fc)
- [REST branch-protection permissions](https://docs.github.com/en/rest/branches/branch-protection#get-branch-protection)
