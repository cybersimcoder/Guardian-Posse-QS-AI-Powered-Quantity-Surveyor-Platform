/** Whitelist projection only: raw stats contain addresses and must never be exported. */
export function meetingConnectionEvidence(report: RTCStatsReport) {
  const rows: Record<string, any>[] = [];
  report.forEach(row => rows.push(row));
  const transport = rows.find(row => row.type === "transport" && row.selectedCandidatePairId);
  const pair = transport
    ? rows.find(row => row.type === "candidate-pair" && row.id === transport.selectedCandidatePairId)
    : rows.find(row => row.type === "candidate-pair" && row.nominated && row.state === "succeeded");
  const candidate = (id: unknown) => {
    const row = rows.find(row => row.id === id);
    const allowed = (value: unknown, list: string[]) => list.includes(value as string) ? value as string : "unavailable";
    return {
      type: allowed(row?.candidateType, ["host", "srflx", "prflx", "relay"]),
      protocol: allowed(row?.protocol, ["udp", "tcp"]),
      relayProtocol: allowed(row?.relayProtocol, ["udp", "tcp", "tls"]),
    };
  };
  const finite = (value: unknown) => typeof value === "number" && Number.isFinite(value) && value >= 0 ? value : null;
  return {
    selectedPair: pair ? {
      local: candidate(pair.localCandidateId), remote: candidate(pair.remoteCandidateId),
      roundTripSeconds: finite(pair.currentRoundTripTime),
      bytesSent: finite(pair.bytesSent), bytesReceived: finite(pair.bytesReceived),
    } : null,
    media: rows.filter(row => (row.type === "inbound-rtp" || row.type === "outbound-rtp") &&
      !row.isRemote && ["audio", "video"].includes(row.kind ?? row.mediaType)).map(row => ({
      direction: row.type === "inbound-rtp" ? "inbound" : "outbound",
      kind: (row.kind ?? row.mediaType) as "audio" | "video",
      bytesSent: finite(row.bytesSent), bytesReceived: finite(row.bytesReceived),
      packetsLost: finite(row.packetsLost), framesDecoded: finite(row.framesDecoded),
      framesEncoded: finite(row.framesEncoded), totalSamplesReceived: finite(row.totalSamplesReceived),
    })),
  };
}
