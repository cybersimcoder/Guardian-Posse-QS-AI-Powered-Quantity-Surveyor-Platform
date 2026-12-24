/*
 * gp_nc2.c — NC2-LZ77 Codec — Guardian Posse IP
 * FAM-NL: GP-#637 (NLEN-CR) / GP-#638 (NLDE-CR)
 *
 * Pure C implementation matching nucleusLz77.ts exactly:
 *   - 32KB sliding window
 *   - Depth-16 hash-chain match finder
 *   - Flag-byte + token block format (NC2 header)
 *
 * Thread-safety: gp_nc2_encode() uses file-static tables — single task only.
 * gp_nc2_decode() is reentrant.
 */

#include "gp_nc2.h"
#include <stdint.h>
#include <string.h>

/* ── File-static hash tables (256 KB total — NOT on the task stack) ─────────*/
static int32_t gp_head[NC2_WINDOW_SIZE];   /* hash → last seen position   */
static int32_t gp_chain[NC2_WINDOW_SIZE];  /* position → previous same-hash position */

/* ── 3-byte multiplicative hash — identical to mhash() in nucleusLz77.ts ── */
/*@ requires \valid_read(p + (0 .. 2));
    assigns \nothing;
    ensures \result < NC2_WINDOW_SIZE;
*/
static uint16_t nc2_hash(const uint8_t *p)
{
#ifdef GP_CBMC_ANY_HASH   /* proof only: every bucket choice, not just this hash */
    extern uint16_t nondet_bucket(void);
    (void)p;
    return (uint16_t)(nondet_bucket() & NC2_WINDOW_MASK);
#endif
    uint32_t h = ((uint32_t)p[0] * 0x10450405u) ^ (uint32_t)p[1] ^ (uint32_t)p[2];
    return (uint16_t)(h & NC2_WINDOW_MASK);
}

/* ── Encode ────────────────────────────────────────────────────────────────── */
/*
 * Proved for all input sizes and contents: no out-of-bounds access, no integer
 * overflow, terminates, and never reports more bytes than the buffer holds.
 */
