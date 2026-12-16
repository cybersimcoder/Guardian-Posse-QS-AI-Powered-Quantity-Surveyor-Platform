import { describe, expect, it } from "vitest";
import { jacobReturnPath } from "./jacob-navigation";
describe("Jacob return navigation", () => {
  it("retains a project action's path context", () => {
    expect(jacobReturnPath("/projects/384/ask")).toBe("/jacob?project=384");
  });
  it("retains Connection Fabric's explicit project context", () => {
    expect(jacobReturnPath("/connection-fabric", "?project=384")).toBe("/jacob?project=384");
  });
  it.each(["", "?project=0", "?project=-1", "?project=7x", "?project=1.5", "?project=9007199254740992"])(
    "does not propagate invalid project values: %s", search => {
      expect(jacobReturnPath("/connection-fabric", search)).toBe("/jacob");
    },
  );
  it("does not adopt unrelated tools' project-like query strings", () => {
    expect(jacobReturnPath("/settings", "?project=384")).toBe("/jacob");
    expect(jacobReturnPath("/projects/384x/ask")).toBe("/jacob");
  });
});
