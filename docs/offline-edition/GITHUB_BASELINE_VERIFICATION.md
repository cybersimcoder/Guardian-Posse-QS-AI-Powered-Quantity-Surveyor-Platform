# GitHub baseline verification — observed 2026-11-02 UTC

## Measured source facts

- Canonical private repository:
  `cybersimcoder/Guardian-Posse-QS-AI-Powered-Quantity-Surveyor-Platform`.
- Default/live installation branch: **`master`**, protected.
- Observed branch tip: **`0f0c1cd52597b0d27df80d766fea77fe081e540c`**.
- Authenticated Git `ls-remote` and GitHub API branch reads agreed on that pin.
  The workspace's existing Git/GitHub CLI authorization was usable.
- The connector was attached/marked healthy but supplied no usable connection;
  public unauthenticated access returned 404. Neither was used as proof that
  the private branch was missing.
- No branch, protection, workflow, release or physical Hub was changed.

## GitHub checks and protection

At the observed commit, all currently required check contexts were completed
with conclusion **success**:

| Required context | Observed conclusion |
| --- | --- |
| `qs-source-and-build` | success |
| `source-regressions` | success |
| `audit` | success |
| `lint` | success |
| `api-regressions` | success |
| `ui-regressions` | success |

Additional `verigate-fixture-controls` and `defense-case` checks also succeeded.
Two `audit` runs were returned, both successful. Protection required strict
up-to-date checks and enforced them for administrators; the observed required
approving review count was zero. This does not remove the operator's independent
change/recovery approval requirements. The combined legacy status endpoint
returned `pending` with no status entries; successful check-run conclusions
above are the actual observed CI evidence.

## Exact delivered-file comparison

SHA-256 values below were calculated from bytes fetched at the immutable pin:

| Live file | SHA-256 |
| --- | --- |
| `docs/offline-edition/FULL_HUB_INSTALL.md` | `5771096d4b4edfd796814c16979312e2e169f8f82ba03cdc3134b291de3b59fc` |
| `scripts/offline/install-mac-hub.sh` | `3c7ac037723642eec8984afec2dbcc971f1b6315c1bb0d147b7ccd26b7d7aba3` |
| `scripts/offline/install.sh` | `2983e7058750d07887146f47f8b5aed7aad36945d0a325d5ef7f8703d1a7d27c` |
| `scripts/offline/start.sh` | `777998e20da000de871deed7e3d4dbbcc90f36312521e2b8301818c25d5ea8c8` |
| `scripts/offline/verify-mac-hub-source-pin.sh` | `3ab5dd3679ab7d0270ba6b5279f6d0aaed15c29115c443515b2b7012e5bf76b8` |

Both live installers support the maintained full-Hub path. The Mac installer
supports `--production-baseline`, `--expected-source-commit`, `--migrate-from`
and `--backup-restore-confirmed`. `start.sh` and the source-pin verifier matched
the workspace at comparison time.

The live installers differ from the workspace around optional Isabelle
verification: the live versions require explicit full-proof assets and fail
when explicitly requested verification fails. Do not overwrite them with older
workspace copies merely to make file comparisons equal.

The CRM importer route
`artifacts/api-server/src/routes/crm-contact-import.ts` was **absent at this pin**.
This live baseline is therefore not every current workspace improvement.
The installation guide initially matched GitHub; this verification record and
its linked live-branch procedure are subsequent workspace documentation changes
and are not present at the observed commit.

## Disposition and use

**Source and CI verified; physical installation/startup NOT VERIFIED.**
No independent native release signature, Mac notarization, backup restore,
on-Mac build, service cutover, all-product workflow, reboot or Pi acceptance was
witnessed by this inspection. Git object IDs and checksums are not release
signatures.

Use [FULL_HUB_INSTALL.md](FULL_HUB_INSTALL.md) for the numbered download,
fresh/migration installation, startup and recovery procedure. Recheck the live
branch and protection before approving another pin. If `master` advances, stop,
review its checks and contents, then deliberately revise the approved commit.
Documentation changes here require normal source review/promotion before a
future GitHub checkout contains them; hosted guide changes require publication.
