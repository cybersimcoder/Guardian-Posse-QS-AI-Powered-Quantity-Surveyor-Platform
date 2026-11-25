import { readFileSync, statSync } from "node:fs";
import path from "node:path";
import { authoritySchema } from "../authority.js";

export function required(name: string) {
  const value = process.env[name];
  if (!value) throw new Error(`Document release requires ${name}`);
  return value;
}
export function documentAuthority() {
  const file = required("WL_PILOT_AUTHORITY_FILE");
  if (!path.isAbsolute(file)) throw new Error("Document authority path must be absolute");
  return () => {
    const stat = statSync(file);
    if (!stat.isFile() || stat.size > 65536 || stat.mode & 0o027) throw new Error("Document authority file unavailable");
    return authoritySchema.parse(JSON.parse(readFileSync(file, "utf8")));
  };
}