/*@ requires in == \null || \valid_read(in + (0 .. in_len - 1));
    requires out == \null || \valid(out + (0 .. out_cap - 1));
    requires in != \null && out != \null ==>
               \separated(in + (0 .. in_len - 1), out + (0 .. out_cap - 1));
    requires in != \null && out != \null ==>
               \separated(in + (0 .. in_len - 1), gp_head + (0 .. NC2_WINDOW_SIZE - 1),
                           gp_chain + (0 .. NC2_WINDOW_SIZE - 1));
    requires in != \null && out != \null ==>
               \separated(out + (0 .. out_cap - 1), gp_head + (0 .. NC2_WINDOW_SIZE - 1),
                           gp_chain + (0 .. NC2_WINDOW_SIZE - 1));
    assigns out[0 .. out_cap - 1], gp_head[0 .. NC2_WINDOW_SIZE - 1],
            gp_chain[0 .. NC2_WINDOW_SIZE - 1];
    ensures \result == -1 || NC2_HEADER_SIZE <= \result <= out_cap;
*/
int gp_nc2_encode(const uint8_t *in, uint32_t in_len,
                  uint8_t *out, uint32_t out_cap)
{
    if (!in || !out) return -1;
    if (out_cap < NC2_HEADER_SIZE) return -1;
    if (in_len > NC2_MAX_INPUT) return -1;     /* keeps positions in int32 */
    if (out_cap > (uint32_t)INT32_MAX) out_cap = (uint32_t)INT32_MAX;

    /* NC2 header: magic + reserved + uint32LE original length */
    out[0] = NC2_MAGIC0;  out[1] = NC2_MAGIC1;
    out[2] = NC2_MAGIC2;  out[3] = 0x00;
    out[4] = (uint8_t)(in_len);
    out[5] = (uint8_t)(in_len >> 8);
    out[6] = (uint8_t)(in_len >> 16);
    out[7] = (uint8_t)(in_len >> 24);

    if (in_len == 0) return (int)NC2_HEADER_SIZE;

    /* Initialise hash tables to "empty" (-1) */
#ifdef __CPROVER__   /* same effect as the loop, in a form CBMC can solve */
    __CPROVER_array_set(gp_head, (int32_t)-1);
    __CPROVER_array_set(gp_chain, (int32_t)-1);
#else
    /*@ loop invariant 0 <= i <= NC2_WINDOW_SIZE;
        loop assigns i, gp_head[0 .. NC2_WINDOW_SIZE - 1], gp_chain[0 .. NC2_WINDOW_SIZE - 1];
        loop variant NC2_WINDOW_SIZE - i;
    */
    for (uint32_t i = 0; i < NC2_WINDOW_SIZE; i++) {
        gp_head[i]  = -1;
        gp_chain[i] = -1;
    }
#endif

    uint32_t op = NC2_HEADER_SIZE;   /* output cursor */
    uint32_t ip = 0;                 /* input cursor  */

    /*@ loop invariant 0 <= ip <= in_len;
        loop invariant NC2_HEADER_SIZE <= op <= out_cap;
        loop assigns ip, op, out[0 .. out_cap - 1], gp_head[0 .. NC2_WINDOW_SIZE - 1],
                     gp_chain[0 .. NC2_WINDOW_SIZE - 1];
        loop variant in_len - ip;
    */
    while (ip < in_len) {
        /* Reserve one byte for the flag byte of this token block */
        if (op >= out_cap) return -1;
        uint32_t flag_pos = op++;
        uint8_t  flag     = 0;

        /*@ loop invariant 0 <= bit <= 8;
            loop invariant \at(ip, LoopEntry) <= ip <= in_len;
            loop invariant bit > 0 ==> \at(ip, LoopEntry) < ip;
            loop invariant NC2_HEADER_SIZE <= op <= out_cap;
            loop invariant flag_pos < op;
            loop assigns bit, ip, op, flag, out[0 .. out_cap - 1],
                         gp_head[0 .. NC2_WINDOW_SIZE - 1], gp_chain[0 .. NC2_WINDOW_SIZE - 1];
            loop variant 8 - bit;
        */
        for (int bit = 0; bit < 8 && ip < in_len; bit++) {
            int emit_match = 0;

            /* ── Match search ─────────────────────────────────────────────── */
            if (ip + (uint32_t)NC2_MIN_MATCH <= in_len) {
                uint16_t h   = nc2_hash(in + ip);
                int32_t  pos = gp_head[h];
                int      blen = 0;
                int32_t  boff = 0;

                /*@ loop invariant 0 <= d <= NC2_CHAIN_DEPTH;
                    loop invariant 0 <= blen <= NC2_MAX_MATCH && blen <= in_len - ip;
                    loop invariant blen > 0 ==> 1 <= boff <= NC2_WINDOW_SIZE;
                    loop assigns d, pos, blen, boff;
                    loop variant NC2_CHAIN_DEPTH - d;
                */
                for (int d = 0; d < NC2_CHAIN_DEPTH && pos >= 0; d++) {
                    int32_t dist = (int32_t)ip - pos;
                    if (dist <= 0 || dist > (int32_t)NC2_WINDOW_SIZE) break;

                    int mmax = (int)(in_len - ip);
                    if (mmax > NC2_MAX_MATCH) mmax = NC2_MAX_MATCH;

                    /*@ assert 0 <= pos < ip; */
                    /*@ assert 0 <= mmax <= in_len - ip; */

                    /* Count matching bytes */
                    const uint8_t *src = in + (uint32_t)pos;
                    const uint8_t *cur = in + ip;
                    int mlen = 0;
                    /*@ loop invariant 0 <= mlen <= mmax;
                        loop assigns mlen;
                        loop variant mmax - mlen;
                    */
                    while (mlen < mmax && src[mlen] == cur[mlen]) mlen++;

                    if (mlen > blen) {
                        blen = mlen;
                        boff = dist;
                        if (blen == NC2_MAX_MATCH) break;
                    }
                    pos = gp_chain[(uint32_t)pos & NC2_WINDOW_MASK];
                }

                if (blen >= NC2_MIN_MATCH) {
                    /* Emit match token: 2-byte offset (LE, value = dist-1) + 1-byte len-3 */
                    if (out_cap - op < 3u) return -1;      /* cannot wrap */
                    flag |= (uint8_t)(1u << bit);
                    uint16_t off16 = (uint16_t)((uint32_t)boff - 1u);
                    out[op++] = (uint8_t)(off16 & 0xFFu);
                    out[op++] = (uint8_t)(off16 >> 8);
                    out[op++] = (uint8_t)((uint32_t)blen - (uint32_t)NC2_MIN_MATCH);

                    /* Update hash chain for every position in the matched span */
                    /*@ loop invariant 0 <= k <= blen;
                        loop assigns k, gp_head[0 .. NC2_WINDOW_SIZE - 1],
                                     gp_chain[0 .. NC2_WINDOW_SIZE - 1];
                        loop variant blen - k;
                    */
                    for (int k = 0; k < blen; k++) {
                        uint32_t pi = ip + (uint32_t)k;
                        if (pi + (uint32_t)NC2_MIN_MATCH <= in_len) {
                            uint16_t hk = nc2_hash(in + pi);
                            gp_chain[pi & NC2_WINDOW_MASK] = gp_head[hk];
                            gp_head[hk] = (int32_t)pi;
                        }
                    }
                    ip += (uint32_t)blen;
                    emit_match = 1;
                }
            }

            /* ── Literal token ────────────────────────────────────────────── */
            if (!emit_match) {
                if (op >= out_cap) return -1;
                out[op++] = in[ip];
                /* flag bit stays 0 for literal */
                if (ip + (uint32_t)NC2_MIN_MATCH <= in_len) {
                    uint16_t h = nc2_hash(in + ip);
                    gp_chain[ip & NC2_WINDOW_MASK] = gp_head[h];
                    gp_head[h] = (int32_t)ip;
                }
                ip++;
            }
        } /* for bit */

        out[flag_pos] = flag;
    } /* while ip < in_len */

    return (int)op;
}

