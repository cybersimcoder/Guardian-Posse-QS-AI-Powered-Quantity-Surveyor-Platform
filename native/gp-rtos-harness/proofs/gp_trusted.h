/*
 * Trusted assumptions for the governance-gate proof. These are NOT proved
 * here: SHA-256 and the HMAC tag check are treated as opaque functions of
 * their inputs. The proof says the gate uses their answers correctly, not
 * that the cryptography is correct or unforgeable.
 */
#include "gp_crta.h"
#include "gp_sha256.h"

/*@ axiomatic GpCrypto {
      logic integer Sha256Byte{L}(uint8_t *data, integer len, integer i)
        reads data[0 .. len - 1];
      logic integer TagVerdict{L}(gp_receipt_t *r) reads *r;
    }
*/

/*@ requires len == 0 || \valid_read(data + (0 .. len - 1));
    requires \valid(out + (0 .. 31));
    assigns out[0 .. 31];
    ensures \forall integer i; 0 <= i < 32 ==>
              out[i] == Sha256Byte{Pre}((uint8_t *)data, len, i);
*/
void gp_sha256(const uint8_t *data, size_t len, uint8_t out[32]);

/*@ requires \valid_read(r);
    assigns \nothing;
    ensures \result == TagVerdict(r);
    ensures \result == 0 || \result == 1;
*/
int gp_crta_verify_tag(const gp_receipt_t *r);
