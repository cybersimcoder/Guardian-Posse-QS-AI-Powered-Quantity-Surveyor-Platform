/** Separate source/receiver private SQLite files. No listeners or services. */
import fs from "node:fs";
import path from "node:path";
import { createRequire } from "node:module";
import type { DatabaseSync } from "node:sqlite";

export class NucleusExchangeStore {
  #db: DatabaseSync;
  constructor(directory: string) {
    if (!path.isAbsolute(directory)) throw Error("absolute_private_directory_required");
    fs.mkdirSync(directory, { recursive: true, mode: 0o700 });
    const stat = fs.lstatSync(directory);
    if (!stat.isDirectory() || stat.isSymbolicLink() || (stat.mode & 0o077))
      throw Error("private_directory_required");
    const filename = path.join(fs.realpathSync(directory), "verigate-nc2.sqlite");
    if (fs.existsSync(filename) && fs.lstatSync(filename).isSymbolicLink()) throw Error("database_symlink");
    const { DatabaseSync: SQLite } = createRequire(import.meta.url)("node:sqlite") as typeof import("node:sqlite");
    this.#db = new SQLite(filename);
    fs.chmodSync(filename, 0o600);
    this.#db.exec(`PRAGMA busy_timeout=5000; PRAGMA journal_mode=DELETE; PRAGMA synchronous=FULL;
      CREATE TABLE IF NOT EXISTS exchange (
        scope TEXT PRIMARY KEY, envelope TEXT NOT NULL, ack TEXT
      );`);
  }
  close() { this.#db.close(); }
  read(scope: string) {
    return this.#db.prepare("SELECT envelope,ack FROM exchange WHERE scope=?").get(scope) as
      { envelope: string; ack: string | null } | undefined;
  }
  transaction<T>(fn: () => T) {
    this.#db.exec("BEGIN IMMEDIATE");
    try { const value = fn(); this.#db.exec("COMMIT"); return value; }
    catch (error) { this.#db.exec("ROLLBACK"); throw error; }
  }
  insert(scope: string, envelope: string, ack: string | null = null) {
    this.#db.prepare("INSERT INTO exchange VALUES(?,?,?)").run(scope, envelope, ack);
  }
  acknowledge(scope: string, ack: string) {
    this.#db.prepare("UPDATE exchange SET ack=? WHERE scope=?").run(ack, scope);
  }
}
