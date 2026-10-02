"""Fixed stdin-only qualification worker. No command/path arguments from callers."""
import json
import sys
import time
from hub_document_inspector import inspect_disposable_document, QualificationDenied


def main():
    payload = sys.stdin.buffer.read(32769)
    if len(payload) > 32768:
        raise QualificationDenied("worker_input_too_large")
    data = json.loads(payload)
    if set(data) != {"root", "catalog", "command"}:
        raise QualificationDenied("invalid_worker_input")
    command = data["command"]
    request = {key: command[key] for key in ("projectId", "agentId", "toolId", "action", "taskId", "resourceId")}
    grant = {**{key: request[key] for key in ("projectId", "agentId", "toolId", "action", "taskId")},
             "mode": "disposable-qualification", "resourceIds": [request["resourceId"]],
             "issuedAt": int(command["issuedAt"] / 1000), "expiresAt": int(command["expiresAt"] / 1000)}
    result = inspect_disposable_document(data["root"], data["catalog"], grant, request, now=time.time())
    print(json.dumps(result, separators=(",", ":")))


if __name__ == "__main__":
    try:
        main()
    except (QualificationDenied, ValueError, KeyError, TypeError):
        print(json.dumps({"error": "qualification_worker_rejected"}))
        sys.exit(1)