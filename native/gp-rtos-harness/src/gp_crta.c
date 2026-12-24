/*
 * gp_crta.c — CRTA Receipt Chain — Guardian Posse IP
 * FAM-GR: GP-#629–#632 · FAM-NL: GP-#637–#640 · FAM-C2: GP-#641–#644
 *
 * SHA-256 input/output hashes + HMAC-SHA-256 chain tag.
 * Uses bundled gp_sha256 — ZERO external dependencies.
 * Compiles on any C99 platform: bare-metal MCU, FreeRTOS, Raspberry Pi, Nix.
 */

#include "gp_crta.h"
#include "gp_sha256.h"

#include <stdio.h>
#include <stdlib.h>
#include <string.h>
#include <time.h>

/* ── HMAC key storage (32 bytes) ────────────────────────────────────────────*/
static uint8_t gp_hmac_key[GP_SHA256_DIGEST_SIZE];
static int     gp_key_loaded = 0;

/* ── Helpers ────────────────────────────────────────────────────────────────*/
static void bytes_to_hex(const uint8_t *b, size_t len, char *out)
{
    static const char hex[] = "0123456789abcdef";
    for (size_t i = 0; i < len; i++) {
        out[i * 2]     = hex[b[i] >> 4];
        out[i * 2 + 1] = hex[b[i] & 0x0Fu];
    }
    out[len * 2] = '\0';
}

static void sha256_hex(const uint8_t *data, size_t len, char *out_hex)
{
    uint8_t hash[GP_SHA256_DIGEST_SIZE];
    gp_sha256(data, len, hash);
    bytes_to_hex(hash, GP_SHA256_DIGEST_SIZE, out_hex);
}

static void hmac_sha256_hex(const uint8_t *key, size_t key_len,
                             const char *message, char *out_hex)
{
    uint8_t mac[GP_SHA256_DIGEST_SIZE];
    gp_hmac_sha256(key, key_len,
                   (const uint8_t *)message, strlen(message),
                   mac);
    bytes_to_hex(mac, GP_SHA256_DIGEST_SIZE, out_hex);
}

static int64_t now_ms(void)
{
    struct timespec ts;
    clock_gettime(CLOCK_REALTIME, &ts);
    return (int64_t)ts.tv_sec * 1000LL + (int64_t)(ts.tv_nsec / 1000000LL);
}

/* ── Key initialisation (fail closed) ───────────────────────────────────────*/
static int hex_value(char c)
{
    if (c >= '0' && c <= '9') return c - '0';
    if (c >= 'a' && c <= 'f') return c - 'a' + 10;
    if (c >= 'A' && c <= 'F') return c - 'A' + 10;
    return -1;
}

int gp_crta_init_key(void)
{
    memset(gp_hmac_key, 0, sizeof(gp_hmac_key));
    gp_key_loaded = 0;

    const char *env = getenv("GP_CRTA_HMAC_KEY_HEX");
    if (!env || env[0] == '\0') {
        const char *demo = getenv("GP_CRTA_ALLOW_DEMO_KEY");
        if (demo && strcmp(demo, "1") == 0) {
            fprintf(stderr, "[gp_crta] WARNING: DEMO zero key explicitly allowed; "
                            "receipts are NOT authentic\n");
            gp_key_loaded = 1;
            return 0;
        }
        fprintf(stderr, "[gp_crta] ERROR: GP_CRTA_HMAC_KEY_HEX is not set; refusing to sign\n");
        return -1;
    }

    /* An invalid configured key never falls back to the demo key. */
    uint8_t any = 0;
    if (strlen(env) == 2 * GP_SHA256_DIGEST_SIZE) {
        int i = 0;
        for (; i < (int)GP_SHA256_DIGEST_SIZE; i++) {
            int hi = hex_value(env[i * 2]), lo = hex_value(env[i * 2 + 1]);
            if (hi < 0 || lo < 0) break;
            gp_hmac_key[i] = (uint8_t)((hi << 4) | lo);
            any |= gp_hmac_key[i];
        }
        if (i == (int)GP_SHA256_DIGEST_SIZE && any != 0) {
            gp_key_loaded = 1;
            fprintf(stderr, "[gp_crta] governance key loaded from environment\n");
            return 0;
        }
    }
    memset(gp_hmac_key, 0, sizeof(gp_hmac_key));
    fprintf(stderr, "[gp_crta] ERROR: GP_CRTA_HMAC_KEY_HEX must be 64 hex characters "
                    "and not all zero; refusing to sign\n");
    return -1;
}

static int key_ready(void)
{
    return gp_key_loaded || gp_crta_init_key() == 0;
}

