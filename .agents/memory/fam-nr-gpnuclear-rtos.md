---
name: FAM-NR GPNuclear^RTOS
description: Nuclear RTOS governance chain — hub page, Nucleus bridge, and FAM-NS security hardening extension.
---

## FAM-NR — Nuclear RTOS Governance Chain
- **GP-#564–568**, PCM-CCCCLI–CCCCLV (stage: "preparing")
- 5 chains: NRAD-CR / NDOSE-CR / NFSS-CR / NALR-CR / NSCM-CR
- Composite root: NRGR-CR; Annual seal: NRSD-CR
- Hub page: `/gpnuclear-rtos` (atombeam-grid, GpNuclearRtos.tsx)
- Nucleus bridge: `/nucleus-nuclear-rtos` (NucleusNuclearRtos.tsx)
- Parent chains: TSOV→NRAD, ISRI→NDOSE, SFLT→NFSS, SILD→NALR, TPRF→NSCM
- GpNuclearRtos.tsx bug: setEvents callback param must be `evs` (not `prev`) — shadow bug

## FAM-NS — Nuclear Security Hardening
- **GP-#569–573**, PCM-CCCCLVI–CCCCLX (stage: "preparing")
- 5 inventions: NHWT / NPQC / NARP / NDPV / NFDC-CR
- Security page: `/nuclear-rtos-security` (NuclearRtosSecurity.tsx)
- Nav: Nucleus menu → ④ Readiness & Compliance → "Nuclear Security Hardening"
- **Next free: GP-#574, PCM-CCCCXLXI**

## Chain colors
- NRAD=GP_GOLD, NDOSE=LIME, NFSS=CYAN, NALR=RED_HOT, NSCM=VIOLET
- FAM-NS: NHWT=EMERALD, NPQC=VIOLET, NARP=ORANGE, NDPV=CYAN, NFDC=RED_HOT

## Key security posture
- NHWT-CR: TPM 2.0 / FIPS 140-3 HSM key derivation (HKDF)
- NPQC-CR: CNSA 2.0 SHA-384/512 hash-agile migration; extends PCM-XL HACR
- NARP-CR: monotonic hardware counter + ±30s timestamp window
- NDPV-CR: two independent RTOS cores must agree before any protective action
- NFDC-CR: any chain break = controlled plant shutdown (NFDC_HALT)

**Why:** "most secure RTOS" claim grounded in these 5 hardening layers on top of FAM-NR's 5 evidence chains.
