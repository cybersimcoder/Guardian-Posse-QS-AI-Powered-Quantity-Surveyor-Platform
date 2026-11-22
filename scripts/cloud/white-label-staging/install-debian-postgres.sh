#!/usr/bin/env bash
# Approved Debian 12 guest only. Never downloads packages or starts a default cluster.
set -euo pipefail
[[ $# == 1 && $EUID == 0 ]] || { echo 'Use as root with a verified package directory.' >&2; exit 2; }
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
for path in "$pgconf" "$policy"; do
  [[ ! -e "$path" && ! -L "$path" ]] || { echo "STOP: occupied system path: $path" >&2; exit 1; }
done
[[ -z $(ss -H -ltn 'sport = :5432') ]] || { echo 'STOP: PostgreSQL port occupied' >&2; exit 1; }
apt-get -s --no-download --no-remove --no-install-recommends install "${packages[@]}" >/dev/null
install -d -m 0755 /etc/postgresql-common
printf 'create_main_cluster = off\n' > "$pgconf"
printf '#!/bin/sh\nexit 101\n' > "$policy"
chmod 0755 "$policy"
trap 'rm -f -- "$policy"' EXIT
DEBIAN_FRONTEND=noninteractive apt-get --yes --no-download --no-remove --no-install-recommends \
  -o Dpkg::Options::=--force-confold install "${packages[@]}"
[[ -z $(pg_lsclusters --no-header) ]] || { echo 'STOP: an unmanaged PostgreSQL cluster exists' >&2; exit 1; }
[[ -x /usr/lib/postgresql/15/bin/initdb && -x /usr/lib/postgresql/15/bin/psql ]]
echo 'OFFLINE_POSTGRES_PREREQUISITES_VERIFIED: packages installed, no default cluster.'
