import fs from "node:fs";
import path from "node:path";
import { describe, expect, it } from "vitest";

const source = fs.readFileSync(path.resolve("src/pages/app/MorningBrief.tsx"), "utf8");

describe("Morning Brief customer output contract", () => {
  it("exports the customer operating fields", () => {
    for (const field of [
      "Full_Name", "LinkedIn_URL", "Clearance", "Target_Roles", "Source",
      "Last_Contact", "Status", "Owner", "Next_Action", "Next_Action_Due",
    ]) {
      expect(source).toContain(`"${field}"`);
    }
  });

  it("keeps missing contact and clearance claims honest", () => {
    expect(source).toContain("Contact data not yet earned; do not invent.");
    expect(source).toContain("public/profile signal — unverified");
    expect(source).toContain('return "Unknown"');
  });

  it("shows durable scheduler freshness and board failures", () => {
    expect(source).toContain("/api/recruiting/scheduler-runs");
    expect(source).toContain("Job-board run");
    expect(source).toContain("failedBoards");
  });
});