// ─────────────────────────────────────────────────────────────────────────────
// AutoSpec Gear Database
// Brand-agnostic product data for industrial automation hardware.
// No affiliate relationships. All data from public manufacturer specs.
// Prices/availability change — always verify with a distributor.
// ─────────────────────────────────────────────────────────────────────────────

export type GearCategory =
  | "vfd"
  | "soft-starter"
  | "line-reactor"
  | "harmonic-filter"
  | "capacitor-bank"
  | "panel-cooler"
  | "braking-resistor";

export type PriceTier = "budget" | "mid" | "premium";

export interface GearItem {
  id: string;
  brand: string;
  series: string;
  fullName: string;
  category: GearCategory;
  hpRange?: [number, number];
  voltages?: number[];
  loadTypes?: ("CT" | "VT")[];
  kvarRange?: [number, number];
  btuRange?: [number, number];
  summary: string;
  bestFor: string[];
  strengths: string[];
  considerations: string[];
  comms?: string[];
  enclosures?: string[];
  priceTier: PriceTier;
  priceNote: string;
  leadTimeNote: string;
  certifications: string[];
}

// ── Variable Frequency Drives ─────────────────────────────────────────────────
export const VFD_GEAR: GearItem[] = [
  {
    id: "abb-acs580",
    brand: "ABB",
    series: "ACS580",
    fullName: "ABB ACS580 General Purpose AC Drive",
    category: "vfd",
    hpRange: [0.5, 500],
    voltages: [208, 230, 460, 575],
    loadTypes: ["CT", "VT"],
    summary: "ABB's mainstream industrial drive with built-in energy meter, excellent pump/fan optimization, and full STO safety circuit. Strong choice for general industrial where energy monitoring matters.",
    bestFor: ["Centrifugal pumps", "HVAC fans", "Conveyors", "Compressors", "General CT/VT loads"],
    strengths: [
      "Built-in kWh energy meter and power loss display — no external meters needed",
      "Direct torque control (DTC) without encoder for high dynamic response",
      "ABB 'Pump & Fan' application macro reduces setup to minutes",
      "STO (Safe Torque Off) standard — no add-on safety relay for basic e-stop",
      "Excellent EMI filtering options; built-in C2 filter on most frames",
      "Wide voltage range: 380–480 V + 200–240 V variants on same frame",
    ],
    considerations: [
      "Mid-tier price — not the cheapest option in class",
      "Limited to single-axis; not for multi-axis servo applications",
      "Large frames (R7+) have longer delivery lead times in North America",
      "Fieldbus options add cost; EtherNet/IP adapter is an extra module",
    ],
    comms: ["Modbus RTU", "PROFIBUS DP", "EtherNet/IP (adapter)", "PROFINET (adapter)", "DeviceNet (adapter)"],
    enclosures: ["IP21 / NEMA 1", "IP55 / NEMA 12"],
    priceTier: "mid",
    priceNote: "Roughly $800–$12,000 depending on HP/frame; competitive with Yaskawa GA700 at same HP",
    leadTimeNote: "Frames R1–R5: typically stock or <2 weeks from ABB distributors (Anixter, Wesco, McNaughton-McKay). Larger frames: 4–8 weeks.",
    certifications: ["UL", "CE", "CSA", "RoHS"],
  },
  {
    id: "abb-acs880",
    brand: "ABB",
    series: "ACS880",
    fullName: "ABB ACS880 Industrial Drive",
    category: "vfd",
    hpRange: [1, 2680],
    voltages: [208, 230, 460, 575, 690],
    loadTypes: ["CT", "VT"],
    summary: "ABB's high-performance industrial platform. True DTC, optional encoder/resolver feedback, built-in functional safety to SIL 3 / PLe. Best when you need servo-class torque response from an AC induction motor.",
    bestFor: ["Cranes and hoists", "Test stands", "Extruders and mixers", "Winders/unwinders", "Applications needing SIL 2–3 safety"],
    strengths: [
      "Fastest torque response of any AC induction drive: <1 ms step response with DTC",
      "Built-in functional safety: FSO module adds STO, SS1, SS2, SLS, SDI — covers most SIL 2 machine applications",
      "Encoder feedback option enables true closed-loop position control",
      "Drive composer Pro software is one of the best oscilloscope/diagnostics tools in the market",
      "Modular: power and control units separable for cold-spare strategy",
      "690V option reduces cable costs on large HP installations",
    ],
    considerations: [
      "Premium price — typically 20–40% above ACS580 for same HP",
      "More complex to commission than general-purpose drives",
      "Large frame (sizes R8+) require factory-trained personnel for service",
      "Overkill for simple pump/fan applications — pay for features you won't use",
    ],
    comms: ["Modbus RTU", "PROFIBUS DP", "PROFINET", "EtherNet/IP", "EtherCAT (adapter)", "CANopen"],
    enclosures: ["IP21 / NEMA 1", "IP55 / NEMA 12", "IP42"],
    priceTier: "premium",
    priceNote: "Roughly $1,500–$50,000+ depending on HP; typically 30% above ACS580 for same frame",
    leadTimeNote: "Smaller frames stock in NA; larger frames 6–14 weeks. ABB's US distribution through Anixter, Rexel, WESCO.",
    certifications: ["UL", "CE", "CSA", "ATEX (option)", "IECEx", "RoHS", "SIL 2/3 (FSO)"],
  },
  {
    id: "ab-pf525",
    brand: "Allen-Bradley (Rockwell)",
    series: "PowerFlex 525",
    fullName: "Allen-Bradley PowerFlex 525 AC Drive",
    category: "vfd",
    hpRange: [0.5, 30],
    voltages: [208, 230, 400, 460, 600],
    loadTypes: ["CT", "VT"],
    summary: "Rockwell's most popular compact drive. EtherNet/IP built-in as standard, tight Studio 5000 integration, plug-in HMI cassette. The default choice for Rockwell-house shops — not the best value if you're not in an AB control system.",
    bestFor: ["AB/Rockwell PLC systems (ControlLogix, CompactLogix)", "Pump and fan applications", "Conveyors", "OEM machine builders in NA"],
    strengths: [
      "EtherNet/IP integrated standard — no adapter purchase for Rockwell networks",
      "AppView and MainsFree configuration: pull the HMI cassette, configure on bench, return to panel",
      "Studio 5000 Add-On Profile (AOP) makes PLC integration trivial",
      "Embedded safety relay (STO) standard on all units",
      "Very wide distribution and support network across North America",
      "Compact form factor — good for OEM panels with space constraints",
    ],
    considerations: [
      "Limited to 30HP — larger loads require PowerFlex 755",
      "Higher list price than equivalent Yaskawa GA500 or WEG CFW11 — Rockwell premium is real",
      "Performance in open-loop CT apps is adequate but not exceptional vs. ABB DTC",
      "Non-Rockwell sites will pay for features they can't use (tight AB integration)",
    ],
    comms: ["EtherNet/IP (built-in)", "Modbus RTU", "DSI", "USB (programming)"],
    enclosures: ["IP20 / NEMA 1", "Flange-mount for external heat sink"],
    priceTier: "mid",
    priceNote: "List price typically 15–25% above ABB/Yaskawa for same HP; check Rockwell authorized distributor pricing",
    leadTimeNote: "Excellent stock availability through Rockwell Automation, Motion Industries, Applied Industrial. Most frames next-day.",
    certifications: ["UL", "CE", "CSA", "RoHS", "c-UL"],
  },
  {
    id: "ab-pf755",
    brand: "Allen-Bradley (Rockwell)",
    series: "PowerFlex 755T",
    fullName: "Allen-Bradley PowerFlex 755T Industrial Drive",
    category: "vfd",
    hpRange: [1, 2000],
    voltages: [400, 460, 600, 690],
    loadTypes: ["CT", "VT"],
    summary: "Rockwell's high-performance industrial platform with TotalFORCE technology. Competes with ABB ACS880. Built-in regeneration (755TR) and functional safety options. Best in Rockwell-centric facilities doing heavy industrial applications.",
    bestFor: ["Rockwell-centric plants", "Cranes and hoists", "Test stands", "High-inertia loads", "Applications needing regeneration"],
    strengths: [
      "TotalFORCE technology: predictive current control with load observer — competitive with ABB DTC",
      "755TR variant is regenerative — line-regenerative braking without separate regeneration unit",
      "Integrated safety: STO standard, optional SIL 2 / PLd safety functions (SS1, SS2, SLS, SBC)",
      "Strong integration with GuardLogix and PowerFlex safety tools in Studio 5000",
      "iTrak track system compatible — direct servo-style positioning on induction motors",
    ],
    considerations: [
      "Premium Rockwell pricing — highest list price in class",
      "Complex option structure — easy to over-specify and overpay",
      "Non-Rockwell integration requires extra engineering effort",
      "Drive size and complexity requires trained Rockwell service resource",
    ],
    comms: ["EtherNet/IP (built-in)", "PROFINET (adapter)", "Modbus RTU"],
    enclosures: ["IP20 / NEMA 1", "IP54 / NEMA 12 (option)"],
    priceTier: "premium",
    priceNote: "Among the highest list prices in class; Rockwell authorized distributors only",
    leadTimeNote: "Smaller frames: 1–3 weeks. Larger frames and 755TR variants: 6–16 weeks. Check with Rockwell for current availability.",
    certifications: ["UL", "CE", "CSA", "SIL 2/PLd (safety option)", "RoHS"],
  },
  {
    id: "siemens-g120",
    brand: "Siemens",
    series: "SINAMICS G120",
    fullName: "Siemens SINAMICS G120 Modular Drive",
    category: "vfd",
    hpRange: [0.25, 250],
    voltages: [208, 230, 400, 460, 690],
    loadTypes: ["CT", "VT"],
    summary: "Siemens' workhorse modular drive. Control Unit separates from Power Module — enabling one cold-spare CU for multiple PMs. Strong PROFINET integration, integrated safety, excellent in EU/global sites running Siemens PLCs.",
    bestFor: ["Siemens TIA Portal / S7 PLC systems", "EU and global installations", "Applications needing hot-swappable control units", "Pumps, fans, compressors"],
    strengths: [
      "Modular design: swap Control Unit without disturbing power wiring — one spare CU covers multiple drives",
      "PROFINET IRT built-in on CU250S-2 — isochronous real-time for demanding motion",
      "Integrated STO, SS1, SBC, SLS, SDI, SOS safety functions in base unit",
      "STARTER and TIA Portal Startdrive software best-in-class for Siemens ecosystems",
      "Excellent thermal management — fan-less cooling option on smaller frames",
      "BOP-2 operator panel with large display; simple parameter navigation",
    ],
    considerations: [
      "Modular design adds complexity — two part numbers per drive axis",
      "Outside Siemens PLC environments, setup requires more work",
      "North American distributor network smaller than Rockwell or ABB",
      "STARTER software learning curve for non-Siemens-experienced engineers",
    ],
    comms: ["PROFIBUS DP", "PROFINET (built-in CU250S-2)", "Modbus RTU", "USS", "EtherNet/IP (adapter)"],
    enclosures: ["IP20 / NEMA 1", "IP55 / NEMA 12 (PM250P)"],
    priceTier: "mid",
    priceNote: "Competitive with ABB ACS580; system cost slightly higher due to modular BOM. Available through Siemens Digital Industries, Grainger, Allied Electronics.",
    leadTimeNote: "Standard frames: stock in US through Siemens and distribution. Larger frames and special configurations: 4–10 weeks.",
    certifications: ["UL", "CE", "CSA", "RoHS", "SIL 2/3 (integrated safety functions)"],
  },
  {
    id: "yaskawa-ga700",
    brand: "Yaskawa",
    series: "GA700",
    fullName: "Yaskawa GA700 Industrial AC Drive",
    category: "vfd",
    hpRange: [0.5, 500],
    voltages: [208, 230, 460, 575],
    loadTypes: ["CT", "VT"],
    summary: "Yaskawa's best-value industrial drive. Outstanding motor compatibility across manufacturers, one of the highest overload ratings in class, and excellent built-in PLC (DriveWorks EZ) for simple automation without an external controller.",
    bestFor: ["Multi-brand motor installations", "Conveyors", "Pumps and fans", "Applications needing simple embedded PLC logic", "Cost-sensitive projects"],
    strengths: [
      "FL Vector control with auto-tuning: works with virtually any NEMA or IEC motor out of box",
      "200% overload for 3 seconds CT — highest in class, handles hard-starting loads",
      "DriveWorks EZ: ladder-logic embedded PLC replaces small external controller on simple apps",
      "Built-in 24VDC power supply for I/O — fewer BOM items",
      "Excellent technical support hotline (Drives Direct) — no-cost, no-registration support",
      "Strong value per HP versus Rockwell and Siemens for standalone applications",
    ],
    considerations: [
      "EtherNet/IP requires an add-on SI-EN3/V card — not standard like on PowerFlex 525",
      "DriveWizard Plus software is functional but less polished than ABB Drive Composer or Siemens Startdrive",
      "Yaskawa brand recognition lower than Rockwell/Siemens in some regions — procurement can be an issue",
      "Not the first choice for tight Rockwell or Siemens PLC integration",
    ],
    comms: ["Modbus RTU (standard)", "PROFIBUS DP (option)", "EtherNet/IP (SI-EN3/V card)", "PROFINET (option)", "CANopen (option)"],
    enclosures: ["IP20 / NEMA 1", "IP55 / NEMA 12 (GA700T)"],
    priceTier: "mid",
    priceNote: "Typically 10–20% lower than ABB ACS580 for same HP; competitive with Danfoss FC-302. Strong distributor pricing available.",
    leadTimeNote: "Excellent NA stock through Yaskawa Drives Direct, Motion Industries, Kaman. Most frames ship same or next day.",
    certifications: ["UL", "CE", "CSA", "RoHS", "C-Tick"],
  },
  {
    id: "danfoss-fc302",
    brand: "Danfoss",
    series: "FC-302",
    fullName: "Danfoss VLT AutomationDrive FC-302",
    category: "vfd",
    hpRange: [0.25, 1341],
    voltages: [208, 230, 400, 460, 575, 690],
    loadTypes: ["CT", "VT"],
    summary: "Danfoss's flagship automation drive. Best-in-class built-in pump and cascade control for HVAC and water treatment. Sleep mode, bypass, and pressure/flow PID built in. Strong in EU markets and water/wastewater.",
    bestFor: ["HVAC and building automation", "Water / wastewater pump stations", "Compressors", "Applications with bypass requirements", "EU market installations"],
    strengths: [
      "Built-in cascade/staging control: up to 4 pumps managed without external PLC logic",
      "Sleep mode with wake-on-demand: automatic drive shutdown when flow demand drops — no external control",
      "Advanced bypass logic built-in — DOL bypass via built-in relay, no external bypass panel required on smaller HP",
      "Wide voltage tolerance: handles 10% voltage sag without tripping — ideal for weak grid sites",
      "Strong IP66 / NEMA 4 option for wet/outdoor environments",
      "FlexConcept: power card and control card replaceable independently — excellent serviceability",
    ],
    considerations: [
      "Higher list price than Yaskawa for equivalent HP on general industrial loads",
      "Best features are pump/HVAC specific — you pay for them even on conveyor applications",
      "Smaller NA distributor network versus Rockwell, ABB",
      "LCP (local control panel) interface takes some getting used to vs. competitors",
    ],
    comms: ["Modbus RTU (standard)", "PROFIBUS DP", "PROFINET", "EtherNet/IP", "DeviceNet", "BACnet/IP", "LON"],
    enclosures: ["IP20 / NEMA 1", "IP55 / NEMA 12", "IP66 / NEMA 4X (FC-302 N)"],
    priceTier: "mid",
    priceNote: "Competitive mid-range; check Danfoss distributor pricing through Applied Industrial, Drives Warehouse. Premium for IP66 variants.",
    leadTimeNote: "Good NA stock in standard frames; IP66 and high-HP frames 3–8 weeks. Contact Danfoss distributor.",
    certifications: ["UL", "CE", "CSA", "IECEx", "ATEX (option)", "Marine (GL, DNV)"],
  },
  {
    id: "weg-cfw11",
    brand: "WEG",
    series: "CFW11",
    fullName: "WEG CFW11 Industrial Variable Speed Drive",
    category: "vfd",
    hpRange: [1, 2000],
    voltages: [208, 220, 400, 460, 575, 690],
    loadTypes: ["CT", "VT"],
    summary: "WEG's industrial-grade drive at one of the most competitive price points in the market. Manufactured in Brazil with IEC and UL certifications. Best value per HP for price-sensitive OEM and industrial applications. Often overlooked by NA engineers.",
    bestFor: ["OEM machine builders needing low BOM cost", "Price-sensitive industrial applications", "Pump and fan installations", "Latin American and global projects"],
    strengths: [
      "Lowest price-per-HP among major brand drives in most size ranges — 20–35% below Rockwell and Siemens",
      "WEG motors + WEG drives: native auto-tune pairing — plug-and-play commissioning",
      "Good IP55 coverage across the HP range — not an option, standard on many frames",
      "STO standard on all units — SIL 2 capable",
      "Strong technical support from WEG US (Duluth, GA) and growing US distributor network",
      "Flux vector control competitive with mid-range ABB and Yaskawa performance",
    ],
    considerations: [
      "Brand recognition lower than Rockwell/Siemens/ABB in NA — procurement and maintenance staff may push back",
      "Fieldbus ecosystem not as mature: EtherNet/IP requires a plug-in module (EIP21)",
      "Service network in NA still growing — rural sites may struggle with local support",
      "Documentation occasionally lags English translations vs. Portuguese originals",
    ],
    comms: ["Modbus RTU (standard)", "PROFIBUS DP (option)", "EtherNet/IP (EIP21 module)", "DeviceNet (option)"],
    enclosures: ["IP21 / NEMA 1", "IP55 / NEMA 12"],
    priceTier: "budget",
    priceNote: "Typically 20–35% below Rockwell and Siemens for same HP. Available through WEG Electric, Kaman, Bearing Service Co.",
    leadTimeNote: "Growing NA stock position; most common frames ex-stock. Less common frames 3–6 weeks from WEG US warehouse.",
    certifications: ["UL", "CE", "CSA", "RoHS", "INMETRO"],
  },
];

