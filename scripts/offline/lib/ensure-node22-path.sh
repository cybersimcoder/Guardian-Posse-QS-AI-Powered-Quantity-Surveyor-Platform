#!/usr/bin/env bash
# Prepend Homebrew's Node 22 toolchain ahead of the default Homebrew bin when
# present on macOS so pnpm 10/11 never picks up an older Node 20 binary.
# Safe to source multiple times; no-op on Linux or when node@22 is absent.
for _gp_node22_dir in /opt/homebrew/opt/node@22/bin /usr/local/opt/node@22/bin; do
  if [ -d "$_gp_node22_dir" ]; then
    case ":${PATH:-}:" in
      *":${_gp_node22_dir}:"*) ;;
      *) export PATH="${_gp_node22_dir}:${PATH:-}" ;;
    esac
  fi
done
unset _gp_node22_dir
