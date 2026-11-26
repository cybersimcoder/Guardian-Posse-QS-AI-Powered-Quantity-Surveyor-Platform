# Isolated Jacob design previews

These are review-only component previews, not a product or a new pnpm workspace
package. Keeping this directory without a package manifest avoids changing the
product workspace or its frozen dependency lock during desktop release work.

The local `node_modules` symlink reuses the installed Guardian QS frontend
dependencies. It is not committed. From the repository root:

```sh
node artifacts/guardian-qs/node_modules/vite/bin/vite.js artifacts/mockup-sandbox --config artifacts/mockup-sandbox/vite.config.ts --host 0.0.0.0 --port 3003
artifacts/guardian-qs/node_modules/.bin/tsc --noEmit -p artifacts/mockup-sandbox/tsconfig.json
```

Guardian QS's development server proxies `/__mockup/` to this isolated server.
The production build and preview server do not include that proxy.

Current source extractions and proposed designs remain separate. Native source
previews disable scripts, device bridges and controls. Proposed screens have
local-only explanatory interactions and must not be used as live device,
readiness, evidence, or certification information.
