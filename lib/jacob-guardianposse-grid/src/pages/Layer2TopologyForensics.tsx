/**
 * /layer2-topology-forensics
 * Layer 2 Topology Evidence Receipt (L2TER) — GP-#318 · PCM-CCV
 *
 * Layer 2 is the hardest forensics layer in incident response: MAC tables
 * age out in 300 seconds, ARP caches clear, STP topology changes leave
 * no persistent log by default, and DHCP snooping bindings are lost on
 * reload. By the time an IR team identifies a lateral movement event,
 * the L2 evidence that would prove the attack path is already gone.
 * L2TER closes the window by sealing each evidence source in a VeriGate
 * chain receipt the moment it is collected — before the switch forgets.
 */
import { useState } from "react";
import { Link } from "wouter";
import { ChevronDown, ChevronUp, Network, Shield, AlertTriangle, Activity } from "lucide-react";
import { IPNotice } from "@/components/IPNotice";
import { AIGovAmbient } from "@/components/AIGovAmbient";

/* ─── Ten L2 evidence sources ───────────────────────────────────────────────── */
const EVIDENCE_SOURCES = [
  {
    source: "MAC Address Table",
    cmd: "show mac address-table [vlan <id>] [address <mac>]",
    what: "Maps every learned MAC address to the switch port it was seen on, the VLAN, and the entry type (dynamic / static / secure). Dynamic entries age out at the configured aging timer — typically 300 seconds. During IR, this table is the ground truth for 'which physical port did this device communicate from, and at what time?'",
    irValue: "Proves lateral movement path: if an attacker's MAC moved from port Gi1/0/3 to Gi1/0/17 between two snapshot timestamps, that movement is a factual record of physical relocation or MAC spoofing. A single snapshot is a moment in time; a VeriGate-sealed time series of snapshots is a motion picture of the attack.",
    gap: "The MAC table is a volatile structure. A forklift switch replacement, a spanning-tree recalculation, or simply waiting 5 minutes erases the entry. Chain of custody requires that the collection timestamp is cryptographically bound to the table contents — otherwise the IR report says 'we believe the attacker was on port Gi1/0/3' with no tamper-evident record of when or how that was observed.",
    seal: "L2TER field: mac_table_snapshot — SHA-256(VLAN_ID || PORT_ID || MAC || TIMESTAMP) per entry, Merkle-committed across all entries. Proof: any single entry can be selectively disclosed to a regulator or court without revealing the full topology.",
  },
  {
    source: "ARP Cache",
    cmd: "show arp [ip-address] [vlan <id>] — or collect from L3 device on the same segment",
    what: "Maps IP addresses to MAC addresses for devices the switch or router has communicated with recently. ARP cache entries typically age out in 4 hours (Cisco default) to 20 minutes (Linux default). During IR, the ARP cache is the bridge between Layer 3 (which IP was involved) and Layer 2 (which MAC and port).",
    irValue: "ARP poisoning / man-in-the-middle attacks are visible as ARP cache inconsistencies: two different MAC addresses claiming the same IP, or a MAC address that has never been seen before appearing for a gateway IP. The ARP cache at the moment of the incident is the primary evidence for MitM attacks at L2.",
    gap: "ARP is unauthenticated by design — any device can send a gratuitous ARP claiming any IP. The forensic challenge is proving that the ARP cache contents at time T were what the IR report claims they were, and that the analyst did not modify the output before documenting it.",
    seal: "L2TER field: arp_cache_snapshot — SHA-256(IP || MAC || INTERFACE || AGE || TIMESTAMP) per entry. If a VeriGate-sealed ARP snapshot shows a gateway MAC pointing to an attacker-controlled device, that is court-ready evidence of ARP poisoning.",
  },
  {
    source: "LLDP / CDP Neighbor Table",
    cmd: "show lldp neighbors detail / show cdp neighbors detail",
    what: "Link Layer Discovery Protocol (IEEE 802.1AB) and Cisco Discovery Protocol advertisements from adjacent network devices. Shows device identity, management IP, interface descriptions, and capability flags for every directly connected device. LLDP/CDP frames are sent every 30 seconds and held for 120 seconds — they do not persist across reboots.",
    irValue: "Topology verification: the LLDP neighbor table shows what the switch believes its physical neighbors are. During IR, an unexpected neighbor (an attacker's device claiming to be a legitimate switch via LLDP) or a missing neighbor (a device that was disconnected during the attack window) is a structural indicator. Combined with MAC table snapshots, LLDP evidence answers 'what was the physical topology at the moment of the incident?'",
    gap: "CDP is sent in cleartext and can be spoofed — an attacker can inject CDP/LLDP frames claiming any device identity. The forensic value of the neighbor table is in baseline deviation: if the IR report establishes a pre-incident baseline topology and then shows a different topology during the attack window, the deviation is evidence of tampering or unauthorized physical access.",
    seal: "L2TER field: lldp_topology_snapshot — device_id, local_port, remote_port, mgmt_ip, capabilities per neighbor. Baseline deviation hash: SHA-256(current_topology XOR baseline_topology) — a non-zero deviation is a structural flag.",
  },
  {
    source: "Spanning Tree Protocol Topology",
    cmd: "show spanning-tree [vlan <id>] detail / show spanning-tree topology-change",
    what: "STP (IEEE 802.1D) / RSTP (802.1w) / MSTP (802.1s) elect a root bridge and calculate a loop-free tree. STP topology change notifications (TCNs) cause all switches to flush their MAC tables — the forensically important event. A sudden TCN during an attack window is a strong indicator of BPDU injection or unauthorized device insertion.",
    irValue: "STP manipulation is a documented attack technique: an attacker who inserts a device with a lower bridge priority causes a root bridge election, which flushes all MAC tables across the STP domain (eliminating prior MAC table evidence) and potentially redirects traffic through the attacker's device. The STP topology change log is the evidence that this occurred.",
    gap: "Most switches do not log STP topology changes to syslog by default (Cisco: requires 'spanning-tree logging' or 'spanning-tree topology-change' debug). STP TCNs are ephemeral events — they are visible in 'show spanning-tree detail' as a counter and recent-change timestamp, but that timestamp is overwritten by the next TCN. Without active collection, STP manipulation evidence is gone within minutes.",
    seal: "L2TER field: stp_topology_snapshot — root_bridge_id, root_port, designated_ports, topology_change_count, last_topology_change_time, bpdu_guard_violations[] per VLAN. Any topology_change_count increment between two sealed snapshots is a tamper flag.",
  },
  {
    source: "VLAN Configuration and Port Assignments",
    cmd: "show vlan brief / show interfaces trunk / show interfaces <port> switchport",
    what: "VLAN assignments determine which broadcast domain each port belongs to. Trunk ports carry multiple VLANs (tagged). VLAN hopping attacks exploit native VLAN misconfiguration or double-tagging to send frames into a VLAN the attacker's port should not have access to.",
    irValue: "During IR, the VLAN map answers: could the attacker's device have accessed sensitive VLANs from their observed port? A device on an access port in VLAN 100 should not be able to reach devices in VLAN 200 without routing. If evidence shows otherwise, either VLAN hopping occurred or there is a routing policy issue. The VLAN configuration at incident time is the baseline for that analysis.",
    gap: "VLAN configurations can be changed post-incident (intentionally or during recovery). A sealed VLAN snapshot taken during or immediately after the incident is the authoritative record of what isolation was in place — critical for regulatory breach reporting that asks 'were sensitive systems properly segmented?'",
    seal: "L2TER field: vlan_config_snapshot — vlan_id, name, active_ports[], trunk_ports[], native_vlan_misconfigs[] per VLAN. native_vlan_misconfigs is an auto-computed field: any trunk port where the native VLAN is also an access VLAN on another port is flagged.",
  },
  {
    source: "Port Security and MAC Address Violation Log",
    cmd: "show port-security [interface <port>] / show port-security address",
    what: "Port security restricts the number of MAC addresses learned on an access port and can lock a port when a violation occurs (restrict / protect / shutdown mode). The violation log captures: the offending MAC address, the port it appeared on, and the violation count.",
    irValue: "Port security violations are the most direct evidence of MAC spoofing or unauthorized device insertion. A shutdown violation on a port means a device with an unauthorized MAC appeared — the violation log captures that MAC and the port. During IR, this is often the first automated evidence that an attacker connected a device to the network.",
    gap: "Violation counters reset on reload. In shutdown mode, the interface goes to err-disabled and requires manual recovery — the violation event is preserved only if syslog was active and the logs were not overwritten. L2TER captures the violation state and the offending MAC addresses in a sealed record before recovery actions (re-enabling the port) destroy the evidence context.",
    seal: "L2TER field: port_security_violations[] — interface, offending_mac, violation_count, violation_action, last_violation_time, current_port_state (err-disabled | active) per violation event.",
  },
  {
    source: "DHCP Snooping Binding Table",
    cmd: "show ip dhcp snooping binding / show ip dhcp snooping statistics",
    what: "DHCP snooping builds a binding table that maps: IP address, MAC address, lease time, VLAN, and the switch port where the DHCP exchange occurred. This is the most authoritative IP-to-MAC-to-port mapping available at L2 — unlike the MAC table, it is built from observed DHCP transactions and includes lease duration.",
    irValue: "The DHCP snooping binding table is the ground truth for 'which port did IP address X.X.X.X get its address from, and when?' During IR, an IP address involved in an attack can be traced to a specific port with a specific lease time. If the lease was issued during the attack window, the binding table entry ties the IP to a physical location.",
    gap: "DHCP snooping bindings are stored in RAM by default (or in a NVRAM/flash file if configured). A switch reload during incident recovery will destroy the binding table unless it was saved to a file — and even then, the file is not cryptographically sealed. L2TER captures a signed snapshot of the full binding table at collection time.",
    seal: "L2TER field: dhcp_snooping_bindings[] — ip, mac, lease_expiry, vlan, interface, binding_type (dynamic/static) per entry. The binding table snapshot is the most portable evidence artifact for mapping an IP address to a physical port at L2.",
  },
  {
    source: "SPAN / RSPAN / ERSPAN Session Configuration",
    cmd: "show monitor session [<n>] / show monitor",
    what: "SPAN (Switched Port Analyzer) mirrors traffic from source ports/VLANs to a destination port for capture. RSPAN extends the mirror across multiple switches via a dedicated VLAN. ERSPAN encapsulates mirrored traffic in GRE for delivery across Layer 3. The session configuration is the evidence that a capture was in place — and that it was (or was not) tampered with.",
    irValue: "SPAN session configuration is evidence in both directions: (1) an authorized SPAN session that was collecting traffic at the time of the incident is the custody record for the packet capture — it proves the capture covered the relevant ports and VLANs; (2) an unauthorized SPAN session (not in the baseline) is itself an indicator of compromise — an attacker who gained switch access may have configured a SPAN session to exfiltrate traffic.",
    gap: "SPAN sessions can be added and removed without logging (no SPAN change syslog by default on most platforms). An attacker who configured a SPAN session, collected data, and then removed it will leave only a transient running-config entry that disappears on reload. L2TER captures the SPAN session state and checks it against the authorized baseline.",
    seal: "L2TER field: span_sessions[] — session_id, source_ports[], source_vlans[], destination_port, encapsulation, status, baseline_authorized (true/false) per session. Any session where baseline_authorized=false is a compromise indicator.",
  },
  {
    source: "Syslog Events — L2-Relevant Messages",
    cmd: "show logging / collect from syslog server — filter: %MAC_MOVE, %STP-2-TOPOLOGY_CHANGE, %PORT_SECURITY-2-PSECURE_VIOLATION, %DHCP_SNOOPING, %CDP, %LLDP",
    what: "Switch syslog events relevant to L2 IR: MAC move events (%MAC_MOVE-4-NOTIF: MAC address moved from port X to port Y in VLAN Z), STP topology change events, port security violations, DHCP snooping untrusted-port drops, and ARP inspection violations. These events are timestamped by the switch's clock.",
    irValue: "MAC move events are the forensic record of lateral movement: every time a MAC address was seen on a different port than where it was previously learned, the switch logs it. A sequence of MAC move events traces an attacker's device as it was moved between ports or as it spoofed the MAC addresses of legitimate devices.",
    gap: "The switch's local log buffer is circular — it overwrites old entries. Without a syslog server, L2-relevant events may be gone within hours. L2TER's syslog capture field documents which log messages were available at collection time and seals them in the evidence chain — even a partial log from a circular buffer is better than no log if it is sealed before overwrite.",
    seal: "L2TER field: syslog_events[] — severity, facility, timestamp, message, source_interface per event. Filtered to L2-relevant message types. The collection timestamp is bound to each syslog event so the chain proves when the evidence was gathered relative to the log entries.",
  },
  {
    source: "Interface Counters and Error Statistics",
    cmd: "show interfaces counters errors / show interfaces <port> counters",
    what: "Per-interface statistics: input/output packets, errors (CRC, giants, runts, collisions), discards, and in/out rates. Error spikes are structural indicators: CRC errors may indicate a cable-level tap, runts/giants may indicate a protocol manipulation tool, and collision spikes (in half-duplex segments) may indicate a hub insertion.",
    irValue: "During IR, interface counters answer 'was there anomalous traffic volume or error patterns on the port the attacker used?' A port that was used for lateral movement may show unusually high input rates during the attack window, or CRC errors if the attacker's device had poor cable termination. Counters reset on reload — they must be collected before recovery actions.",
    gap: "Interface counters are cumulative from the last clear or reload and are not timestamped per-increment. L2TER captures a snapshot at collection time; the IR value comes from comparing against a prior baseline or noting anomalous values (a port that normally has zero CRC errors and now shows 50,000 is significant regardless of the baseline timestamp).",
    seal: "L2TER field: interface_counters[] — interface, input_packets, output_packets, input_errors, output_errors, crc_errors, input_rate_bps, output_rate_bps, collection_timestamp per interface.",
  },
];

