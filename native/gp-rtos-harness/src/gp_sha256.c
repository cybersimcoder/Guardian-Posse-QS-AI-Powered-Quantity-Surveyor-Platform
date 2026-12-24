/*
 * gp_sha256.c — SHA-256 (FIPS 180-4) + HMAC-SHA-256 (RFC 2104)
 *
 * Zero external dependencies. Implements the published federal standard.
 * Algorithm is public domain; this file is GP IP as part of the CRTA chain.
 */

#include "gp_sha256.h"

/* ── FIPS 180-4 constants ────────────────────────────────────────────────── */
static const uint32_t K[64] = {
    0x428a2f98u, 0x71374491u, 0xb5c0fbcfu, 0xe9b5dba5u,
    0x3956c25bu, 0x59f111f1u, 0x923f82a4u, 0xab1c5ed5u,
    0xd807aa98u, 0x12835b01u, 0x243185beu, 0x550c7dc3u,
    0x72be5d74u, 0x80deb1feu, 0x9bdc06a7u, 0xc19bf174u,
    0xe49b69c1u, 0xefbe4786u, 0x0fc19dc6u, 0x240ca1ccu,
    0x2de92c6fu, 0x4a7484aau, 0x5cb0a9dcu, 0x76f988dau,
    0x983e5152u, 0xa831c66du, 0xb00327c8u, 0xbf597fc7u,
    0xc6e00bf3u, 0xd5a79147u, 0x06ca6351u, 0x14292967u,
    0x27b70a85u, 0x2e1b2138u, 0x4d2c6dfcu, 0x53380d13u,
    0x650a7354u, 0x766a0abbu, 0x81c2c92eu, 0x92722c85u,
    0xa2bfe8a1u, 0xa81a664bu, 0xc24b8b70u, 0xc76c51a3u,
    0xd192e819u, 0xd6990624u, 0xf40e3585u, 0x106aa070u,
    0x19a4c116u, 0x1e376c08u, 0x2748774cu, 0x34b0bcb5u,
    0x391c0cb3u, 0x4ed8aa4au, 0x5b9cca4fu, 0x682e6ff3u,
    0x748f82eeu, 0x78a5636fu, 0x84c87814u, 0x8cc70208u,
    0x90befffau, 0xa4506cebu, 0xbef9a3f7u, 0xc67178f2u
};

static const uint32_t H0[8] = {
    0x6a09e667u, 0xbb67ae85u, 0x3c6ef372u, 0xa54ff53au,
    0x510e527fu, 0x9b05688cu, 0x1f83d9abu, 0x5be0cd19u
};

/* ── Bit operations ───────────────────────────────────────────────────────── */
#define ROTR32(x, n)  (((x) >> (n)) | ((x) << (32u - (n))))
#define CH(e, f, g)   (((e) & (f)) ^ (~(e) & (g)))
#define MAJ(a, b, c)  (((a) & (b)) ^ ((a) & (c)) ^ ((b) & (c)))
#define S0(a)         (ROTR32((a),  2) ^ ROTR32((a), 13) ^ ROTR32((a), 22))
#define S1(e)         (ROTR32((e),  6) ^ ROTR32((e), 11) ^ ROTR32((e), 25))
#define s0(w)         (ROTR32((w),  7) ^ ROTR32((w), 18) ^ ((w) >>  3))
#define s1(w)         (ROTR32((w), 17) ^ ROTR32((w), 19) ^ ((w) >> 10))

/*
 * Proved (proofs/run-proofs.sh): no out-of-bounds access and termination for
 * any length. NOT proved: that the digest matches FIPS 180-4 / RFC 2104.
 */
/*@ requires \valid_read(p + (0 .. 3));
    assigns \nothing;
*/
static uint32_t be32(const uint8_t *p)
{
    return ((uint32_t)p[0] << 24) | ((uint32_t)p[1] << 16)
         | ((uint32_t)p[2] <<  8) |  (uint32_t)p[3];
}

/*@ requires \valid(p + (0 .. 3));
    assigns p[0 .. 3];
*/
static void be32_write(uint8_t *p, uint32_t v)
{
    p[0] = (uint8_t)(v >> 24); p[1] = (uint8_t)(v >> 16);
    p[2] = (uint8_t)(v >>  8); p[3] = (uint8_t)(v);
}

