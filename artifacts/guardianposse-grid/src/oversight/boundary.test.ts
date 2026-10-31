// @vitest-environment node
import fs from "node:fs";
import { isBuiltin } from "node:module";
import { fileURLToPath } from "node:url";
import { build, transformWithEsbuild } from "vite";
import { expect, it } from "vitest";

it("has no browser-side live adapter, storage, execution or Node import", async () => {
  for (const file of ["model.ts", "OversightSandbox.tsx", "main.tsx"]) {
    const source = fs.readFileSync(new URL(file, import.meta.url), "utf8");
    expect(source).not.toMatch(/\bfetch\s*\(|XMLHttpRequest|WebSocket|localStorage|sessionStorage|indexedDB|sendBeacon/);
  }
  const result = await build({
    configFile: false, logLevel: "silent",
    plugins: [{ name: "deny-node-import", enforce: "pre",
      resolveId(source) { if (isBuiltin(source)) throw Error("Node import prohibited in sandbox browser entry"); },
    }],
    build: { write: false, minify: false,
      lib: { entry: fileURLToPath(new URL("OversightSandbox.tsx", import.meta.url)), formats: ["es"] },
      rollupOptions: { external: ["react", "react/jsx-runtime", "react-dom/client", "lucide-react"] },
    },
  });
  expect(Array.isArray(result) ? result.length : result).toBeTruthy();
});

it("does not register the fixture HTML as a production build entry", () => {
  const config = fs.readFileSync(new URL("../../vite.config.ts", import.meta.url), "utf8");
  const app = fs.readFileSync(new URL("../App.tsx", import.meta.url), "utf8");
  expect(config).not.toContain("oversight-sandbox");
  expect(app).not.toContain("oversight/");
});

it("eliminates fixture UI imports when its production dev gate is false", async () => {
  const source = fs.readFileSync(new URL("main.tsx", import.meta.url), "utf8");
  const result = await transformWithEsbuild(source, "main.tsx", {
    loader: "tsx", minify: true, define: { "import.meta.env.DEV": "false" },
  });
  expect(result.code).not.toContain('import("./OversightSandbox")');
});
