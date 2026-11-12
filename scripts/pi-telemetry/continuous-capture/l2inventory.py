#!/usr/bin/env python3
"""Offline, scope-filtered equipment inventory; no capture or network operations."""
import argparse
from collections import Counter
import hashlib
import json
import os
from pathlib import Path
import stat
import sys

sys.path.insert(0, str(Path(__file__).resolve().parent))
from l2frames import decode, records, unicast
from l2scope import admits, timestamp, validate_scope

MAX_PACKETS, MAX_ASSETS, MAX_LINKS = 1_000_000, 2000, 10000


def private_open(path, maximum):
    path = Path(path)
    if not path.is_absolute() or path.resolve() != path:
        raise ValueError("CANONICAL_PRIVATE_INPUT_PATH_REQUIRED")
    fd = os.open(path, os.O_RDONLY | os.O_NOFOLLOW | os.O_NONBLOCK)
    stream = os.fdopen(fd, "rb")
    info = os.fstat(fd)
    if (not stat.S_ISREG(info.st_mode) or info.st_uid != os.getuid() or
            info.st_mode & 0o077 or info.st_size > maximum):
        stream.close()
        raise ValueError("PRIVATE_OPERATOR_OWNED_BOUNDED_INPUT_REQUIRED")
    return stream


def read_scope(path):
    with private_open(path, 65536) as stream:
        data = stream.read(65537)
    if len(data) > 65536:
        raise ValueError("OVERSIZED_SCOPE")
    return validate_scope(json.loads(data))


class HashedReader:
    def __init__(self, stream):
        self.stream, self.hash, self.size = stream, hashlib.sha256(), 0

    def read(self, size):
        value = self.stream.read(size)
        self.size += len(value)
        if self.size > 2 * 1024 ** 3:
            raise ValueError("CAPTURE_BYTE_LIMIT_REACHED")
        self.hash.update(value)
        return value


