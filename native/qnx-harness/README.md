# QNX Neutrino structural harness

A build-host structural compile + run check for porting the freestanding
AtomBeam reference codec core (`../atombeam-codec-harness/src/abcodec.cpp`,
`../atombeam-codec-harness/include/abcodec/`) onto **QNX Neutrino**, following
the same pattern already established for INTEGRITY-178C
(`../integrity-178c-harness/`) and VxWorks 7 (`../vxworks-harness/`).

## What this is — and what it is NOT

**It IS:** a real, compiling, runnable harness — stub QNX Neutrino
message-passing headers (`include/neutrino.h`, `include/neutrino_types.h`)
plus a harness (`src/ab_qnx_harness.cpp`) that drives the codec core through
an encode → `MsgSend` → `MsgReceive` → decode → `MsgReply` cycle, verified
with `make structural` / `make run` using a standard hosted GCC toolchain.

**It is NOT** a QNX SDP build, an on-target run, or a certification:

- The stub IPC transport is an in-process simulation of one loopback
  call/reply — it type-checks the API shape, it does not exercise QNX's real
  zero-copy kernel transport, blocking semantics, or priority inheritance.
- There is no QNX SDP / `qcc` toolchain in this repo, so no real QNX image
  has ever been built here.
- QNX OS for Safety's own IEC 61508 SIL 3 / ISO 26262 ASIL D certification is
  QNX's kernel certification, not AtomBeam's.

See `PORT_NOTES.md` for the full evidence boundary.

## Running it

```sh
make structural   # GCC compile with stub headers — no QNX SDP required
make run          # run the structural binary, prints round-trip results
make freestanding # freestanding portability gate for the QNX target profile
```

## Files

| File | Purpose |
| --- | --- |
| `include/neutrino_types.h` | Stub QNX Neutrino primitive types (`chid_t`, `coid_t`, `_msg_info`). |
| `include/neutrino.h` | Stub `ChannelCreate`/`ConnectAttach`/`MsgSend`/`MsgReceive`/`MsgReply` — a simulated single-thread loopback transport. |
| `src/ab_qnx_harness.cpp` | The harness: drives the freestanding codec core through a QNX-shaped message-passing round trip. |
| `Makefile` | `structural` (GCC + stubs), `run`, `freestanding` targets. |
| `PORT_NOTES.md` | The honest constraint list — what this proves, and what a real QNX SDP port must still add. |
