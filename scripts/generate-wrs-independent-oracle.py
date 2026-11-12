"""Independent stdlib oracle: exhaustive label permutations or normal erfc.

Does not import the application algorithm or read its expected outputs.
Regenerate: python3 scripts/generate-wrs-independent-oracle.py
"""
import itertools
import json
import math
from pathlib import Path
from collections import Counter

ROOT = Path(__file__).resolve().parent.parent
fixture = json.loads((ROOT / "artifacts/api-server/src/data/radiological-demo-inputs.json").read_text())
cases = [
    ("small-no-ties", [0, 1], [20, 21, 22, 23, 24], 10),
    ("small-ties", [0, 0, 1], [1, 1, 2], 1),
    ("all-identical", [0, 0, 0, 0], [0, 0, 0, 0], 0),
    ("small-clean", [0] * 5, [0] * 5, 10),
    ("small-elevated", [0] * 5, [20] * 5, 10),
    ("exact-boundary-20", list(range(20)), [0.25], 100),
    ("approximation-boundary-21", list(range(21)), [0.25], 100),
    ("large-ties", [0] * 21, [0] * 11, 1),
    ("large-all-identical", [0] * 21, [0] * 11, 0),
]
for item in fixture["cases"]:
    def transform(row):
        return sum(row["values"][key] / level for key, level in item["levels"].items())
    cases.append((item["id"], [transform(row) for row in fixture["inputs"]["reference"]],
                  [transform(row) for row in fixture["inputs"]["survey"]], 1))

results = []
for name, reference, survey, dcgl in cases:
    adjusted = [value + dcgl for value in reference]
    ordered = sorted([(v, "R") for v in adjusted] + [(v, "S") for v in survey])
    ranks = []
    wr = ws = 0
    i = 0
    while i < len(ordered):
        j = i + 1
        while j < len(ordered) and ordered[j][0] == ordered[i][0]:
            j += 1
        rank = (i + 1 + j) / 2
        for k in range(i, j):
            ranks.append(rank)
            if ordered[k][1] == "R":
                wr += rank
            else:
                ws += rank
        i = j
    n, m, N = len(reference), len(survey), len(ordered)
    counts = Counter(value for value, _ in ordered)
    ties = sum(t**3 - t for t in counts.values())
    mean = n * (N + 1) / 2
    sigma = math.sqrt(n * m / 12 * (N + 1 - ties / (N * (N - 1))))
    if n <= 20 and m <= 20:
        distribution = sorted(sum(group) for group in itertools.combinations(ranks, n))
        critical = distribution[math.ceil(0.95 * len(distribution)) - 1]
        p = sum(value >= wr for value in distribution) / len(distribution)
        source = "conditional-permutation-exact" if any(t > 1 for t in counts.values()) else "appendix-table-exact"
    else:
        critical = mean + 1.645 * sigma
        p = 0.5 * math.erfc((wr - mean) / sigma / math.sqrt(2)) if sigma else 1
        source = "equation-i-3-tie-corrected" if ties else "equation-i-2-no-ties"
    results.append({
        "id": name, "reference": reference, "survey": survey, "dcglW": dcgl,
        "expected": {"W_r": wr, "W_s": ws, "W_critical": critical, "pValue": p,
                     "rejectNull": sigma > 0 and wr > critical, "criticalSource": source},
    })
target = ROOT / "artifacts/kojie-tools/src/lib/__tests__/fixtures/wrs-independent.json"
target.parent.mkdir(parents=True, exist_ok=True)
target.write_text(json.dumps({"producer": "Independent Python stdlib exhaustive combinations and math.erfc; no app expected outputs used.",
                             "scope": "Arithmetic reference only. Sampling independence and site acceptance are not established.",
                             "cases": results}, indent=2) + "\n")
print(f"Wrote {len(results)} independent statistical reference cases.")
