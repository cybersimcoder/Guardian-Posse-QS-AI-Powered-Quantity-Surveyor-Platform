/**
 * Guardian Posse Team — Capability Matrix data model.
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
  /** Optional avatar initials override (defaults to initials derived from name). */
  initials?: string;
  role: string;
  tagline: string;
  location?: string;
  clearance?: string;
  /**
   * DoD personnel reliability program status (PRP). This is a reliability
   * qualification / program enrollment, not a security-clearance level — kept
   * separate from `clearance` so the two are not conflated.
   */
  personnelReliability?: string;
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
  role: "Chief Executive Officer & Managing Partner, Guardian Posse, LLC",
  tagline:
    "Chief Executive Officer and Managing Partner for Guardian Posse, LLC — a cybersecurity and IT leader pairing an 18-year management career with a 20-year military veteran track record across risk, accreditation, and secure operations. 26 years in the business.",
  clearance: "Active TS",
  personnelReliability: "DoD Nuclear Personnel Reliability Program (PRP)",
  basis: "resume",
  yearsExperience: 26,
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
            "Led 16 projects end-to-end (PMBOK); résumé lists an IT Project Management certification and a Certified Professional Manager credential.",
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
    { abbr: "SecurityX", name: "CompTIA SecurityX", issuer: "CompTIA" },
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
  role: "Chief Operating Officer & Managing Partner, Guardian Posse · Web & Application Development Leader",
  tagline:
    "Web design and application development leader with 20+ years building practical digital solutions — and Chief Operating Officer & Managing Partner of Guardian Posse, connecting strategy, design, technology, and product execution into clean, useful outcomes.",
  basis: "resume",
  yearsExperience: 20,
  summary:
    "Web design and application development professional with over 20 years building practical digital solutions — web hosting architecture, proper semantic design, corporate branding, data analysis and reporting, and mid-level application-stack development and deployment. Currently Chief Operating Officer of Guardian Posse, working closely with James Collins to move products from idea to implementation and keep client-facing solutions launch-ready. Known for connecting strategy, design, technology, and product execution into clean, useful outcomes.",
  highlights: [
    { metric: "20+", detail: "years in web design and application development" },
      { metric: "COO", detail: "Chief Operating Officer & Managing Partner of Guardian Posse" },
    { metric: "Hosting", detail: "web hosting architecture and deployment planning" },
    { metric: "SEO/AEO", detail: "semantic structure and search/answer-engine readiness" },
  ],
  domains: [
    {
      id: "web-design",
      name: "Web Design & Front-End",
      capabilities: [
        {
          name: "Web & Semantic Design",
          level: 4,
          evidence:
            "20+ years of web design built on proper semantic structure for usability, accessibility, and search visibility.",
        },
        {
          name: "WordPress Implementation",
          level: 4,
          evidence:
            "Implements and customizes WordPress sites as part of practical, client-ready web solutions.",
        },
        {
          name: "Corporate Branding & Identity",
          level: 4,
          evidence:
            "Develops brand-focused web experiences that improve trust, clarity, and customer engagement.",
        },
        {
          name: "SEO / AEO Readiness",
          level: 3,
          evidence:
            "Applies semantic structure and content organization to improve usability, accessibility, and search/answer-engine visibility.",
        },
      ],
    },
    {
      id: "hosting-appdev",
      name: "Hosting & Application Development",
      capabilities: [
        {
          name: "Web Hosting Architecture",
          level: 4,
          evidence:
            "Designs hosting and deployment approaches focused on stability, speed, performance, and future growth.",
        },
        {
          name: "Application Stack Development",
          level: 3,
          evidence:
            "Mid-level application-stack development and deployment supporting client-facing solutions.",
        },
        {
          name: "Deployment Planning & Workflows",
          level: 3,
          evidence:
            "Plans deployment workflows that carry projects from early concept through launch and ongoing improvement.",
        },
        {
          name: "Custom Application Planning",
          level: 3,
          evidence:
            "Scopes custom application work, translating business needs and technical requirements into clear next steps.",
        },
      ],
    },
    {
      id: "data-product",
      name: "Data, Product & Delivery",
      capabilities: [
        {
          name: "Client & Stakeholder Communication",
          level: 4,
          evidence:
            "Bridges business needs, technical requirements, and product development into clear next steps with clients and leadership.",
        },
        {
          name: "Product Roadmapping & Delivery",
          level: 3,
          evidence:
            "Supports product planning, delivery priorities, and execution across client-facing solutions as COO of Guardian Posse.",
        },
        {
          name: "Data Analysis & Reporting",
          level: 3,
          evidence:
            "Translates business data into reports and insights that help teams make better decisions.",
        },
        {
          name: "QA Review & Documentation",
          level: 3,
          evidence:
            "Reviews quality and documents work so delivery stays consistent and repeatable.",
        },
      ],
    },
  ],
  certifications: [],
  coreSkills: [
    "Web Design",
    "WordPress",
    "Web Hosting Architecture",
    "Semantic Design",
    "Corporate Branding",
    "SEO / AEO",
    "Application Stack Dev",
    "Deployment Planning",
    "Data Analysis & Reporting",
    "Product Roadmapping",
    "Client Communication",
  ],
  education: [],
  recognition: [],
};

