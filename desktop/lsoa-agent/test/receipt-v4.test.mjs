import assert from "node:assert/strict";
import crypto from "node:crypto";
import test from "node:test";
import { createRequire } from "node:module";

const require = createRequire(import.meta.url);
const { v4ChainHash } = require("../dist/receipt-chain.js");

test("v4 local receipt seal detects response, model, and chain changes", () => {
  const key = crypto.randomBytes(32);
  const hash = v4ChainHash(key, "preseal", "responsehash", "gp-governance:approved", "prior");
  assert.equal(hash, v4ChainHash(key, "preseal", "responsehash", "gp-governance:approved", "prior"));
  assert.notEqual(hash, v4ChainHash(key, "preseal", "tampered", "gp-governance:approved", "prior"));
  assert.notEqual(hash, v4ChainHash(key, "preseal", "responsehash", "other-model", "prior"));
  assert.notEqual(hash, v4ChainHash(key, "preseal", "responsehash", "gp-governance:approved", "other-prior"));
});