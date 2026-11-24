// Versioned decoder distributed byte-for-byte as counted in the NC2F receipt.
// Only standard Node APIs are used. The exclusive output write preserves originals.
export const NC2F_DECODER = Buffer.from(`#!/usr/bin/env node
// Guardian Posse Nucleus NC2F v1 decoder. Node.js 20+; no packages or network.
const { openSync, fstatSync, readFileSync, closeSync, writeFileSync } = require('node:fs');
const { createHash } = require('node:crypto');
const fail = message => { throw new Error(message); };
try {
  if (process.argv.length !== 4) fail('Usage: node nc2f-v1-decode.cjs INPUT.nc2 NEW_OUTPUT');
  const fd = openSync(process.argv[2], 'r');
  let file;
  try {
    const st = fstatSync(fd);
    if (!st.isFile() || st.size < 43 || st.size > 8388650) fail('Invalid NC2F file size');
    file = readFileSync(fd);
  } finally { closeSync(fd); }
  if (file.length < 43 || file.length > 8388650 || file.subarray(0, 5).toString('hex') !== '4e43324601') fail('Invalid NC2F v1 header');
  const mode = file[5], n = file.readUInt32BE(6);
  if ((mode !== 0 && mode !== 1) || n < 1 || n > 8388608) fail('Invalid NC2F manifest');
  const input = file.subarray(42);
  let output = input;
  if (mode === 1) {
    output = Buffer.alloc(n);
    let i = 0, j = 0;
    while (i < input.length) {
      const b = input[i++];
      if (j === n) fail('Decoded size exceeds manifest');
      if (b !== 254) { output[j++] = b; continue; }
      if (i + 2 > input.length) fail('Truncated token');
      const offset = input.readUInt16BE(i); i += 2;
      if (offset === 0) { output[j++] = 254; continue; }
      if (i >= input.length) fail('Truncated back-reference');
      const len = input[i++];
      if (offset > j || offset > 32768 || len < 3 || j + len > n) fail('Invalid back-reference');
      for (let k = 0; k < len; k++, j++) output[j] = output[j - offset];
    }
    if (j !== n) fail('Decoded size does not match manifest');
  }
  const digest = createHash('sha256').update(output).digest('hex');
  if (output.length !== n || digest !== file.toString('hex', 10, 42)) fail('Restored SHA-256 mismatch');
  writeFileSync(process.argv[3], output, { flag: 'wx', mode: 0o600 });
  process.stdout.write(digest + '\\n');
} catch (error) { process.stderr.write(error.message + '\\n'); process.exitCode = 1; }
`, "utf8");
