# Sovereign Package Installation Runbook

This runbook is for the offline Sovereign Package installer. It does not alter
routers, switches, firewalls, access points, or any other network device. Those
changes require a separately approved change procedure.

The package definition is
`artifacts/api-server/src/data/sovereign-package-manifest.json`. Do not edit a
local list of components into an installation command; use only component and
regulation-pack identifiers declared in that manifest.

## Operator inputs (obtain before installation)

Record these values in the deployment change record:

1. Target OS and architecture, free disk capacity, and Node/pnpm versions.
2. Package release media and its approved integrity record.
3. Optional component IDs and regulation-pack IDs, exactly as named in the
   manifest.
4. For every `requiredSecretRefs` entry in the selected manifest components,
   the **reference name and vault/KMS/environment reference**. Examples:
   `DATABASE_URL=vault://customer/prod/database-url` and
   `OTCOMPLY_NODE_KEY=${OTCOMPLY_NODE_KEY_REF}`. Do not paste a secret value
   into the command, terminal history, template, receipt, ticket, or log.
5. Training choice: `context` (default) or `lora`. For LoRA also obtain the
   approved local corpus directory, corpus approval metadata, evaluation
   metadata showing a pass, and an approved Apple Silicon MLX training host.

## Online-connected staging procedure

Use this only on an approved connected staging host to acquire and verify
release media. The installer itself still uses `--mode offline`; it does not
enable network installation or network-device configuration.

1. Verify release-media provenance according to the customer change record.
2. Inspect the deterministic, non-mutating plan:

   ```bash
   bash scripts/offline/install-sovereign-package.sh --mode offline \
     --component <manifest-component-id> --regulation-pack <manifest-pack-id> \
     --secret-ref <REQUIRED_REF>=<vault-or-kms-reference> \
     --non-interactive --plan-only
   ```

3. Transfer only the verified release bundle and required approved local
   dependencies to the target media. Do not transfer a populated secret file.
4. Continue with the air-gapped procedure below.

### Delivered-artifact integrity scope

Before any local installer stage runs, the orchestrator hashes every entry in
each included component's `deliveryIntegrity.artifacts[]` and compares the
exact path with its declared `sha256`. A missing artifact declaration, missing
file, path outside the repository, or mismatch fails closed and writes a
`NOT_READY` receipt; no stage is started. This verifies the declared delivered
files, not the behavior of a running deployment.

The receipt records kind, path, expected hash, actual hash, and result for every
artifact of every included component. It is explicitly `signed: false` unless
a real receipt signature is supplied and verified. An unsigned receipt is
integrity evidence, not a signed attestation.

### Local start and readiness probes

Without `--skip-start`, the sovereign installer launches
`scripts/offline/start.sh --no-open` after installation, waits for a bounded
local API startup gate, and then evaluates each selected component's unique
manifest probe. Relative HTTP paths use the configured local API port. Explicit
URLs are accepted only for `localhost`, `127.0.0.1`, or `::1`, including
component-specific local ports. The returned status must equal
`expectedStatus`; arbitrary hosts are rejected without a request.

An `authRequired` probe needs an approved token supplied through
`SOVEREIGN_PROBE_AUTH_TOKEN` or a local token file named by
`SOVEREIGN_PROBE_AUTH_TOKEN_FILE`. The token is not written to logs or receipts.
Without it the probe remains pending. With `--skip-start`, the runtime-start
stage and every runtime probe are pending, and the receipt is always
`NOT_READY`.

### Component activation evidence

Completion of the shared API installer is not fanned out as proof that every
capability is active. Each selected bundled capability receives its own stage:

- Calculator Runtime requires its verified compiled runtime to contain the
  `recommend-calculators` route marker.
- VeriGate requires the compiled `relay-status` marker.
- AI Governance requires the compiled `governance-feed` marker and a verified
  delivered web artifact.
- Evidence Tracking requires its separately declared and verified
  `evidenceHubEngine` artifact plus the compiled readiness-registration marker.
- Nucleus Codebooks runs its codebook build and governed local runtime
  provisioning as its own stage.

SpiderClaw is different: the API bundle does not activate its standalone
service. Its already verified archive, checksum, and package manifest are copied
to the protected `.guardian-posse/packages/spiderclaw` staging directory, and
the component remains pending until an operator performs an approved root
service activation. Staging never runs network discovery or network-device
configuration. LSOA likewise remains pending unless its platform installer
actually runs. Every selected component stage must pass before the receipt can
be `READY`.

## Air-gapped installation procedure

1. Mount the verified media and unpack it on the target. Ensure Node.js,
   pnpm, all package dependencies, local model assets, and any requested MLX
   runtime are already present; the installer will fail rather than download.
2. Run the plan command above. Confirm the printed modules and regulation packs
   match the change record. `--plan-only` creates no configuration or receipt.
3. Run the installation. Supply each required reference, never its value:

   ```bash
   bash scripts/offline/install-sovereign-package.sh --mode offline \
     --component <manifest-component-id> --regulation-pack <manifest-pack-id> \
     --secret-ref <REQUIRED_REF>=<vault-or-kms-reference> \
     --non-interactive --skip-start
   ```

4. The installer writes only
   `.guardian-posse/sovereign-package.env.template`, which contains blank
   `*_REF` placeholders, and a mode-0600 installation receipt. Populate
   runtime secret resolution through the approved vault/KMS agent, not this
   template.
5. With the approved runtime secret resolver active, start the stack using the
   normal approved start procedure. Re-run the sovereign installer without
   `--skip-start` only when live health probing is authorized.
6. Review `.guardian-posse/sovereign-installation-receipt.json`. Its state is
   `NOT_READY` whenever start/probes were skipped or required live probes fail;
   it is `READY` only after the probes pass. A receipt is not authorization to
   go live until the customer acceptance checks pass.

## Training control

`context` creates the governance Modelfile/context path and is the normal
offline choice. It is not a trained adapter. True LoRA is never inferred from
a regulation pack. Invoke it explicitly only after the data gate:

```bash
bash scripts/offline/finetune-regulations.sh --lora \
  --lora-data <approved-local-data-dir> \
  --approved-corpus-metadata <approved-corpus.json> \
  --evaluation-metadata <passing-evaluation.json>
```

The command fails closed if metadata, `train.jsonl`/`valid.jsonl`, Apple
Silicon, or the pre-provisioned `mlx_lm` runtime is absent. A successful run
writes `adapter-identity.json` with corpus/evaluation hashes and rollback
instructions. It does not silently substitute prompt injection for LoRA.