/*
 * gp_nc2.h — NC2-LZ77 Codec — Guardian Posse IP
 * FAM-NL: GP-#637 (NLEN-CR) / GP-#638 (NLDE-CR)
 *
 * Pure C implementation of the NC2-LZ77 compressor/decompressor.
 * Identical format and algorithm to nucleusLz77.ts:
 *
 *   Header : [0x4E 0x43 0x32 0x00] + uint32LE original_length  (8 bytes)
 *   Tokens : flag_byte (8 bits) + up to 8 tokens
 *     bit=0 → literal: 1 byte
 *     bit=1 → match  : uint16LE (offset-1) + uint8 (length-3)
 *
 *   Window  : 32 KB (NC2_WINDOW_SIZE = 32768)
 *   Min     : 3 bytes
 *   Max     : 258 bytes
 *   Chain   : depth-16 hash-chain match finder
 *   Hash    : ((p[0] * 0x10450405u) ^ p[1] ^ p[2]) & 0x7FFF
 *
 * Thread safety: gp_nc2_encode() uses file-static tables — call from ONE
 * task/thread at a time. gp_nc2_decode() is reentrant (read-only on input).
 *
 * Zero third-party codec dependency. Zero external codec dependency.
 */
#ifndef GP_NC2_H
#define GP_NC2_H

#include <stdint.h>

#define NC2_MAGIC0       0x4E   /* 'N' */
#define NC2_MAGIC1       0x43   /* 'C' */
#define NC2_MAGIC2       0x32   /* '2' */
#ifndef NC2_WINDOW_SIZE   /* overridden only by the bounded round-trip proof */
#define NC2_WINDOW_SIZE  32768u
#endif
#define NC2_WINDOW_MASK  (NC2_WINDOW_SIZE - 1u)
#define NC2_CHAIN_DEPTH  16
#define NC2_MIN_MATCH    3
#define NC2_MAX_MATCH    258
#define NC2_HEADER_SIZE  8
#define NC2_MAX_INPUT    (1u << 30)   /* larger inputs are refused */

/*
 * NC2 worst-case encoded size.
 * Incompressible data: every 8 literals needs 1 extra flag byte.
 * Upper bound: header + ceil(in_len / 8) flag bytes + in_len literal bytes.
 */
#define NC2_MAX_ENCODED(n) ( NC2_HEADER_SIZE + (n) + ((n) / 8) + 2u )

/*
 * gp_nc2_encode — compress `in_len` bytes from `in` into `out`.
 *
 * `out_cap` must be at least NC2_MAX_ENCODED(in_len) to guarantee no
 * overflow. Returns compressed byte count on success, -1 on error.
 *
 * NOT reentrant — uses file-static hash tables. Call from a single task.
 */
int gp_nc2_encode(const uint8_t *in, uint32_t in_len,
                  uint8_t *out, uint32_t out_cap);

/*
 * gp_nc2_decode — decompress `in_len` bytes from `in` into `out`.
 *
 * `out_cap` must be >= the original_length stored in the NC2 header.
 * Returns decompressed byte count on success, -1 on error (bad magic,
 * out-of-bounds offset, or output buffer overflow).
 *
 * Reentrant — read-only on the encoded stream.
 */
int gp_nc2_decode(const uint8_t *in, uint32_t in_len,
                  uint8_t *out, uint32_t out_cap);

/*
 * gp_nc2_original_size — peek at the original-length field in an NC2 header
 * without decoding. Returns (uint32_t)-1 if the header is invalid.
 */
uint32_t gp_nc2_original_size(const uint8_t *in, uint32_t in_len);

#endif /* GP_NC2_H */
