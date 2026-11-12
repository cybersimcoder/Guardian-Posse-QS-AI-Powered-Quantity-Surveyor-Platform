#!/bin/bash
set -u
if [[ "$(/usr/bin/uname -s)" != Darwin ]]; then
  printf 'This read-only preflight must run on the selected Mac.\n' >&2
  exit 1
fi
printf 'Mac account: '
/usr/bin/id -un
printf '\nSSH host public-key fingerprint:\n'
if [[ -r /etc/ssh/ssh_host_ed25519_key.pub ]]; then
  /usr/bin/ssh-keygen -E sha256 -lf /etc/ssh/ssh_host_ed25519_key.pub
else
  printf 'Host public key unavailable; do not disable SSH host-key checks.\n'
fi
printf '\nNamed receipt candidates (metadata only; at most 40):\n'
shopt -s nullglob
receipt_count=0
for receipt_candidate in \
  "$HOME/Library/Application Support/GuardianPosse/GP_RTOS"/builds/*/native/gp-rtos-harness/build/gp-rtos-run.json \
  "$HOME/Library/Application Support/GuardianPosse/GP_RTOS"/builds/*/*/native/gp-rtos-harness/build/gp-rtos-run.json \
  /opt/gp-rtos-proof/releases/*/native/gp-rtos-harness/build/gp-rtos-run.json \
  "$PWD/native/gp-rtos-harness/build/gp-rtos-run.json"; do
  [[ -f "$receipt_candidate" && ! -L "$receipt_candidate" ]] || continue
  if (( receipt_count >= 40 )); then
    printf 'Candidate limit reached; result is incomplete.\n'
    break
  fi
  receipt_count=$((receipt_count + 1))
  /usr/bin/stat -f 'file=%N | bytes=%z | modified_epoch=%m' "$receipt_candidate"
done
if (( receipt_count == 0 )); then
  printf 'No named candidates found in these locations. The receipt folder remains UNKNOWN.\n'
fi
printf '\nNo receipt contents read, files changed, keys installed or services restarted.\n'
