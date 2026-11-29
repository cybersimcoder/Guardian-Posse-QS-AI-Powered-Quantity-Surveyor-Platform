# Retired content and delivery checks

The retired third-party testbed, proposals and old integration guides must not
be delivered or renamed to Nucleus. Historical patent originals and signed
receipt bytes remain unchanged in private custody.

Run `python3 scripts/release-content-gate.py STAGED_DIRECTORY ARCHIVE` against
the actual complete staged bytes, including nested exports. The checker
inspects raw and UTF-16 content, local PDF text, ZIP/Office, tar, gzip and ASAR
members without extracting documents. Missing inputs, unsupported containers,
unreadable PDFs, unsafe links and exceeded budgets fail closed.
Diagnostics contain a reason and hashed locator, not matched document contents.
The inspection budget is 2 GiB per input and 512 MiB per member.

The source mode excludes retained history; that is not an exemption for any
actual delivered directory or archive. Source hashes are not signatures,
FCI classification decisions or evidence of a clean installed system.

The API retains only the two exact legacy signed field-event POST aliases.
They use the same enrolled Ed25519 handlers as canonical Nucleus events.
Compatibility never restores a retired SDK, product or authority. The checker
enumerates exact compatibility and policy/test files rather than exempting a
directory. Policy exceptions require identical maintained bytes.

The packaged API includes its fingerprinted checker. Only the verified pnpm API
self-link may be rebound into the delivered runtime. The locked pdf-parse 1.1.1
development fixtures may be omitted from that staged dependency copy; its
runtime and license remain, and unreadable delivery PDFs are not waived.

An approved current-source deletion does not erase old Git history, old
downloads, published releases or installed machines. Do not alter the working
Mac, signing identities, database, keys or receipt custody for this cleanup.
Every release still requires complete-byte inspection and separate native
acceptance. A private source-review branch is not an installable release.
