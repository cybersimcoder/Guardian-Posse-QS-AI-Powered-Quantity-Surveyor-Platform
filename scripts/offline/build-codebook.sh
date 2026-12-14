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
[ -f "$REPO_ROOT/scripts/offline/lib/ensure-node22-path.sh" ] && source "$REPO_ROOT/scripts/offline/lib/ensure-node22-path.sh"
ENV_FILE="$REPO_ROOT/.env.offline"
PIN_ENV_MODE="auto"

while [ $# -gt 0 ]; do
  case "$1" in
    --pin-env)    PIN_ENV_MODE="require"; shift ;;
    --no-pin-env) PIN_ENV_MODE="never"; shift ;;
    --env-file)   ENV_FILE="${2:-}"; [ -n "$ENV_FILE" ] || { echo "ERROR: --env-file requires a path" >&2; exit 1; }; shift 2 ;;
    --env-file=*) ENV_FILE="${1#*=}"; [ -n "$ENV_FILE" ] || { echo "ERROR: --env-file requires a path" >&2; exit 1; }; shift ;;
    *)            echo "ERROR: unknown option '$1'" >&2; exit 1 ;;
  esac
done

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

pin_codebook_env() {
  local target_env="$1"
  local tmp_env="${target_env}.codebook.tmp.$$"
  if [ -f "$target_env" ]; then
    if [ ! -w "$target_env" ]; then
      echo "ERROR: $target_env is not writable; cannot pin NUCLEUS_CODEBOOK_APPROVED_DIGEST." >&2
      return 1
    fi
    grep -vE '^(NUCLEUS_CODEBOOK_PATH|NUCLEUS_CODEBOOK_APPROVED_DIGEST)=' "$target_env" > "$tmp_env" || true
  else
    : > "$tmp_env"
  fi
  printf 'NUCLEUS_CODEBOOK_PATH=%s\nNUCLEUS_CODEBOOK_APPROVED_DIGEST=%s\n' \
    "$OUTPUT_FILE" "$ARTIFACT_DIGEST" >> "$tmp_env"
  chmod 600 "$tmp_env"
  mv "$tmp_env" "$target_env"
}

if [ "$PIN_ENV_MODE" = "require" ]; then
  pin_codebook_env "$ENV_FILE"
  echo "✓ Pinned NUCLEUS_CODEBOOK_PATH and NUCLEUS_CODEBOOK_APPROVED_DIGEST in $ENV_FILE"
elif [ "$PIN_ENV_MODE" = "auto" ] && [ -f "$ENV_FILE" ] && [ -w "$ENV_FILE" ]; then
  pin_codebook_env "$ENV_FILE"
  echo "✓ Pinned NUCLEUS_CODEBOOK_PATH and NUCLEUS_CODEBOOK_APPROVED_DIGEST in $ENV_FILE"
elif [ "$PIN_ENV_MODE" != "never" ]; then
  echo "Pin both variables in $ENV_FILE before starting the Hub (fail-closed digest check):"
  echo "  NUCLEUS_CODEBOOK_PATH=$OUTPUT_FILE"
  echo "  NUCLEUS_CODEBOOK_APPROVED_DIGEST=$ARTIFACT_DIGEST"
fi
echo
echo "The Nucleus encoder and decoder field servers will load this codebook"
echo "automatically on next startup when both NUCLEUS_CODEBOOK_PATH and"
echo "NUCLEUS_CODEBOOK_APPROVED_DIGEST are set."
echo
echo "Next step:"
echo "  bash scripts/offline/start.sh"