/* ── Build the HMAC payload string ─────────────────────────────────────────*/
static void build_tag_material(char *buf, size_t bufsz,
                                const char *algo,
                                const char *dir,
                                const char *in_hash,
                                const char *out_hash,
                                uint32_t    in_sz,
                                uint32_t    out_sz,
                                const char *prev_tag,
                                int64_t     ts_ms)
{
    snprintf(buf, bufsz, "%s|%s|%s|%s|%u|%u|%s|%lld",
             algo, dir, in_hash, out_hash,
             (unsigned)in_sz, (unsigned)out_sz,
             prev_tag, (long long)ts_ms);
}

/* ── Encode receipt (NLEN-CR) ───────────────────────────────────────────────*/
void gp_crta_encode_receipt(gp_receipt_t *r,
                             const char   *id_suffix,
                             const uint8_t *in,  uint32_t in_len,
                             const uint8_t *out, uint32_t out_len,
                             const char    *prev_tag)
{
    if (!key_ready()) { memset(r, 0, sizeof(*r)); return; }

    memset(r, 0, sizeof(*r));
    snprintf(r->id,        sizeof(r->id),        "NLEN-%s", id_suffix);
    snprintf(r->algo,      sizeof(r->algo),       "NC2-LZ77");
    snprintf(r->direction, sizeof(r->direction),  "ENCODE");

    r->input_size  = in_len;
    r->output_size = out_len;
    r->ts_ms       = now_ms();

    sha256_hex(in,  (size_t)in_len,  r->input_hash);
    sha256_hex(out, (size_t)out_len, r->output_hash);

    snprintf(r->prev_tag, sizeof(r->prev_tag), "%s",
             prev_tag ? prev_tag : "genesis");

    char material[512];
    build_tag_material(material, sizeof(material),
                       r->algo, r->direction,
                       r->input_hash, r->output_hash,
                       r->input_size, r->output_size,
                       r->prev_tag, r->ts_ms);
    hmac_sha256_hex(gp_hmac_key, sizeof(gp_hmac_key), material, r->tag);
}

/* ── Decode receipt (NLDE-CR) — also verifies roundtrip ────────────────────*/
int gp_crta_decode_receipt(gp_receipt_t       *r,
                            const char         *id_suffix,
                            const uint8_t      *decompressed, uint32_t dec_len,
                            const gp_receipt_t *encode_receipt,
                            const char         *prev_tag)
{
    if (!key_ready()) { memset(r, 0, sizeof(*r)); return 0; }

    memset(r, 0, sizeof(*r));
    snprintf(r->id,        sizeof(r->id),        "NLDE-%s", id_suffix);
    snprintf(r->algo,      sizeof(r->algo),       "NC2-LZ77");
    snprintf(r->direction, sizeof(r->direction),  "DECODE");

    r->input_size  = encode_receipt->output_size;
    r->output_size = dec_len;
    r->ts_ms       = now_ms();

    /* input_hash = encode receipt's output_hash (compressed stream) */
    snprintf(r->input_hash,  sizeof(r->input_hash),
             "%s", encode_receipt->output_hash);

    /* output_hash = SHA-256(decompressed) — must match encode receipt's input_hash */
    sha256_hex(decompressed, (size_t)dec_len, r->output_hash);

    int valid = (strcmp(r->output_hash, encode_receipt->input_hash) == 0);

    snprintf(r->prev_tag, sizeof(r->prev_tag), "%s",
             prev_tag ? prev_tag : "genesis");

    char material[512];
    build_tag_material(material, sizeof(material),
                       r->algo, r->direction,
                       r->input_hash, r->output_hash,
                       r->input_size, r->output_size,
                       r->prev_tag, r->ts_ms);
    hmac_sha256_hex(gp_hmac_key, sizeof(gp_hmac_key), material, r->tag);

    return valid;
}

/* ── Epoch seal receipt (C2SE-CR) ───────────────────────────────────────────*/
void gp_crta_epoch_receipt(gp_receipt_t *r,
                            uint32_t      epoch_num,
                            uint32_t      encode_count,
                            const char   *first_tag,
                            const char   *last_tag,
                            const char   *prev_epoch_tag)
{
    if (!key_ready()) { memset(r, 0, sizeof(*r)); return; }

    memset(r, 0, sizeof(*r));
    snprintf(r->id,        sizeof(r->id),        "C2SE-EPOCH-%04u", (unsigned)epoch_num);
    snprintf(r->algo,      sizeof(r->algo),       "C2SE-CR");
    snprintf(r->direction, sizeof(r->direction),  "EPOCH");

    char epoch_content[256];
    snprintf(epoch_content, sizeof(epoch_content),
             "epoch=%u|count=%u|first=%s|last=%s",
             (unsigned)epoch_num, (unsigned)encode_count,
             first_tag ? first_tag : "genesis",
             last_tag  ? last_tag  : "genesis");

    sha256_hex((const uint8_t *)epoch_content, strlen(epoch_content),
               r->input_hash);
    snprintf(r->output_hash, sizeof(r->output_hash), "%s",
             last_tag ? last_tag : "genesis");

    r->input_size  = encode_count;
    r->output_size = epoch_num;
    r->ts_ms       = now_ms();

    snprintf(r->prev_tag, sizeof(r->prev_tag), "%s",
             prev_epoch_tag ? prev_epoch_tag : "genesis");

    char material[512];
    build_tag_material(material, sizeof(material),
                       r->algo, r->direction,
                       r->input_hash, r->output_hash,
                       r->input_size, r->output_size,
                       r->prev_tag, r->ts_ms);
    hmac_sha256_hex(gp_hmac_key, sizeof(gp_hmac_key), material, r->tag);
}