// ── Soft Starters ─────────────────────────────────────────────────────────────
export const SOFT_STARTER_GEAR: GearItem[] = [
  {
    id: "siemens-3rw55",
    brand: "Siemens",
    series: "3RW55",
    fullName: "Siemens SIRIUS 3RW55 Soft Starter",
    category: "soft-starter",
    hpRange: [3, 1000],
    voltages: [208, 230, 400, 460, 690],
    summary: "Siemens' premium soft starter with true closed-loop torque control, a best-in-class thermal model, and internal bypass contactor for zero heat loss at full speed. Strong choice for heavy-duty and frequent-start applications.",
    bestFor: ["Conveyors and crushers", "Compressors", "Pumps needing smooth start", "Frequent cycling applications"],
    strengths: [
      "True torque-controlled soft start — motor does not overshoot speed at end of ramp",
      "Built-in bypass: SCR handles starting; internal contactor takes over at run speed — zero SCR losses at run",
      "Advanced thermal model tracks motor and soft starter temperature independently",
      "Soft stop (pump stop) reduces water hammer without external valve logic",
      "PROFIBUS DP and PROFINET integration fits Siemens TIA Portal systems natively",
    ],
    considerations: [
      "Premium price — highest cost in class for same HP",
      "External bypass required on smaller 3RW5 frames — read datasheet carefully",
      "Overkill for simple, infrequent pump starting — cost not justified vs. 3RW4",
    ],
    comms: ["PROFIBUS DP (option)", "PROFINET (option)", "IO-Link", "Modbus RTU (option)"],
    priceTier: "premium",
    priceNote: "Higher list price than ABB and Eaton equivalents; available through Siemens Digital Industries distribution",
    leadTimeNote: "Standard frames: 1–3 weeks through Grainger, Allied, Siemens direct. Larger frames: 4–8 weeks.",
    certifications: ["UL", "CE", "CSA"],
  },
  {
    id: "ab-smc50",
    brand: "Allen-Bradley (Rockwell)",
    series: "SMC-50",
    fullName: "Allen-Bradley SMC-50 Smart Motor Controller",
    category: "soft-starter",
    hpRange: [10, 800],
    voltages: [208, 230, 460, 600],
    summary: "Rockwell's flagship soft starter with DeviceLogix embedded controller, allowing standalone logic without a PLC. EtherNet/IP standard. Best for Rockwell PLC environments with complex starting requirements.",
    bestFor: ["Rockwell PLC systems", "Applications needing embedded local logic", "Pumps and compressors", "Multi-step start profiles"],
    strengths: [
      "DeviceLogix: embedded IEC 61131-3 logic runs start/stop sequences without external PLC",
      "EtherNet/IP built-in standard — consistent with PowerFlex drive network strategy",
      "Soft braking: controlled deceleration ramp without brake resistors on many applications",
      "Configurable pump control including ramp and soft stop for water hammer prevention",
      "Studio 5000 AOP makes integration with CompactLogix/ControlLogix seamless",
    ],
    considerations: [
      "Premium Rockwell price — not the best value outside AB PLC environments",
      "DeviceLogix adds licensing/software overhead for Rockwell shops not yet familiar with it",
      "Minimum 10HP — not available for small motor applications",
    ],
    comms: ["EtherNet/IP (standard)", "DeviceNet (option)", "Modbus RTU"],
    priceTier: "premium",
    priceNote: "Among the highest list prices in soft starter category; justified for Rockwell-centric facilities",
    leadTimeNote: "Good stock through Rockwell Automation and authorized distributors; most frames 1–2 weeks.",
    certifications: ["UL", "CE", "CSA"],
  },
  {
    id: "abb-pstb",
    brand: "ABB",
    series: "PSTB",
    fullName: "ABB PSTB Soft Starter with Bypass",
    category: "soft-starter",
    hpRange: [30, 1000],
    voltages: [208, 230, 400, 460],
    summary: "ABB's bypass-integrated soft starter — the bypass contactor is built into the unit, eliminating one panel component and simplifying wiring. Good value at medium-large HP with straightforward applications.",
    bestFor: ["Pumps and fans at medium HP", "Applications where panel space is limited", "Straightforward starting duty"],
    strengths: [
      "Integrated bypass contactor — one device handles starting and run mode, reducing panel BOM",
      "Automatic motor current detection simplifies commissioning vs. manual parameter entry",
      "Digital input for remote pump control without PLC",
      "Good thermal protection with separate motor and starter thermal models",
    ],
    considerations: [
      "Built-in bypass means if bypass fails, the whole unit must be replaced",
      "Less fieldbus connectivity than Siemens 3RW55 or Allen-Bradley SMC-50",
      "Not the best choice for demanding applications (cranes, conveyors with frequent reversing)",
    ],
    comms: ["Modbus RTU (option)", "PROFIBUS (option)"],
    priceTier: "mid",
    priceNote: "Competitive mid-range; value improves at larger HP where panel space savings justify cost",
    leadTimeNote: "Good availability through ABB distribution (Anixter, Wesco, McNaughton-McKay); 1–4 weeks.",
    certifications: ["UL", "CE", "CSA"],
  },
  {
    id: "eaton-ds7",
    brand: "Eaton",
    series: "DS7",
    fullName: "Eaton DS7 Soft Starter",
    category: "soft-starter",
    hpRange: [1, 600],
    voltages: [208, 230, 460, 600],
    summary: "Eaton's value-tier soft starter with solid reliability and simple setup. Good choice for basic pump and fan starting where cost is the primary driver and advanced features are unnecessary.",
    bestFor: ["General pump and fan applications", "Cost-sensitive projects", "Simple starting duty without frequent cycling"],
    strengths: [
      "Straightforward setup — basic applications running in under 10 minutes",
      "Competitive price point — often the lowest cost option for basic duty",
      "Wide distribution through Eaton's electrical distribution network (Graybar, Eaton direct)",
      "Integrated bypass on DS7-340 series reduces heat in panel at run",
    ],
    considerations: [
      "Fewer advanced features than Siemens 3RW55 or AB SMC-50",
      "Limited fieldbus options — primarily hardwired I/O",
      "Thermal management less sophisticated — not ideal for very frequent start/stop cycles",
    ],
    comms: ["DeviceNet (option)", "Modbus RTU (option)"],
    priceTier: "budget",
    priceNote: "One of the most affordable options in class; widely available through Graybar, Eaton distribution",
    leadTimeNote: "Strong stock position through Eaton electrical distributors; most sizes next-day or same-week.",
    certifications: ["UL", "CE", "CSA"],
  },
];

