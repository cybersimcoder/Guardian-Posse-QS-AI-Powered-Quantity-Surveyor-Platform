// Child-process persistence check used only by the disposable PostgreSQL test.
import { Pool } from "pg";
import { readFile } from "node:fs/promises";
import path from "node:path";
import { postgresDocumentStore } from "./store.js";
import { documentService } from "./service.js";
import { owner, reader } from "./fixtures.test-support.js";
import { sha256 } from "../authority.js";
const [connection, deploymentId, workspace, objectsDir, documentId] = process.argv.slice(2);
const url = new URL(connection);
if (url.pathname !== "/documents_test" || !url.searchParams.get("host")?.includes("wl-documents-"))
  throw new Error("Only the disposable document database is permitted");
const pool = new Pool({ connectionString: connection });
try {
  const service = documentService({
    store: postgresDocumentStore(pool, deploymentId, workspace),
    deploymentId, expectedOwner: owner, assertAuthority() {}, scan: async () => "clean",
    objects: {
      async upload() { throw new Error("read_only_restart_check"); },
      async delete() { throw new Error("read_only_restart_check"); },
      async read(key) { return { bytes: await readFile(path.join(objectsDir, path.basename(key))),
        generation: "fixture-generation" }; },
    },
  });
  const original = await service.download(reader, documentId);
  process.stdout.write(JSON.stringify({ sha256: sha256(original.bytes), size: original.bytes.length }));
} finally { await pool.end(); }
