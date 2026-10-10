"""Inspect Cobra BKCP tables without executing SQL or restoring a database.

Schema streams describe fields; gzip table streams contain a column count,
column names and complete rows of .NET BinaryWriter length-prefixed UTF-8
strings. Values remain strings so financial decimal precision is preserved.
"""
import gzip
import hashlib
import io
import json
from pathlib import Path
import struct
from cfb import CompoundFile

MAX_TABLE = 64 * 1024 * 1024
PRIVATE_TABLES = {"ACL", "SETTING", "APPMAPSC", "APPMAPTG", "LINK"}


class Reader:
    def __init__(self, data):
        self.data, self.offset = data, 0

    def take(self, count):
        if count < 0 or self.offset + count > len(self.data):
            raise ValueError("Truncated binary value")
        value = self.data[self.offset:self.offset + count]
        self.offset += count
        return value

    def integer(self):
        return struct.unpack("<i", self.take(4))[0]

    def string(self):
        length = 0
        for shift in range(0, 35, 7):
            byte = self.take(1)[0]
            length |= (byte & 127) << shift
            if not byte & 128:
                if length > MAX_TABLE:
                    raise ValueError("String exceeds inspection limit")
                return self.take(length).decode("utf-8")
        raise ValueError("Invalid 7-bit string length")


def schema(data):
    reader = Reader(data)
    count = reader.integer()
    if not 0 <= count <= 512:
        raise ValueError("Invalid schema field count")
    fields = []
    for _ in range(count):
        name, kind, native_kind = reader.string(), reader.string(), reader.string()
        width, scale, flags = reader.integer(), reader.integer(), reader.integer()
        alias = reader.string()
        fields.append(dict(name=name, kind=kind, native_kind=native_kind,
                           width=width, scale=scale, flags=flags, alias=alias))
    if reader.offset != len(data):
        raise ValueError("Unconsumed schema bytes")
    return fields


def table(data, fields):
    if not data.startswith(b"\x1f\x8b"):
        raise ValueError("Expected gzip table stream")
    with gzip.GzipFile(fileobj=io.BytesIO(data)) as compressed:
        raw = compressed.read(MAX_TABLE + 1)
    if len(raw) > MAX_TABLE:
        raise ValueError("Decompressed table exceeds inspection limit")
    reader = Reader(raw)
    count = reader.integer()
    if not 0 < count <= 512:
        raise ValueError("Invalid table column count")
    columns = [reader.string() for _ in range(count)]
    allowed = {field["name"] for field in fields}
    if len(set(columns)) != count or not set(columns).issubset(allowed):
        raise ValueError("Duplicate or undescribed table columns")
    rows = []
    while reader.offset < len(raw):
        rows.append(dict(zip(columns, [reader.string() for _ in range(count)])))
        if len(rows) > 1_000_000:
            raise ValueError("Table exceeds row limit")
    return columns, rows, hashlib.sha256(raw).hexdigest()


def inspect_backup(source):
    source = Path(source)
    compound = CompoundFile(source)
    schemas = {name.removeprefix("Schema/"): schema(compound.read(name))
               for name in compound.streams if name.startswith("Schema/") and name.count("/") == 1
               and name.rsplit("/", 1)[-1] not in {"DIR", "Directory", "@Directory"}}
    info = Reader(compound.read("SourceInfo"))
    backup_created = info.string()
    source_info = json.loads(info.string())
    if info.offset != len(info.data):
        raise ValueError("Unconsumed source metadata")
    result = {"source": {"filename": source.name, "sha256": hashlib.sha256(compound.data).hexdigest(),
                         "size_bytes": len(compound.data), "backup_created": backup_created,
                         "metadata": source_info, "stream_count": len(compound.streams)},
              "schemas": schemas, "tables": {}, "inventory": [], "excluded_tables": []}
    for name, entry in compound.streams.items():
        if name.startswith("Schema/") or "/" not in name:
            continue
        kind = name.rsplit("/", 1)[-1]
        if kind not in schemas:
            result["inventory"].append({"stream": name, "bytes": entry["size"], "status": "metadata_stream"})
            continue
        columns, rows, digest = table(compound.read(name), schemas[kind])
        item = {"stream": name, "bytes": entry["size"], "rows": len(rows),
                "columns": columns, "decoded_sha256": digest}
        if kind in PRIVATE_TABLES:
            item["status"] = "private_configuration_excluded"
            result["excluded_tables"].append(name)
        else:
            item["status"] = "parsed"
            result["tables"][name] = {"columns": columns, "rows": rows}
        result["inventory"].append(item)
    return result


if __name__ == "__main__":
    import argparse
    parser = argparse.ArgumentParser()
    parser.add_argument("source")
    parser.add_argument("--output", required=True)
    args = parser.parse_args()
    result = inspect_backup(args.source)
    output = Path(args.output)
    output.parent.mkdir(parents=True, exist_ok=True)
    output.write_text(json.dumps(result, indent=2), encoding="utf-8")
    print(json.dumps({"source": result["source"], "tables": len(result["tables"]),
                      "business_rows": sum(len(t["rows"]) for t in result["tables"].values()),
                      "private_tables_excluded": len(result["excluded_tables"])}, indent=2))