// ── Line Reactors ─────────────────────────────────────────────────────────────
export const LINE_REACTOR_GEAR: GearItem[] = [
  {
    id: "mte-3pct",
    brand: "MTE Corporation",
    series: "RL Series (3%)",
    fullName: "MTE RL Series 3% Input Line Reactor",
    category: "line-reactor",
    hpRange: [1, 600],
    voltages: [460, 575, 208, 230],
    summary: "Standard 3% impedance input line reactor. Reduces VFD input current THD from ~80% to ~40%, extends drive input rectifier life, and provides some protection against voltage spikes and notching. Cost-effective first step in harmonic mitigation.",
    bestFor: ["First-tier harmonic mitigation on 6-pulse drives", "Motor feeders at risk from voltage notching", "Sites with Isc/IL ratio 20–50 where 8% TDD limit applies"],
    strengths: [
      "Lowest cost harmonic mitigation option — typically $150–$600 for 1–100HP",
      "Extends drive capacitor and input rectifier life by reducing current peaks",
      "Also provides inrush protection on drive enable",
      "No maintenance — passive magnetic component",
      "Drop-in installation: line in, line out — no parameter changes",
    ],
    considerations: [
      "Only reduces ITHD from ~80% to ~40% — may not achieve IEEE 519 compliance alone",
      "5% voltage drop at full load — verify upstream transformer has margin",
      "Does not mitigate harmonics as effectively as 5% reactor or 12-pulse drive",
    ],
    comms: [],
    priceTier: "budget",
    priceNote: "Typically $150–$800 for most HP ranges. MTE, Hammond, Belden available through Drives Warehouse, Allied, Graybar.",
    leadTimeNote: "Excellent stock availability; most ratings ship same-day from MTE distributor.",
    certifications: ["UL", "CE"],
  },
  {
    id: "mte-5pct",
    brand: "MTE Corporation",
    series: "RL Series (5%)",
    fullName: "MTE RL Series 5% Input Line Reactor",
    category: "line-reactor",
    hpRange: [1, 600],
    voltages: [460, 575, 208, 230],
    summary: "5% impedance input line reactor. More effective harmonic reduction than 3% — typically brings 6-pulse drive ITHD from ~80% to ~30%. Better choice when the point of common coupling has tight TDD requirements.",
    bestFor: ["More aggressive harmonic mitigation than 3%", "Sites where Isc/IL < 20 and TDD limit is 5%", "Drives near transformers with limited short-circuit capacity"],
    strengths: [
      "Reduces ITHD to ~30% on standard 6-pulse drive — better compliance path",
      "Reduces drive input current peaks more significantly than 3%",
      "Still passive — zero maintenance, no settings",
      "Cost premium over 3% is small relative to harmonic penalty risk",
    ],
    considerations: [
      "~5% voltage drop at full load — must verify transformer and cable capacity",
      "Still may not meet strict 5% TDD limits on weak grids — may need 12-pulse or active filter",
      "Slightly larger physical size than 3% equivalent",
    ],
    comms: [],
    priceTier: "budget",
    priceNote: "Typically 20–30% above 3% reactor for same HP. Available through MTE, Hammond Power Solutions, Belden distributors.",
    leadTimeNote: "Good stock in common HP ratings; ship same or next day from MTE and Hammond distribution.",
    certifications: ["UL", "CE"],
  },
];

