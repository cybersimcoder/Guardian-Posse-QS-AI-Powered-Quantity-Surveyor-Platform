import { describe, expect, it } from "vitest";
// Construct the actual root-exported ORM error, while production classification
// imports only the lightweight errors leaf.
import { DrizzleQueryError } from "drizzle-orm";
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

  it("recognizes pg's connection-termination timeout without suppressing unexpected termination", () => {
    expect(transientDatabaseRejection(new Error("Connection terminated due to connection timeout")).transient).toBe(true);
    expect(transientDatabaseRejection(new Error("Connection terminated unexpectedly")).transient).toBe(false);
  });

  it("recognizes only a known Drizzle wrapper around a transient pg cause", () => {
    const wrapped = new DrizzleQueryError("CREATE TABLE private_table", [],
      new Error("timeout exceeded when trying to connect"));
    expect(wrapped.name).toBe("Error");
    expect(transientDatabaseRejection(wrapped)).toEqual({
      transient: true, detail: "cause.message=timeout exceeded when trying to connect",
    });
    expect(transientDatabaseRejection(Object.assign(new Error("business action failed"), {
      cause: new Error("timeout exceeded when trying to connect"),
    })).transient).toBe(false);
    const syntaxError = new DrizzleQueryError("broken syntax", [],
      Object.assign(new Error("syntax error"), { code: "42601" }));
    expect(transientDatabaseRejection(syntaxError).transient).toBe(false);
    expect(transientDatabaseRejection(Object.assign(new Error("Failed query: fake wrapper"), {
      name: "DrizzleQueryError", cause: new Error("timeout exceeded when trying to connect"),
    })).transient).toBe(false);
    const inner = new DrizzleQueryError("inner", [],
      Object.assign(new Error("connect failed"), { code: "ECONNRESET" }));
    const outer = new DrizzleQueryError("outer", [], inner);
    expect(transientDatabaseRejection(outer).transient).toBe(true);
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