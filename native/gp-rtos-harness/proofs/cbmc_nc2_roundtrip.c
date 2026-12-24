/*
 * Bounded proof (CBMC): decode(encode(x)) == x for EVERY input of at most
 * GP_RT_MAX bytes. Says nothing about longer inputs; those are fuzz-tested.
 */
#include <assert.h>
#include <string.h>
#include "gp_nc2.h"

#ifndef GP_RT_MAX
#define GP_RT_MAX 8
#endif

unsigned nondet_uint(void);
unsigned char nondet_uchar(void);

int main(void)
{
    uint8_t in[GP_RT_MAX], enc[NC2_MAX_ENCODED(GP_RT_MAX)], dec[GP_RT_MAX];
    uint32_t n = nondet_uint();
    __CPROVER_assume(n <= GP_RT_MAX);
    for (int i = 0; i < GP_RT_MAX; i++) in[i] = nondet_uchar();

    int e = gp_nc2_encode(in, n, enc, sizeof(enc));
    assert(e >= NC2_HEADER_SIZE && e <= (int)sizeof(enc));
    int d = gp_nc2_decode(enc, (uint32_t)e, dec, sizeof(dec));
    assert(d == (int)n);
    for (uint32_t i = 0; i < n; i++) assert(dec[i] == in[i]);
    return 0;
}
