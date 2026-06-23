/* abcodec_vxworks.h — VxWorks integration header for the freestanding codec core.
 *
 * TEMPLATE ONLY. This sketches how a VxWorks task would drive the OS-independent
 * codec; it is not compiled or run in this repo (no licensed VxWorks toolchain).
 *
 * Design rule that keeps the port honest: NO OS calls are added to the codec
 * core. The core (../../include/abcodec/abcodec.hpp) stays freestanding — it
 * never allocates, locks, or calls a VxWorks service. All RTOS interaction
 * (task spawn, buffers, key custody) lives in THIS integration layer, outside
 * the verified boundary.
 */

#ifndef ABCODEC_VXWORKS_H
#define ABCODEC_VXWORKS_H

/* On a real VxWorks build these resolve from the VSB sysroot:
 *   #include <vxWorks.h>
 *   #include <taskLib.h>
 * They are intentionally NOT included here because this header is not built in
 * this repository; adding them under the host toolchain would be dishonest. */

#include "abcodec/abcodec.hpp"

namespace abcodec_vxworks {

/* Caller-owned, statically sized work buffers. The core never allocates, so the
 * integration layer must provide bounded storage sized via abcodec::frameBound().
 * Pick MaxIn for the worst-case message on your link; this is a template value. */
struct StaticWorkspace {
  static constexpr std::size_t kMaxIn = 1024u;
  static constexpr std::size_t kMaxFrame = abcodec::frameBound(kMaxIn); /* 2*in + 52 */
  std::uint8_t frame[kMaxFrame];
  std::size_t frameLen;
};

/* A VxWorks task entry would look like the sketch below. Left as a comment
 * because vxWorks.h / taskLib.h are not available in this repo:
 *
 *   static StaticWorkspace ws;          // static, no heap
 *   void abcodecTaskEntry(void) {
 *     // 1. obtain the CRTA key out-of-band (NOT the demo key)
 *     // 2. abcodec::encodeFrame(in, inLen, ws.frame, ws.kMaxFrame, &ws.frameLen,
 *     //                         codebook, key, keyLen);
 *     // 3. hand ws.frame to the link layer
 *   }
 *   // taskSpawn("tAbcodec", priority, 0, stackBytes,
 *   //           (FUNCPTR)abcodecTaskEntry, 0,0,0,0,0,0,0,0,0,0);
 */

} /* namespace abcodec_vxworks */

#endif /* ABCODEC_VXWORKS_H */