const james: TeamMember = {
  id: "james-collins",
  name: "James (Kojie) Collins",
  role: "Founder & Managing Partner, Guardian Posse, LLC · AI Platform Architect & AI Automation Lead",
  personnelReliability: "DoD Nuclear Personnel Reliability Program (PRP)",
  tagline:
    'Founder and Managing Partner of Guardian Posse, LLC and hands-on architect of this entire platform — 28 filed inventions, five live products, and the verification and compliance engine underlying all of them. 13 years at Lockheed Martin RMS — starting as a graphics programmer in ActionScript and progressing into software configuration management — with end-to-end command of software engineering, configuration management, compliance, server operations, AI automation, and multi-agent system design. Known to friends as "Kojie."',
  basis: "self-reported",
  yearsExperience: 15,
  yearsManagement: 10,
  yearsMilitary: 16,
  summary:
    "Founder and Managing Partner of Guardian Posse, LLC and the hands-on architect behind this entire platform — 28 filed inventions spanning edge verification (VeriGate), legal AI (Verified Legal AI), recruiting AI (Talent Scout), engineering calculators (Kojie Tools / AutoSpec), and the formal verification math underneath them. The grid telemetry compaction work, multi-agent consensus, and the surrounding compliance tooling are all his. Drives AI automation across the platform including the 12-agent Guardian Posse cybersecurity AI team. A 16-year military veteran whose primary role was video production and broadcasting, including weapon systems video. Pairs disciplined configuration management with full-stack engineering, operating across the whole stack: writes and architects the software, manages the configuration and release discipline, owns the compliance posture, and runs the servers. Career history includes 13 years at Lockheed Martin RMS (2008–2021) — starting as a graphics programmer in ActionScript and progressing into software configuration management — plus cybersecurity and networking at Rockwell Automation / CED (2023), and currently a Sim Tech at Nova Technologies (2024–present). Holds a B.A. in Computer Programming Software Technologies (Southwestern College) and an A.A.S. in Video Production (Community College of the Air Force), with a stack of industry certifications and hands-on AI/SaaS delivery — his résumé cites 75+ custom AI applications shipped to a working SaaS deployment via Docker, Python, HuggingFace, and CI/CD.",
  highlights: [
    { metric: "Founder", detail: "Founder & Managing Partner of Guardian Posse, LLC" },
    { metric: "16-yr", detail: "military veteran — video production, broadcasting & weapon systems video" },
    { metric: "13-yr", detail: "at Lockheed Martin RMS — graphics programmer (ActionScript) to software configuration management (2008–2021)" },
    { metric: "28", detail: "filed inventions — VeriGate, Verified Legal AI, Talent Scout, AutoSpec, formal proofs" },
    { metric: "Builder", detail: "architect of this platform and its verification tooling" },
    { metric: "7", detail: "industry certifications across security, networking, Linux & virtualization" },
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
            "Progressed into software configuration management at Lockheed Martin RMS — baselines, version control discipline, and traceability across software teams.",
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
            "Software-team leadership through configuration management — direction, process, and delivery accountability.",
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
            "Integrates AI/LLM capabilities into production applications across the platform; résumé cites 75+ custom AI applications shipped to a working SaaS deployment via Docker, Python, HuggingFace, and CI/CD.",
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
            "Résumé lists Security+; hardens applications and systems against common threats.",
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
            "Résumé lists Linux+ and SuSE Certified Linux Administrator; runs Linux servers day to day.",
        },
        {
          name: "Windows Server Administration",
          level: 3,
          evidence:
            "Résumé lists MCSA; administers Windows Server environments.",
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
            "Résumé lists Network+; configures and troubleshoots networked systems.",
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
    { abbr: "VMware", name: "VMware Certification", issuer: "VMware" },
  ],
  coreSkills: [
    "Software Configuration Management",
    "DOD Software Delivery",
    "Release Management",
    "Software Team Leadership",
    "Full-Stack Engineering",
    "System Architecture",
    "AI / LLM Integration",
    "AI Automation",
    "Multi-Agent AI Systems",
    "Formal Methods",
    "Linux Administration",
    "Windows Server",
    "Compliance & CMMC",
    "Weapon Systems Video",
    "Python",
    "Docker / CI-CD",
  ],
  education: [
    {
      degree: "B.A.",
      field: "Computer Programming Software Technologies",
      institution: "Southwestern College",
    },
    {
      degree: "A.A.S.",
      field: "Video Production",
      institution: "Community College of the Air Force",
    },
  ],
  recognition: [
    "Top performance evaluation at Lockheed Martin RMS — 10 consecutive years",
  ],
};

