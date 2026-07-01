# VeriGate Bridge — How We Take It Live, and What an On-Device Port Needs

**Document:** VG-BRIDGE-WP · rev. A
**What this is:** An engineering guide plus a step-by-step checklist.
**Who it's for:** The encoder and decoder teams, the SDK team, the core/ops team, and the embedded/RTOS team.

> **Read this first (the honesty note).** This guide shows how to take VeriGate from
> what it is today — a real demo you can run from the command line, but only on
> *made-up* data — to a real, live system. It also explains what it would take to run
> it on a small device. We keep two lists separate the whole way: **what works today**
> and **what still has to be built**. Nothing here claims more than what is in the
> code. The `/bridge` web page now runs the checking chain **live in the browser**
> against the local core (edge gate → uplink → independent core re-derivation); the
> only inactive hop is the outside Guardian Posse link, which the page reports
> honestly as dormant (local-only). This guide is the plan behind that page — and
> the map for the parts that are still ahead (a real signature, a real codec, a real
> device port).

---

## The big picture (what this whole project is)

If you read nothing else, read this part. It explains the whole project in plain words.

**The problem.** Power grids, ships, planes, and military gear all carry lots of small
sensors. Those sensors make a flood of data every second. We call that flood
**telemetry**. The trouble is the "pipe" that carries the data home is often tiny,
costly, or under attack. A satellite link, a battlefield radio (Link 16), or an old
factory network can only push so many bits. So you have a huge amount of data and a
small pipe. That gap is the heart of the problem.

**The partners.** Three groups work together on this.

- **AtomBeam** makes the data smaller. Its method (called NeurPac) takes big chunks of
  data and swaps them for tiny codes. A 64- to 128-bit chunk can become a 3- to 10-bit
  code. The key promise is that the data comes back out **bit-for-bit exact** — nothing
  is lost or changed. Smaller data means the small pipe can carry far more.
- **Energration** is the delivery side. It runs the centers and the gear that put this
  technology to work on real grids around the world.
- **Guardian Posse / Kojie.Works** builds the checking system that proves the data can
  be trusted after it is made small and then rebuilt.

**The catch (and why VeriGate exists).** Making data smaller and then rebuilding it is
powerful, but it raises a fair question: *how do you know the rebuilt data is right?* A
machine — say, a self-steering system on a ship — should never act on data that is
broken, out of date, or faked. So this project adds a checking step called **VeriGate**.
VeriGate looks at each rebuilt message and asks, "Can I trust this?" It checks the
format, checks that the values are even possible, checks that the message agrees with
itself, and checks a keyed stamp that ties the message to the right codebook. Only then
does the message get a verdict: trust it, treat it with care, or reject it.

**How the pieces fit.**

- **Make it small** — AtomBeam shrinks the data at the edge (near the sensor).
- **Send it** — it travels over the small or contested pipe (the grid).
- **Check it** — VeriGate makes sure the rebuilt data is exact and makes sense before
  anything acts on it.

**The honesty rule.** This whole project follows one strict rule: **say only what we can
prove.** Every claim is marked as either *real today* or *still to be built*. Big test
numbers are labeled as vendor-reported or made-up test data until real-world gear proves
them. This guide is part of that rule. The rest of it zooms in on **VeriGate** — the
checking chain — and shows exactly how to take it from a demo to a live system, and what
it would take to run it on a small device.

---

## 0. The simple version (start here)

VeriGate answers one question: **"Can I trust this message after it was decoded?"**

Think of a letter arriving at a guard post. The message goes through four steps.

1. **EDGE — the guard at the door.** A message comes out of the decoder. A small,
   fast checker (we call it the "gate") runs a short list of sanity tests on it. Is
   the format right? Is the value even possible? Does the message agree with itself?
   The gate then writes a short **receipt** that says what it saw. This takes only
   millionths of a second, and it never calls home.

2. **UPLINK — filing the receipt.** The receipt is sent to a central **logbook** so
   there is a record. Only messages that look odd (or a few picked at random) also
   send the full message along for a closer look.

