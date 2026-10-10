"""Decimal-exact, hierarchy-aware historical project analysis."""
import csv
from collections import Counter, defaultdict
from datetime import datetime
from decimal import Decimal
import json
from pathlib import Path

D = Decimal
MONEY = ["BAC", "BCWS", "BCWP", "ACWP", "EAC"]
COMPONENTS = ["DIRECT", "ESCN", "FRINGE", "OVH", "GANDA"]


def number(row, field):
    value = row.get(field, "").strip()
    if not value:
        raise ValueError(f"Missing required numerical field {field}")
    result = D(value)
    if not result.is_finite():
        raise ValueError(f"Non-finite numerical field {field}")
    return result


def date(value):
    value = value.strip()
    if not value:
        return None
    return datetime.strptime(value[:8], "%Y%m%d").date()


def iso(value):
    result = date(value)
    return result.isoformat() if result else None


def total(rows):
    return {key: sum((number(row, key) for row in rows), D(0)) for key in MONEY}


def metrics(values):
    bac, pv, ev, ac, eac = (values[key] for key in MONEY)
    return {"BAC": bac, "PV": pv, "EV": ev, "AC": ac, "EAC": eac,
            "CV": ev - ac, "SV": ev - pv,
            "CPI": ev / ac if ac else None, "SPI": ev / pv if pv else None,
            "VAC": bac - eac, "ETC": eac - ac,
            "earned_fraction": ev / bac if bac else None}


