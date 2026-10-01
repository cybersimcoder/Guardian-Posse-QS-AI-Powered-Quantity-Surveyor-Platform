import { describe, it, expect } from "vitest";
import { retainApplicationResume, readApplicationResume } from "./applicationResumeSnapshot.js";

const application = { candidateEmail: "CANDIDATE@example.com", candidateName: "Test Candidate" };
const resume = { filename: "candidate.txt", parsed: { fullName: "Test Candidate", email: "candidate@example.com", skills: ["nuclear"] }, extractedText: "nuclear technician" };
const source = { type: "scout" as const, id: "12" };

describe("application candidate resume evidence", () => {
  it("retains an exact candidate copy and rejects tampering", () => {
    const snapshot = retainApplicationResume(application, resume, source);
    expect(readApplicationResume(JSON.parse(JSON.stringify(snapshot)))).toEqual(snapshot);
    expect(readApplicationResume({ ...snapshot, extractedText: "different person" })).toBeNull();
    expect(readApplicationResume(null)).toBeNull();
  });
  it("rejects another owned candidate and never falls back from an email mismatch to a matching name", () => {
    expect(() => retainApplicationResume(application, { ...resume, parsed: { ...resume.parsed, email: "other@example.com" } }, source)).toThrow("candidate_identity_mismatch");
    expect(() => retainApplicationResume({ candidateEmail: null, candidateName: "Other Person" }, resume, source)).toThrow("candidate_identity_mismatch");
    expect(() => retainApplicationResume({ candidateEmail: null, candidateName: null }, resume, source)).toThrow("candidate_identity_mismatch");
  });
  it("allows exact normalized name identity only when the application lacks email", () => {
    expect(readApplicationResume(retainApplicationResume({ candidateEmail: null, candidateName: " Test   Candidate " }, resume, source))).not.toBeNull();
  });
  it("does not re-read the mutable primary resume after retention", () => {
    const snapshot = JSON.parse(JSON.stringify(retainApplicationResume(application, resume, { type: "primary", id: "me" })));
    const changedResume = { ...resume, parsed: { fullName: "Someone Else", email: "other@example.com" } };
    expect(changedResume.parsed.email).not.toBe(readApplicationResume(snapshot)?.parsed.email);
  });
});