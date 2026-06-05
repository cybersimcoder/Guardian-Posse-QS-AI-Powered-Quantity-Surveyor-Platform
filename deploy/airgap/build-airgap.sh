#!/usr/bin/env bash
# Build the Verification Enclave air-gap image, generate an SBOM, and package a
# transferable tarball for the air-gapped node.
#
# Run from the repo root on a CONNECTED build host (needs the npm registry +
# base image). The resulting artifacts perform zero egress at runtime.
#
#   bash deploy/airgap/build-airgap.sh
#
# Multi-arch note: a single `docker save` tarball is single-arch (the builder's
# platform). To target an ARM64 NVIDIA "Spark" node from an x86 build host, set
# PLATFORM=linux/arm64 (requires buildx + qemu) OR build natively on the node.
set -euo pipefail

IMAGE="${IMAGE:-verification-enclave:local}"
PLATFORM="${PLATFORM:-}"        # e.g. linux/arm64 or linux/amd64,linux/arm64
OUTDIR="${OUTDIR:-deploy/airgap/dist}"
DOCKERFILE="deploy/airgap/Dockerfile"

mkdir -p "$OUTDIR"

echo "==> Building $IMAGE${PLATFORM:+ (platform: $PLATFORM)}"
if [[ -n "$PLATFORM" ]]; then
  # buildx path (multi-arch capable). --load only supports a single platform.
  docker buildx build --platform "$PLATFORM" -f "$DOCKERFILE" -t "$IMAGE" --load .
else
  docker build -f "$DOCKERFILE" -t "$IMAGE" .
fi

echo "==> Generating SBOM (CMMC CM / supply-chain evidence)"
if command -v syft >/dev/null 2>&1; then
  syft "$IMAGE" -o spdx-json > "$OUTDIR/sbom.spdx.json"
  echo "    wrote $OUTDIR/sbom.spdx.json"
elif docker sbom --help >/dev/null 2>&1; then
  docker sbom "$IMAGE" --format spdx-json > "$OUTDIR/sbom.spdx.json"
  echo "    wrote $OUTDIR/sbom.spdx.json"
else
  echo "    WARNING: neither 'syft' nor 'docker sbom' found — skipping SBOM." >&2
  echo "    Install syft (https://github.com/anchore/syft) for supply-chain evidence." >&2
fi

echo "==> Saving transferable image tarball"
docker save "$IMAGE" | gzip > "$OUTDIR/enclave-image.tar.gz"
sha256sum "$OUTDIR/enclave-image.tar.gz" > "$OUTDIR/enclave-image.tar.gz.sha256"
echo "    wrote $OUTDIR/enclave-image.tar.gz (+ .sha256)"

echo
echo "Done. Transfer the following to the air-gapped node:"
echo "  - $OUTDIR/enclave-image.tar.gz (+ .sha256)"
echo "  - deploy/airgap/docker-compose.yml"
echo "  - deploy/airgap/.env.example (fill in as .env on the node)"
echo "Then on the node:  gunzip -c enclave-image.tar.gz | docker load && docker compose up -d"
