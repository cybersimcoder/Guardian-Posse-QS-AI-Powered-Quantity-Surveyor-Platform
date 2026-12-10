# PCM Nuclear product backgrounds

The operator requested consistent forest-green, grid and gold branding across
Kojie Tools, Guardian Posse Grid and nuclear calculators. This supersedes the
legacy dark-blue/black **background** choice for these GP-owned surfaces; it
does not redefine verification or radiological status colors.

The shared PCM theme opts in through `gp-pcm-theme`. Tools and Grid enable it
at their product root. Guardian QS enables it only for the mirrored calculator
routes and native nuclear/project-nuclear tools, not customer/recruiting pages
or unrelated workflows. Navigation uses the current scope's tokens.

The compatibility rules cover existing opaque neutral/blue background
utilities and dark neutral gradients, avoiding duplicate edits to calculator
formulas. New presentation should use semantic `bg-background`, `bg-card`,
`bg-muted`, `text-foreground` and `text-primary` utilities instead.

## Preserve meaning and custody

- Never change a numeric result, input, formula, unit, source or report wording
  as part of this styling.
- Keep radiological warning/pass/fail colors and chart-series colors.
- Keep SVG/canvas illustrations, chart internals, code blocks, black-alpha
  modal backdrops and financial document surfaces out of compatibility rules.
- Tag any custom customer palette subtree with `data-pcm-theme="preserve"` to
  exclude legacy background remapping. Customer-owned variables and inline
  branding remain local to the customer scope.
- Theme changes are screen-only; existing print/report styles remain in force.
- Keep all authentication and licensing gates in place. Logged-out screenshots
  cannot establish the appearance of signed-in calculator screens.

The legacy palette remains available to products that did not opt in. The
scoped nuclear accessibility baseline and all semantic status tokens retain
their existing responsibilities.
