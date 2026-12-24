#include "gp_governance.h"
#include "gp_sha256.h"

/*
 * The ACSL comments are machine-checked contracts (proofs/run-proofs.sh).
 * Tag handling is bounded and local so that it can be proved.
 */

/*@ predicate Terminated{L}(char *s, integer n) =
      0 <= n && \valid_read(s + (0 .. n)) && s[n] == 0 &&
      (\forall integer i; 0 <= i < n ==> s[i] != 0);

    predicate SameTag{L}(char *a, char *b) =
      \exists integer n; 0 <= n < GP_CRTA_TAG_HEX_LEN && a[n] == 0 &&
        (\forall integer i; 0 <= i <= n ==> a[i] == b[i]) &&
        (\forall integer i; 0 <= i < n ==> a[i] != 0);
*/

/*@ requires \valid_read(a + (0 .. GP_CRTA_TAG_HEX_LEN - 1));
    requires \valid_read(b + (0 .. GP_CRTA_TAG_HEX_LEN - 1));
    assigns \nothing;
    ensures \result == 0 || \result == 1;
    ensures \result == 1 <==> SameTag(a, b);
*/
static int tag_equal(const char *a, const char *b)
{
    /*@ loop invariant 0 <= i <= GP_CRTA_TAG_HEX_LEN;
        loop invariant \forall integer k; 0 <= k < i ==> a[k] == b[k] && a[k] != 0;
        loop assigns i;
        loop variant GP_CRTA_TAG_HEX_LEN - i;
    */
    for (int i = 0; i < GP_CRTA_TAG_HEX_LEN; i++) {
        if (a[i] != b[i]) return 0;
        if (a[i] == '\0') return 1;
    }
    return 0;
}

/* Copy at most 64 characters of src and zero-fill the rest of dst. */
/*@ requires \valid(dst + (0 .. GP_CRTA_TAG_HEX_LEN - 1));
    requires \exists integer n; Terminated((char *)src, n);
    requires \forall integer n; Terminated((char *)src, n) ==>
               \separated(dst + (0 .. GP_CRTA_TAG_HEX_LEN - 1), src + (0 .. n));
    assigns dst[0 .. GP_CRTA_TAG_HEX_LEN - 1];
    ensures dst[GP_CRTA_TAG_HEX_LEN - 1] == 0;
    ensures \forall integer n; Terminated{Pre}((char *)src, n) && n < GP_CRTA_TAG_HEX_LEN ==>
              (\forall integer k; 0 <= k <= n ==> dst[k] == \at(src[k], Pre));
*/
static void tag_copy(char *dst, const char *src)
{
    int i = 0;
    /*@ loop invariant 0 <= i <= GP_CRTA_TAG_HEX_LEN - 1;
        loop invariant \forall integer k; 0 <= k < i ==> src[k] != 0 && dst[k] == src[k];
        loop invariant \forall integer n; Terminated{Pre}((char *)src, n) ==> i <= n;
        loop assigns i, dst[0 .. GP_CRTA_TAG_HEX_LEN - 1];
        loop variant GP_CRTA_TAG_HEX_LEN - 1 - i;
    */
    for (; i < GP_CRTA_TAG_HEX_LEN - 1 && src[i] != '\0'; i++)
        dst[i] = src[i];
    /*@ ghost int copied = i; */
    /*@ loop invariant copied <= i <= GP_CRTA_TAG_HEX_LEN;
        loop invariant \forall integer k; 0 <= k < copied ==> dst[k] == \at(src[k], Pre);
        loop invariant \forall integer k; copied <= k < i ==> dst[k] == 0;
        loop assigns i, dst[0 .. GP_CRTA_TAG_HEX_LEN - 1];
        loop variant GP_CRTA_TAG_HEX_LEN - i;
    */
    for (; i < GP_CRTA_TAG_HEX_LEN; i++)
        dst[i] = '\0';
}