/* ── Compress one 64-byte block ───────────────────────────────────────────── */
/*@ requires \valid(s + (0 .. 7)) && \valid_read(blk + (0 .. 63));
    assigns s[0 .. 7];
*/
static void sha256_compress(uint32_t s[8], const uint8_t blk[64])
{
    uint32_t W[64];
    /*@ loop invariant 0 <= i <= 16;
        loop assigns i, W[0 .. 15];
        loop variant 16 - i;
    */
    for (int i = 0; i < 16; i++) W[i] = be32(blk + i * 4);
    /*@ loop invariant 16 <= i <= 64;
        loop assigns i, W[16 .. 63];
        loop variant 64 - i;
    */
    for (int i = 16; i < 64; i++)
        W[i] = s1(W[i-2]) + W[i-7] + s0(W[i-15]) + W[i-16];

    uint32_t a = s[0], b = s[1], c = s[2], d = s[3],
             e = s[4], f = s[5], g = s[6], h = s[7];

    /*@ loop invariant 0 <= i <= 64;
        loop assigns i, a, b, c, d, e, f, g, h;
        loop variant 64 - i;
    */
    for (int i = 0; i < 64; i++) {
        uint32_t T1 = h + S1(e) + CH(e,f,g) + K[i] + W[i];
        uint32_t T2 = S0(a) + MAJ(a,b,c);
        h = g; g = f; f = e; e = d + T1;
        d = c; c = b; b = a; a = T1 + T2;
    }
    s[0] += a; s[1] += b; s[2] += c; s[3] += d;
    s[4] += e; s[5] += f; s[6] += g; s[7] += h;
}

/* ── Streaming API ────────────────────────────────────────────────────────── */
/*@ requires \valid(ctx);
    assigns *ctx;
    ensures ctx->buf_len == 0;
*/
void gp_sha256_init(gp_sha256_ctx_t *ctx)
{
    /*@ loop invariant 0 <= i <= 8;
        loop assigns i, ctx->state[0 .. 7];
        loop variant 8 - i;
    */
    for (int i = 0; i < 8; i++) ctx->state[i] = H0[i];
    ctx->count   = 0;
    ctx->buf_len = 0;
}

/*@ requires \valid(ctx) && ctx->buf_len < 64;
    requires len == 0 || \valid_read(data + (0 .. len - 1));
    requires len == 0 || \separated(ctx, data + (0 .. len - 1));
    assigns *ctx;
    ensures ctx->buf_len < 64;
*/
void gp_sha256_update(gp_sha256_ctx_t *ctx, const uint8_t *data, size_t len)
{
    /*@ loop invariant 0 <= len <= \at(len, Pre);
        loop invariant data == \at(data, Pre) + (\at(len, Pre) - len);
        loop invariant ctx->buf_len < 64;
        loop assigns len, data, *ctx;
        loop variant len;
    */
    while (len > 0) {
        uint32_t space = GP_SHA256_BLOCK_SIZE - ctx->buf_len;
        uint32_t take  = len < space ? (uint32_t)len : space;
        uint32_t at = ctx->buf_len;
        /*@ loop invariant 0 <= j <= take;
            loop assigns j, ctx->buf[0 .. 63];
            loop variant take - j;
        */
        for (uint32_t j = 0; j < take; j++) ctx->buf[at + j] = data[j];
        ctx->buf_len = at + take;
        ctx->count   += take * 8u;
        data         += take;
        len          -= take;

        if (ctx->buf_len == GP_SHA256_BLOCK_SIZE) {
            sha256_compress(ctx->state, ctx->buf);
            ctx->buf_len = 0;
        }
    }
}

