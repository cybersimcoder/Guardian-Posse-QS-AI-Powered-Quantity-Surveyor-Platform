export type RateType = 'merit' | 'davis_bacon';

export type DeviceProfile = {
  id: string;
  name: string;
  payload: number;
  hz: number;
  compaction: number;
  note?: string;
};

export type NetworkProfile = {
  id: string;
  name: string;
  costPerMB: number;
  displayRate?: string;
};

export type UseCase = {
  title: string;
  metric: string;
  label: string;
  desc: string;
};

export type Account = {
  name: string;
  status: 'protected' | 'pursuing' | 'gated';
  note?: string;
};

export type BenchmarkStatus = 'pending-validation' | 'pilot-in-progress' | 'reference-deployment';

export type StackLayer = {
  layer: string;
  desc: string;
};

export type SnapshotStat = {
  label: string;
  value: string;
  note?: string;
};

export type Vertical = {
  id: string;
  shortName: string;
  fullName: string;
  tagline: string;
  heroLine: string;
  heroAccent: string;
  accent: string;
  calculatorTitle: string;
  calculatorSubtitle: string;
  useCasesTitle: string;
  useCasesSubtitle: string;
  devices: DeviceProfile[];
  networks: NetworkProfile[];
  defaultDeviceCount: number;
  defaultDeviceId: string;
  defaultNetworkId: string;
  useCases: UseCase[];
  accounts: Account[];
  exclusivity: 'requested' | 'milestone-gated' | 'open';
  benchmark: BenchmarkStatus;
  positioning: string;
  cautions?: string[];
  // Optional pointer to a shipping product that proves this vertical.
  liveProduct?: {
    name: string;
    url: string;
    tagline: string;
    cta: string;
    processUrl?: string;
  };
  // Optional pointer to a shipping backend capability that proves this vertical (distinct from liveProduct's product-level demo).
  onPremPipeline?: {
    name: string;
    url: string;
    tagline: string;
    cta: string;
  };
  // Public-facing extensions
  industries: string[];
  edgeDevices: string[];
  headend: string[];
  transportProtocols: string;
  deploymentStack: StackLayer[];
  industrySnapshot: SnapshotStat[];
};

const GRID_DEVICES: DeviceProfile[] = [
  { id: 'ami', name: 'AMI Smart Meter', payload: 120, hz: 1 / (15 * 60), compaction: 6.0 },
  { id: 'derms', name: 'DERMS Inverter', payload: 280, hz: 0.2, compaction: 4.0 },
  { id: 'scada', name: 'SCADA RTU', payload: 200, hz: 2.0, compaction: 5.0 },
  { id: 'pmu', name: 'PMU Synchrophasor', payload: 64, hz: 60.0, compaction: 3.5 },
  { id: 'ied', name: 'Substation IED', payload: 450, hz: 1.0, compaction: 8.0 },
  { id: 'dist', name: 'Dist. Sensor', payload: 80, hz: 1 / 60, compaction: 5.0 },
];

const DEFENSE_DEVICES: DeviceProfile[] = [
  { id: 'ship_telemetry', name: 'Shipboard Sensor Bus', payload: 320, hz: 1.0, compaction: 5.5 },
  { id: 'isr_feed', name: 'Maritime ISR Telemetry', payload: 512, hz: 4.0, compaction: 4.5 },
  { id: 'secure_msg', name: 'Secure Op-Messaging', payload: 180, hz: 0.5, compaction: 6.5 },
  { id: 'dc_workload', name: 'DC Workload Telemetry', payload: 256, hz: 10.0, compaction: 7.0, note: 'Inside high-volume compute' },
  { id: 'edge_relay', name: 'Maritime Edge Gateway', payload: 200, hz: 2.0, compaction: 5.0 },
];

const DEFENSE_NETWORKS: NetworkProfile[] = [
  { id: 'mil_sat', name: 'Mil-Sat Narrowband', costPerMB: 850, displayRate: '$0.83/KB' },
  { id: 'tactical_lte', name: 'Tactical LTE (DOD)', costPerMB: 1.20 },
  { id: 'iridium_certus', name: 'Iridium Certus', costPerMB: 480, displayRate: '$0.47/KB' },
  { id: 'fiber_classified', name: 'Classified Fiber (Amortized)', costPerMB: 0.08 },
];

const DRONE_DEVICES: DeviceProfile[] = [
  { id: 'drone_telemetry', name: 'UAS Mission Telemetry', payload: 220, hz: 5.0, compaction: 5.0 },
  { id: 'fleet_health', name: 'Fleet Battery / Payload', payload: 96, hz: 1.0, compaction: 4.0 },
  { id: 'cmd_adjacent', name: 'Command-Adjacent Msg', payload: 140, hz: 0.5, compaction: 6.0 },
  { id: 'atak_uvc', name: 'ATAK / UVC Workflow', payload: 380, hz: 1.0, compaction: 5.5 },
  { id: 'fleet_ops', name: 'Fleet Operations Bus', payload: 200, hz: 0.2, compaction: 5.0 },
];

const DRONE_NETWORKS: NetworkProfile[] = [
  { id: 'mesh_radio', name: 'Tactical Mesh Radio', costPerMB: 3.40 },
  { id: 'cellular_cat1', name: 'Commercial LTE Cat-1', costPerMB: 0.80 },
  { id: 'satcom_l', name: 'L-Band SATCOM', costPerMB: 240, displayRate: '$0.23/KB' },
  { id: 'private_5g', name: 'Private 5G (Amortized)', costPerMB: 0.18 },
];

const LOGISTICS_DEVICES: DeviceProfile[] = [
  { id: 'robotics_bus', name: 'Robotics Telemetry Bus', payload: 280, hz: 10.0, compaction: 6.0 },
  { id: 'conveyor', name: 'Conveyor / Sortation', payload: 96, hz: 5.0, compaction: 5.5 },
  { id: 'package_state', name: 'Package & Order State', payload: 160, hz: 0.5, compaction: 7.0 },
  { id: 'edge_health', name: 'Edge-Device Health', payload: 64, hz: 1.0, compaction: 4.5 },
  { id: 'kuiper_link', name: 'Kuiper-Constrained Link', payload: 200, hz: 2.0, compaction: 6.5, note: 'Satellite-constrained' },
];

const LOGISTICS_NETWORKS: NetworkProfile[] = [
  { id: 'cellular_m', name: 'Cellular LTE-M / NB-IoT', costPerMB: 2.50 },
  { id: 'aws_iot', name: 'AWS IoT Ingress', costPerMB: 0.30 },
  { id: 'kuiper', name: 'Kuiper LEO (Projected)', costPerMB: 0.65 },
  { id: 'wifi6_facility', name: 'Wi-Fi 6 Facility (Amortized)', costPerMB: 0.05 },
];

const LEGAL_DEVICES: DeviceProfile[] = [
  { id: 'discovery_xfer', name: 'Discovery Doc Transfer', payload: 4096, hz: 0.1, compaction: 8.0 },
  { id: 'ai_indexing', name: 'Indexing Output', payload: 1024, hz: 1.0, compaction: 7.0 },
  { id: 'llm_workflow', name: 'Workflow Telemetry', payload: 512, hz: 2.0, compaction: 6.0 },
  { id: 'cross_border', name: 'Cross-Border Repository Sync', payload: 8192, hz: 1 / 60, compaction: 9.0 },
  { id: 'discovery_meta', name: 'Discovery Metadata Stream', payload: 256, hz: 0.5, compaction: 8.5 },
];

const LEGAL_NETWORKS: NetworkProfile[] = [
  { id: 'enterprise_fiber', name: 'Enterprise Fiber (Office)', costPerMB: 0.04 },
  { id: 'aws_egress', name: 'AWS Egress', costPerMB: 0.09 },
  { id: 'azure_egress', name: 'Azure Egress', costPerMB: 0.087 },
  { id: 'cross_border', name: 'Cross-Border Premium', costPerMB: 0.25 },
];

