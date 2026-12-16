import type { GetJillNetworkCatalogResponse } from "@workspace/api-zod";
import type { z } from "zod";

type JillNetworkPlan = z.infer<typeof GetJillNetworkCatalogResponse>["plans"][number];

/** Reference content only: no discovery, execution, certification or auto-ingest. */
export const JILL_NETWORK_PLANS: JillNetworkPlan[] = [
  {
    id: "layer2", title: "Layer 2 · switching & VLANs",
    focus: "Understand the local segment before interpreting IP connectivity.",
    steps: [
      "Confirm the approved boundary and interface: physical link, switch port, VLAN, tagged/untagged membership and expected peers.",
      "Compare the authorized switch configuration with endpoint link state and neighbor observations. Check unexpected bridges, trunks, duplicate addresses and spanning-tree changes where applicable.",
      "Record discrepancies for human review. A neighbor/MAC entry is an observation, not authenticated asset identity or proof of permitted access.",
    ],
    collect: [
      "Approved topology and interface-to-switch-port/VLAN mapping, including owner and collection time.",
      "Read-only link, neighbor and switch-port observations with source device and tool/version.",
      "Expected versus observed segment membership; document unknowns instead of declaring isolation.",
    ],
    cautions: ["Do not change VLANs, bridge interfaces or run discovery scans from this channel.", "A VLAN alone is not a security boundary."],
    destination: "/lan-network-analyst",
  },
  {
    id: "layer3", title: "Layer 3 · addressing & routing",
    focus: "Trace intended traffic paths across the desktop, gateways and approved services.",
    steps: [
      "Identify approved IPv4/IPv6 addresses, prefix lengths, gateways, DNS resolvers and expected service destinations.",
      "Review route selection, VPN/split-tunnel paths, DNS behavior and return routing against the approved diagram. Distinguish name-resolution failures from routing and firewall failures.",
      "Plan only explicitly authorized connectivity checks. Record direction, source, destination, protocol and time; a successful request does not establish segmentation.",
    ],
    collect: [
      "Timestamped, read-only address/route/DNS observations from the actual installed source.",
      "Approved source/destination/protocol/port matrix and route/VPN boundary diagram.",
      "IPv4 and IPv6 coverage, observed failures, expected return paths and unresolved differences.",
    ],
    cautions: ["Cloud sandbox results cannot observe the installed desktop or prove LAN reachability.", "Do not copy credentials, private keys or CUI into a guidance question."],
    destination: "/hub-network-control",
  },
  {
    id: "firewall", title: "Firewall · policy & traffic",
    focus: "Explain intended rules and collect reviewable observations without changing policy.",
    steps: [
      "Identify the firewall owner, active profiles/interfaces, default actions and the approved network-flow matrix.",
      "Review ingress and egress rules for direction, address scope, protocol, ports, precedence and IPv4/IPv6 coverage. Compare rules with the actual active ruleset, not only a saved policy file.",
      "Collect permitted rule-hit or drop-log observations and propose scoped follow-up checks. Each corrective change needs separate, exact human approval and recovery planning.",
    ],
    collect: [
      "Authorized ruleset export or redacted active-rule observation, timestamp, source and responsible reviewer.",
      "Rule-to-required-flow mapping and exceptions with owners and expiry.",
      "Independently observed allow/deny results for authorized checks; no inferred enforcement from a label.",
    ],
    cautions: ["Guidance is not a firewall test, penetration test or enforcement receipt.", "The Pentesting Pi needs its own scoped, timed authorization before active techniques."],
    destination: "/hub-network-control",
  },
  {
    id: "evidence", title: "Evidence · Jill to Jacob",
    focus: "Prepare networking context for Jacob's human-reviewed CMMC readiness work.",
    steps: [
      "Start from the project's written scope, authorized systems and responsibility assignments. Identify the exact assessment objective the networking observation may support.",
      "Collect only approved source artifacts. Bind each observation to device identity, source, collection time, method, exact bytes/hash and reviewer; separate unknown provenance from verified signatures.",
      "Give Jacob the artifact references, observed facts, exceptions and missing evidence for review in the owning project. No automatic upload, control satisfaction, certification or cross-account handoff occurs here.",
    ],
    collect: [
      "Boundary and data-flow diagrams, approved firewall/segmentation policy and responsibility records.",
      "Source-bound configuration and log references, collection authority, hashes and freshness notes.",
      "Human review disposition, relevant CMMC objectives and unresolved evidence gaps.",
    ],
    cautions: ["This channel does not admit CUI, including on an installed desktop.", "A guidance audit hash or linked VeriGate row is not an authenticated device receipt or receiver acceptance."],
    destination: "/jacob",
  },
  {
    id: "platform", title: "Platform · connected guidance",
    focus: "Use the right existing workspace without confusing links, health and execution evidence.",
    steps: [
      "Use the installed desktop's local account for local Hub operations; use the cloud sandbox for synthetic practice. A cloud login does not establish a connection to the desktop.",
      "Review SpiderClaw Pre-Deploy Status and Audit Trail separately from network observations. Readiness, local-model availability, retained guidance and device execution are different states.",
      "Use Network Nucleus for its existing source-aware evidence workflows and return to the owning project for review. Selecting Jill does not change tool access or permissions.",
    ],
    collect: [
      "Installation/source version, local account scope and actual service/readiness observations.",
      "Guidance event and receipt references with linkage/verification status kept distinct.",
      "Approved project evidence references; retain native signing and hardware acceptance as separate release checks.",
    ],
    cautions: ["No autonomous networking, model training, containment or remote execution is enabled by choosing Jill.", "Raw questions and answers are not retained in channel history; only hashes and metadata are stored."],
    destination: "/network-nucleus",
  },
];