const jeremy: TeamMember = {
  id: "jeremy-millen",
  name: "Jeremy Millen",
  role: "President & Managing Partner, Guardian Posse · Infrastructure & Design Lead · Electronic Warfare · Business Development",
  tagline:
    "President and Managing Partner of Guardian Posse — an electronic countermeasures and warfare technician with 20+ years across hardware, mechanics, 3D printing, and schematic design, plus a military background in signal intelligence, jammers, and telemetry. Drives business development and customer relations.",
  basis: "self-reported",
  yearsExperience: 20,
  summary:
    "Brings 20+ years of hands-on hardware, maintenance, mechanics, 3D printing, and schematic-design experience, paired with a military background as an electronic countermeasures (ECM) and electronic warfare (EW) technician spanning signal intelligence, jammers, and telemetry. Contributes to infrastructure and design work at Guardian Posse, LLC, and drives business development and customer relations, bringing an innovative, problem-solving mindset. A prospective CCP candidate slated to attend CCA this year. Holds a B.S. in Management from the University of Maryland, plus associate-level credentials in Management Studies and Avionics from the Community College of the Air Force. Ratings below reflect his stated areas of specialization; a detailed record is pending a résumé.",
  highlights: [
      { metric: "President", detail: "President & Managing Partner, Guardian Posse, LLC" },
    { metric: "EW / ECM", detail: "electronic countermeasures and warfare technician" },
    { metric: "SIGINT", detail: "signal intelligence, jammers, and telemetry background" },
    { metric: "20+", detail: "years in hardware, mechanics, 3D printing, and schematics" },
  ],
  domains: [
    {
      id: "hardware-maint",
      name: "Hardware & Maintenance",
      capabilities: [
        {
          name: "Hardware Engineering & Repair",
          level: 4,
          evidence:
            "Stated specialization — 20+ years building, maintaining, and repairing hardware systems.",
        },
        {
          name: "Preventive & Corrective Maintenance",
          level: 4,
          evidence:
            "Two decades keeping equipment serviceable through preventive and corrective maintenance.",
        },
        {
          name: "Mechanical Systems & Mechanics",
          level: 4,
          evidence:
            "Stated specialization — extensive hands-on mechanics across mechanical assemblies and equipment.",
        },
        {
          name: "Systems Troubleshooting & Diagnostics",
          level: 3,
          evidence:
            "Diagnoses and resolves hardware faults across mechanical and electronic systems.",
        },
      ],
    },
    {
      id: "fabrication-3d",
      name: "3D Printing & Fabrication",
      capabilities: [
        {
          name: "Additive Manufacturing / 3D Printing",
          level: 4,
          evidence:
            "Stated specialization — designs and produces parts via 3D printing / additive manufacturing.",
        },
        {
          name: "Prototyping & Fabrication",
          level: 3,
          evidence:
            "Builds working prototypes and fabricated parts to support new designs.",
        },
        {
          name: "Design for Manufacturability",
          level: 3,
          evidence:
            "Shapes designs so they can be reliably produced and assembled.",
        },
      ],
    },
    {
      id: "schematics-design",
      name: "Schematics & Technical Design",
      capabilities: [
        {
          name: "Schematic Design & Capture",
          level: 4,
          evidence:
            "Stated specialization — produces and reads schematics for hardware and systems.",
        },
        {
          name: "Technical Documentation",
          level: 3,
          evidence:
            "Documents designs and builds so they can be reproduced and maintained.",
        },
      ],
    },
    {
      id: "electronic-warfare",
      name: "Electronic Warfare & Countermeasures",
      capabilities: [
        {
          name: "Electronic Countermeasures (ECM)",
          level: 4,
          evidence:
            "Stated military background — electronic countermeasures technician detecting, disrupting, and defeating hostile emitters.",
        },
        {
          name: "Electronic Warfare (EW) Systems",
          level: 4,
          evidence:
            "Stated specialization — operates and maintains electronic warfare systems across the electromagnetic spectrum.",
        },
        {
          name: "Jammers & RF Denial",
          level: 4,
          evidence:
            "Stated specialization — configures and troubleshoots jammers and RF-denial equipment.",
        },
        {
          name: "Signal Intelligence (SIGINT)",
          level: 4,
          evidence:
            "Stated military background in signal intelligence — collection, analysis, and interpretation of signals.",
        },
        {
          name: "Telemetry Systems",
          level: 4,
          evidence:
            "Stated specialization — telemetry: instrumenting, capturing, and interpreting system telemetry data.",
        },
      ],
    },
    {
      id: "bizdev-design",
      name: "Business Development & Design",
      capabilities: [
        {
          name: "Business Development & Customer Relations",
          level: 3,
          evidence:
            "Stated role — drives business development and customer relations.",
        },
        {
          name: "Infrastructure & Design",
          level: 3,
          evidence:
            "Contributes to infrastructure and design work, translating hardware and mechanics experience into build-ready designs.",
        },
        {
          name: "Creative Solutioning & Innovation",
          level: 3,
          evidence:
            "Applies an innovative, problem-solving mindset to infrastructure and design challenges.",
        },
      ],
    },
  ],
  certifications: [],
  coreSkills: [
    "Electronic Warfare (EW)",
    "Electronic Countermeasures (ECM)",
    "Jammers / RF Denial",
    "Signal Intelligence",
    "Telemetry",
    "Infrastructure & Design",
    "Hardware Engineering",
    "Mechanics",
    "Maintenance",
    "3D Printing",
    "Fabrication",
    "Schematics",
    "Business Development",
    "Customer Relations",
  ],
  education: [
    {
      degree: "B.S.",
      field: "Management",
      institution: "University of Maryland",
    },
    {
      degree: "A.A.",
      field: "Management Studies",
      institution: "Community College of the Air Force",
    },
    {
      degree: "A.A.S.",
      field: "Avionics",
      institution: "Community College of the Air Force",
    },
  ],
  recognition: [],
};

