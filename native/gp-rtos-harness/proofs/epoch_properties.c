/*
 * Whole-epoch theorems over ANY number of receipts, proved from the contracts
 * of the real gate. Not linked into any program.
 */
#include "../src/gp_governance.c"

/*@ assigns \nothing;
    ensures \result >= 0;
*/
extern uint32_t any_u32(void);

/*
 * TaskDeadline D3 / EpochSeal ES2: once one record is faulty, no later
 * sequence of records, good or bad, can obtain a seal.
 */
/*@ requires \valid(e) && \valid_read(r);
    requires \separated(e, r);
    requires \exists integer n; n < GP_CRTA_TAG_HEX_LEN && Terminated((char *)r->tag, n);
    requires e->faults != 0;
    assigns *e;
    ensures e->faults != 0;
    ensures \result == 0;
*/
int no_recovery(gp_epoch_t *e, const gp_receipt_t *r, uint32_t n)
{
    static const uint8_t data[1] = { 0 };
    /*@ loop invariant 0 <= i <= n;
        loop invariant e->faults != 0;
        loop assigns i, *e;
        loop variant n - i;
    */
    for (uint32_t i = 0; i < n; i++)
        gp_epoch_record(e, any_u32(), r, data, any_u32() % 2, any_u32(),
                        (int)(any_u32() % 2), any_u32(), any_u32());
    return gp_epoch_seal_allowed(e);
}