/* ─── L2TER receipt fields ───────────────────────────────────────────────────── */
const L2TER_FIELDS = [
  { field: "l2ter_id",                  category: "Identifier",    note: "Unique per collection event — one L2TER per switch per collection timestamp" },
  { field: "switch_identity",           category: "Reference",     note: "hostname, management_ip, platform, ios_version, serial_number — device identity bound to every evidence snapshot" },
  { field: "collection_timestamp",      category: "Reference",     note: "ISO 8601 UTC timestamp with NTP source and stratum — time accuracy is critical for correlating L2 snapshots with SIEM events" },
  { field: "collector_credential",      category: "Authorization", note: "Identity of the IR analyst or automated collector that ran the commands — the chain of custody anchor for who gathered this evidence" },
  { field: "mac_table_snapshot",        category: "Evidence",      note: "Merkle commitment over all MAC-port-VLAN-timestamp entries. Selective disclosure supported — individual entries can be disclosed to counsel without revealing full topology" },
  { field: "arp_cache_snapshot",        category: "Evidence",      note: "SHA-256(IP || MAC || INTERFACE || AGE || TIMESTAMP) per entry. IP-to-MAC-to-port ground truth" },
  { field: "lldp_topology_snapshot",   category: "Evidence",      note: "Neighbor device identities and ports. Baseline deviation hash flags unauthorized neighbors" },
  { field: "stp_topology_snapshot",    category: "Evidence",      note: "Root bridge, port states, TCN count and last-change time per VLAN. TCN increment between snapshots = tamper flag" },
  { field: "vlan_config_snapshot",     category: "Evidence",      note: "VLAN-to-port mapping. native_vlan_misconfigs[] auto-flagged — prerequisite for VLAN hopping analysis" },
  { field: "port_security_violations[]", category: "Evidence",    note: "Offending MAC, port, violation count, err-disabled state. Direct MAC spoofing / unauthorized insertion evidence" },
  { field: "dhcp_snooping_bindings[]",  category: "Evidence",     note: "IP-to-MAC-to-port-to-VLAN binding table. Most authoritative L2 address mapping; lost on reload without this capture" },
  { field: "span_sessions[]",           category: "Evidence",     note: "All SPAN/RSPAN/ERSPAN sessions. baseline_authorized flag — unauthorized sessions are compromise indicators" },
  { field: "syslog_events[]",           category: "Evidence",     note: "L2-filtered syslog: MAC_MOVE, STP_TCN, port-security violations, ARP inspection drops. Circular buffer snapshot" },
  { field: "interface_counters[]",      category: "Evidence",     note: "Per-interface error and rate counters. Error spikes correlate with attack tool signatures (CRC = cable tap; runts/giants = protocol manipulation)" },
  { field: "aigr_refs[]",               category: "Governance",   note: "References to AIGR receipts for any AI-assisted anomaly detection run against this topology snapshot — closes the AI governance gap on L2 analysis" },
  { field: "l2ter_chain_root",          category: "Integrity",    note: "Merkle root over all evidence fields — the single hash that commits the entire L2 evidence package. Matches the VeriGate frame anchor in the CRTA chain" },
  { field: "l2ter_signature",           category: "Integrity",    note: "Signed by collector_credential — collector's identity and collection timestamp are on record in the chain" },
];