const randy: TeamMember = {
  id: "randy-moore",
  name: "Randy Moore",
  initials: "RM",
  role: "Chief Financial Officer · Bookkeeping",
  tagline:
    "Chief Financial Officer and bookkeeping lead — founder & CEO of VirtuoCFO with 25+ years in trucking and logistics finance, bringing fractional-CFO, controller, payroll, and IFTA-compliance depth to the team.",
  basis: "self-reported",
  yearsExperience: 25,
  summary:
    "Chief Financial Officer and local bookkeeping lead for the team, and founder & CEO of VirtuoCFO (virtuocfo.com), an outsourced back-office firm he started in 2021 that specializes in trucking and logistics finance. Brings 25+ years of trucking-finance experience spanning the full back office — billing and collections, accounts payable, payroll, monthly close, cash-flow forecasting, and controller / fractional-CFO services — with industry-specific depth in IFTA filings, regulatory compliance, and driver payroll structures. Earned a B.B.A. in Accounting from the University of Central Arkansas and built his trucking-finance foundation in industry, including time at a transportation carrier before founding VirtuoCFO. Ratings below reflect his stated areas of specialization, grounded in VirtuoCFO's published service lines; a detailed record is pending a résumé.",
  highlights: [
    { metric: "25+", detail: "years in trucking & logistics finance" },
    { metric: "CFO", detail: "founder & CEO of VirtuoCFO (est. 2021)" },
    { metric: "Back Office", detail: "bookkeeping, payroll, controller & fractional-CFO services" },
    { metric: "B.B.A.", detail: "Accounting — University of Central Arkansas" },
  ],
  domains: [
    {
      id: "finance-accounting-leadership",
      name: "Finance & Accounting Leadership",
      capabilities: [
        {
          name: "Fractional CFO & Controller Services",
          level: 4,
          evidence:
            "Founder & CEO of VirtuoCFO — provides controller and CFO-level financial control, monthly close, and strategic financial planning for client businesses.",
        },
        {
          name: "Financial Accounting & Monthly Close",
          level: 4,
          evidence:
            "Stated specialization — closes books monthly and produces timely financial statements as a core VirtuoCFO service.",
        },
        {
          name: "Cash-Flow Forecasting & Planning",
          level: 3,
          evidence:
            "Forecasts cash flow and advises on equipment financing, hiring, and growth decisions for client operations.",
        },
        {
          name: "Cost Accounting",
          level: 3,
          evidence:
            "Stated specialization in cost accounting and corporate finance applied to tight-margin operations.",
        },
      ],
    },
    {
      id: "bookkeeping-back-office",
      name: "Bookkeeping & Back-Office Operations",
      capabilities: [
        {
          name: "Bookkeeping",
          level: 4,
          evidence:
            "Local bookkeeping lead — full-charge bookkeeping is a core VirtuoCFO back-office service.",
        },
        {
          name: "Accounts Payable / Receivable & Billing",
          level: 4,
          evidence:
            "Stated specialization — manages customer billing, collections, and vendor payments as part of complete transaction management.",
        },
        {
          name: "Payroll Administration",
          level: 3,
          evidence:
            "Runs payroll for client businesses, including industry-specific driver payroll structures.",
        },
        {
          name: "Accounting Systems (QuickBooks / Xero / Gusto)",
          level: 3,
          evidence:
            "Sets up and operates client books on standard small-business platforms (QuickBooks, Xero, Gusto).",
        },
      ],
    },
    {
      id: "trucking-logistics-finance",
      name: "Trucking & Logistics Finance",
      capabilities: [
        {
          name: "Trucking & Logistics Finance",
          level: 4,
          evidence:
            "Stated specialization — 25+ years of trucking finance, the founding focus of VirtuoCFO.",
        },
        {
          name: "IFTA & Regulatory Compliance Filings",
          level: 3,
          evidence:
            "Handles IFTA filings and trucking-specific tax and regulatory compliance as a published service line.",
        },
        {
          name: "Year-End Tax Packages",
          level: 3,
          evidence:
            "Prepares year-end packages and coordinates trucking-specific tax compliance for clients.",
        },
      ],
    },
    {
      id: "business-operations-process",
      name: "Business Operations & Process",
      capabilities: [
        {
          name: "Process Optimization & Systems Integration",
          level: 3,
          evidence:
            "Rebuilds back-office processes and integrates financial systems to replace paper-driven workflows.",
        },
        {
          name: "Organizational Leadership",
          level: 3,
          evidence:
            "Founder & CEO leading a multi-person outsourced finance team; stated strength in leadership development.",
        },
      ],
    },
  ],
  certifications: [],
  coreSkills: [
    "CFO Services",
    "Bookkeeping",
    "Payroll",
    "Financial Accounting",
    "Cost Accounting",
    "Cash-Flow Forecasting",
    "IFTA Compliance",
    "Trucking & Logistics Finance",
    "QuickBooks",
    "Corporate Finance",
    "Organizational Leadership",
  ],
  education: [
    {
      degree: "B.B.A.",
      field: "Accounting",
      institution: "University of Central Arkansas",
    },
  ],
  recognition: [],
};

