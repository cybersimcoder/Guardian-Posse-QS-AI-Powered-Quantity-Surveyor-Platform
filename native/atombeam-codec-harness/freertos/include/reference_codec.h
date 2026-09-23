/*
 * reference_codec.h — reference codec adapter seam (stable C ABI).
 *
 * WHY THIS EXISTS
 * ---------------
 * The FreeRTOS telemetry demonstrator drives encode/decode through THIS one C
 * interface. Today it resolves to the in-repo reference codec (abcodec) via
 * src/reference_codec.cpp. When the delivered codec SDK arrives, drop in a
 * second implementation of these same functions (e.g. src/reference_codec_sdk.c)
 * and relink — the demonstrator, the FreeRTOS tasks, and the queue plumbing do NOT
 * change. This is the "no rewrite on SDK arrival" seam.
 *
 * HONESTY
 * -------
 *  - The default backend is a REFERENCE codec. It is NOT AtomBeam's proprietary
 *    production codec. reference_codec_backend_name() reports which backend is
 *    compiled in so the run record can never misrepresent it.
 *  - The codebook and CRTA key used by the reference backend are demonstration,
 *    non-FIPS material held inside the backend (integration config), NOT inside the
 *    freestanding codec core.
 *  - This header is a plain C ABI: no C++ types cross it, so a C-only SDK links
 *    directly.
 */
#ifndef REFERENCE_CODEC_H
#define REFERENCE_CODEC_H

#include <stddef.h>
#include <stdint.h>

#ifdef __cplusplus
extern "C" {
#endif

/* Status codes mirror abcodec::Status one-for-one so the seam is loss-free over the
 * reference backend; a delivered SDK maps its own errors onto the closest code. */
typedef enum {
  REFERENCE_CODEC_OK               = 0,
  REFERENCE_CODEC_OUTPUT_TOO_SMALL = 1,
  REFERENCE_CODEC_TRUNCATED        = 2,
  REFERENCE_CODEC_BAD_MAGIC        = 3,
  REFERENCE_CODEC_VERSION_MISMATCH = 4,
  REFERENCE_CODEC_CRC_MISMATCH     = 5,
  REFERENCE_CODEC_CRTA_MISMATCH    = 6,
  REFERENCE_CODEC_BAD_ARGUMENT     = 7,
  REFERENCE_CODEC_CODEBOOK_INVALID = 8,
  REFERENCE_CODEC_LENGTH_MISMATCH  = 9
} reference_codec_status_t;

/* Human-readable backend identity, e.g. "reference-abcodec (in-repo)". A delivered
 * SDK backend returns its own name/version so the run record remains honest. */
const char *reference_codec_backend_name(void);

/* Human-readable name for a status code. */
const char *reference_codec_status_name(reference_codec_status_t s);

/* Upper bound on the encoded frame length for a given input length. */
size_t reference_codec_frame_bound(size_t in_len);

/* Encode raw telemetry bytes into a self-describing frame. Never allocates. */
reference_codec_status_t reference_codec_encode(const uint8_t *in, size_t in_len,
                                                uint8_t *out, size_t out_cap,
                                                size_t *out_len);

/* Decode a frame back to the original bytes, verifying integrity + CRTA. */
reference_codec_status_t reference_codec_decode(const uint8_t *in, size_t in_len,
                                                uint8_t *out, size_t out_cap,
                                                size_t *out_len);

#ifdef __cplusplus
} /* extern "C" */
#endif

#endif /* REFERENCE_CODEC_H */