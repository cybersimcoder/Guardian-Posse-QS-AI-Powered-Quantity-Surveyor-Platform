#!/usr/bin/env bash
# Guardian Posse — Nucleus Codec Codebook Builder (S-05)
#
# Runs the GCQ (Geometric Centroid Quantization) LBG algorithm on a deterministic
# baseline or explicitly approved local corpus and saves an optimised codebook
# to .nucleus/codebook.json. Source bytes are read locally and are not copied
# into the codebook artifact.
#
# This pre-built codebook is loaded by the Nucleus encoder and decoder field
# servers at startup (via NUCLEUS_CODEBOOK_PATH), replacing the uniform initial
# centroids with a domain-optimised set that reduces initial distortion.
#
# Usage:
#   bash scripts/offline/build-codebook.sh
#   NUCLEUS_CODEBOOK_TRAINING_PATH=./approved-corpus \
#   NUCLEUS_CODEBOOK_APPROVAL_ID=change-approval-001 \
#     bash scripts/offline/build-codebook.sh
#
# Prerequisites:
#   - pnpm install must have been run at least once (bash scripts/offline/install.sh)
#   - Node.js 20+ on PATH
#
# Output: .nucleus/codebook.json (created or overwritten)
# Self-check: file must contain 16 entries (codebookSize: 16)
#
# Compliance: SI.2.214 (code integrity — codebook generation is reproducible
#             and auditable); CM.3.068 (configuration change control).

set -euo pipefail

REPO_ROOT="$(cd "$(dirname "${BASH_SOURCE[0]}")/../.." && pwd)"
cd "$REPO_ROOT"

OUTPUT_DIR="$REPO_ROOT/.nucleus"
OUTPUT_FILE="$OUTPUT_DIR/codebook.json"

echo "Guardian Posse — Nucleus Codec Codebook Builder"
echo "Repo: $REPO_ROOT"
echo

# Create .nucleus directory (state + codebook live here)
mkdir -p "$OUTPUT_DIR"
mkdir -p "$OUTPUT_DIR/state"

echo "Running GCQ codebook generation..."
echo "(K=16 centroids, 2-byte blocks, LBG with bitwise-majority centroid)"
if [ -n "${NUCLEUS_CODEBOOK_TRAINING_PATH:-}" ]; then
  echo "Mode: approved local corpus (raw source bytes are not retained)"
else
  echo "Mode: deterministic synthetic baseline"
fi
echo

export REPO_ROOT
pnpm --filter @guardian-posse/nucleus-sdk run build:codebook

echo

# Self-check: verify output file exists and has the right shape
if [ ! -f "$OUTPUT_FILE" ]; then
  echo "ERROR: codebook.json was not created at $OUTPUT_FILE" >&2
  exit 1
fi

ENTRY_COUNT="$(node -e "
  const d = JSON.parse(require('fs').readFileSync('$OUTPUT_FILE', 'utf8'));
  console.log(d.entries ? d.entries.length : 0);
" 2>/dev/null || echo "0")"

if [ "$ENTRY_COUNT" -ne 16 ]; then
  echo "ERROR: codebook.json has $ENTRY_COUNT entries (expected 16)" >&2
  exit 1
fi

ARTIFACT_DIGEST="$(node -e "
  const d = JSON.parse(require('fs').readFileSync('$OUTPUT_FILE', 'utf8'));
  console.log(d.artifactDigest || '');
" 2>/dev/null || true)"

if ! [[ "$ARTIFACT_DIGEST" =~ ^[a-f0-9]{64}$ ]]; then
  echo "ERROR: codebook.json does not contain a valid artifactDigest" >&2
  exit 1
fi

echo "✓ Self-check passed: $ENTRY_COUNT entries in $OUTPUT_FILE"
echo "✓ Artifact digest: $ARTIFACT_DIGEST"
echo
echo "The Nucleus encoder and decoder field servers will load this codebook"
echo "automatically on next startup (via NUCLEUS_CODEBOOK_PATH env var)."
echo
echo "Next step:"
echo "  bash scripts/offline/start.sh"
