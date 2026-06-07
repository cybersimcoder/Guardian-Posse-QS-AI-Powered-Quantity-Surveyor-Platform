/**
 * Energration Team — Capability Matrix data model.
 *
 * Single source of truth for the team page. Designed to scale: add members to
 * TEAM and the matrix, roster, and per-member dossier all render from here.
 *
 * Proficiency is a documented, evidence-backed self-assessment drawn from each
 * member's verifiable career record — not a certification or a third-party
 * rating. Every capability carries the evidence it is grounded in.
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
  /** Short, verifiable basis for the rating, paraphrased from the record. */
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
  location: string;
  clearance?: string;
  yearsManagement?: number;
  yearsMilitary?: number;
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

export const TEAM: TeamMember[] = [travis];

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
