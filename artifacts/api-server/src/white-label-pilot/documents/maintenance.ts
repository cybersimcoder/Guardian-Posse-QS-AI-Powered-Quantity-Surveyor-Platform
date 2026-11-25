import { Pool } from "pg";
import { readFileSync } from "node:fs";
import { documentAuthority, required } from "./config.js";
import { postgresDocumentStore } from "./store.js";
import { googleDocumentObjects } from "./storage.js";
import { backupDocuments, restoreDocuments } from "./backup.js";

// Offline host-operator tool. Not reachable from HTTP.
const a = documentAuthority()();
if (!a.suspended) throw new Error("Stop the service and suspend authority before backup or restore");
const [operation, directory] = process.argv.slice(2);
if (!["backup", "restore-new-database"].includes(operation) || !directory)
  throw new Error("Usage: maintenance.mjs backup|restore-new-database /absolute/private/directory");
const pool = new Pool({ connectionString: required("WL_DOCUMENTS_DATABASE_URL"), max: 1 });
const objects = googleDocumentObjects(required("WL_DOCUMENTS_BUCKET"), required("WL_DOCUMENTS_GOOGLE_PROJECT"));
await objects.verifyBoundary(required("WL_DOCUMENTS_GOOGLE_PROJECT_NUMBER"), required("WL_DOCUMENTS_LOCATION"));
const binding = { deploymentId: a.deploymentId, workspace: a.workspace, ownerSubject: a.owner.subject };
try {
  if (operation === "backup") {
    await backupDocuments(postgresDocumentStore(pool, a.deploymentId, a.workspace), objects, directory, binding);
  } else {
    const c = await pool.connect();
    try {
      // Refuse overwrite BEFORE any object write. Schema DDL fails if occupied.
      await c.query("BEGIN");
      await c.query(readFileSync(new URL("./schema.sql", import.meta.url), "utf8"));
      const state = await restoreDocuments(objects, directory, binding);
      await c.query("INSERT INTO wl_document_workspace(deployment_id,workspace,metadata) VALUES($1,$2,$3::jsonb)",
        [a.deploymentId, a.workspace, JSON.stringify(state)]);
      await c.query("COMMIT");
    } catch (error) { await c.query("ROLLBACK"); throw error; }
    finally { c.release(); }
  }
} finally { await pool.end(); }