// ── Active Harmonic Filters ───────────────────────────────────────────────────
export const HARMONIC_FILTER_GEAR: GearItem[] = [
  {
    id: "mirus-lineator",
    brand: "Mirus International",
    series: "Lineator AUHF",
    fullName: "Mirus Lineator AUHF Advanced Universal Harmonic Filter",
    category: "harmonic-filter",
    hpRange: [5, 500],
    voltages: [460, 575, 208, 230],
    summary: "Mirus's passive broadband harmonic filter. Achieves <5% ITHD on a 6-pulse drive without active electronics. One of the most respected passive filter solutions in NA. Eliminates the maintenance overhead of active filters.",
    bestFor: ["6-pulse drives needing <5% ITHD without 12-pulse cost", "Sites where active filter maintenance is a concern", "Data centers and medical facilities with strict harmonic limits"],
    strengths: [
      "Achieves <5% ITHD on 6-pulse drive — eliminates 12-pulse transformer and drive premium",
      "Passive design: no electronics to fail, no software, no cooling requirements",
      "Works across load range: effective even at partial loads where active filters often struggle",
      "UL listed; well-regarded by consulting engineers and utilities in NA",
    ],
    considerations: [
      "Higher cost than a line reactor — typically $1,500–$8,000 depending on HP",
      "Specific to a power system impedance — verify with Mirus sizing tool for site conditions",
      "Voltage drop across filter — verify motor terminal voltage meets requirements",
    ],
    comms: [],
    priceTier: "mid",
    priceNote: "Typically $1,500–$8,000; significant savings vs. 12-pulse drive + transformer premium",
    leadTimeNote: "Standard ratings: 2–4 weeks from Mirus. Custom sizes: 4–8 weeks. Contact Mirus International (Mississauga, ON).",
    certifications: ["UL", "CE", "CSA"],
  },
  {
    id: "eaton-svelte",
    brand: "Eaton",
    series: "Svelte Active Harmonic Filter",
    fullName: "Eaton Svelte Series Active Harmonic Filter",
    category: "harmonic-filter",
    hpRange: [10, 2000],
    voltages: [208, 460, 480, 600],
    summary: "Active harmonic filter that dynamically injects canceling harmonic currents. Achieves <5% ITHD across the entire load range and compensates multiple drives simultaneously. Best for facilities with many drives on a common bus.",
    bestFor: ["Centralized harmonic mitigation for multiple drives", "Facilities requiring <5% THD at PCC", "Sites where drive quantity or types change over time"],
    strengths: [
      "Single filter can compensate for 10–30+ drives on a common bus — one solution vs. per-drive reactors",
      "Dynamic: tracks harmonic content in real time and adjusts injection — effective at partial load",
      "Also provides power factor correction and load balancing",
      "Scalable: parallel multiple filters to increase capacity",
      "Real-time harmonic monitoring via display or network",
    ],
    considerations: [
      "High upfront cost — typically $8,000–$40,000 for common ratings",
      "Active electronics require maintenance — cooling fans, capacitors have finite life",
      "Power electronics can be a failure point — require replacement if drive fails",
      "Must be sized for total harmonic load, not just one drive",
    ],
    comms: ["Modbus RTU", "Modbus TCP", "BACnet (option)"],
    priceTier: "premium",
    priceNote: "High upfront cost justified when compensating many drives. Contact Eaton for site-specific sizing and pricing.",
    leadTimeNote: "Standard ratings: 4–8 weeks. Custom: 8–14 weeks. Available through Eaton electrical distribution.",
    certifications: ["UL", "CE", "CSA"],
  },
];