/* ─── AI-assisted L2 anomaly detection → AIGR governance ────────────────────── */
const AI_DETECTIONS = [
  {
    threat: "MAC Spoofing Detection",
    indicator: "Same MAC appearing on multiple ports within a short window — or a MAC that matches a known-good device appearing on an unexpected port.",
    aiRole: "ML-based MAC behavioral analysis: train on baseline MAC-to-port-to-VLAN patterns over time. Flag any MAC whose port changes more frequently than the baseline distribution, especially when the new port is in a different security zone.",
    aiGap: "The AI model was trained on a specific baseline topology. If the baseline includes legitimate VLAN migrations (workstation moves), the model must distinguish authorized moves (DHCP re-registration visible in the snooping table) from unauthorized moves (no corresponding DHCP event). This scope boundary is an AIGR field: authorized_topology_scope[].",
  },
  {
    threat: "ARP Poisoning Detection",
    indicator: "An IP-to-MAC binding that changes without a corresponding DHCP event, or a MAC address claiming a gateway IP that is not the gateway's actual MAC.",
    aiRole: "Temporal ARP consistency analysis: compare ARP cache snapshots over time. Flag any IP whose MAC changes without a DHCP release/renew event. Weight gateway IPs higher — an attacker claiming the gateway IP is a higher-severity event than a workstation IP change.",
    aiGap: "The AI model must be authorized for the specific IP ranges and gateway addresses it is monitoring. An AIGR field: authorized_monitoring_scope (CIDR ranges, gateway IPs). Analysis outside this scope generates AIGR scope_flag: MONITORING_SCOPE_EXCEEDED.",
  },
  {
    threat: "STP Manipulation Detection",
    indicator: "Unexpected root bridge election, topology change notification (TCN) burst, or BPDU arrival on an access port where BPDUs should not appear.",
    aiRole: "STP topology change rate analysis: model the expected TCN rate for the topology under normal conditions (link flaps, VLAN changes). Flag TCN bursts that exceed the expected rate, or any TCN that originates from a port that has never been a designated port in the baseline.",
    aiGap: "STP manipulation detection requires knowledge of the authorized topology — which bridges are legitimate, which ports should be designated vs. blocking. AIGR field: authorized_stp_topology (root_bridge_id, designated_ports[]). A root bridge change to an unauthorized bridge_id generates AIGR flag: STP_ROOT_COMPROMISE.",
  },
  {
    threat: "VLAN Hopping Detection",
    indicator: "Traffic appearing in a VLAN that is not accessible from the source port's VLAN assignment, or double-tagged frames arriving on an access port.",
    aiRole: "Traffic flow analysis across VLAN boundaries: detect flows where source MAC/IP is in VLAN A and destination MAC/IP is in VLAN B, without a routing event in between. Flag native VLAN inconsistencies between adjacent trunk ports.",
    aiGap: "VLAN hopping detection is sensitive to the specific native VLAN configuration. AIGR field: authorized_native_vlan_config (port-to-native-vlan mapping). Any traffic flow that exploits a native VLAN mismatch generates AIGR flag: VLAN_ISOLATION_BREACH.",
  },
  {
    threat: "Unauthorized SPAN Session Detection",
    indicator: "A SPAN session that was not in the authorized baseline configuration — specifically, a new SPAN session that sends traffic to an unexpected destination port.",
    aiRole: "SPAN configuration drift detection: compare the current SPAN session configuration against the sealed baseline (L2TER's span_sessions[baseline_authorized]). Flag any session where baseline_authorized=false, or any change to an authorized session's destination port.",
    aiGap: "SPAN detection is a configuration comparison, not a traffic analysis — AI adds value in correlating unauthorized SPAN sessions with other anomaly indicators (new MAC addresses, increased traffic rates on the SPAN destination port). AIGR monitors the model that performs this correlation, not the comparison itself.",
  },
];

