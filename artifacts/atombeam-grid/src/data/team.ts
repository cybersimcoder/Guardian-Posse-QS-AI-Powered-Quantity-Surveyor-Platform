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

const arnold: TeamMember = {
  id: "arnold-whipple",
  name: "Arnold A. Whipple, Sr.",
  initials: "AW",
  role: "Chief Executive Officer",
  tagline:
    "Chief Executive Officer of Energration — 45+ years leading project management, project controls, and configuration management for DOE and commercial nuclear programs ranging to $3.4B per year, with deep EIA-748 earned-value and DOE O 413.3B expertise.",
  basis: "resume",
  clearance: "Active DOE Q Clearance",
  yearsExperience: 45,
  yearsManagement: 40,
  summary:
    "Over 45 years of experience across government and private industry specializing in project management, information technology, project controls applications, business management, and configuration management for engineering, construction, deactivation, and operations projects ranging to $3.4B per year. Has managed extensive Department of Energy (DOE) and commercial nuclear projects — design basis reconstitution, EIA-748-compliant earned value management system implementation, site baseline integration, and deactivation & demolition (D&D) — with significant expertise in DOE O 413.3B and NNSA project management requirements. Executive consultant to Energration LLC since 2018; previously led laboratory-wide project controls at Los Alamos National Laboratory (Triad National Security), directed planning and sitewide integration across DOE's $12B Portsmouth work scope (Fluor-BWXT), and served as President & CEO of Informatics Corporation, growing the 500+ employee firm from $250K to $44M in annual revenue. U.S. Marine Corps veteran.",
  highlights: [
    { metric: "CEO", detail: "Chief Executive Officer of Energration" },
    { metric: "45+", detail: "years in project management, project controls & configuration management" },
    { metric: "$3.4B", detail: "annual project portfolios across DOE & commercial nuclear" },
    { metric: "EIA-748", detail: "earned value management implementation & DOE O 413.3B expertise" },
  ],
  domains: [
    {
      id: "project-controls-evms",
      name: "Project Controls & Earned Value Management",
      capabilities: [
        {
          name: "EIA-748 EVMS Implementation",
          level: 4,
          evidence:
            "Implemented EIA-748-compliant earned value management systems across DOE projects and led EVMS reporting to DOE PPPO and EM headquarters.",
        },
        {
          name: "Cost, Schedule & Baseline Management",
          level: 4,
          evidence:
            "Directed cost, schedule, estimating, risk, and baseline management across multi-billion-dollar DOE portfolios, including rebaselining post contract true-up.",
        },
        {
          name: "DOE O 413.3B Project Management",
          level: 4,
          evidence:
            "Significant expertise in DOE O 413.3B and NNSA project management requirements for capital line items and nuclear weapons production.",
        },
        {
          name: "Integrated Scheduling",
          level: 4,
          evidence:
            "Built integrated lifecycle and master startup schedules using Primavera, PREMIS, and Project/2 across multiple nuclear sites.",
        },
      ],
    },
    {
      id: "nuclear-doe-programs",
      name: "Nuclear & DOE Program Leadership",
      capabilities: [
        {
          name: "Large-Program Management",
          level: 4,
          evidence:
            "Managed DOE and commercial nuclear projects ranging to $3.4B/year, including D&D, environmental remediation, and uranium management across DOE's $12B Portsmouth work scope.",
        },
        {
          name: "Deactivation & Demolition (D&D)",
          level: 4,
          evidence:
            "Served as Project Manager for a $120M DOE Portsmouth ARRA portfolio (cooling tower, switchyard, and building D&D) delivered on schedule and under budget.",
        },
        {
          name: "Contract Transition & Proposal Development",
          level: 4,
          evidence:
            "Led contract true-up and project control system design for the $2.1B Newport News Nuclear-BWXT LANL transition and submitted a $1.5B option-period cost proposal on schedule.",
        },
        {
          name: "Operational Readiness Reviews",
          level: 3,
          evidence:
            "Conducted operational readiness reviews and authorization-basis assessments for DOE tank retrieval and nuclear projects.",
        },
      ],
    },
    {
      id: "config-mgmt-engineering",
      name: "Configuration Management & Engineering Assessment",
      capabilities: [
        {
          name: "Configuration Management",
          level: 4,
          evidence:
            "Led configuration management and design-basis reconstitution efforts at nuclear plants including Davis-Besse, Ginna, and Bellefonte.",
        },
        {
          name: "Design Basis Reconstitution",
          level: 4,
          evidence:
            "Managed design basis reconstitution and facility change request reduction, cutting outstanding FCRs by 70% at a nuclear plant.",
        },
        {
          name: "Independent Technical Review",
          level: 3,
          evidence:
            "Performed independent technical reviews of nuclear plant systems, including an $880M insurance-claim review of piping replacement for a major law firm.",
        },
      ],
    },
    {
      id: "executive-business",
      name: "Business & Executive Leadership",
      capabilities: [
        {
          name: "Company Leadership & P&L",
          level: 4,
          evidence:
            "As President & CEO of Informatics Corporation, grew the firm from $250K to $44M in annual revenue across a 500+ employee, multi-office company.",
        },
        {
          name: "Organizational Scaling",
          level: 4,
          evidence:
            "Scaled the LANL project controls organization from 125 to over 300 staff as Project Controls Group Manager for Triad National Security.",
        },
        {
          name: "Government Contract Operations",
          level: 4,
          evidence:
            "Oversaw DOE and Department of Homeland Security prime-contract operations and project management reviews as Sr. Vice President at Innovations Group.",
        },
      ],
    },
  ],
  certifications: [],
  coreSkills: [
    "Earned Value Management (EIA-748)",
    "Project Controls",
    "Cost & Schedule Management",
    "DOE O 413.3B",
    "Configuration Management",
    "Design Basis Reconstitution",
    "Nuclear D&D",
    "Primavera Scheduling",
    "Risk Management",
    "Program Management",
    "Executive Leadership",
  ],
  education: [
    {
      degree: "B.S.",
      field: "Business Administration",
      institution: "Arizona State University",
    },
  ],
  recognition: [
    "U.S. Marine Corps — E-4, Honorable Discharge (1974)",
  ],
};

