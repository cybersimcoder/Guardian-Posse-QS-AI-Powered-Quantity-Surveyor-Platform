# VxWorks 7 structural harness

A build-host structural compile + run check for the freestanding AtomBeam
reference codec core (`../atombeam-codec-harness/src/abcodec.cpp`,
`../atombeam-codec-harness/include/abcodec/`) against a VxWorks 7
task/message-queue execution model, following the same pattern established
for INTEGRITY-178C (`../integrity-178c-harness/`).

This sits alongside — and does not replace — the real Wind River `wr-cc`
DKM/RTP build profile templates in
`../atombeam-codec-harness/vxworks/{dkm,rtp}/Makefile`, which fail loudly
without a licensed `WIND_BASE` / VxWorks Source Build.

## What this is — and what it is NOT

**It IS:** a real, compiling, runnable harness — stub VxWorks
`taskLib`/`msgQLib` headers (`include/vxWorks.h`, `include/vxWorks_types.h`)
plus a harness (`src/ab_vxworks_harness.cpp`) that drives the codec core
through a `taskSpawn` → encode → `msgQSend` → decode → round-trip cycle,
verified with `make structural` / `make run` using a standard hosted GCC
toolchain.

**It is NOT** a Wind River `wr-cc` build, an on-target run, or a
certification:

- No Wind River Workbench or VxWorks Source Build (VSB) exists in this repo.
- DO-178C Level B tool qualification and IEC 61508 SIL 3 assessment have not
  been initiated.
- The stub task scheduler runs the entry function synchronously on the
  caller's stack — there is no real preemptive scheduling, no separate task
  stack, no timing behaviour to measure.

See `PORT_NOTES.md` for the full evidence boundary.

## Running it

```sh
make structural   # GCC compile with stub headers — no Wind River toolchain required
make run          # run the structural binary, prints round-trip results
make freestanding # freestanding portability gate for the VxWorks target profile
```

## Files

| File | Purpose |
| --- | --- |
| `include/vxWorks_types.h` | Stub VxWorks primitive types (`STATUS`, `TASK_ID`, `MSG_Q_ID`, `FUNCPTR`). |
| `include/vxWorks.h` | Stub `taskLib`/`msgQLib`/`semLib` API — synchronous, single-thread simulation. |
| `src/ab_vxworks_harness.cpp` | The harness: drives the freestanding codec core through a VxWorks-shaped task/msgQ round trip. |
| `Makefile` | `structural` (GCC + stubs), `run`, `freestanding` targets. |
| `PORT_NOTES.md` | The honest constraint list — what this proves, and what a real VxWorks port must still add. |
