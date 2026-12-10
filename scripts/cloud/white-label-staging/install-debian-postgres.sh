#!/usr/bin/env bash
# Approved Debian 12 guest only. Never downloads packages or starts a default cluster.
set -euo pipefail
[[ $# -ge 1 && $# -le 2 && $EUID == 0 && ( $# == 1 || ${2:-} == --resume-local-apt ) ]] ||
  { echo 'Use as root with a verified package directory [--resume-local-apt].' >&2; exit 2; }
[[ $(hostname -s) == gp-wl-staging-vm && $(dpkg --print-architecture) == amd64 ]] &&
  grep -qx 'VERSION_ID="12"' /etc/os-release || { echo 'Wrong Debian staging target.' >&2; exit 1; }
cd -- "$1"
[[ $(stat -c %u .) == 0 ]] || { echo 'Package directory must be custodied by root.' >&2; exit 1; }
shopt -s nullglob
packages=(./*.deb)
(( ${#packages[@]} > 0 ))
sha256sum --strict -c SHA256SUMS
diff <(printf '%s\n' "${packages[@]#./}" | LC_ALL=C sort) \
  <(sed -En 's/^[a-f0-9]{64}  ([A-Za-z0-9._%+~:-]+\.deb)$/\1/p' SHA256SUMS | LC_ALL=C sort)

pgconf=/etc/postgresql-common/createcluster.conf
policy=/usr/sbin/policy-rc.d
[[ ! -e "$policy" && ! -L "$policy" ]] || { echo 'STOP: existing service-start policy' >&2; exit 1; }
if [[ "${2:-}" == --resume-local-apt ]]; then
  [[ -f "$pgconf" && ! -L "$pgconf" && $(stat -c %u "$pgconf") == 0 ]] &&
    cmp -s "$pgconf" <(printf 'create_main_cluster = off\n') ||
    { echo 'STOP: unexpected package configuration during resume' >&2; exit 1; }
  [[ -z $(dpkg --audit) && ! -e /usr/lib/postgresql/15/bin/initdb ]] ||
    { echo 'STOP: inspect partial Debian package state first' >&2; exit 1; }
else
  [[ ! -e "$pgconf" && ! -L "$pgconf" ]] || { echo 'STOP: PostgreSQL configuration already exists' >&2; exit 1; }
fi
[[ -z $(ss -H -ltn 'sport = :5432') ]] || { echo 'STOP: PostgreSQL port occupied' >&2; exit 1; }
unshare --net -- true
# APT must be allowed to acquire explicit local .deb arguments. A separate
# network namespace and empty source configuration prevent network fallback.
apt=(unshare --net -- apt-get --no-remove --no-install-recommends
  -o Dir::Etc::sourcelist=/dev/null -o Dir::Etc::sourceparts=-)
"${apt[@]}" -s install "${packages[@]}" >/dev/null
install -d -m 0755 /etc/postgresql-common
if [[ "${2:-}" != --resume-local-apt ]]; then printf 'create_main_cluster = off\n' > "$pgconf"; fi
printf '#!/bin/sh\nexit 101\n' > "$policy"
chmod 0755 "$policy"
trap 'rm -f -- "$policy"' EXIT
DEBIAN_FRONTEND=noninteractive "${apt[@]}" --yes \
  -o Dpkg::Options::=--force-confold install "${packages[@]}"
[[ -z $(pg_lsclusters --no-header) ]] || { echo 'STOP: an unmanaged PostgreSQL cluster exists' >&2; exit 1; }
[[ -x /usr/lib/postgresql/15/bin/initdb && -x /usr/lib/postgresql/15/bin/psql ]]
echo 'OFFLINE_POSTGRES_PREREQUISITES_VERIFIED: packages installed, no default cluster.'
