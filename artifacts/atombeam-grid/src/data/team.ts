/**
 * Energration Team — Capability Matrix data model.
 *
 * Single source of truth for the team page. Designed to scale: add members to
 * TEAM and the matrix, roster, and per-member dossier all render from here.
 *
 * Proficiency is a self-assessment, not a certification or third-party rating.
 * Provenance is explicit per member via `basis`: "resume" entries are grounded
 * in a verifiable career record; "self-reported" entries reflect a member's
 * stated specialization with the detailed record still pending. Every capability
 * carries the basis it is grounded in.
 */

export type Level = 1 | 2 | 3 | 4;

export interface LevelMeta {
  level: Level;
  key: string;
  label: string;
  /** Tailwind classes for the filled ladder segment. */
  bar: string;
  /** Tailwind classes for the level pill. */
  badge: string;
  dot: string;
}

export const LEVELS: Record<Level, LevelMeta> = {
  1: {
    level: 1,
    key: "L1",
    label: "Working",
    bar: "bg-muted-foreground/40",
    badge: "border-muted-foreground/30 bg-muted-foreground/10 text-muted-foreground",
    dot: "bg-muted-foreground/50",
  },
  2: {
    level: 2,
    key: "L2",
    label: "Proficient",
    bar: "bg-sky-400/70",
    badge: "border-sky-400/40 bg-sky-400/10 text-sky-200",
    dot: "bg-sky-400",
  },
  3: {
    level: 3,
    key: "L3",
    label: "Advanced",
    bar: "bg-emerald-400/80",
    badge: "border-emerald-400/40 bg-emerald-400/10 text-emerald-200",
    dot: "bg-emerald-400",
  },
  4: {
    level: 4,
    key: "L4",
    label: "Expert",
    bar: "bg-primary",
    badge: "border-primary/50 bg-primary/10 text-primary",
    dot: "bg-primary",
  },
};

export const LEVEL_ORDER: Level[] = [1, 2, 3, 4];

export interface Capability {
  name: string;
  level: Level;
  /**
   * Short basis for the rating. For "resume" members this paraphrases the
   * verifiable record; for "self-reported" members it states the specialization
   * the level reflects.
   */
  evidence: string;
}

export interface CapabilityDomain {
  id: string;
  name: string;
  capabilities: Capability[];
}

export interface Certification {
  abbr: string;
  name: string;
  issuer?: string;
}

export interface Education {
  degree: string;
  field?: string;
  institution: string;
}

export interface Highlight {
  metric: string;
  detail: string;
}

export interface TeamMember {
  id: string;
  name: string;
  role: string;
  tagline: string;
  location?: string;
  clearance?: string;
  yearsExperience?: number;
  yearsManagement?: number;
  yearsMilitary?: number;
  /**
   * Provenance of this dossier. "resume" = backed by a verifiable career
   * record; "self-reported" = supplied directly, detailed record pending.
   * Drives the honesty label shown on the dossier.
   */
  basis: "resume" | "self-reported";
  summary: string;
  highlights: Highlight[];
  domains: CapabilityDomain[];
  certifications: Certification[];
  coreSkills: string[];
  education: Education[];
  recognition: string[];
}

