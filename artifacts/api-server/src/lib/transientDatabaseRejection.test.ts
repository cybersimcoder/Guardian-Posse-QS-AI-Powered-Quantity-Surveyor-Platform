import { describe, expect, it } from "vitest";
import { transientDatabaseRejection } from "./transientDatabaseRejection.js";

describe("transientDatabaseRejection", () => {
  it.each(["ECONNREFUSED", "ECONNRESET", "ETIMEDOUT", "57P03"])(
    "keeps recognized database/network code %s non-fatal",
    (code) => {
      expect(transientDatabaseRejection(Object.assign(new Error("connect failed"), { code }))).toEqual({
        transient: true,
        detail: `code=${code}`,
      });
    },
  );

  it("keeps the pg-pool connection timeout seen during autoscale cold start non-fatal", () => {
    expect(transientDatabaseRejection(new Error("timeout exceeded when trying to connect"))).toEqual({
      transient: true,
      detail: "message=timeout exceeded when trying to connect",
    });
  });

  it.each([
    new Error("relation does not exist"),
    new Error("permission denied"),
    Object.assign(new Error("syntax error"), { code: "42601" }),
    "timeout exceeded when trying to connect",
    null,
  ])("leaves unknown or non-Error rejections fatal", (reason) => {
    expect(transientDatabaseRejection(reason).transient).toBe(false);
  });
});