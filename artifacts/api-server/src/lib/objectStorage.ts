import { Storage, File } from "@google-cloud/storage";
import { Readable } from "stream";
import { createHash, randomUUID } from "crypto";
import {
  ObjectAclPolicy,
  ObjectPermission,
  canAccessObject,
  getObjectAclPolicy,
  setObjectAclPolicy,
} from "./objectAcl";

const REPLIT_SIDECAR_ENDPOINT = "http://127.0.0.1:1106";

export const objectStorageClient = new Storage({
  credentials: {
    audience: "replit",
    subject_token_type: "access_token",
    token_url: `${REPLIT_SIDECAR_ENDPOINT}/token`,
    type: "external_account",
    credential_source: {
      url: `${REPLIT_SIDECAR_ENDPOINT}/credential`,
      format: {
        type: "json",
        subject_token_field_name: "access_token",
      },
    },
    universe_domain: "googleapis.com",
  },
  projectId: "",
});

export class ObjectNotFoundError extends Error {
  constructor() {
    super("Object not found");
    this.name = "ObjectNotFoundError";
    Object.setPrototypeOf(this, ObjectNotFoundError.prototype);
  }
}

export class ObjectStorageService {
  constructor() {}

  getPublicObjectSearchPaths(): Array<string> {
    const pathsStr = process.env.PUBLIC_OBJECT_SEARCH_PATHS || "";
    const paths = Array.from(
      new Set(
        pathsStr
          .split(",")
          .map((path) => path.trim())
          .filter((path) => path.length > 0)
      )
    );
    if (paths.length === 0) {
      throw new Error(
        "PUBLIC_OBJECT_SEARCH_PATHS not set. Create a bucket in 'Object Storage' " +
          "tool and set PUBLIC_OBJECT_SEARCH_PATHS env var (comma-separated paths)."
      );
    }
    return paths;
  }

  getPrivateObjectDir(): string {
    const dir = process.env.PRIVATE_OBJECT_DIR || "";
    if (!dir) {
      throw new Error(
        "PRIVATE_OBJECT_DIR not set. Create a bucket in 'Object Storage' " +
          "tool and set PRIVATE_OBJECT_DIR env var."
      );
    }
    return dir;
  }

  async searchPublicObject(filePath: string): Promise<File | null> {
    for (const searchPath of this.getPublicObjectSearchPaths()) {
      const fullPath = `${searchPath}/${filePath}`;

      const { bucketName, objectName } = parseObjectPath(fullPath);
      const bucket = objectStorageClient.bucket(bucketName);
      const file = bucket.file(objectName);

      const [exists] = await file.exists();
      if (exists) {
        return file;
      }
    }

    return null;
  }

  async downloadObject(file: File, cacheTtlSec: number = 3600): Promise<Response> {
    const [metadata] = await file.getMetadata();
    const aclPolicy = await getObjectAclPolicy(file);
    const isPublic = aclPolicy?.visibility === "public";

    const nodeStream = file.createReadStream();
    const webStream = Readable.toWeb(nodeStream) as ReadableStream;

    const headers: Record<string, string> = {
      "Content-Type": (metadata.contentType as string) || "application/octet-stream",
      "Cache-Control": `${isPublic ? "public" : "private"}, max-age=${cacheTtlSec}`,
    };
    if (metadata.size) {
      headers["Content-Length"] = String(metadata.size);
    }

    return new Response(webStream, { headers });
  }

  async getObjectEntityUploadURL(subdirectory?: string): Promise<string> {
    const privateObjectDir = this.getPrivateObjectDir();
    if (!privateObjectDir) {
      throw new Error(
        "PRIVATE_OBJECT_DIR not set. Create a bucket in 'Object Storage' " +
          "tool and set PRIVATE_OBJECT_DIR env var."
      );
    }

    const objectId = randomUUID();
    // Default to 'uploads' for backward compatibility; callers may pass a
    // custom subdirectory (e.g. 'evidence') to segregate objects.
    const subdir = subdirectory ? subdirectory.replace(/^\/+|\/+$/g, "") : "uploads";
    const fullPath = `${privateObjectDir}/${subdir}/${objectId}`;

    const { bucketName, objectName } = parseObjectPath(fullPath);

    return signObjectURL({
      bucketName,
      objectName,
      method: "PUT",
      ttlSec: 900,
    });
  }

  /**
   * Issue a presigned PUT URL specifically for evidence uploads.
   * Objects land under the `evidence/` subdirectory so the generic
   * /storage/objects/* route (which blocks that prefix) cannot serve them.
   */
  async getEvidenceUploadURL(): Promise<string> {
    return this.getObjectEntityUploadURL("evidence");
  }

