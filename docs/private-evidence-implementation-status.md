# Private evidence workflow — implementation status

This is a partial implementation, not confidential deployment acceptance.

## Implemented and checked
- Public orientation and platform-readiness guidance; private workspace connects to the existing retained registry.
- Collection, CMMC collection and evidence hub routes now use the existing authentication gate; Governor and shared authentication remain unchanged.
- Project inventory query keys include session identity; the new workspace queries only after matching the authorized project list.
- Unavailable, denied, loading and unselected counts do not become zero.
- The legacy `stale` summary is labelled as records without accepted mappings.
- Inventory scan ingestion and every inventory read/export/analysis query bind to the verified submitter. Nullable historical ownership is not guessed. Startup schema adds only a nullable column; existing records are preserved.
- Frontend typecheck and production build passed. Public orientation rendered at phone size. Inventory privacy tests passed.

## Remaining work in the assigned scope
- Replace evidence-registry blanket administrator access with explicit, revocable owner-granted review permissions, without disabling independent review.
- Audit all adjacent report, preview, package, policy, source and export APIs against the same permission contract.
- Complete the page-by-page route inventory and render guidance on every evidence page, not just the primary entry points.
- Replace remaining confusing empty-project/pilot paths; verify create, save, reload, switching and revoked access end-to-end.
- Complete objective-level platform assessment integration using the maintained source-grounded catalogue. The added readiness areas are guidance, not a 320-objective assessment or persistent responsibility matrix.
- Confirm each collector's last successful capture independently. A latest retained record is not per-source collection success.
- Review legacy token scorecards, cross-app handoffs, CUI admission controls and signed-in mobile UI.
- Run full authenticated isolated workflow tests and broader regression coverage, including export contents and Governor non-regression.
- No publication, production-data readback, physical source inspection or CUI qualification has been performed.