// ── Capacitor Banks ───────────────────────────────────────────────────────────
export const CAPACITOR_BANK_GEAR: GearItem[] = [
  {
    id: "eaton-cl-fixed",
    brand: "Eaton",
    series: "CL Fixed",
    fullName: "Eaton CL Series Fixed Capacitor Bank",
    category: "capacitor-bank",
    kvarRange: [5, 300],
    voltages: [208, 240, 480, 600],
    summary: "Fixed switched capacitor bank for power factor correction at a single load. Best for constant loads where reactive demand does not vary. Simple installation — no controller required.",
    bestFor: ["Individual motor PFC at the motor starter", "Constant loads (compressors, pumps running continuously)", "Single-point correction where kVAR demand is stable"],
    strengths: [
      "Simplest installation — no controller, just fused disconnect and capacitor",
      "Lowest cost option for single-point correction",
      "No switching transients from automatic switching controllers",
      "Zero maintenance if operated within voltage and temperature ratings",
    ],
    considerations: [
      "Fixed correction: if load varies, can cause leading PF at light load — leading PF can cause motor overvoltage",
      "Not suitable for varying loads — use automatic bank instead",
      "Do not install on VFD output — capacitors will damage drive output transistors",
      "Must be protected from harmonic-rich environments — can resonate with system inductance",
    ],
    comms: [],
    priceTier: "budget",
    priceNote: "Typically $300–$3,000 depending on kVAR and voltage rating. Available through Graybar, Eaton electrical distribution.",
    leadTimeNote: "Common ratings: stock or <1 week. Larger custom banks: 3–6 weeks.",
    certifications: ["UL", "CE"],
  },
  {
    id: "schneider-varset-auto",
    brand: "Schneider Electric",
    series: "VarSet Auto",
    fullName: "Schneider Electric VarSet Automatic Capacitor Bank",
    category: "capacitor-bank",
    kvarRange: [12.5, 600],
    voltages: [208, 240, 400, 480, 600],
    summary: "Automatic power factor correction panel with built-in controller that switches capacitor steps based on measured reactive demand. Best for facilities with variable loads — targets a consistent PF set point across load swings.",
    bestFor: ["Facilities with variable load profiles", "Main switchboard PFC", "Industrial plants with mixed motor loads", "Sites with utility PF penalty tariffs"],
    strengths: [
      "Automatic controller targets a set PF regardless of load variation",
      "Thyristor switching option: near-zero transients — safe near sensitive equipment",
      "Integrated power quality monitoring: THDI, THDV, demand, harmonics logged",
      "Modular capacitor steps: easy to add kVAR capacity later",
      "Anti-resonance detection protects capacitors in harmonic-rich environments",
    ],
    considerations: [
      "Higher cost than fixed bank — justified only if load varies significantly",
      "Thyristor switching option adds significant cost premium",
      "Controller requires setup and parameter configuration",
      "Annual inspection recommended — capacitor condition monitoring important for life",
    ],
    comms: ["Modbus RTU", "Modbus TCP (option)", "BACnet (option)"],
    priceTier: "mid",
    priceNote: "Typically $2,500–$25,000 depending on kVAR, voltage, and switching type. Available through Schneider electrical distribution.",
    leadTimeNote: "Standard configurations: 3–6 weeks. Custom: 6–12 weeks. Contact Schneider Electric Power Distribution.",
    certifications: ["UL", "CE", "CSA"],
  },
];

