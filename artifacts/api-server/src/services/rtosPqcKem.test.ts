import { describe, expect, it, vi } from "vitest";
const mocks = vi.hoisted(() => ({ transaction: vi.fn(), decapsulate: vi.fn(() => new Uint8Array([2])) }));
vi.mock("@workspace/db", () => ({ db: { transaction: mocks.transaction } }));
vi.mock("@noble/post-quantum/ml-kem.js", () => ({
  ml_kem768: {
    keygen: () => ({ secretKey: new Uint8Array([0]), publicKey: new Uint8Array([1]) }),
    encapsulate: () => ({ cipherText: new Uint8Array([1]), sharedSecret: new Uint8Array([1]) }),
    decapsulate: mocks.decapsulate,
  },
}));
import { recordRtosPqcKem, runMlKemRoundTrip } from "./rtosPqcKem.js";

describe("RTOS KEM round-trip failure boundary", () => {
  it("refuses to issue a receipt for a failed round-trip before opening any write transaction", async () => {
    expect((await runMlKemRoundTrip()).roundTripOk).toBe(false);
    await expect(recordRtosPqcKem({ taskId: "fixture", rtcrChainHead: "a".repeat(64) }))
      .rejects.toThrow("round-trip failed");
    expect(mocks.transaction).not.toHaveBeenCalled();
  });
  it("identifies a successful local round trip without returning shared secret bytes", async () => {
    mocks.decapsulate.mockReturnValueOnce(new Uint8Array([1]));
    const result = await runMlKemRoundTrip();
    expect(result.roundTripOk).toBe(true);
    expect(result.sharedSecretHash).toMatch(/^[0-9a-f]{64}$/);
    expect(result).not.toHaveProperty("sharedSecret");
  });
});