  /** Corpus source bytes may only enter the private, dedicated staging prefix. */
  async getCorpusUploadURL(): Promise<string> {
    return this.getObjectEntityUploadURL("cbs-corpus/staging");
  }

  /** Private resume originals can only be written by the parsing handler and
   * read after candidate/version ownership has been verified by the caller. */
  async storeCandidateResumeObject(objectPath: string, bytes: Buffer, mimeType: string): Promise<void> {
    if (!/^\/objects\/candidate-resumes\/[0-9a-f-]{36}$/i.test(objectPath) ||
        bytes.length > 20 * 1024 * 1024) throw new Error("Invalid resume object");
    await this.getObjectEntityFileHandle(objectPath).save(bytes, {
      resumable: false, preconditionOpts: { ifGenerationMatch: 0 },
      metadata: { contentType: mimeType || "application/octet-stream", cacheControl: "private, no-store" },
    });
  }

  async storeCompressionObject(objectPath: string, bytes: Buffer): Promise<void> {
    if (!/^\/objects\/nucleus-compression\/[0-9a-f-]{36}\/(input|output)$/.test(objectPath) ||
        !bytes.length || bytes.length > 64 * 1024 * 1024) throw new Error("Invalid compression artifact");
    await this.getObjectEntityFileHandle(objectPath).save(bytes, {
      resumable: false, timeout: 30_000, preconditionOpts: { ifGenerationMatch: 0 },
      metadata: { contentType: "application/octet-stream", cacheControl: "private, no-store" },
    });
  }

  async readCandidateResumeObject(objectPath: string): Promise<Buffer> {
    if (!/^\/objects\/candidate-resumes\/[0-9a-f-]{36}$/i.test(objectPath)) throw new Error("Invalid resume object");
    const file = this.getObjectEntityFileHandle(objectPath);
    const [metadata] = await file.getMetadata();
    const size = Number(metadata.size);
    if (!Number.isSafeInteger(size) || size < 1 || size > 20 * 1024 * 1024)
      throw new Error("Invalid resume object size");
    const [bytes] = await file.download();
    if (bytes.length !== size) throw new Error("Resume object size changed");
    return bytes;
  }

  async deleteCandidateResumeObject(objectPath: string): Promise<void> {
    if (!/^\/objects\/candidate-resumes\/[0-9a-f-]{36}$/i.test(objectPath)) throw new Error("Invalid resume object");
    await this.getObjectEntityFileHandle(objectPath).delete({ ignoreNotFound:true });
  }

  /**
   * Store already-encrypted corpus bytes at a create-only final location. Source
   * bytes are never stored in the generic uploads path or served by the generic
   * object route.
   */
  async storeEncryptedCorpusObject(
    corpusId: string,
    ciphertext: Buffer,
  ): Promise<{ objectPath: string; objectGeneration: string }> {
    if (!/^[0-9a-f-]{36}$/i.test(corpusId)) throw new Error("Invalid corpus id");
    const objectPath = `/objects/cbs-corpus/finalized/${corpusId}`;
    const objectFile = this.getObjectEntityFileHandle(objectPath);
    await objectFile.save(ciphertext, {
      resumable: false,
      preconditionOpts: { ifGenerationMatch: 0 },
      metadata: {
        contentType: "application/octet-stream",
        cacheControl: "no-store",
        metadata: {
          "cbs-corpus": "encrypted-v1",
        },
      },
    });
    const [metadata] = await objectFile.getMetadata();
    const generation = String(metadata.generation ?? "");
    if (!/^\d+$/.test(generation)) throw new Error("Corpus object generation unavailable");
    return { objectPath, objectGeneration: generation };
  }

  /**
   * Persist server-generated evidence bytes at an immutable, create-only path.
   * Collector evidence never passes through a mutable upload URL.
   */
  async storeEvidenceObject(
    evidenceId: string,
    bytes: Buffer,
    contentType: string = "application/json",
  ): Promise<{ objectPath: string; objectGeneration: string }> {
    if (!/^[0-9a-f-]{36}$/i.test(evidenceId)) throw new Error("Invalid evidence id");
    const objectPath = `/objects/evidence/finalized/${evidenceId}`;
    const objectFile = this.getObjectEntityFileHandle(objectPath);
    await objectFile.save(bytes, {
      resumable: false,
      preconditionOpts: { ifGenerationMatch: 0 },
      metadata: {
        contentType,
        cacheControl: "no-store",
        metadata: { "cmmc-evidence": "collector-v1" },
      },
    });
    const [metadata] = await objectFile.getMetadata();
    const generation = String(metadata.generation ?? "");
    if (!/^\d+$/.test(generation)) throw new Error("Evidence object generation unavailable");
    return { objectPath, objectGeneration: generation };
  }