// ── Panel / Enclosure Coolers ─────────────────────────────────────────────────
export const PANEL_COOLER_GEAR: GearItem[] = [
  {
    id: "rittal-toptherm",
    brand: "Rittal",
    series: "TopTherm Blue e+",
    fullName: "Rittal TopTherm Blue e+ Panel Air Conditioner",
    category: "panel-cooler",
    btuRange: [1000, 15000],
    voltages: [115, 230],
    summary: "Rittal's energy-efficient panel AC with ECM inverter compressor — consumes up to 75% less energy than conventional AC units at partial load. NEMA 12 and NEMA 4X versions. Most widely specified panel cooler in NA and EU.",
    bestFor: ["VFD and control panel cooling", "NEMA 12 enclosures in industrial environments", "Sites where energy cost justifies premium AC unit", "Drive panels in dirty environments (NEMA 12 or 4X required)"],
    strengths: [
      "ECM inverter compressor: efficiency at partial load far superior to fixed-speed compressors",
      "Blue e+ app and IoT interface: monitor enclosure temperature remotely",
      "CFC-free refrigerant (R-134a or R-290)",
      "Integrated filter mat: dust protection extends maintenance intervals",
      "Side-mount and roof-mount configurations; simple bolt-on installation",
      "Wide BTU range (1,000–15,000 BTU) covers most panel cooling applications",
    ],
    considerations: [
      "Premium price — typically 20–40% above equivalent Hoffman/Stego units",
      "ECM inverter compressor: more complex to service than conventional units in rural areas",
      "Requires 115V or 230V AC power independent of drive power — plan for auxiliary circuit",
      "NEMA 4X version significant cost premium over NEMA 12",
    ],
    comms: ["IoT / Modbus TCP (Blue e+ IoT option)"],
    enclosures: ["NEMA 12", "NEMA 4X (Blue e+ N variant)"],
    priceTier: "premium",
    priceNote: "Typically $800–$4,500 depending on BTU and NEMA rating. Available through Rittal US and electrical distributors.",
    leadTimeNote: "Most ratings stock through Rittal US (Urbana, OH). Larger BTU units: 1–3 weeks.",
    certifications: ["UL", "CE", "CSA", "RoHS"],
  },
  {
    id: "hoffman-seifert",
    brand: "nVent Hoffman (Seifert)",
    series: "SI Series",
    fullName: "nVent Hoffman Seifert SI Series Panel Air Conditioner",
    category: "panel-cooler",
    btuRange: [1000, 20000],
    voltages: [115, 230],
    summary: "nVent's panel AC line (acquired Seifert). Good BTU range, competitive pricing vs. Rittal, strong NA availability through nVent/Hoffman distribution. Solid choice when Rittal TopTherm's IoT features are unnecessary.",
    bestFor: ["Panel cooling where Rittal premium is not justified", "General industrial NEMA 12 environments", "Cost-sensitive projects needing reliable cooling"],
    strengths: [
      "Competitive pricing: typically 15–25% below Rittal TopTherm for same BTU",
      "Wide BTU range including 15,000 and 20,000 BTU for large drives",
      "Strong NA distribution through nVent/Hoffman, Graybar, Anixter",
      "Simple installation — side-mount or roof-mount with standard cutout dimensions",
      "Corrosion-resistant housing option for NEMA 4X harsh environments",
    ],
    considerations: [
      "Fixed-speed compressor on most models — less efficient at partial load than Rittal Blue e+",
      "No IoT/remote monitoring on standard units",
      "Some SI models have longer lead times for larger BTU ratings",
    ],
    comms: [],
    enclosures: ["NEMA 12", "NEMA 4X (option)"],
    priceTier: "mid",
    priceNote: "Typically $600–$3,500 depending on BTU and NEMA rating. Available through Graybar, Anixter, nVent direct.",
    leadTimeNote: "Common BTU ratings: stock through distribution. Large/custom: 2–4 weeks.",
    certifications: ["UL", "CE", "CSA"],
  },
  {
    id: "pfannenberg-dts",
    brand: "Pfannenberg",
    series: "DTS Series",
    fullName: "Pfannenberg DTS Series Panel Air Conditioner",
    category: "panel-cooler",
    btuRange: [500, 12000],
    voltages: [115, 230],
    summary: "Pfannenberg's panel cooler — well-regarded in Europe, growing NA presence. NEMA 4 and 4X versions standard. Good choice for hazardous-area adjacent panels or wash-down environments where NEMA 4X is mandatory.",
    bestFor: ["Panels requiring NEMA 4X as default", "Food and beverage environments", "EU/global projects requiring CE certification", "Wash-down environments"],
    strengths: [
      "NEMA 4X standard on most DTS units — not an upcharge as with competitors",
      "Stainless steel housing option for food/pharma applications",
      "Strong CE and EU market certifications",
      "Reliable in wet and humid environments",
    ],
    considerations: [
      "Less common in NA market — fewer local service resources than Rittal or Hoffman",
      "Standard BTU range tops out lower than Rittal or Hoffman for very large drives",
      "Pricing similar to Rittal; NEMA 4X standard is the key differentiator",
    ],
    comms: [],
    enclosures: ["NEMA 4", "NEMA 4X (standard)"],
    priceTier: "mid",
    priceNote: "Comparable to Rittal; NEMA 4X standard is effective cost savings vs. NEMA 12 units with 4X upgrade",
    leadTimeNote: "Good stock in NA through Pfannenberg distribution. Most ratings 1–2 weeks.",
    certifications: ["UL", "CE", "CSA"],
  },
];