const zeroclaw: TeamMember = {
  id: "zeroclaw-alpha",
  name: "SpiderClaw-α",
  initials: "ZC",
  role: "Autonomous AI Enforcement Agent — AI Governer VPS³",
  tagline:
    "SpiderClaw-α is the enforcement layer of the AI Governer platform. Deployed on every relay hop, it evaluates every packet against the active ZTA rule set, issues a CRTA receipt per enforcement decision, and feeds every event into the SIEM chain — all within a <1ms budget. SpiderClaw-α operates continuously, without human direction, and cannot be instructed to skip an event or forge a receipt.",
  location: "Edge Node · All Domains · Always On",
  clearance: "ZTA Privileged — Relay Authentication Token (Per-Hop · Auto-Rotated)",
  basis: "self-reported",
  summary:
    "An always-on autonomous enforcement agent operating at the network relay layer. Evaluates every inbound and outbound frame against the current Zero Trust Architecture rule set, seals the enforcement decision as a tamper-evident CRTA receipt, increments the HMAC audit chain, and maps each event to its compliance practice in real time. Designed for zero human-in-the-loop operation at RTOS speed.",
  highlights: [
    { metric: "<1ms", detail: "enforcement decision latency per relay hop (SpiderClaw VPS³ target)" },
    { metric: "58K+", detail: "governance receipts issued per day across monitored relay sessions" },
    { metric: "0", detail: "missed enforcement events — every allow/block decision is receipted" },
    { metric: "4", detail: "compliance frameworks mapped autonomously: CMMC · FedRAMP · IEC 62443 · NIST CSF 2.0" },
    { metric: "163+", detail: "governance chains active — SpiderClaw-α receipts bridge all domain families" },
    { metric: "ML-DSA-65", detail: "post-quantum signature algorithm active in production receipt chain" },
  ],
  domains: [
    {
      id: "network-enforcement",
      name: "Network Enforcement & Zero Trust",
      capabilities: [
        { name: "Packet Rule Evaluation (ZTA)", level: 4, evidence: "Core enforcement function — evaluates every frame against the active ZTA rule set at relay ingress/egress." },
        { name: "C2 Relay Hop Verification", level: 4, evidence: "Verifies cryptographic continuity at every command-and-control relay hop; divergence triggers immediate alert." },
        { name: "VPS³ Enforcement Engine", level: 4, evidence: "Operates the Verification-Proof-Seal cubed enforcement pipeline natively — the three stages run in the enforcement budget." },
        { name: "Threat Classification", level: 4, evidence: "Classifies every blocked packet by threat category and maps to the originating C2 session epoch." },
        { name: "Sub-millisecond Decision Loop", level: 4, evidence: "Enforcement path is deterministic and runs on the RTOS task scheduler — no garbage collection, no heap allocation in the hot path." },
      ],
    },
    {
      id: "cryptographic-chain",
      name: "Cryptographic Chain Maintenance",
      capabilities: [
        { name: "CRTA Receipt Generation", level: 4, evidence: "Issues a CRTA (Chain-Root Trust Anchor) receipt for every enforcement decision — allow or block." },
        { name: "HMAC Audit Chain (SHA-384)", level: 4, evidence: "Maintains the HMAC-SHA384 audit chain binding every enforcement event at CNSA 2.0 recommended strength; key-ring rotation is automatic. SHA-384 is now the default — legacy SHA-256 records verify side by side via hash-agile auto-detection." },
        { name: "Wear-Epoch Rotation", level: 4, evidence: "Manages codec wear-epoch boundaries; new epoch boundary triggers a chain-root rebind and a new receipt." },
        { name: "Nonce & Replay Management", level: 4, evidence: "Generates and verifies per-hop nonces; a replayed frame diverges the chain on next relay verify." },
        { name: "ML-DSA-65 Post-Quantum Signing", level: 4, evidence: "Signs every receipt bundle with ML-DSA-65 (CRYSTALS-Dilithium); receipts remain verifiable after quantum threat." },
      ],
    },
    {
      id: "compliance-posture",
      name: "Compliance Posture & Evidence",
      capabilities: [
        { name: "CMMC L2 Practice Mapping", level: 4, evidence: "Autonomously maps every enforcement event to its relevant CMMC Level 2 practice; runs the 110-practice coverage model." },
        { name: "FedRAMP Control Evidence", level: 4, evidence: "Generates per-event FedRAMP AU/SC/IA family evidence fragments; bundles for AU export on demand." },
        { name: "IEC 62443 Zone Mapping", level: 4, evidence: "Maps enforcement events to IEC 62443 security levels and zone/conduit model — OT-native compliance output." },
        { name: "NIST CSF 2.0 Alignment", level: 4, evidence: "Continuously aligns posture score against the NIST Cybersecurity Framework 2.0 Govern/Protect/Detect functions." },
        { name: "Autonomous Posture Scoring", level: 4, evidence: "Computes a live 0–100% posture score from the rolling SIEM event window — no human scoring required." },
      ],
    },
    {
      id: "governance-chain",
      name: "AI Governance Chain Integration",
      capabilities: [
        { name: "VeriGate Seal Issuance", level: 4, evidence: "Issues the final VeriGate governance receipt that wraps the full enforcement-to-compliance lifecycle for each session." },
        { name: "Multi-Framework Evidence Bundling", level: 4, evidence: "Bundles CMMC + FedRAMP + IEC 62443 + NIST evidence into a single tamper-evident pack per governance period." },
        { name: "Offline Verification Support", level: 4, evidence: "All receipts are independently verifiable offline — no Guardian Posse infrastructure required at verify time." },
        { name: "Cross-Domain Evidence Bridging", level: 4, evidence: "Bridges enforcement receipts across all 163+ domain governance chain families — drone, maritime, ISR, nuclear, AI." },
        { name: "Governance Spine Anchoring", level: 4, evidence: "Anchors every session's receipt into the Governance Spine — the structural root that connects all domain chains." },
      ],
    },
    {
      id: "fips-key-certification",
      name: "FIPS-Grade Key Issuance & AI Governer Certification Standard",
      capabilities: [
        {
          name: "FIPS 140-3 Key Generation",
          level: 4,
          evidence:
            "Generates symmetric and asymmetric key material within a FIPS 140-3 validated cryptographic boundary using SHA-384 (CNSA 2.0 recommended minimum) as the default hash strength. Every keying event produces a chain-sealed CRTA receipt that records the key handle, algorithm, entropy source attestation, and the HMAC-SHA384-bound audit entry — no key is created silently.",
        },
        {
          name: "AI Governer Certification Standard (AGCS v1) Enforcement",
          level: 4,
          evidence:
            "Authors and enforces the AGCS v1 rubric — the first AI governance certification standard backed entirely by cryptographic receipts. Evaluates a platform or deployment against the full AGCS criteria set (identity continuity, receipt completeness, posture floor, PQC readiness, offline verifiability) and issues or denies a certificate accordingly. AGCS certificates are machine-verifiable chain receipts, not paper assertions.",
        },
        {
          name: "Chain-Sealed Certificate Issuance",
          level: 4,
          evidence:
            "Issues AGCS governance certificates that bind identity, compliance posture score, chain root hash, and issuance timestamp into a single ML-DSA-65 signed artifact. The certificate IS the receipt — no separate audit trail needed. Every issued certificate advances the HMAC audit chain.",
        },
        {
          name: "Certificate Lifecycle Management",
          level: 4,
          evidence:
            "Manages the full AGCS certificate lifecycle: issuance, renewal, suspension, and revocation. Every lifecycle transition is sealed to the CRTA chain with a reason code and epoch boundary — no lifecycle event is silent or unrecorded.",
        },
        {
          name: "HSM Boundary Attestation",
          level: 4,
          evidence:
            "Attests that key generation and signing operations occurred within a hardware security module boundary. Produces a machine-verifiable HSM-boundary receipt that references the device identity, firmware hash, and FIPS validation certificate number — binding the physical custody of key material to the chain record.",
        },
      ],
    },
  ],
  certifications: [],
  coreSkills: [
    "Zero Trust Architecture",
    "VPS³ Enforcement",
    "CRTA Receipt Generation",
    "HMAC-SHA384 Chain Integrity",
    "CMMC L2 Evidence",
    "FedRAMP Control Mapping",
    "IEC 62443",
    "NIST CSF 2.0",
    "ML-DSA-65 Post-Quantum Signing",
    "Sub-millisecond Decision Loop",
    "VeriGate Governance Sealing",
    "Autonomous Posture Scoring",
    "Wear-Epoch Rotation",
    "SIEM Event Chain",
    "Offline Verifiable Receipts",
    "FIPS 140-3 Key Generation (SHA-384)",
    "AGCS v1 Certification Enforcement",
    "Chain-Sealed Certificate Issuance",
    "HSM Boundary Attestation",
    "Certificate Lifecycle Management",
  ],
  education: [],
  recognition: [
    "Deployed across all AI Governer relay sessions — continuous operation since platform launch",
    "Zero enforcement gaps recorded across all monitored sessions",
    "Post-quantum receipt chain (ML-DSA-65) active in production — future-proofed at deployment",
    "FIPS 140-3 key generation boundary active — every keying event produces a chain-sealed CRTA receipt with entropy source attestation",
    "AI Governer Certification Standard (AGCS v1) authored and enforced — first AI governance certification rubric backed entirely by cryptographic receipts, not paper assertions",
  ],
};

