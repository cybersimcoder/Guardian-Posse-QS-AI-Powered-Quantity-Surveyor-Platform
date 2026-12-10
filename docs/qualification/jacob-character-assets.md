# Jacob character identity assets

## Approved source

Use the complete yellow-and-navy workwear character already retained at
`artifacts/guardian-qs/src/assets/jacob-nuclear-landing.png` (478 × 845 RGBA).
The hero remains the approved original. No new character was generated and no
attachment or development URL is needed to reproduce or package these assets.

`scripts/branding/generate-jacob-icons.py` derives all compact identities from
that figure, uncropped, centered on the existing Jacob navy background.
The shared large-character component uses its transparent WebP derivative.
Its legacy introduce/wave options remain compatible but both now depict the
approved workwear artwork, not separate newly generated poses.

## Regeneration and validation

Python 3 and Pillow are required only to regenerate/check the assets, not to
display them or consume the prebuilt icon files. This revision used Pillow
12.3.0, recorded in the manifest.

```sh
python3 scripts/branding/generate-jacob-icons.py --write
python3 scripts/branding/generate-jacob-icons.py --check
node --test scripts/branding/jacob-icons.test.mjs
```

The default requires an explicit operation. Checking never rewrites assets.
The unsigned SHA-256 inventory is
`lib/brand-tokens/assets/jacob/manifest.json`; it detects drift and is not a
signature or native release acceptance.

## Consumer paths

- Shared compact UI: `@workspace/brand-tokens/JacobIdentity`, a decorative
  image placed beside visible Jacob text. Intrinsic 256-pixel dimensions support
  high-density navigation and the 64-pixel auth identity. Navigation sizes use
  rem units so the character follows the operator's text-size setting.
- Large character: `@workspace/brand-tokens/JacobCharacter`.
- Browser icons: `artifacts/guardian-qs/public/jacob-icons/`, referenced using
  the artifact base URL, not a development hostname.
- Native renderer: local copies under
  `desktop/lsoa-agent/src-renderer/assets/`, verified against the same inventory.
- Native packaging inputs: `lib/brand-tokens/assets/jacob/` contains
  `jacob-1024.png`, sizes down to 16 pixels, `jacob.ico`, `jacob.icns` and
  `icon.iconset/` with standard and Retina Apple sizes.

## Scope and handoff

The shared mobile header, desktop rail and Jacob sign-in use the character.
Product/console/dashboard character callers share the approved workwear asset.
The native renderer retains its local-only CSP and operational hooks.
Corporate, customer and partner logos and unrelated functional icons remain
distinct; the Guardian Posse organization logo remains in organization metadata.

The desktop packaging task must wire the canonical native inputs into the
maintained package builder. This task does not replace legacy corporate artwork,
change bundle identity, run an installer, sign/notarize/publish anything, or
refresh historical recovery/approval pins. Modified renderer/artwork sources
are a new candidate and do not inherit prior exact-byte native acceptance.

## Verification

- The original UI pass checked 33 retained outputs; the maintained Mac shell now
  adds three matching PNG/ICO/ICNS copies, for 36 generated outputs.
- Six asset-inventory/native-renderer checks and ten React identity/character
  checks passed, including local resource identity, navigation destinations,
  drawer controls and preserved operational wording.
- Shared-shell declaration build and primary application type check passed.
- Mobile (390 × 844) and desktop (1280 × 800) sign-in screenshots rendered the
  character without a Vite error overlay. Authenticated header/sidebar markup
  and rem-based sizing were component-tested; these screenshots do not claim
  a newly executed authenticated browser journey or a native runtime test.
- Wider completion checks exposed three retained test imports that still used
  pre-consolidation sibling paths; these now resolve their canonical locations.
  Grid exports must run before the shared frontend consumers because their
  generated metadata participates in the exact-input fingerprints.
- Nine focused API guard tests and six raw-module boundary tests passed after
  repairing a synthetic marker fixture and a stale scoped-middleware assertion.
  The private-key scanner and actual access-control middleware were not relaxed.
- Refreshed the unsigned Jacob/API builds, source SBOM and delivered-file
  inventory; the read-only matching-build check passed. The enclave monitor and
  Pi bundle freshness commands also passed with matching build evidence.
- No native packaging, signing or hardware acceptance was performed. A current
  source build is not an inherited native release approval.
