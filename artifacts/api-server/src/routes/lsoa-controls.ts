/**
 * FAM-LSOA Control Mapping Tables
 * GP-#2250–#2259 · GP-NP-134
 *
 * Every LSOA action type is auto-mapped to the specific CMMC 2.0 Level 2
 * practices and NIST SP 800-53 Rev 5 controls it satisfies as evidence.
 * These mappings are applied automatically when an action is completed.
 */

export type LsoaActionType =
  | "chat"
  | "file_read"
  | "file_write"
  | "email"
  | "script"
  | "zap"
  | "mcp"
  | "pi_scan"
  | "key_access"
  | "m365_read"
  | "m365_write"
  | "network_scan"
  | "model_inference"
  | "other";

/** CMMC 2.0 Level 2 practice IDs auto-satisfied by each action type */
export const CMMC_CONTROLS: Record<LsoaActionType, string[]> = {
  chat: [
    "AU.L2-3.3.1",  // Create and retain system audit logs
    "AU.L2-3.3.2",  // Ensure the actions of individual users can be traced
  ],
  file_read: [
    "AC.L2-3.1.3",  // Control the flow of CUI per approved authorizations
    "AU.L2-3.3.1",
    "AU.L2-3.3.2",
    "MP.L2-3.8.2",  // Check media containing diagnostic programs
  ],
  file_write: [
    "AC.L2-3.1.3",
    "AC.L2-3.1.5",  // Employ the principle of least privilege
    "AU.L2-3.3.1",
    "AU.L2-3.3.2",
    "SI.L2-3.14.2", // Provide protection from malicious code
    "MP.L2-3.8.2",
  ],
  email: [
    "AC.L2-3.1.1",  // Limit system access to authorized users
    "AU.L2-3.3.1",
    "AU.L2-3.3.2",
    "MP.L2-3.8.7",  // Control the use of removable media on system components
  ],
  script: [
    "AC.L2-3.1.5",
    "AU.L2-3.3.1",
    "AU.L2-3.3.2",
    "CM.L2-3.4.1",  // Establish and maintain baseline configurations
    "CM.L2-3.4.2",  // Establish and enforce security configuration settings
    "SI.L2-3.14.2",
  ],
  zap: [
    "AC.L2-3.1.1",
    "AU.L2-3.3.1",
    "AU.L2-3.3.2",
    "CA.L2-3.12.1", // Periodically assess the security controls
  ],
  mcp: [
    "AC.L2-3.1.1",
    "AC.L2-3.1.5",
    "AU.L2-3.3.1",
    "AU.L2-3.3.2",
    "IA.L2-3.5.3",  // Use multi-factor authentication for local/network access
  ],
  pi_scan: [
    "AU.L2-3.3.1",
    "CA.L2-3.12.1",
    "CM.L2-3.4.1",
    "IA.L2-3.5.3",
    "SA.L2-3.12.3", // Monitor security controls on an ongoing basis
  ],
  key_access: [
    "IA.L2-3.5.1",  // Identify system users, processes acting on behalf of users
    "IA.L2-3.5.3",
    "AC.L2-3.1.5",
    "MP.L2-3.8.2",
    "SC.L2-3.13.10", // Employ FIPS-validated cryptography
  ],
  m365_read: [
    "AC.L2-3.1.1",
    "AC.L2-3.1.3",
    "AU.L2-3.3.1",
    "AU.L2-3.3.2",
  ],
  m365_write: [
    "AC.L2-3.1.1",
    "AC.L2-3.1.3",
    "AC.L2-3.1.5",
    "AU.L2-3.3.1",
    "AU.L2-3.3.2",
    "MP.L2-3.8.7",
  ],
  network_scan: [
    "AU.L2-3.3.1",
    "CA.L2-3.12.1",
    "CM.L2-3.4.1",
    "IA.L2-3.5.3",
    "SA.L2-3.12.3",
    "SC.L2-3.13.1", // Monitor, control, and protect organizational communications
  ],
  model_inference: [
    "AC.L2-3.1.1",
    "AU.L2-3.3.1",
    "AU.L2-3.3.2",
    "SC.L2-3.13.10",
  ],
  other: [
    "AU.L2-3.3.1",
    "AU.L2-3.3.2",
  ],
};

/** NIST SP 800-53 Rev 5 control IDs auto-satisfied by each action type */
export const NIST_CONTROLS: Record<LsoaActionType, string[]> = {
  chat: [
    "AU-2",   // Event Logging
    "AU-3",   // Content of Audit Records
    "AU-12",  // Audit Record Generation
  ],
  file_read: [
    "AU-2", "AU-3", "AU-12",
    "AC-3",   // Access Enforcement
    "MP-2",   // Media Access
  ],
  file_write: [
    "AU-2", "AU-3", "AU-12",
    "AC-3",
    "SI-3",   // Malicious Code Protection
    "MP-2",
    "MP-6",   // Media Sanitization
  ],
  email: [
    "AU-2", "AU-3", "AU-12",
    "AC-3",
    "SI-8",   // Spam Protection
  ],
  script: [
    "AU-2", "AU-3", "AU-12",
    "CM-6",   // Configuration Settings
    "CM-7",   // Least Functionality
    "SI-3",
    "SA-10",  // Developer Configuration Management
  ],
  zap: [
    "AU-2", "AU-3", "AU-12",
    "AC-3",
    "CA-7",   // Continuous Monitoring
  ],
  mcp: [
    "AU-2", "AU-3", "AU-12",
    "AC-3",
    "IA-3",   // Device Identification and Authentication
    "CA-7",
  ],
  pi_scan: [
    "AU-2", "AU-3", "AU-12",
    "IA-3",
    "CM-8",   // System Component Inventory
    "CA-7",
    "RA-5",   // Vulnerability Monitoring and Scanning
  ],
  key_access: [
    "IA-5",   // Authenticator Management
    "IA-8",   // Identification and Authentication (Non-Org Users)
    "AC-2",   // Account Management
    "AC-3",
    "SC-12",  // Cryptographic Key Establishment and Management
    "MP-5",   // Media Transport
  ],
  m365_read: [
    "AU-2", "AU-3", "AU-12",
    "AC-3",
    "AC-17",  // Remote Access
  ],
  m365_write: [
    "AU-2", "AU-3", "AU-12",
    "AC-3",
    "AC-17",
    "SI-12",  // Information Management and Retention
  ],
  network_scan: [
    "AU-2", "AU-3", "AU-12",
    "IA-3",
    "CM-8",
    "CA-7",
    "RA-5",
    "SC-7",   // Boundary Protection
  ],
  model_inference: [
    "AU-2", "AU-3", "AU-12",
    "AC-3",
    "SC-28",  // Protection of Information at Rest
  ],
  other: [
    "AU-2", "AU-3", "AU-12",
  ],
};

