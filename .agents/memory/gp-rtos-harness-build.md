---
name: GP-RTOS Native Harness Build
description: Build status, design decisions, and zero-dependency SHA-256 fix for native/gp-rtos-harness
---

# GP-RTOS Native Harness Build

## Key Decision: Bundled SHA-256 instead of OpenSSL

**Rule:** `native/gp-rtos-harness` uses `src/gp_sha256.c` (FIPS 180-4 + RFC 2104 HMAC) — NO OpenSSL / libcrypto dependency.

**Why:** OpenSSL dev headers (`openssl/sha.h`) are not available in the Replit Nix environment without a privileged `replit.nix` edit. Bundling the algorithm (public domain federal standard) means: zero external deps, compiles on Nix + Raspberry Pi + any bare-metal C99 target without `apt-get install libssl-dev`.

**How to apply:** `gp_crta.c` calls `gp_sha256()` and `gp_hmac_sha256()` directly. The Makefile links no `-lcrypto`. On Raspberry Pi OS, no extra apt packages are needed (gcc + make is sufficient). To compile on a Pi: `make run`.

## FreeRTOSConfig.h static-alloc trap

**Rule:** Do NOT declare `vApplicationGetIdleTaskMemory()` in `FreeRTOSConfig.h`.

**Why:** `tasks.c` includes `FreeRTOSConfig.h` before `StaticTask_t` / `StackType_t` are defined — causes compile error "unknown type name 'StaticTask_t'". The function must be defined in `demo/gp_rtos_demo.c` only; FreeRTOS finds it at link time via `configUSE_STATIC_ALLOCATION`.

## Verified Build Output (Nix environment, gcc, POSIX simulator)

- `make run` — exits 0, 5/5 roundtrips PASS
- Payloads 0, 3: compressible (17.7% and 56.4% savings)
- Payloads 1, 2, 4: incompressible (negative savings — correct, pass-through with header)
- All CRTA chain tags propagate correctly: NLEN → NLDE → epoch seal → sovereignty declaration
- JSON receipts written to `build/gp-rtos-run.json`

## File layout

```
native/gp-rtos-harness/
  FreeRTOSConfig.h       — static-alloc config (configSUPPORT_DYNAMIC_ALLOCATION 0)
  Makefile               — links FreeRTOS POSIX port + gp_sha256/nc2/crta; no libssl
  include/
    gp_sha256.h          — bundled SHA-256 + HMAC-SHA-256 API
    gp_nc2.h             — NC2-LZ77 codec API
    gp_crta.h            — CRTA receipt chain API
  src/
    gp_sha256.c          — FIPS 180-4 SHA-256 + RFC 2104 HMAC; zero deps
    gp_nc2.c             — NC2-LZ77 encoder/decoder
    gp_crta.c            — CRTA receipt chain (uses gp_sha256, not OpenSSL)
  demo/
    gp_rtos_demo.c       — FreeRTOS static-alloc demo: encoder→queue→decoder→epoch→sovereignty
```

## Makefile targets

- `make` / `make all` — build `build/gp_rtos_demo`
- `make run` — build + run, receipts → `build/gp-rtos-run.json`
- `make arm-check` — cross-compile check for aarch64 (if `aarch64-linux-gnu-gcc` present)
- `make clean` — remove build/