/* ── Decode ────────────────────────────────────────────────────────────────── */
/*
 * Proved for all input sizes and all byte values (proofs/run-proofs.sh): no
 * out-of-bounds access, terminates, and a success is exactly the declared size.
 * Not proved: that decoding recovers what the encoder was given.
 */
/*@ requires in == \null || \valid_read(in + (0 .. in_len - 1));
    requires out == \null || \valid(out + (0 .. out_cap - 1));
    requires in != \null && out != \null ==>
               \separated(in + (0 .. in_len - 1), out + (0 .. out_cap - 1));
    assigns out[0 .. out_cap - 1];
    ensures \result >= -1;
    ensures \result >= 0 ==> \result <= out_cap && in_len >= NC2_HEADER_SIZE &&
      \result == \at(in[4] + 256 * in[5] + 65536 * in[6] + 16777216 * in[7], Pre);
*/
int gp_nc2_decode(const uint8_t *in, uint32_t in_len,
                  uint8_t *out, uint32_t out_cap)
{
    if (!in || !out) return -1;
    if (in_len < NC2_HEADER_SIZE) return -1;

    /* Verify magic */
    if (in[0] != NC2_MAGIC0 || in[1] != NC2_MAGIC1 || in[2] != NC2_MAGIC2)
        return -1;

    /* Read original length from header */
    /* little-endian; written as arithmetic so the provers can bound it */
    uint32_t orig_len = (uint32_t)in[4]
                      + 256u * (uint32_t)in[5]
                      + 65536u * (uint32_t)in[6]
                      + 16777216u * (uint32_t)in[7];

    if (orig_len > out_cap || orig_len > (uint32_t)INT32_MAX) return -1;
    if (orig_len == 0)      return 0;

    uint32_t ip = NC2_HEADER_SIZE;
    uint32_t op = 0;

    /*@ loop invariant NC2_HEADER_SIZE <= ip <= in_len;
        loop invariant 0 <= op <= orig_len;
        loop assigns ip, op, out[0 .. out_cap - 1];
        loop variant in_len - ip;
    */
    while (op < orig_len) {
        if (ip >= in_len) return -1;
        uint8_t flag = in[ip++];

        /*@ loop invariant 0 <= bit <= 8;
            loop invariant \at(ip, LoopEntry) <= ip <= in_len;
            loop invariant 0 <= op <= orig_len;
            loop assigns bit, ip, op, out[0 .. out_cap - 1];
            loop variant 8 - bit;
        */
        for (int bit = 0; bit < 8 && op < orig_len; bit++) {
            if (flag & (uint8_t)(1u << bit)) {
                /* ── Match token ─────────────────────────────────────────── */
                if (in_len - ip < 3u) return -1;   /* cannot wrap */
                uint16_t off16 = (uint16_t)((uint32_t)in[ip] + 256u * (uint32_t)in[ip + 1]);
                uint8_t  lm3   = in[ip + 2];
                ip += 3;

                uint32_t dist = (uint32_t)off16 + 1u;
                uint32_t mlen = (uint32_t)lm3 + (uint32_t)NC2_MIN_MATCH;

                if (dist > op) return -1;  /* offset past start of output */
                if (mlen > orig_len - op) return -1; /* past the declared size */
                uint32_t src = op - dist;
                /*@ loop invariant 0 <= k <= mlen;
                    loop invariant op == \at(op, LoopEntry) + k;
                    loop invariant op <= orig_len;
                    loop assigns k, op, out[0 .. out_cap - 1];
                    loop variant mlen - k;
                */
                for (uint32_t k = 0; k < mlen; k++) {
                    if (op >= out_cap) return -1;
                    out[op++] = out[src + k];  /* may self-reference (run-length) */
                }
            } else {
                /* ── Literal token ───────────────────────────────────────── */
                if (ip >= in_len || op >= out_cap) return -1;
                out[op++] = in[ip++];
            }
        }
    }
    return (int)op;
}

/* ── Peek at original size ─────────────────────────────────────────────────── */
/*@ requires in == \null || \valid_read(in + (0 .. in_len - 1));
    assigns \nothing;
*/
uint32_t gp_nc2_original_size(const uint8_t *in, uint32_t in_len)
{
    if (!in || in_len < NC2_HEADER_SIZE) return (uint32_t)-1;
    if (in[0] != NC2_MAGIC0 || in[1] != NC2_MAGIC1 || in[2] != NC2_MAGIC2)
        return (uint32_t)-1;
    return (uint32_t)in[4]
         | ((uint32_t)in[5] << 8)
         | ((uint32_t)in[6] << 16)
         | ((uint32_t)in[7] << 24);
}
