/*
 * gp_crta.h — CRTA Receipt Chain — Guardian Posse IP
 * FAM-GR: GP-#629–#632 (GRTN/GRMS/GRCM/GRSD-CR)
 * FAM-NL: GP-#637–#640 (NLEN/NLDE/NLAG/NLSD-CR)
 * FAM-C2: GP-#641–#644 (C2LC/C2SE/C2EV/C2SD-CR)
 *
 * SHA-256 input/output hash binding + HMAC-SHA-256 chain tag.
 * Uses the bundled gp_sha256; no external crypto library.
 *
 * Receipt chain:
 *   tag_N = HMAC-SHA-256(key, algo|dir|in_hash|out_hash|in_sz|out_sz|prev_tag|ts)
 *   prev_tag of receipt N+1 = tag_N
 *
 * Key: GP_CRTA_HMAC_KEY_HEX (written by provision-keys.mjs during site lace).
 * There is no silent fallback key.
 */
#ifndef GP_CRTA_H
#define GP_CRTA_H

#include <stdint.h>
#include <time.h>

#define GP_CRTA_HASH_HEX_LEN  65   /* SHA-256 as 64 hex chars + NUL */
#define GP_CRTA_TAG_HEX_LEN   65   /* HMAC-SHA-256 as 64 hex chars + NUL */
#define GP_CRTA_ID_LEN        32
#define GP_CRTA_ALGO_LEN      32
#define GP_CRTA_DIR_LEN       16

typedef struct {
    char     id[GP_CRTA_ID_LEN];
    char     algo[GP_CRTA_ALGO_LEN];
    char     direction[GP_CRTA_DIR_LEN];   /* "ENCODE" | "DECODE" | "EPOCH" | "SOVEREIGNTY" */
    char     input_hash[GP_CRTA_HASH_HEX_LEN];
    char     output_hash[GP_CRTA_HASH_HEX_LEN];
    uint32_t input_size;
    uint32_t output_size;
    char     prev_tag[GP_CRTA_TAG_HEX_LEN];
    char     tag[GP_CRTA_TAG_HEX_LEN];
    int64_t  ts_ms;       /* Unix timestamp milliseconds */
} gp_receipt_t;

/*
 * gp_crta_init_key — load the HMAC key from GP_CRTA_HMAC_KEY_HEX (64 hex
 * characters, not all zero). Returns 0 on success, -1 when no usable key is
 * configured. Without a key no tag is issued (receipts are left zeroed).
 * The public zero key is used only when the variable is unset AND
 * GP_CRTA_ALLOW_DEMO_KEY=1; such receipts are not authentic.
 */
int gp_crta_init_key(void);

/* Keyed HMAC of a NUL-terminated message. Returns -1 without a usable key. */
int gp_crta_mac_hex(const char *message, char out_hex[GP_CRTA_TAG_HEX_LEN]);

/* 1 if the tag matches the receipt's tag material under the loaded key. */
int gp_crta_verify_tag(const gp_receipt_t *r);

/*
 * gp_crta_encode_receipt — issue an NLEN-CR (encode) receipt.
 * Computes SHA-256(in), SHA-256(out), HMAC tag, chains prev_tag.
 * `id_suffix` is appended to the receipt ID (e.g. "0001").
 */
void gp_crta_encode_receipt(gp_receipt_t *r,
                             const char   *id_suffix,
                             const uint8_t *in,  uint32_t in_len,
                             const uint8_t *out, uint32_t out_len,
                             const char    *prev_tag);

/*
 * gp_crta_decode_receipt — issue an NLDE-CR (decode) receipt.
 * Also verifies that SHA-256(decompressed) matches encode_receipt->input_hash.
 * Returns 1 if chain is valid, 0 if mismatch.
 */
int gp_crta_decode_receipt(gp_receipt_t       *r,
                            const char         *id_suffix,
                            const uint8_t      *decompressed, uint32_t dec_len,
                            const gp_receipt_t *encode_receipt,
                            const char         *prev_tag);

/*
 * gp_crta_epoch_receipt — issue a C2SE-CR (epoch seal) receipt.
 * Seals first_tag, last_tag, and encode_count into one HMAC receipt.
 */
void gp_crta_epoch_receipt(gp_receipt_t *r,
                            uint32_t      epoch_num,
                            uint32_t      encode_count,
                            const char   *first_tag,
                            const char   *last_tag,
                            const char   *prev_epoch_tag);

/*
 * gp_crta_sovereignty_receipt — issue a GRSD-CR / C2SD-CR sovereignty receipt.
 * Chains all head tags into one annual governance seal.
 */
void gp_crta_sovereignty_receipt(gp_receipt_t *r,
                                  const char   *deployment_id,
                                  const char   *grsd_head,
                                  const char   *nlsd_head,
                                  const char   *c2lc_head,
                                  const char   *c2se_head,
                                  const char   *prev_tag);

/*
 * gp_crta_print_json — print a receipt as a JSON object (no newline after).
 * Caller supplies indentation string.
 */
void gp_crta_print_json(const gp_receipt_t *r, const char *indent);

#endif /* GP_CRTA_H */
