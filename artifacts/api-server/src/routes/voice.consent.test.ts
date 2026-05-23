// Detection corpus for the pre-record consent gate. Locks in the
// affirmation-wins-over-objection rule so future regex tweaks can't silently
// regress §4 of the call compliance guide.

import { describe, it, expect } from "vitest";

// We re-export the detector via a tiny shim because voice.ts is route-heavy
// and we don't want to spin up Express for a pure-function test. Keep this
// in sync with the implementation in voice.ts.
import { detectConsentObjection } from "./voice.js";

describe("detectConsentObjection", () => {
  // Hard refusals — must return true.
  const REFUSALS = [
    "no",
    "nope",
    "nah",
    "no thanks",
    "no, thank you",
    "absolutely not",
    "hell no",
    "I don't want to be recorded",
    "Please don't record me",
    "Do not record this call",
    "I'd rather not be recorded",
    "rather not",
    "I object to being recorded",
    "I refuse to be recorded",
    "I decline",
    "No recording please",
    "I do not consent",
    "I don't give you permission",
    "I have not given consent",
    "I'm not comfortable being recorded",
    "I'm uncomfortable with recording",
    "Remove me from your list",
    "Take me off your list",
    "Don't call me again",
    "opt me out",
    // Mixed-signal / terse refusals previously missed by single-layer matching
    "yes do not record me",
    "yes, but do not record me",
    "sure no recording please",
    "yeah no",
    "do not tape this",
    "please don't tape me",
    "No, you may not record",
    "you may not record this call",
    "No recording",
    "cannot record me",
    "I'd prefer not to be recorded",
    "I would prefer not to be recorded",
    "I'd rather you didn't record",
    "I'd rather you did not record this call",
  ];

  // Clear consent — must return false even if "no" or "record" appears.
  const AFFIRMATIONS = [
    "yes",
    "yeah, that's fine",
    "sure, go ahead",
    "of course",
    "no problem, you can record",
    "feel free to record",
    "go ahead and record",
    "recording is fine",
    "that's fine",
    "I consent",
    "I agree",
    "fine by me",
  ];

  // Unrelated chatter — should not be flagged as refusal.
  const NEUTRAL = [
    "I'm not comfortable with that commute",
    "I'm not sure about the salary range",
    "Tell me more about the role",
    "I have a quick question first",
    // Adversarial: non-recording "decline/refuse/object/agree" chatter
    // must NOT trigger refusal — these are about the role/salary, not consent.
    "I cannot agree to that salary",
    "I decline this role",
    "I refuse the offered salary",
    "I object to the start date",
    "Yes that's fine, but I decline the role",
  ];

  for (const phrase of REFUSALS) {
    it(`flags refusal: "${phrase}"`, () => {
      expect(detectConsentObjection(phrase)).toBe(true);
    });
  }
  for (const phrase of AFFIRMATIONS) {
    it(`allows affirmation: "${phrase}"`, () => {
      expect(detectConsentObjection(phrase)).toBe(false);
    });
  }
  for (const phrase of NEUTRAL) {
    it(`does not flag neutral: "${phrase}"`, () => {
      expect(detectConsentObjection(phrase)).toBe(false);
    });
  }
});
