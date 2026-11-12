/*
 * Separately built Linux POSIX qualification candidate, NOT an installed
 * appliance. Ed25519 machine seal binds a human-reviewed signed paper checklist
 * to one exact job. The seal is not a handwriting verifier.
 *
 * Fixed 136-byte permit body + 64-byte signature arrive on FD 3, not argv/env.
 * Compile-time public-key, policy and private state-directory pins are required.
 * Same OS account / trusted supervisor is inside the boundary. No root/hostile
 * same-UID confinement, rollback-resistant storage or FIPS claim.
 */
#include "gp_native_admission.h"
#include "gp_sha256.h"
#include <gp_native_admission_config.h>
#include <openssl/evp.h>
#include <sys/stat.h>
#include <fcntl.h>
#include <unistd.h>
#include <stdint.h>
#include <stdio.h>
#include <string.h>
#include <time.h>
#include <errno.h>

static unsigned char permit[200];
static char job[33], permit_hash[65];
static uint64_t expiry;
static int root_fd = -1;
static uint64_t u64(const unsigned char *p) {
    uint64_t n = 0;
    for (unsigned i = 0; i < 8; ++i) n = (n << 8) | p[i];
    return n;
}
static void hex(const unsigned char *p, unsigned n, char *out) {
    for (unsigned i = 0; i < n; ++i) snprintf(out + i * 2, 3, "%02x", p[i]);
}
static int unhex(const char *p, unsigned char *out) {
    if (strlen(p) != 64) return -1;
    for (unsigned i = 0; i < 32; ++i) {
        unsigned v;
        if (sscanf(p + i * 2, "%2x", &v) != 1) return -1;
        out[i] = (unsigned char)v;
    }
    return 0;
}
/* Open each absolute path component without following symlinks. */
static int open_root(void) {
    const char *s = GP_NATIVE_STATE_ROOT;
    if (*s != '/' || strlen(s) > 2048) return -1;
    char p[2049]; strcpy(p, s + 1);
    int fd = open("/", O_RDONLY | O_DIRECTORY);
    char *save = NULL;
    for (char *part = strtok_r(p, "/", &save); part; part = strtok_r(NULL, "/", &save)) {
        if (!strcmp(part, ".") || !strcmp(part, "..")) { close(fd); return -1; }
        int next = openat(fd, part, O_RDONLY | O_DIRECTORY | O_NOFOLLOW);
        close(fd);
        if (next < 0) return -1;
        fd = next;
    }
    struct stat st;
    if (fstat(fd, &st) || st.st_uid != geteuid() || (st.st_mode & 077)) {
        close(fd); return -1;
    }
    return fd;
}
int gp_native_recheck(void) {
    struct stat st;
    char name[48]; snprintf(name, sizeof(name), "%s.revoked", job);
    time_t now = time(NULL);
    if (root_fd < 0 || now < 0 || (uint64_t)now >= expiry) return -1;
    if (fstatat(root_fd, name, &st, AT_SYMLINK_NOFOLLOW) == 0 || errno != ENOENT)
        return -1;
    return 0;
}
const char *gp_native_permit_hash(void) { return permit_hash; }
int gp_native_claim(const uint8_t *input, uint32_t size) {
    /* A missing FD, short packet, extra bytes or untrusted signer always denies. */
    unsigned at = 0;
    while (at < sizeof(permit)) {
        ssize_t n = read(3, permit + at, sizeof(permit) - at);
        if (n <= 0) return -1;
        at += (unsigned)n;
    }
    unsigned char extra, pub[32], policy[32], digest[32];
    if (read(3, &extra, 1) != 0 || memcmp(permit, "GPA1", 4) ||
        unhex(GP_NATIVE_PUBLIC_HEX, pub) || unhex(GP_NATIVE_POLICY_HEX, policy) ||
        memcmp(permit + 84, policy, 32)) return -1;
    close(3);
    EVP_PKEY *key = EVP_PKEY_new_raw_public_key(EVP_PKEY_ED25519, NULL, pub, 32);
    EVP_MD_CTX *ctx = EVP_MD_CTX_new();
    int valid = key && ctx && EVP_DigestVerifyInit(ctx, NULL, NULL, NULL, key) == 1 &&
        EVP_DigestVerify(ctx, permit + 136, 64, permit, 136) == 1;
    EVP_MD_CTX_free(ctx); EVP_PKEY_free(key);
    if (!valid) return -1;
    uint64_t issued = u64(permit + 116);
    expiry = u64(permit + 124);
    time_t now = time(NULL);
    uint32_t length = ((uint32_t)permit[132] << 24) | ((uint32_t)permit[133] << 16) |
        ((uint32_t)permit[134] << 8) | permit[135];
    gp_sha256(input, size, digest);
    if (!size || size > 4096 || length != size || memcmp(permit + 20, digest, 32) ||
        now < 0 || issued > (uint64_t)now || expiry <= issued ||
        expiry - issued > 300 || (uint64_t)now >= expiry) return -1;
    hex(permit + 4, 16, job);
    root_fd = open_root();
    if (gp_native_recheck()) return -1;
    gp_sha256(permit, sizeof(permit), digest); hex(digest, 32, permit_hash);
    char claim[48]; snprintf(claim, sizeof(claim), "%s.spent", job);
    int fd = openat(root_fd, claim, O_WRONLY | O_CREAT | O_EXCL | O_NOFOLLOW, 0600);
    if (fd < 0) return -1; /* exact replay is never an execution retry */
    ssize_t written = write(fd, permit_hash, 64);
    int synced = fsync(fd);
    close(fd);
    if (written != 64 || synced || fsync(root_fd)) return -1;
    /* Failure after spend is non-retryable, even before scheduler startup. */
    return gp_native_recheck();
}
