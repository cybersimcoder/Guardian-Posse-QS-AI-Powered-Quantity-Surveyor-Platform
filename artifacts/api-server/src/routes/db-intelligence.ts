import { Router } from "express";
import { db } from "@workspace/db";
import { dbConnectionsTable, dbSavedQueriesTable } from "@workspace/db";
import { eq, and } from "drizzle-orm";
import { encrypt, decrypt } from "../lib/dbCrypto.js";
import { executeQuery, browseSchema, testConnection, type ConnectionConfig } from "../lib/dbConnector.js";
import { getUserEmail } from "../middleware/security.js";

const router = Router();

/* ── helpers ─────────────────────────────────────────────────────────────── */
function safeCfg(row: typeof dbConnectionsTable.$inferSelect): ConnectionConfig {
  return {
    dbType:       row.dbType as ConnectionConfig["dbType"],
    host:         row.host,
    port:         row.port,
    databaseName: row.databaseName,
    username:     row.username,
    password:     decrypt(row.passwordEncrypted),
    options:      (row.options as Record<string, any>) ?? {},
  };
}

/* Strip password from API responses */
function safeRow(row: typeof dbConnectionsTable.$inferSelect) {
  const { passwordEncrypted: _pwd, ...rest } = row;
  return rest;
}

/* ── List connections (owned by caller) ─────────────────────────────────── */
router.get("/db-connections", async (req, res) => {
  try {
    const email = getUserEmail(req);
    if (!email) return res.status(401).json({ error: "Unauthorized" });
    const rows = await db
      .select()
      .from(dbConnectionsTable)
      .where(eq(dbConnectionsTable.ownerEmail, email))
      .orderBy(dbConnectionsTable.createdAt);
    res.json(rows.map(safeRow));
  } catch (e: any) {
    res.status(500).json({ error: e.message });
  }
});

/* ── Create connection ───────────────────────────────────────────────────── */
router.post("/db-connections", async (req, res) => {
  try {
    const email = getUserEmail(req);
    if (!email) return res.status(401).json({ error: "Unauthorized" });
    const { name, dbType, host, port, databaseName, username, password, options, notes } = req.body;
    if (!name || !dbType || !host || !port || !databaseName || !username || !password) {
      return res.status(400).json({ error: "Missing required fields" });
    }
    const [row] = await db.insert(dbConnectionsTable).values({
      name, dbType, host, port: Number(port), databaseName,
      username, passwordEncrypted: encrypt(password),
      options: options ?? {}, ownerEmail: email, notes: notes ?? null,
    }).returning();
    res.json(safeRow(row));
  } catch (e: any) {
    res.status(500).json({ error: e.message });
  }
});

/* ── Update connection ───────────────────────────────────────────────────── */
router.patch("/db-connections/:id", async (req, res) => {
  try {
    const email = getUserEmail(req);
    if (!email) return res.status(401).json({ error: "Unauthorized" });
    const id = Number(req.params.id);
    const { name, dbType, host, port, databaseName, username, password, options, notes } = req.body;

    const existing = await db.select().from(dbConnectionsTable)
      .where(and(eq(dbConnectionsTable.id, id), eq(dbConnectionsTable.ownerEmail, email)));
    if (!existing.length) return res.status(404).json({ error: "Connection not found" });

    const patch: Record<string, any> = {};
    if (name !== undefined)         patch.name = name;
    if (dbType !== undefined)       patch.dbType = dbType;
    if (host !== undefined)         patch.host = host;
    if (port !== undefined)         patch.port = Number(port);
    if (databaseName !== undefined) patch.databaseName = databaseName;
    if (username !== undefined)     patch.username = username;
    if (password !== undefined)     patch.passwordEncrypted = encrypt(password);
    if (options !== undefined)      patch.options = options;
    if (notes !== undefined)        patch.notes = notes;

    const [row] = await db.update(dbConnectionsTable).set(patch)
      .where(eq(dbConnectionsTable.id, id)).returning();
    res.json(safeRow(row));
  } catch (e: any) {
    res.status(500).json({ error: e.message });
  }
});

/* ── Delete connection ───────────────────────────────────────────────────── */
router.delete("/db-connections/:id", async (req, res) => {
  try {
    const email = getUserEmail(req);
    if (!email) return res.status(401).json({ error: "Unauthorized" });
    const id = Number(req.params.id);
    const existing = await db.select().from(dbConnectionsTable)
      .where(and(eq(dbConnectionsTable.id, id), eq(dbConnectionsTable.ownerEmail, email)));
    if (!existing.length) return res.status(404).json({ error: "Connection not found" });
    await db.delete(dbConnectionsTable).where(eq(dbConnectionsTable.id, id));
    res.json({ ok: true });
  } catch (e: any) {
    res.status(500).json({ error: e.message });
  }
});

