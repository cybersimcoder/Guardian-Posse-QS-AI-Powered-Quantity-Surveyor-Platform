// ─── Suite D — Mac WiFi Defense rogue-AP detector unit tests ─────────────────
//
// WHAT THIS PROVES
// ─────────────────
// The rogue-AP matching logic extracted from runDefense() inside the
// mac-wifi-defense agent.js (kojie-hub.ts ~line 3057–3066) correctly fires
// wifi_rogue_detected for evil-twin APs and open-security spoofs, and stays
// silent on a clean scan.
//
// Scenarios covered:
//   D1 — evil-twin: known SSID but wrong BSSID → rogues non-empty, threat "evil-twin"
//   D2 — open-security spoof: known SSID + matching BSSID but security NONE
//   D3 — combined: evil-twin + open-security (matching SSID, wrong BSSID, security NONE)
//   D4 — clean scan: SSID in allowlist, BSSID matches → rogues empty
//   D5 — AP with an SSID not in the allowlist at all → not flagged
//   D6 — BSSID comparison is case-insensitive (upper vs lower should match)
//   D7 — multiple known BSSIDs for the same SSID (multi-AP network): correct one clears

import { describe, it, expect } from "vitest";

// ── Rogue-AP matching logic extracted verbatim from runDefense() ───────────────
//
// Source: artifacts/api-server/src/routes/kojie-hub.ts, ~lines 3057–3066
// (inside the mac-wifi-defense agent.js script template)
//
//   const rogues = [];
//   for (const ap of aps) {
//     if (!ap) continue;
//     const bySSID = known.filter((k) => k.ssid === ap.ssid);
//     if (bySSID.length > 0) {
//       const legitBSSIDs = bySSID.map((k) => k.bssid.toLowerCase());
//       if (!legitBSSIDs.includes(ap.bssid.toLowerCase()))
//         rogues.push({ ap, knownBSSIDs: legitBSSIDs, threat: "evil-twin" });
//       if (ap.security === "NONE")
//         rogues.push({ ap, threat: "open-ssid-spoof" });
//     }
//   }

type AP = {
  ssid: string;
  bssid: string;
  rssi: number;
  channel: string;
  security: string;
};

type KnownRouter = {
  ssid: string;
  bssid: string;
};

type RogueEntry = {
  ap: AP;
  knownBSSIDs?: string[];
  threat: "evil-twin" | "open-ssid-spoof";
};

/** Mirror of runDefense() rogue-detection block — pure, no I/O */
function detectRogues(aps: Array<AP | null>, known: KnownRouter[]): RogueEntry[] {
  const rogues: RogueEntry[] = [];
  for (const ap of aps) {
    if (!ap) continue;
    const bySSID = known.filter((k) => k.ssid === ap.ssid);
    if (bySSID.length > 0) {
      const legitBSSIDs = bySSID.map((k) => k.bssid.toLowerCase());
      if (!legitBSSIDs.includes(ap.bssid.toLowerCase()))
        rogues.push({ ap, knownBSSIDs: legitBSSIDs, threat: "evil-twin" });
      if (ap.security === "NONE")
        rogues.push({ ap, threat: "open-ssid-spoof" });
    }
  }
  return rogues;
}

// ── Shared fixtures ────────────────────────────────────────────────────────────

const KNOWN: KnownRouter[] = [
  { ssid: "CorpWiFi",     bssid: "aa:bb:cc:dd:ee:ff" },
  { ssid: "HomeNetwork",  bssid: "11:22:33:44:55:66" },
];

function makeAP(overrides: Partial<AP> & Pick<AP, "ssid" | "bssid">): AP {
  return {
    rssi:     -65,
    channel:  "6",
    security: "WPA2(PSK/AES/AES)",
    ...overrides,
  };
}

// ─────────────────────────────────────────────────────────────────────────────
// Suite D — rogue-AP detector
// ─────────────────────────────────────────────────────────────────────────────