/** Human-readable labels for CMMC practices (displayed in evidence UI) */
export const CMMC_LABELS: Record<string, string> = {
  "AU.L2-3.3.1":  "Create and retain system audit logs to enable monitoring, analysis, investigation, and reporting of unlawful, unauthorized, or inappropriate system activity",
  "AU.L2-3.3.2":  "Ensure that the actions of individual system users can be uniquely traced to those users so they can be held accountable for their actions",
  "AC.L2-3.1.1":  "Limit system access to authorized users, processes acting on behalf of authorized users, and devices (including other systems)",
  "AC.L2-3.1.3":  "Control the flow of CUI in accordance with approved authorizations",
  "AC.L2-3.1.5":  "Employ the principle of least privilege, including for specific security functions and privileged accounts",
  "CM.L2-3.4.1":  "Establish and maintain baseline configurations and inventories of organizational systems",
  "CM.L2-3.4.2":  "Establish and enforce security configuration settings for information technology products employed in organizational systems",
  "IA.L2-3.5.1":  "Identify system users, processes acting on behalf of users, and devices",
  "IA.L2-3.5.3":  "Use multifactor authentication for local and network access to privileged accounts",
  "SA.L2-3.12.3": "Monitor security controls on an ongoing basis to ensure the continued effectiveness of the controls",
  "CA.L2-3.12.1": "Periodically assess the security controls in organizational systems to determine if the controls are effective",
  "SC.L2-3.13.1": "Monitor, control, and protect organizational communications",
  "SC.L2-3.13.10":"Employ FIPS-validated cryptography when used to protect the confidentiality of CUI",
  "SI.L2-3.14.2": "Provide protection from malicious code at appropriate locations within organizational systems",
  "MP.L2-3.8.2":  "Check media containing diagnostic and test programs for malicious code before the media are used in organizational systems",
  "MP.L2-3.8.7":  "Control the use of removable media on system components",
};

/** Human-readable labels for NIST 800-53 controls */
export const NIST_LABELS: Record<string, string> = {
  "AU-2":  "Event Logging — Identify the types of events that the system is capable of logging",
  "AU-3":  "Content of Audit Records — Ensure audit records contain information to establish what, when, where, who",
  "AU-12": "Audit Record Generation — Generate audit records for events defined in AU-2",
  "AC-2":  "Account Management — Manage system accounts, group memberships, privileges, and access authorizations",
  "AC-3":  "Access Enforcement — Enforce approved authorizations for logical access to information and system resources",
  "AC-17": "Remote Access — Establish and document usage restrictions for each type of remote access allowed",
  "CM-6":  "Configuration Settings — Establish and document configuration settings for information technology products",
  "CM-7":  "Least Functionality — Configure the system to provide only essential capabilities",
  "CM-8":  "System Component Inventory — Develop and document an inventory of system components",
  "CA-7":  "Continuous Monitoring — Develop a system-level continuous monitoring strategy",
  "IA-3":  "Device Identification and Authentication — Uniquely identify and authenticate devices before establishing connections",
  "IA-5":  "Authenticator Management — Manage system authenticators by verifying identity before distributing",
  "IA-8":  "Identification and Authentication (Non-Org Users) — Uniquely identify and authenticate non-organizational users",
  "MP-2":  "Media Access — Restrict access to types of digital and non-digital media to authorized individuals",
  "MP-5":  "Media Transport — Protect and control system media during transport outside of controlled areas",
  "MP-6":  "Media Sanitization — Sanitize system media prior to disposal, release out of organizational control",
  "RA-5":  "Vulnerability Monitoring and Scanning — Monitor and scan for vulnerabilities in the system and hosted applications",
  "SA-10": "Developer Configuration Management — Require the developer of the system to manage and control changes during development",
  "SC-7":  "Boundary Protection — Monitor and control communications at the external boundary of the system",
  "SC-12": "Cryptographic Key Establishment and Management — Establish and manage cryptographic keys for required cryptography",
  "SC-28": "Protection of Information at Rest — Implement cryptographic mechanisms to prevent unauthorized disclosure",
  "SI-3":  "Malicious Code Protection — Implement malicious code protection mechanisms at system entry and exit points",
  "SI-8":  "Spam Protection — Employ spam protection mechanisms at message transfer agents and access points",
  "SI-12": "Information Management and Retention — Manage and retain information within the system in accordance with policy",
};