// ── Lookup helpers ────────────────────────────────────────────────────────────

export function getVfds(hp: number, voltage: number): GearItem[] {
  return VFD_GEAR.filter(g =>
    g.hpRange && hp >= g.hpRange[0] && hp <= g.hpRange[1] &&
    g.voltages && g.voltages.includes(voltage)
  );
}

export function getSoftStarters(hp: number): GearItem[] {
  return SOFT_STARTER_GEAR.filter(g =>
    g.hpRange && hp >= g.hpRange[0] && hp <= g.hpRange[1]
  );
}

export function getLineReactors(hp: number): GearItem[] {
  return LINE_REACTOR_GEAR.filter(g =>
    g.hpRange && hp >= g.hpRange[0] && hp <= g.hpRange[1]
  );
}

export function getHarmonicFilters(hp: number): GearItem[] {
  return HARMONIC_FILTER_GEAR.filter(g =>
    g.hpRange && hp >= g.hpRange[0] && hp <= g.hpRange[1]
  );
}

export function getCapacitorBanks(kvar: number): GearItem[] {
  return CAPACITOR_BANK_GEAR.filter(g =>
    g.kvarRange && kvar >= g.kvarRange[0] && kvar <= g.kvarRange[1]
  );
}

export function getPanelCoolers(btu: number): GearItem[] {
  return PANEL_COOLER_GEAR.filter(g =>
    g.btuRange && btu >= g.btuRange[0] && btu <= g.btuRange[1]
  );
}

