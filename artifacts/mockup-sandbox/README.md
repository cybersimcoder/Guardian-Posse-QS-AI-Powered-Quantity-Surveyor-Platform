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

## Bigger & bolder revision

The bold revision tests whether stronger Jacob prominence, larger type, clearer
project actions, and more decisive navy/teal/gold contrast make the Guardian
Posse identity register immediately without compromising operator boundaries.
Both screens remain disconnected, local-only design previews; no device, account,
project, Hub, model, or evidence service is connected. CMMC language describes
human-led preparation with responsibilities agreed in writing; independent
assessment and certification remain independent.

Comparison routes:

- Current extracted Hub: `/__mockup/preview/jacob-polish/HubCurrent`
- Earlier Hub proposal: `/__mockup/preview/jacob-polish/HubDirection`
- Hub: `/__mockup/preview/jacob-polish/HubBold`
- Current extracted native desktop: `/__mockup/preview/jacob-polish/DesktopCurrent`
- Earlier desktop proposal: `/__mockup/preview/jacob-polish/DesktopDirection`
- Jacob Desktop: `/__mockup/preview/jacob-polish/DesktopBold`

The HubBold component also powers the 390 × 844 mobile canvas comparison.
The existing current/proposed canvas frames and source files are retained.
On small screens the Hub's project actions precede the artwork; the desktop
prompt precedes its conversation artwork. No approval or rollout is implied.

Verification: isolated TypeScript passed, and browser checks at widths 320,
390, 768 and 1280 confirmed loaded images, no horizontal page/control overflow,
local explanatory interactions, and no fetch/XHR or write requests. All four
earlier current/proposed routes still render. These checks qualify the design
previews only, not any installed Hub, model, device, or release.

## Jill workspace welcome

`jill-workspace/Current` extracts the existing Jacob welcome as a preserved
reference. `jill-workspace/Jill` is a separate violet/fuchsia companion concept,
with the unchanged Guardian Posse eagle and Overwatch above Jill. Its Log in
button opens a local explanatory dialog; it does not authenticate or connect
to any account, project, model or device. Jacob's live entry is unchanged.

The proposed Jill artwork is an optimized WebP in the sandbox's public images.
The full-resolution generation intermediate stays under ignored
`generated-artifacts/jill-workspace/`, outside release exports and Git.
Desktop and phone layouts were visually checked, and the isolated TypeScript
check passed. This does not establish a running Jill inference agent.