def analyze(scope, captures, receipts=None):
    validate_scope(scope)
    if not 1 <= len(captures) <= 16 or len(set(map(str, captures))) != len(captures):
        raise ValueError("ONE_TO_SIXTEEN_DISTINCT_CAPTURES_REQUIRED")
    start, end = timestamp(scope["validFrom"]), timestamp(scope["validUntil"])
    assets, links, sources, hashes, counts = {}, {}, [], set(), Counter()
    gaps = Counter()

    def asset(mac, vlans, seen, source):
        key = "/".join(map(str, vlans)) + ":" + mac
        if key not in assets:
            if len(assets) == MAX_ASSETS:
                raise ValueError("ASSET_LIMIT_REACHED_SPLIT_APPROVED_ANALYSIS")
            assets[key] = {"id": key, "mac": mac, "vlans": vlans, "sourceObserved": False,
                           "firstSeen": seen, "lastSeen": seen, "frames": 0,
                           "ipObservations": [], "observedProtocols": [], "portHints": [],
                           "advertisedIdentity": [], "role": "UNCLASSIFIED",
                           "manufacturer": "NOT_CONFIRMED", "physicalPort": "NOT_ESTABLISHED"}
        row = assets[key]
        row["sourceObserved"] |= source
        row["firstSeen"], row["lastSeen"] = min(row["firstSeen"], seen), max(row["lastSeen"], seen)
        row["frames"] += 1
        return row

    for index, capture in enumerate(captures):
        stats = {}
        with private_open(capture, 2 * 1024 ** 3) as stream:
            before = os.fstat(stream.fileno())
            reader = HashedReader(stream)
            for seen, data, truncated in records(reader, stats):
                counts["recordsRead"] += 1
                if counts["recordsRead"] > MAX_PACKETS:
                    raise ValueError("PACKET_LIMIT_REACHED_SPLIT_APPROVED_ANALYSIS")
                if not start <= seen < end:
                    counts["outsideWindow"] += 1
                    continue
                try:
                    frame = decode(data)
                except ValueError:
                    counts["undecodableFrames"] += 1
                    continue
                if not admits(scope, frame["vlans"]):
                    counts["outsideVlanScope"] += 1
                    continue
                counts["framesInScope"] += 1
                counts["truncatedFramesInScope"] += int(truncated)
                if not frame["observedProtocols"]:
                    gaps["framesWithoutSupportedProtocolDecode"] += 1
                if not unicast(frame["source"]):
                    gaps["invalidSourceMacFrames"] += 1
                    continue
                source = asset(frame["source"], frame["vlans"], seen, True)
                for field in ("ipObservations", "observedProtocols", "portHints", "advertisedIdentity"):
                    values = (frame["sourceIpClaims"] if field == "ipObservations" else
                              [frame["advertisedIdentity"]] if field == "advertisedIdentity" and frame["advertisedIdentity"] else
                              [] if field == "advertisedIdentity" else frame[field])
                    for value in values:
                        if value not in source[field]:
                            if len(source[field]) == 32:
                                gaps["assetObservationListsCappedAt32"] += 1
                            else:
                                source[field].append(value)
                if unicast(frame["destination"]):
                    dest = asset(frame["destination"], frame["vlans"], seen, False)
                    key = (source["id"], dest["id"])
                    if key not in links:
                        if len(links) == MAX_LINKS:
                            raise ValueError("LINK_LIMIT_REACHED_SPLIT_APPROVED_ANALYSIS")
                        links[key] = {"source": key[0], "destination": key[1], "frames": 0,
                                      "relationship": "OBSERVED_ETHERNET_COMMUNICATION_NOT_PHYSICAL_CABLE"}
                    links[key]["frames"] += 1
                else:
                    counts["multicastOrBroadcastFrames"] += 1
            after = os.fstat(stream.fileno())
            if (before.st_size, before.st_mtime_ns, before.st_ctime_ns) != (
                    after.st_size, after.st_mtime_ns, after.st_ctime_ns):
                raise ValueError("CAPTURE_CHANGED_DURING_ANALYSIS")
            digest = reader.hash.hexdigest()
            if digest in hashes:
                raise ValueError("DUPLICATE_CAPTURE_CONTENT")
            hashes.add(digest)
            sources.append({"file": Path(capture).name, "sha256": digest, "bytes": reader.size,
                            **stats, "custody": (receipts or {}).get(str(capture), "IMPORTED_UNVERIFIED")})
    return {
        "schema": "gp.passive-l2-inventory.v1", "scope": scope,
        "scopeSha256": hashlib.sha256(json.dumps(scope, sort_keys=True, separators=(",", ":")).encode()).hexdigest(),
        "mode": "PASSIVE_ANALYSIS_ONLY", "activeEnrichment": "DISABLED",
        "scopeAuthority": "OPERATOR_SUPPLIED_REFERENCE_NOT_INDEPENDENTLY_VERIFIED",
        "assets": sorted(assets.values(), key=lambda x: x["id"]),
        "links": sorted(links.values(), key=lambda x: (x["source"], x["destination"])),
        "sources": sources, "counts": dict(counts), "decoderGaps": dict(gaps),
        "coverage": {
            "completeInventory": False, "physicalTopologyEstablished": False,
            "capturePointIndependentlyVerified": False, "zeroTransmitVerified": False,
            "kernelDrops": "UNKNOWN_FROM_PCAP_ALONE",
            "limitations": [
                "Silent devices, unmirrored ports/VLANs and lost packets may be absent.",
                "Destination-only MACs are not proof that equipment replied.",
                "IP source/MAC associations may be routed, proxied or spoofed; not address ownership.",
                "LLDP/industrial identities are observed advertisements, not authenticated asset identity.",
                "Port hints are not confirmed protocols, device roles, models or vulnerabilities.",
                "No TCP reassembly or IPv6 extension-chain decoding; incomplete payloads limit identity extraction.",
                "Overlapping captures can repeat frames; counts are observations, not unique traffic totals.",
                "No vendor/OUI lookup, active discovery, physical-port polling or raw upload occurred.",
            ],
        },
    }


def main(argv=None):
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--scope", required=True)
    parser.add_argument("--pcap", action="append", required=True)
    parser.add_argument("--output", required=True)
    parser.add_argument("--ack-authorized-analysis", action="store_true")
    args = parser.parse_args(argv)
    if not args.ack_authorized_analysis:
        parser.error("Explicit authorization to analyze these retained captures is required")
    from l2report import publish
    report = analyze(read_scope(args.scope), args.pcap)
    publish(report, args.output)
    print(json.dumps({"status": "PASSIVE_REPORT_WRITTEN", "assets": len(report["assets"]),
                      "observedLinks": len(report["links"]), "completeInventory": False,
                      "activeEnrichment": "DISABLED", "hardwareAcceptance": "NOT_VERIFIED"}))


if __name__ == "__main__":
    try:
        main()
    except (ValueError, OSError) as error:
        print(json.dumps({"status": "ANALYSIS_STOPPED", "reason": str(error)
                         if isinstance(error, ValueError) else type(error).__name__}))
        sys.exit(1)