const lou: TeamMember = {
  id: "lou-springer",
  name: "Lou Springer",
  initials: "LS",
  role: "Chief Technology Officer · AI & LLM Systems Architect",
  tagline:
    "Chief Technology Officer of Energration and hands-on architecture leader — 25+ years guiding Fortune 500 executives (Sun Microsystems, Oracle, Intel, Bechtel) to deliver $20M+ projects, now building cross-LLM agent architectures and enterprise AI.",
  basis: "resume",
  yearsExperience: 28,
  summary:
    "Hands-on architecture and engineering leader who has guided executives at Fortune 500 companies — Sun Microsystems, Oracle, Intel, and Bechtel — to deliver $20M+ projects. Chief Technology Officer and AI & LLM Systems Architect at Energration LLC since 2023, building OSS tooling and enterprise AI on modern data and cloud platforms (Snowflake, Azure, GCP, AWS, OCI) and frontier models (GPT, Gemini, Claude). Developed the Myrmex Phalanx models supporting Energration's Mission Genesis responses to the NNSA and DOE, a cross-LLM orchestration framework using portable RDF/Turtle \"spores\" for semantic state sharing across agents and teams, and an Ontology Framework for multi-format enterprise architecture modeling. Previously Sr. Director of Enterprise Architecture at Faction, Chief Product Officer at Skalera, Sr. Director of Service Architecture at Flexential (ViaWest), and Lead/Pre-Sales Architect at Sun/Oracle — where he moved Copart to internet-only auctions, doubling revenue.",
  highlights: [
    { metric: "CTO", detail: "Chief Technology Officer & AI/LLM Systems Architect, Energration" },
    { metric: "25+", detail: "years in enterprise and technical architecture leadership" },
    { metric: "$20M+", detail: "projects delivered for Fortune 500 clients" },
    { metric: "AI/LLM", detail: "cross-LLM agent orchestration and applied AI for mission programs" },
  ],
  domains: [
    {
      id: "ai-llm-architecture",
      name: "AI & LLM Systems Architecture",
      capabilities: [
        {
          name: "LLM Agent Architectures",
          level: 4,
          evidence:
            "Conducts advanced R&D in LLM-based agent architectures and reflective reasoning; built a cross-LLM orchestration framework with portable RDF/Turtle \"spores\" for semantic state sharing across agents and human teams.",
        },
        {
          name: "Applied AI for Mission Programs",
          level: 4,
          evidence:
            "Developed the Myrmex Phalanx models for Energration's Mission Genesis responses to the NNSA and DOE, augmented with proprietary AI ASIC and flywheel datacenter information for RFI/RFP responses.",
        },
        {
          name: "Semantic Modeling & Ontologies",
          level: 4,
          evidence:
            "Built an Ontology Framework for multi-format architecture modeling across requirements, problem/solution spaces, stakeholder personas, and risk, plus a Problem Statement Management toolkit.",
        },
        {
          name: "Open-Source AI Tooling & MLOps",
          level: 3,
          evidence:
            "Delivered the beast-dream-snow-loader platform (UniFi telemetry → ServiceNow CMDB) with a stable PyPI release backed by 56 unit tests and automated CI/CD (GitHub Actions, SonarCloud).",
        },
      ],
    },
    {
      id: "enterprise-architecture",
      name: "Enterprise & Technical Architecture",
      capabilities: [
        {
          name: "Enterprise Architecture",
          level: 4,
          evidence:
            "25+ years architecting enterprise and product solutions through collaborative, cross-functional design at Fortune 500 scale.",
        },
        {
          name: "Cloud & Data Platform Architecture",
          level: 4,
          evidence:
            "Designs on Snowflake, Azure, GCP, AWS, and OCI with modern data tooling (Fivetran, Redis); SnowPro Core certified.",
        },
        {
          name: "Digital Transformation",
          level: 4,
          evidence:
            "Led digital transformation initiatives, including transitioning Copart from brick-and-mortar to internet-only auctions and doubling revenue.",
        },
        {
          name: "Data Warehouse & Analytics",
          level: 3,
          evidence:
            "Designed and implemented data warehouses for operational and product reporting, enabling Tableau analytics in collaboration with data science.",
        },
      ],
    },
    {
      id: "tech-leadership-strategy",
      name: "Technology Leadership & Strategy",
      capabilities: [
        {
          name: "Executive Technology Leadership",
          level: 4,
          evidence:
            "Has led dozens of Fortune 500 executives to deliver $20M+ projects; CTO at Energration and former Chief Product Officer at Skalera.",
        },
        {
          name: "Strategic & Product Planning",
          level: 4,
          evidence:
            "Drives strategic planning, roadmap development, and product strategy — reduced lost time 80% and client operational costs 25% at Skalera.",
        },
        {
          name: "Presales & Trusted-Advisor Sales",
          level: 4,
          evidence:
            "Trusted-advisor presales architecture that increased Dell channel sales 24% and generated $300M+ in opportunities across delivery and engagement teams.",
        },
        {
          name: "Stakeholder & Conflict Management",
          level: 3,
          evidence:
            "Skilled at managing stakeholder relationships and resolving complex, conflicting issues to keep delivery on track.",
        },
      ],
    },
  ],
  certifications: [
    { abbr: "SnowPro", name: "SnowPro Core Certified", issuer: "Snowflake" },
    { abbr: "Azure", name: "Architecting Microsoft Azure Solutions (70-535)", issuer: "Microsoft" },
    { abbr: "SAFe 4.0", name: "Implementing SAFe 4.0", issuer: "Scaled Agile" },
  ],
  coreSkills: [
    "Enterprise Architecture",
    "Technical Architecture",
    "AI / LLM Systems",
    "Cloud (Azure / AWS / GCP / OCI)",
    "Snowflake",
    "Digital Transformation",
    "Strategic Planning",
    "Roadmap Development",
    "Python",
    "Java",
    "TypeScript",
    "Terraform",
    "ServiceNow API",
    "Presales / Trusted Advisor",
  ],
  education: [],
  recognition: [
    "Invited to the ViaWest (Flexential) President's Club as a non-sales staff member for outstanding impact on corporate revenue",
  ],
};