const travis: TeamMember = {
  id: "travis-taylor",
  name: "Travis A. Taylor",
  role: "IT & Compliance Director",
  tagline:
    "Cybersecurity and IT leader pairing an 18-year management career with a 20-year military veteran track record across risk, accreditation, and secure operations.",
  location: "Vilonia, AR",
  clearance: "Active TS · eligible for SCI",
  basis: "resume",
  yearsManagement: 18,
  yearsMilitary: 20,
  summary:
    "Award-winning, solutions-focused security leader experienced in designing, deploying, and monitoring enterprise information-security programs that protect information assets, applications, and processes. Deep expertise evaluating the current and future threat landscape, leading implementation of robust countermeasures, and presenting a realistic overview of threats to senior stakeholders.",
  highlights: [
    { metric: "$24M", detail: "network accreditation secured via an eMASS-based RMF process (6.5K assets)" },
    { metric: "First", detail: "organization to earn a full two-year ATO covering STIG & vulnerability management" },
    { metric: "15M", detail: "cyber threats mitigated annually across a 7K-system estate" },
    { metric: "264", detail: "personnel mentored; teams led up to 45 across security & IT functions" },
    { metric: "35+", detail: "USAF program inspections rated Outstanding / Highly Effective" },
    { metric: "3K+", detail: "hours of technical cyber curriculum instructed (traffic analysis, Linux, Wireshark, Nessus)" },
  ],
  domains: [
    {
      id: "cyber-risk",
      name: "Cybersecurity & Risk Management",
      capabilities: [
        {
          name: "Risk Management Framework (RMF)",
          level: 4,
          evidence:
            "Established a leading-edge eMASS-based RMF process securing a $24M network accreditation / 6.5K assets; first org with a full two-year ATO.",
        },
        {
          name: "NIST 800-53 / 800-171",
          level: 4,
          evidence:
            "Tracked RMF, NIST 800-53/800-171, POA&Ms and ATOs across a 7K-system estate, validating ongoing change/access requests.",
        },
        {
          name: "Risk Assessment & Mitigation",
          level: 4,
          evidence:
            "Mitigated 15M cyber threats annually; eliminated 1K IT risks across 7K systems via DLP and access governance.",
        },
        {
          name: "Threat Landscape Analysis",
          level: 3,
          evidence:
            "Evaluated current and future threat landscape, led countermeasure implementation, and ran trend analysis with DoD.",
        },
        {
          name: "Penetration Testing Oversight",
          level: 3,
          evidence:
            "Oversaw pen-testing activity and instructed Nessus scanning, traffic analysis and Wireshark for Mission Defense Teams.",
        },
      ],
    },
    {
      id: "compliance",
      name: "Compliance & Accreditation",
      capabilities: [
        {
          name: "Authority to Operate (ATO)",
          level: 4,
          evidence:
            "Secured ATO approval; first organization with a full two-year network certification encompassing STIG & vulnerability management.",
        },
        {
          name: "eMASS",
          level: 4,
          evidence:
            "Drove eMASS to secure a $24M network accreditation covering 6.5K assets.",
        },
        {
          name: "STIG & Vulnerability Management",
          level: 3,
          evidence:
            "ATO scope encompassed STIG hardening and vulnerability management across the accredited estate.",
        },
        {
          name: "Regulatory / Legal Compliance",
          level: 4,
          evidence:
            "Ensured strict compliance with NSA/DIA auditing guidelines and DoD security policy standards across multiple organizations.",
        },
        {
          name: "Audit Management",
          level: 4,
          evidence:
            "Executed multiple external base audits and presented detailed reports to stakeholders; 35+ inspections rated Outstanding/Highly Effective.",
        },
        {
          name: "Quality Assurance & PWS/SOW Review",
          level: 3,
          evidence:
            "Performed Quality Assurance and PWS/SOW reviews across cross-functional security programs.",
        },
      ],
    },
    {
      id: "secops",
      name: "Security Operations & Incident Response",
      capabilities: [
        {
          name: "Incident Response Planning",
          level: 4,
          evidence:
            "Designed and executed incident response plans addressing emerging cyber, physical and personnel security violations.",
        },
        {
          name: "Security Operations Management",
          level: 4,
          evidence:
            "Led a cybersecurity operations team of 11 — goals, technical solutions, budget and labor/contract scheduling.",
        },
        {
          name: "Network Defense Tooling",
          level: 3,
          evidence:
            "Instructed 3K+ hours on traffic analysis, Linux, Wireshark and Nessus scanning for Mission Defense Team training.",
        },
      ],
    },
    {
      id: "comsec",
      name: "COMSEC & Cryptographic Security",
      capabilities: [
        {
          name: "COMSEC Account Management",
          level: 4,
          evidence:
            "Directed a COMSEC account of 20 sub-accounts / 105 personnel; handled 1K cryptographic materials and 33K transfers.",
        },
        {
          name: "Cryptographic Material Custody",
          level: 4,
          evidence:
            "Provided highly sensitive cryptographic material to intelligence aircraft supporting 3K+ operational missions ($1.1B).",
        },
        {
          name: "Two-Person Integrity & Media Control",
          level: 3,
          evidence:
            "Implemented a Magnetic Media Program and two-person integrity policies across six organizations to NSA/DIA standards.",
        },
      ],
    },
    {
      id: "physec",
      name: "Physical & Personnel Security",
      capabilities: [
        {
          name: "Physical Security & Resource Protection",
          level: 3,
          evidence:
            "Led physical security and flight-line camera coverage for 88 PL-III aircraft, two C2 facilities and ~7K acres.",
        },
        {
          name: "Personnel Security & Clearances",
          level: 3,
          evidence:
            "Vetted 356 personnel caveats/security clearances and ran the Special Security Program across eight facilities.",
        },
        {
          name: "SCIF Management & Auditing",
          level: 3,
          evidence:
            "Managed eight SCIFs and conducted cyber, physical and personnel security audits to NSA/DIA standards.",
        },
      ],
    },
    {
      id: "leadership",
      name: "Leadership & Program Management",
      capabilities: [
        {
          name: "Team Leadership",
          level: 4,
          evidence:
            "Led teams up to 45, standardized operations for 94 personnel, and mentored 264 across security and IT functions.",
        },
        {
          name: "Program / Project Management",
          level: 4,
          evidence:
            "Led 16 projects end-to-end (PMBOK); holds an IT Project Management certification and a Certified Professional Manager credential.",
        },
        {
          name: "Budget & Resource Management",
          level: 3,
          evidence:
            "Managed budgets including a $750K publication library, a $250K UPS project and a $75K DoD lock program.",
        },
        {
          name: "Training & Curriculum Development",
          level: 3,
          evidence:
            "Built advanced defensive-cyber curriculum and instructed 3K+ hours of technical training for cyber professionals.",
        },
        {
          name: "Stakeholder Engagement",
          level: 4,
          evidence:
            "Presented audit findings to senior stakeholders and coordinated with NSA, DIA, FBI and AFOSI on security initiatives.",
        },
      ],
    },
  ],
  certifications: [
    { abbr: "CISM", name: "Certified Information Security Manager", issuer: "ISACA" },
    { abbr: "CRISC", name: "Certified in Risk & Information Systems Control", issuer: "ISACA" },
    { abbr: "CASP+", name: "CompTIA Advanced Security Practitioner", issuer: "CompTIA" },
    { abbr: "Security+", name: "CompTIA Security+", issuer: "CompTIA" },
    { abbr: "RMF", name: "Risk Management Framework Assessor" },
    { abbr: "CPM", name: "Certified Professional Manager", issuer: "USAF" },
    { abbr: "IT PM", name: "IT Project Management Certification", issuer: "USAF" },
    { abbr: "IMC", name: "Instructor Methodology Course", issuer: "USAF" },
    { abbr: "CYP&D", name: "Cyber Protect & Defend", issuer: "USAF" },
  ],
  coreSkills: [
    "Risk Management Framework",
    "Risk Assessment & Mitigation",
    "Regulatory / Legal Compliance",
    "Incident Response Planning",
    "Pen Testing Oversight",
    "Key Stakeholder Engagement",
    "NIST",
    "ATO",
    "eMASS",
    "SAP",
    "Quality Assurance",
    "Nuclear",
  ],
  education: [
    {
      degree: "Master of Science, Management",
      field: "Information Systems Security (PMBOK)",
      institution: "Colorado Technical University",
    },
    {
      degree: "Bachelor of Science",
      field: "Security Management",
      institution: "Bellevue University",
    },
    {
      degree: "Associate of Science",
      field: "Information Systems Management & Criminal Justice",
      institution: "Community College of the Air Force",
    },
  ],
  recognition: [
    "SAIC Future Leader Award",
    "Outstanding / Highly Effective ratings on 35+ USAF program inspections",
    "Two USAF Employee of the Year Awards · six Employee of the Quarter Awards",
    "Three Team of the Quarter Awards · Superior Team Awards",
  ],
};

