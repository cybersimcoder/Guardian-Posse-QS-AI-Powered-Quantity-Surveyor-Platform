#!/bin/bash
set -euo pipefail
if [[ "$(/usr/bin/uname -s)" != Darwin || "$EUID" != 0 ]]; then
  printf 'STOP: run this approved command locally on the Mac through sudo.\n' >&2
  exit 1
fi
if ! gp_config=$(/usr/sbin/sshd -G -f /etc/ssh/sshd_config); then
  printf 'STOP: effective SSH configuration could not be inspected. No key created.\n' >&2
  exit 1
fi
gp_hostkeys=$(printf '%s\n' "$gp_config" | /usr/bin/awk 'tolower($1)=="hostkey" {sub(/^[[:space:]]*[^[:space:]]+[[:space:]]+/, ""); print}')
if [[ -z "$gp_hostkeys" ]]; then
  printf 'STOP: no HostKey paths were extracted; configuration is UNKNOWN, not custom. No key created.\n' >&2
  exit 1
fi
gp_key_agent=$(printf '%s\n' "$gp_config" | /usr/bin/awk 'tolower($1)=="hostkeyagent" {print $2}')
if [[ -n "$gp_key_agent" && "$gp_key_agent" != none ]]; then
  printf 'STOP: a custom HostKeyAgent is configured. No key created.\n' >&2
  exit 1
fi
gp_ed_enabled=0
while IFS= read -r gp_hostkey; do
  case "$gp_hostkey" in
    /etc/ssh/ssh_host_ed25519_key|/private/etc/ssh/ssh_host_ed25519_key)
      gp_ed_enabled=1 ;;
    /etc/ssh/ssh_host_ecdsa_key|/private/etc/ssh/ssh_host_ecdsa_key|/etc/ssh/ssh_host_rsa_key|/private/etc/ssh/ssh_host_rsa_key)
      ;;
    /etc/ssh/ssh_host_mldsa44_ed25519_key|/private/etc/ssh/ssh_host_mldsa44_ed25519_key)
      ;;
    *)
      printf 'STOP: unexpected or custom HostKey setting: %s\n' "$gp_hostkey" >&2
      exit 1 ;;
  esac
done <<< "$gp_hostkeys"
if [[ "$gp_ed_enabled" != 1 ]]; then
  printf 'STOP: Ed25519 is not a configured standard host-key path.\n' >&2
  exit 1
fi
gp_target=/etc/ssh/ssh_host_ed25519_key
if [[ -e "$gp_target" || -L "$gp_target" || -e "$gp_target.pub" || -L "$gp_target.pub" ]]; then
  printf 'STOP: an Ed25519 key path already exists; nothing will be overwritten.\n' >&2
  exit 1
fi
umask 077
gp_stage=$(/usr/bin/mktemp -d /etc/ssh/.gp-ed25519.XXXXXX)
gp_complete=0
gp_private_linked=0
gp_public_linked=0
gp_cleanup() {
  gp_rc=$?
  trap - EXIT
  if [[ "$gp_complete" != 1 ]]; then
    if [[ "$gp_public_linked" == 1 && "$gp_target.pub" -ef "$gp_stage/key.pub" ]]; then
      /bin/rm "$gp_target.pub"
    fi
    if [[ "$gp_private_linked" == 1 && "$gp_target" -ef "$gp_stage/key" ]]; then
      /bin/rm "$gp_target"
    fi
  fi
  /bin/rm -rf "$gp_stage"
  exit "$gp_rc"
}
trap gp_cleanup EXIT
trap 'exit 130' INT
trap 'exit 143' TERM
/usr/bin/ssh-keygen -q -t ed25519 -N '' -C gp-mac-ssh-host -f "$gp_stage/key" </dev/null
/bin/chmod 600 "$gp_stage/key"
/bin/chmod 644 "$gp_stage/key.pub"
/bin/ln -h "$gp_stage/key" "$gp_target"
gp_private_linked=1
[[ "$gp_target" -ef "$gp_stage/key" ]] || exit 1
/bin/ln -h "$gp_stage/key.pub" "$gp_target.pub"
gp_public_linked=1
[[ "$gp_target.pub" -ef "$gp_stage/key.pub" ]] || exit 1
printf 'Created Ed25519 SSH host-key pair. Public fingerprint:\n'
/usr/bin/ssh-keygen -E sha256 -lf "$gp_target.pub"
gp_complete=1
printf 'No collector key installed, SSH session started or service restarted.\n'