3. **CORE — the second checker.** The central system does **not** just trust the
   receipt. It takes the *original message* and **does the whole check again from
   scratch.** If its answer matches the gate's answer, you now have two checkers that
   agree. This redo — not the receipt's stamp — is what really proves the message is
   sound.

4. **BRIDGE — telling a partner system.** If you want, the result can also be sent to
   an outside partner system (Guardian Posse). This stays **turned off** until two
   things are true: it is set up with a key here, *and* the partner agrees to accept
   it.

**The most important honesty point.** The receipt carries a `digest`. A digest is a
plain checksum — a short code worked out from the receipt. A checksum can tell you the
receipt **was not damaged by accident on the way over.** It **cannot** tell you **who
wrote it,** because anyone can work out the same code. "Was this changed by accident?"
and "Who really wrote this?" are two different questions. Today VeriGate answers the
first one with the digest, and it answers the second one by **redoing the check at the
core.** Signing each receipt with a private key (true proof of the writer) is listed
later as future work.

**What is real, and what is pretend, right now:**

| Thing | Today |
|---|---|
| The gate, the checks, and the scoring math | **Real** — runs with `pnpm demo:verigate` |
| The core redo + the logbook (the API) | **Real** — the server endpoints exist |
| The *messages* being checked | **Pretend** — hand-made test data (`makeTrack`) |
| The keys used to check codewords | **A demo key**, kept next to the code, not FIPS-approved |
| A real signature on each receipt | **Not built** — the core redo stands in for it |
| The `/bridge` web page | **Real (live)** — runs the chain in-browser against the local core; the outside link is reported as dormant (local-only) |
| The outside Guardian Posse link | **Off** — the far side returns "no" (HTTP 403) |
| The encode→queue→decode demo under a **real RTOS scheduler** | **Real — on a normal computer.** It runs under the FreeRTOS scheduler in its "simulator" mode (`make -C native/atombeam-codec-harness gate`). Not a real small device, not a timing or safety certificate. |
| Anything running on a **real small device** (on-target RTOS) | **Not built** — the demo above runs the real scheduler on a normal computer, not on device hardware. |

"Going live" means each team swaps one *pretend* thing for one *real* thing. The rest
of this guide is the exact list.

---

## 1. The shared shapes (what every team must agree on)

All three tiers use one shared set of message shapes (`@workspace/verigate-contract`).
The edge and the core do not import each other. They both import these shapes. Here are
the three that matter most for live data.

### 1.1 `PayloadEnvelope` — a decoded message handed to the gate
```
payloadId     a stable name for this decoded message
codebook      { id, version, sourceNode }   which codebook the decoder used
schemaId      which message type `data` is (for example, "link16.j2.2")
decodedAt     the time it was decoded (ISO-8601)
data          the decoded fields            ← TODAY: pretend
decodedBytes? how big the decoded message was   ← used as a sanity hint
codeword?     the keyed codeword proof (see 1.2)
```

### 1.2 `CodewordAttestation` (CRTA) — the *real* proof seam
```
keyId     which shared key the checker uses to re-figure the tag
bits      the codeword block the decoder read   ← TODAY: pretend hex
sequence  a count that goes up by one each block (locks the order, blocks replays)
tag       HMAC-SHA256(key, {codebookId, codebookVersion, bits, sequence})
```
An HMAC is a short code made with a shared secret key. Only someone with the key can
make it match. The encoder stamps the `tag`. When the message is decoded, the checker
works the tag out again from the codeword the decoder *actually read*, and accepts the
message only if the two match. Unlike the digest, this is a **keyed** link between the
codeword and the codebook. **What's real today:** the `bits` are made-up stand-ins, and
the key is a demo key kept right next to the code. A real system would hand out one key
per link, kept somewhere safe.

### 1.3 `AttestationReceipt` — what the gate writes
```
receiptId, contractVersion, inputHash (a code worked out from the whole message),
codebookVersion, checksRun[], verdict, confidence, latencyMicros, issuedAt,
digest    a checksum over the receipt body  ← proof of NO ACCIDENTAL DAMAGE, not proof of the writer
```
> The `digest` has no secret key, so anyone can fake it. It catches accidental damage.
> It does **not** catch forgery. Real proof of the writer (signing each receipt with a
> per-node Ed25519 key) is future work. Today the core's real proof comes from
> **redoing** the check, not from trusting this digest.