/* ── Sovereignty declaration receipt (GRSD-CR / C2SD-CR) ────────────────────*/
void gp_crta_sovereignty_receipt(gp_receipt_t *r,
                                  const char   *deployment_id,
                                  const char   *grsd_head,
                                  const char   *nlsd_head,
                                  const char   *c2lc_head,
                                  const char   *c2se_head,
                                  const char   *prev_tag)
{
    if (!key_ready()) { memset(r, 0, sizeof(*r)); return; }

    memset(r, 0, sizeof(*r));
    snprintf(r->id,        sizeof(r->id),        "GRSD+C2SD-%s", deployment_id);
    snprintf(r->algo,      sizeof(r->algo),       "C2SD-CR");
    snprintf(r->direction, sizeof(r->direction),  "SOVEREIGNTY");

    char all_heads[512];
    snprintf(all_heads, sizeof(all_heads),
             "grsd=%s|nlsd=%s|c2lc=%s|c2se=%s",
             grsd_head ? grsd_head : "genesis",
             nlsd_head ? nlsd_head : "genesis",
             c2lc_head ? c2lc_head : "genesis",
             c2se_head ? c2se_head : "genesis");

    sha256_hex((const uint8_t *)all_heads, strlen(all_heads), r->input_hash);
    sha256_hex((const uint8_t *)deployment_id, strlen(deployment_id),
               r->output_hash);

    r->input_size  = 0;
    r->output_size = 0;
    r->ts_ms       = now_ms();

    snprintf(r->prev_tag, sizeof(r->prev_tag), "%s",
             prev_tag ? prev_tag : "genesis");

    char material[512];
    build_tag_material(material, sizeof(material),
                       r->algo, r->direction,
                       r->input_hash, r->output_hash,
                       r->input_size, r->output_size,
                       r->prev_tag, r->ts_ms);
    hmac_sha256_hex(gp_hmac_key, sizeof(gp_hmac_key), material, r->tag);
}

/* ── Keyed MAC and receipt verification ─────────────────────────────────────*/
int gp_crta_mac_hex(const char *message, char out_hex[GP_CRTA_TAG_HEX_LEN])
{
    out_hex[0] = '\0';
    if (!key_ready()) return -1;
    hmac_sha256_hex(gp_hmac_key, sizeof(gp_hmac_key), message, out_hex);
    return 0;
}

int gp_crta_verify_tag(const gp_receipt_t *r)
{
    char material[512], expected[GP_CRTA_TAG_HEX_LEN];
    if (!r || !key_ready()) return 0;
    build_tag_material(material, sizeof(material),
                       r->algo, r->direction,
                       r->input_hash, r->output_hash,
                       r->input_size, r->output_size,
                       r->prev_tag, r->ts_ms);
    hmac_sha256_hex(gp_hmac_key, sizeof(gp_hmac_key), material, expected);
    unsigned diff = 0;                     /* constant-time comparison */
    for (int i = 0; i < GP_CRTA_TAG_HEX_LEN; i++)
        diff |= (unsigned)(expected[i] ^ r->tag[i]);
    return diff == 0;
}

/* ── JSON printer ────────────────────────────────────────────────────────────*/
void gp_crta_print_json(const gp_receipt_t *r, const char *indent)
{
    const char *ind = indent ? indent : "";
    printf("%s{\n", ind);
    printf("%s  \"id\"         : \"%s\",\n", ind, r->id);
    printf("%s  \"algo\"       : \"%s\",\n", ind, r->algo);
    printf("%s  \"direction\"  : \"%s\",\n", ind, r->direction);
    printf("%s  \"inputHash\"  : \"%s\",\n", ind, r->input_hash);
    printf("%s  \"outputHash\" : \"%s\",\n", ind, r->output_hash);
    printf("%s  \"inputSize\"  : %u,\n",     ind, (unsigned)r->input_size);
    printf("%s  \"outputSize\" : %u,\n",     ind, (unsigned)r->output_size);
    printf("%s  \"prevTag\"    : \"%s\",\n", ind, r->prev_tag);
    printf("%s  \"tag\"        : \"%s\",\n", ind, r->tag);
    printf("%s  \"tsMs\"       : %lld\n",    ind, (long long)r->ts_ms);
    printf("%s}", ind);
}