/*@ requires \valid(ctx) && ctx->buf_len < 64;
    requires \valid(out + (0 .. 31));
    requires \separated(ctx, out + (0 .. 31));
    assigns *ctx, out[0 .. 31];
*/
void gp_sha256_final(gp_sha256_ctx_t *ctx, uint8_t out[GP_SHA256_DIGEST_SIZE])
{
    uint64_t bits = ctx->count;

    /* Pad: 0x80 + zeros + 64-bit big-endian bit count */
    ctx->buf[ctx->buf_len++] = 0x80;

    if (ctx->buf_len > 56) {
        /* Need an extra block */
        /*@ loop invariant 57 <= ctx->buf_len <= 64;
            loop assigns ctx->buf_len, ctx->buf[0 .. 63];
            loop variant 64 - ctx->buf_len;
        */
        while (ctx->buf_len < 64) ctx->buf[ctx->buf_len++] = 0;
        sha256_compress(ctx->state, ctx->buf);
        ctx->buf_len = 0;
    }
    /*@ loop invariant 0 <= ctx->buf_len <= 56;
        loop assigns ctx->buf_len, ctx->buf[0 .. 63];
        loop variant 56 - ctx->buf_len;
    */
    while (ctx->buf_len < 56) ctx->buf[ctx->buf_len++] = 0;

    /* Big-endian bit length */
    ctx->buf[56] = (uint8_t)(bits >> 56);
    ctx->buf[57] = (uint8_t)(bits >> 48);
    ctx->buf[58] = (uint8_t)(bits >> 40);
    ctx->buf[59] = (uint8_t)(bits >> 32);
    ctx->buf[60] = (uint8_t)(bits >> 24);
    ctx->buf[61] = (uint8_t)(bits >> 16);
    ctx->buf[62] = (uint8_t)(bits >>  8);
    ctx->buf[63] = (uint8_t)(bits);
    sha256_compress(ctx->state, ctx->buf);

    /* Write output in big-endian */
    /*@ loop invariant 0 <= i <= 8;
        loop assigns i, out[0 .. 31];
        loop variant 8 - i;
    */
    for (int i = 0; i < 8; i++)
        be32_write(out + i * 4, ctx->state[i]);
}

/*@ requires len == 0 || \valid_read(data + (0 .. len - 1));
    requires \valid(out + (0 .. 31));
    assigns out[0 .. 31];
*/
void gp_sha256(const uint8_t *data, size_t len, uint8_t out[GP_SHA256_DIGEST_SIZE])
{
    gp_sha256_ctx_t ctx;
    gp_sha256_init(&ctx);
    gp_sha256_update(&ctx, data, len);
    gp_sha256_final(&ctx, out);
}

/* ── HMAC-SHA-256 (RFC 2104) ─────────────────────────────────────────────── */
/*@ requires key_len == 0 || \valid_read(key + (0 .. key_len - 1));
    requires data_len == 0 || \valid_read(data + (0 .. data_len - 1));
    requires \valid(out + (0 .. 31));
    assigns out[0 .. 31];
*/
void gp_hmac_sha256(const uint8_t *key,  size_t key_len,
                    const uint8_t *data, size_t data_len,
                    uint8_t out[GP_SHA256_DIGEST_SIZE])
{
    uint8_t k[GP_SHA256_BLOCK_SIZE];
    uint8_t ipad[GP_SHA256_BLOCK_SIZE];
    uint8_t opad[GP_SHA256_BLOCK_SIZE];
    uint8_t inner[GP_SHA256_DIGEST_SIZE];

    /* If key > block size, hash it first */
    /*@ loop invariant 0 <= i <= 64;
        loop assigns i, k[0 .. 63];
        loop variant 64 - i;
    */
    for (int i = 0; i < GP_SHA256_BLOCK_SIZE; i++) k[i] = 0;
    if (key_len > GP_SHA256_BLOCK_SIZE) {
        gp_sha256(key, key_len, k);
    } else {
        /*@ loop invariant 0 <= i <= key_len;
            loop assigns i, k[0 .. 63];
            loop variant key_len - i;
        */
        for (size_t i = 0; i < key_len; i++) k[i] = key[i];
    }

    /* Build ipad / opad */
    /*@ loop invariant 0 <= i <= 64;
        loop assigns i, ipad[0 .. 63], opad[0 .. 63];
        loop variant 64 - i;
    */
    for (int i = 0; i < GP_SHA256_BLOCK_SIZE; i++) {
        ipad[i] = k[i] ^ 0x36u;
        opad[i] = k[i] ^ 0x5Cu;
    }

    /* inner = SHA-256(ipad || data) */
    gp_sha256_ctx_t ctx;
    gp_sha256_init(&ctx);
    gp_sha256_update(&ctx, ipad, GP_SHA256_BLOCK_SIZE);
    gp_sha256_update(&ctx, data, data_len);
    gp_sha256_final(&ctx, inner);

    /* out = SHA-256(opad || inner) */
    gp_sha256_init(&ctx);
    gp_sha256_update(&ctx, opad, GP_SHA256_BLOCK_SIZE);
    gp_sha256_update(&ctx, inner, GP_SHA256_DIGEST_SIZE);
    gp_sha256_final(&ctx, out);
}