/*@ requires \valid(e);
    requires genesis_tag == \null || (\exists integer n; Terminated((char *)genesis_tag, n));
    requires genesis_tag != \null ==> \forall integer n; Terminated((char *)genesis_tag, n) ==>
               \separated(e, genesis_tag + (0 .. n));
    assigns *e;
    ensures e->expected == expected && e->next_seq == first_seq;
    ensures e->accepted == 0 && e->faults == 0;
    ensures e->head_tag[GP_CRTA_TAG_HEX_LEN - 1] == 0;
*/
void gp_epoch_init(gp_epoch_t *e, uint32_t expected, uint32_t first_seq,
                   const char *genesis_tag)
{
    e->expected = expected;
    e->accepted = 0;
    e->next_seq = first_seq;
    e->faults   = 0;
    if (genesis_tag) {
        tag_copy(e->head_tag, genesis_tag);
    } else {
        const char fallback[] = "genesis";
        /*@ assert Terminated((char *)&fallback[0], 7); */
        tag_copy(e->head_tag, fallback);
    }
}

/* TaskDeadline D1-D2: on time exactly when elapsed <= budget. */
/*@ assigns \nothing;
    ensures \result == 1 <==> elapsed_ticks <= budget_ticks;
    ensures \result == 0 <==> elapsed_ticks > budget_ticks;
*/
int gp_task_on_time(uint32_t budget_ticks, uint32_t elapsed_ticks)
{
    return elapsed_ticks <= budget_ticks;
}

/*@ logic integer HexDigit(integer v) = v < 10 ? '0' + v : 'a' + (v - 10);

    predicate HashIs{L}(uint8_t *data, integer len, char *hex) =
      hex[2 * GP_SHA256_DIGEST_SIZE] == 0 &&
      (\forall integer i; 0 <= i < GP_SHA256_DIGEST_SIZE ==>
         hex[2 * i]     == HexDigit(Sha256Byte(data, len, i) / 16) &&
         hex[2 * i + 1] == HexDigit(Sha256Byte(data, len, i) % 16));
*/
/*@ requires len == 0 || \valid_read(data + (0 .. len - 1));
    requires \valid_read(hex + (0 .. 2 * GP_SHA256_DIGEST_SIZE));
    assigns \nothing;
    ensures \result == 0 || \result == 1;
    ensures \result == 1 <==> HashIs((uint8_t *)data, len, (char *)hex);
*/
static int bytes_match_hex(const uint8_t *data, uint32_t len, const char *hex)
{
    static const char digits[] = "0123456789abcdef";
    uint8_t hash[GP_SHA256_DIGEST_SIZE];
    gp_sha256(data, len, hash);
    /*@ loop invariant 0 <= i <= GP_SHA256_DIGEST_SIZE;
        loop invariant \forall integer k; 0 <= k < i ==>
          hex[2 * k]     == HexDigit(hash[k] / 16) &&
          hex[2 * k + 1] == HexDigit(hash[k] % 16);
        loop assigns i;
        loop variant GP_SHA256_DIGEST_SIZE - i;
    */
    for (int i = 0; i < (int)GP_SHA256_DIGEST_SIZE; i++)
        if (hex[i * 2] != digits[hash[i] / 16] ||
            hex[i * 2 + 1] != digits[hash[i] % 16])
            return 0;
    return hex[2 * GP_SHA256_DIGEST_SIZE] == '\0';
}

/*
 * The exact meaning of each fault bit, and the only state change allowed.
 * RtosChain RC1/RC4: an accepted receipt advances the sequence by exactly one
 * and never wraps. TaskDeadline D3: faults are only ever added.
 */