  /** Retain publisher source bytes only under the private source-custody prefix.
   * The content hash is part of the path and `ifGenerationMatch: 0` prevents
   * replacement; this method deliberately has no corresponding public URL. */
  async storeComplianceSourceObject(
    sourceKey: string,
    sha256: string,
    bytes: Buffer,
    contentType: string,
  ): Promise<{ objectPath: string; objectGeneration: string }> {
    if (!/^[a-z0-9-]+$/.test(sourceKey) || !/^[a-f0-9]{64}$/.test(sha256)) {
      throw new Error("Invalid compliance source identity");
    }
    if (createHash("sha256").update(bytes).digest("hex") !== sha256) {
      throw new Error("Compliance source hash mismatch");
    }
    const objectPath = `/objects/compliance-sources/cmmc-l2-rev2/${sourceKey}/${sha256}`;
    const objectFile = this.getObjectEntityFileHandle(objectPath);
    try {
      await objectFile.save(bytes, {
        resumable: false,
        preconditionOpts: { ifGenerationMatch: 0 },
        metadata: { contentType, cacheControl: "no-store", metadata: { "compliance-source-custody": "cmmc-l2-rev2" } },
      });
    } catch (err: any) {
      if (Number(err?.code) !== 409 && Number(err?.code) !== 412) throw err;
    }
    const [metadata] = await objectFile.getMetadata();
    const objectGeneration = String(metadata.generation ?? "");
    if (!/^\d+$/.test(objectGeneration)) throw new Error("Compliance source object generation unavailable");
    return { objectPath, objectGeneration };
  }

  /** Read an exact immutable generation for source custody reverification. */
  async readComplianceSourceObject(objectPath: string, objectGeneration: string): Promise<Buffer> {
    if (!objectPath.startsWith("/objects/compliance-sources/")) throw new ObjectNotFoundError();
    const file = await this.getObjectEntityFile(objectPath, objectGeneration);
    const [bytes] = await file.download();
    return Buffer.from(bytes);
  }

  /** Immutable server-produced LoRA adapter; never accepts a client upload path. */
  async storeTrainingAdapterObject(jobId: string, bytes: Buffer): Promise<{ objectPath: string; objectGeneration: string }> {
    if (!/^[0-9a-f-]{36}$/i.test(jobId)) throw new Error("Invalid training job id");
    const objectPath = `/objects/governed-training/adapters/${jobId}/adapter.safetensors`;
    const objectFile = this.getObjectEntityFileHandle(objectPath);
    await objectFile.save(bytes, { resumable: false, preconditionOpts: { ifGenerationMatch: 0 },
      metadata: { contentType: "application/octet-stream", cacheControl: "no-store", metadata: { "governed-training": "mlx-lora-v1" } } });
    const [metadata] = await objectFile.getMetadata();
    const objectGeneration = String(metadata.generation ?? "");
    if (!/^\d+$/.test(objectGeneration)) throw new Error("Training adapter object generation unavailable");
    return { objectPath, objectGeneration };
  }

  private getObjectEntityFileHandle(objectPath: string, generation?: string): File {
    if (!objectPath.startsWith("/objects/")) {
      throw new ObjectNotFoundError();
    }

    const parts = objectPath.slice(1).split("/");
    if (parts.length < 2) {
      throw new ObjectNotFoundError();
    }

    const entityId = parts.slice(1).join("/");
    let entityDir = this.getPrivateObjectDir();
    if (!entityDir.endsWith("/")) {
      entityDir = `${entityDir}/`;
    }
    const objectEntityPath = `${entityDir}${entityId}`;
    const { bucketName, objectName } = parseObjectPath(objectEntityPath);
    const bucket = objectStorageClient.bucket(bucketName);
    if (generation !== undefined) {
      const generationNumber = Number(generation);
      if (!Number.isSafeInteger(generationNumber) || generationNumber <= 0) {
        throw new Error("Invalid object generation");
      }
      return bucket.file(objectName, { generation: generationNumber });
    }
    return bucket.file(objectName);
  }

  async getObjectEntityFile(objectPath: string, generation?: string): Promise<File> {
    const objectFile = this.getObjectEntityFileHandle(objectPath, generation);
    const [exists] = await objectFile.exists();
    if (!exists) {
      throw new ObjectNotFoundError();
    }
    return objectFile;
  }

