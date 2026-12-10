# Guardian Posse branding baseline (nuclear yellow, opt-in)

Source: `lib/brand-tokens/src/nuclear-baseline.css`, `Trefoil.tsx`, `ProjectPath.tsx`, `brandBaseline.ts`.

## Identity
- LSOA / Jacob green `#00c8a0` (soft `#5eead4`) remains the identity green and outline-button colour.
- Nuclear yellow `#ffd23f` is a substantial brand colour: trefoil, primary project CTA fill, step numbers, section rules. Text on yellow is always ink `#0b1324` (computed 12.84:1; LSOA green on navy 8.31:1, body text on navy 16.30:1, muted text on navy 12.02:1). Do not set yellow text on light backgrounds.
- Existing neon-sign palette (`palette.css`) and Guardian Posse / Brown Federal logos are unchanged.
- The radiation trefoil is a brand mark. Never pair it with "caution", magenta hazard colours, approval or certification language.

## Product background update

Kojie Tools, Guardian Posse Grid and nuclear calculator surfaces now opt into
the shared forest/grid PCM theme. See
[PCM Nuclear product backgrounds](branding/pcm-nuclear-theme.md) for its scope,
customer-palette exclusions and screen-only behavior. This replaces their
legacy blue/black product backgrounds, not semantic status colors.

## Scope (opt-in)
Nothing applies unless an element carries `.gp-nuclear-brand`. Applied to:
- QS: Hub hero and project-path section (`pages/hub.tsx`), office-governance landing (`pages/office-governance-demo.tsx`), KojieHub root (`pages/KojieHub.tsx`).
- Grid: Home page container, hero, header (desktop bar, dropdown portal, mobile menu) with a 3px LSOA-green rule. Grid content top padding raised to `pt-24` on mobile so the taller header does not overlap.
- Grid signed-out welcome (`SignedOutWelcome` in `App.tsx`): presentation only via `.gp-welcome.gp-nuclear-brand` rules in Grid `index.css`; buttons, copy, test ids and the sign-in boundary unchanged.
- ProjectPath section uses an explicit sans family with `font-variant: normal` so QS and Grid headings match.
- QS: whole Hub page container, office-governance landing, KojieHub; hero/header edges carry `.gp-green-chrome`.

Exceptions: customer white-label tenants, diagrams/schematics, status badges (verification-status semantics in `tokens.ts`), modals and financial calculation outputs are not opted in. Tenant overrides keep winning because the baseline only sets variables in `:root` that tenants do not use, and all rules are class-scoped.

## Accessibility floor inside the scope
Evidence basis and official W3C sources: [docs/branding/accessibility-verification-basis.md](branding/accessibility-verification-basis.md).
- Scoped tokens: `--primary`/`--accent` become LSOA green, `--ring` yellow, only inside `.gp-nuclear-brand`.
- Secondary text (arbitrary 7-13px utilities, `text-xs`) floored to 14px; `text-sm` floored to 16px.
- Primary controls (`.gp-control`, `.gp-btn*`) min 44px; icon buttons `.gp-control-icon` 44x44.
- Project-path grid uses `minmax(min(100%, 13rem), 1fr)` so it is one column at 320px.
- Body text (p, li, dd, dt, summary, label, td, th) never below 16px.
- Keyboard focus: 3px yellow outline with navy halo.
- `prefers-reduced-motion` removes transitions/animations.
- Layout uses auto-fit grids; usable at 200% zoom and single column on narrow screens.

## Project-first content
`PROJECT_PATH`: intake -> requirements/approved inputs -> connected tools -> human review/evidence -> delivery, linking existing routes (intake `/dashboard?start=project`, which mirrors QS `START_PROJECT_HREF`; QS also calls `rememberStartProjectIntent` so intent survives sign-in; `/cyber-doc-upload`, `/products`, `/ai-governance-evidence/`, `/office-governance-demo`, explicitly labelled a generated-records demo, not a production export). Nucleus and the platform library stay lower on the page.

`MARSSIM_SCOPE_NOTE` must accompany MARSSIM/MARSAME mentions: software support only; no site approval, instrument calibration, release authority or certification.

Availability copy must stay truthful: cloud workspace or a Hub on the customer's own hardware; local Hubs work offline only for installed tools. Grid in `LOCAL_HUB_MODE` shows a local note instead of cross-workspace links.

The Grid hero project CTA uses the shared `/dashboard?start=project` destination
in cloud mode. In local mode it opens the existing `#pi-operations` address
bridge; the bridge's "Start a project" link is disabled until the operator
configures a valid QS origin and then preserves `?start=project` on that origin.
It never guesses that QS shares Grid's port.

## Document styling for financial work
Use `.gp-doc` on report containers: warm paper background, yellow top rule, green h2 rule, tabular numerals, right-aligned `td.num`, print-safe. It is styling only; it must never change figures, rounding or calculation outputs.
