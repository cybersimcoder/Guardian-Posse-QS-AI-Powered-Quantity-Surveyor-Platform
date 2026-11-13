"""Bounded thin ARM64 Mach-O compatibility metadata; never resolve/load libraries."""
import struct

from inspect_mac_node_candidate import macho
from mac_node_readonly_inputs import require


def unpack_version(number):
    return [number >> 16, (number >> 8) & 255, number & 255]


def parse_compatibility(data, size):
    observed = macho(data, size)
    require(observed["headerKind"] == "THIN_ARM64_MACH_O", "THIN_ARM64_NODE_REQUIRED")
    _, _, subtype, file_type, count, command_size, flags, _ = struct.unpack("<8I", data[:32])
    require(file_type == 2, "NODE_MH_EXECUTE_HEADER_REQUIRED")
    # macho() already checked the total command count, lengths, alignment and end.
    offset, minimum, source, sdk = 32, None, None, None
    for _ in range(count):
        command, length = struct.unpack_from("<II", data, offset)
        if command in (0x32, 0x24):  # LC_BUILD_VERSION or LC_VERSION_MIN_MACOSX
            require(minimum is None, "AMBIGUOUS_MACOS_VERSION_COMMANDS")
            if command == 0x32:
                require(length >= 24, "SHORT_BUILD_VERSION_COMMAND")
                _, _, platform_id, version, sdk_version, tool_count = struct.unpack_from("<6I", data, offset)
                require(platform_id == 1, "NON_MACOS_BUILD_PLATFORM")
                require(tool_count <= 32 and length == 24 + tool_count * 8, "BUILD_TOOL_LIST_BOUND")
                source = "LC_BUILD_VERSION"
            else:
                require(length == 16, "INVALID_LEGACY_MACOS_VERSION_COMMAND")
                _, _, version, sdk_version = struct.unpack_from("<4I", data, offset)
                source = "LC_VERSION_MIN_MACOSX"
            require(version > 0, "INVALID_MINIMUM_MACOS_VERSION")
            minimum, sdk = unpack_version(version), unpack_version(sdk_version)
        offset += length
    require(offset == 32 + command_size, "MACH_O_COMMAND_SIZE_MISMATCH")
    libraries = observed["declaredLibraryReferences"]
    return {
        "headerKind": observed["headerKind"], "fileType": "MH_EXECUTE",
        "cpuSubtype": subtype, "headerFlags": flags,
        "minimumMacOS": minimum, "minimumVersionSource": source, "sdkVersion": sdk,
        "declaredLibraryReferences": libraries, "declaredRpaths": observed["declaredRpaths"],
        "allDeclaredLibrariesUseAppleSystemPrefixes": bool(libraries) and all(
            item.startswith(("/usr/lib/", "/System/Library/")) for item in libraries),
        "libraryTargetsRead": False, "sharedCacheInspected": False,
        "transitiveDependenciesResolved": False, "dependencyClosureVerified": False,
        "dependencyResolutionStatus": "UNVERIFIED",
        "limitations": [
            "declared paths are not resolved library targets or transitive dependency evidence",
            "Apple system libraries may be supplied by the dyld shared cache",
            "no missing-file check, shared-cache scan or dynamic loader invocation was performed",
            "minimum-OS compatibility is a version predicate, not runtime qualification",
        ],
    }