  /**
   * Copy an uploaded evidence object to a deterministic, create-only finalized
   * location. The presigned upload URL can only address the staging object; it
   * can never mutate the finalized object referenced by the evidence registry.
   *
   * The destination is deterministic for the staging path so retries reuse the
   * same immutable object. Concurrent retries are safe: one copy wins and the
   * others resolve the already-created destination.
   */
  async finalizeEvidenceObject(stagingObjectPath: string): Promise<{
    objectPath: string;
    file: File;
  }> {
    if (
      !stagingObjectPath.startsWith("/objects/evidence/") ||
      stagingObjectPath.startsWith("/objects/evidence/finalized/")
    ) {
      throw new ObjectNotFoundError();
    }

    const stagingFile = await this.getObjectEntityFile(stagingObjectPath);
    const finalId = createHash("sha256").update(stagingObjectPath).digest("hex");
    const finalObjectPath = `/objects/evidence/finalized/${finalId}`;
    const finalFile = this.getObjectEntityFileHandle(finalObjectPath);

    try {
      await stagingFile.copy(finalFile, {
        preconditionOpts: { ifGenerationMatch: 0 },
      });
    } catch (err: any) {
      const code = Number(err?.code);
      if (code !== 409 && code !== 412) throw err;
      const [exists] = await finalFile.exists();
      if (!exists) throw err;
    }

    return { objectPath: finalObjectPath, file: finalFile };
  }

  async deleteObjectEntity(objectPath: string): Promise<void> {
    const objectFile = this.getObjectEntityFileHandle(objectPath);
    await objectFile.delete({ ignoreNotFound: true });
  }

  normalizeObjectEntityPath(rawPath: string): string {
    if (!rawPath.startsWith("https://storage.googleapis.com/")) {
      return rawPath;
    }

    const url = new URL(rawPath);
    const rawObjectPath = url.pathname;

    let objectEntityDir = this.getPrivateObjectDir();
    if (!objectEntityDir.endsWith("/")) {
      objectEntityDir = `${objectEntityDir}/`;
    }

    if (!rawObjectPath.startsWith(objectEntityDir)) {
      return rawObjectPath;
    }

    const entityId = rawObjectPath.slice(objectEntityDir.length);
    return `/objects/${entityId}`;
  }

  async trySetObjectEntityAclPolicy(
    rawPath: string,
    aclPolicy: ObjectAclPolicy
  ): Promise<string> {
    const normalizedPath = this.normalizeObjectEntityPath(rawPath);
    if (!normalizedPath.startsWith("/")) {
      return normalizedPath;
    }

    const objectFile = await this.getObjectEntityFile(normalizedPath);
    await setObjectAclPolicy(objectFile, aclPolicy);
    return normalizedPath;
  }

  async canAccessObjectEntity({
    userId,
    objectFile,
    requestedPermission,
  }: {
    userId?: string;
    objectFile: File;
    requestedPermission?: ObjectPermission;
  }): Promise<boolean> {
    return canAccessObject({
      userId,
      objectFile,
      requestedPermission: requestedPermission ?? ObjectPermission.READ,
    });
  }
}

function parseObjectPath(path: string): {
  bucketName: string;
  objectName: string;
} {
  if (!path.startsWith("/")) {
    path = `/${path}`;
  }
  const pathParts = path.split("/");
  if (pathParts.length < 3) {
    throw new Error("Invalid path: must contain at least a bucket name");
  }

  const bucketName = pathParts[1];
  const objectName = pathParts.slice(2).join("/");

  return {
    bucketName,
    objectName,
  };
}

async function signObjectURL({
  bucketName,
  objectName,
  method,
  ttlSec,
}: {
  bucketName: string;
  objectName: string;
  method: "GET" | "PUT" | "DELETE" | "HEAD";
  ttlSec: number;
}): Promise<string> {
  const request = {
    bucket_name: bucketName,
    object_name: objectName,
    method,
    expires_at: new Date(Date.now() + ttlSec * 1000).toISOString(),
  };
  const response = await fetch(
    `${REPLIT_SIDECAR_ENDPOINT}/object-storage/signed-object-url`,
    {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
      },
      body: JSON.stringify(request),
      signal: AbortSignal.timeout(30_000),
    }
  );
  if (!response.ok) {
    throw new Error(
      `Failed to sign object URL, errorcode: ${response.status}, ` +
        `make sure you're running on Replit`
    );
  }

  const { signed_url: signedURL } = await response.json() as { signed_url: string };
  return signedURL;
}
