"""Streaming classic-PCAP framing, immutable segments and interrupted-file custody."""
import hashlib
import os
from pathlib import Path
import struct
import time

from policy import atomic_json, fsync_dir, safe_dir

MAGIC = {b"\xd4\xc3\xb2\xa1": "<", b"\xa1\xb2\xc3\xd4": ">",
         b"\x4d\x3c\xb2\xa1": "<", b"\xa1\xb2\x3c\x4d": ">"}


class Writer:
    def __init__(self, directory, binding, segment_bytes=16 * 1024 * 1024, segment_seconds=60):
        safe_dir(directory)
        self.directory, self.binding = directory, binding
        self.byte_limit, self.time_limit = segment_bytes, segment_seconds
        self.buffer, self.header = b"", None
        self.stream = self.hash = None
        self.sequence = self.closed = self.packets = self.bytes = 0
        self.started = time.monotonic()
        self.snaplen = None
        self.last_receipt = None

    def open(self):
        self.sequence += 1
        self.partial = self.directory / f"segment-{self.sequence:08d}.pcap.partial"
        fd = os.open(self.partial, os.O_WRONLY | os.O_CREAT | os.O_EXCL | os.O_NOFOLLOW, 0o600)
        self.stream = os.fdopen(fd, "wb")
        self.hash = hashlib.sha256()
        self.stream.write(self.header)
        self.hash.update(self.header)
        self.bytes, self.packets, self.started = len(self.header), 0, time.monotonic()

    def feed(self, value):
        self.buffer += value
        if self.header is None:
            if len(self.buffer) < 24:
                return
            self.header, self.buffer = self.buffer[:24], self.buffer[24:]
            if self.header[:4] not in MAGIC:
                raise ValueError("UNSUPPORTED_PCAP")
            self.endian = MAGIC[self.header[:4]]
            major, minor, _, _, self.snaplen, _ = struct.unpack(self.endian + "HHIIII", self.header[4:])
            if (major, minor) != (2, 4) or self.snaplen != 256:
                raise ValueError("UNEXPECTED_PCAP_HEADER")
            self.open()
        while len(self.buffer) >= 16:
            _, _, captured, original = struct.unpack(self.endian + "IIII", self.buffer[:16])
            if captured > self.snaplen or captured > original:
                raise ValueError("INVALID_PCAP_RECORD")
            size = 16 + captured
            if len(self.buffer) < size:
                break
            if self.stream and (self.bytes + size > self.byte_limit or
                                time.monotonic() - self.started >= self.time_limit):
                self.finish("ROTATED")
            if self.stream is None:
                self.open()
            record, self.buffer = self.buffer[:size], self.buffer[size:]
            self.stream.write(record)
            self.hash.update(record)
            self.bytes += size
            self.packets += 1
        if len(self.buffer) > 272:
            raise ValueError("PCAP_FRAME_BUFFER_LIMIT")

    def tick(self):
        if self.stream and time.monotonic() - self.started >= self.time_limit:
            self.finish("ROTATED")

    def finish(self, outcome):
        if not self.stream:
            return
        self.stream.flush()
        os.fsync(self.stream.fileno())
        self.stream.close()
        self.stream = None
        final = self.partial.with_suffix("")
        # link() cannot replace existing evidence; crash at either step preserves bytes.
        os.link(self.partial, final, follow_symlinks=False)
        os.unlink(self.partial)
        fsync_dir(self.directory)
        receipt = {**self.binding, "file": final.name, "bytes": self.bytes,
                   "packets": self.packets, "sha256": self.hash.hexdigest(),
                   "outcome": outcome, "closedAt": time.time(),
                   "integrity": "unsigned-local-checksum-not-device-attestation"}
        atomic_json(final.with_suffix(".json"), receipt)
        self.closed += 1
        self.last_receipt = receipt

    def stop(self, outcome):
        self.finish(outcome)
        if self.buffer:
            path = self.directory / "stream-tail.partial"
            with path.open("xb") as stream:
                os.chmod(path, 0o600)
                stream.write(self.buffer)
                stream.flush()
                os.fsync(stream.fileno())
            atomic_json(self.directory / "stream-tail.json",
                        {**self.binding, "outcome": "INCOMPLETE_STREAM_TAIL", "bytes": len(self.buffer)})
        fsync_dir(self.directory)


def interrupted(root):
    """Inventory only: never delete, truncate or promote crash remnants."""
    result = []
    for path in root.glob("engagements/*/*/*/*.partial"):
        if path.is_symlink():
            continue
        result.append(str(path.relative_to(root)))
        if len(result) > 100:
            break
    return {"files": result[:100], "truncated": len(result) > 100}