const greg: TeamMember = {
  id: "greg-hyatt",
  name: "Greg Hyatt",
  role: "Website Infrastructure & Media Director",
  tagline:
    "Web infrastructure and digital media leader with 20+ years building and managing websites — WordPress at the core, extending through social media management and in-house communications.",
  basis: "self-reported",
  yearsExperience: 20,
  summary:
    "Specializes in website infrastructure and management, with deep WordPress expertise spanning build, hosting, administration, and ongoing maintenance. Owns the digital media surface end to end — social media management, brand content, and in-house communications including pitch decks. Detailed achievement record is pending; ratings below reflect his stated areas of specialization.",
  highlights: [
    { metric: "20+", detail: "years in website infrastructure and management" },
    { metric: "WordPress", detail: "core platform specialty — build, host, administer, maintain" },
    { metric: "Social", detail: "end-to-end social media management across channels" },
    { metric: "Decks", detail: "in-house communications and pitch-deck production" },
  ],
  domains: [
    {
      id: "web-infra",
      name: "Website Infrastructure & Management",
      capabilities: [
        {
          name: "WordPress Development & Administration",
          level: 4,
          evidence:
            "Primary platform specialty across 20+ years — theme and plugin work, site administration, and ongoing maintenance.",
        },
        {
          name: "Web Hosting & Infrastructure",
          level: 4,
          evidence:
            "Two decades managing website infrastructure: hosting, deployments, and environment upkeep.",
        },
        {
          name: "CMS Architecture & Maintenance",
          level: 4,
          evidence:
            "Designs and maintains content-management structures so sites stay organized, current, and easy to update.",
        },
        {
          name: "Domain, DNS & SSL Management",
          level: 3,
          evidence:
            "Manages domains, DNS configuration, and certificates that keep sites reachable and secure.",
        },
        {
          name: "Site Performance & Uptime",
          level: 3,
          evidence:
            "Maintains availability and responsiveness across managed sites as part of day-to-day operations.",
        },
      ],
    },
    {
      id: "social-media",
      name: "Social Media Management",
      capabilities: [
        {
          name: "Social Media Strategy",
          level: 4,
          evidence:
            "Stated specialization — plans and runs social presence aligned to organizational messaging.",
        },
        {
          name: "Content Scheduling & Publishing",
          level: 4,
          evidence:
            "Manages the content calendar and publishing cadence across social channels.",
        },
        {
          name: "Community Engagement",
          level: 3,
          evidence:
            "Handles audience interaction and response across social platforms.",
        },
        {
          name: "Social Analytics & Reporting",
          level: 3,
          evidence:
            "Tracks reach and engagement to inform what gets published next.",
        },
      ],
    },
    {
      id: "media-comms",
      name: "Media & Internal Communications",
      capabilities: [
        {
          name: "Pitch Deck & Presentation Design",
          level: 4,
          evidence:
            "Produces in-house communication and pitch decks for internal and stakeholder use.",
        },
        {
          name: "In-house Communications",
          level: 4,
          evidence:
            "Owns internal communications, keeping messaging consistent across the organization.",
        },
        {
          name: "Visual & Brand Content",
          level: 3,
          evidence:
            "Creates brand-aligned visual content for web and social surfaces.",
        },
        {
          name: "Digital Asset Management",
          level: 3,
          evidence:
            "Organizes and maintains media assets used across sites and campaigns.",
        },
      ],
    },
  ],
  certifications: [],
  coreSkills: [
    "WordPress",
    "Web Hosting",
    "CMS Architecture",
    "DNS / SSL",
    "Social Media Strategy",
    "Content Scheduling",
    "Pitch Deck Design",
    "Brand Content",
    "Internal Comms",
    "Web Analytics",
  ],
  education: [],
  recognition: [],
};