function EvidenceCard({ e, open, toggle }: { e: typeof EVIDENCE_SOURCES[0]; open: boolean; toggle: () => void }) {
  return (
    <div className="border border-border/60 rounded overflow-hidden">
      <button onClick={toggle} className="w-full text-left px-4 py-3 flex items-start justify-between gap-4 hover:bg-primary/5 transition-colors">
        <div>
          <div className="text-[13px] font-mono font-bold text-foreground mb-0.5">{e.source}</div>
          <code className="text-[8px] font-mono text-sky-400/80">{e.cmd}</code>
        </div>
        {open ? <ChevronUp className="w-4 h-4 text-muted-foreground shrink-0 mt-1" /> : <ChevronDown className="w-4 h-4 text-muted-foreground shrink-0 mt-1" />}
      </button>
      {open && (
        <div className="px-4 pb-4 pt-1 border-t border-border/40 space-y-3">
          <div>
            <div className="text-[7px] font-mono uppercase tracking-widest text-muted-foreground mb-1">What it shows</div>
            <p className="text-[13px] font-mono text-muted-foreground leading-relaxed">{e.what}</p>
          </div>
          <div>
            <div className="text-[7px] font-mono uppercase tracking-widest text-sky-400/80 mb-1">IR value</div>
            <p className="text-[13px] font-mono text-muted-foreground leading-relaxed">{e.irValue}</p>
          </div>
          <div>
            <div className="text-[7px] font-mono uppercase tracking-widest text-red-400/80 mb-1">Evidence gap (why it disappears)</div>
            <p className="text-[13px] font-mono text-muted-foreground leading-relaxed">{e.gap}</p>
          </div>
          <div className="border-l-2 border-primary/40 pl-3">
            <div className="text-[7px] font-mono uppercase tracking-widest text-primary mb-1">L2TER seal</div>
            <p className="text-[13px] font-mono text-muted-foreground leading-relaxed">{e.seal}</p>
          </div>
        </div>
      )}
    </div>
  );
}

