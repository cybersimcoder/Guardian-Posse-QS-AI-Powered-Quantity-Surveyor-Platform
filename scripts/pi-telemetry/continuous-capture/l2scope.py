"""Explicit local Layer 2 observation bounds; never active scan authority."""
from datetime import datetime
import re
import time


def timestamp(value):
    if not isinstance(value, str) or len(value) > 40:
        raise ValueError("INVALID_L2_TIME")
    parsed = datetime.fromisoformat(value.replace("Z", "+00:00"))
    if parsed.tzinfo is None:
        raise ValueError("L2_TIMEZONE_REQUIRED")
    return parsed.timestamp()


def validate_scope(scope):
    fields = {"schema", "mode", "engagement", "authorizationReference", "interface",
              "observationDomain", "capturePoint", "vlanIds", "includeUntagged",
              "validFrom", "validUntil", "snapshotBytes"}
    if not isinstance(scope, dict) or set(scope) != fields:
        raise ValueError("INVALID_L2_SCOPE_FIELDS")
    if scope["schema"] != "gp.passive-l2-scope.v1" or scope["mode"] != "PASSIVE_ONLY":
        raise ValueError("PASSIVE_L2_SCOPE_REQUIRED")
    for key, pattern in [("engagement", r"[a-zA-Z0-9_-]{1,48}"),
                         ("interface", r"[a-zA-Z0-9_.:-]{1,15}")]:
        if not isinstance(scope[key], str) or not re.fullmatch(pattern, scope[key]):
            raise ValueError("INVALID_L2_SCOPE_IDENTIFIER")
    for key in ("authorizationReference", "observationDomain"):
        if (not isinstance(scope[key], str) or not 1 <= len(scope[key]) <= 120 or
                any(ord(c) < 32 for c in scope[key])):
            raise ValueError("L2_AUTHORITY_AND_DOMAIN_REQUIRED")
    vlans = scope["vlanIds"]
    if (not isinstance(vlans, list) or len(vlans) > 128 or
            any(type(v) is not int or not 1 <= v <= 4094 for v in vlans) or
            len(set(vlans)) != len(vlans) or type(scope["includeUntagged"]) is not bool or
            not (vlans or scope["includeUntagged"])):
        raise ValueError("EXPLICIT_L2_VLAN_SCOPE_REQUIRED")
    start, end = timestamp(scope["validFrom"]), timestamp(scope["validUntil"])
    if not 0 < end - start <= 7 * 86400:
        raise ValueError("L2_WINDOW_MAXIMUM_SEVEN_DAYS")
    if (scope["capturePoint"] not in ("TAP", "SPAN", "EXISTING_PCAP") or
            type(scope["snapshotBytes"]) is not int or not 256 <= scope["snapshotBytes"] <= 2048):
        raise ValueError("INVALID_L2_CAPTURE_LIMITS")
    return scope


def assert_window(scope, now=None):
    if not timestamp(scope["validFrom"]) <= (time.time() if now is None else now) < timestamp(scope["validUntil"]):
        raise ValueError("L2_SCOPE_WINDOW_CLOSED")


def admits(scope, vlans):
    return (bool(scope["includeUntagged"]) if not vlans else
            len(vlans) <= 2 and all(v in scope["vlanIds"] for v in vlans))


def layer2_bpf(scope):
    """Fixed offsets avoid libpcap's stateful `vlan` offset rewriting."""
    validate_scope(scope)
    tag = "(ether[12:2] = 0x8100 or ether[12:2] = 0x88a8)"
    inner_tag = "(ether[16:2] = 0x8100 or ether[16:2] = 0x88a8)"
    third_tag = "(ether[20:2] = 0x8100 or ether[20:2] = 0x88a8)"
    clauses = [f"(not {tag})"] if scope["includeUntagged"] else []
    if scope["vlanIds"]:
        def allowed(offset):
            return "(" + " or ".join(f"(ether[{offset}:2] & 0x0fff) = {v}"
                                    for v in sorted(scope["vlanIds"])) + ")"
        clauses += [f"({tag} and {allowed(14)} and not {inner_tag})",
                    f"({tag} and {allowed(14)} and {inner_tag} and {allowed(18)} and not {third_tag})"]
    return "(" + " or ".join(clauses) + ")"
