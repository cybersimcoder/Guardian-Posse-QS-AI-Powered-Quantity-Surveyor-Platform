import { describe, expect, it } from "vitest";
import { canonical, safeAdapter, sha256 } from "./guardian-governor.js";

describe("Guardian Governor deterministic boundaries", () => {
  it("canonicalizes object key order and hashes exact bytes", () => {
    expect(canonical({ b: 2, a: 1 })).toBe('{"a":1,"b":2}');
    expect(sha256(canonical({ a: 1, b: 2 }))).toBe(
      sha256(canonical({ b: 2, a: 1 })),
    );
    expect(sha256(canonical({ a: 1 }))).
      not.toBe(sha256(canonical({ a: "1" })));
  });

  it("only returns exact deterministic validation adapter results", async () => {
    await expect(safeAdapter("echo.record", "record", { a: 1 })).resolves.toEqual({
      adapter: "echo.record", deterministicValidation: true, recorded: { a: 1 },
    });
    await expect(safeAdapter("hash.sha256", "hash", "guardian")).resolves.toEqual({
      adapter: "hash.sha256", deterministicValidation: true, sha256: sha256("guardian"),
    });
    await expect(safeAdapter("shell", "exec", "nope")).rejects.toThrow();
    await expect(safeAdapter("hash.sha256", "hash", { text: "nope" })).rejects.toThrow();
  });
});