describe("D — Mac WiFi Defense rogue-AP detector unit tests", () => {

  // ── D1: evil-twin — matching SSID, wrong BSSID ───────────────────────────

  it("D1 — evil-twin AP (known SSID, wrong BSSID) produces rogues array of length ≥ 1", () => {
    const evilTwin = makeAP({ ssid: "CorpWiFi", bssid: "de:ad:be:ef:00:01" }); // not in KNOWN
    const rogues = detectRogues([evilTwin], KNOWN);
    expect(rogues.length).toBeGreaterThanOrEqual(1);
  });

  it("D1b — evil-twin entry has threat='evil-twin' and lists the legitimate BSSIDs", () => {
    const evilTwin = makeAP({ ssid: "CorpWiFi", bssid: "de:ad:be:ef:00:01" });
    const rogues = detectRogues([evilTwin], KNOWN);
    const hit = rogues.find((r) => r.threat === "evil-twin");
    expect(hit).toBeDefined();
    expect(hit!.knownBSSIDs).toContain("aa:bb:cc:dd:ee:ff");
    expect(hit!.ap.ssid).toBe("CorpWiFi");
    expect(hit!.ap.bssid).toBe("de:ad:be:ef:00:01");
  });

  // ── D2: open-security spoof — known SSID + matching BSSID but security NONE

  it("D2 — open-security spoof (known SSID, correct BSSID, security NONE) produces rogues array of length ≥ 1", () => {
    const spoof = makeAP({ ssid: "HomeNetwork", bssid: "11:22:33:44:55:66", security: "NONE" });
    const rogues = detectRogues([spoof], KNOWN);
    expect(rogues.length).toBeGreaterThanOrEqual(1);
  });

  it("D2b — open-security spoof entry has threat='open-ssid-spoof'", () => {
    const spoof = makeAP({ ssid: "HomeNetwork", bssid: "11:22:33:44:55:66", security: "NONE" });
    const rogues = detectRogues([spoof], KNOWN);
    const hit = rogues.find((r) => r.threat === "open-ssid-spoof");
    expect(hit).toBeDefined();
    expect(hit!.ap.ssid).toBe("HomeNetwork");
  });

  // ── D3: combined — wrong BSSID AND security NONE → two rogue entries ───────

  it("D3 — wrong BSSID + security NONE generates both evil-twin and open-ssid-spoof entries", () => {
    const combo = makeAP({ ssid: "CorpWiFi", bssid: "ff:ee:dd:cc:bb:aa", security: "NONE" });
    const rogues = detectRogues([combo], KNOWN);
    const threats = rogues.map((r) => r.threat);
    expect(threats).toContain("evil-twin");
    expect(threats).toContain("open-ssid-spoof");
    expect(rogues.length).toBe(2);
  });

  // ── D4: clean scan — SSID + BSSID both match, normal security → no rogues ──

  it("D4 — clean scan (correct SSID + BSSID, encrypted) produces empty rogues array", () => {
    const legit = makeAP({ ssid: "CorpWiFi", bssid: "aa:bb:cc:dd:ee:ff" });
    const rogues = detectRogues([legit], KNOWN);
    expect(rogues).toHaveLength(0);
  });

  it("D4b — multiple clean APs all produce empty rogues array", () => {
    const aps = [
      makeAP({ ssid: "CorpWiFi",    bssid: "aa:bb:cc:dd:ee:ff" }),
      makeAP({ ssid: "HomeNetwork", bssid: "11:22:33:44:55:66" }),
    ];
    expect(detectRogues(aps, KNOWN)).toHaveLength(0);
  });

  // ── D5: unknown SSID — not in allowlist → not flagged at all ────────────────

  it("D5 — AP whose SSID is not in known-routers.json is not flagged as a rogue", () => {
    const stranger = makeAP({ ssid: "NeighborWifi", bssid: "99:88:77:66:55:44" });
    const rogues = detectRogues([stranger], KNOWN);
    expect(rogues).toHaveLength(0);
  });

  it("D5b — empty known-routers list means no AP can be flagged", () => {
    const ap = makeAP({ ssid: "CorpWiFi", bssid: "de:ad:be:ef:00:01" });
    expect(detectRogues([ap], [])).toHaveLength(0);
  });

  // ── D6: BSSID comparison is case-insensitive ─────────────────────────────────

  it("D6a — uppercase BSSID in scan matches lowercase entry in known-routers (no rogue)", () => {
    // known: "aa:bb:cc:dd:ee:ff", scanned: "AA:BB:CC:DD:EE:FF"
    const upper = makeAP({ ssid: "CorpWiFi", bssid: "AA:BB:CC:DD:EE:FF" });
    expect(detectRogues([upper], KNOWN)).toHaveLength(0);
  });

  it("D6b — mixed-case BSSID in scan matches known-routers entry (no rogue)", () => {
    const mixed = makeAP({ ssid: "CorpWiFi", bssid: "Aa:Bb:Cc:Dd:Ee:Ff" });
    expect(detectRogues([mixed], KNOWN)).toHaveLength(0);
  });

  it("D6c — uppercase BSSID stored in known-routers matches lowercase scan (no rogue)", () => {
    const knownUpper: KnownRouter[] = [{ ssid: "CorpWiFi", bssid: "AA:BB:CC:DD:EE:FF" }];
    const lower = makeAP({ ssid: "CorpWiFi", bssid: "aa:bb:cc:dd:ee:ff" });
    expect(detectRogues([lower], knownUpper)).toHaveLength(0);
  });

  // ── D7: multi-AP network — two known BSSIDs for the same SSID ──────────────

  it("D7a — AP matches one of two known BSSIDs for the same SSID → not flagged", () => {
    const multiKnown: KnownRouter[] = [
      { ssid: "CorpWiFi", bssid: "aa:bb:cc:dd:ee:ff" },
      { ssid: "CorpWiFi", bssid: "aa:bb:cc:dd:ee:00" }, // second access point
    ];
    const ap = makeAP({ ssid: "CorpWiFi", bssid: "aa:bb:cc:dd:ee:00" });
    expect(detectRogues([ap], multiKnown)).toHaveLength(0);
  });

  it("D7b — AP with SSID that has two known BSSIDs but its BSSID matches neither → evil-twin", () => {
    const multiKnown: KnownRouter[] = [
      { ssid: "CorpWiFi", bssid: "aa:bb:cc:dd:ee:ff" },
      { ssid: "CorpWiFi", bssid: "aa:bb:cc:dd:ee:00" },
    ];
    const impostor = makeAP({ ssid: "CorpWiFi", bssid: "de:ad:be:ef:ca:fe" });
    const rogues = detectRogues([impostor], multiKnown);
    const hit = rogues.find((r) => r.threat === "evil-twin");
    expect(hit).toBeDefined();
    // knownBSSIDs should list both legitimate addresses
    expect(hit!.knownBSSIDs).toContain("aa:bb:cc:dd:ee:ff");
    expect(hit!.knownBSSIDs).toContain("aa:bb:cc:dd:ee:00");
  });

  // ── D8: null entries in aps array are silently skipped ────────────────────────

  it("D8 — null entry in aps array (malformed parse result) does not throw and is ignored", () => {
    const aps: Array<AP | null> = [
      null,
      makeAP({ ssid: "CorpWiFi", bssid: "de:ad:be:ef:00:01" }), // evil-twin
      null,
    ];
    const rogues = detectRogues(aps, KNOWN);
    expect(rogues.length).toBeGreaterThanOrEqual(1);
    expect(rogues.find((r) => r.threat === "evil-twin")).toBeDefined();
  });
});