const chris: TeamMember = {
  id: "christopher-stephens",
  name: "Christopher Stephens",
  role: "Server Architect · Offline LLM Training & Integration Specialist",
  tagline:
    "Server architect with 20+ years in healthcare infrastructure (Veterans Affairs hospital), specializing in local, offline LLM training and integration and the secure management and transmission of personal data and records.",
  basis: "self-reported",
  yearsExperience: 20,
  summary:
    "Designs and operates server infrastructure built for sensitive environments, with two decades supporting a Veterans Affairs hospital. Expert in the management and transmission of personal data and records, and specializes in standing up and integrating large language models entirely offline / on-prem — keeping models and data inside a controlled boundary. Detailed achievement record is pending; ratings below reflect his stated areas of specialization.",
  highlights: [
    { metric: "20+", detail: "years in server architecture" },
    { metric: "VA Hospital", detail: "infrastructure for a Veterans Affairs hospital environment" },
    { metric: "Offline LLM", detail: "local / air-gapped LLM training and integration specialty" },
    { metric: "PHI / PII", detail: "secure management and transmission of personal data and records" },
  ],
  domains: [
    {
      id: "server-arch",
      name: "Server Architecture & Infrastructure",
      capabilities: [
        {
          name: "Server Architecture & Design",
          level: 4,
          evidence:
            "20+ years architecting server infrastructure, including for a Veterans Affairs hospital environment.",
        },
        {
          name: "Systems Administration & Operations",
          level: 4,
          evidence:
            "Runs day-to-day server operations — provisioning, patching, monitoring, and lifecycle management.",
        },
        {
          name: "Virtualization & Compute Provisioning",
          level: 3,
          evidence:
            "Provisions and manages virtualized compute to match workload and capacity needs.",
        },
        {
          name: "High Availability & Disaster Recovery",
          level: 3,
          evidence:
            "Designs for uptime and recoverability — redundancy, backup, and restore in sensitive settings.",
        },
        {
          name: "Network & Server Security",
          level: 3,
          evidence:
            "Hardens servers and network boundaries appropriate to a healthcare data environment.",
        },
      ],
    },
    {
      id: "offline-llm",
      name: "Offline LLM Training & Integration",
      capabilities: [
        {
          name: "Local / Offline LLM Deployment",
          level: 4,
          evidence:
            "Stated specialization — stands up large language models fully offline / on-prem so models and data stay inside a controlled boundary.",
        },
        {
          name: "Model Fine-Tuning & Training",
          level: 3,
          evidence:
            "Trains and fine-tunes models against local datasets without external dependencies.",
        },
        {
          name: "LLM Integration & Pipelines",
          level: 3,
          evidence:
            "Integrates offline models into applications and data pipelines.",
        },
        {
          name: "GPU / Inference Hardware Provisioning",
          level: 3,
          evidence:
            "Specs and provisions the compute and inference hardware that local models run on.",
        },
      ],
    },
    {
      id: "sensitive-data",
      name: "Sensitive Data & Records Management",
      capabilities: [
        {
          name: "PHI / PII Data Management",
          level: 4,
          evidence:
            "Expert in managing personal data and records in a healthcare (VA hospital) setting.",
        },
        {
          name: "Secure Data Transmission",
          level: 4,
          evidence:
            "Specializes in the secure transmission of personal data and records between systems.",
        },
        {
          name: "Records Management & Retention",
          level: 3,
          evidence:
            "Manages how sensitive records are stored, retained, and disposed of over their lifecycle.",
        },
        {
          name: "Healthcare Data Handling (HIPAA-aligned)",
          level: 3,
          evidence:
            "Two decades handling protected health information in a VA hospital environment.",
        },
        {
          name: "Access Control & Data Governance",
          level: 3,
          evidence:
            "Applies access controls and governance so sensitive data is reachable only by the right people.",
        },
      ],
    },
  ],
  certifications: [],
  coreSkills: [
    "Server Architecture",
    "Virtualization",
    "Offline LLM",
    "Model Fine-Tuning",
    "GPU Provisioning",
    "PHI / PII",
    "Secure Transmission",
    "Records Management",
    "HIPAA-aligned",
    "Disaster Recovery",
  ],
  education: [],
  recognition: [],
};

