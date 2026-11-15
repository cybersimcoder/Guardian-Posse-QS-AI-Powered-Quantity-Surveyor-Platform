import assert from "node:assert/strict";
import fs from "node:fs";
import { execFileSync } from "node:child_process";
import test from "node:test";

const source = fs.readFileSync(new URL("./initialize-pilot-database.sh", import.meta.url), "utf8");
const guard = source.split("<<'DISK_GUARD'\n")[1].split("\nDISK_GUARD")[0];
const blank = () => ({ name: "sda", type: "disk", size: 50 * 1024 ** 3,
  ro: false, mountpoints: [null] });
const run = (devices, signatures = []) => execFileSync("python3",
  ["-c", guard, JSON.stringify({ blockdevices: devices }), JSON.stringify({ signatures })],
  { encoding: "utf8", stdio: ["ignore", "pipe", "pipe"] });

test("accepts the writable, blank, unmounted 50-GiB whole disk", () => {
  assert.match(run([blank()]), /NEW_DATA_DISK_CONFIRMED/);
});
for (const [name, changes] of [
  ["wrong size", { size: 30 * 1024 ** 3 }],
  ["mounted root", { mountpoints: ["/"] }],
  ["a partition", { type: "part" }],
  ["read-only device", { ro: true }],
  ["child partition", { children: [{ name: "sda1" }] }],
  ["unknown mount state", { mountpoints: undefined }],
]) {
  test(`rejects ${name}`, () => {
    assert.throws(() => run([{ ...blank(), ...changes }]));
  });
}
test("rejects existing filesystem and partition-table signatures", () => {
  for (const type of ["ext4", "xfs", "gpt"]) {
    assert.throws(() => run([blank()], [{ type }]));
  }
});
test("rejects missing, multiple and malformed signature inventories", () => {
  assert.throws(() => run([]));
  assert.throws(() => run([blank(), blank()]));
  assert.throws(() => run([blank()], null));
});
test("formatting stays after the guard and never forces or wipes existing data", () => {
  assert.ok(source.indexOf('\nmkfs.ext4 ') > source.indexOf('\nDISK_GUARD\n'));
  assert.doesNotMatch(source, /mkfs\.ext4.* -F|wipefs (?:-a|--all)|pg_dropcluster|dropdb|trust/);
  assert.match(source, /--auth-local=peer --auth-host=scram-sha-256/);
  assert.match(source, /RequiresMountsFor=\/srv\/guardian-posse/);
});
