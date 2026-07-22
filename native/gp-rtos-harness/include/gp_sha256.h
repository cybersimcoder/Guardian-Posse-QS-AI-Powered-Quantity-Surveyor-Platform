/*
 * gp_sha256.h — Portable SHA-256 + HMAC-SHA-256 — Guardian Posse IP layer
 * FAM-GR: GP-#629–#632
 *
 * Self-contained SHA-256 (FIPS 180-4) and HMAC-SHA-256.
 * Zero external dependencies — compiles on any C99 platform with stdint.h.
 * Suitable for bare-metal MCU, FreeRTOS, Linux, and Raspberry Pi.
 *
 * Algorithm is public domain (FIPS 180-4 specification).
 * This file is Guardian Posse IP in its integration as the CRTA receipt chain
 * primitive — the algorithm itself is a published US federal standard.
 */
#ifndef GP_SHA256_H
#define GP_SHA256_H

#include <stdint.h>
#include <stddef.h>

#define GP_SHA256_DIGEST_SIZE  32   /* bytes */
#define GP_SHA256_BLOCK_SIZE   64   /* bytes */

typedef struct {
    uint32_t state[8];
    uint64_t count;          /* total bits processed */
    uint8_t  buf[GP_SHA256_BLOCK_SIZE];
    uint32_t buf_len;
} gp_sha256_ctx_t;

/* One-shot SHA-256 */
void gp_sha256(const uint8_t *data, size_t len, uint8_t out[GP_SHA256_DIGEST_SIZE]);

/* Streaming SHA-256 */
void gp_sha256_init(gp_sha256_ctx_t *ctx);
void gp_sha256_update(gp_sha256_ctx_t *ctx, const uint8_t *data, size_t len);
void gp_sha256_final(gp_sha256_ctx_t *ctx, uint8_t out[GP_SHA256_DIGEST_SIZE]);

/* HMAC-SHA-256 (RFC 2104) — key truncated/zero-padded to block size */
void gp_hmac_sha256(const uint8_t *key,  size_t key_len,
                    const uint8_t *data, size_t data_len,
                    uint8_t out[GP_SHA256_DIGEST_SIZE]);

#endif /* GP_SHA256_H */
