#!/bin/sh
# Called only by the private sandbox worker. Changes are confined to a fresh
# user/mount/network/PID namespace. Never run this script in the host namespace.
set -eu
test -n "${GP_PARENT_MOUNT_NS:-}" && test -n "${GP_PARENT_NET_NS:-}" || exit 77
test "$(readlink /proc/self/ns/mnt)" != "$GP_PARENT_MOUNT_NS" || exit 77
test "$(readlink /proc/self/ns/net)" != "$GP_PARENT_NET_NS" || exit 77
test "$(readlink /proc/self/ns/mnt)" != "$(readlink /proc/1/ns/mnt)" || exit 77
test "$(readlink /proc/self/ns/net)" != "$(readlink /proc/1/ns/net)" || exit 77
work=$1
probe=$2
node=$3
case "$work" in /*) ;; *) exit 64;; esac
case "$probe" in /*) ;; *) exit 64;; esac
case "$node" in /*) ;; *) exit 64;; esac
root="$work/root"
mkdir -p "$root/usr" "$root/bin" "$root/lib" "$root/lib64" "$root/dev" "$root/proc" "$root/runner" "$root/case"
mount --make-rprivate /
for dir in usr bin lib lib64; do
  if test -d "/$dir"; then
    mount --bind "/$dir" "$root/$dir"
    mount -o remount,bind,ro "$root/$dir"
  fi
done
touch "$root/dev/null" "$root/runner/probe.cjs" "$root/runner/node"
mount --bind /dev/null "$root/dev/null"
# Deliberately leave /proc empty: no host process handles are exposed.
mount --bind "$probe" "$root/runner/probe.cjs"
mount -o remount,bind,ro "$root/runner/probe.cjs"
mount --bind "$node" "$root/runner/node"
mount -o remount,bind,ro "$root/runner/node"
# No /home, /work, host /tmp, broker database, credentials or host process tree.
# All capabilities are dropped after setup and before reviewed probe execution.
chroot=/usr/bin/chroot
test -x "$chroot" || chroot=/usr/sbin/chroot
exec "$chroot" "$root" /usr/bin/setpriv \
  --no-new-privs --bounding-set=-all --inh-caps=-all --ambient-caps=-all \
  /usr/bin/prlimit --core=0 --cpu=5 --fsize=1048576 --nofile=64 --as=4294967296 \
  /runner/node --max-old-space-size=64 --jitless /runner/probe.cjs
