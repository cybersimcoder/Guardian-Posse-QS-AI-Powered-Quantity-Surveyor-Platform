"""Bounded classic Ethernet PCAP decoding. No sockets, probes or external tools."""
import ipaddress
import struct

MAGIC = {b"\xd4\xc3\xb2\xa1": ("<", 1_000_000), b"\xa1\xb2\xc3\xd4": (">", 1_000_000),
         b"\x4d\x3c\xb2\xa1": ("<", 1_000_000_000), b"\xa1\xb2\x3c\x4d": (">", 1_000_000_000)}


def records(stream, stats):
    header = stream.read(24)
    if len(header) != 24 or header[:4] not in MAGIC:
        raise ValueError("CLASSIC_PCAP_REQUIRED_PCAPNG_NOT_SUPPORTED")
    endian, resolution = MAGIC[header[:4]]
    major, minor, _, _, snaplen, link = struct.unpack(endian + "HHIIII", header[4:])
    if (major, minor) != (2, 4) or link != 1 or not 1 <= snaplen <= 262144:
        raise ValueError("ETHERNET_CLASSIC_PCAP_REQUIRED")
    stats.update(snaplen=snaplen, linkType="Ethernet", timestampResolution=resolution)
    while True:
        row = stream.read(16)
        if not row:
            return
        if len(row) != 16:
            raise ValueError("TRUNCATED_PCAP_RECORD")
        sec, frac, cap, wire = struct.unpack(endian + "IIII", row)
        if not 0 < cap <= snaplen or cap > wire or frac >= resolution:
            raise ValueError("INVALID_PCAP_RECORD")
        data = stream.read(cap)
        if len(data) != cap:
            raise ValueError("TRUNCATED_PCAP_PACKET")
        yield sec + frac / resolution, data, cap < wire


def mac(data):
    return ":".join(f"{b:02x}" for b in data)


def unicast(value):
    return value != "00:00:00:00:00:00" and not (int(value[:2], 16) & 1)


def text(data):
    return "".join(c if 32 <= ord(c) < 127 else "?" for c in data[:128].decode("utf8", "replace"))


def lldp(data):
    claims, offset = {}, 0
    for _ in range(64):
        if offset + 2 > len(data):
            break
        header = int.from_bytes(data[offset:offset + 2], "big")
        kind, size = header >> 9, header & 511
        offset += 2
        if offset + size > len(data):
            break
        value = data[offset:offset + size]
        offset += size
        if kind == 0:
            break
        if kind in (1, 2) and value:
            field = "chassisId" if kind == 1 else "portId"
            claims[field] = mac(value[1:]) if size == 7 and value[0] == (4 if kind == 1 else 3) else text(value[1:])
        elif kind in (5, 6):
            claims["systemName" if kind == 5 else "systemDescription"] = text(value)
    return claims


def profinet(data):
    result = {}
    if len(data) < 12 or int.from_bytes(data[:2], "big") not in (0xFEFC, 0xFEFD, 0xFEFE, 0xFEFF):
        return result
    size = int.from_bytes(data[10:12], "big")
    offset, end = 12, min(len(data), 12 + size)
    for _ in range(64):
        if offset + 4 > end:
            break
        option, sub = data[offset:offset + 2]
        length = int.from_bytes(data[offset + 2:offset + 4], "big")
        if length < 2 or offset + 4 + length > end:
            break
        value = data[offset + 6:offset + 4 + length]
        if option == 2 and sub == 2:
            result["stationName"] = text(value)
        elif option == 2 and sub == 3 and len(value) >= 4:
            result["profinetVendorId"] = int.from_bytes(value[:2], "big")
            result["profinetDeviceId"] = int.from_bytes(value[2:4], "big")
        offset += 4 + length + length % 2
    return result


