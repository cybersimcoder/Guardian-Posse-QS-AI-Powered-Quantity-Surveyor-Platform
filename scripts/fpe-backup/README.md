# Read-only historical Cobra backup analysis

These local tools inspect a supplied Cobra `.bkcp` file without executing SQL,
restoring a database, or importing records into Forward Plan Engine.

```sh
python3 scripts/fpe-backup/cobra.py <backup.bkcp> --output <private-normalized.json>
python3 scripts/fpe-backup/analyze.py <private-normalized.json> --output-dir <private-output>
python3 -m unittest discover -s scripts/fpe-backup -p 'test_*.py' -v
```

The case-specific financial regressions require the retained uploaded X-326
source and generated analysis. Generic reader/rejection tests use synthetic
binary inputs. The report generator is deliberately case-specific and requires
the validated chart source/hash metadata in the retained private output folder.

## Boundaries

- Treat source values as decimal text. Float conversion is used only for chart
  geometry and display, never financial reconciliation.
- Separate parent control accounts from work packages. This source stores actual
  costs at parent level; zero child ACWP is not an independently established
  zero cost. Parent and child budgets must never be summed together.
- Preserve partial-history coverage. Archived IDs absent from the current
  activity register cannot be silently treated as current project totals.
- Source LINK and milestone streams contain no rows in this case. The report
  does not infer predecessors, float, criticality, or probability dates.
- Source schema is metadata only; source expressions are documented, not
  executed. Access/configuration table contents are excluded from output.
- Keep normalized records and reports private unless the owner authorizes
  sharing. None of these files belongs in an app's public/static assets.
- CSV text beginning with spreadsheet formula markers receives a protective
  apostrophe. The JSON preserves exact identifiers and financial values.
- Hashes identify exact source/derived bytes; they do not prove authorship,
  approval, source signatures, or regulatory compliance.

The standalone demonstration embeds the exact hash-verified chart runtime so
the document needs no live source queries or external asset downloads. It is
not an approved live schedule or operational authority.
