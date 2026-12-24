#include "gp_governance.h"
#include "gp_sha256.h"

#include <stdio.h>
#include <string.h>

void gp_epoch_init(gp_epoch_t *e, uint32_t expected, uint32_t first_seq,
                   const char *genesis_tag)
{
    memset(e, 0, sizeof(*e));
    e->expected = expected;
    e->next_seq = first_seq;
    snprintf(e->head_tag, sizeof(e->head_tag), "%s",
             genesis_tag ? genesis_tag : "genesis");
}

int gp_task_on_time(uint32_t budget_ticks, uint32_t elapsed_ticks)
{
    return elapsed_ticks <= budget_ticks;
}

static int bytes_match_hex(const uint8_t *data, uint32_t len, const char *hex)
{
    static const char digits[] = "0123456789abcdef";
    uint8_t hash[GP_SHA256_DIGEST_SIZE];
    gp_sha256(data, len, hash);
    for (int i = 0; i < (int)GP_SHA256_DIGEST_SIZE; i++)
        if (hex[i * 2] != digits[hash[i] >> 4] ||
            hex[i * 2 + 1] != digits[hash[i] & 0x0Fu])
            return 0;
    return hex[2 * GP_SHA256_DIGEST_SIZE] == '\0';
}

uint32_t gp_epoch_record(gp_epoch_t *e, uint32_t seq,
                         const gp_receipt_t *encode_receipt,
                         const uint8_t *compressed, uint32_t compressed_len,
                         uint32_t original_len, int roundtrip_ok,
                         uint32_t budget_ticks, uint32_t elapsed_ticks)
{
    uint32_t faults = 0;

    if (!gp_task_on_time(budget_ticks, elapsed_ticks)) faults |= GP_FAULT_OVERRUN;

    /* prev_tag is inside the HMAC, so the chain link is authenticated. */
    if (seq != e->next_seq || e->accepted >= e->expected ||
        strcmp(encode_receipt->prev_tag, e->head_tag) != 0)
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
        snprintf(e->head_tag, sizeof(e->head_tag), "%s", encode_receipt->tag);
    }
    return faults;
}

int gp_epoch_seal_allowed(const gp_epoch_t *e)
{
    return e->faults == 0 && e->expected > 0 && e->accepted == e->expected;
}

int gp_sovereignty_allowed(const int *seal_valid, uint32_t count)
{
    if (!seal_valid || count == 0) return 0;
    for (uint32_t i = 0; i < count; i++)
        if (!seal_valid[i]) return 0;
    return 1;
}
