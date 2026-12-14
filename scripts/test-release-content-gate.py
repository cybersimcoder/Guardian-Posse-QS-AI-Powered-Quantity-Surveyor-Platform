import importlib.util
import io
import pathlib
import tarfile
import tempfile
import unittest
import zipfile
import gzip
import json
import struct

spec = importlib.util.spec_from_file_location("gate", pathlib.Path(__file__).with_name("release-content-gate.py"))
gate = importlib.util.module_from_spec(spec)
spec.loader.exec_module(gate)


class ContentGateTests(unittest.TestCase):
    def blocked(self, name, data):
        with self.assertRaises(ValueError):
            gate.Gate().inspect(name, data)

    def test_mixed_case_and_renamed_bytes(self):
        self.blocked("retained/DARPA/proposal.md", b"fixture")
        self.blocked("retained/a/NeUrPaC-report.pdf", b"fixture")
        self.blocked("renamed.txt", b"fixture nEuRpAc")
        self.blocked("renamed.doc", "NeurPac".encode("utf-16le"))
        gate.Gate().inspect("nucleus.txt", b"Nucleus compression and PCM governance")

    def test_clean_source_archives_may_contain_only_the_exact_maintained_policy_tool(self):
        name = "scripts/release-content-gate.py"
        data = pathlib.Path(gate.__file__).read_bytes()
        for modified in (False, True):
            payload = data + b"\nNeurPac" if modified else data
            zipbuf, tarbuf = io.BytesIO(), io.BytesIO()
            with zipfile.ZipFile(zipbuf, "w", compression=zipfile.ZIP_STORED) as archive:
                archive.writestr(name, payload)
            with tarfile.open(fileobj=tarbuf, mode="w") as archive:
                item = tarfile.TarInfo(name)
                item.size = len(payload)
                archive.addfile(item, io.BytesIO(payload))
            for filename, buf in [("source.zip", zipbuf), ("source.tar", tarbuf)]:
                if modified:
                    self.blocked(filename, buf.getvalue())
                else:
                    gate.Gate().inspect(filename, buf.getvalue())

    def test_nested_archive_entries_and_bytes(self):
        for name, data in [("DARPA/proposal.md", b"fixture"), ("clean.txt", b"NeurPac")]:
            buf = io.BytesIO()
            with zipfile.ZipFile(buf, "w", zipfile.ZIP_DEFLATED) as z:
                z.writestr(name, data)
            outer = io.BytesIO()
            with tarfile.open(fileobj=outer, mode="w:gz") as t:
                entry = tarfile.TarInfo("nested.zip")
                entry.size = len(buf.getvalue())
                t.addfile(entry, io.BytesIO(buf.getvalue()))
            self.blocked("delivery.tgz", outer.getvalue())
        self.blocked("renamed.gz", gzip.compress(b"NeurPac"))

    def test_policy_copies_cannot_hide_in_retained_sources(self):
        policy = pathlib.Path(gate.__file__).with_name("check-atombeam-brand.sh").read_bytes()
        gate.Gate().inspect("scripts/check-atombeam-brand.sh", policy)
        self.blocked("scripts/check-atombeam-brand.sh", policy + b"\nNeurPac document")
        self.blocked("retained/scripts/check-atombeam-brand.sh", b"NeurPac")
        self.blocked("unrelated.ts", b"/neurpac/field/receipt")
        gate.Gate().inspect("artifacts/api-server/src/routes/nucleus-field.ts",
                            b'router.post("/neurpac/field/receipt", receipt);')
        self.blocked("artifacts/api-server/src/routes/nucleus-field.ts", b"NeurPac product")
        gate.Gate().inspect("chunk-ABCDEF.mjs",
                            b'/(?:nucleus|neurpac)/;router.post("/neurpac/field/receipt", handler)')
        self.blocked("chunk-ABCDEF.mjs", b"NeurPac product")

    def test_symlink_missing_input_and_corrupt_container(self):
        with tempfile.TemporaryDirectory() as d:
            pathlib.Path(d, "link").symlink_to("/etc/hosts")
            with self.assertRaises(ValueError):
                gate.Gate().scan(d)
        with self.assertRaises(ValueError):
            gate.Gate().scan("/no-such-release-content-input")
        self.blocked("broken.zip", b"not a zip")
        self.blocked("broken.pdf", b"not a pdf")

    def test_asar_member_inspection(self):
        for name, content in [("good.txt", b"Nucleus"), ("retired.txt", b"NeurPac")]:
            header = json.dumps({"files": {name: {"offset": "0", "size": len(content)}}}).encode()
            data = struct.pack("<4I", 4, len(header) + 8, len(header) + 4, len(header)) + header + content
            if name == "good.txt":
                gate.Gate().inspect("app.asar", data)
            else:
                self.blocked("app.asar", data)

    def test_selected_source_is_checked_before_copy(self):
        with tempfile.TemporaryDirectory() as d:
            path = pathlib.Path(d, "test.txt")
            path.write_bytes(b"Nucleus")
            with self.assertRaises(ValueError):
                gate.Gate().selected_source(d, [{"path": "test.txt", "sha256": "wrong"}])

    def test_internal_dependency_links_preserve_delivery_but_external_links_fail(self):
        with tempfile.TemporaryDirectory() as d:
            pathlib.Path(d, "target.txt").write_bytes(b"Nucleus")
            pathlib.Path(d, "alias").symlink_to("target.txt")
            gate.Gate().scan(d)
        for target, blocked in [("target.txt", False), ("../../outside", True)]:
            buf = io.BytesIO()
            with tarfile.open(fileobj=buf, mode="w") as archive:
                item = tarfile.TarInfo("target.txt")
                item.size = 7
                archive.addfile(item, io.BytesIO(b"Nucleus"))
                link = tarfile.TarInfo("alias")
                link.type, link.linkname = tarfile.SYMTYPE, target
                archive.addfile(link)
            if blocked:
                self.blocked("delivery.tar", buf.getvalue())
            else:
                gate.Gate().inspect("delivery.tar", buf.getvalue())

    def test_diagnostics_do_not_disclose_contents(self):
        import subprocess
        with tempfile.TemporaryDirectory() as d:
            path = pathlib.Path(d, "safe.txt")
            path.write_bytes(b"NeurPac PRIVATE_FIXTURE_CONTENT")
            result = subprocess.run(["python3", str(pathlib.Path(gate.__file__)), str(path)],
                                    capture_output=True)
            self.assertEqual(result.returncode, 1)
            self.assertNotIn(b"PRIVATE_FIXTURE_CONTENT", result.stderr)
            self.assertNotIn(b"safe.txt", result.stderr)

    def test_pdf_fallback_when_pdftotext_missing_is_fail_closed(self):
        import unittest.mock as mock
        import zlib

        def make_flate_pdf(stream_bytes, extra_header=b""):
            compressed = zlib.compress(stream_bytes)
            return (
                b"%PDF-1.4\n1 0 obj\n<< /Filter /FlateDecode " + extra_header +
                b"/Length " + str(len(compressed)).encode() + b" >>\nstream\n" +
                compressed + b"\nendstream\nendobj\n%%EOF\n"
            )

        with mock.patch.object(gate.subprocess, "run", side_effect=FileNotFoundError):
            gate.Gate().inspect("clean.pdf", make_flate_pdf(b"BT (Nucleus CMMC mapping) Tj ET"))
            self.blocked("retired.pdf", make_flate_pdf(b"BT (NeurPac architecture) Tj ET"))
            self.blocked("encrypted.pdf", make_flate_pdf(b"BT (Nucleus) Tj ET", b"/Encrypt 2 0 R "))
            self.blocked("unsupported.pdf", b"%PDF-1.4\n<< /Filter /LZWDecode >>\nstream\nabc\nendstream\n%%EOF\n")
            self.blocked("corrupt.pdf", b"%PDF-1.4\n<< /Filter /FlateDecode >>\nstream\nnot-zlib\nendstream\n%%EOF\n")


if __name__ == "__main__":
    unittest.main()