---

## 2. The step-by-step checklist

Only check a box when the item makes **real** data, not a stand-in.

### The one doorway (read this before the boxes)

Here is the whole idea in plain words. **Going live does not mean rebuilding the
system.** All the encoding and decoding goes through **one small doorway** — a single
adapter (in the on-device demo it is a file named `neurpac_codec.h`). Today a
**stand-in** codec sits behind that doorway. To go live you swap **only what stands
behind the doorway**, and it is really just **three things**:

1. **The decoder** sends its **real** decoded fields instead of made-up tracks.
2. **The encoder** sends its **real** keyed stamp (the CRTA) instead of made-up bits.
3. **The codebook** is the one the codec **actually used**, not a value typed in by hand.

Everything **in front of** the doorway — the queue, the gate, the checks, the
receipts, the web view — **stays exactly the same.** That is why the demo already
proves the plumbing: when AtomBeam sends the real codec and codebook, you drop in one
new file behind the doorway and relink. Nothing else has to change. The boxes below
are just that same swap, written out one team at a time.

### 2.1 Decoder team — send a real `PayloadEnvelope`
- [ ] Swap the made-up `makeTrack()` source for the real decoder output.
- [ ] Fill `data` with the **real decoded fields** (this is the main goal).
- [ ] Fill `codebook {id, version, sourceNode}` from the live codec — the codebook the
      decoder *actually* used, not a fixed value typed in.
- [ ] Fill `decodedBytes` with the real decoded size (it feeds the sanity hints).
- [ ] Fill `schemaId`, `decodedAt`, and `payloadId` from the real message.
- [ ] Capture the **real codeword `bits` that were read** and the `sequence` for the CRTA.

### 2.2 Encoder team — make a real CRTA
- [ ] When encoding, work out `tag = HMAC(key, {codebookId, codebookVersion, bits,
      sequence})` over the **real** codeword block and a `sequence` that goes up by one.
- [ ] Send `keyId` so the checker can find the matching key.
- [ ] Make sure `sequence` always goes up per link (this blocks replays).

### 2.3 SDK / key team
- [ ] Replace the demo key (kept next to the code) with **one key per link, handed out
      safely from somewhere else.** The `keyId` slot for this already exists.
- [ ] Add a way to rotate keys and to cancel them.
- [ ] Move off the software, non-FIPS HMAC if the job needs an approved crypto module.
- [ ] Wire the path: decoder → `verifyPayload(envelope)` → send the receipt to the core
      at `/verigate/receipts`. Include the full message when the verdict is
      `rejected` or `flagged`.
- [ ] (Future, for true writer proof) give each node a signing key and add a signature
      field, so receipts are **signed**, not just stamped with a digest.

### 2.4 Core / ops team
- [ ] Confirm `/verigate/receipts` and the deep-check endpoints can take the real load.
- [ ] Set the `VerifierConfig` / `VtsPolicy` from the **real** codec and protocol:
      which codebook versions to accept (current and older), the schema list, the check
      weights, `epsHard` / `epsSoft`, `rhoFloor`, and `fastPathBudgetMicros`.
- [ ] **Re-tune on real data.** Today's thresholds were set using made-up data. This is
      an honest pass-through — not numbers fit to a special test set.
- [ ] To turn on the BRIDGE: set `CROSS_PLATFORM_SSO_SECRET` on the core **and** get the
      partner's Fleet API to accept the link (today it returns "no", HTTP 403).

### 2.5 Flip the web page to live — **DONE**
- [x] Swapped the fixed numbers on `/bridge` for a real run: the edge gate runs
      in-browser (`verifyPayload`), the receipt is POSTed to `/verigate/receipts`,
      and the core independently re-derives the verdict via `/verigate/deep-check`.
      The bridge hop reads `/verigate/relay-status`.
