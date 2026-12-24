# GP-RTOS Native Harness
### Guardian Posse · FAM-GR GP-#629–#632 + FAM-NL GP-#637–#640 + FAM-C2 GP-#641–#644

**Guardian Posse governance layer with zero third-party codec dependency.**

The scheduler is the separately identified, MIT-licensed FreeRTOS kernel
vendored under `native/vendor/freertos-kernel`. The GP governance, Nucleus
codec seam, and receipt code remain Guardian Posse-owned.

This harness demonstrates the complete GP-RTOS governance stack running under the
FreeRTOS GCC/POSIX simulator port:

| Layer | What runs |
|-------|-----------|
| **NC2-LZ77 codec** (FAM-NL) | `src/gp_nc2.c` — pure C implementation of the Guardian Posse LZ77 codec. Identical format and algorithm to `nucleusLz77.ts`. 32KB window, depth-16 hash chain. |
| **Bundled SHA-256** | `src/gp_sha256.c` / `include/gp_sha256.h` — self-contained SHA-256 (FIPS 180-4) + HMAC-SHA-256 (RFC 2104). Zero external dependencies — no OpenSSL required. |
| **CRTA receipt chain** (FAM-GR) | `src/gp_crta.c` — SHA-256 input/output hashes + HMAC-SHA-256 tag chain using bundled `gp_sha256`. |
| **FreeRTOS governance demo** | `demo/gp_rtos_demo.c` — encoder task → queue → decoder task → epoch seal → sovereignty declaration. Static allocation only. |

---

## Honesty Boundary

This harness runs the **real FreeRTOS GCC/POSIX ("Linux simulator") port** via pthreads
on the build host (x86_64 or aarch64). This is a host simulator boundary, not a
target-device RTOS qualification.

**What it proves:**
- NC2-LZ77 encode/decode roundtrip is correct in C
- CRTA receipt chain (SHA-256 + HMAC) computes identical tags across C and TypeScript
- FreeRTOS task/queue plumbing governs the codec under a real scheduler

**What it does NOT prove:**
- On-target MCU execution (this is the POSIX simulator port, not bare metal)
- WCET or footprint on any specific hardware
- FIPS 140-3 validation (the bundled SHA-256 is not a CMVP-validated module)
- SafeRTOS or VxWorks compatibility (licensed separately)

**On Raspberry Pi:** This Makefile compiles and runs natively on Raspberry Pi OS (aarch64).
`make run` on a Pi 4/5 gives you a real governance receipt chain on real ARM hardware.

---

## Build Requirements

```bash
# Debian/Ubuntu (including Raspberry Pi OS):
sudo apt-get install -y gcc make
```

FreeRTOS kernel source is bundled at:
`../vendor/freertos-kernel/`

---

## Usage

```bash
# Build and run. Requires a real 64-hex-character key; there is no default.
export GP_CRTA_HMAC_KEY_HEX="$(openssl rand -hex 32)"
make run

# Demo only: public zero key, receipts are NOT authentic
make run-demo

# Tamper, drop, overrun, missing-key and fuzz tests
make test

# Inspect the JSON receipt output
python3 -m json.tool build/gp-rtos-run.json

# Clean
make clean

# Verify ARM compatibility from x86 build host (cross-compile check)
make arm-check
```

---

## Why this is "Guardian Posse's own RTOS"

The FreeRTOS kernel (MIT licence) is the scheduler. The **governance layer** is
entirely Guardian Posse IP:

- `gp_nc2.c` — NC2-LZ77 codec (FAM-NL, GP-#637–#640). Guardian Posse Nucleus Codec — 100% GP IP.
- `gp_crta.c` — CRTA receipt chain (FAM-GR, GP-#629–#632). Guardian Posse IP.
- `gp_rtos_demo.c` — GRTN-CR / GRMS-CR / GRCM-CR / GRSD-CR governance sequence.
  The four FAM-GR receipts chain into a sovereignty declaration (GP-#632).

The Nucleus Codec seam (`nucleusGovernCodec()` in TypeScript, `gp_nc2.c` in C) is
a Guardian Posse-owned interface — no external SDK dependency, zero third-party IP.

---

## Output Format

`make run` emits a JSON object on stdout:

```json
{
  "harness": "gp-rtos-native",
  "version": "1.0",
  "scheduler": "FreeRTOS-11.1.0-GCC-POSIX",
  "codec": "NC2-LZ77",
  "receipts": [ ... ],
  "epochSeal": { ... },
  "sovereigntyDeclaration": { ... },
  "summary": {
    "payloads": 5,
    "pass": 5,
    "fail": 0,
    "result": "PASS"
  }
}
```

Exit code 0 = epoch sealed: every receipt verified, in order, on time.
Exit code 1 = any fault. The epoch seal and sovereignty declaration are then
`null` and `summary.result` is `FAIL`.
Exit code 3 = no usable signing key; nothing is signed.

## Governance gate

`src/gp_governance.c` applies the rules modeled in `formal/GPRTOS`: per-payload
deadline (default 1000 ms), consecutive sequence with authenticated chain links,
and no seal for a faulty, short or empty epoch. Deadlines are checked after
work completes, not enforced by preemption.

## Proofs of the C code

```bash
sh proofs/run-proofs.sh          # all parts; or name one, e.g. gate
```

| Part | Method | What is proved |
|------|--------|----------------|
| `gate` | Frama-C WP, all inputs | `gp_governance.c` meets its contracts: exact meaning of each fault bit, faults are never cleared, sequence advances by one without wrapping, seal only for a full fault-free epoch |
| `epoch` | Frama-C WP, any number of receipts | After a fault no later receipts can obtain a seal |
| `codec` | Frama-C WP, all inputs | Encoder and decoder: no out-of-bounds access, termination, bounded results |
| `hash` | Frama-C WP, all inputs | SHA-256 and HMAC: no out-of-bounds access, termination |
| `key` | CBMC, strings up to 79 characters | A key is loaded exactly for 64 non-zero hex characters, or the explicit demo switch |
| `roundtrip` | CBMC, inputs up to 6 bytes | Decoding an encoded input returns it |

**Not proved:**
- The contracts were written to mirror `formal/GPRTOS`. That correspondence is
  reviewed by a person; nothing derives the C proof from the Isabelle theories.
- SHA-256 and HMAC are trusted in the gate proof (`proofs/gp_trusted.h`); their
  output is not proved to match the standards.
- Round trip beyond 6 bytes (randomly tested only).
- Receipt building and JSON printing in `gp_crta.c`, `gp_rtos_wrap.c`,
  `gp_native_admission.c`, the demo, FreeRTOS and task concurrency.
- The compiler and hardware. These are source-level proofs.

## Hardware-signed seals (YubiKey 5 FIPS)

The harness signs each receipt in software. To make a whole run count, a person
signs it with a key that cannot leave the YubiKey, touching it every time.
**A run's seal counts only when `verify` says `VALID`.**

Needs `node` and Yubico's `yubico-piv-tool` (`brew install yubico-piv-tool`, or
`sudo apt-get install -y yubico-piv-tool`), and a FIPS series key on firmware
5.7.4, already set up in FIPS approved mode as Yubico describes (new PIN, PUK
and management key).

**One-time key setup.** Generating a key *replaces* whatever is in slot 9c.
Check it is empty first: `yubico-piv-tool -a status`.

```bash
yubico-piv-tool -k -a generate -s 9c -A ECCP384 \
  --pin-policy=always --touch-policy=always -o gp-seal-pub.pem
# A certificate in the slot lets other PIV software see the key:
yubico-piv-tool -a verify-pin -a selfsign-certificate -s 9c \
  -S "/CN=GP seal/" -i gp-seal-pub.pem -o gp-seal-cert.pem
yubico-piv-tool -k -a import-certificate -s 9c -i gp-seal-cert.pem
node seal/gp-seal.mjs enroll gp-seal-enrollment.json
```

**Each run**, from this folder, in one terminal:

```bash
export GP_CRTA_HMAC_KEY_HEX="$(openssl rand -hex 32)"
make run
node seal/gp-seal.mjs sign build/gp-rtos-run.json gp-seal-enrollment.json
node seal/gp-seal.mjs verify build/gp-rtos-run.json gp-seal-enrollment.json
```

Verifying needs no secret: the run, its `.seal.json` and the enrollment file.
Keep your own copy of the enrollment file, because it says which key to accept.
`make seal-test` runs the tests with a stand-in key.

**What `VALID` means:** the holder of that PIN and YubiKey approved these exact
bytes, the run reports a full pass, and Yubico's certificates show the key was
generated on a FIPS series device with touch always required.

**What it does not mean:**
- Not that this software or operating system is FIPS 140-3 validated.
- Not that the YubiKey is in approved mode; the tool cannot read that.
- Not that the harness produced the run. Signing checks the software tags, but
  anyone holding that run's software key and the YubiKey could construct one.
- Not freshness. An older signed run stays valid; nothing rejects a replay.
- Not proved. This step is tested, and is outside the C proofs.

Certificates in `seal/pki` were downloaded from
<https://developers.yubico.com/PKI/> over HTTPS; Yubico's PGP signature was not
checked. The root's fingerprint is pinned in `gp-seal.mjs`.
