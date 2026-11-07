"""Preparation-only, single-directory metadata inspection. No config-file reader."""
import errno
import json
import os
import pwd
import stat
import sys

LOCATION = "GuardianPosseHub"
MAX_ENTRIES = 64


class InspectionStop(Exception):
    pass


def binding(s):
    return (s.st_dev, s.st_ino, s.st_uid, s.st_mode, s.st_mtime_ns, s.st_ctime_ns)


def collect(approved=False, *, home=None, platform=None, uid=None):
    # Preparation must not look up the account or touch any directory.
    if approved is not True:
        return {"status": "PREPARATION_ONLY_NOT_ARMED", "inspectionExecuted": False}
    fds = []
    try:
        if (platform or sys.platform) != "darwin" or sys.version_info < (3, 8):
            raise InspectionStop("EXISTING_MAC_PYTHON38_REQUIRED")
        uid = os.getuid() if uid is None else uid
        if uid <= 0:
            raise InspectionStop("NONROOT_OPERATOR_REQUIRED")
        home = pwd.getpwuid(uid).pw_dir if home is None else home
        if not os.path.isabs(home):
            raise InspectionStop("HOME_BINDING_UNVERIFIED")
        flags = os.O_RDONLY | os.O_DIRECTORY | os.O_NOFOLLOW | os.O_CLOEXEC
        hfd = os.open(home, flags)
        fds.append(hfd)
        hs = os.fstat(hfd)
        if hs.st_uid != uid or hs.st_mode & 0o022:
            raise InspectionStop("HOME_ACCESS_UNSAFE")
        before = os.stat(LOCATION, dir_fd=hfd, follow_symlinks=False)
        if stat.S_ISLNK(before.st_mode):
            raise InspectionStop("LOCATION_IS_SYMLINK")
        if not stat.S_ISDIR(before.st_mode):
            raise InspectionStop("LOCATION_NOT_DIRECTORY")
        fd = os.open(LOCATION, flags, dir_fd=hfd)
        fds.append(fd)
        if binding(before) != binding(os.fstat(fd)):
            raise InspectionStop("LOCATION_CHANGED")
        entries = []
        # scandir(fd) anchors enumeration to the opened directory, not a
        # pathname that could subsequently be replaced by a symlink.
        with os.scandir(fd) as iterator:
            for item in iterator:
                if len(entries) == MAX_ENTRIES:
                    raise InspectionStop("ENTRY_LIMIT_EXCEEDED")
                if item.is_symlink():
                    kind = "SYMLINK_NOT_FOLLOWED"
                elif item.is_dir(follow_symlinks=False):
                    kind = "DIRECTORY_NOT_ENTERED"
                elif item.is_file(follow_symlinks=False):
                    kind = "REGULAR_FILE_NOT_OPENED"
                else:
                    kind = "OTHER_NOT_OPENED"
                entries.append({"name": item.name, "type": kind})
        if (binding(before) != binding(os.fstat(fd)) or
                binding(before) != binding(os.stat(LOCATION, dir_fd=hfd, follow_symlinks=False))):
            raise InspectionStop("LOCATION_CHANGED")
        if (hs.st_dev, hs.st_ino, hs.st_uid, hs.st_mode) != (
                lambda s: (s.st_dev, s.st_ino, s.st_uid, s.st_mode))(os.stat(home, follow_symlinks=False)):
            raise InspectionStop("HOME_BINDING_CHANGED")
        return {"status": "LOCAL_FILENAMES_OBSERVED", "inspectionExecuted": True,
                "entryCount": len(entries), "entries": sorted(entries, key=lambda e: e["name"]),
                "contentsRead": False, "databaseConnections": 0,
                "configFileIdentified": False, "recursiveSearch": False}
    except InspectionStop as exc:
        return {"status": "STOPPED", "reason": str(exc), "entriesReturned": False}
    except OSError as exc:
        reason = {errno.ENOENT: "LOCATION_MISSING", errno.EACCES: "ACCESS_DENIED",
                  errno.EPERM: "ACCESS_DENIED", errno.ENOTDIR: "NOT_DIRECTORY",
                  errno.ELOOP: "SYMLINK_REFUSED"}.get(exc.errno, "METADATA_UNAVAILABLE")
        return {"status": "STOPPED", "reason": reason, "entriesReturned": False}
    except Exception:
        return {"status": "STOPPED", "reason": "METADATA_UNAVAILABLE", "entriesReturned": False}
    finally:
        for fd in reversed(fds):
            os.close(fd)


def main(approved=False):
    report = collect(approved)
    report.update({"localFilesWritten": False, "servicesChanged": False,
                   "catalogHelperArmed": False, "restoreApproval": "NOT_GRANTED",
                   "acceptedRecovery": "NOT_VERIFIED"})
    # Escape control characters in filenames; never print raw exception text.
    encoded = json.dumps(report, ensure_ascii=True)
    if len(encoded.encode("ascii")) > 131072:
        encoded = json.dumps({"status": "STOPPED", "reason": "OUTPUT_LIMIT",
                              "catalogHelperArmed": False, "entriesReturned": False})
    print(encoded)
    return 1 if report["status"] == "STOPPED" else 0


if __name__ == "__main__":
    sys.exit(main(False))
