#!/usr/bin/env python3
"""Download only the already-admitted release. Do not print private grant URLs."""
import hashlib
import os
from pathlib import Path
import sys
import tempfile
import urllib.request

URL = "BUILDER_BINDS_PRIVATE_DOWNLOAD_URL"
SHA256 = "2e92074a0f7c02961ca387b229c186f48b2aa9f1fa8ac06d7c6f3c7daee64fc0"
SIZE = 80424994
NAME = "gp-cloud-project-api-live-update.zip"


class NoRedirect(urllib.request.HTTPRedirectHandler):
    def redirect_request(self, *args, **kwargs):
        raise RuntimeError("private download redirect refused")


def main():
    if sys.argv[1:]:
        raise RuntimeError("this helper takes no arguments")
    target = Path.home() / NAME
    if os.path.lexists(target):
        if target.is_symlink() or not target.is_file():
            raise RuntimeError("unsafe existing destination")
        with target.open("rb") as source:
            digest = hashlib.file_digest(source, "sha256").hexdigest()
        if target.stat().st_size != SIZE or digest != SHA256:
            raise RuntimeError("different existing destination; nothing overwritten")
        print("PRIVATE_HANDOFF_ALREADY_VERIFIED")
        return
    opener = urllib.request.build_opener(urllib.request.ProxyHandler({}), NoRedirect())
    descriptor, temporary = tempfile.mkstemp(prefix=".gp-private-download-", dir=Path.home())
    count = 0
    digest = hashlib.sha256()
    try:
        with os.fdopen(descriptor, "wb") as output:
            with opener.open(URL, timeout=180) as response:
                if response.status != 200:
                    raise RuntimeError("private download refused")
                while chunk := response.read(1024 * 1024):
                    count += len(chunk)
                    if count > SIZE:
                        raise RuntimeError("download exceeded admitted size")
                    output.write(chunk)
                    digest.update(chunk)
            output.flush()
            os.fsync(output.fileno())
        if count != SIZE or digest.hexdigest() != SHA256:
            raise RuntimeError("private download checksum mismatch")
        os.link(temporary, target, follow_symlinks=False)
        directory = os.open(target.parent, os.O_RDONLY | os.O_DIRECTORY)
        try:
            os.fsync(directory)
        finally:
            os.close(directory)
        print("PRIVATE_HANDOFF_DOWNLOADED_AND_SHA256_VERIFIED")
    finally:
        os.unlink(temporary)


if __name__ == "__main__":
    try:
        main()
    except Exception:
        sys.exit("PRIVATE_HANDOFF_FETCH_FAILED: no installation was attempted; private URL omitted")