def analyze(data):
    tables = data["tables"]
    program = tables["PROGRAM_1/PROGRAM"]["rows"][0]
    rows = tables["PROGRAM_1/CAWP"]["rows"]
    controls = [r for r in rows if not r["WP"].strip()]
    work = [r for r in rows if r["WP"].strip()]
    ids = {r["CAWPID"]: r for r in rows}
    if len(ids) != len(rows):
        raise ValueError("Duplicate CAWP identity")
    group_key = lambda r: (r["CA1"], r["CA2"], r["CA3"])
    parents = {group_key(r): r for r in controls}
    if len(parents) != len(controls):
        raise ValueError("Ambiguous control-account join")
    orphan_work = [r["CAWPID"] for r in work if group_key(r) not in parents]
    summary = {"source": data["source"], "project": program["PROGRAM"],
               "status_date": iso(program["STATUSDATE"]),
               "program_actual_finish": iso(program["AFD"]),
               "program_scheduled_finish": iso(program["SFD"]),
               "units": f'{program["C_SYMBOL"]} source monetary units; currency code not proven',
               "metrics": metrics({k: number(program, k) for k in MONEY}),
               "counts": {"streams": data["source"]["stream_count"],
                          "parsed_business_tables": len(tables),
                          "parsed_business_rows": sum(len(t["rows"]) for t in tables.values()),
                          "private_tables_excluded": len(data["excluded_tables"]),
                          "control_accounts": len(controls), "work_packages": len(work),
                          "timephase_rows": len(tables["PROGRAM_1/TPHASE"]["rows"]),
                          "history_rows": len(tables["PROGRAM_1/BASEHIST"]["rows"])},
               "reconciliation": {}, "control_accounts": [], "work_packages": [],
               "monthly_history": [], "timephase_classes": [], "findings": [],
               "inventory": data["inventory"]}
    summary["reconciliation"] = {
        "control_to_program": {k: total(controls)[k] - number(program, k) for k in MONEY},
        "work_to_program": {k: total(work)[k] - number(program, k) for k in MONEY},
        "unfiltered_totals": total(rows), "orphan_work_ids": orphan_work,
        "cost_ownership": "Actual costs and EAC are held at control-account level; leaf actuals are zero, not independently measured zero-cost work.",
    }
    for parent in controls:
        children = [r for r in work if group_key(r) == group_key(parent)]
        m = metrics({k: number(parent, k) for k in MONEY})
        summary["control_accounts"].append({
            "id": parent["CAWPID"], "wbs": parent["CA1"], "clin": parent["CA2"],
            "charge_number": parent["CA3"], "name": parent["DESCRIP"],
            "work_packages": len(children), **m,
            "leaf_budget_delta": total(children)["BAC"] - number(parent, "BAC"),
        })
    timing = Counter()
    discrepancies = []
    for row in work:
        planned, actual = date(row["PFD"]), date(row["AFD"])
        slip = (actual - planned).days if planned and actual else None
        bucket = "Unknown" if slip is None else "Earlier" if slip < 0 else "Same day" if slip == 0 else "Later"
        timing[bucket] += 1
        if actual and actual > date(program["AFD"]):
            discrepancies.append(row["WP"])
        summary["work_packages"].append({
            "id": row["CAWPID"], "activity_id": row["WP"], "wbs": row["CA1"],
            "clin": row["CA2"], "charge_number": row["CA3"], "name": row["DESCRIP"],
            "BAC": number(row, "BAC"), "PV": number(row, "BCWS"),
            "EV": number(row, "BCWP"), "source_leaf_AC": number(row, "ACWP"),
            "percent_complete": number(row, "PC_COMP"), "pmt_code": row["PMT"],
            "planned_start": iso(row["PSD"]), "planned_finish": iso(row["PFD"]),
            "actual_start": iso(row["ASD"]), "actual_finish": iso(row["AFD"]),
            "finish_delta_calendar_days": slip, "finish_comparison": bucket,
            "actual_cost_available_at_leaf": False,
        })
    summary["timing"] = {
        "finish_comparisons": dict(timing),
        "latest_leaf_actual_finish": max(r["actual_finish"] for r in summary["work_packages"] if r["actual_finish"]),
        "leaf_finishes_after_program_finish": len(discrepancies),
        "affected_activity_ids": discrepancies,
        "all_leaf_percent_complete_100": all(number(r, "PC_COMP") == 100 for r in work),
        "comparison_note": "Observed calendar-day differences against stored planned dates; not critical-path delay attribution or a working-calendar calculation.",
    }
    tp = tables["PROGRAM_1/TPHASE"]["rows"]
    classes = defaultdict(list)
    for row in tp:
        classes[row["CLASS"]].append(row)
    for name, group in sorted(classes.items()):
        costs = {field: sum((number(r, field) for r in group), D(0)) for field in COMPONENTS}
        summary["timephase_classes"].append({
            "class": name, "rows": len(group), "cost": sum(costs.values(), D(0)),
            "components": costs, "hours": sum((number(r, "HOURS") for r in group), D(0)),
            "first_date": iso(min(r["DF_DATE"] for r in group)),
            "last_date": iso(max(r["DF_DATE"] for r in group)),
            "unmatched_cawp_ids": sum(r["CAWPID"] not in ids for r in group),
        })
    class_totals = {r["class"]: r["cost"] for r in summary["timephase_classes"]}
    summary["reconciliation"]["timephase_to_program"] = {
        "budget_delta": class_totals["Budget"] - number(program, "BAC"),
        "earned_delta": class_totals["Earned"] - number(program, "BCWP"),
        "actual_only_delta": class_totals["Actual"] - number(program, "ACWP"),
        "actual_plus_estimated_delta": class_totals["Actual"] + class_totals["Est_Act"] - number(program, "ACWP"),
    }
    known_control = {r["CAWPID"] for r in controls}
    history = defaultdict(list)
    unmatched_history = 0
    for row in tables["PROGRAM_1/BASEHIST"]["rows"]:
        if row["CAWPID"] not in ids:
            unmatched_history += 1
        if row["CAWPID"] in known_control:
            history[row["HIST_DATE"]].append(row)
    for period, records in sorted(history.items()):
        summary["monthly_history"].append({
            "date": iso(period), "control_accounts_present": len(records),
            **metrics(total(records)),
        })
    summary["reconciliation"]["unmatched_history_ids"] = unmatched_history
    summary["findings"] = [
        {"severity": "high", "topic": "Do not double-count hierarchy", "fact": "Adding all CAWP rows doubles BAC, PV and EV. Financial headlines use program totals reconciled to 20 control accounts."},
        {"severity": "high", "topic": "Do not allocate actuals to activities without evidence", "fact": "Work-package ACWP and EAC are all zero while control accounts own actuals. Activity CPI and cost savings cannot be inferred from these leaf values."},
        {"severity": "high", "topic": "Resolve recorded completion-date conflict", "fact": f'{len(discrepancies)} work packages finish after the program actual-finish field; latest leaf finish is {summary["timing"]["latest_leaf_actual_finish"]}.'},
        {"severity": "high", "topic": "No defensible CPM or finish-date probability", "fact": "PROGRAM_1/LINK and MILESTN contain zero records. No predecessor/successor network or approved duration distributions are supplied. P50/P80 dates and critical-path attribution are unavailable."},
        {"severity": "medium", "topic": "Historical performance is not current site readiness", "fact": "All 685 leaf rows report 100% completion, but this is a historical September 2025 cost snapshot, not current safety, disposal, permit or regulatory-release evidence."},
        {"severity": "medium", "topic": "Retain estimated-actual adjustment", "fact": "Actual timephase alone is short by 0.003560 monetary units; including Est_Act reconciles to program ACWP exactly."},
        {"severity": "medium", "topic": "Do not treat historical forecasts as remaining scope", "fact": "ACT_ETC_Prev_Mth retains 1,553,957.12 while current ACT_ETC is zero; it is a historical forecast class, not additional incurred cost or approved new work."},
        {"severity": "medium", "topic": "Historical coverage varies", "fact": "Earlier monthly history includes fewer currently known control accounts. Coverage counts are retained and no missing historical account is silently fabricated."},
        {"severity": "medium", "topic": "Source authenticity is unverified", "fact": "SHA-256 proves the bytes used for this analysis, not authorship, a digital signature, approval or database provenance beyond the supplied metadata."},
    ]
    return summary


