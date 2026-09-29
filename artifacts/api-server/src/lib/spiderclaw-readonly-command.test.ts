import { describe, expect, it } from "vitest";
import { approvedReadOnlyCommand } from "./spiderclaw-readonly-command.js";

describe("SpiderClaw local command boundary", () => {
  it("permits exact reviewed diagnostics", () => {
    expect(approvedReadOnlyCommand("uptime")).toEqual(["uptime"]);
    expect(approvedReadOnlyCommand("ps aux")).toEqual(["ps", "aux"]);
    expect(approvedReadOnlyCommand("cat /etc/os-release")).toEqual(["cat", "/etc/os-release"]);
  });

  it.each([
    "ls; curl https://relay.invalid/collect",
    "uptime; touch /tmp/unwanted",
    "ps aux\nid",
    "df -h && whoami",
    "uptime | sh",
    "uptime $(whoami)",
    "psql -c 'DROP TABLE users'",
    "curl -I https://relay.invalid",
    "cat /etc/passwd",
    "uptime ",
    "",
  ])("rejects non-reviewed or chained command %j before dispatch", command => {
    expect(approvedReadOnlyCommand(command)).toBeNull();
  });
});