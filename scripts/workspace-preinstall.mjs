// Native Windows, macOS and Linux entry point. No POSIX shell prerequisite.
import { rmSync } from "node:fs";

if (!(process.env.npm_config_user_agent ?? "").startsWith("pnpm/")) {
  console.error("Use pnpm instead");
  process.exitCode = 1;
} else {
  for (const file of ["package-lock.json", "yarn.lock"]) rmSync(file, { force: true });
}
