"""Parser rejection and source-specific reconciliation regressions."""
import gzip
import hashlib
import json
from pathlib import Path
import struct
import tempfile
import unittest
from unittest.mock import patch

from analyze import D, analyze, metrics, number
from cfb import CompoundFile, END, FREE
import cobra
from cobra import Reader, schema, table

SOURCE = Path("attached_assets/X326DEMO_202509_1791293545258.bkcp")
SUMMARY = Path(".agents/outputs/fpe-x326/delivery/analysis.json")
NORMALIZED = Path(".agents/outputs/fpe-x326/normalized.json")


def string(value):
    value = value.encode()
    n, prefix = len(value), []
    while n >= 128:
        prefix.append((n & 127) | 128)
        n >>= 7
    return bytes(prefix + [n]) + value


def packed(columns, cells):
    return gzip.compress(struct.pack("<i", len(columns)) +
                         b"".join(string(x) for x in columns + cells))


class ReaderTests(unittest.TestCase):
    def test_long_utf8_string(self):
        value = "demolition α" * 20
        self.assertEqual(Reader(string(value)).string(), value)

    def test_truncated_string(self):
        with self.assertRaises(ValueError):
            Reader(b"\x02a").string()

    def test_invalid_length_prefix(self):
        with self.assertRaises(ValueError):
            Reader(b"\x80" * 5).string()

    def test_missing_integer(self):
        with self.assertRaises(ValueError):
            Reader(b"\0").integer()

    def test_string_bound(self):
        with patch.object(cobra, "MAX_TABLE", 2):
            with self.assertRaises(ValueError):
                Reader(string("three")).string()

    def test_schema_preserves_types_and_alias(self):
        raw = struct.pack("<i", 1) + string("BAC") + string("NUME") + string("DECIMAL")
        raw += struct.pack("<iii", 19, 6, 0) + string("Budget")
        field = schema(raw)[0]
        self.assertEqual((field["name"], field["scale"], field["alias"]), ("BAC", 6, "Budget"))

    def test_schema_rejects_extra_bytes(self):
        with self.assertRaises(ValueError):
            schema(struct.pack("<i", 0) + b"x")

    def test_decimal_text_not_converted_to_float(self):
        cols, rows, digest = table(packed(["BAC"], ["126138589.553404"]), [{"name": "BAC"}])
        self.assertEqual(rows[0]["BAC"], "126138589.553404")
        self.assertEqual(len(digest), 64)

    def test_truncated_row(self):
        with self.assertRaises(ValueError):
            table(packed(["BAC", "EV"], ["1"]), [{"name": "BAC"}, {"name": "EV"}])

    def test_duplicate_columns(self):
        with self.assertRaises(ValueError):
            table(packed(["BAC", "BAC"], []), [{"name": "BAC"}])

    def test_unknown_columns(self):
        with self.assertRaises(ValueError):
            table(packed(["EV"], []), [{"name": "BAC"}])

    def test_not_gzip(self):
        with self.assertRaises(ValueError):
            table(b"plain", [{"name": "BAC"}])

    def test_gzip_size_bound(self):
        with patch.object(cobra, "MAX_TABLE", 8):
            with self.assertRaises(ValueError):
                table(packed(["BAC"], ["1" * 100]), [{"name": "BAC"}])

    def test_empty_table_keeps_columns(self):
        self.assertEqual(table(packed(["BAC"], []), [{"name": "BAC"}])[1], [])


class CompoundTests(unittest.TestCase):
    def fake(self):
        obj = CompoundFile.__new__(CompoundFile)
        obj.sector_size, obj.mini_size = 512, 64
        obj.data = b"\0" * 1024
        obj.mini = b"\0" * 64
        return obj

    def test_rejects_truncated_header(self):
        with tempfile.NamedTemporaryFile() as f:
            f.write(b"short"); f.flush()
            with self.assertRaises(ValueError):
                CompoundFile(f.name)

    def test_rejects_chain_cycle(self):
        with self.assertRaises(ValueError):
            self.fake().chain(0, [0])

    def test_rejects_chain_out_of_bounds(self):
        with self.assertRaises(ValueError):
            self.fake().chain(1, [END])

    def test_rejects_sector_outside_file(self):
        with self.assertRaises(ValueError):
            self.fake().sector(1)

    def test_rejects_mini_sector_outside_root(self):
        with self.assertRaises(ValueError):
            self.fake().chain(1, [END, END], mini=True)

    def test_ends_empty_chain(self):
        self.assertEqual(self.fake().chain(END, []), b"")

    def test_real_compound_directory(self):
        source = CompoundFile(SOURCE)
        self.assertEqual(len(source.streams), 278)
        self.assertIn("PROGRAM_1/CAWP", source.streams)
        self.assertTrue(source.read("PROGRAM_1/CAWP").startswith(b"\x1f\x8b"))


class FinanceTests(unittest.TestCase):
    def test_undefined_ratios_are_not_synthetic_one(self):
        result = metrics({k: D(0) for k in ["BAC", "BCWS", "BCWP", "ACWP", "EAC"]})
        self.assertIsNone(result["CPI"])
        self.assertIsNone(result["SPI"])

    def test_rejects_nonfinite_and_missing_numbers(self):
        for value in ["", "NaN", "Infinity"]:
            with self.subTest(value=value):
                with self.assertRaises(ValueError):
                    number({"BAC": value}, "BAC")

    def test_source_checksum_unchanged(self):
        self.assertEqual(hashlib.sha256(SOURCE.read_bytes()).hexdigest(),
                         "4991f7abafc36353bc97daed20f91521562309e1a83de52bb40bacc79074fcbf")

    def test_case_reconciles_without_double_counting(self):
        result = json.loads(SUMMARY.read_text())
        self.assertEqual(result["counts"]["work_packages"], 685)
        self.assertEqual(result["counts"]["control_accounts"], 20)
        self.assertTrue(all(D(x) == 0 for x in result["reconciliation"]["control_to_program"].values()))
        self.assertEqual(D(result["reconciliation"]["unfiltered_totals"]["BAC"]), 2 * D(result["metrics"]["BAC"]))
        self.assertEqual(D(result["reconciliation"]["timephase_to_program"]["actual_plus_estimated_delta"]), D(0))
        self.assertTrue(all(D(r["leaf_budget_delta"]) == 0 for r in result["control_accounts"]))
        self.assertEqual(result["reconciliation"]["orphan_work_ids"], [])

    def test_case_retains_missingness_and_finish_conflict(self):
        result = json.loads(SUMMARY.read_text())
        self.assertEqual(result["reconciliation"]["unmatched_history_ids"], 4738)
        self.assertEqual(result["timing"]["leaf_finishes_after_program_finish"], 1)
        self.assertEqual(sum(result["timing"]["finish_comparisons"].values()), 685)
        self.assertTrue(all(not r["actual_cost_available_at_leaf"] for r in result["work_packages"]))

    def test_analysis_rejects_duplicate_source_identity(self):
        # Deliberately minimal source: the identity gate occurs before aggregation.
        row = {"CAWPID": "1", "WP": ""}
        data = {"tables": {"PROGRAM_1/PROGRAM": {"rows": [{}]},
                           "PROGRAM_1/CAWP": {"rows": [row, row]}}}
        with self.assertRaisesRegex(ValueError, "Duplicate CAWP"):
            analyze(data)


if __name__ == "__main__":
    unittest.main()