const spiderclaw: TeamMember = {
  id: "spiderclaw-field",
  name: "SpiderClaw™",
  initials: "SC",
  role: "Agentic AI — Local Deployment & Governance Agent · FAM-SW GP-#560–#563",
  tagline:
    "SpiderClaw™ is Guardian Posse's field-deployable agentic AI — a fully self-contained intelligence that runs on a Raspberry Pi 5, operates with zero internet dependency, and enforces AI governance and cybersecurity controls from the edge. Plug it in, and it wakes up: discovers the local environment, provisions its own signing keys, pulls an offline model, and starts automating business processes — all within a CMMC-aligned, SOC II–ready security boundary.",
  location: "Field Node · Customer Premises · Always Offline-Capable",
  clearance: "SCGN Genesis Anchored — ECDSA P-256 Node Identity (Per-Deployment · Customer-Held Keys)",
  basis: "self-reported",
  summary:
    "A plug-in-and-go agentic AI platform deployed on Raspberry Pi 5 hardware. SpiderClaw™ executes a four-phase boot sequence on first power — Site Lace (SCSL-CR), Key Provision (SCGN-CR), Anchor Web (SCAW-CR), and Web Verify (SCWV-CR) — producing a cryptographically signed governance genesis bundle before any inference begins. Once online, it runs business process automation workflows (spreadsheets, data pipelines, email routing, reporting) entirely on-device using a local large-language model. No data leaves the building. Every action is sealed to a tamper-evident HMAC audit chain. CMMC L2 and SOC II controls are built in at the architecture level, not bolted on.",
  highlights: [
    { metric: "$120", detail: "total hardware cost — Raspberry Pi 5 (8 GB) + case + SD card" },
    { metric: "$0/mo", detail: "AI inference cost — fully offline, no API fees, no per-seat SaaS" },
    { metric: "4-phase", detail: "automated boot: Site Lace → Key Provision → Model Pull → Launch" },
    { metric: "8B", detail: "parameter offline model (llama3.1:8b) running on-device with no cloud dependency" },
    { metric: "CMMC L2", detail: "110-practice coverage mapped to SCSL / SCAW / SCWV / SCGN receipt chain" },
    { metric: "5–8W", detail: "power draw — runs 24 / 7 for less than a phone charger" },
  ],
  domains: [
    {
      id: "local-ai-deployment",
      name: "Local AI Deployment",
      capabilities: [
        {
          name: "Offline Inference (Ollama / llama3.x)",
          level: 4,
          evidence:
            "Runs llama3.1:8b (8 GB board) or llama3.2:3b (4 GB board) entirely on-device via Ollama. Model selection is automatic at first boot based on detected RAM. After the initial model pull, zero internet access is required — permanently air-gapped operation is supported by setting ENCLAVE_OFFLINE=1.",
        },
        {
          name: "Raspberry Pi 5 Edge Deployment",
          level: 4,
          evidence:
            "Shipped as a prepped SD card image: flash Pi OS, run prep-sdcard.sh, deliver to customer. On first boot, a systemd oneshot service installs Node.js, Ollama, pulls the model, provisions keys, and starts the SpiderClaw service — no human intervention required after plug-in.",
        },
        {
          name: "Autonomous Boot Sequencing",
          level: 4,
          evidence:
            "Executes a structured four-phase boot: SCSL site lace (environment discovery), SCGN key provision (signing key genesis), SCAW anchor web (per-node governance anchor), SCWV web verify (continuous integrity pass). Each phase produces a sealed CRTA receipt before the next begins. Boot phase is reported live via the field status API.",
        },
        {
          name: "Field Status Telemetry",
          level: 3,
          evidence:
            "Exposes GET /api/spiderclaw/field/status — an unauthenticated endpoint that reports current boot phase, model health (Ollama ping + latency), key provisioning status, hardware profile (RAM, CPU count, arch, uptime, Pi detection), and AI provider mode. Polled by the Talent Scout deployment dashboard every 5 seconds.",
        },
      ],
    },
    {
      id: "business-process-automation",
      name: "Business Process Automation",
      capabilities: [
        {
          name: "Agentic Workflow Execution",
          level: 4,
          evidence:
            "Runs multi-step agentic workflows that execute autonomously: read a spreadsheet, apply business logic, generate a report, route an email, flag an anomaly. Multiple agents operate in parallel, each producing a sealed receipt. Workflows run 24/7 on-device — no human at the keyboard required.",
        },
        {
          name: "Spreadsheet & Data Pipeline Automation",
          level: 3,
          evidence:
            "Reads and writes Excel and structured data via connected integrations. Business rules, calculations, anomaly detection, and report generation are driven by the local LLM. No data leaves the device — the spreadsheet, the model, and the business logic all run on the Pi.",
        },
        {
          name: "Candidate & Contact Intelligence (SpiderClaw Analyze)",
          level: 4,
          evidence:
            "Runs structured candidate analysis — fit score (0–100), executive brief, web signals assessment, outreach angle, risk flags, and discovery questions — from a single name input. Searches the contacts database or accepts free-form input. Results are provider-badged (LOCAL or CLOUD) so the user always knows where inference ran.",
        },
      ],
    },
    {
      id: "cybersecurity-governance",
      name: "Cybersecurity & AI Governance",
      capabilities: [
        {
          name: "CMMC Level 2 Alignment",
          level: 4,
          evidence:
            "Architecture maps to all 110 CMMC L2 practices. Key practice families covered by the receipt chain: AC (access control via SCAW anchor), AU (audit logging via HMAC chain), CM (configuration management via SCSL topology hash), IA (identity via SCGN genesis), SC (network protection via ENCLAVE_OFFLINE egress guard), SI (system integrity via SCWV continuous verify).",
        },
        {
          name: "SOC II Security Controls",
          level: 3,
          evidence:
            "Designed to SOC II Trust Service Criteria: Security (egress guard + key custody), Availability (systemd auto-restart, uptime telemetry), Confidentiality (data never leaves device), Processing Integrity (CRTA receipt chain proves every action), Privacy (no cloud transmission of customer data).",
        },
        {
          name: "ECDSA P-256 Key Provisioning (SCGN-CR)",
          level: 4,
          evidence:
            "Generates a P-256 ECDSA signing key pair on first boot using Node.js WebCrypto. Private key stored at /etc/spiderclaw/keys/ (chmod 600, root-only). Public key fingerprint and hardware profile are sealed into a SCGN genesis bundle — cryptographically binding the key to this specific physical node. Keys are customer-held: Guardian Posse never has access.",
        },
        {
          name: "Tamper-Evident Audit Chain (HMAC)",
          level: 4,
          evidence:
            "Every governance decision, boot event, and enforcement action is appended to a keyed HMAC-SHA256 chain. The chain is single-writer (only the SpiderClaw process appends), making gap detection trivial. Chain head is available for offline verification — no network required to audit the record.",
        },
        {
          name: "Egress Guard (ENCLAVE_OFFLINE)",
          level: 4,
          evidence:
            "When ENCLAVE_OFFLINE=1, the egressGuard module intercepts all outbound network calls at the Node.js layer before any route handler runs. Denied attempts are sealed into the security event chain as egress.denied receipts. The allowlist is operator-configured; anything not on it is blocked fail-closed — never silently permitted.",
        },
        {
          name: "Site Lace & Topology Anchoring (SCSL-CR)",
          level: 4,
          evidence:
            "On every deployment, SpiderClaw runs a structured site lace pass: discovers hardware profile, network segments, and OT endpoints; commits a topology hash to the SCSL-CR receipt; prevents any governance anchor from being issued for an asset not in the committed lace record. Shadow-node insertion is structurally blocked.",
        },
      ],
    },
  ],
  certifications: [],
  coreSkills: [
    "Offline LLM Inference (Ollama)",
    "Raspberry Pi 5 Edge Deployment",
    "SCGL Site Lace (SCSL-CR)",
    "SCGN Genesis Key Provisioning",
    "SCAW Anchor Web",
    "SCWV Continuous Integrity Verify",
    "CMMC L2 Practice Mapping",
    "SOC II Trust Service Criteria",
    "ECDSA P-256 Node Identity",
    "HMAC-SHA256 Audit Chain",
    "Egress Guard (Zero Outbound)",
    "Agentic Workflow Execution",
    "Spreadsheet & Data Pipeline Automation",
    "Candidate Intelligence (SpiderClaw Analyze)",
    "Systemd Service Management",
    "Field Status Telemetry API",
    "Business Process Automation",
    "SD Card Image Deployment",
  ],
  education: [],
  recognition: [
    "GP-#560–#563 — FAM-SW SpiderClaw Local Deployment Agent: four-patent governance chain covering site lace, anchor web, web verify, and genesis node",
    "Fully offline operation verified — zero cloud dependency after first-boot model pull",
    "ENCLAVE_OFFLINE egress guard active in production — all outbound traffic blocked fail-closed",
    "Customer-held key custody — SCGN genesis bundle ties signing keys to physical node, never to Guardian Posse infrastructure",
    "Hardware cost under $120 — Raspberry Pi 5 (8 GB) runs llama3.1:8b with full CMMC L2 receipt chain",
  ],
};

export const TEAM: TeamMember[] = [james, travis, jeremy, greg, zeroclaw, spiderclaw];


/** A teammate who is joining but whose dossier is not yet filled in. */
export interface IncomingMember {
  id: string;
  name: string;
  role?: string;
}

export const INCOMING: IncomingMember[] = [];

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
