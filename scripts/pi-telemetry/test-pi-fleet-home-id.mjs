import assert from "node:assert/strict";
import { validHomeId, withHomeId } from "./pi-fleet-agent.mjs";

assert.equal(validHomeId("HOME-OFFICE"), true);
assert.equal(validHomeId("192.168.1.1;echo bad"), false);
assert.equal(validHomeId("HOME WITH SPACES"), false);
const original = { nodeId: "pi1-sovereign", role: "sovereign", enrolled: true, keyId: "key-1" };
assert.deepEqual(withHomeId(original, "HOME-OFFICE"), { ...original, homeId: "HOME-OFFICE" });
assert.equal(original.homeId, undefined);
assert.throws(() => withHomeId({ ...original, role: "pentest" }, "HOME-OFFICE"));
assert.throws(() => withHomeId(original, "HOME;shutdown"));
console.log("Pi fleet Home ID validation passed");