const travis: TeamMember = {
  id: "travis-taylor",
  name: "Travis A. Taylor",
  role: "Vice President & CIO/CISO, Guardian Posse, LLC",
  tagline:
    "Vice President and Chief Information & Chief Information Security Officer for Guardian Posse, LLC — a cybersecurity and IT leader pairing an 18-year management career with a 20-year military veteran track record across risk, accreditation, and secure operations. 26 years in the business.",
  location: "Vilonia, AR",
  clearance: "Active TS · TS/SCI capable",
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
  role: "COO, Guardian Posse · Web & Application Development Leader",
  tagline:
    "Web design and application development leader with 20+ years building practical digital solutions — and COO of Guardian Posse, connecting strategy, design, technology, and product execution into clean, useful outcomes.",
  basis: "resume",
  location: "Pottsville, AR",
  yearsExperience: 20,
  summary:
    "Web design and application development professional with over 20 years building practical digital solutions — web hosting architecture, proper semantic design, corporate branding, data analysis and reporting, and mid-level application-stack development and deployment. Currently Chief Operating Officer of Guardian Posse, working closely with James Collins to move products from idea to implementation and keep client-facing solutions launch-ready. Known for connecting strategy, design, technology, and product execution into clean, useful outcomes.",
  highlights: [
    { metric: "20+", detail: "years in web design and application development" },
    { metric: "COO", detail: "Chief Operating Officer of Guardian Posse" },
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

const chris: TeamMember = {
  id: "christopher-stephens",
  name: "Christopher Stephens",
  role: "CTO & President, Guardian Posse, LLC · Offline LLM Integration & AI Automation Specialist",
  tagline:
    "Senior IT Analyst with the U.S. Department of Veterans Affairs and a former VistA System Administrator, with 17+ years securing healthcare systems and patient data. Co-Owner/CTO of Guardian Posse, leading software development — with a focus on local offline LLM integration and AI automation (self-directed since 2024, consistently operating in an AI Automation role within Guardian Posse). U.S. Air Force veteran.",
  basis: "resume",
  location: "Beebe, AR",
  clearance: "Public Trust",
  yearsExperience: 17,
  yearsMilitary: 9,
  summary:
    "Senior IT Analyst with the U.S. Department of Veterans Affairs (Office of Information & Technology), where he has worked in healthcare IT since 2008 — currently a Senior IT Analyst on the Health Infrastructure and Systems Management team (GS-2210-13), supporting roughly 30 sites across VISN 12, 15, 16, 17, and 23. As a VistA System Administrator he was responsible for the availability and protection of medical-center VistA databases across roughly ten VAMC sites in VISN 16/17, safeguarding patient data from unauthorized access, alteration, or loss. Co-Owner/CTO of Guardian Posse, where he leads software development and business operations; his stated current focus is local/offline LLM integration. His résumé lists ITIL v3 (Foundations + Intermediate) and a Master of Management, and he is a U.S. Air Force veteran (C-130 Crew Chief).",
  highlights: [
    { metric: "17+", detail: "years in VA healthcare IT (Office of Information & Technology)" },
    { metric: "30 sites", detail: "Senior IT Analyst supporting VISN 12, 15, 16, 17, and 23" },
    { metric: "VISN 16/17", detail: "VistA System Administrator across ~10 VA medical-center sites" },
    { metric: "ITIL v3", detail: "Foundations + Intermediate (Service Strategy & Service Transition)" },
    { metric: "USAF", detail: "Air Force veteran — C-130 Crew Chief" },
  ],
  domains: [
    {
      id: "server-systems",
      name: "Server & Systems Administration (Healthcare)",
      capabilities: [
        {
          name: "VistA System Administration",
          level: 4,
          evidence:
            "VistA System Administrator for the Central Arkansas Veterans Healthcare System; maintained VistA/VMS/Cache systems and databases across ~10 VAMC sites in VISN 16/17.",
        },
        {
          name: "Systems Administration & Maintenance",
          level: 4,
          evidence:
            "Maintains baseline system security, manages accounts and access, and performs OS upgrades, patching, and routine system maintenance across VA systems.",
        },
        {
          name: "Network Infrastructure",
          level: 3,
          evidence:
            "Installs and maintains network infrastructure device OS (IOS, firmware) and integrates new systems into existing network architecture.",
        },
        {
          name: "Backup & Recovery",
          level: 3,
          evidence:
            "Develops and implements network backup and recovery procedures for VA systems.",
        },
        {
          name: "Datacenter Migration",
          level: 3,
          evidence:
            "Provided on-site and remote lead support during Region 02 VistA datacenter migrations into the DISA/DECC.",
        },
      ],
    },
    {
      id: "healthcare-data",
      name: "Healthcare Data Security & Records",
      capabilities: [
        {
          name: "VistA Database Protection",
          level: 4,
          evidence:
            "Responsible for protecting VistA systems and databases from unauthorized access, release, alteration, or loss of data.",
        },
        {
          name: "System Security & Access Management",
          level: 4,
          evidence:
            "Maintains baseline system security per organizational policy and administers accounts, network rights, and access to systems and equipment.",
        },
        {
          name: "Network Vulnerability Remediation",
          level: 3,
          evidence:
            "Patches network vulnerabilities to safeguard information against outside parties.",
        },
        {
          name: "Patient Data Stewardship (PHI)",
          level: 3,
          evidence:
            "Over a decade safeguarding protected health information across VA medical-center systems.",
        },
      ],
    },
    {
      id: "itsm-config",
      name: "IT Service & Configuration Management",
      capabilities: [
        {
          name: "Change & Configuration Management",
          level: 4,
          evidence:
            "Change and Configuration Team member (2009–2014); developed and implemented CM processes, regional policy/SOPs, KPIs, and Critical Success Factors for Region 02.",
        },
        {
          name: "ITIL Service Management",
          level: 4,
          evidence:
            "Résumé lists ITIL v3 — Foundations plus Intermediate Life Cycle in Service Strategy and Service Transition (2011).",
        },
        {
          name: "IT Policy & Documentation",
          level: 3,
          evidence:
            "Established regional policy and SOP documents and developed standardized reporting mechanisms.",
        },
        {
          name: "Team Leadership",
          level: 3,
          evidence:
            "Printer Team Lead for the Region 02 BSSL; chaired weekly team meetings and tracked projects to schedule.",
        },
      ],
    },
    {
      id: "software-ai",
      name: "Software Development & AI Leadership",
      capabilities: [
        {
          name: "Software Development & Business Operations",
          level: 3,
          evidence:
            "Co-Owner/CTO of Guardian Posse, leading software development and business operations.",
        },
        {
          name: "AI Technology Leadership",
          level: 3,
          evidence:
            "Serves as Chief Technology Officer of an AI venture (Guardian Posse).",
        },
        {
          name: "Local / Offline LLM Integration",
          level: 4,
          evidence:
            "Stated current focus as CTO — standing up and integrating LLMs locally / offline so models and data stay inside a controlled boundary. (Self-reported; this specialty is not detailed in his résumé.)",
        },
        {
          name: "AI Automation (Guardian Posse)",
          level: 3,
          evidence:
            "Self-directed AI study beginning 2024; consistently holds the AI Automation role within Guardian Posse — building AI workflows, automation pipelines, and integration tooling alongside CTO responsibilities. (Self-reported.)",
        },
      ],
    },
  ],
  certifications: [
    { abbr: "ITIL v3 Found.", name: "ITIL v3 Foundations (2011)", issuer: "ITIL v3" },
    { abbr: "ITIL v3 SS", name: "ITIL v3 Intermediate — Service Strategy (2011)", issuer: "ITIL v3" },
    { abbr: "ITIL v3 ST", name: "ITIL v3 Intermediate — Service Transition (2011)", issuer: "ITIL v3" },
    { abbr: "A+", name: "CompTIA A+ (2007)", issuer: "CompTIA" },
    { abbr: "Network+", name: "CompTIA Network+ (2007)", issuer: "CompTIA" },
  ],
  coreSkills: [
    "VistA Administration",
    "Systems Administration",
    "Network Infrastructure",
    "Healthcare Data Security",
    "Change & Config Management",
    "ITIL v3",
    "Backup & Recovery",
    "Offline LLM Integration",
    "AI Automation",
    "Software Development",
  ],
  education: [
    {
      degree: "Master of Management",
      institution: "University of Phoenix",
    },
    {
      degree: "B.S.",
      field: "Management",
      institution: "University of Phoenix",
    },
    {
      degree: "A.S.",
      field: "Aerospace Technologies",
      institution: "Community College of the Air Force",
    },
  ],
  recognition: [],
};

const james: TeamMember = {
  id: "james-collins",
  name: "James (Kojie) Collins",
  role: "CEO & Founder, Guardian Posse, LLC · AI Platform Architect & AI Automation Lead",
  personnelReliability: "DoD Nuclear Personnel Reliability Program (PRP)",
  tagline:
    'CEO and Founder of Guardian Posse, LLC and hands-on architect of this entire platform — 28 filed inventions, five live products, and the verification and compliance engine underlying all of them. 13 years at Lockheed Martin RMS — starting as a graphics programmer in ActionScript and progressing into software configuration management — with end-to-end command of software engineering, configuration management, compliance, server operations, AI automation, and multi-agent system design. Known to friends as "Kojie."',
  basis: "self-reported",
  yearsExperience: 15,
  yearsManagement: 10,
  yearsMilitary: 16,
  summary:
    "CEO and Founder of Guardian Posse, LLC and the hands-on architect behind this entire platform — 28 filed inventions spanning edge verification (VeriGate), legal AI (Verified Legal AI), recruiting AI (Talent Scout), engineering calculators (Kojie Tools / AutoSpec), and the formal verification math underneath them. The Energration × AtomBeam grid work, multi-agent consensus, KAIROS framework integration, and the surrounding compliance tooling are all his. Drives AI automation across the platform including the 12-agent Guardian Posse cybersecurity AI team. A 16-year military veteran whose primary role was video production and broadcasting, including weapon systems video. Pairs disciplined configuration management with full-stack engineering, operating across the whole stack: writes and architects the software, manages the configuration and release discipline, owns the compliance posture, and runs the servers. Career history includes 13 years at Lockheed Martin RMS (2008–2021) — starting as a graphics programmer in ActionScript and progressing into software configuration management — plus cybersecurity and networking at Rockwell Automation / CED (2023), and currently a Sim Tech at Nova Technologies (2024–present). Holds a B.A. in Computer Programming Software Technologies (Southwestern College) and an A.A.S. in Video Production (Community College of the Air Force), with a stack of industry certifications and hands-on AI/SaaS delivery — his résumé cites 75+ custom AI applications shipped to a working SaaS deployment via Docker, Python, HuggingFace, and CI/CD.",
  highlights: [
    { metric: "CEO", detail: "Founder & CEO of Guardian Posse, LLC" },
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
  role: "Director of Operations, Guardian Posse · Infrastructure & Design Lead · Electronic Warfare · Business Development",
  tagline:
    "Director of Operations for Guardian Posse — an electronic countermeasures and warfare technician with 20+ years across hardware, mechanics, 3D printing, and schematic design, plus a military background in signal intelligence, jammers, and telemetry. Drives business development and customer relations.",
  basis: "self-reported",
  yearsExperience: 20,
  summary:
    "Brings 20+ years of hands-on hardware, maintenance, mechanics, 3D printing, and schematic-design experience, paired with a military background as an electronic countermeasures (ECM) and electronic warfare (EW) technician spanning signal intelligence, jammers, and telemetry. Contributes to infrastructure and design work at Guardian Posse, LLC, and drives business development and customer relations, bringing an innovative, problem-solving mindset. A prospective CCP candidate slated to attend CCA this year. Holds a B.S. in Management from the University of Maryland, plus associate-level credentials in Management Studies and Avionics from the Community College of the Air Force. Ratings below reflect his stated areas of specialization; a detailed record is pending a résumé.",
  highlights: [
    { metric: "Dir. Ops", detail: "Director of Operations, Guardian Posse, LLC" },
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

const chrisGrauel: TeamMember = {
  id: "chris-grauel",
  name: "Chris Grauel",
  role: "Founder & CEO, Ark-Tos · Defense Technology Architect & AI/Cyber Lead",
  tagline:
    "Veteran-owned founder and technical architect spanning AI workflow automation, offensive security and forensics, and tactical defense systems — a court-qualified cybersecurity expert and sole inventor on a filed energy patent.",
  basis: "resume",
  summary:
    "Founder and CEO of Ark-Tos and a hands-on technical architect working across AI engineering, cybersecurity, and defense technology. Builds Claude-based, multi-model LLM workflow automation and has delivered a signed, paid industrial AI system as prime contractor. Runs a Veteran-Owned Small Business providing penetration testing, incident response, and forensics to healthcare- and financial-sector clients, and is a court-qualified cybersecurity expert. Designed a TRL 7 tactical mesh communication system integrating mesh radios, ATAK, and drone reconnaissance, and is sole inventor on a filed USPTO provisional patent for an advanced plasma energy device. Holds a B.S. in Computer Science. Client names and engagement specifics are withheld by request; ratings reflect capabilities evidenced in his résumé.",
  highlights: [
    { metric: "TRL 7", detail: "tactical mesh communications prototype — mesh radios, ATAK, and drone reconnaissance integrated" },
    { metric: "Patent", detail: "sole inventor on a filed USPTO provisional patent (advanced plasma energy device)" },
    { metric: "Court-qualified", detail: "cybersecurity expert — qualification materials accepted by legal counsel" },
    { metric: "Prime", detail: "delivered a signed, paid industrial AI system, replacing a competitor at ~24% of cost" },
    { metric: "VOSB", detail: "founder & CEO of a Veteran-Owned Small Business (NAICS 541512)" },
  ],
  domains: [
    {
      id: "ai-engineering",
      name: "AI Engineering & Automation",
      capabilities: [
        {
          name: "AI Workflow Automation",
          level: 4,
          evidence:
            "Builds Claude-based, multi-model LLM workflow automation on a model-agnostic base-agent framework.",
        },
        {
          name: "Commercial AI Delivery",
          level: 4,
          evidence:
            "Delivered a signed, paid industrial AI configuration-and-quoting system as prime contractor, replacing a competitor solution at roughly a quarter of its cost.",
        },
        {
          name: "System Architecture & Visualization",
          level: 3,
          evidence:
            "Engineered a multi-layer system architecture map (JSON + interactive HTML) and Python/Tkinter tooling with a tiered pricing overlay across a large plant network.",
        },
      ],
    },
    {
      id: "offensive-security",
      name: "Offensive Security & Forensics",
      capabilities: [
        {
          name: "Penetration Testing",
          level: 4,
          evidence:
            "Founder-led penetration-testing practice for healthcare- and financial-sector clients; court-qualified cybersecurity expert.",
        },
        {
          name: "Red Team Operations",
          level: 4,
          evidence:
            "Leads red-team engagements that emulate real-world adversaries end to end.",
        },
        {
          name: "Incident Response & CSIRT Design",
          level: 3,
          evidence:
            "Co-authored a healthcare cybersecurity incident-response plan and designs CSIRT processes for institutional readiness.",
        },
        {
          name: "Network & Telemetry Forensics",
          level: 3,
          evidence:
            "Analyzes network signals, telemetry, and artifacts to reconstruct events and recover evidence.",
        },
      ],
    },
    {
      id: "security-compliance",
      name: "Security Compliance & Risk",
      capabilities: [
        {
          name: "Healthcare & Privacy Compliance",
          level: 3,
          evidence:
            "HIPAA compliance consulting and program management for healthcare clients.",
        },
        {
          name: "Security Frameworks & Risk",
          level: 3,
          evidence:
            "Applies NIST CSF in client programs; familiar with utility and financial-sector frameworks (FERC/NERC CIP, FFIEC/NCUA) and NRC-regulated contexts.",
        },
      ],
    },
    {
      id: "defense-technology",
      name: "Defense Technology & Tactical Systems",
      capabilities: [
        {
          name: "Tactical Mesh Communications",
          level: 3,
          evidence:
            "Designed a TRL 7 tactical mesh communication system; presented it at a defense innovation program.",
        },
        {
          name: "ATAK / Drone-UAV Integration",
          level: 3,
          evidence:
            "Integrated ATAK situational awareness and drone/UAV reconnaissance into a forward-operations comms system.",
        },
        {
          name: "Embedded & Hardware Engineering",
          level: 3,
          evidence:
            "Works across embedded systems, PCB manufacturing, and 3D printing using TRL methodology.",
        },
      ],
    },
    {
      id: "product-ip",
      name: "Product Architecture & IP",
      capabilities: [
        {
          name: "Product Architecture",
          level: 4,
          evidence:
            "Architects products end to end across an AI platform, tactical comms, and disaster-recovery documentation lines.",
        },
        {
          name: "Intellectual Property & Patents",
          level: 3,
          evidence:
            "Sole inventor on a filed USPTO provisional patent; structures IP strategy across his ventures.",
        },
        {
          name: "Advanced Energy / Materials R&D",
          level: 2,
          evidence:
            "Provisional-stage research in plasma physics, graphene, piezoelectric materials, and MHD induction.",
        },
      ],
    },
    {
      id: "executive-strategy",
      name: "Executive Strategy & GovCon",
      capabilities: [
        {
          name: "Founder & CEO Leadership",
          level: 4,
          evidence:
            "Founder and CEO of Ark-Tos — runs the company and sets its direction as a Veteran-Owned Small Business.",
        },
        {
          name: "Federal / GovCon Positioning",
          level: 3,
          evidence:
            "Positions a VOSB (NAICS 541512) for federal and government markets, including SBIR/STTR pathways.",
        },
        {
          name: "Business Development & Investor Strategy",
          level: 4,
          evidence:
            "Customer-facing business development plus seed-stage investor materials and dual-entity IP structuring.",
        },
      ],
    },
  ],
  certifications: [],
  coreSkills: [
    "AI Workflow Automation",
    "Multi-Model LLM",
    "Python",
    "Penetration Testing",
    "Red Team",
    "Incident Response",
    "Network Forensics",
    "HIPAA / NIST CSF",
    "Tactical Mesh / ATAK",
    "Embedded Systems",
    "Product Architecture",
    "IP & Patents",
    "GovCon Strategy",
    "Leadership",
  ],
  education: [
    {
      degree: "B.S.",
      field: "Computer Science",
      institution: "Arkansas Tech University",
    },
  ],
  recognition: [
    "Court-qualified cybersecurity expert — qualification materials accepted by legal counsel (2025).",
    "Sole inventor on a filed USPTO provisional patent for an advanced plasma energy device.",
    "Selected participant in a defense innovation program and a national emerging-biotechnology roadshow.",
  ],
};

const weathersby: TeamMember = {
  id: "john-weathersby",
  name: "John M. Weathersby",
  role: "Principal & Partner, Ark-Tos · Federal Strategy & Capture Management",
  tagline:
    "Federal strategy, capture-management, and technology-transfer executive with 25+ years across national defense, disaster recovery, advanced technology, and public-sector innovation — founder of two federally focused nonprofits and a current FEMA Federal Disaster Recovery Officer.",
  location: "Hattiesburg, MS",
  basis: "resume",
  yearsExperience: 25,
  yearsManagement: 25,
  summary:
    "Results-oriented executive with more than 25 years of leadership experience spanning federal, commercial, nonprofit, and trade-association management, as well as research, development, and technology-transfer initiatives. He currently serves as a Federal Disaster Recovery Officer (FDRO) with the Federal Emergency Management Agency, a senior federal official role for long-term recovery operations in federally declared disaster areas, and runs Weathersby Strategic Consulting, LLC, providing strategic and operational business development to federal, commercial, and nonprofit clients. Earlier he founded and led the Open Technology Center of Excellence, a federally sponsored 501(c)(3) nonprofit research entity based at Camp Shelby Joint Forces Training Center advancing national-security objectives through tech transfer and workforce development, and the Open Source Software Institute, an international 501(c)(6) trade association promoting the adoption of open-source software within the U.S. federal IT enterprise. He co-founded and scaled one of the industry's first vendor-neutral professional certification programs during Linux's transition to an enterprise-grade operating system. Across these roles he has secured more than $20 million in targeted federal research grants and commercial contracts in software, cybersecurity, healthcare, aerospace, and emergency-management sectors. Ratings reflect capabilities evidenced in his résumé.",
  highlights: [
    { metric: "25+", detail: "years of leadership across federal, commercial, nonprofit & trade-association management" },
    { metric: "$20M+", detail: "in targeted federal research grants & commercial contracts secured" },
    { metric: "FEMA FDRO", detail: "senior federal official for long-term disaster-recovery operations" },
    { metric: "Top 50", detail: "Federal Government Influencer — Government Computer News" },
    { metric: "Medal", detail: "recipient of the Mississippi Distinguished Civilian Service Medal" },
  ],
  domains: [
    {
      id: "federal-strategy-capture",
      name: "Federal Strategy & Capture Management",
      capabilities: [
        {
          name: "Federal Business & Capture Management",
          level: 4,
          evidence:
            "Secured more than $20M in targeted federal research grants and commercial contracts across software, cybersecurity, healthcare, aerospace, and emergency-management sectors.",
        },
        {
          name: "Strategic Planning & Implementation",
          level: 4,
          evidence:
            "Leads strategic planning and operational business-development initiatives for federal, commercial, and nonprofit clients through Weathersby Strategic Consulting, LLC.",
        },
        {
          name: "Public Affairs & Stakeholder Liaison",
          level: 3,
          evidence:
            "Public affairs, congressional-delegation (CODEL) engagement, and stakeholder liaison across mission-critical federal programs.",
        },
      ],
    },
    {
      id: "emerging-tech-transfer",
      name: "Emerging Technology & Technology Transfer",
      capabilities: [
        {
          name: "Technology Transfer & R&D Programs",
          level: 4,
          evidence:
            "Founded and led the Open Technology Center of Excellence, a federally sponsored 501(c)(3) research entity at Camp Shelby Joint Forces Training Center advancing national security through tech transfer.",
        },
        {
          name: "Emerging Technology Program Development",
          level: 3,
          evidence:
            "Develops emerging-technology programs across national defense, advanced technology, and public-sector innovation domains.",
        },
        {
          name: "Workforce Development & Knowledge Transfer",
          level: 3,
          evidence:
            "Built workforce-development and knowledge-transfer programs as part of federally sponsored research initiatives.",
        },
      ],
    },
    {
      id: "association-consortium-leadership",
      name: "Association & Consortium Leadership",
      capabilities: [
        {
          name: "Trade Association Leadership",
          level: 4,
          evidence:
            "Founder and Executive Director of the Open Source Software Institute, an international 501(c)(6) trade association promoting open-source adoption within the U.S. federal IT enterprise.",
        },
        {
          name: "Professional Certification Programs",
          level: 3,
          evidence:
            "Co-founded and scaled one of the industry's first vendor-neutral professional certification programs during Linux's transition to an enterprise-grade operating system.",
        },
      ],
    },
    {
      id: "disaster-recovery-emergency-mgmt",
      name: "Disaster Recovery & Emergency Management",
      capabilities: [
        {
          name: "Federal Disaster Recovery",
          level: 4,
          evidence:
            "Serves as a Federal Disaster Recovery Officer (FDRO) with FEMA — a senior federal official for long-term recovery operations in federally declared disaster areas.",
        },
      ],
    },
  ],
  certifications: [],
  coreSkills: [
    "Strategic Planning",
    "Federal Capture Management",
    "Business Development",
    "Technology Transfer",
    "Emerging Technology Programs",
    "Association Leadership",
    "Public Affairs / Stakeholder Liaison",
    "Workforce Development",
    "Disaster Recovery",
    "Cross-Functional Leadership",
  ],
  education: [],
  recognition: [
    "Recipient of the Mississippi Distinguished Civilian Service Medal.",
    "Recognized as a Top 50 Federal Government Influencer by Government Computer News.",
  ],
};

const randy: TeamMember = {
  id: "randy-moore",
  name: "Randy Moore",
  initials: "RM",
  role: "Chief Financial Officer · Bookkeeping",
  tagline:
    "Chief Financial Officer and bookkeeping lead — founder & CEO of VirtuoCFO with 25+ years in trucking and logistics finance, bringing fractional-CFO, controller, payroll, and IFTA-compliance depth to the team.",
  location: "Dardanelle, AR",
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

export const TEAM: TeamMember[] = [arnold, lou, james, randy, chris, travis, weathersby, chrisGrauel, jeremy, greg];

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
