/*
 * neurpac_codec.h — Neurpac SDK adapter seam (stable C ABI).
 *
 * WHY THIS EXISTS
 * ---------------
 * The FreeRTOS telemetry demonstrator drives encode/decode through THIS one C
 * interface. Today it resolves to the in-repo reference codec (abcodec) via
 * src/neurpac_codec_ref.cpp. When AtomBeam supplies the real Neurpac SDK, drop in a
 * second implementation of these same functions (e.g. src/neurpac_codec_sdk.c) and
 * relink — the demonstrator, the FreeRTOS tasks, and the queue plumbing do NOT
 * change. This is the "no rewrite on SDK arrival" seam.
 *
 * HONESTY
 * -------
 *  - The default backend is a REFERENCE codec. It is NOT AtomBeam's proprietary
 *    Neurpac codec. `neurpac_backend_name()` reports which backend is compiled in so
 *    the run record can never misrepresent it.
 *  - The codebook and CRTA key used by the reference backend are demonstration,
 *    non-FIPS material held inside the backend (integration config), NOT inside the
 *    freestanding codec core.
 *  - This header is a plain C ABI: no C++ types cross it, so a C-only SDK links
 *    directly.
 */
#ifndef NEURPAC_CODEC_H
#define NEURPAC_CODEC_H

#include <stddef.h>
#include <stdint.h>

#ifdef __cplusplus
extern "C" {
#endif

/* Status codes mirror abcodec::Status one-for-one so the seam is loss-free over the
 * reference backend; a real SDK maps its own errors onto the closest code. */
typedef enum {
  NEURPAC_OK               = 0,
  NEURPAC_OUTPUT_TOO_SMALL = 1,
  NEURPAC_TRUNCATED        = 2,
  NEURPAC_BAD_MAGIC        = 3,
  NEURPAC_VERSION_MISMATCH = 4,
  NEURPAC_CRC_MISMATCH     = 5,
  NEURPAC_CRTA_MISMATCH    = 6,
  NEURPAC_BAD_ARGUMENT     = 7,
  NEURPAC_CODEBOOK_INVALID = 8,
  NEURPAC_LENGTH_MISMATCH  = 9
} neurpac_status_t;

/* Human-readable backend identity, e.g. "reference-abcodec (in-repo)". A real SDK
 * backend returns its own name/version so the demonstrator's run record is honest
 * about what actually ran. */
const char *neurpac_backend_name(void);

/* Human-readable name for a status code. */
const char *neurpac_status_name(neurpac_status_t s);

/* Upper bound on the encoded frame length for a given input length. Callers size
 * their static, no-heap buffers from this (mirrors abcodec::frameBound). */
size_t neurpac_frame_bound(size_t in_len);

/* Encode raw telemetry bytes into a self-describing frame. Deterministic for fixed
 * input. Never allocates. Writes the frame length to *out_len on success. */
neurpac_status_t neurpac_encode(const uint8_t *in, size_t in_len,
                                uint8_t *out, size_t out_cap, size_t *out_len);

/* Decode a frame back to the original bytes, verifying integrity + CRTA. On
 * NEURPAC_OK the output is a bit-identical copy of the encoded input. Never
 * allocates. Writes the decoded length to *out_len on success. */
neurpac_status_t neurpac_decode(const uint8_t *in, size_t in_len,
                                uint8_t *out, size_t out_cap, size_t *out_len);

#ifdef __cplusplus
} /* extern "C" */
#endif

#endif /* NEURPAC_CODEC_H */
