/*
 * Bounded proof (CBMC) of the signing-key gate, over EVERY environment string
 * up to 79 characters, including unset. The real gp_crta.c is included so the
 * private key state can be inspected.
 */
#include <assert.h>
#include <stdlib.h>
#include <string.h>

static char key_env[80], demo_env[4];
static int key_set, demo_set;

char *getenv(const char *name)
{
    if (strcmp(name, "GP_CRTA_HMAC_KEY_HEX") == 0) return key_set ? key_env : NULL;
    if (strcmp(name, "GP_CRTA_ALLOW_DEMO_KEY") == 0) return demo_set ? demo_env : NULL;
    return NULL;
}

#include <stdio.h>
#define fprintf(...) ((void)0)   /* log messages are not under test */
#include "../src/gp_crta.c"

/* Hashing is not under test here. Reaching it without a key is a failure. */
void gp_hmac_sha256(const uint8_t *key, size_t key_len,
                    const uint8_t *data, size_t data_len,
                    uint8_t out[GP_SHA256_DIGEST_SIZE])
{
    (void)key; (void)key_len; (void)data; (void)data_len; (void)out;
    assert(gp_key_loaded);
}
void gp_sha256(const uint8_t *data, size_t len, uint8_t out[GP_SHA256_DIGEST_SIZE])
{
    (void)data; (void)len; (void)out;
}

_Bool nondet_bool(void);
char nondet_char(void);

static int is_hex(char c)
{
    return (c >= '0' && c <= '9') || (c >= 'a' && c <= 'f') || (c >= 'A' && c <= 'F');
}

int main(void)
{
    key_set = nondet_bool();
    demo_set = nondet_bool();
    for (int i = 0; i < 79; i++) key_env[i] = nondet_char();
    for (int i = 0; i < 3; i++) demo_env[i] = nondet_char();
    key_env[79] = 0;
    demo_env[3] = 0;

    int unset = !key_set || key_env[0] == 0;
    int demo = demo_set && demo_env[0] == '1' && demo_env[1] == 0;

    int well_formed = !unset && key_env[64] == 0;
    int nonzero = 0;
    for (int i = 0; i < 64; i++) {
        if (!is_hex(key_env[i])) well_formed = 0;
        if (key_env[i] != '0') nonzero = 1;
    }

    int expect_key = unset ? demo : (well_formed && nonzero);
    int rc = gp_crta_init_key();

    assert(rc == 0 || rc == -1);
    assert((rc == 0) == expect_key);
    assert((gp_key_loaded == 1) == expect_key);
    if (rc != 0)
        for (int i = 0; i < 32; i++) assert(gp_hmac_key[i] == 0);
    if (rc == 0 && !unset) {
        int any = 0;
        for (int i = 0; i < 32; i++) any |= gp_hmac_key[i];
        assert(any != 0);                 /* a configured key is never zero */
    }
    if (!expect_key) {                    /* no key: no MAC, no tag accepted */
        char out[GP_CRTA_TAG_HEX_LEN];
        out[0] = 'x';
        assert(gp_crta_mac_hex("m", out) == -1 && out[0] == 0);
        gp_receipt_t receipt;
        assert(gp_crta_verify_tag(&receipt) == 0);
    }
    return 0;
}
