/* Negative, tamper and fuzz tests for the key, gate and codec. */
#include "gp_crta.h"
#include "gp_governance.h"
#include "gp_nc2.h"

#include <stdio.h>
#include <stdlib.h>
#include <string.h>

static int failures;
#define CHECK(x) do { if (!(x)) { failures++; \
    printf("  FAIL line %d: %s\n", __LINE__, #x); } } while (0)

#define KEY_A "0102030405060708090a0b0c0d0e0f101112131415161718191a1b1c1d1e1f20"
#define KEY_B "ff02030405060708090a0b0c0d0e0f101112131415161718191a1b1c1d1e1f20"
#define N 3

static gp_receipt_t rec[N];
static uint8_t      comp[N][128];
static uint32_t     clen[N], olen[N];

static void build_chain(void)
{
    static const char *text[N] = { "alpha alpha alpha", "bravo bravo", "charlie" };
    const char *prev = "genesis";
    for (int i = 0; i < N; i++) {
        olen[i] = (uint32_t)strlen(text[i]);
        int n = gp_nc2_encode((const uint8_t *)text[i], olen[i], comp[i], sizeof(comp[i]));
        CHECK(n > 0);
        clen[i] = (uint32_t)n;
        gp_crta_encode_receipt(&rec[i], "T", (const uint8_t *)text[i], olen[i],
                               comp[i], clen[i], prev);
        prev = rec[i].tag;
    }
}

static uint32_t record(gp_epoch_t *e, uint32_t seq, int i, uint32_t elapsed, int rt)
{
    return gp_epoch_record(e, seq, &rec[i], comp[i], clen[i], olen[i], rt, 100, elapsed);
}

static void key_tests(void)
{
    gp_receipt_t r;
    char tag[GP_CRTA_TAG_HEX_LEN];
    const char *bad[] = { "", "abcd", KEY_A "00",
        "zz02030405060708090a0b0c0d0e0f101112131415161718191a1b1c1d1e1f20",
        "0000000000000000000000000000000000000000000000000000000000000000" };
    unsetenv("GP_CRTA_ALLOW_DEMO_KEY");
    unsetenv("GP_CRTA_HMAC_KEY_HEX");
    CHECK(gp_crta_init_key() == -1);
    CHECK(gp_crta_mac_hex("x", tag) == -1 && tag[0] == '\0');
    gp_crta_encode_receipt(&r, "T", (const uint8_t *)"a", 1, (const uint8_t *)"a", 1, "genesis");
    CHECK(r.tag[0] == '\0');
    CHECK(!gp_crta_verify_tag(&r));
    for (unsigned i = 0; i < sizeof(bad) / sizeof(bad[0]); i++) {
        setenv("GP_CRTA_HMAC_KEY_HEX", bad[i], 1);
        CHECK(gp_crta_init_key() == -1);
    }
    setenv("GP_CRTA_ALLOW_DEMO_KEY", "1", 1);
    setenv("GP_CRTA_HMAC_KEY_HEX", "abcd", 1);
    CHECK(gp_crta_init_key() == -1);
    unsetenv("GP_CRTA_HMAC_KEY_HEX");
    CHECK(gp_crta_init_key() == 0);
    unsetenv("GP_CRTA_ALLOW_DEMO_KEY");
}

static void gate_tests(void)
{
    gp_epoch_t e;
    setenv("GP_CRTA_HMAC_KEY_HEX", KEY_A, 1);
    CHECK(gp_crta_init_key() == 0);
    build_chain();

    /* clean epoch, including elapsed exactly on the budget */
    gp_epoch_init(&e, N, 0, "genesis");
    CHECK(!gp_epoch_seal_allowed(&e));
    CHECK(record(&e, 0, 0, 0, 1) == 0);
    CHECK(record(&e, 1, 1, 100, 1) == 0);
    CHECK(!gp_epoch_seal_allowed(&e));                     /* short epoch */
    CHECK(record(&e, 2, 2, 1, 1) == 0);
    CHECK(gp_epoch_seal_allowed(&e));
    CHECK(record(&e, 3, 2, 1, 1) & GP_FAULT_SEQUENCE);     /* extra record */
    CHECK(!gp_epoch_seal_allowed(&e));

    /* overrun is sticky */
    gp_epoch_init(&e, N, 0, "genesis");
    CHECK(record(&e, 0, 0, 101, 1) == GP_FAULT_OVERRUN);
    record(&e, 0, 0, 1, 1); record(&e, 1, 1, 1, 1); record(&e, 2, 2, 1, 1);
    CHECK(!gp_epoch_seal_allowed(&e));

    /* dropped, reordered, replayed, wrong number */
    gp_epoch_init(&e, N, 0, "genesis");
    record(&e, 0, 0, 1, 1);
    CHECK(record(&e, 2, 2, 1, 1) & GP_FAULT_SEQUENCE);
    gp_epoch_init(&e, N, 0, "genesis");
    CHECK(record(&e, 0, 1, 1, 1) & GP_FAULT_SEQUENCE);
    gp_epoch_init(&e, N, 0, "genesis");
    record(&e, 0, 0, 1, 1);
    CHECK(record(&e, 1, 0, 1, 1) & GP_FAULT_SEQUENCE);
    gp_epoch_init(&e, N, 0, "genesis");
    CHECK(record(&e, 7, 0, 1, 1) & GP_FAULT_SEQUENCE);

    gp_epoch_init(&e, N, 0, "genesis");
    CHECK(record(&e, 0, 0, 1, 0) == GP_FAULT_ROUNDTRIP);
    CHECK(!gp_epoch_seal_allowed(&e));

    /* every compressed byte, every tag character and every signed field */
    for (uint32_t i = 0; i < clen[0]; i++) {
        comp[0][i] ^= 0x01;
        gp_epoch_init(&e, N, 0, "genesis");
        CHECK(record(&e, 0, 0, 1, 1) & GP_FAULT_INTEGRITY);
        comp[0][i] ^= 0x01;
    }
    for (int i = 0; i < 64; i++) {
        gp_receipt_t t = rec[0];
        t.tag[i] = t.tag[i] == '0' ? '1' : '0';
        CHECK(!gp_crta_verify_tag(&t));
    }
    gp_receipt_t t;
#define TAMPER(stmt) do { t = rec[0]; stmt; CHECK(!gp_crta_verify_tag(&t)); } while (0)
    TAMPER(t.algo[0] ^= 1);        TAMPER(t.direction[0] ^= 1);
    TAMPER(t.input_hash[0] ^= 1);  TAMPER(t.output_hash[0] ^= 1);
    TAMPER(t.input_size++);        TAMPER(t.output_size++);
    TAMPER(t.prev_tag[0] ^= 1);    TAMPER(t.ts_ms++);
    CHECK(gp_crta_verify_tag(&rec[0]));

    setenv("GP_CRTA_HMAC_KEY_HEX", KEY_B, 1);              /* wrong key */
    CHECK(gp_crta_init_key() == 0);
    CHECK(!gp_crta_verify_tag(&rec[0]));

    int seals[3] = { 1, 1, 1 };
    CHECK(gp_sovereignty_allowed(seals, 3));
    CHECK(!gp_sovereignty_allowed(seals, 0));
    seals[1] = 0;
    CHECK(!gp_sovereignty_allowed(seals, 3));
}

/* Found by proving the code: edge cases ordinary runs never reach. */
static void edge_tests(void)
{
    /* header declares 2 bytes, but a literal plus a 3-byte match makes 4 */
    const uint8_t over[] = { NC2_MAGIC0, NC2_MAGIC1, NC2_MAGIC2, 0, 2, 0, 0, 0,
                             0x02, 'a', 0, 0, 0 };
    uint8_t out[64];
    CHECK(gp_nc2_decode(over, sizeof(over), out, sizeof(out)) == -1);

    uint8_t enc[64];
    CHECK(gp_nc2_encode(out, NC2_MAX_INPUT + 1u, enc, sizeof(enc)) == -1);

    /* the sequence number is never allowed to wrap back to zero */
    setenv("GP_CRTA_HMAC_KEY_HEX", KEY_A, 1);
    CHECK(gp_crta_init_key() == 0);
    build_chain();
    gp_epoch_t e;
    gp_epoch_init(&e, N, UINT32_MAX, "genesis");
    CHECK(record(&e, UINT32_MAX, 0, 1, 1) == GP_FAULT_SEQUENCE);
    CHECK(e.next_seq == UINT32_MAX && !gp_epoch_seal_allowed(&e));
}

/* Deterministic xorshift so a failure is reproducible. */
static uint32_t rng = 0x9e3779b9u;
static uint32_t next(void) { rng ^= rng << 13; rng ^= rng >> 17; rng ^= rng << 5; return rng; }

static void fuzz_tests(void)
{
    enum { MAX = 2048 };
    for (int round = 0; round < 4000; round++) {
        uint32_t len = next() % MAX, alphabet = 1u + next() % 256u;
        /* exact-size heap buffers so the sanitizer catches any overrun */
        uint8_t *in = malloc(len ? len : 1), *enc = malloc(NC2_MAX_ENCODED(len));
        uint8_t *dec = malloc(len ? len : 1);
        if (!in || !enc || !dec) exit(2);
        for (uint32_t i = 0; i < len; i++) in[i] = (uint8_t)(next() % alphabet);
        int n = gp_nc2_encode(in, len, enc, NC2_MAX_ENCODED(len));
        CHECK(n >= NC2_HEADER_SIZE);
        CHECK(gp_nc2_decode(enc, (uint32_t)n, dec, len) == (int)len);
        CHECK(memcmp(in, dec, len) == 0);

        /* corrupt and truncate: any result is fine, memory errors are not */
        uint32_t cut = next() % (uint32_t)(n + 1);
        uint8_t *bad = malloc(cut ? cut : 1);
        if (!bad) exit(2);
        memcpy(bad, enc, cut);
        for (int k = 0; k < 4 && cut; k++) bad[next() % cut] ^= (uint8_t)next();
        int m = gp_nc2_decode(bad, cut, dec, len);
        CHECK(m <= (int)len);
        free(bad); free(in); free(enc); free(dec);
    }
}

int main(void)
{
    key_tests();
    gate_tests();
    edge_tests();
    fuzz_tests();
    if (failures) { printf("gp_governance_test: %d FAILURES\n", failures); return 1; }
    printf("gp_governance_test: PASS\n");
    return 0;
}
