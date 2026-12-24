/*
 * gp_governance.h — fail-closed epoch gate.
 *
 * Runtime counterpart of the formal/GPRTOS models (tested, not proved to
 * refine them):
 *   TaskDeadline_Properties: on time iff elapsed <= budget; one overrun voids
 *                            the epoch and nothing clears it.
 *   EpochSeal_Properties:    a seal only for a safe epoch; sovereignty only if
 *                            every seal is valid. Stricter than the model: an
 *                            empty or short epoch is never sealed.
 *   RtosChain_Properties:    sequence numbers advance by exactly one.
 *
 * Deadlines are checked after the work finishes. This is not preemption,
 * enforcement of a running task, or worst-case timing analysis.
 */
#ifndef GP_GOVERNANCE_H
#define GP_GOVERNANCE_H

#include <stdint.h>
#include "gp_crta.h"

enum {
    GP_FAULT_OVERRUN   = 1u,  /* deadline missed                              */
    GP_FAULT_SEQUENCE  = 2u,  /* dropped, repeated, reordered or unchained    */
    GP_FAULT_INTEGRITY = 4u,  /* bad tag, or bytes differ from the receipt    */
    GP_FAULT_ROUNDTRIP = 8u   /* decoded output does not match the input      */
};

typedef struct {
    uint32_t expected;                   /* receipts needed before a seal */
    uint32_t accepted;
    uint32_t next_seq;
    char     head_tag[GP_CRTA_TAG_HEX_LEN];
    uint32_t faults;                     /* sticky for the whole epoch    */
} gp_epoch_t;

void gp_epoch_init(gp_epoch_t *e, uint32_t expected, uint32_t first_seq,
                   const char *genesis_tag);

int gp_task_on_time(uint32_t budget_ticks, uint32_t elapsed_ticks);

/* Check one encode receipt and its payload. Returns this record's fault bits. */
uint32_t gp_epoch_record(gp_epoch_t *e, uint32_t seq,
                         const gp_receipt_t *encode_receipt,
                         const uint8_t *compressed, uint32_t compressed_len,
                         uint32_t original_len, int roundtrip_ok,
                         uint32_t budget_ticks, uint32_t elapsed_ticks);

int gp_epoch_seal_allowed(const gp_epoch_t *e);

/* 1 only if there is at least one seal and every seal is valid. */
int gp_sovereignty_allowed(const int *seal_valid, uint32_t count);

#endif /* GP_GOVERNANCE_H */
