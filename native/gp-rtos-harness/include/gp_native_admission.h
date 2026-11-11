#ifndef GP_NATIVE_ADMISSION_H
#define GP_NATIVE_ADMISSION_H
#include <stdint.h>
int gp_native_claim(const uint8_t *input, uint32_t size);
int gp_native_recheck(void);
const char *gp_native_permit_hash(void);
#endif