- [x] Changed the "illustrative" and "proposed" labels to "live" labels for §1–§3.
- [x] Kept every honesty note: the telemetry is still synthetic (`makeTrack`), the
      digest is corruption-evidence not authentication, and the Guardian Posse
      relay stays dormant (local-only). The chain finishes locally with no relay.
- [ ] Remaining, unchanged: the telemetry becomes real only when the live codec
      swaps in behind the one doorway (§2.1–§2.3), and the outside link goes live
      only when the partner's Fleet API accepts it (§2.4).

---

## 3. Running it on a small device (the on-device port)

> **An honest starting point.** The `atombeam-codec-harness` in this repo proves two
> things on a normal build computer: the code *can* be moved to a small device, and the
> codec gives the right answers. It does **not** prove the code runs on a real device,
> and it is **not** a certificate for one. The SDK scanner gives **hints, not a
> certificate** (zero findings does not mean it is portable). The work below is a real
> embedded port, not a quick setting change.
>
> "RTOS" means a special operating system used in machines like planes, cars, and
> medical gear, where timing has to be exact.

### 3.1 A small, self-contained gate
- [x] Rebuild the gate in C/C++ (or Rust `no_std`) with **no memory grabbing on the hot
      path**, no operating system or standard library beyond the basics
      (`memcpy/memset/memmove/memcmp`), and usually no exceptions or RTTI. Use the
      harness's **allowlist** symbol and header scan as the boundary test. (An allowlist
      lists what *is* allowed. A blacklist lists what is banned — and a blacklist can
      pass while it quietly misses a real dependency.) **Done in this repo:** `abgate.cpp`
      does the seven checks, picks the verdict, runs the scoring math, and works out the
      message code and the digest. It pulls in **zero** outside symbols beyond the
      `memcpy/memmove/memset/memcmp` allowlist, and it includes only `<cstdint>` and
      `<cstddef>`. It builds under the same strict self-contained flags as the codec, and
      it is wired into the gate. The gate runs it on clean, stale, damaged, faked, and
      self-contradicting messages, and it checks that the verdicts and the confidence
      order come out right every time.
- [x] Drop the flexible message shapes: `data` becomes a **fixed-size, fixed-layout
      struct.** The JSON / Zod checks stay on the normal computer only. **Done in this
      repo:** the self-contained config uses fixed-size tables for codebooks, schemas,
      and rules, plus a fixed-size work buffer. Nothing grabs memory while it runs.
- [x] Make it **predictable**: the same input must always give the same output. The
      scoring math (a weighted average worked out in the log domain) needs careful,
      bounded math. Every check must take a bounded amount of work. **Done in this
      repo:** `ln` and `exp` are passed in by the caller through a small math table, the
      score is clamped to the range `[epsHard, 1]`, and the gate's own test confirms the
      digest, the receipt id, and the confidence stay the same across repeated runs.
- [ ] Measure the **worst-case run time on the real device** and confirm it fits the
      budget — not the normal computer's "within budget" flag. **Still to do:** the proof
      in this repo is on the build computer only. The on-device timing is not proven.

The self-contained gate is real and checked on the build computer:
`native/atombeam-codec-harness/include/abgate/abgate.hpp` (the interface) and
`native/atombeam-codec-harness/src/abgate.cpp` (the code). This is **not** running on an
RTOS. It locks in the on-device shape and logic, checked on the build computer. Steps
3.2 through 3.5 below are still needed for a real device.

### 3.1a The whole pipeline under a real RTOS scheduler (on the build computer)
- [x] Run the real work — encode → queue → decode — under an **actual RTOS
      scheduler**, not just as plain function calls. **Done in this repo:** a small
      program starts the **FreeRTOS** scheduler in its "simulator" mode on the build
      computer. One RTOS task encodes telemetry and puts each message on a **real RTOS
      queue**; a second RTOS task takes it off, runs the gate, decodes, and checks the
      message came back **bit-for-bit exact**. It also feeds in damaged and faked
      messages on purpose and confirms they are caught. This runs as part of
      `make -C native/atombeam-codec-harness gate`, writes a machine-readable record,
      and the `/rtos` web page shows the result.
