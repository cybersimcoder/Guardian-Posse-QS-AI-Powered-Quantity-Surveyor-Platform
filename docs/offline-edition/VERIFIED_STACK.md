# Verified offline AI Governor + Gov^rnd stack

The verified stack is one content-addressed delivery for the AI Governor,
Gov^rnd, audit storage, Nucleus, and one selected operator surface. It is
intentionally separate from the legacy installers: it never installs a
runtime, downloads a model, curls an installer, or falls back to a Hub.

## Build the bundle

The build host must already have Node.js 20+, Ollama, and an importable GGUF
model asset. The
source directory is a built local application tree:

```text
offline-stack-source/
  dist/index.js                 # or dist/index.mjs
  components/ai-governor/healthcheck.sh
  components/govrnd/healthcheck.sh
  components/audit-storage/healthcheck.sh
  components/nucleus/healthcheck.sh
  operator/<target>/surface.json
  operator/<target>/healthcheck.sh
```

Each `healthcheck.sh` is a component-owned, non-interactive readiness contract.
It must verify that component's installed runtime and local dependencies, and
exit non-zero on any skipped or unhealthy state. Symbolic links are rejected.

Build one target at a time:

```bash
bash scripts/offline/build-verified-stack.sh \
  --source ./offline-stack-source \
  --model-asset ./models/phi3-mini.gguf \
  --model-name phi3:mini \
  --signing-key /secure/release-ed25519-private.pem \
  --target pi \
  --out-dir ./verified-bundles
```

The output includes the tarball, adjacent SHA-256 evidence, a manifest, and its
Ed25519 signature. Provision the matching public key on the destination through
a separate trusted process; do not treat a public key copied beside the bundle
as a trust root.

## Install

Run one command on the destination:

```bash
bash scripts/offline/install-verified-stack.sh \
  --bundle /media/usb/guardian-posse-verified-stack-pi-<digest>.tar.gz \
  --sha256 /media/usb/guardian-posse-verified-stack-pi-<digest>.tar.gz.sha256 \
  --manifest /media/usb/guardian-posse-verified-stack-pi-<digest>.manifest.json \
  --signature /media/usb/guardian-posse-verified-stack-pi-<digest>.manifest.sig \
  --public-key /etc/guardian-posse/release-ed25519-public.pem \
  --target pi
```

Use `desktop` or `hub` instead of `pi` for those operator surfaces. A Pi
installation must run on Linux ARM64. A desktop or Hub installation accepts a
bundle whose manifest explicitly names the current platform and architecture.
For test or user-local installs, pass `--install-dir PATH`.

Before installation, the destination must already have Node.js 20+, Ollama,
and enough local storage to import the signed GGUF model. No network is used. A live local health
probe can be added with `GP_VERIFIED_STACK_HEALTH_URL=http://127.0.0.1:3000/health`.
The bundle-provided installed-stack health checker always runs; the optional
URL adds a live API probe rather than replacing the local checks.

The installer removes any stale bundle-derived model tag, imports the verified
GGUF locally under `gp-verified:<bundle-digest-prefix>`, and records that
effective identity in `state/model-runtime.json`. It never pulls a model.

## Readiness and Gov^rnd delivery state

The installer removes any old `READY` marker before checking the local bundle.
Missing assets, an architecture mismatch, an absent model, an incomplete
component set, or a failed health check exits non-zero and leaves no READY
state. Every attempt writes `installation-receipt.json`, including failed
attempts, with the bundle digest, selected target, component list, checks, and
an honest `selfAssessment`.

Gov^rnd offline delivery uses explicit states: `local`, `queued`, `replayed`,
and `failed`. Queue records remain local until an operator explicitly replays
them; the state is recorded in the audit store and in the local queue state.
`READY` means only that local installation verification passed. It is not an
independent certification, authorization to operate, or a claim that an AI
decision is correct.