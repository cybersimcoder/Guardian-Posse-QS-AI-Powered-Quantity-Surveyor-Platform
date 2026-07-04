/*
 * INTEGRITY_types.h — stub type definitions for Green Hills INTEGRITY-178C
 *
 * STRICT-HONESTY: These are structural stubs based on the public INTEGRITY-178C
 * API documentation. They allow the freestanding AtomBeam codec core to be
 * compiled in a simulated INTEGRITY execution model WITHOUT the real GHS
 * toolchain. No actual INTEGRITY kernel, no real Task/Activity scheduling,
 * no GHS runtime linkage.
 *
 * On a real INTEGRITY-178C target these types are provided by:
 *   INTEGRITY.h (GHS toolchain include path — not redistributable)
 *
 * DO NOT confuse a successful structural compile under these stubs with
 * a DO-178C Level A compliant build. Tool qualification, traceability, and
 * the GHS compiler's certification kit are required for that path.
 */

#ifndef INTEGRITY_TYPES_H
#define INTEGRITY_TYPES_H

#ifdef INTEGRITY_STUB_MODE
/*
 * ── Primitive types ──────────────────────────────────────────────────────────
 * Matches GHS INTEGRITY-178C kernel ABI (32-bit ARM/x86 target).
 */
typedef unsigned long       Value;
typedef unsigned long       IODevice;
typedef unsigned long *     Address;
typedef unsigned long       Boolean;
typedef Value               Error;
typedef unsigned long       Time;   /* microseconds */

/*
 * ── Opaque handle types ──────────────────────────────────────────────────────
 * In the real kernel these point to kernel-managed structures; stubs use
 * unsigned long handles so the compiler sees the same types.
 */
typedef struct Task_s *         Task;
typedef struct Object_s *       Object;
typedef struct Connection_s *   Connection;
typedef struct AddressSpace_s * AddressSpace;
typedef struct Activity_s *     Activity;

/*
 * ── Boolean constants ────────────────────────────────────────────────────────
 */
#define TRUE    1U
#define FALSE   0U

/*
 * ── Error codes ──────────────────────────────────────────────────────────────
 * A subset of the INTEGRITY error namespace; full list in GHS documentation.
 */
#define Success              ((Error)0x00U)
#define Failure              ((Error)0x01U)
#define InvalidOperation     ((Error)0x02U)
#define InvalidArgument      ((Error)0x03U)
#define ResourceExhausted    ((Error)0x04U)
#define TimeoutExpired       ((Error)0x05U)
#define AccessDenied         ((Error)0x06U)
#define NotSupported         ((Error)0x07U)

/*
 * ── Memory permission flags ──────────────────────────────────────────────────
 */
#define PERMISSION_READ      0x01U
#define PERMISSION_WRITE     0x02U
#define PERMISSION_EXECUTE   0x04U

/*
 * ── I/O device handle for debug console ─────────────────────────────────────
 */
#define DebugDevice  ((IODevice)0U)

/*
 * ── Event masks ──────────────────────────────────────────────────────────────
 */
#define EVENT_COMPLETE       0x00000001U
#define EVENT_ERROR          0x00000002U
#define EVENT_DATA_READY     0x00000004U
#define EVENT_SHUTDOWN       0x00000008U

#endif /* INTEGRITY_STUB_MODE */
#endif /* INTEGRITY_TYPES_H */
