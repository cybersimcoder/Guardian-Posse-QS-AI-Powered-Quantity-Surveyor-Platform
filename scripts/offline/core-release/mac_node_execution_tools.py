"""Bounded private Node invocation; no shell, inherited preload or app startup."""
import json
import os
import selectors
import signal
import subprocess
import time

from mac_node_readonly_inputs import require

MAX_INPUT = 300 * 1024**2
MAX_OUTPUT = 8 * 1024**2
MAX_ERROR = 64 * 1024


def run_bounded(node, args, data=b"", timeout=240):
    require(isinstance(data, bytes) and len(data) <= MAX_INPUT, "NODE_INPUT_BOUND")
    child = subprocess.Popen(
        [str(node), *args], cwd=str(node.parent), stdin=subprocess.PIPE,
        stdout=subprocess.PIPE, stderr=subprocess.PIPE, start_new_session=True,
        close_fds=True, env={"PATH": "/usr/bin:/bin", "LANG": "C", "LC_ALL": "C",
                             "TZ": "UTC", "HOME": str(node.parent), "TMPDIR": str(node.parent)})
    output, error, position = bytearray(), bytearray(), 0
    try:
        deadline = time.monotonic() + timeout
        with selectors.DefaultSelector() as selector:
            for stream in (child.stdin, child.stdout, child.stderr):
                os.set_blocking(stream.fileno(), False)
            selector.register(child.stdout, selectors.EVENT_READ, (output, MAX_OUTPUT))
            selector.register(child.stderr, selectors.EVENT_READ, (error, MAX_ERROR))
            if data:
                selector.register(child.stdin, selectors.EVENT_WRITE, None)
            else:
                child.stdin.close()
            while selector.get_map():
                remaining = deadline - time.monotonic()
                require(remaining > 0, "NODE_TIMEOUT")
                for key, _ in selector.select(min(remaining, 0.25)):
                    if key.fileobj is child.stdin:
                        try:
                            position += os.write(key.fd, data[position:position + 65536])
                        except BrokenPipeError:
                            selector.unregister(child.stdin)
                            child.stdin.close()
                            continue
                        if position == len(data):
                            selector.unregister(child.stdin)
                            child.stdin.close()
                    else:
                        chunk = os.read(key.fd, 65536)
                        if not chunk:
                            selector.unregister(key.fileobj)
                            continue
                        target, bound = key.data
                        target.extend(chunk)
                        require(len(target) <= bound, "NODE_OUTPUT_BOUND")
            remaining = deadline - time.monotonic()
            require(remaining > 0, "NODE_TIMEOUT")
            try:
                code = child.wait(timeout=remaining)
            except subprocess.TimeoutExpired:
                require(False, "NODE_TIMEOUT")
        require(code == 0 and position == len(data), "NODE_INVOCATION_FAILED")
        return bytes(output)
    finally:
        # Include descendants even when the leader exits before its pipe closes.
        try:
            os.killpg(child.pid, signal.SIGKILL)
        except ProcessLookupError:
            pass
        for stream in (child.stdin, child.stdout, child.stderr):
            stream.close()
        child.wait(timeout=5)


def parse(node, driver, request):
    raw = run_bounded(
        node, ["--no-addons", "--disable-proto=throw", "--max-old-space-size=1024",
               "--input-type=module", "--eval", driver],
        json.dumps(request).encode())
    return json.loads(raw)
