/**
 * Remote Database Connector
 * Executes read-only SELECT queries against SQL Server, PostgreSQL, or MySQL
 * via server-side connections. Credentials never leave the server.
 */

export type DbType = "mssql" | "postgres" | "mysql";

export interface ConnectionConfig {
  dbType:       DbType;
  host:         string;
  port:         number;
  databaseName: string;
  username:     string;
  password:     string;
  options?:     Record<string, any>;
}

export interface QueryResult {
  columns:   string[];
  rows:      any[][];
  rowCount:  number;
  durationMs: number;
}

export interface SchemaTable {
  schema:  string;
  table:   string;
  type:    "TABLE" | "VIEW";
  columns: SchemaColumn[];
}

export interface SchemaColumn {
  name:     string;
  dataType: string;
  nullable: boolean;
}

const MAX_ROWS = 500;
const TIMEOUT_MS = 15_000;

/** Reject any statement that isn't a bare SELECT */
function assertReadOnly(sql: string): void {
  const cleaned = sql
    .replace(/--[^\n]*/g, " ")        // strip line comments
    .replace(/\/\*[\s\S]*?\*\//g, " ") // strip block comments
    .trim()
    .toUpperCase();

  // Note on stored-proc prefixes: XP_ / SP_ use \w* (not \b) on the trailing edge
  // because \b would not fire between two word chars (e.g. between "_" and "C" in
  // XP_CMDSHELL), letting xp_cmdshell / sp_executesql slip past. \w* matches the
  // proc-name suffix and the closing \b enforces a real word boundary after it.
  const forbidden = /\b(INSERT|UPDATE|DELETE|DROP|ALTER|CREATE|TRUNCATE|EXEC|EXECUTE|GRANT|REVOKE|MERGE|CALL)\b|\b(XP|SP)_\w*\b/;
  if (forbidden.test(cleaned)) {
    throw new Error("Only SELECT statements are permitted in Database Intelligence.");
  }
  if (!cleaned.startsWith("SELECT") && !cleaned.startsWith("WITH")) {
    throw new Error("Statement must begin with SELECT or a WITH clause.");
  }
}

/* ── SQL Server (mssql / tedious) ────────────────────────────────────────── */
async function runMssql(cfg: ConnectionConfig, sql: string): Promise<QueryResult> {
  const mssql = await import("mssql");
  const config: any = {
    user:     cfg.username,
    password: cfg.password,
    server:   cfg.host,
    port:     cfg.port,
    database: cfg.databaseName,
    requestTimeout: TIMEOUT_MS,
    connectionTimeout: TIMEOUT_MS,
    options: {
      trustServerCertificate: cfg.options?.trustServerCertificate ?? true,
      encrypt: cfg.options?.encrypt ?? false,
    },
  };
  const pool = await mssql.default.connect(config);
  try {
    const t0 = Date.now();
    // MSSQL has no LIMIT clause — inject TOP N server-side so we don't stream
    // millions of rows back over the wire. Only inject when the query starts
    // with SELECT and doesn't already specify TOP. CTEs (WITH) are left alone
    // and rely on the client-side slice below as the defense-in-depth cap.
    const trimmedSql = sql.trimEnd().replace(/;$/, "");
    const cleanedForCheck = trimmedSql
      .replace(/--[^\n]*/g, " ")
      .replace(/\/\*[\s\S]*?\*\//g, " ")
      .trim()
      .toUpperCase();
    const cappedSql =
      cleanedForCheck.startsWith("SELECT") && !/^SELECT\s+TOP\b/i.test(cleanedForCheck)
        ? trimmedSql.replace(/^\s*SELECT\b/i, `SELECT TOP ${MAX_ROWS}`)
        : trimmedSql;
    const result = await pool.request().query(cappedSql);
    const durationMs = Date.now() - t0;
    const recordset = result.recordset ?? [];
    const sliced = recordset.slice(0, MAX_ROWS);
    const columns = sliced.length > 0 ? Object.keys(sliced[0]) : [];
    const rows = sliced.map((r: any) => columns.map(c => r[c]));
    return { columns, rows, rowCount: sliced.length, durationMs };
  } finally {
    await pool.close();
  }
}

async function schemaMssql(cfg: ConnectionConfig): Promise<SchemaTable[]> {
  const mssql = await import("mssql");
  const config: any = {
    user: cfg.username, password: cfg.password, server: cfg.host,
    port: cfg.port, database: cfg.databaseName,
    requestTimeout: TIMEOUT_MS, connectionTimeout: TIMEOUT_MS,
    options: { trustServerCertificate: cfg.options?.trustServerCertificate ?? true, encrypt: false },
  };
  const pool = await mssql.default.connect(config);
  try {
    const tablesRes = await pool.request().query(`
      SELECT TABLE_SCHEMA as [schema], TABLE_NAME as [table],
             TABLE_TYPE as [type]
      FROM INFORMATION_SCHEMA.TABLES
      ORDER BY TABLE_SCHEMA, TABLE_TYPE, TABLE_NAME`);

    const colsRes = await pool.request().query(`
      SELECT TABLE_SCHEMA, TABLE_NAME, COLUMN_NAME, DATA_TYPE,
             IS_NULLABLE
      FROM INFORMATION_SCHEMA.COLUMNS
      ORDER BY TABLE_SCHEMA, TABLE_NAME, ORDINAL_POSITION`);

    return buildSchema(tablesRes.recordset, colsRes.recordset,
      r => r.schema, r => r.table, r => r.type === "BASE TABLE" ? "TABLE" : "VIEW",
      r => r.TABLE_SCHEMA, r => r.TABLE_NAME, r => r.COLUMN_NAME, r => r.DATA_TYPE, r => r.IS_NULLABLE === "YES");
  } finally {
    await pool.close();
  }
}

/* ── PostgreSQL (pg) ─────────────────────────────────────────────────────── */
async function runPg(cfg: ConnectionConfig, sql: string): Promise<QueryResult> {
  const { Pool } = await import("pg");
  const pool = new Pool({
    host: cfg.host, port: cfg.port, database: cfg.databaseName,
    user: cfg.username, password: cfg.password,
    connectionTimeoutMillis: TIMEOUT_MS,
    statement_timeout: TIMEOUT_MS,
    ssl: cfg.options?.ssl ? { rejectUnauthorized: false } : false,
  } as any);
  try {
    const t0 = Date.now();
    const res = await pool.query(`${sql.trimEnd().replace(/;$/, "")} LIMIT ${MAX_ROWS}`);
    const durationMs = Date.now() - t0;
    const columns: string[] = res.fields.map((f: any) => f.name as string);
    const rows = (res.rows as any[]).map(r => columns.map((c: string) => r[c]));
    return { columns, rows, rowCount: rows.length, durationMs };
  } finally {
    await pool.end();
  }
}

async function schemaPg(cfg: ConnectionConfig): Promise<SchemaTable[]> {
  const { Pool } = await import("pg");
  const pool = new Pool({
    host: cfg.host, port: cfg.port, database: cfg.databaseName,
    user: cfg.username, password: cfg.password,
    connectionTimeoutMillis: TIMEOUT_MS,
    ssl: cfg.options?.ssl ? { rejectUnauthorized: false } : false,
  } as any);
  try {
    const tablesRes = await pool.query(`
      SELECT table_schema, table_name, table_type
      FROM information_schema.tables
      WHERE table_schema NOT IN ('pg_catalog','information_schema')
      ORDER BY table_schema, table_type, table_name`);
    const colsRes = await pool.query(`
      SELECT table_schema, table_name, column_name, data_type, is_nullable
      FROM information_schema.columns
      WHERE table_schema NOT IN ('pg_catalog','information_schema')
      ORDER BY table_schema, table_name, ordinal_position`);
    return buildSchema(tablesRes.rows, colsRes.rows,
      r => r.table_schema, r => r.table_name, r => r.table_type === "BASE TABLE" ? "TABLE" : "VIEW",
      r => r.table_schema, r => r.table_name, r => r.column_name, r => r.data_type, r => r.is_nullable === "YES");
  } finally {
    await pool.end();
  }
}

/* ── MySQL ───────────────────────────────────────────────────────────────── */
async function runMysql(cfg: ConnectionConfig, sql: string): Promise<QueryResult> {
  const mysql = await import("mysql2/promise");
  const conn = await mysql.createConnection({
    host: cfg.host, port: cfg.port, database: cfg.databaseName,
    user: cfg.username, password: cfg.password,
    connectTimeout: TIMEOUT_MS,
  });
  try {
    const t0 = Date.now();
    const [rows, fields] = await conn.execute(`${sql.trimEnd().replace(/;$/, "")} LIMIT ${MAX_ROWS}`) as any;
    const durationMs = Date.now() - t0;
    const columns: string[] = (fields ?? []).map((f: any) => f.name);
    const rowArr: any[][] = (Array.isArray(rows) ? rows : []).map((r: any) => columns.map(c => r[c]));
    return { columns, rows: rowArr, rowCount: rowArr.length, durationMs };
  } finally {
    await conn.end();
  }
}

async function schemaMysql(cfg: ConnectionConfig): Promise<SchemaTable[]> {
  const mysql = await import("mysql2/promise");
  const conn = await mysql.createConnection({
    host: cfg.host, port: cfg.port, database: cfg.databaseName,
    user: cfg.username, password: cfg.password,
    connectTimeout: TIMEOUT_MS,
  });
  try {
    const [tables] = await conn.execute(`
      SELECT TABLE_SCHEMA as \`schema\`, TABLE_NAME as \`table\`, TABLE_TYPE as \`type\`
      FROM information_schema.TABLES
      WHERE TABLE_SCHEMA = DATABASE()
      ORDER BY TABLE_TYPE, TABLE_NAME`) as any;
    const [cols] = await conn.execute(`
      SELECT TABLE_SCHEMA, TABLE_NAME, COLUMN_NAME, DATA_TYPE, IS_NULLABLE
      FROM information_schema.COLUMNS
      WHERE TABLE_SCHEMA = DATABASE()
      ORDER BY TABLE_NAME, ORDINAL_POSITION`) as any;
    return buildSchema(tables, cols,
      r => r.schema, r => r.table, r => r.type === "BASE TABLE" ? "TABLE" : "VIEW",
      r => r.TABLE_SCHEMA, r => r.TABLE_NAME, r => r.COLUMN_NAME, r => r.DATA_TYPE, r => r.IS_NULLABLE === "YES");
  } finally {
    await conn.end();
  }
}

/* ── Schema builder helper ───────────────────────────────────────────────── */
function buildSchema(
  tables: any[], cols: any[],
  tSchema: (r: any) => string, tName: (r: any) => string, tType: (r: any) => "TABLE" | "VIEW",
  cSchema: (r: any) => string, cTable: (r: any) => string,
  cName: (r: any) => string, cType: (r: any) => string, cNull: (r: any) => boolean,
): SchemaTable[] {
  const colMap = new Map<string, SchemaColumn[]>();
  for (const c of cols) {
    const key = `${cSchema(c)}.${cTable(c)}`;
    if (!colMap.has(key)) colMap.set(key, []);
    colMap.get(key)!.push({ name: cName(c), dataType: cType(c), nullable: cNull(c) });
  }
  return tables.map(t => ({
    schema:  tSchema(t),
    table:   tName(t),
    type:    tType(t),
    columns: colMap.get(`${tSchema(t)}.${tName(t)}`) ?? [],
  }));
}

/* ── Public API ─────────────────────────────────────────────────────────── */
export async function executeQuery(cfg: ConnectionConfig, sql: string): Promise<QueryResult> {
  assertReadOnly(sql);
  switch (cfg.dbType) {
    case "mssql":   return runMssql(cfg, sql);
    case "postgres": return runPg(cfg, sql);
    case "mysql":   return runMysql(cfg, sql);
    default: throw new Error(`Unsupported database type: ${cfg.dbType}`);
  }
}

export async function browseSchema(cfg: ConnectionConfig): Promise<SchemaTable[]> {
  switch (cfg.dbType) {
    case "mssql":   return schemaMssql(cfg);
    case "postgres": return schemaPg(cfg);
    case "mysql":   return schemaMysql(cfg);
    default: throw new Error(`Unsupported database type: ${cfg.dbType}`);
  }
}

export async function testConnection(cfg: ConnectionConfig): Promise<void> {
  await executeQuery(cfg, "SELECT 1 AS ping");
}