const james: TeamMember = {
  id: "james-collins",
  name: "James (Kojie) Collins",
  role: "Telemetry Whisperer & Cybersecurity Engineer",
  tagline:
    'Architect and builder of this platform. 15+ years as a Software Configuration Manager leading software teams in DOD, with end-to-end command of software engineering, configuration management, compliance, and server operations. Known to friends as "Kojie."',
  basis: "self-reported",
  yearsExperience: 15,
  yearsManagement: 15,
  yearsMilitary: 16,
  summary:
    "Founder and the hands-on architect behind this platform — the Energration × AtomBeam grid work, Verified Legal AI, and the surrounding verification and compliance tooling. A 16-year military veteran whose primary role was video production and broadcasting, including weapon systems video. Over 15 years as a Software Configuration Manager leading software teams in Department of Defense environments, pairing disciplined configuration management with full-stack engineering. Operates across the whole stack: writes and architects the software, manages the configuration and release discipline, owns the compliance posture, and runs the servers. Holds a B.S. in Computer Programming Technologies and a stack of industry certifications; detailed engagement history is self-reported pending a full record.",
  highlights: [
    { metric: "16-yr", detail: "military veteran — video production, broadcasting & weapon systems video" },
    { metric: "15+", detail: "years as a Software Configuration Manager in DOD" },
    { metric: "Builder", detail: "architect of this platform and its verification tooling" },
    { metric: "6", detail: "industry certifications across security, networking, and Linux" },
  ],
  domains: [
    {
      id: "scm-dod",
      name: "Software Configuration Management & DOD Delivery",
      capabilities: [
        {
          name: "Software Configuration Management",
          level: 4,
          evidence:
            "15+ years as a Software Configuration Manager — baselines, version control discipline, and traceability across software teams.",
        },
        {
          name: "DOD Software Delivery & Compliance",
          level: 4,
          evidence:
            "Managed software delivery inside Department of Defense environments and their compliance expectations.",
        },
        {
          name: "Release & Build Management",
          level: 4,
          evidence:
            "Owns build, release, and change discipline so what ships is what was reviewed and approved.",
        },
        {
          name: "Software Team Leadership",
          level: 4,
          evidence:
            "15+ years managing software teams — direction, process, and delivery accountability.",
        },
        {
          name: "Requirements & Change Control",
          level: 3,
          evidence:
            "Runs formal change control — requirements, impact, and configuration baselines.",
        },
      ],
    },
    {
      id: "software-eng",
      name: "Software Engineering & Programming",
      capabilities: [
        {
          name: "Full-Stack Application Development",
          level: 4,
          evidence:
            "Architect and builder of this platform — the apps, APIs, and tooling shown across these artifacts.",
        },
        {
          name: "System Architecture & Design",
          level: 4,
          evidence:
            "Designs the end-to-end architecture spanning multiple integrated applications and services.",
        },
        {
          name: "API & Integration Engineering",
          level: 4,
          evidence:
            "Builds and integrates the APIs that connect the platform's services and external systems.",
        },
        {
          name: "AI / LLM Application Integration",
          level: 3,
          evidence:
            "Integrates AI/LLM capabilities into production applications across the platform.",
        },
        {
          name: "Frontend Engineering (React / TypeScript)",
          level: 3,
          evidence:
            "Builds the React/TypeScript interfaces used throughout these artifacts.",
        },
      ],
    },
    {
      id: "compliance-cm",
      name: "Compliance & Cybersecurity",
      capabilities: [
        {
          name: "Configuration Management for Compliance",
          level: 4,
          evidence:
            "Overlaps configuration-management discipline with compliance — controlled baselines as evidence.",
        },
        {
          name: "Security Posture & CMMC Alignment",
          level: 3,
          evidence:
            "Maps platform controls to compliance frameworks and readiness posture.",
        },
        {
          name: "Security Hardening",
          level: 3,
          evidence:
            "Security+ certified; hardens applications and systems against common threats.",
        },
        {
          name: "Audit & Documentation",
          level: 3,
          evidence:
            "Maintains the documentation and traceability that audits depend on.",
        },
      ],
    },
    {
      id: "systems-admin",
      name: "Systems & Server Administration",
      capabilities: [
        {
          name: "Linux Administration",
          level: 4,
          evidence:
            "Linux+ and SuSE Certified Linux Administrator; runs Linux servers day to day.",
        },
        {
          name: "Windows Server Administration",
          level: 3,
          evidence:
            "MCSA certified; administers Windows Server environments.",
        },
        {
          name: "Server & Infrastructure Operations",
          level: 3,
          evidence:
            "Currently owns server operations across the platform end to end.",
        },
        {
          name: "Networking",
          level: 3,
          evidence:
            "Network+ certified; configures and troubleshoots networked systems.",
        },
      ],
    },
    {
      id: "telemetry-video",
      name: "Telemetry & Broadcast Video Systems",
      capabilities: [
        {
          name: "Weapon Systems Video",
          level: 4,
          evidence:
            "Military video work centered on weapon systems video — capture, instrumentation imagery, and review.",
        },
        {
          name: "Military Video Production",
          level: 4,
          evidence:
            "Primary role across a 16-year military career: video production and broadcasting.",
        },
        {
          name: "Broadcast Engineering",
          level: 3,
          evidence:
            "Operated broadcast production for military video over a 16-year career.",
        },
        {
          name: "Telemetry & Instrumentation Capture",
          level: 3,
          evidence:
            "Weapon systems video involves capturing and presenting instrumentation and telemetry imagery.",
        },
      ],
    },
  ],
  certifications: [
    { abbr: "A+", name: "CompTIA A+", issuer: "CompTIA" },
    { abbr: "Network+", name: "CompTIA Network+", issuer: "CompTIA" },
    { abbr: "Security+", name: "CompTIA Security+", issuer: "CompTIA" },
    { abbr: "Linux+", name: "CompTIA Linux+", issuer: "CompTIA" },
    { abbr: "MCSA", name: "Microsoft Certified Solutions Associate", issuer: "Microsoft" },
    { abbr: "SuSE CLA", name: "SuSE Certified Linux Administrator", issuer: "SuSE" },
  ],
  coreSkills: [
    "Software Configuration Management",
    "DOD Software Delivery",
    "Release Management",
    "Software Team Leadership",
    "Full-Stack Engineering",
    "System Architecture",
    "AI / LLM Integration",
    "Linux Administration",
    "Windows Server",
    "Compliance & CMMC",
    "Weapon Systems Video",
    "Broadcast Production",
  ],
  education: [
    {
      degree: "B.S.",
      field: "Computer Programming Technologies",
      institution: "Southwestern College",
    },
  ],
  recognition: [],
};

export const TEAM: TeamMember[] = [james, travis, greg, chris];

/** A teammate who is joining but whose dossier is not yet filled in. */
export interface IncomingMember {
  id: string;
  name: string;
  role?: string;
}

export const INCOMING: IncomingMember[] = [
  { id: "chris-grauel", name: "Chris Grauel" },
];

/** Average proficiency level across a member's capabilities (1 decimal). */
export function memberAverage(member: TeamMember): number {
  const caps = member.domains.flatMap((d) => d.capabilities);
  if (caps.length === 0) return 0;
  const sum = caps.reduce((acc, c) => acc + c.level, 0);
  return Math.round((sum / caps.length) * 10) / 10;
}

/** Total number of rated capabilities for a member. */
export function memberCapabilityCount(member: TeamMember): number {
  return member.domains.reduce((acc, d) => acc + d.capabilities.length, 0);
}
