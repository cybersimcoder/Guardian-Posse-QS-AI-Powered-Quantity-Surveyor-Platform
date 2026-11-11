"""Ephemeral synthetic signers. No key is returned or persisted."""
import json
from pathlib import Path
import subprocess


class FixtureSigners:
    def __init__(self):
        self.process = subprocess.Popen(
            ["node", str(Path(__file__).with_name("binding-fixture-crypto.mjs")), "--fixture-signer"],
            stdin=subprocess.PIPE, stdout=subprocess.PIPE, stderr=subprocess.DEVNULL, text=True)
        self.registry = self.request({"op": "registry"})

    def request(self, body):
        self.process.stdin.write(json.dumps(body) + "\n")
        self.process.stdin.flush()
        result = json.loads(self.process.stdout.readline())
        if type(result) is dict and "error" in result:
            raise ValueError("FIXTURE_SIGNING_FAILED")
        return result

    def signature(self, signer, role, body):
        return self.request({"op": "sign", "signer": signer, "role": role, "body": body})

    def approvals(self, body, device=True):
        proofs = {
            "owner": self.signature(body["ownerId"], "owner", body),
            "reviewer": self.signature("reviewer", "reviewer", body),
        }
        if device:
            proofs["device"] = self.signature("device", "device", body)
        return proofs

    def envelope(self, body):
        return {"body": body, "signature": self.signature("device", "device", body)}

    def close(self):
        self.process.stdin.close()
        try:
            self.process.wait(timeout=3)
        except subprocess.TimeoutExpired:
            self.process.kill()
            self.process.wait()
        self.process.stdout.close()
