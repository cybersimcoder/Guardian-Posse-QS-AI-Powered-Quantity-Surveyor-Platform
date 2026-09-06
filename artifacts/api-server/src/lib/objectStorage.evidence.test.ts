import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import {
  ObjectStorageService,
  objectStorageClient,
} from "./objectStorage.js";

const STAGING_PATH = "/objects/evidence/staging-object";
const GENERATION = "1724074200123456";

describe("ObjectStorageService evidence finalization", () => {
  beforeEach(() => {
    process.env.PRIVATE_OBJECT_DIR = "/test-bucket/objects";
  });

  afterEach(() => {
    vi.restoreAllMocks();
  });

  it("copies to a deterministic finalized path with a create-only precondition", async () => {
    const stagingFile = {
      exists: vi.fn().mockResolvedValue([true]),
      copy: vi.fn().mockResolvedValue([{}, {}]),
    };
    const finalizedFile = {
      exists: vi.fn().mockResolvedValue([true]),
    };
    const file = vi.fn((name: string, options?: { generation?: number }) => {
      if (options?.generation) return finalizedFile;
      return name.includes("/finalized/") ? finalizedFile : stagingFile;
    });
    vi.spyOn(objectStorageClient, "bucket").mockReturnValue({ file } as any);

    const service = new ObjectStorageService();
    const result = await service.finalizeEvidenceObject(STAGING_PATH);

    expect(result.objectPath).toMatch(/^\/objects\/evidence\/finalized\/[a-f0-9]{64}$/);
    expect(result.file).toBe(finalizedFile);
    expect(stagingFile.copy).toHaveBeenCalledWith(
      finalizedFile,
      { preconditionOpts: { ifGenerationMatch: 0 } },
    );
  });

  it("resolves an exact stored generation for integrity-checked downloads", async () => {
    const exactFile = {
      exists: vi.fn().mockResolvedValue([true]),
    };
    const file = vi.fn().mockReturnValue(exactFile);
    vi.spyOn(objectStorageClient, "bucket").mockReturnValue({ file } as any);

    const service = new ObjectStorageService();
    const resolved = await service.getObjectEntityFile(
      "/objects/evidence/finalized/final-object",
      GENERATION,
    );

    expect(resolved).toBe(exactFile);
    expect(file).toHaveBeenCalledWith(
      "objects/evidence/finalized/final-object",
      { generation: Number(GENERATION) },
    );
  });

  it("allows only the internal exact-generation compliance custody read", async () => {
    const bytes = Buffer.from("private publisher source");
    const exactFile = {
      exists: vi.fn().mockResolvedValue([true]),
      download: vi.fn().mockResolvedValue([bytes]),
    };
    const file = vi.fn().mockReturnValue(exactFile);
    vi.spyOn(objectStorageClient, "bucket").mockReturnValue({ file } as any);
    const service = new ObjectStorageService();
    await expect(service.readComplianceSourceObject("/objects/compliance-sources/cmmc-l2-rev2/nist/source", GENERATION)).resolves.toEqual(bytes);
    expect(file).toHaveBeenCalledWith("objects/compliance-sources/cmmc-l2-rev2/nist/source", { generation: Number(GENERATION) });
  });
});