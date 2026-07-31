---
name: FAM-QGX Quadradisic Compute Governor
description: Dual-silicon governance chain — same PCM^RTOS CRTA on Pi/ARM and HPC GPU clusters simultaneously; GP-#1573–#1582.
---

# FAM-QGX — Quadradisic Governance eXecution Chain

**GP range:** #1573–#1582 (10 inventions)  
**PCM range:** DCCCCIII–DCCCCXII  
**Page:** `/quadradisic-compute` in guardian-qs  
**Next free GP:** #1583

## Invention codes
| Code | GP | Title |
|---|---|---|
| QGXAR-CR | #1573 | ARM/Pi Governance Receipt (NEON SIMD) |
| QGXCU-CR | #1574 | CUDA/GPU Governance Receipt (H100/A100) |
| QGXRO-CR | #1575 | ROCm/AMD Governance Receipt (MI300X) |
| QGXGA-CR | #1576 | Intel Gaudi Governance Receipt (Gaudi 3) |
| QGXSI-CR | #1577 | Silicon Invariance Receipt (codec ratio same across tiers) |
| QGXRM-CR | #1578 | Resource-Managed Attestation (FLOPS-adaptive path selection) |
| QGXMP-CR | #1579 | MPI-Parallel Governance (distributed CRTA across HPC nodes) |
| QGXTB-CR | #1580 | Training-Bound Attestation (epoch-by-epoch AI training governance) |
| QGXGF-CR | #1581 | Cross-Silicon Governance Fusion (Pi + HPC receipts → one head) |
| QGXSD-CR | #1582 | Quadradisic Execution Declaration (terminal chain receipt) |

## Core concept
The same HMAC-SHA256 CRTA chain runs natively on:
- **Pi / ARM**: 4-lane NEON SIMD, ~180 µs/receipt, 3–7 W
- **NVIDIA H100**: 1024 CUDA threads/block, ~4 µs/receipt (batch 64k)
- **AMD MI300X**: wave64 HIP kernel, ~3.8 µs/receipt (batch 64k)
- **Intel Gaudi 3**: TPC kernel, ~5 µs/receipt (batch 64k)

QGXGF-CR fuses all active tier τ_n heads into one anchor. QGXSI-CR proves the codec compression ratio is identical across tiers (silicon invariance).

## Cross-chain bridge
QGXSD-CR plugs into FAM-VSF as a compute-tier sub-receipt:
`QGXGF-CR → VSFGF-CR → VSFSD-CR` = one site declaration across every chip.

**Why:** Customers with Pi sensor meshes AND GPU inference clusters need one audit receipt, not two separate chains. The silicon-invariance proof (QGXSI-CR) is the differentiator — it proves governance semantics don't change across compute power budgets.
