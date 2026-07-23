---
name: RTOS Certainty Extension
description: Five inventions that close governance gaps exclusive to RTOS environments — clock, context switch, ISR data, watchdog, static allocation. GP-#704–#708, PCM-DXCI–DXCV.
---

# RTOS Certainty Extension

**GP-#704–#708 · PCM-DXCI–DXCV**
**Patent ceiling before this session: GP-#703, PCM-DXC**
**New ceiling: GP-#708, PCM-DXCV**
**Next free: GP-#709, PCM-DXCVI**

## Distribution across pages

| Abbrev | PCM | GP | Added to page | RTOS gap closed |
|--------|-----|----|---------------|-----------------|
| RTGC | PCM-DXCI   | GP-#704 | AiGovernerRtos.tsx | The tick drives every receipt — so the tick is itself governed |
| SCBT | PCM-DXCII  | GP-#705 | AiGovernerRtos.tsx | Context switch between governed/ungoverned execution — chain continuous through preemption |
| IRTG | PCM-DXCIII | GP-#706 | AiGovernerRtos.tsx | ISR OUTPUT provenance — hardware-to-inference data lineage; distinct from ISRI-CR (execution) |
| WDGR | PCM-DXCIV  | GP-#707 | RtosAgnosticWrapper.tsx | Watchdog service is a receipted governance event — WDGR_ANOMALY if unexpected task services it |
| SAGT | PCM-DXCV   | GP-#708 | RtosAgnosticWrapper.tsx | Static allocation topology sealed at boot — SAGT_VIOLATION at any deviation |

## Page updates
- AiGovernerRtos.tsx: new section "The Clock. The Switch. The Wire." (3-card grid, md:grid-cols-3); patent strip updated to "7 Patent Applications"
- RtosAgnosticWrapper.tsx: WDGR + SAGT appended to INVENTIONS array; hero badges updated to "GP-#645–#648 · #707–#708" and "PCM-DXXXII–DXXXV · DXCIV–DXCV"

## Key insight
These 5 can ONLY be invented if you OWN the RTOS layer. They don't exist for governance wrappers around black-box kernels:
- RTGC: requires access to the tick source before any scheduled task runs
- SCBT: requires intercepting the scheduler context switch — not possible in user-space wrappers
- IRTG: requires running code IN ISR context — only possible with kernel-level access
- WDGR: requires intercepting the watchdog service register before the kernel writes it
- SAGT: requires knowing the full static allocation topology at boot

## IRTG vs ISRI-CR distinction (important)
- ISRI-CR (GP-#545): governs ISR EXECUTION — registration, entry/exit events, WCET budget, lifecycle
- IRTG (GP-#706): governs ISR DATA OUTPUT — provenance of data handed from ISR to task via queue/mailbox
- These are complementary, not overlapping. Both are needed for complete ISR governance.