/* ── Test connection ─────────────────────────────────────────────────────── */
router.post("/db-connections/:id/test", async (req, res) => {
  try {
    const email = getUserEmail(req);
    if (!email) return res.status(401).json({ error: "Unauthorized" });
    const id = Number(req.params.id);
    const [row] = await db.select().from(dbConnectionsTable)
      .where(and(eq(dbConnectionsTable.id, id), eq(dbConnectionsTable.ownerEmail, email)));
    if (!row) return res.status(404).json({ error: "Connection not found" });
    const t0 = Date.now();
    await testConnection(safeCfg(row));
    res.json({ ok: true, latencyMs: Date.now() - t0 });
  } catch (e: any) {
    res.status(200).json({ ok: false, error: e.message });
  }
});

/* ── Browse schema ───────────────────────────────────────────────────────── */
router.get("/db-connections/:id/schema", async (req, res) => {
  try {
    const email = getUserEmail(req);
    if (!email) return res.status(401).json({ error: "Unauthorized" });
    const id = Number(req.params.id);
    const [row] = await db.select().from(dbConnectionsTable)
      .where(and(eq(dbConnectionsTable.id, id), eq(dbConnectionsTable.ownerEmail, email)));
    if (!row) return res.status(404).json({ error: "Connection not found" });
    const schema = await browseSchema(safeCfg(row));
    res.json(schema);
  } catch (e: any) {
    res.status(500).json({ error: e.message });
  }
});

/* ── Execute query ───────────────────────────────────────────────────────── */
router.post("/db-connections/:id/query", async (req, res) => {
  try {
    const email = getUserEmail(req);
    if (!email) return res.status(401).json({ error: "Unauthorized" });
    const id = Number(req.params.id);
    const { sql } = req.body;
    if (!sql?.trim()) return res.status(400).json({ error: "No SQL provided" });

    const [row] = await db.select().from(dbConnectionsTable)
      .where(and(eq(dbConnectionsTable.id, id), eq(dbConnectionsTable.ownerEmail, email)));
    if (!row) return res.status(404).json({ error: "Connection not found" });

    const result = await executeQuery(safeCfg(row), sql);
    res.json(result);
  } catch (e: any) {
    res.status(400).json({ error: e.message });
  }
});

/* ── Saved queries ───────────────────────────────────────────────────────── */
router.get("/db-connections/:id/saved-queries", async (req, res) => {
  try {
    const email = getUserEmail(req);
    if (!email) return res.status(401).json({ error: "Unauthorized" });
    const connId = Number(req.params.id);
    const [conn] = await db.select().from(dbConnectionsTable)
      .where(and(eq(dbConnectionsTable.id, connId), eq(dbConnectionsTable.ownerEmail, email)));
    if (!conn) return res.status(404).json({ error: "Connection not found" });
    const rows = await db.select().from(dbSavedQueriesTable)
      .where(eq(dbSavedQueriesTable.connectionId, connId))
      .orderBy(dbSavedQueriesTable.createdAt);
    res.json(rows);
  } catch (e: any) {
    res.status(500).json({ error: e.message });
  }
});

router.post("/db-connections/:id/saved-queries", async (req, res) => {
  try {
    const email = getUserEmail(req);
    if (!email) return res.status(401).json({ error: "Unauthorized" });
    const connId = Number(req.params.id);
    const { name, sql, description } = req.body;
    if (!name || !sql) return res.status(400).json({ error: "name and sql required" });
    const [conn] = await db.select().from(dbConnectionsTable)
      .where(and(eq(dbConnectionsTable.id, connId), eq(dbConnectionsTable.ownerEmail, email)));
    if (!conn) return res.status(404).json({ error: "Connection not found" });
    const [row] = await db.insert(dbSavedQueriesTable).values({
      connectionId: connId, name, sql, description: description ?? null, createdBy: email,
    }).returning();
    res.json(row);
  } catch (e: any) {
    res.status(500).json({ error: e.message });
  }
});

router.delete("/db-connections/:connId/saved-queries/:queryId", async (req, res) => {
  try {
    const email = getUserEmail(req);
    if (!email) return res.status(401).json({ error: "Unauthorized" });
    const connId = Number(req.params.connId);
    const queryId = Number(req.params.queryId);
    const [conn] = await db.select().from(dbConnectionsTable)
      .where(and(eq(dbConnectionsTable.id, connId), eq(dbConnectionsTable.ownerEmail, email)));
    if (!conn) return res.status(404).json({ error: "Connection not found" });
    await db.delete(dbSavedQueriesTable).where(eq(dbSavedQueriesTable.id, queryId));
    res.json({ ok: true });
  } catch (e: any) {
    res.status(500).json({ error: e.message });
  }
});

export default router;
