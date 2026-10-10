"""Bounded, read-only Compound File Binary reader for uploaded project backups."""
from pathlib import Path
import struct

END = 0xFFFFFFFE
FREE = 0xFFFFFFFF
LIMIT = 512 * 1024 * 1024


class CompoundFile:
    def __init__(self, path):
        path = Path(path)
        if path.stat().st_size > LIMIT:
            raise ValueError("Compound file exceeds inspection limit")
        self.data = path.read_bytes()
        if len(self.data) < 512:
            raise ValueError("Truncated Compound File Binary header")
        if self.data[:8] != bytes.fromhex("d0cf11e0a1b11ae1"):
            raise ValueError("Not a Compound File Binary document")
        if self.data[28:30] != b"\xfe\xff":
            raise ValueError("Unsupported byte order")
        self.sector_size = 1 << self.u16(self.data, 30)
        if self.sector_size not in (512, 4096):
            raise ValueError("Unsupported sector size")
        self.mini_size = 1 << self.u16(self.data, 32)
        if self.mini_size != 64:
            raise ValueError("Unsupported mini sector size")
        difat = list(struct.unpack_from("<109I", self.data, 76))
        next_sector = self.u32(self.data, 68)
        seen = set()
        for _ in range(self.u32(self.data, 72)):
            if next_sector in seen:
                raise ValueError("Cyclic DIFAT")
            seen.add(next_sector)
            entries = struct.unpack("<" + "I" * (self.sector_size // 4), self.sector(next_sector))
            difat.extend(entries[:-1])
            next_sector = entries[-1]
        indices = [i for i in difat if i < 0xFFFFFFFA]
        if len(indices) != self.u32(self.data, 44):
            raise ValueError("FAT count mismatch")
        self.fat = []
        for index in indices:
            self.fat.extend(struct.unpack("<" + "I" * (self.sector_size // 4), self.sector(index)))
        directory = self.chain(self.u32(self.data, 48), self.fat)
        self.entries = []
        for offset in range(0, len(directory), 128):
            entry = directory[offset:offset + 128]
            length = self.u16(entry, 64)
            if length > 64 or length % 2:
                raise ValueError("Invalid directory name")
            self.entries.append({
                "name": entry[:max(0, length - 2)].decode("utf-16le"),
                "type": entry[66],
                "left": self.u32(entry, 68), "right": self.u32(entry, 72),
                "child": self.u32(entry, 76), "start": self.u32(entry, 116),
                "size": struct.unpack_from("<Q", entry, 120)[0],
            })
        root = self.entries[0]
        if root["type"] != 5:
            raise ValueError("Missing root storage")
        self.mini = self.chain(root["start"], self.fat)[:root["size"]]
        mini_fat = self.chain(self.u32(self.data, 60), self.fat)
        self.mini_fat = list(struct.unpack("<" + "I" * (len(mini_fat) // 4), mini_fat))
        self.streams = {}
        self.walk(root["child"], "", set(), 0)

    @staticmethod
    def u16(data, offset):
        return struct.unpack_from("<H", data, offset)[0]

    @staticmethod
    def u32(data, offset):
        return struct.unpack_from("<I", data, offset)[0]

    def sector(self, index):
        start = (index + 1) * self.sector_size
        end = start + self.sector_size
        if index >= 0xFFFFFFFA or end > len(self.data):
            raise ValueError("Sector outside file")
        return self.data[start:end]

    def chain(self, index, table, mini=False):
        seen, output, size = set(), [], 0
        while index < 0xFFFFFFFA:
            if index in seen or index >= len(table):
                raise ValueError("Cyclic or out-of-bounds sector chain")
            seen.add(index)
            if mini:
                start = index * self.mini_size
                chunk = self.mini[start:start + self.mini_size]
                if len(chunk) != self.mini_size:
                    raise ValueError("Mini sector outside root stream")
            else:
                chunk = self.sector(index)
            size += len(chunk)
            if size > LIMIT:
                raise ValueError("Stream exceeds inspection limit")
            output.append(chunk)
            index = table[index]
        if index not in (END, FREE):
            raise ValueError("Invalid chain termination")
        return b"".join(output)

    def walk(self, index, prefix, seen, depth):
        if index == FREE:
            return
        if depth > 100 or index in seen or index >= len(self.entries):
            raise ValueError("Invalid directory tree")
        seen.add(index)
        entry = self.entries[index]
        self.walk(entry["left"], prefix, seen, depth + 1)
        name = prefix + entry["name"]
        if entry["type"] == 1:
            self.walk(entry["child"], name + "/", seen, depth + 1)
        elif entry["type"] == 2:
            if name in self.streams:
                raise ValueError("Duplicate stream name")
            self.streams[name] = entry
        else:
            raise ValueError("Unexpected directory entry")
        self.walk(entry["right"], prefix, seen, depth + 1)

    def read(self, name):
        entry = self.streams[name]
        result = self.chain(entry["start"], self.mini_fat if entry["size"] < 4096 else self.fat,
                            mini=entry["size"] < 4096)
        if entry["size"] > len(result):
            raise ValueError("Truncated stream")
        return result[:entry["size"]]