export const VERTICALS: Vertical[] = [
  {
    id: 'grid',
    shortName: 'Grid Energy',
    fullName: 'Grid Modernization & DERMS',
    tagline: 'Lossless compression and cryptographic frame custody — no protocol changes.',
    heroLine: 'Critical Infrastructure AI',
    heroAccent: 'Governance. Verified. Receipted.',
    accent: 'Grid telemetry, AMI, DERMS, substation IEC 61850, wide-area PMUs.',
    calculatorTitle: 'Backhaul ROI Calculator — Grid',
    calculatorSubtitle: 'See the fiscal impact of compression on your grid network.',
    useCasesTitle: 'Built for Grid Modernization',
    useCasesSubtitle: 'VeriGate delivers across the utility value chain. Compression applies to every structured payload — with a cryptographic receipt at every boundary.',
    devices: GRID_DEVICES,
    networks: [
      { id: 'cellular_m', name: 'Cellular LTE-M / NB-IoT', costPerMB: 2.50 },
      { id: 'cellular_cat1', name: 'Cellular LTE Cat-1', costPerMB: 0.80 },
      { id: 'satellite', name: 'Satellite SBD (Iridium)', costPerMB: 1126.40, displayRate: '$1.10/KB' },
      { id: 'private_lte', name: 'Private LTE / CBRS (Amortized)', costPerMB: 0.15 },
    ],
    defaultDeviceCount: 10000,
    defaultDeviceId: 'ami',
    defaultNetworkId: 'cellular_m',
    useCases: [
      { title: 'AMI Smart Metering', metric: '6.0×', label: 'Reduction', desc: 'Compact the daily firehose of 15-minute interval data from millions of residential endpoints.' },
      { title: 'DERMS / Inverter Telemetry', metric: '4.0×', label: 'Reduction', desc: 'High-frequency polling from distributed solar and storage made economically viable.' },
      { title: 'Substation IEC 61850', metric: '8.0×', label: 'Reduction', desc: 'MMS and GOOSE messages are highly structured — peak compression territory.' },
      { title: 'Wide-Area PMUs', metric: '60 Hz', label: 'Delivery', desc: 'Synchrophasors stream at 60Hz; 3.5× reduction cuts transport cost and latency.' },
    ],
    accounts: [
      { name: 'Investor-Owned Utilities (NA)', status: 'pursuing' },
      { name: 'Municipal Co-ops', status: 'pursuing' },
    ],
    exclusivity: 'open',
    benchmark: 'pilot-in-progress',
    positioning: 'Every AI inference in critical infrastructure sealed into a four-step HMAC receipt chain — model integrity, output binding, access authority, regulatory posture — mapped to EU AI Act, NIST AI RMF, ISO 42001, and CISA. Zero protocol changes. Running live.',
    industries: ['Investor-Owned Utilities', 'Municipal Co-ops', 'Distribution & Substation Ops'],
    edgeDevices: ['Smart Meter', 'Inverter', 'RTU / IED'],
    headend: ['MDMS', 'DERMS', 'SCADA Master'],
    transportProtocols: 'MQTT · DNP3 · IEC 61850 · HTTPS',
    deploymentStack: [
      { layer: 'Edge Nucleus', desc: 'Drop-in SDK on the meter, inverter, or RTU. Zero protocol changes.' },
      { layer: 'Headend Expansion', desc: 'Library inside MDMS / DERMS / SCADA. Native payloads on the other side.' },
      { layer: 'Grid Telemetry Orchestration', desc: 'Polling cadence, channel selection, and prioritization tuned per asset class.' },
      { layer: 'Operational Dashboards', desc: 'Bandwidth, cost, and reduction posture by feeder, substation, and route.' },
    ],
    industrySnapshot: [
      { label: 'AMI endpoints (NA)', value: '~115M', note: 'Industry estimate' },
      { label: 'Interval traffic / endpoint / yr', value: '~4.2 MB', note: '15-min reads' },
      { label: 'DERMS sites projected (2030)', value: '> 50M', note: 'Industry projection' },
    ],
  },
  {
    id: 'defense_maritime',
    shortName: 'Defense Maritime',
    fullName: 'Defense Maritime & Secure Systems',
    tagline: 'Shipboard telemetry and secure operational messaging at maritime edge.',
    heroLine: 'Move Mission Data',
    heroAccent: 'Across Constrained Maritime Links.',
    accent: 'Shipboard telemetry, maritime ISR, secure edge-to-cloud, datacenter workload transport.',
    calculatorTitle: 'Backhaul ROI Calculator — Defense Maritime',
    calculatorSubtitle: 'Illustrative cost model for narrowband maritime and tactical links. All figures are mathematical estimates pending benchmark validation.',
    useCasesTitle: 'Built for Maritime Edge & Secure Infrastructure',
    useCasesSubtitle: 'Targeted at GTS, NAVSEA-related programs, and adjacent secure-datacenter opportunities.',
    devices: DEFENSE_DEVICES,
    networks: DEFENSE_NETWORKS,
    defaultDeviceCount: 250,
    defaultDeviceId: 'ship_telemetry',
    defaultNetworkId: 'mil_sat',
    useCases: [
      { title: 'Shipboard Telemetry', metric: '5.5×', label: 'Est. Reduction', desc: 'Sensor-bus and condition-monitoring data routed across constrained shipboard links.' },
      { title: 'Maritime ISR', metric: '4.5×', label: 'Est. Reduction', desc: 'Telemetry from ISR programs where bandwidth is the constraint, not compute.' },
      { title: 'Datacenter Workload Telemetry', metric: '7.0×', label: 'Est. Reduction', desc: 'GTS-adjacent path: more efficient internal transmission inside large-scale compute and processing environments.' },
      { title: 'Secure Operational Messaging', metric: '6.5×', label: 'Est. Reduction', desc: 'Command-adjacent messaging at the maritime edge — non-flight-critical paths.' },
    ],
    accounts: [
      { name: 'Global Technical Systems (GTS)', status: 'protected' },
      { name: 'NAVSEA-related programs', status: 'protected' },
      { name: 'Maritime ISR programs', status: 'protected' },
      { name: 'GTS secure-datacenter opportunities', status: 'protected', note: 'Path into secure infra via GTS' },
    ],
    exclusivity: 'milestone-gated',
    benchmark: 'pending-validation',
    positioning: 'Lossless PCM Nucleus and session-bound CRTA attestation on every shipboard and ISR link. Every frame receipted, every session boundary cryptographically closed — no protocol changes, no model on the hot path.',
    cautions: [
      'Not represented as flight-critical, deterministic, RTOS-certified, or safety-certified without separate written validation per deployment.',
      'DOE / sensitive deployments require codebook generation inside approved secure enclaves or air-gapped environments.',
    ],
    industries: ['Naval Systems Integrators', 'Maritime ISR Programs', 'Secure Datacenter Operators'],
    edgeDevices: ['Shipboard Sensor Bus', 'ISR Payload', 'Edge Gateway'],
    headend: ['Mission Ops Cloud', 'Secure Enclave', 'DC Telemetry Lake'],
    transportProtocols: 'Mil-Sat · Tactical LTE · Iridium Certus · Classified Fiber',
    deploymentStack: [
      { layer: 'Edge Compression', desc: 'Shipboard and gateway integration over constrained maritime links.' },
      { layer: 'Secure Enclave Codebooks', desc: 'Codebook generation, validation, and retraining inside approved enclaves.' },
      { layer: 'Telemetry Orchestration', desc: 'Channel selection across mil-sat, tactical LTE, and shore-side fiber.' },
      { layer: 'Mission Dashboards', desc: 'Bandwidth, link-health, and posture views for fleet and program leads.' },
    ],
    industrySnapshot: [
      { label: 'Mil-sat narrowband cost', value: '~$0.83/KB', note: 'Public reference' },
      { label: 'Avg shipboard sensor count', value: '> 4,000', note: 'Per modern combatant' },
      { label: 'ISR data growth (5y)', value: '~10×', note: 'Industry trend' },
    ],
  },
  {
    id: 'drone_uas',
    shortName: 'Drone / UAS',
    fullName: 'Drone, UAS & Autonomous Systems',
    tagline: 'Fleet, mission-health, and command-adjacent telemetry for autonomous systems.',
    heroLine: 'Compress the Mission Channel',
    heroAccent: 'Without Touching Flight-Critical Paths.',
    accent: 'Drone fleet telemetry, mission-health, payload/battery state, ATAK/UVC-adjacent workflows.',
    calculatorTitle: 'Backhaul ROI Calculator — Drone / UAS',
    calculatorSubtitle: 'Telemetry and operational-messaging cost model for commercial and autonomous deployment environments.',
    useCasesTitle: 'Built for Autonomous-System Telemetry',
    useCasesSubtitle: 'Focused on operational telemetry and command-adjacent workflows — not flight-critical or onboard avionics.',
    devices: DRONE_DEVICES,
    networks: DRONE_NETWORKS,
    defaultDeviceCount: 500,
    defaultDeviceId: 'drone_telemetry',
    defaultNetworkId: 'cellular_cat1',
    useCases: [
      { title: 'Mission Telemetry', metric: '5.0×', label: 'Est. Reduction', desc: 'Operational telemetry across the fleet — not the flight-control loop.' },
      { title: 'Fleet Battery & Payload', metric: '4.0×', label: 'Est. Reduction', desc: 'Health-of-fleet visibility for charging, payload, and dispatch.' },
      { title: 'Command-Adjacent Messaging', metric: '6.0×', label: 'Est. Reduction', desc: 'Coordination and tasking messages near the command path — never inside it.' },
      { title: 'ATAK / UVC Workflows', metric: '5.5×', label: 'Est. Reduction', desc: 'Workflow telemetry feeding situational-awareness stacks.' },
    ],
    accounts: [
      { name: 'Shield AI', status: 'gated', note: 'Moving cautiously on military drone operations' },
      { name: 'Red Cat / Teal', status: 'gated' },
      { name: 'Amazon Prime Air', status: 'protected' },
      { name: 'Skydio', status: 'protected' },
      { name: 'Anduril', status: 'gated', note: 'IP & platform-positioning considerations' },
    ],
    exclusivity: 'milestone-gated',
    benchmark: 'pending-validation',
    positioning: 'Operational telemetry, logistics, infrastructure messaging, and commercial/autonomous deployments — not direct military drone operational systems without rider. A flight-critical DO-178C + SafeRTOS tier is a stated TARGET, not a current offering: today the edge integration meets a portability PRECONDITION for it — the codec + gate RTOS usage is proven (statically) to stay inside the SafeRTOS-safe API subset — while on-target execution, WCET, and certification remain ahead.',
    cautions: [
      'No claims of flight-critical, deterministic, or onboard avionics use without separate rider, benchmark plan, and Guardian Posse written validation.',
      'Onboard drone systems and certification-sensitive environments require a dedicated SOW.',
      'The flight-critical DO-178C + SafeRTOS tier is a target with a met portability precondition only — NOT SafeRTOS (a licensed, pre-certified kernel we cannot build against here), NOT on-target execution, NOT a WCET or timing proof, and NOT certification.',
    ],
    industries: ['Commercial UAS Operators', 'Logistics-Drone Fleets', 'Public-Safety UAS', 'Autonomous Platforms'],
    edgeDevices: ['UAS Companion Compute', 'Ground Station', 'Fleet Hub'],
    headend: ['Fleet Ops Cloud', 'Situational Awareness Stack', 'Compliance & Audit'],
    transportProtocols: 'Tactical Mesh · LTE · L-Band SATCOM · Private 5G',
    deploymentStack: [
      { layer: 'Companion-Compute Compression', desc: 'Lightweight integration on the companion-compute board — never inside the flight loop.' },
      { layer: 'Fleet Ops Orchestration', desc: 'Per-mission cadence, payload prioritization, and link selection.' },
      { layer: 'Telemetry Validation', desc: 'Round-trip integrity for mission, payload, and battery telemetry.' },
      { layer: 'Operations Dashboard', desc: 'Fleet-wide bandwidth and link-cost posture per platform class.' },
    ],
    industrySnapshot: [
      { label: 'Commercial UAS units (NA, 2030 proj.)', value: '~2.4M', note: 'Industry projection' },
      { label: 'Avg mission telemetry / hr', value: '~480 MB', note: 'Per platform, illustrative' },
      { label: 'Fleet ops cost share: comms', value: '~12–18%', note: 'Industry estimate' },
    ],
  },
  {
    id: 'logistics_iot',
    shortName: 'Logistics IoT',
    fullName: 'Logistics IoT, Robotics & Satellite Connectivity',
    tagline: 'Robotics, conveyor, sortation, and satellite-constrained operational telemetry.',
    heroLine: 'Move Operational Data',
    heroAccent: 'Across Robotics, Edge, & LEO Links.',
    accent: 'Robotics telemetry, conveyor/sortation, package-state, edge health, satellite-constrained ops.',
    calculatorTitle: 'Backhaul ROI Calculator — Logistics IoT',
    calculatorSubtitle: 'Distributed robotics, conveyor telemetry, and satellite-constrained operational links.',
    useCasesTitle: 'Built for Distributed Robotics & Edge Logistics',
    useCasesSubtitle: 'Guardian Posse VeriGate targets a ~60-day RTOS-ready deployment-layer build for Amazon, AWS Public Sector, and Project Kuiper opportunities — with the portability boundary already formally proved.',
    devices: LOGISTICS_DEVICES,
    networks: LOGISTICS_NETWORKS,
    defaultDeviceCount: 5000,
    defaultDeviceId: 'robotics_bus',
    defaultNetworkId: 'cellular_m',
    useCases: [
      { title: 'Robotics Telemetry', metric: '6.0×', label: 'Est. Reduction', desc: 'High-frequency telemetry buses across fulfilment robotics fleets.' },
      { title: 'Conveyor / Sortation', metric: '5.5×', label: 'Est. Reduction', desc: 'Real-time conveyor and sortation messaging across facility floors.' },
      { title: 'Package & Order State', metric: '7.0×', label: 'Est. Reduction', desc: 'Order-state and package-event traffic across distributed sites.' },
      { title: 'Satellite-Constrained Ops', metric: '6.5×', label: 'Est. Reduction', desc: 'Kuiper- and LEO-style constrained links to remote operational infrastructure.' },
    ],
    accounts: [
      { name: 'Amazon', status: 'pursuing' },
      { name: 'AWS Public Sector', status: 'pursuing' },
      { name: 'Project Kuiper', status: 'pursuing' },
      { name: 'Amazon Robotics', status: 'pursuing' },
    ],
    exclusivity: 'milestone-gated',
    benchmark: 'pending-validation',
    positioning: 'RTOS-ready deployment layer and operational product offering — ~60 day targeted build. No ROI, power-efficiency, or operational-performance claims without benchmark validation.',
    cautions: [
      'No ROI, power, or performance claims published without benchmark validation.',
      'RTOS-ready positioning requires concurrence and written validation per deployment.',
    ],
    industries: ['Fulfilment Robotics', 'Last-Mile Logistics', 'LEO-Connected Edge Sites', 'Distributed IoT'],
    edgeDevices: ['Robotics Controller', 'Conveyor Gateway', 'Facility Edge Hub'],
    headend: ['Fulfilment Cloud', 'AWS IoT Core', 'LEO Ground Station'],
    transportProtocols: 'Cellular LTE-M · AWS IoT · LEO Satellite · Wi-Fi 6',
    deploymentStack: [
      { layer: 'Edge & Robotics Integration', desc: 'Conveyor, sortation, and robotics-bus integration without rewriting protocols.' },
      { layer: 'Facility Orchestration', desc: 'Per-site cadence, prioritization, and edge cache management.' },
      { layer: 'LEO Link Adaptation', desc: 'Channel selection for Kuiper-style satellite-constrained sites.' },
      { layer: 'Operations Dashboards', desc: 'Site-by-site bandwidth, cost, and reduction posture.' },
    ],
    industrySnapshot: [
      { label: 'Robotics events / sec (large DC)', value: '> 1M', note: 'Illustrative' },
      { label: 'LEO downlink cost (projected)', value: '~$0.40–0.90/MB', note: 'Industry estimate' },
      { label: 'Robotics fleet growth (5y)', value: '~3.4×', note: 'Industry projection' },
    ],
  },
  {
    id: 'legal_infra',
    shortName: 'Legal Infrastructure',
    fullName: 'Law Firms & Legal Data Infrastructure',
    tagline: 'Backend efficiency for high-volume legal data, discovery, and document workflows.',
    heroLine: 'Move Legal Data',
    heroAccent: 'At Repository Scale.',
    accent: 'Document transmission, discovery telemetry, document-workflow infrastructure, cross-border repositories.',
    calculatorTitle: 'Backhaul ROI Calculator — Legal Infrastructure',
    calculatorSubtitle: 'Backend, non-customer-facing infrastructure efficiency for high-volume legal data movement.',
    useCasesTitle: 'Built for Legal Data & Discovery Infrastructure',
    useCasesSubtitle: 'Initial positioning focuses on secure infrastructure efficiency and backend workflow systems — not direct claims on legal outcomes.',
    devices: LEGAL_DEVICES,
    networks: LEGAL_NETWORKS,
    defaultDeviceCount: 200,
    defaultDeviceId: 'ai_indexing',
    defaultNetworkId: 'aws_egress',
    useCases: [
      { title: 'Discovery & Litigation Support', metric: '8.0×', label: 'Est. Reduction', desc: 'High-volume document movement during discovery and litigation support.' },
      { title: 'High-Volume Legal Workflows', metric: '6.0–7.0×', label: 'Est. Reduction', desc: 'Document-workflow output, indexing data, and research traffic.' },
      { title: 'Cross-Border Repositories', metric: '9.0×', label: 'Est. Reduction', desc: 'Large structured repository sync between offices, cloud, and clients.' },
      { title: 'Backend Infrastructure', metric: '—', label: 'Backend Only', desc: 'Non-customer-facing systems: indexing, processing, discovery telemetry.' },
    ],
    accounts: [
      { name: 'Reed Smith', status: 'pursuing' },
      { name: 'Wilson Sonsini', status: 'pursuing' },
      { name: 'Morrison Foerster', status: 'pursuing' },
      { name: 'Bird Marella', status: 'pursuing' },
      { name: 'Akin Gump', status: 'pursuing' },
      { name: 'Dentons', status: 'pursuing' },
      { name: 'Squire Patton Boggs', status: 'pursuing' },
      { name: 'Keller and Heckman', status: 'pursuing' },
      { name: 'O\u2019Melveny', status: 'pursuing' },
      { name: 'Gibson Dunn', status: 'pursuing' },
      { name: 'Cooley', status: 'pursuing' },
    ],
    exclusivity: 'requested',
    benchmark: 'pending-validation',
    positioning: 'Secure infrastructure efficiency, operational data movement, and document-workflow backend systems — not direct privileged-workflow claims without benchmark validation.',
    liveProduct: {
      name: 'Verified Legal AI',
      url: '/verified-legal-ai/',
      processUrl: '/verified-legal-ai/process',
      cta: 'Open Verified Legal AI',
      tagline: 'This vertical is not just positioning — it ships. Verified Legal AI gates every answer behind multi-agent re-derivation, with auditable ingestion integrity (content hashing, citation detection, quality scoring) and a public, documented verification process. The same discipline behind VeriGate, available for licensing and integration.',
    },
    onPremPipeline: {
      name: 'On-Prem Legal Document Pipeline',
      url: '/guardianposse-grid/lwqp-checkpoint',
      cta: 'Open On-Prem Document Pipeline',
      tagline: 'For firms running their own local LLM: a document is redacted for likely PII/CUI and losslessly compressed in-browser (DCRA, GP-#58), sent directly from the browser to the firm\u2019s own local model endpoint — never proxied through Guardian Posse or Guardian Posse servers — and the model\u2019s response is signed into a chained, ML-DSA-65 receipt (composed with PLPC, GP-#56). A concrete, running backend proof point for "no privileged data leaves the building," not just a positioning claim.',
    },
    cautions: [
      'Positioning is backend / non-customer-facing only until benchmarks validate.',
      'No claims about legal outcomes or privileged-workflow optimization without validation.',
      'On-prem document pipeline PII/CUI detection is regex-based (a real first pass, not a certified DLP product); whether data "never leaves the building" depends on the firm pointing it at its own local endpoint.',
    ],
    industries: ['AmLaw 100 Firms', 'eDiscovery Platforms', 'Legal Tech Vendors', 'Cross-Border Practices'],
    edgeDevices: ['Office Gateway', 'Discovery Appliance', 'Compute Node'],
    headend: ['Cloud Repository', 'Discovery Platform', 'Document Workflow Stack'],
    transportProtocols: 'Enterprise Fiber · AWS / Azure Egress · Cross-Border WAN',
    deploymentStack: [
      { layer: 'Backend Compression', desc: 'Non-customer-facing integration in indexing, discovery, and data-output paths.' },
      { layer: 'Workflow Orchestration', desc: 'Channel and repository routing across offices, clouds, and clients.' },
      { layer: 'Cross-Border Transport', desc: 'Efficient long-haul movement of large structured repositories.' },
      { layer: 'Infrastructure Dashboards', desc: 'Egress cost, repository throughput, and document-workflow infrastructure posture.' },
    ],
    industrySnapshot: [
      { label: 'AmLaw 100 avg cloud egress / yr', value: '~$3–8M', note: 'Industry estimate' },
      { label: 'Discovery corpus growth (3y)', value: '~2.6×', note: 'Industry trend' },
      { label: 'Document workflow data / matter', value: '~40–200 GB', note: 'Illustrative' },
    ],
  },
  {
    id: 'space_rtos',
    shortName: 'Space / SpaceRTOS',
    fullName: 'Space Vehicles & On-Orbit Operations',
    tagline: 'Lossless telemetry compression and CRTA chain custody for spacecraft, satellites, and launch systems.',
    heroLine: 'Every On-Orbit Frame',
    heroAccent: 'Receipted. Compressed. RTOS-Proven.',
    accent: 'Satellite telemetry, on-orbit health monitoring, launch vehicle data, ground station relay.',
    calculatorTitle: 'Backhaul ROI Calculator — Space',
    calculatorSubtitle: 'Illustrative downlink cost model for constrained space-to-ground links.',
    useCasesTitle: 'Built for Space Vehicle Telemetry',
    useCasesSubtitle: 'SpaceRTOS-validated portability boundary — codec proven to stay inside the SafeRTOS-safe API subset for on-orbit embedded integration.',
    devices: [
      { id: 'sat_health', name: 'Satellite Health Bus', payload: 256, hz: 1.0, compaction: 5.5 },
      { id: 'payload_telem', name: 'Payload Telemetry', payload: 512, hz: 2.0, compaction: 4.5 },
      { id: 'adcs_stream', name: 'ADCS / Attitude Data', payload: 128, hz: 10.0, compaction: 4.0 },
      { id: 'ground_relay', name: 'Ground Station Relay', payload: 320, hz: 0.5, compaction: 6.0 },
    ],
    networks: [
      { id: 'xband', name: 'X-Band Downlink', costPerMB: 180, displayRate: '$0.18/KB' },
      { id: 'sband', name: 'S-Band TT&C', costPerMB: 420, displayRate: '$0.41/KB' },
      { id: 'leo_optical', name: 'LEO Optical (Projected)', costPerMB: 12 },
      { id: 'ground_fiber', name: 'Ground Station Fiber', costPerMB: 0.06 },
    ],
    defaultDeviceCount: 50,
    defaultDeviceId: 'sat_health',
    defaultNetworkId: 'xband',
    useCases: [
      { title: 'Satellite Health Telemetry', metric: '5.5×', label: 'Est. Reduction', desc: 'Housekeeping and health-of-bus data over constrained X/S-band downlinks.' },
      { title: 'Payload Telemetry', metric: '4.5×', label: 'Est. Reduction', desc: 'Instrument and payload sensor streams from on-orbit science and observation missions.' },
      { title: 'ADCS / Attitude Streams', metric: '4.0×', label: 'Est. Reduction', desc: 'Attitude determination and control sensor data — high-frequency, compact frames.' },
      { title: 'Ground Station Relay', metric: '6.0×', label: 'Est. Reduction', desc: 'Ground-to-ground aggregated downlink compression across regional antenna networks.' },
    ],
    accounts: [
      { name: 'Commercial LEO Operators', status: 'pursuing' },
      { name: 'Defense Space Programs', status: 'pursuing' },
      { name: 'Launch Vehicle Integrators', status: 'pursuing' },
    ],
    exclusivity: 'open',
    benchmark: 'pending-validation',
    positioning: 'SpaceRTOS portability boundary formally proven — the codec stays inside the SafeRTOS-safe API subset on-target. On-orbit execution, WCET, and flight-certification remain ahead; SpaceRTOS is the RTOS-ready integration tier for space vehicle telemetry.',
    industries: ['LEO Satellite Operators', 'Defense Space Programs', 'Launch Integrators', 'Ground Station Networks'],
    edgeDevices: ['On-Board Computer', 'Payload Controller', 'ADCS Unit'],
    headend: ['Mission Ops Center', 'Ground Station Network', 'Data Relay'],
    transportProtocols: 'X-Band · S-Band · LEO Optical · Ground Fiber',
    deploymentStack: [
      { layer: 'On-Board SDK (SpaceRTOS)', desc: 'Codec integrated on the OBC — SpaceRTOS API subset validated statically.' },
      { layer: 'Ground Station Expansion', desc: 'Native payload reconstruction at the ground station with zero protocol changes.' },
      { layer: 'CRTA Frame Chain', desc: 'Every downlink frame receipted and chained — custody proven across the full pass window.' },
      { layer: 'Mission Dashboards', desc: 'Downlink cost, reduction posture, and frame-custody health by spacecraft.' },
    ],
    industrySnapshot: [
      { label: 'Active satellites (2025)', value: '~10,000+', note: 'Industry estimate' },
      { label: 'Downlink bandwidth cost', value: '~$0.18–0.41/KB', note: 'X/S-band, illustrative' },
      { label: 'Commercial space market', value: '~$45B (2025)', note: 'Industry estimate' },
    ],
  },
  {
    id: 'nuclear_ops',
    shortName: 'Nuclear Ops',
    fullName: 'Nuclear Operations & Decommissioning',
    tagline: 'Auditable telemetry and MARSSIM-aligned evidence chains for nuclear plant and decommissioning operations.',
    heroLine: 'Nuclear Telemetry,',
    heroAccent: 'MARSSIM-Aligned. Receipted.',
    accent: 'Reactor plant telemetry, radiation monitoring, decommissioning workflow, NRC regulatory evidence.',
    calculatorTitle: 'Backhaul ROI Calculator — Nuclear Ops',
    calculatorSubtitle: 'Plant telemetry and monitoring stream compression — illustrative; benchmark validation required.',
    useCasesTitle: 'Built for Nuclear Plant & Decommissioning Operations',
    useCasesSubtitle: 'NucleusRTOS portability boundary proven. VeriGate chain-of-custody on every monitoring record. Kojie Tools delivers 263+ nuclear decommissioning calculators on the same evidence spine.',
    devices: [
      { id: 'rad_monitor', name: 'Radiation Area Monitor', payload: 64, hz: 1.0, compaction: 5.0 },
      { id: 'process_inst', name: 'Process Instrumentation', payload: 320, hz: 2.0, compaction: 6.5 },
      { id: 'dcs_scan', name: 'DCS / PLC Scan Data', payload: 256, hz: 10.0, compaction: 7.0 },
      { id: 'decom_survey', name: 'Decommissioning Survey Log', payload: 512, hz: 0.1, compaction: 8.0 },
    ],
    networks: [
      { id: 'plant_fiber', name: 'Plant Fiber (I&C Network)', costPerMB: 0.03 },
      { id: 'secure_wan', name: 'Secure WAN (Plant-to-Corp)', costPerMB: 0.28 },
      { id: 'air_gap', name: 'Air-Gapped Enclave Transfer', costPerMB: 0.12 },
      { id: 'nrc_reporting', name: 'NRC Reporting Link', costPerMB: 0.45 },
    ],
    defaultDeviceCount: 500,
    defaultDeviceId: 'process_inst',
    defaultNetworkId: 'plant_fiber',
    useCases: [
      { title: 'Radiation Area Monitoring', metric: '5.0×', label: 'Est. Reduction', desc: 'Continuous RAMs streaming dose-rate and alarm state — compressed without loss of safety-critical resolution.' },
      { title: 'Process Instrumentation', metric: '6.5×', label: 'Est. Reduction', desc: 'Temperature, pressure, and flow sensors across primary and secondary systems.' },
      { title: 'DCS / PLC Scan Data', metric: '7.0×', label: 'Est. Reduction', desc: 'Control system scan data piped to the historian and regulatory evidence store.' },
      { title: 'MARSSIM Survey Evidence', metric: '8.0×', label: 'Est. Reduction', desc: 'Final Status Survey data packages aligned with MARSSIM methodology — chain-of-custody proven.' },
    ],
    accounts: [
      { name: 'NRC-Licensed Plant Operators', status: 'pursuing' },
      { name: 'DOE Decommissioning Programs', status: 'pursuing' },
      { name: 'Nuclear Decommissioning Contractors', status: 'pursuing' },
    ],
    exclusivity: 'open',
    benchmark: 'pending-validation',
    positioning: 'NucleusRTOS portability boundary formally proven. VeriGate CRTA chain on every monitoring record. MARSSIM FSS evidence spine with full chain-of-custody. 263+ nuclear decommissioning calculators live in Kojie Tools.',
    liveProduct: {
      name: 'Kojie Tools — Nuclear Decommissioning',
      url: '/kojie-tools/',
      cta: 'Open Nuclear Calculators',
      tagline: '263+ engineering calculators for nuclear decommissioning, radiation shielding, isotope decay, and regulatory workflows — all running live, free, and verifiable.',
    },
    industries: ['NRC-Licensed Plant Operators', 'DOE Decommissioning Programs', 'Nuclear Contractors', 'Radiation Safety Organizations'],
    edgeDevices: ['Radiation Area Monitor', 'Process Transmitter', 'DCS / PLC'],
    headend: ['Plant Historian', 'Regulatory Evidence Store', 'NRC Reporting System'],
    transportProtocols: 'Plant Fiber · Secure WAN · Air-Gapped Enclave · NRC Link',
    deploymentStack: [
      { layer: 'I&C Network Integration', desc: 'Compression on the plant instrumentation & controls network — zero protocol changes.' },
      { layer: 'Air-Gapped Codebook Enclave', desc: 'Codebook generation and key custody inside an air-gapped secure enclave.' },
      { layer: 'MARSSIM Evidence Chain', desc: 'Per-survey VeriGate receipt bundle — full chain-of-custody for FSS regulatory packages.' },
      { layer: 'Regulatory Dashboards', desc: 'Dose-rate, instrument health, and evidence-package posture for NRC submissions.' },
    ],
    industrySnapshot: [
      { label: 'Operating US reactors', value: '~93', note: 'NRC, 2025' },
      { label: 'NA decommissioning market', value: '~$3.5B', note: 'Industry estimate' },
      { label: 'Live nuclear calculators', value: '263+', note: 'Kojie Tools, live today' },
    ],
  },
  {
    id: 'automotive_adas',
    shortName: 'Automotive / ADAS',
    fullName: 'Automotive, ADAS & Autonomous Vehicles',
    tagline: 'Sensor fusion telemetry, V2X, and EV fleet data across constrained automotive channels.',
    heroLine: 'Every Sensor Frame,',
    heroAccent: 'Receipted from Edge to Cloud.',
    accent: 'ADAS telemetry, autonomous vehicle sensor streams, V2X, EV battery & fleet data.',
    calculatorTitle: 'Backhaul ROI Calculator — Automotive / ADAS',
    calculatorSubtitle: 'V2X and fleet telemetry cost model — illustrative; benchmark validation required.',
    useCasesTitle: 'Built for Connected Vehicle Telemetry',
    useCasesSubtitle: 'Compression and CRTA chain custody on ADAS sensor fusion telemetry, EV battery data, and V2X operational messaging.',
    devices: [
      { id: 'adas_sensor', name: 'ADAS Sensor Fusion Telemetry', payload: 480, hz: 10.0, compaction: 5.0 },
      { id: 'ev_battery', name: 'EV Battery State Telemetry', payload: 160, hz: 1.0, compaction: 6.0 },
      { id: 'v2x_msg', name: 'V2X Safety Messaging', payload: 80, hz: 20.0, compaction: 4.5 },
      { id: 'fleet_ops', name: 'Fleet Ops & Dispatch', payload: 200, hz: 0.5, compaction: 7.0 },
    ],
    networks: [
      { id: 'cellular_5g', name: 'Cellular 5G (V2N)', costPerMB: 0.60 },
      { id: 'dsrc_cv2x', name: 'DSRC / C-V2X', costPerMB: 0.15 },
      { id: 'private_5g', name: 'Private 5G (Fleet Hub)', costPerMB: 0.18 },
      { id: 'fleet_cloud', name: 'Fleet Cloud Ingress', costPerMB: 0.25 },
    ],
    defaultDeviceCount: 10000,
    defaultDeviceId: 'ev_battery',
    defaultNetworkId: 'cellular_5g',
    useCases: [
      { title: 'ADAS Sensor Telemetry', metric: '5.0×', label: 'Est. Reduction', desc: 'Sensor-fusion telemetry streams routed off-vehicle — not the safety-critical onboard loop.' },
      { title: 'EV Battery Monitoring', metric: '6.0×', label: 'Est. Reduction', desc: 'SOC, SOH, thermal, and cell-level battery telemetry across connected EV fleets.' },
      { title: 'V2X Operational Messaging', metric: '4.5×', label: 'Est. Reduction', desc: 'Command-adjacent V2X coordination data — not the safety-critical C-ITS messages.' },
      { title: 'Fleet Operations', metric: '7.0×', label: 'Est. Reduction', desc: 'Dispatch, utilization, and maintenance data across large connected vehicle fleets.' },
    ],
    accounts: [
      { name: 'OEM Tier-1 Suppliers', status: 'pursuing' },
      { name: 'Autonomous Vehicle Programs', status: 'pursuing' },
      { name: 'EV Fleet Operators', status: 'pursuing' },
    ],
    exclusivity: 'open',
    benchmark: 'pending-validation',
    positioning: 'Operational telemetry, EV fleet data, and V2X adjacent workflows — not safety-critical onboard ADAS systems without separate certification rider. AUTOSAR/ISO 26262 adjacent positioning pending per-deployment validation.',
    cautions: [
      'Not represented as safety-critical, ISO 26262 ASIL-certified, or onboard ADAS without separate written validation.',
      'V2X safety messaging (C-ITS) requires per-deployment certification — not covered by current positioning.',
    ],
    industries: ['OEM Tier-1 Suppliers', 'Autonomous Vehicle Programs', 'EV Fleet Operators', 'V2X Infrastructure Providers'],
    edgeDevices: ['Vehicle Telematics Unit', 'Edge Compute Module', 'V2X RSU'],
    headend: ['Fleet Cloud Platform', 'OEM Connected Services', 'Traffic Management Center'],
    transportProtocols: 'Cellular 5G · DSRC / C-V2X · Private 5G · Fleet Cloud',
    deploymentStack: [
      { layer: 'Telematics Integration', desc: 'Compression on the telematics unit — not the safety-critical onboard loop.' },
      { layer: 'Fleet Ops Orchestration', desc: 'Per-vehicle cadence, prioritization, and channel selection.' },
      { layer: 'CRTA Frame Chain', desc: 'Every telemetry session receipted — custody proven from edge to cloud.' },
      { layer: 'Fleet Dashboards', desc: 'Per-vehicle bandwidth, cost, and anomaly posture across the connected fleet.' },
    ],
    industrySnapshot: [
      { label: 'Connected vehicles (2030 proj.)', value: '~400M', note: 'Industry projection' },
      { label: 'Sensor data per AV / hr', value: '~4 GB', note: 'Illustrative, per platform' },
      { label: 'EV fleet data market (2030)', value: '~$18B', note: 'Industry estimate' },
    ],
  },
  {
    id: 'subsea_rov',
    shortName: 'Subsea / ROV',
    fullName: 'Subsea Operations & ROV Telemetry',
    tagline: 'Acoustic-constrained telemetry compression and chain-of-custody for ROVs and subsea networks.',
    heroLine: 'Mission Telemetry',
    heroAccent: 'From the Seabed Up.',
    accent: 'ROV telemetry, subsea sensor networks, offshore inspection, acoustic-modem constrained links.',
    calculatorTitle: 'Backhaul ROI Calculator — Subsea / ROV',
    calculatorSubtitle: 'Acoustic-modem and umbilical link cost model — illustrative; benchmark validation required.',
    useCasesTitle: 'Built for Subsea Telemetry & ROV Operations',
    useCasesSubtitle: 'Acoustic modems are the most bandwidth-constrained links in commercial operations. Lossless compression on the operational telemetry — never the safety-critical control signals.',
    devices: [
      { id: 'rov_telemetry', name: 'ROV Mission Telemetry', payload: 320, hz: 2.0, compaction: 5.5 },
      { id: 'acoustic_sensor', name: 'Acoustic Sensor Node', payload: 96, hz: 0.2, compaction: 5.0 },
      { id: 'subsea_inst', name: 'Subsea Instrumentation', payload: 180, hz: 1.0, compaction: 6.5 },
      { id: 'umbilical_ops', name: 'Umbilical Ops Bus', payload: 256, hz: 5.0, compaction: 4.5 },
    ],
    networks: [
      { id: 'acoustic_modem', name: 'Acoustic Modem (OFDM)', costPerMB: 1200, displayRate: '$1.17/KB' },
      { id: 'umbilical', name: 'Electro-Optical Umbilical', costPerMB: 0.10 },
      { id: 'satellite_offshore', name: 'Offshore Satellite (Ka-Band)', costPerMB: 85, displayRate: '$0.08/KB' },
      { id: 'shore_fiber', name: 'Shore Fiber', costPerMB: 0.04 },
    ],
    defaultDeviceCount: 20,
    defaultDeviceId: 'rov_telemetry',
    defaultNetworkId: 'acoustic_modem',
    useCases: [
      { title: 'ROV Mission Telemetry', metric: '5.5×', label: 'Est. Reduction', desc: 'Operational telemetry across the umbilical and acoustic path — not the flight-critical control loop.' },
      { title: 'Acoustic Sensor Networks', metric: '5.0×', label: 'Est. Reduction', desc: 'Low-data-rate subsea sensor nodes transmitting over severely constrained acoustic modems.' },
      { title: 'Subsea Instrumentation', metric: '6.5×', label: 'Est. Reduction', desc: 'Pipeline, wellhead, and structure monitoring sensors across subsea infrastructure.' },
      { title: 'Inspection Evidence Chains', metric: '—', label: 'Chain-of-Custody', desc: 'VeriGate frame custody on HD inspection footage — every frame anchored before the surface.' },
    ],
    accounts: [
      { name: 'Offshore Oil & Gas Operators', status: 'pursuing' },
      { name: 'Subsea Cable System Operators', status: 'pursuing' },
      { name: 'Navy / Defense ROV Programs', status: 'pursuing' },
    ],
    exclusivity: 'open',
    benchmark: 'pending-validation',
    positioning: 'Acoustic modem compression is the highest-ROI link in subsea operations — lossless compression of operational telemetry (not safety-critical control signals) with a CRTA chain-of-custody on every inspection record.',
    cautions: [
      'Acoustic modem integration requires per-deployment adaptation — protocol coupling varies significantly by vendor.',
      'Not represented as safety-critical ROV control or certified subsea instrumentation without separate validation.',
    ],
    industries: ['Offshore Oil & Gas Operators', 'Subsea Cable Operators', 'Navy / Defense ROV Programs', 'Oceanographic Research'],
    edgeDevices: ['ROV Companion Computer', 'Acoustic Modem', 'Subsea Sensor Node'],
    headend: ['Offshore Support Vessel', 'Shore Control Center', 'Inspection Archive'],
    transportProtocols: 'Acoustic Modem · EO Umbilical · Offshore Satellite · Shore Fiber',
    deploymentStack: [
      { layer: 'ROV Companion Integration', desc: 'Compression on the companion compute — not the real-time control loop.' },
      { layer: 'Acoustic Path Optimization', desc: 'Codebook tuned to the ROV telemetry payload profile for maximum acoustic bandwidth utilization.' },
      { layer: 'VeriGate Inspection Chain', desc: 'Every HD inspection frame chained and receipted before surfacing.' },
      { layer: 'Operations Dashboard', desc: 'Acoustic bandwidth, link-cost, and frame-custody posture per mission.' },
    ],
    industrySnapshot: [
      { label: 'Acoustic modem bandwidth', value: '1–40 kbps', note: 'Severely constrained' },
      { label: 'Global subsea inspection market', value: '~$7B (2025)', note: 'Industry estimate' },
      { label: 'Offshore ROV deployments', value: '>10,000', note: 'Global fleet estimate' },
    ],
  },
  {
    id: 'vr_synthetic',
    shortName: 'VR / Synthetic',
    fullName: 'VR, XR & Synthetic Domain Operations',
    tagline: 'Verified frame integrity and telemetry compression for VR, XR, and synthetic training environments.',
    heroLine: 'Every Synthetic Frame',
    heroAccent: 'Anchored. Receipted. Verifiable.',
    accent: 'VR/XR telemetry, synthetic training domains, mixed reality ops, defense simulation environments.',
    calculatorTitle: 'Backhaul ROI Calculator — VR / Synthetic',
    calculatorSubtitle: 'XR telemetry and synthetic domain data cost model — illustrative; benchmark validation required.',
    useCasesTitle: 'Built for Synthetic Domain Integrity',
    useCasesSubtitle: 'VeriGate CRTA frame chain on synthetic and mixed-reality captures. Guardian Posse compression on the telemetry and operational data streams — not the rendered frame buffer.',
    devices: [
      { id: 'xr_telemetry', name: 'XR Headset Telemetry', payload: 256, hz: 5.0, compaction: 5.5 },
      { id: 'sim_state', name: 'Simulation State Stream', payload: 480, hz: 30.0, compaction: 4.5 },
      { id: 'avatar_motion', name: 'Avatar / Motion Capture', payload: 180, hz: 60.0, compaction: 4.0 },
      { id: 'env_sensor', name: 'Environment Sensor Telemetry', payload: 128, hz: 10.0, compaction: 6.0 },
    ],
    networks: [
      { id: 'private_5g', name: 'Private 5G (XR Hub)', costPerMB: 0.18 },
      { id: 'wifi6e', name: 'Wi-Fi 6E (Low-Latency)', costPerMB: 0.05 },
      { id: 'tactical_lte', name: 'Tactical LTE (Training Range)', costPerMB: 1.20 },
      { id: 'cloud_xr', name: 'Cloud XR Egress', costPerMB: 0.09 },
    ],
    defaultDeviceCount: 200,
    defaultDeviceId: 'xr_telemetry',
    defaultNetworkId: 'private_5g',
    useCases: [
      { title: 'XR Headset Telemetry', metric: '5.5×', label: 'Est. Reduction', desc: 'Per-device telemetry from XR headsets — tracking, health, and session state.' },
      { title: 'Simulation State Streams', metric: '4.5×', label: 'Est. Reduction', desc: 'Structured simulation state data across multi-user synthetic training environments.' },
      { title: 'VeriGate Synthetic Integrity', metric: '—', label: 'Chain-of-Custody', desc: 'CRTA chain on every synthetic frame — proving no manipulation between capture and delivery.' },
      { title: 'Defense Training Ranges', metric: '6.0×', label: 'Est. Reduction', desc: 'Tactical LTE-constrained training-range telemetry across distributed synthetic domains.' },
    ],
    accounts: [
      { name: 'Defense Simulation Programs', status: 'pursuing' },
      { name: 'XR Platform Operators', status: 'pursuing' },
      { name: 'Synthetic Training System Integrators', status: 'pursuing' },
    ],
    exclusivity: 'open',
    benchmark: 'pending-validation',
    positioning: 'VRD bridge (GP-#493–#496) provides the governance spine for VR/Synthetic domain operations. VeriGate CRTA chain anchors every synthetic frame. Guardian Posse compression targets the telemetry and state streams — not the rendered frame buffer.',
    industries: ['Defense Simulation Programs', 'XR Platform Operators', 'Synthetic Training Integrators', 'Enterprise XR Deployments'],
    edgeDevices: ['XR Headset', 'Motion Capture Rig', 'Simulation Server Edge Node'],
    headend: ['XR Cloud Platform', 'Training Range Control', 'Synthetic Domain Archive'],
    transportProtocols: 'Private 5G · Wi-Fi 6E · Tactical LTE · Cloud XR',
    deploymentStack: [
      { layer: 'XR Device Telemetry Integration', desc: 'Per-headset and motion-rig compression — not the render pipeline.' },
      { layer: 'Synthetic Domain Orchestration', desc: 'Multi-user state synchronization and session telemetry across the synthetic environment.' },
      { layer: 'VeriGate Frame Chain', desc: 'CRTA anchor on every synthetic frame before delivery — manipulation-evident at inspection.' },
      { layer: 'Domain Operations Dashboard', desc: 'Per-device bandwidth, session health, and frame-chain integrity posture.' },
    ],
    industrySnapshot: [
      { label: 'XR headsets (global, 2030 proj.)', value: '~105M', note: 'Industry projection' },
      { label: 'Defense simulation market', value: '~$16B (2025)', note: 'Industry estimate' },
      { label: 'XR telemetry per device / hr', value: '~480 MB', note: 'Illustrative' },
    ],
  },
  {
    id: 'recruiting_hr',
    shortName: 'Recruiting / HR Tech',
    fullName: 'Recruiting & Talent Technology',
    tagline: 'Verifiable candidate data workflows and recruiter analytics — powered by Kojie Talent Scout.',
    heroLine: 'Every Hire Decision',
    heroAccent: 'Traceable. Auditable. Verified.',
    accent: 'Candidate sourcing workflows, recruiter analytics, talent platform telemetry, AI-assisted outreach.',
    calculatorTitle: 'Backhaul ROI Calculator — Recruiting / HR',
    calculatorSubtitle: 'Talent platform data and workflow analytics cost model — illustrative.',
    useCasesTitle: 'Built for Talent Platform Operations',
    useCasesSubtitle: 'Kojie Talent Scout delivers AI-assisted recruiting with verifiable sourcing workflows, evidence-backed candidate matching, and full audit trails from first outreach through hire.',
    devices: [
      { id: 'candidate_profile', name: 'Candidate Profile Stream', payload: 512, hz: 0.5, compaction: 7.0 },
      { id: 'recruiter_workflow', name: 'Recruiter Workflow Telemetry', payload: 256, hz: 1.0, compaction: 6.0 },
      { id: 'analytics_stream', name: 'Platform Analytics Stream', payload: 180, hz: 2.0, compaction: 6.5 },
      { id: 'outreach_log', name: 'Outreach & Engagement Log', payload: 128, hz: 5.0, compaction: 7.5 },
    ],
    networks: [
      { id: 'cloud_saas', name: 'Cloud SaaS Egress', costPerMB: 0.09 },
      { id: 'enterprise_api', name: 'Enterprise API Link', costPerMB: 0.20 },
      { id: 'ats_integration', name: 'ATS / HRIS Integration', costPerMB: 0.15 },
      { id: 'mobile_lte', name: 'Mobile LTE (Recruiter)', costPerMB: 0.80 },
    ],
    defaultDeviceCount: 100,
    defaultDeviceId: 'recruiter_workflow',
    defaultNetworkId: 'cloud_saas',
    useCases: [
      { title: 'AI-Assisted Candidate Sourcing', metric: '7.0×', label: 'Workflow Efficiency', desc: 'AI-matched candidate discovery with verifiable sourcing logic and audit trail from first contact.' },
      { title: 'Recruiter Analytics', metric: '6.0×', label: 'Est. Reduction', desc: 'Platform usage and engagement telemetry across recruiter workflows and outreach sequences.' },
      { title: 'ATS / HRIS Integration', metric: '6.5×', label: 'Est. Reduction', desc: 'Structured candidate and workflow data across ATS, HRIS, and analytics integrations.' },
      { title: 'Outreach Evidence Trail', metric: '—', label: 'Audit Chain', desc: 'Every outreach action, response, and disposition chained and auditable — compliance-ready.' },
    ],
    accounts: [
      { name: 'RPO Firms', status: 'pursuing' },
      { name: 'Enterprise HR Platforms', status: 'pursuing' },
      { name: 'Nuclear & Engineering Staffing', status: 'pursuing' },
    ],
    exclusivity: 'open',
    benchmark: 'pending-validation',
    positioning: 'Kojie Talent Scout delivers verifiable recruiting — AI-assisted sourcing with full audit chains on every candidate action. The same CRTA receipt discipline behind VeriGate, applied to talent workflows.',
    liveProduct: {
      name: 'Kojie Talent Scout',
      url: '/talent-scout/',
      cta: 'Open Talent Scout',
      tagline: 'Live AI-assisted recruiting platform with verifiable sourcing workflows, audit trails, and evidence-backed candidate matching across nuclear, engineering, and specialized verticals.',
    },
    industries: ['RPO Firms', 'Enterprise HR Platforms', 'Staffing Agencies', 'Direct Employers'],
    edgeDevices: ['Recruiter Mobile', 'ATS Integration', 'Analytics Node'],
    headend: ['Talent Platform Cloud', 'HRIS / ATS', 'Analytics Warehouse'],
    transportProtocols: 'Cloud SaaS · Enterprise API · ATS / HRIS · Mobile LTE',
    deploymentStack: [
      { layer: 'Platform Telemetry Integration', desc: 'Compression on recruiter workflow and analytics data streams.' },
      { layer: 'ATS / HRIS Orchestration', desc: 'Structured candidate data routing across ATS, HRIS, and reporting systems.' },
      { layer: 'Outreach Audit Chain', desc: 'Every outreach action receipted — verifiable from first contact through disposition.' },
      { layer: 'Talent Analytics Dashboard', desc: 'Workflow throughput, engagement rates, and sourcing posture by vertical and scout.' },
    ],
    industrySnapshot: [
      { label: 'Global staffing market', value: '~$700B', note: 'Industry estimate (2025)' },
      { label: 'AI recruiting adoption (2025)', value: '~65%', note: 'Industry survey' },
      { label: 'Live platform', value: 'Kojie Talent Scout', note: 'Shipping today' },
    ],
  },
  {
    id: 'optical_lab',
    shortName: 'Optical / Linac Lab',
    fullName: 'Radiographic Linac & Optical Laboratory Inspection',
    tagline: 'Bit-exact lossless frame integrity for linear-accelerator radiographic HD camera systems.',
    heroLine: 'Every Radiographic Frame',
    heroAccent: 'Bit-Exact and Chain-of-Custody Proven.',
    accent: 'Linac radiography, flat-panel detector, HD camera inspection, industrial CT, NDE/NDT.',
    calculatorTitle: 'Backhaul ROI Calculator — Optical / Linac Lab',
    calculatorSubtitle: 'Compact the positioning, control, and metadata streams — not the lossless image frames. Illustrative; benchmark validation required.',
    useCasesTitle: 'Built for Radiographic Inspection Integrity',
    useCasesSubtitle: 'VeriGate provides frame-level chain-of-custody for every HD capture. Guardian Posse compression applies to the positioning and control telemetry streams — never the lossless image data.',
    devices: [
      { id: 'linac_positioner', name: 'Linac Positioning Telemetry', payload: 320, hz: 10.0, compaction: 6.5, note: 'Geometry + orientation stream, not image data' },
      { id: 'flat_panel_ctrl', name: 'Flat-Panel Detector Control', payload: 180, hz: 5.0, compaction: 5.5, note: 'Acquisition params, calibration metadata' },
      { id: 'ct_positioner', name: 'Industrial CT Gantry Telemetry', payload: 256, hz: 8.0, compaction: 6.0, note: 'Rotation, translation, kV/mA params' },
      { id: 'frame_grabber_meta', name: 'Frame Grabber Metadata', payload: 96, hz: 30.0, compaction: 4.5, note: 'Per-frame headers, timestamps, exposure data' },
      { id: 'inspection_log', name: 'Inspection Procedure Log', payload: 512, hz: 0.5, compaction: 7.5, note: 'Work orders, operator records, compliance events' },
    ],
    networks: [
      { id: 'facility_fiber', name: 'Facility Fiber (Lossless Archive Path)', costPerMB: 0.02 },
      { id: 'enclave_storage', name: 'Air-Gapped Enclave Storage', costPerMB: 0.08 },
      { id: 'secure_wan', name: 'Secure WAN (Lab-to-HQ)', costPerMB: 0.35 },
      { id: 'classified_fiber', name: 'Classified / Restricted Fiber', costPerMB: 0.12 },
    ],
    defaultDeviceCount: 12,
    defaultDeviceId: 'linac_positioner',
    defaultNetworkId: 'facility_fiber',
    useCases: [
      { title: 'Nuclear Pressure-Vessel NDE', metric: '6.5×', label: 'Est. Reduction (telemetry)', desc: 'Radiographic inspection of nuclear reactor pressure vessels and primary coolant piping. Every HD frame VeriGate-anchored for regulatory defensibility.' },
      { title: 'Aerospace Weld & Casting NDT', metric: '5.5×', label: 'Est. Reduction (telemetry)', desc: 'Linac-based radiography of turbine blades, engine castings, and structural welds. Codec-lossless gate enforced at the frame-grabber boundary.' },
      { title: 'Pipeline & Infrastructure CT', metric: '6.0×', label: 'Est. Reduction (telemetry)', desc: 'Industrial CT scanning of pipeline sections, bridge anchor bolts, and pressure fittings. Full 5-family chain-of-custody per scan session.' },
      { title: 'Defense / Security Cargo Screening', metric: '4.5×', label: 'Est. Reduction (telemetry)', desc: 'High-energy linac cargo-screening systems. CRTA frame chain proves no substitution between capture and analysis.' },
    ],
    accounts: [
      { name: 'NRC-licensed nuclear inspection contractors', status: 'pursuing' },
      { name: 'Aerospace NDT integrators', status: 'pursuing' },
      { name: 'DOE decommissioning inspection programs', status: 'pursuing', note: 'Aligned with MARSSIM / VeriGate nuclear work' },
    ],
    exclusivity: 'open',
    benchmark: 'pending-validation',
    positioning: 'Two-layer value proposition: (1) VeriGate lossless frame integrity — 5-family chain-of-custody per HD frame (codec allowlist, pHash chain, GOP Merkle, sequence gap, CRTA iterative chain) proving no frame was dropped, substituted, or re-encoded; (2) Guardian Posse compression on the positioning and control telemetry streams — not the image data, which is lossless by requirement. No compression or VeriGate claims on image pixel data without per-deployment benchmark validation.',
    cautions: [
      'Compression applies to positioning/control/metadata telemetry streams — never to the lossless image frames themselves.',
      'VeriGate frame integrity requires per-deployment integration with the frame grabber and key provisioning inside an approved enclave.',
      'No claims of regulatory certification, ASME/NRC approval, or NDE methodology certification without separate written validation.',
      'All performance figures are mathematical estimates on illustrative telemetry profiles pending benchmark validation.',
    ],
    liveProduct: {
      name: 'VeriGate Lossless Video Anchor',
      url: '/guardianposse-grid/verigate',
      processUrl: '/guardianposse-grid/verigate',
      cta: 'See VeriGate Lossless Frame Integrity',
      tagline: 'The 5-family VeriGate lossless video anchor (codec allowlist · pHash chain · GOP Merkle · sequence gap · CRTA iterative chain) is the integrity layer for HD radiographic captures.',
    },
    industries: ['Nuclear NDE Contractors', 'Aerospace NDT Integrators', 'Oil & Gas Pipeline Inspection', 'Defense Cargo Screening'],
    edgeDevices: ['Linac Positioning Controller', 'Flat-Panel Detector', 'Industrial CT Gantry', 'HD Frame Grabber'],
    headend: ['Inspection Data Archive', 'NDE Analysis Workstation', 'Regulatory Evidence Store'],
    transportProtocols: 'Facility Fiber · Air-Gapped Enclave · Secure WAN · Classified Fiber',
    deploymentStack: [
      { layer: 'Frame-Grabber VeriGate Integration', desc: 'CRTA frame chain stamped at capture time inside the acquisition pipeline — before any network hop.' },
      { layer: 'Positioning Telemetry Compression', desc: 'Guardian Posse SDK on the positioning controller. Compact the geometry and control stream; lossless frames are never touched.' },
      { layer: 'Secure Enclave Codebook Store', desc: 'HMAC keys and codebooks generated and held inside an air-gapped enclave. No key material crosses the inspection boundary.' },
      { layer: 'Regulatory Evidence Package', desc: 'Per-scan VeriGate receipt bundle (5 families, full chain-of-custody) exportable as a tamper-evident audit pack for regulators.' },
    ],
    industrySnapshot: [
      { label: 'HD linac frame size (typical)', value: '2–16 MB/frame', note: 'Lossless; not compressed' },
      { label: 'Positioning stream (per scan)', value: '~50–200 MB', note: 'Compression target' },
      { label: 'NDE industry size (global)', value: '~$18B (2025)', note: 'Industry estimate' },
    ],
  },
];

export function getVertical(id: string): Vertical {
  return VERTICALS.find(v => v.id === id) ?? VERTICALS[0];
}