def application(payload, transport, src_port, dst_port):
    claims, observed, hints = {}, [], []
    ports = {src_port, dst_port}
    for port, label in [(502, "Modbus/TCP"), (102, "S7/ISO-on-TCP"),
                        (44818, "EtherNet/IP"), (4840, "OPC UA"), (47808, "BACnet/IP")]:
        if port in ports:
            hints.append(label)
    if transport == "TCP" and len(payload) >= 8 and 502 in ports:
        if payload[2:4] == b"\0\0" and 2 <= int.from_bytes(payload[4:6], "big") <= 254:
            observed.append("Modbus/TCP-header")
    if len(payload) >= 24 and 44818 in ports:
        size = int.from_bytes(payload[2:4], "little")
        if payload[:2] == b"\x63\x00" and size <= len(payload) - 24:
            observed.append("EtherNet/IP-ListIdentity")
            offset = 26
            for _ in range(min(32, int.from_bytes(payload[24:26], "little"))):
                if offset + 4 > len(payload):
                    break
                kind, length = struct.unpack("<HH", payload[offset:offset + 4])
                value = payload[offset + 4:offset + 4 + length]
                if len(value) != length:
                    break
                if kind == 12 and length >= 33:
                    claims["cipVendorId"] = int.from_bytes(value[18:20], "little")
                    claims["cipDeviceType"] = int.from_bytes(value[20:22], "little")
                    claims["cipProductCode"] = int.from_bytes(value[22:24], "little")
                    claims["cipRevision"] = f"{value[24]}.{value[25]}"
                    name_size = value[32]
                    if 33 + name_size <= length:
                        claims["productName"] = text(value[33:33 + name_size])
                offset += 4 + length
    return claims, observed, hints


def decode(data):
    if len(data) < 14:
        raise ValueError("SHORT_ETHERNET_FRAME")
    dst, src = mac(data[:6]), mac(data[6:12])
    kind, offset, vlans = int.from_bytes(data[12:14], "big"), 14, []
    while kind in (0x8100, 0x88A8):
        if len(vlans) == 2 or offset + 4 > len(data):
            raise ValueError("UNSUPPORTED_OR_TRUNCATED_VLAN_STACK")
        vlans.append(int.from_bytes(data[offset:offset + 2], "big") & 4095)
        kind = int.from_bytes(data[offset + 2:offset + 4], "big")
        offset += 4
    payload = data[offset:]
    out = {"source": src, "destination": dst, "vlans": vlans,
           "etherType": f"0x{kind:04x}", "observedProtocols": [], "portHints": [],
           "sourceIpClaims": [], "advertisedIdentity": {}}
    if kind == 0x88CC:
        out["observedProtocols"].append("LLDP")
        out["advertisedIdentity"] = lldp(payload)
    elif kind == 0x8892:
        out["observedProtocols"].append("PROFINET-EtherType")
        out["advertisedIdentity"] = profinet(payload)
    elif kind == 0x0806 and len(payload) >= 28 and payload[:6] == b"\0\1\x08\0\x06\x04":
        out["observedProtocols"].append("ARP")
        if payload[6:8] in (b"\0\1", b"\0\2") and mac(payload[8:14]) == src:
            out["sourceIpClaims"].append({"ip": str(ipaddress.ip_address(payload[14:18])),
                                         "basis": "observed-ARP-sender-claim"})
    elif kind in (0x0800, 0x86DD):
        version = 4 if kind == 0x0800 else 6
        minimum = 20 if version == 4 else 40
        if len(payload) < minimum or payload[0] >> 4 != version:
            return out
        if version == 4:
            header = (payload[0] & 15) * 4
            length = int.from_bytes(payload[2:4], "big")
            if header < 20 or length < header or len(payload) < header:
                return out
            payload = payload[:length]
            address, protocol = payload[12:16], payload[9]
            fragmented = bool(int.from_bytes(payload[6:8], "big") & 0x3FFF)
        else:
            header, address, protocol = 40, payload[8:24], payload[6]
            payload = payload[:40 + int.from_bytes(payload[4:6], "big")]
            fragmented = protocol in (0, 43, 44, 50, 51, 60)
        out["observedProtocols"].append(f"IPv{version}")
        out["sourceIpClaims"].append({"ip": str(ipaddress.ip_address(address)),
                                     "basis": "observed-IP-source-with-MAC-not-address-ownership"})
        segment = payload[header:]
        if not fragmented and protocol in (6, 17) and len(segment) >= (20 if protocol == 6 else 8):
            sp, dp = struct.unpack("!HH", segment[:4])
            skip = (segment[12] >> 4) * 4 if protocol == 6 else 8
            if skip < (20 if protocol == 6 else 8) or skip > len(segment):
                return out
            app = segment[skip:]
            claims, protocols, hints = application(app, "TCP" if protocol == 6 else "UDP", sp, dp)
            out["observedProtocols"] += protocols
            out["portHints"] += hints
            out["advertisedIdentity"] = claims
    return out
