// @vitest-environment jsdom
import { afterEach, expect, it } from "vitest";
import { readFileSync } from "node:fs";
import { captureIncomingProjectIntent, consumeStartProjectIntent } from "./startProjectIntent";

afterEach(() => sessionStorage.clear());
it("retains incoming Grid intent on QS through sign-in and consumes it once", () => {
  sessionStorage.clear(); // Separate origin: no Grid browser storage.
  captureIncomingProjectIntent("/dashboard", "?start=project");
  captureIncomingProjectIntent("/sign-in", "?next=%2Fdashboard");
  expect(consumeStartProjectIntent("")).toBe(true);
  expect(consumeStartProjectIntent("")).toBe(false);
  const main = readFileSync("src/main.tsx", "utf8");
  expect(main.indexOf("captureIncomingProjectIntent(window.location")).toBeLessThan(main.indexOf("createRoot(document"));
});
it("does not capture unrelated flags or paths", () => {
  captureIncomingProjectIntent("/other", "?start=project");
  captureIncomingProjectIntent("/dashboard", "?start=anything-else");
  expect(consumeStartProjectIntent("")).toBe(false);
});
