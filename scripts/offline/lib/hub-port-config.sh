#!/usr/bin/env bash
# Strict, non-executing reader for the Hub's reserved port/profile keys.
# Accepted dotenv values are numeric literals (optionally quoted), with shell
# whitespace-delimited comments. Other shell syntax affecting these keys is an
# error, so the preflight cannot disagree with sourcing .env.offline.
gp_hub_config_value() {
  local file="$1" requested="$2"
  [ -f "$file" ] || return 1
  awk -v requested="$requested" '
    BEGIN {
      quote = sprintf("%c", 39)
      invalid = 0
    }
    {
      line = $0
      sub(/^[[:space:]]+/, "", line)
      if (line == "" || line ~ /^#/) next
      if (line ~ /^export[[:space:]]+/) sub(/^export[[:space:]]+/, "", line)

      if (match(line, /^(PORT|NUCLEUS_ENCODER_PORT|NUCLEUS_DECODER_PORT|GUARDIAN_PORT|CORE_ONLY)=/)) {
        key = substr(line, RSTART, RLENGTH)
        sub(/=$/, "", key)
        value = substr(line, RLENGTH + 1)
        sub(/[[:space:]]+#.*$/, "", value)
        gsub(/^[[:space:]]+|[[:space:]]+$/, "", value)
        first = substr(value, 1, 1)
        last = substr(value, length(value), 1)
        if (first == "\"" && last == "\"" && length(value) >= 2) {
          value = substr(value, 2, length(value) - 2)
        } else if (first == quote && last == quote && length(value) >= 2) {
          value = substr(value, 2, length(value) - 2)
        } else if (first == "\"" || first == quote || last == "\"" || last == quote) {
          invalid = 1
          next
        }

        if (key == "CORE_ONLY") {
          if (value != "" && value != "0" && value != "1") invalid = 1
        } else if (value !~ /^[0-9]+$/ || length(value) > 5 || value + 0 < 1 || value + 0 > 65535) {
          invalid = 1
        }
        present[key] = 1
        values[key] = value
        next
      }

      # Reject modifiers/references/expressions that mention a reserved key,
      # rather than silently using a fallback different from shell sourcing.
      if (line ~ /(^|[^A-Za-z0-9_])(PORT|NUCLEUS_ENCODER_PORT|NUCLEUS_DECODER_PORT|GUARDIAN_PORT|CORE_ONLY)([^A-Za-z0-9_]|$)/)
        invalid = 1
    }
    END {
      if (invalid) exit 2
      if (!(requested in present)) exit 1
      printf "%s", values[requested]
    }
  ' "$file"
}