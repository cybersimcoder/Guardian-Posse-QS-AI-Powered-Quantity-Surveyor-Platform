import { describe, expect, it } from "vitest";
import { meetingConnectionEvidence } from "./meetingConnectionEvidence";

const report = (rows: object[]) => new Map(rows.map((row, i) => [String(i), row])) as unknown as RTCStatsReport;
describe("privacy-safe connection evidence", () => {
  it("projects selected ICE and media counters without private addresses, SDP, URLs, identifiers or credentials", () => {
    const snapshot = meetingConnectionEvidence(report([
      { type: "transport", selectedCandidatePairId: "private-pair-id" },
      { type: "candidate-pair", id: "private-pair-id", localCandidateId: "local-id", remoteCandidateId: "remote-id",
        state: "succeeded", bytesReceived: 123, bytesSent: 456, currentRoundTripTime: 0.05 },
      { type: "local-candidate", id: "local-id", candidateType: "relay", protocol: "udp", relayProtocol: "tls",
        address: "PRIVATE_ADDRESS", ip: "PRIVATE_IP", port: 54321, url: "PRIVATE_URL", usernameFragment: "PRIVATE_USERNAME" },
      { type: "remote-candidate", id: "remote-id", candidateType: "relay", protocol: "udp", address: "REMOTE_ADDRESS" },
      { type: "inbound-rtp", kind: "video", framesDecoded: 60, bytesReceived: 10000, trackIdentifier: "PRIVATE_TRACK", ssrc: 999 },
      { type: "inbound-rtp", mediaType: "audio", totalSamplesReceived: 48000, bytesReceived: 1000 },
      { type: "outbound-rtp", kind: "video", framesEncoded: 90, bytesSent: 15000, sdp: "PRIVATE_SDP" },
    ]));
    expect(snapshot.selectedPair).toEqual({ local: { type: "relay", protocol: "udp", relayProtocol: "tls" },
      remote: { type: "relay", protocol: "udp", relayProtocol: "unavailable" },
      bytesReceived: 123, bytesSent: 456, roundTripSeconds: 0.05 });
    expect(snapshot.media).toHaveLength(3);
    expect(snapshot.media[0]).toMatchObject({ direction: "inbound", kind: "video", framesDecoded: 60 });
    expect(JSON.stringify(snapshot)).not.toMatch(/PRIVATE|ADDRESS|private-pair-id|local-id|remote-id|54321|ssrc|999/);
  });
  it("supports the nominated-pair fallback and rejects non-finite counters and unexpected strings", () => {
    const snapshot = meetingConnectionEvidence(report([
      { type: "candidate-pair", nominated: true, state: "succeeded", localCandidateId: "a", currentRoundTripTime: Infinity, bytesSent: -1 },
      { id: "a", candidateType: "PRIVATE_ADDRESS", protocol: "PRIVATE_PROTOCOL" },
      { type: "inbound-rtp", kind: "video", framesDecoded: NaN },
    ]));
    expect(snapshot.selectedPair?.roundTripSeconds).toBeNull();
    expect(snapshot.selectedPair?.bytesSent).toBeNull();
    expect(snapshot.media[0].framesDecoded).toBeNull();
    expect(JSON.stringify(snapshot)).not.toContain("PRIVATE");
  });
  it("marks missing selected pair explicitly instead of inventing relay success", () => {
    expect(meetingConnectionEvidence(report([]))).toEqual({ selectedPair: null, media: [] });
  });
});