/*@ predicate Overrun(integer budget, integer elapsed) = elapsed > budget;

    predicate BadSequence{L}(gp_epoch_t *e, integer seq, gp_receipt_t *r) =
      seq != e->next_seq || e->next_seq == UINT32_MAX ||
      e->accepted >= e->expected ||
      !SameTag((char *)r->prev_tag, (char *)e->head_tag);

    predicate BadIntegrity{L}(gp_receipt_t *r, uint8_t *data, integer len,
                              integer original) =
      TagVerdict(r) == 0 || r->input_size != original ||
      r->output_size != len || !HashIs(data, len, (char *)r->output_hash);
*/
/*@ requires \valid(e) && \valid_read(encode_receipt);
    requires \separated(e, encode_receipt);
    requires compressed_len == 0 || \valid_read(compressed + (0 .. compressed_len - 1));
    requires \separated(e, compressed + (0 .. compressed_len - 1));
    requires \exists integer n; n < GP_CRTA_TAG_HEX_LEN && Terminated((char *)encode_receipt->tag, n);
    assigns e->faults, e->accepted, e->next_seq, e->head_tag[0 .. GP_CRTA_TAG_HEX_LEN - 1];

    ensures overrun:   (\result & GP_FAULT_OVERRUN) != 0 <==>
                         Overrun(budget_ticks, elapsed_ticks);
    ensures sequence:  (\result & GP_FAULT_SEQUENCE) != 0 <==>
                         BadSequence{Pre}(e, seq, (gp_receipt_t *)encode_receipt);
    ensures integrity: (\result & GP_FAULT_INTEGRITY) != 0 <==>
                         BadIntegrity{Pre}((gp_receipt_t *)encode_receipt,
                           (uint8_t *)compressed, compressed_len, original_len);
    ensures roundtrip: (\result & GP_FAULT_ROUNDTRIP) != 0 <==> roundtrip_ok == 0;
    ensures range:     \result < 16;

    ensures sticky:    e->faults == (\old(e->faults) | \result);
    ensures voided:    \old(e->faults) != 0 || \result != 0 ==> e->faults != 0;
    ensures accept:    \result == 0 ==>
                         e->accepted == \old(e->accepted) + 1 &&
                         e->next_seq == \old(e->next_seq) + 1 &&
                         \old(e->accepted) < e->expected;
    ensures reject:    \result != 0 ==>
                         e->accepted == \old(e->accepted) &&
                         e->next_seq == \old(e->next_seq) &&
                         (\forall integer i; 0 <= i < GP_CRTA_TAG_HEX_LEN ==>
                            e->head_tag[i] == \old(e->head_tag[i]));
*/
uint32_t gp_epoch_record(gp_epoch_t *e, uint32_t seq,
                         const gp_receipt_t *encode_receipt,
                         const uint8_t *compressed, uint32_t compressed_len,
                         uint32_t original_len, int roundtrip_ok,
                         uint32_t budget_ticks, uint32_t elapsed_ticks)
{
    uint32_t faults = 0;

    if (!gp_task_on_time(budget_ticks, elapsed_ticks)) faults |= GP_FAULT_OVERRUN;

    /* prev_tag is inside the HMAC, so the chain link is authenticated. */
    if (seq != e->next_seq || e->next_seq == UINT32_MAX ||
        e->accepted >= e->expected ||
        !tag_equal(encode_receipt->prev_tag, e->head_tag))
        faults |= GP_FAULT_SEQUENCE;

    if (!gp_crta_verify_tag(encode_receipt) ||
        encode_receipt->input_size != original_len ||
        encode_receipt->output_size != compressed_len ||
        !bytes_match_hex(compressed, compressed_len, encode_receipt->output_hash))
        faults |= GP_FAULT_INTEGRITY;

    if (!roundtrip_ok) faults |= GP_FAULT_ROUNDTRIP;

    e->faults |= faults;
    if (faults == 0) {
        e->accepted++;
        e->next_seq++;
        tag_copy(e->head_tag, encode_receipt->tag);
    }
    return faults;
}

/* EpochSeal ES1-ES2, strengthened: a seal needs a fault-free, full epoch. */
/*@ requires \valid_read(e);
    assigns \nothing;
    ensures \result == 0 || \result == 1;
    ensures \result == 1 <==>
              e->faults == 0 && e->expected > 0 && e->accepted == e->expected;
*/
int gp_epoch_seal_allowed(const gp_epoch_t *e)
{
    return e->faults == 0 && e->expected > 0 && e->accepted == e->expected;
}

/* EpochSeal ES3-ES4: every seal must be valid, and there must be one. */
/*@ requires seal_valid == \null || count == 0 || \valid_read(seal_valid + (0 .. count - 1));
    assigns \nothing;
    ensures \result == 0 || \result == 1;
    ensures \result == 1 <==>
              seal_valid != \null && count > 0 &&
              (\forall integer i; 0 <= i < count ==> seal_valid[i] != 0);
*/
int gp_sovereignty_allowed(const int *seal_valid, uint32_t count)
{
    if (!seal_valid || count == 0) return 0;
    /*@ loop invariant 0 <= i <= count;
        loop invariant \forall integer k; 0 <= k < i ==> seal_valid[k] != 0;
        loop assigns i;
        loop variant count - i;
    */
    for (uint32_t i = 0; i < count; i++)
        if (!seal_valid[i]) return 0;
    return 1;
}