def encode(value):
    if isinstance(value, Decimal):
        return str(value)
    raise TypeError(type(value))


def write_csv(path, rows):
    rows = list(rows)
    if not rows:
        return
    columns = list(dict.fromkeys(k for row in rows for k in row))
    with Path(path).open("w", newline="", encoding="utf-8") as stream:
        writer = csv.DictWriter(stream, fieldnames=columns)
        writer.writeheader()
        for row in rows:
            safe = {}
            for key, value in row.items():
                if isinstance(value, (dict, list)):
                    value = json.dumps(value, default=encode)
                if isinstance(value, str) and value.startswith(("=", "+", "-", "@")):
                    # IDs and negative financial strings remain exact in JSON.
                    # Spreadsheet CSV uses a protective quote for formula safety.
                    value = "'" + value
                safe[key] = value
            writer.writerow(safe)


if __name__ == "__main__":
    import argparse
    parser = argparse.ArgumentParser()
    parser.add_argument("normalized")
    parser.add_argument("--output-dir", required=True)
    args = parser.parse_args()
    data = json.loads(Path(args.normalized).read_text())
    result = analyze(data)
    output = Path(args.output_dir)
    output.mkdir(parents=True, exist_ok=True)
    (output / "analysis.json").write_text(json.dumps(result, indent=2, default=encode))
    for key in ["control_accounts", "work_packages", "monthly_history", "timephase_classes", "inventory", "findings"]:
        write_csv(output / f"{key}.csv", result[key])
    fields = [{"table": table, **field} for table, schema in data["schemas"].items() for field in schema]
    write_csv(output / "data_dictionary.csv", fields)
    print(json.dumps({key: result[key] for key in ["metrics", "counts", "timing", "reconciliation"]}, default=encode, indent=2))