// ── Dynamic Braking Resistors ─────────────────────────────────────────────────
export const BRAKING_RESISTOR_GEAR: GearItem[] = [
  {
    id: "ohmite-dbr-wirewound",
    brand: "Ohmite / Vishay",
    series: "Wirewound DBR",
    fullName: "Ohmite / Vishay Wirewound Dynamic Braking Resistors",
    category: "braking-resistor",
    hpRange: [0.5, 10],
    voltages: [230, 460],
    summary: "Standard wirewound resistors in chassis or enclosed form, widely stocked at industrial distributors. Best for low-HP drives with infrequent braking duty. Derated for continuous braking.",
    bestFor: ["Small VFDs (< 10 HP)", "Light braking duty (≤ 10% duty cycle)", "Standard 460 V or 230 V bus", "Cost-sensitive retrofit applications"],
    strengths: [
      "Immediate availability from major distributors (Allied, Grainger, Digikey)",
      "Wide resistance range in standard values — easy to match R_min requirement",
      "Compact chassis mount; multiple units can be paralleled for power",
      "Low cost — most economical option for infrequent braking duty",
    ],
    considerations: [
      "Derate significantly at elevated ambient temperatures (>40 °C)",
      "Not rated for high duty cycle — use Cressall or Post Glover for > 10% duty",
      "Peak overload rating typically 10× continuous for ≤ 5 s — verify with manufacturer",
      "No enclosure protection (IP20 chassis only) without add-on housing",
    ],
    priceTier: "budget",
    priceNote: "Typically $30–$300 per unit depending on wattage and resistance",
    leadTimeNote: "Usually in stock at major distributors; same-week delivery typical",
    certifications: ["UL 508C (component)"],
  },
  {
    id: "cressall-ev2",
    brand: "Cressall",
    series: "EV2 / RX Air-Cooled",
    fullName: "Cressall EV2 / RX Series Dynamic Braking Resistors",
    category: "braking-resistor",
    hpRange: [5, 250],
    voltages: [230, 460, 575],
    summary: "Purpose-designed dynamic braking resistors for industrial VFD applications. Stainless steel edge-wound construction with high thermal mass for sustained braking duty. IP23/IP54 enclosures standard.",
    bestFor: ["Mid-range VFDs (5–250 HP)", "Moderate to high braking duty (10–40%)", "Crane, hoist, and elevator applications", "Industrial processes with frequent regenerative braking"],
    strengths: [
      "Purpose-built for dynamic braking — not a general-purpose wirewound derated to fit",
      "Stainless steel edge-wound grid element: high thermal mass handles sustained duty cycles",
      "Standard IP23 and IP54 enclosures; IP65 available for wet environments",
      "Pre-engineered resistance values matched to major VFD platforms (ABB, Siemens, Allen-Bradley)",
      "Thermal overload protection and thermostat contacts included on most models",
    ],
    considerations: [
      "Higher unit cost than wirewound alternatives — justified by duty cycle rating",
      "Longer lead time (typically 3–6 weeks for non-stock sizes)",
      "UK-based manufacturer; specify resistance in Ω and peak/continuous kW for quotation",
    ],
    priceTier: "mid",
    priceNote: "Typically $500–$5,000 depending on power rating and enclosure",
    leadTimeNote: "Standard sizes: 3–4 weeks. Custom: 6–8 weeks. US distributors stock select sizes.",
    certifications: ["CE", "UL 508A (panel built)", "ATEX optional"],
  },
  {
    id: "post-glover-dbr",
    brand: "Post Glover",
    series: "Dynamic Braking Resistors",
    fullName: "Post Glover Dynamic Braking Resistors (Custom / Edgewise Series)",
    category: "braking-resistor",
    hpRange: [10, 2000],
    voltages: [460, 575, 690],
    summary: "US-manufactured premium dynamic braking resistors for heavy industrial and utility applications. Designed to exact resistance, peak wattage, and duty cycle — commonly specified for crane, mine hoist, and large process drives.",
    bestFor: ["Large VFDs (10 HP to 2,000 HP)", "High duty cycle (≥ 40%) or continuous braking", "Mine hoists, paper mills, rolling mills, wind pitch control", "Projects requiring NRTL or custom engineering documentation"],
    strengths: [
      "US-based manufacturer with full NEC / NFPA compliance and UL certification",
      "Custom engineered to exact R, peak kW, continuous kW, and duty cycle — no compromise",
      "Full engineering drawings, FEA thermal analysis, and documentation for NRC/OSHA submittals",
      "Available in NEMA 1, 3R, 4, 4X, and 12 enclosures; stainless steel construction",
      "Factory acceptance testing standard; field service available",
    ],
    considerations: [
      "Premium pricing — budget-conscious projects should evaluate Cressall first",
      "Lead time typically 6–12 weeks for custom units; stock items may be faster",
      "Requires resistance (Ω), peak power (kW), continuous power (kW), and duty cycle for RFQ",
    ],
    priceTier: "premium",
    priceNote: "Typically $2,000–$50,000+ for large custom units; contact for quotation",
    leadTimeNote: "Stock items: 1–2 weeks. Custom engineered: 8–12 weeks",
    certifications: ["UL 508C", "UL 508A", "NEMA", "ATEX optional"],
  },
];

export function getBrakingResistors(hp: number): GearItem[] {
  return BRAKING_RESISTOR_GEAR.filter(g =>
    g.hpRange && hp >= g.hpRange[0] && hp <= g.hpRange[1]
  );
}

export const PRICE_TIER_LABEL: Record<PriceTier, string> = {
  budget: "$",
  mid: "$$",
  premium: "$$$",
};

export const PRICE_TIER_COLOR: Record<PriceTier, string> = {
  budget: "text-green-400",
  mid: "text-yellow-400",
  premium: "text-orange-400",
};