- [x] Keep the swap doorway in place so a real codec drops in later. **Done in this
      repo:** all encode/decode goes through the one adapter file (`neurpac_codec.h`).
      Today a **stand-in** codec sits behind it; when AtomBeam sends the real codec you
      add one file and relink — the RTOS tasks, the queue, and the checks do not change.

> **Still honest about the limit — and where FreeRTOS fits.** This uses the **real
> FreeRTOS scheduler**, but in its **simulator mode on a normal build computer** — it
> is **not** running on a real small device, **not** a timing or memory-size proof, and
> **not** a safety certificate. Used this way, FreeRTOS is **free**, which fits grid and
> industrial-edge telemetry (for example the Energration "Compact the Grid" work) well.
> A **safety-certified** job — planes, or drones under DO-178C — needs a **paid,
> certified** RTOS such as SafeRTOS or VxWorks Cert Edition; free FreeRTOS cannot carry
> that certificate. Because **SafeRTOS is largely API-compatible with FreeRTOS**, this
> free demo is the on-ramp: prove it here for free, and graduate to the paid certified
> version when a funded program exists. (A cloud-only product such as the legal vertical
> runs on ordinary servers and needs no RTOS at all.)

### 3.2 Crypto on the device
- [ ] Provide HMAC-SHA256 (for the CRTA) and, for future signing, Ed25519, through a
      trusted embedded crypto path: mbedTLS, wolfSSL, or a **hardware crypto chip /
      secure element.** Today's HMAC is software and not FIPS-approved.
- [ ] Keep keys in **secure storage** (TrustZone or a secure element), not next to the
      code.
- [ ] Pass crypto in through the gate's function-pointer slot, so the gate core stays
      self-contained and the device picks the crypto it wants.

### 3.3 The on-device proof ladder (the real proof)
1. [ ] **Build clean** with the device's own toolchain and chip.
2. [ ] **Run the RTOS test suite:** Zephyr `ztest`/`twister`, ARM CMSIS-RTOS2, or the
       device's own set.
3. [ ] **Measure on real hardware:** worst-case run time, peak stack use, and ROM/RAM
       use — all within budget.
> Only after all three can you say "it runs on the device." The scan and the harness are
> the **first steps**, not the finish line.

### 3.4 Certificates belong to the device, not to AtomBeam
- [ ] If DO-178C, ASIL D, or EAL6+ is needed, that is each RTOS's own program (VxWorks
      Cert, QNX Safety, INTEGRITY-178). The gate copies those rules as test criteria; the
      codec does not magically inherit them. Keep AtomBeam's status
      (boundary / first-step / unproven / conditional) separate from the device's own
      certificate (certified / pursuing / qualifiable / uncertified).

### 3.5 Sending from a small, often-offline device
- [ ] `/verigate/receipts` expects HTTP and JSON. A small device that drops on and off
      the network needs a **small binary receipt and a store-and-forward queue** in the
      SDK. The "make it at the edge, send it when the network is back" idea already fits
      — the SDK adds the queue and the sending.

---

## 4. Honesty rules (do not soften these anywhere)

- The receipt **digest catches accidental damage. It does not prove the writer** (it can
  be faked).
- The CRTA is a keyed link, but today it uses a **demo key kept next to the code** and
  **made-up `bits`**, with a software, non-FIPS HMAC.
- The **core's redo** is the real proof, not the digest.
- The core's checkers are **fixed rules, not an AI / language model.** The tuning is an
  honest pass-through, not numbers fit to a special test set.
- The codec here is a **stand-in, not AtomBeam's real production codec.**
- The portability harness proves the code **can be moved and is correct on the build
  computer only.** The SDK scan gives **hints, not a certificate** — zero findings does
  not mean portable.
- The Guardian Posse link is **off** until it is keyed here and accepted by the partner.

---

*VG-BRIDGE-WP · rev. A — this describes planned and future work next to what works
today. Labels change only when the wiring is truly real.*
