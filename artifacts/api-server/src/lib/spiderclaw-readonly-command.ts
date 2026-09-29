/**
 * Exact local diagnostic commands supported by the SpiderClaw command agent.
 * No shell, expansion, redirection, SQL client, network client, or arbitrary
 * arguments are permitted. Additions require a separate side-effect review.
 */
const COMMANDS: Readonly<Record<string, readonly [string, ...string[]]>> = {
  "df -h": ["df", "-h"],
  "free -h": ["free", "-h"],
  "uptime": ["uptime"],
  "ss -tulpen": ["ss", "-tulpen"],
  "ps aux": ["ps", "aux"],
  "journalctl -n 100 --no-pager": ["journalctl", "-n", "100", "--no-pager"],
  "hostname": ["hostname"],
  "cat /etc/os-release": ["cat", "/etc/os-release"],
  "uname -a": ["uname", "-a"],
  "whoami": ["whoami"],
  "id": ["id"],
};

export function approvedReadOnlyCommand(command: unknown): readonly [string, ...string[]] | null {
  if (typeof command !== "string" || command !== command.trim()) return null;
  return COMMANDS[command] ?? null;
}