export default function Layer2TopologyForensics() {
  const [openSource, setOpenSource] = useState<number | null>(0);
  const [openAi, setOpenAi] = useState<number | null>(null);

  return (
    <div className="min-h-screen bg-background text-foreground">
      <AIGovAmbient />

      <div className="border-b border-border/60 bg-background/80 backdrop-blur-sm sticky top-20 z-10 pcm-panel-bg">
        <div className="container mx-auto px-6 py-3 flex items-center justify-between">
          <span className="text-[13px] font-mono uppercase tracking-[0.2em] text-muted-foreground">
            Layer 2 Topology Forensics · Guardian Posse × VeriGate
          </span>
          <div className="flex items-center gap-4">
            <Link href="/ai-inference-governance" className="text-[13px] font-mono uppercase tracking-widest text-muted-foreground hover:text-primary transition-colors">AIGR →</Link>
            <Link href="/infrastructure-ai-governance" className="text-[13px] font-mono uppercase tracking-widest text-muted-foreground hover:text-primary transition-colors">IAGR →</Link>
            <Link href="/verigate-pi-testbed" className="text-[13px] font-mono uppercase tracking-widest text-muted-foreground hover:text-primary transition-colors">VeriGate →</Link>
          </div>
        </div>
      </div>

      <div className="container mx-auto px-6 py-16 max-w-4xl">

        {/* Masthead */}
        <div className="border border-border/60 p-6 mb-14">
          <div className="text-[13px] font-mono uppercase tracking-[0.25em] text-muted-foreground mb-1">Guardian Posse, LLC · VeriGate Division</div>
          <div className="text-[13px] font-mono uppercase tracking-widest text-muted-foreground mb-3">For: IR Teams / SOC Analysts / Network Forensics / Litigation Support / CISA / NSA CISA Advisory · Unclassified</div>
          <h1 className="font-serif text-3xl font-bold mb-1">Layer 2 Topology Evidence Receipt</h1>
          <p className="text-muted-foreground text-sm font-serif italic mb-4">
            The Switch Knows What Happened. L2TER Seals That Knowledge Before the MAC Table Ages Out, the ARP Cache Clears, and STP Forgets the Topology Change That Proved the Attack Path
          </p>
          <div className="flex flex-wrap gap-4 text-[13px] font-mono text-muted-foreground border-t border-border/40 pt-3">
            <span>DOC: GP-L2TER-001</span><span>REV: A</span><span>ISSUED: 2026</span>
            <span className="text-amber-400 font-bold">GP-#318 L2TER · PCM-CCV — PREPARING FOR FILING</span>
            <span className="text-sky-400 font-bold">BRIDGES: VeriGate Frame Anchor → FAM-IR Incident Chain · AIGR (GP-#310) · CMMC AC.L2 / IR.L2</span>
          </div>
          <div className="mt-4 border border-primary/30 bg-primary/5 rounded p-4">
            <div className="text-[8px] font-mono uppercase tracking-widest text-primary mb-2">The evidence window this page protects</div>
            <p className="text-[13px] font-mono text-muted-foreground leading-relaxed">
              MAC tables age out in <span className="text-foreground font-bold">300 seconds</span>. ARP caches clear in 4 to 20 minutes. STP topology change events overwrite on the next topology change. DHCP snooping bindings disappear on reload. SPAN sessions leave no log when added or removed. By the time an IR team receives the escalation and reaches a switch CLI, <span className="text-foreground font-bold">the Layer 2 evidence that proves the attack path has already aged out.</span> L2TER defines the 10 evidence sources that must be sealed within the first 5 minutes of switch access — and provides the VeriGate chain receipt that makes each snapshot tamper-evident for litigation, regulatory disclosure, and NRC/DOE breach reporting.
            </p>
          </div>
        </div>

        {/* The ten evidence sources */}
        <div className="mb-14">
          <div className="flex items-center gap-3 mb-4">
            <Network className="w-4 h-4 text-primary shrink-0" />
            <div className="text-[13px] font-mono uppercase tracking-widest text-muted-foreground">§1 — Ten Evidence Sources — Collect and Seal in the First Five Minutes</div>
          </div>
          <p className="text-[13px] font-mono text-muted-foreground mb-4 leading-relaxed">Each source is listed with the CLI command, what it proves forensically, why it disappears, and how L2TER seals it. The ordering reflects evidence volatility — source 1 (MAC table) is the most volatile and must be collected first.</p>
          <div className="space-y-1.5">
            {EVIDENCE_SOURCES.map((e, i) => (
              <EvidenceCard key={e.source} e={e} open={openSource === i} toggle={() => setOpenSource(openSource === i ? null : i)} />
            ))}
          </div>
        </div>

        {/* L2TER receipt structure */}
        <div className="mb-14">
          <div className="text-[13px] font-mono uppercase tracking-widest text-muted-foreground mb-2">§2 — L2TER Receipt Structure (GP-#318 · PCM-CCV)</div>
          <IPNotice context="L2TER receipt field architecture and evidence sealing schema" />
          <p className="text-[13px] font-mono text-muted-foreground mb-4 leading-relaxed">The L2TER is issued per switch per collection event. A multi-switch collection (IR across a campus network) generates one L2TER per switch, with all receipts Merkle-committed into an IR-event-level root. The ir_event_root is what gets attached to the incident report — one hash that commits all switch evidence collected during the incident.</p>
          <div className="border border-border/60 rounded overflow-hidden">
            <div className="grid grid-cols-12 text-[8px] font-mono uppercase tracking-widest text-muted-foreground px-4 py-2 border-b border-border/40 bg-muted/5">
              <span className="col-span-4">Field</span><span className="col-span-2">Category</span><span className="col-span-6">Capability</span>
            </div>
            {L2TER_FIELDS.map((f, i) => (
              <div key={f.field} className={`grid grid-cols-12 px-4 py-2.5 text-[13px] font-mono items-start gap-2 ${i % 2 === 0 ? "" : "bg-muted/5"}`}>
                <span className="col-span-4 text-primary font-bold break-all">{f.field}</span>
                <span className="col-span-2 text-muted-foreground/70">{f.category}</span>
                <span className="col-span-6 text-muted-foreground leading-relaxed">{f.note}</span>
              </div>
            ))}
          </div>
        </div>

        {/* AI-assisted L2 anomaly detection */}
        <div className="mb-14">
          <div className="flex items-center gap-3 mb-4">
            <Activity className="w-4 h-4 text-primary shrink-0" />
            <div className="text-[13px] font-mono uppercase tracking-widest text-muted-foreground">§3 — AI-Assisted L2 Anomaly Detection → AIGR Governance</div>
          </div>
          <p className="text-[13px] font-mono text-muted-foreground mb-4 leading-relaxed">AI analysis of L2 topology snapshots can detect MAC spoofing, ARP poisoning, STP manipulation, VLAN hopping, and unauthorized SPAN sessions faster than a human analyst scanning raw CLI output. Each AI detection has a scope boundary — the model is only valid for the topology it was trained on. AIGR governs the AI inference; L2TER provides the evidence it analyzes.</p>
          <div className="space-y-1.5">
            {AI_DETECTIONS.map((a, i) => (
              <div key={a.threat} className="border border-border/60 rounded overflow-hidden">
                <button onClick={() => setOpenAi(openAi === i ? null : i)} className="w-full text-left px-4 py-3 flex items-center justify-between gap-4 hover:bg-primary/5 transition-colors">
                  <div className="flex items-center gap-3">
                    <AlertTriangle className="w-3 h-3 text-amber-400 shrink-0" />
                    <div className="text-[13px] font-mono font-bold text-foreground">{a.threat}</div>
                  </div>
                  {openAi === i ? <ChevronUp className="w-4 h-4 text-muted-foreground shrink-0" /> : <ChevronDown className="w-4 h-4 text-muted-foreground shrink-0" />}
                </button>
                {openAi === i && (
                  <div className="px-4 pb-4 pt-1 border-t border-border/40 space-y-3">
                    <div>
                      <div className="text-[7px] font-mono uppercase tracking-widest text-red-400/80 mb-1">Indicator</div>
                      <p className="text-[13px] font-mono text-muted-foreground leading-relaxed">{a.indicator}</p>
                    </div>
                    <div>
                      <div className="text-[7px] font-mono uppercase tracking-widest text-sky-400/80 mb-1">AI role</div>
                      <p className="text-[13px] font-mono text-muted-foreground leading-relaxed">{a.aiRole}</p>
                    </div>
                    <div className="border-l-2 border-amber-500/50 pl-3">
                      <div className="text-[7px] font-mono uppercase tracking-widest text-amber-400/80 mb-1">AIGR governance scope boundary</div>
                      <p className="text-[13px] font-mono text-muted-foreground leading-relaxed">{a.aiGap}</p>
                    </div>
                  </div>
                )}
              </div>
            ))}
          </div>
        </div>

        {/* Chain of custody path */}
        <div className="mb-14">
          <div className="flex items-center gap-3 mb-4">
            <Shield className="w-4 h-4 text-primary shrink-0" />
            <div className="text-[13px] font-mono uppercase tracking-widest text-muted-foreground">§4 — Chain of Custody Path — L2 Evidence to Regulatory Disclosure</div>
          </div>
          <div className="space-y-1.5">
            {[
              { step: "Immediate collection (0–5 min)", note: "MAC table → ARP cache → LLDP neighbors → STP topology → VLAN config → SPAN sessions. These six sources are the most volatile. Port security, DHCP snooping, syslog, and interface counters can follow but these six must be captured before anything else on the switch is touched.", tag: "Volatility window" },
              { step: "L2TER issuance", note: "Each collected artifact is hashed and bound into the L2TER receipt. The collector_credential signs the receipt with a timestamp aligned to NTP — the evidence's forensic integrity is established at collection time, not when the IR report is written weeks later.", tag: "Seal" },
              { step: "VeriGate frame anchor", note: "The L2TER's l2ter_chain_root is submitted as a VeriGate frame anchor: a timestamped, externally verifiable commitment to the L2 evidence state at a specific moment. If the evidence is later challenged ('how do we know the MAC table wasn't fabricated?'), the VeriGate anchor proves the hash existed before the challenge was raised.", tag: "External verification" },
              { step: "AIGR receipt for AI analysis", note: "Any AI-assisted anomaly detection run against the L2TER evidence generates an AIGR receipt: which model ran, what topology scope it was authorized for, what flags it raised. The IR report can then say: 'AI analysis of the sealed MAC table snapshots detected MAC spoofing at 14:32 UTC — AIGR receipt [hash] governs the AI inference.'", tag: "AI governance" },
              { step: "FAM-IR incident chain entry", note: "The L2TER receipt and AIGR receipts are submitted as evidence artifacts in the FAM-IR incident response chain (INC-CR/EVD-CR). The IR chain links all evidence artifacts to the incident record — creating the complete evidence package for regulatory disclosure, insurance claim, or litigation.", tag: "Incident record" },
              { step: "Regulatory disclosure", note: "CISA mandatory incident reporting (Cyber Incident Reporting for Critical Infrastructure Act, CIRCIA), SEC cybersecurity disclosure (17 CFR 229), HIPAA breach notification, NRC 10 CFR 73.77, and state data breach laws all require disclosure of what happened and when. The L2TER → VeriGate → AIGR → FAM-IR chain provides a tamper-evident record of the L2 evidence that was available and how it was analyzed — defensible in front of a regulator who asks 'prove you investigated this properly.'", tag: "Compliance" },
            ].map((c, i, arr) => (
              <div key={c.step} className="flex items-start gap-3 border border-border/40 rounded p-3">
                <div className="flex flex-col items-center w-7 shrink-0 mt-1">
                  <div className={`w-5 h-5 rounded-full flex items-center justify-center text-[13px] font-mono font-bold ${i === arr.length - 1 ? 'bg-primary/20 text-primary' : 'bg-muted/30 text-muted-foreground'}`}>{i + 1}</div>
                  {i < arr.length - 1 && <div className="w-px h-3 bg-border/40 my-0.5" />}
                </div>
                <div className="flex-1">
                  <div className="flex items-center gap-2 mb-1">
                    <div className={`text-[13px] font-mono font-bold ${i === arr.length - 1 ? 'text-primary' : 'text-foreground'}`}>{c.step}</div>
                    <span className="text-[7px] font-mono uppercase tracking-widest text-muted-foreground border border-border/40 px-1.5 py-0.5 rounded">{c.tag}</span>
                  </div>
                  <p className="text-[13px] font-mono text-muted-foreground leading-relaxed">{c.note}</p>
                </div>
              </div>
            ))}
          </div>
        </div>

        {/* Platform context */}
        <div className="mb-14">
          <div className="text-[13px] font-mono uppercase tracking-widest text-muted-foreground mb-4">§5 — Platform Context — Where L2TER Fits in the Guardian Posse Stack</div>
          <div className="grid grid-cols-2 gap-3">
            {[
              { artifact: "VeriGate (GP-#01/02/28)", role: "Frame anchor and CRTA chain. The L2TER chain_root is submitted as a VeriGate anchor — the same cryptographic structure used for video evidence is applied to L2 topology snapshots.", link: "/verigate-pi-testbed", linkLabel: "VeriGate →" },
              { artifact: "AIGR (GP-#310)", role: "Governs AI-assisted L2 anomaly detection. Any ML model that analyzes L2TER snapshots for MAC spoofing, ARP poisoning, or STP manipulation runs under an AIGR receipt.", link: "/ai-inference-governance", linkLabel: "AIGR →" },
              { artifact: "FAM-IR (GP-#230–233)", role: "INC-CR / CTN-CR / EVD-CR / RCA-CR — the incident response evidence chain. L2TER receipts are submitted as EVD-CR (evidence chain) artifacts in the FAM-IR family.", link: "/incident-response-evidence", linkLabel: "FAM-IR →" },
              { artifact: "IAGR (GP-#315)", role: "L2 switches in critical infrastructure (power grid SCADA networks, pipeline OT networks) fall under IAGR's multi-regulatory framework. L2TER evidence collected from ICS-adjacent switches references IAGR as the governing framework.", link: "/infrastructure-ai-governance", linkLabel: "IAGR →" },
              { artifact: "NAGR (GP-#317)", role: "L2 switches in NRC/DOE facility networks fall under NAGR's RSO authorization scope. MAC table evidence from switches in a radiation area network is part of the NAGR-governed AI analysis chain.", link: "/nuclear-ai-governance", linkLabel: "NAGR →" },
              { artifact: "FAM-IT / FAM-ND (GP-#234–221)", role: "IT/OT bridge (DMZ switch topology forensics) and OT network defense (ICS SPAN evidence collection) extend L2TER into the OT environment — where L2 forensics is even more critical because OT switches often have no SIEM integration.", link: "/it-ot-bridge", linkLabel: "FAM-IT →" },
            ].map((p, i) => (
              <div key={p.artifact} className="border border-border/40 rounded p-3">
                <div className="text-[13px] font-mono font-bold text-foreground mb-1">{p.artifact}</div>
                <p className="text-[13px] font-mono text-muted-foreground leading-relaxed mb-2">{p.role}</p>
                <Link href={p.link} className="text-[8px] font-mono uppercase tracking-widest text-primary hover:underline">{p.linkLabel}</Link>
              </div>
            ))}
          </div>
        </div>

        {/* CTA */}
        <div className="border border-primary/40 bg-primary/5 p-6 mb-10">
          <div className="font-serif text-lg font-bold mb-2">The switch knows what happened. L2TER proves it before the switch forgets.</div>
          <p className="text-[13px] font-mono text-muted-foreground mb-5 leading-relaxed">
            L2TER is deployable as a lightweight collection agent that runs at switch access time and immediately commits each evidence artifact to a VeriGate-anchored receipt. The collection script runs the 10 CLI commands in volatility order, hashes each output, and signs the L2TER receipt — the entire collection and sealing process takes under 30 seconds per switch. Integration scope: Python/Netmiko collection agent + L2TER issuance service + VeriGate anchor submission.
          </p>
          <div className="flex flex-wrap gap-3">
            <a href="mailto:kojie@guardianposse.com" className="border border-primary text-primary font-mono uppercase tracking-widest text-xs px-5 py-2.5 rounded hover:bg-primary/10 transition-colors shadow-[0_0_20px_rgba(212,255,0,0.15)] hover:shadow-[0_0_35px_rgba(212,255,0,0.25)]">
              Request L2TER Integration Scope
            </a>
            <Link href="/verigate-pi-testbed"                  className="border border-border text-muted-foreground font-mono uppercase tracking-widest text-xs px-5 py-2.5 rounded hover:border-primary hover:text-primary transition-colors">VeriGate →</Link>
            <Link href="/ai-inference-governance"   className="border border-border text-muted-foreground font-mono uppercase tracking-widest text-xs px-5 py-2.5 rounded hover:border-primary hover:text-primary transition-colors">AIGR →</Link>
            <Link href="/infrastructure-ai-governance" className="border border-border text-muted-foreground font-mono uppercase tracking-widest text-xs px-5 py-2.5 rounded hover:border-primary hover:text-primary transition-colors">IAGR →</Link>
            <Link href="/nuclear-ai-governance"     className="border border-border text-muted-foreground font-mono uppercase tracking-widest text-xs px-5 py-2.5 rounded hover:border-primary hover:text-primary transition-colors">NAGR →</Link>
          </div>
        </div>

        <div className="border-t border-border/40 pt-6 text-[13px] font-mono text-muted-foreground space-y-1">
          <div>Guardian Posse, LLC · GP-L2TER-001 Rev A · 2026</div>
          <div>GP-#318 (L2TER): preparing stage — not yet filed. CLI commands cited (show mac address-table, show arp, show lldp neighbors detail, show spanning-tree, show vlan brief, show port-security, show ip dhcp snooping binding, show monitor, show logging, show interfaces counters errors) are standard IOS/NX-OS/EOS vendor commands cited for informational IR context — L2TER does not claim any IP in these vendor command structures. The forensic evidence sealing schema (L2TER receipt fields, Merkle commitment structure, VeriGate anchor submission) is the subject of the GP-#318 patent claim. PCM-CCV = PCM Roman numeral 205. FAM-IR (INC-CR/CTN-CR/EVD-CR/RCA-CR) citations are to Guardian Posse's own existing invention family (GP-#230–#233).</div>
        </div>
      </div>
    </div>
  );
}
