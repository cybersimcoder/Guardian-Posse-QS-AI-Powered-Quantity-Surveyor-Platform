import React, { useEffect, useRef, useState } from "react";
import { JacobIdentity } from "@workspace/brand-tokens/JacobIdentity";
import { ClerkProvider, SignIn, SignUp, Show, useClerk, useUser } from "@clerk/react";
import { publishableKeyFromHost } from "@clerk/react/internal";
import { shadcn } from "@clerk/themes";
import { Switch, Route, Router as WouterRouter, Redirect, useLocation, matchRoute, useRouter } from "wouter";
import { QueryClient, QueryClientProvider, useQueryClient, useQuery } from "@tanstack/react-query";
import { Toaster } from "@/components/ui/toaster";
import { TooltipProvider } from "@/components/ui/tooltip";
import { AppLayout } from "@/components/layout/AppLayout";
import { SdvosbBadge } from "@/components/SdvosbBadge";
import { OllamaBanner } from "@/components/OllamaBanner";
import BrownFederalSubscriptionRequired from "@/components/BrownFederalSubscriptionRequired";
import { AuthProvider, useAuth } from "@/lib/authContext";
import { findJacobModule, JacobModuleFrame } from "@/components/JacobModuleFrame";
import { clearJacobModuleCaches } from "@/lib/jacob-query-cache";
import { jacobSessionTransition } from "@/lib/jacob-session-transition";
import { loadWorkspaceAccess } from "@/lib/workspace-access";
import CybersecurityResponses from "@/pages/CybersecurityResponses";
import { LocalOperatorGate } from "@workspace/api-client-react";
import { hubAuth } from "@/lib/hub-auth-mode";
import GovernanceLegacyRedirect, { legacyGovernanceDestination } from "@/components/GovernanceLegacyRedirect";
import LocalHubAccess from "@/pages/LocalHubAccess";
import { logNav, getApiBase, apiHeaders } from "@/lib/api";
import { isAdminEmail } from "@workspace/admin-emails";
import NotFound from "@/pages/not-found";
import NuclearHubPreview from "@/pages/NuclearHubPreview";
import SiteCommandCenter from "@/pages/SiteCommandCenter";
import NucleusKissSuite from "@/pages/NucleusKissSuite";
import ArtailsBridge from "@/pages/ArtailsBridge";
import SafetyBeacon from "@/pages/SafetyBeacon";
import CodeSearcherBridge from "@/pages/CodeSearcherBridge";
import RegUpdateFeed from "@/pages/RegUpdateFeed";
import C2EdgeHub from "@/pages/C2EdgeHub";
import PiCrossoverProvision from "@/pages/PiCrossoverProvision";
import HubProvisionPanel from "@/pages/HubProvisionPanel";
import FleetOpsPanel from "@/pages/FleetOpsPanel";
import HubGovernance from "@/pages/HubGovernance";
import CrtaCertificates from "@/pages/CrtaCertificates";
import MacHubReadinessPanel from "@/pages/MacHubReadinessPanel";
import MacHubMissionOpsPanel from "@/pages/MacHubMissionOpsPanel";
import HubTokenAuthorityPanel from "@/pages/HubTokenAuthorityPanel";
import PiIdentityAttestationPanel from "@/pages/PiIdentityAttestationPanel";
import FleetCommandCryptoPanel from "@/pages/FleetCommandCryptoPanel";
import HubNetworkControlPanel from "@/pages/HubNetworkControlPanel";
import PqKeyRotationPanel from "@/pages/PqKeyRotationPanel";
import SovereignHubPage from "@/pages/SovereignHubPage";
import FleetLiveDashboard from "@/pages/FleetLiveDashboard";
import HubAutomations from "@/pages/HubAutomations";
import SovereignDesktopAgent from "@/pages/SovereignDesktopAgent";
import SovereignDogfoodingGate from "@/pages/SovereignDogfoodingGate";
import LsoaDashboard from "@/pages/LsoaDashboard";
import AgentWatchback from "@/pages/AgentWatchback";
import OperatorThreatWatch from "@/pages/OperatorThreatWatch";
import CyberSituationalCompass from "@/pages/CyberSituationalCompass";
import EdgeIntelligenceAggregator from "@/pages/EdgeIntelligenceAggregator";
import SovereignThreatClassifier from "@/pages/SovereignThreatClassifier";
import ZeroTrustNetwork from "@/pages/ZeroTrustNetwork";
import SovereignOperationsCenter from "@/pages/SovereignOperationsCenter";
import VulnerabilityPrioritization from "@/pages/VulnerabilityPrioritization";
import ContinuousComplianceMonitor from "@/pages/ContinuousComplianceMonitor";
import ThreatActorIntelligence from "@/pages/ThreatActorIntelligence";
import InsiderThreatSurveillance from "@/pages/InsiderThreatSurveillance";
import DataLossPrevention from "@/pages/DataLossPrevention";
import CyberRiskIntelligence from "@/pages/CyberRiskIntelligence";
import SupplyChainSecurityMonitor from "@/pages/SupplyChainSecurityMonitor";
import IncidentResponseManagement from "@/pages/IncidentResponseManagement";
import AccessControlManagement from "@/pages/AccessControlManagement";
import NetworkConfigMonitor from "@/pages/NetworkConfigMonitor";
import AssetVulnerabilityManager from "@/pages/AssetVulnerabilityManager";
import ThirdPartyVendorMonitor from "@/pages/ThirdPartyVendorMonitor";
import ContinuousThreatProtection from "@/pages/ContinuousThreatProtection";
import PrivacyHealthMonitor from "@/pages/PrivacyHealthMonitor";
import OperationalRiskManagement from "@/pages/OperationalRiskManagement";
import SecurityComplianceReporting from "@/pages/SecurityComplianceReporting";
import DataGovernance from "@/pages/DataGovernance";
import AdversarialBehaviorMonitor from "@/pages/AdversarialBehaviorMonitor";
import SecurityRiskAssessment from "@/pages/SecurityRiskAssessment";
import IdentityAccessProvisioning from "@/pages/IdentityAccessProvisioning";
import EndpointProtectionResponse from "@/pages/EndpointProtectionResponse";
import SecurityEventCorrelation from "@/pages/SecurityEventCorrelation";
import DataPrivacyRights from "@/pages/DataPrivacyRights";
import BusinessContinuityManagement from "@/pages/BusinessContinuityManagement";
import PhishingHumanThreat from "@/pages/PhishingHumanThreat";
import NetworkRiskMonitor from "@/pages/NetworkRiskMonitor";
import DataLossPreventionEngine from "@/pages/DataLossPreventionEngine";
import ComplianceManagementGateway from "@/pages/ComplianceManagementGateway";
import IdentityAccessGovernance from "@/pages/IdentityAccessGovernance";
import CspPostureDash from "@/pages/CloudSecurityPostureDash";
import ThreatIntelligenceMarketplace from "@/pages/ThreatIntelligenceMarketplace";
import EndpointDetectionResponse from "@/pages/EndpointDetectionResponse";
import InsiderThreatAnomalyPlatform from "@/pages/InsiderThreatAnomalyPlatform";
import GovernanceRiskComplianceHub from "@/pages/GovernanceRiskComplianceHub";
import SecurityRiskMetrics from "@/pages/SecurityRiskMetrics";
import PrivilegedAccessManagement from "@/pages/PrivilegedAccessManagement";
import DataCenterEnvironmentSecurity from "@/pages/DataCenterEnvironmentSecurity";
import CybersecurityOperationsCenter from "@/pages/CybersecurityOperationsCenter";
import ThreatHuntingPlatform from "@/pages/ThreatHuntingPlatform";
import AIRiskGovernance from "@/pages/AIRiskGovernance";
import NetworkSecurityMonitoring from "@/pages/NetworkSecurityMonitoring";
import ForensicsResponseNode from "@/pages/ForensicsResponseNode";
import SecurityAwarenessTraining from "@/pages/SecurityAwarenessTraining";
import OperationalRiskManagement2 from "@/pages/OperationalRiskManagement2";
import BusinessContinuityRecovery from "@/pages/BusinessContinuityRecovery";
import SupplyChainThirdPartyRisk from "@/pages/SupplyChainThirdPartyRisk";
import CloudSecurityPosture from "@/pages/CloudSecurityPosture";
import EnterpriseRiskManagement from "@/pages/EnterpriseRiskManagement";
import GrcDashboard from "@/pages/GrcDashboard";
import LanNetworkAnalyst from "@/pages/LanNetworkAnalyst";
import LocalActionGuard from "@/pages/LocalActionGuard";
import SovereignExchange from "@/pages/SovereignExchange";
import LocalChannelHub from "@/pages/LocalChannelHub";
import SovereignGovernance from "@/pages/SovereignGovernance";
import LocalAgentProtocol from "@/pages/LocalAgentProtocol";
import AiTaskScheduler from "@/pages/AiTaskScheduler";
import InsideOutsidePosture from "@/pages/InsideOutsidePosture";
import SovereignThreatPanel from "@/pages/SovereignThreatPanel";
import SovereignVulnerabilityPanel from "@/pages/SovereignVulnerabilityPanel";
import SovereignConfigPanel from "@/pages/SovereignConfigPanel";
import SovereignPackageInstall from "@/pages/SovereignPackageInstall";
import ScriptsDirectory from "@/pages/ScriptsDirectory";
import GovrndCouncilHub from "@/pages/GovrndCouncilHub";
import ZapierEvidenceInbox from "@/pages/ZapierEvidenceInbox";
import ProjectControlsHub from "@/pages/ProjectControlsHub";
import GpgvHiveMind from "@/pages/GpgvHiveMind";
import GpccCrossChain from "@/pages/GpccCrossChain";
import AssessorReportGenPanel from "@/pages/AssessorReportGenPanel";
import TamperProofAttestationPanel from "@/pages/TamperProofAttestationPanel";
import LootCaptures from "@/pages/LootCaptures";
import FamilyDemo from "@/pages/FamilyDemo";
import HipaaGovernance from "@/pages/HipaaGovernance";

import Dashboard from "@/pages/dashboard";
import Hub from "@/pages/hub";
import AirMonitoringSandbox from "@/pages/air-monitoring";
import IntelligenceShowcase from "@/pages/intelligence";
import FieldMode from "@/pages/FieldMode";
import Downloads from "@/pages/Downloads";
import AIConsole from "@/pages/AIConsole";
import GovernedAIWorkspace from "@/pages/GovernedAIWorkspace";
import SpiderclawRag from "@/pages/SpiderclawRag";
import SpiderclawShootout from "@/pages/SpiderclawShootout";
import SpiderclawJobs from "@/pages/SpiderclawJobs";
import SpiderclawRelayChat from "@/pages/SpiderclawRelayChat";
import SpiderclawContextMeter from "@/pages/SpiderclawContextMeter";
import SpiderclawAgentHub from "@/pages/SpiderclawAgentHub";
import SpiderclawHak5Hub from "@/pages/SpiderclawHak5Hub";
import SpiderclawCmmcCoach from "@/pages/SpiderclawCmmcCoach";
import SpiderclawSkillPacks from "@/pages/SpiderclawSkillPacks";
import SpiderclawOfflineOps from "@/pages/SpiderclawOfflineOps";
import SpiderclawCmmcL2 from "@/pages/SpiderclawCmmcL2";
import PiRoiCalculator from "@/pages/PiRoiCalculator";
import SpiderclawV2 from "@/pages/SpiderclawV2";
import VcgTradeGovernance from "@/pages/VcgTradeGovernance";
import PiTelemetry from "@/pages/PiTelemetry";
import SovereignPiDemo from "@/pages/SovereignPiDemo";
import KevCatalog from "@/pages/KevCatalog";
import EvidenceRelayDashboard from "@/pages/EvidenceRelayDashboard";
import ScoreCard from "@/pages/ScoreCard";
import AttestationPage from "@/pages/AttestationPage";
import Roles from "@/pages/Roles";
import RoleLanding from "@/pages/RoleLanding";
import ProjectDetail from "@/pages/project/index";
import ProjectPhotos from "@/pages/project/photos";
import AskQuestion from "@/pages/project/ask";
import MeasurementsDashboard from "@/pages/project/measurements";
import ProgressClaims from "@/pages/project/claims";
import MarssimSurvey from "@/pages/project/marssim";
import MarsamePage from "@/pages/project/marsame";
import ALARADashboard from "@/pages/project/alara";
import RiskRegister from "@/pages/project/risk";
import PredictiveSignals from "@/pages/project/predictive-signals";
import IssueLog from "@/pages/project/issue-log";
import VariationsPage from "@/pages/project/variations";
import SubmittalRegister from "@/pages/project/submittals";
import RFILog from "@/pages/project/rfi-log";
import RiskReport from "@/pages/project/risk-report";
import LoopDatasheets from "@/pages/project/loop-datasheets";
import TagRegister from "@/pages/project/tag-register";
import LoopPerformance from "@/pages/project/loop-performance";
import AssetRegister from "@/pages/project/asset-register";
import WorkOrdersPage from "@/pages/project/work-orders";
import PmSchedulesPage from "@/pages/project/pm-schedules";
import PartsInventoryPage from "@/pages/project/parts-inventory";
import ComplianceTrailPage from "@/pages/project/compliance-trail";
import OeeDashboard from "@/pages/project/oee-dashboard";
import ProjectReport from "@/pages/project/report";
import ProjectEnclave from "@/pages/project/enclave";
import Reports from "@/pages/reports";
import Documents from "@/pages/documents";
import Settings from "@/pages/settings";
import Legal from "@/pages/legal";
import About from "@/pages/about";
import OfficeGovernanceDemo from "@/pages/office-governance-demo";
import RtosTelemetry from "@/pages/rtos-telemetry";
import RadiologicalSurveyDemo from "@/pages/radiological-survey-demo";
import Team from "@/pages/team";
import Family from "@/pages/family";
import { CompanyNav, EvidenceOverview, NucleusOverview, TrustOverview } from "@workspace/brand-tokens/company-nav";
import WhiteLabelOverview from "@workspace/brand-tokens/white-label-overview";
import { ServicesOverview } from "@workspace/brand-tokens/services-overview";
import SiteMeta from "@/components/SiteMeta";
import publicPages from "@/lib/public-seo.json";
import NLSPartner from "@/pages/partners/nls";
import BrownAiPartner from "@/pages/partners/brown-ai";
import WhitelabelPolicy from "@/pages/partners/whitelabel-policy";
import WhitelabelProgram from "@/pages/partners/whitelabel-program";
import Blogs from "@/pages/blogs";
import Community from "@/pages/community";
import SiteIntelligenceBrief from "@/pages/site-intelligence";
import KnowledgeGraph from "@/pages/knowledge-graph";
import ProjectToolLauncher from "@/pages/ProjectToolLauncher";
import GovernanceOperations from "@/pages/GovernanceOperations";
import AdminPanel from "@/pages/admin";
import JacobEntry, { JillEntry } from "@/pages/JacobEntry";
import JacobWelcome from "@/pages/JacobWelcome";
import JacobCmmcBoundary from "@/pages/JacobCmmcBoundary";
import JacobTools from "@/pages/JacobTools";
import DatabaseIntelligence from "@/pages/DatabaseIntelligence";
import ProjectTimeline from "@/pages/timeline";
import ProjectCalendar from "@/pages/calendar";
import ScheduleSnapshot from "@/pages/schedule-snapshot";
import ProjectControls from "@/pages/project/controls";
import CMVault from "@/pages/project/cm-vault";
import Cybersecurity from "@/pages/project/cybersecurity";
import MonteCarloAnalysis from "@/pages/project/monte-carlo";
import SupplyChain from "@/pages/project/supply-chain";
import IntelNotes from "@/pages/project/intel-notes";
import BaselinesPage from "@/pages/project/baselines";
import BaselineComparePage from "@/pages/project/baseline-compare";
import BaselinesHub from "@/pages/BaselinesHub";
import BaselineCompareHub from "@/pages/BaselineCompareHub";
import FSSRPage from "@/pages/project/fssr";
import RwpPage from "@/pages/project/rwp";
import SurveyPlan from "@/pages/project/survey-plan";
import DWPPage from "@/pages/project/dwp";
import SurveyUnitsReport from "@/pages/project/survey-units";
import HSABuilder from "@/pages/project/hsa";
import WasteChar from "@/pages/project/waste-char";
import CharSurvey from "@/pages/project/char-survey";
import RemediationVerify from "@/pages/project/remediation-verify";
import ContingencyPlan from "@/pages/project/contingency-plan";
import RPAnnualReport from "@/pages/project/rp-annual-report";
import PSDARBuilder from "@/pages/psdar-builder";
import LTPBuilder from "@/pages/ltp-builder";
import FundingPlan from "@/pages/funding-plan";
import LTChecklist from "@/pages/lt-checklist";
import Certifications5082 from "@/pages/certifications-5082";
import LicenseTerminationReport from "@/pages/license-termination-report";
import LicenseAmendmentRequest from "@/pages/license-amendment-request";
import PSDARannualUpdate from "@/pages/psdar-annual-update";
import NRCComplianceReview from "@/pages/nrc-compliance-review";
import ProjectDataHub from "@/pages/project-data-hub";
import RestrictedRelease from "@/pages/project/restricted-release";
import LLRWManifest from "@/pages/project/llrw-manifest";
import ProgramDashboard from "@/pages/program-dashboard";
import RegAssist from "@/pages/RegAssist";
import ContractorForensics from "@/pages/ContractorForensics";
import DocIntelligence from "@/pages/DocIntelligence";
import CommandLog from "@/pages/command-log";
import AdamsSearch from "@/pages/adams-search";
import OccupationalDose from "@/pages/occupational-dose";
import Careers from "@/pages/careers";
import Services from "@/pages/Services";
import Products from "@/pages/Products";
import VeigateSquaredPricing from "@/pages/VeigateSquaredPricing";
import MonthlyReport from "@/pages/project/monthly-report";
import PcmCmiiPage from "@/pages/project/pcm-cmii";
import PcmSpinePage from "@/pages/project/pcm-spine";
import CmmcEvidence from "@/pages/CmmcEvidence";
import EvidencePackages from "@/pages/EvidencePackages";
import AuditEvidence from "@/pages/AuditEvidence";
import EvidenceCollectionCenter from "@/pages/EvidenceCollectionCenter";
import AiRiskRegister from "@/pages/AiRiskRegister";
import CmmcMonitor from "@/pages/CmmcMonitor";
import SiemBridge from "@/pages/SiemBridge";
import CyberDocUpload from "@/pages/CyberDocUpload";
import ZeroClawPlatformHub from "@/pages/ZeroClawPlatformHub";
import AIGoverner from "@/pages/AIGoverner";
import GovAgentChain from "@/pages/GovAgentChain";
import CtfAlignment from "@/pages/CtfAlignment";
import FamDac from "@/pages/FamDac";
import MintNetworking from "@/pages/MintNetworking";
import WithdrawnHomeNetworking from "@/pages/WithdrawnHomeNetworking";
import HnLogs from "@/pages/HnLogs";
import Hak5BunnyWizard from "@/pages/Hak5BunnyWizard";
import GovernanceChains from "@/pages/GovernanceChains";
import VeriGateAdmission from "@/pages/VeriGateAdmission";
import VeriGateSovereignBridge from "@/pages/VeriGateSovereignBridge";
import VcgSupercharge from "@/pages/VcgSupercharge";
import GpRtosAiSovereignty from "@/pages/GpRtosAiSovereignty";
import Pcm4SovereigntyStack from "@/pages/Pcm4SovereigntyStack";
import BfsPartnerCapstone from "@/pages/BfsPartnerCapstone";
import SovereignPlatformNetwork from "@/pages/SovereignPlatformNetwork";
import SovereignAiRouter from "@/pages/SovereignAiRouter";
import SovereignCodebookSuite from "@/pages/SovereignCodebookSuite";
import SovereignCodewordEncryption from "@/pages/SovereignCodewordEncryption";
import SovereignNucleusCodecAttestation from "@/pages/SovereignNucleusCodecAttestation";
import PcmFriendChain from "@/pages/PcmFriendChain";
import CiedChain from "@/pages/CiedChain";
import CgmChain from "@/pages/CgmChain";
import BciChain from "@/pages/BciChain";
import PsyChain from "@/pages/PsyChain";
import SfxChain from "@/pages/SfxChain";
import EhrChain from "@/pages/EhrChain";
import RxChain from "@/pages/RxChain";
import MedicalBreakthroughs from "@/pages/MedicalBreakthroughs";
import KojieHub from "@/pages/KojieHub";
import { FullHubInstallPage } from "@/components/FullHubInstallFlow";
import LogAggPage from "@/pages/LogAggPage";
import DemoLivePage from "@/pages/DemoLivePage";
import DemoLiveCmmcPage from "@/pages/DemoLiveCmmcPage";
import DemoStation from "@/pages/DemoStation";
import BrownFederalDemo from "@/pages/BrownFederalDemo";
import BrownFederalWorkspace from "@/pages/BrownFederalWorkspace";
import CrmPatentChain from "@/pages/CrmPatentChain";
import DroneCommandHub from "@/pages/DroneCommandHub";
import SdkConsole from "@/pages/SdkConsole";
import Automations from "@/pages/automations";
import ChainBuilder from "@/pages/chain-builder";
import SovereignMessengerService from "@/pages/SovereignMessengerService";
import ArcCertification from "@/pages/ArcCertification";
import SovereignVisibility from "@/pages/SovereignVisibility";
import AiTransparency from "@/pages/AiTransparency";
import GridSovereignty from "@/pages/GridSovereignty";
import WorkstationMesh from "@/pages/WorkstationMesh";
import EmergencyManagement from "@/pages/EmergencyManagement";
import FinancialInfrastructure from "@/pages/FinancialInfrastructure";
import SovereignSiteComposer from "@/pages/SovereignSiteComposer";
import SscAccessAdmin from "@/pages/SscAccessAdmin";
import QuadradisicCompute from "@/pages/QuadradisicCompute";
import GpFriends from "@/pages/GpFriends";
import WhiteLabelGovernance from "@/pages/WhiteLabelGovernance";
import SovereignComposer from "@/pages/SovereignComposer";
import WhiteLabelUpdates from "@/pages/WhiteLabelUpdates";
import WhiteLabelRegistryPage from "@/pages/WhiteLabelRegistryPage";
import SiteComposerPreview from "@/pages/SiteComposerPreview";
import NuclearComplianceWorkspace from "@/pages/NuclearComplianceWorkspace";
import NetworkNucleus from "@/pages/NetworkNucleus";
import GuardianConnectionFabric from "@/pages/GuardianConnectionFabric";
import DesktopConnect from "@/pages/DesktopConnect";
import { CalcRoutes, CALC_ROUTE_COUNT } from "@/routes/calcRoutes";
import { PentestHub, PcapAnalyzer } from "@workspace/kojie-tools/pi-pages";
import { HubPentestPi, HubPiEnclave, HubPiCalculatorBridge } from "@/pages/HubPiTools";

if (typeof console !== "undefined") {
  console.info(`[guardian-qs] Mirroring ${CALC_ROUTE_COUNT} kojie-tools calculator routes under /calc/*`);
}

function ProjectAirMonitoring({ params }: { params: { id?: string } }) {
  const id = Number(params.id);
  if (!Number.isSafeInteger(id) || id <= 0) return <NotFound />;
  return <AirMonitoringSandbox key={id} projectId={id} />;
}

const queryClient = new QueryClient({
  defaultOptions: { queries: { refetchOnWindowFocus: false, retry: false } },
});

const configuredClerkPubKey = import.meta.env.VITE_CLERK_PUBLISHABLE_KEY as string | undefined;
const clerkPubKey = !hubAuth.local && configuredClerkPubKey
  ? (import.meta.env.DEV ? configuredClerkPubKey : publishableKeyFromHost(window.location.hostname, configuredClerkPubKey))
  : undefined;

// Replit-managed Clerk talks directly to its development FAPI in preview.
// The managed production build supplies /api/__clerk, where the API server's
// production-only proxy is active. Some workspaces expose that managed value
// to Vite dev as well, so explicitly ignore it in development rather than
// sending Clerk JS to a proxy endpoint that intentionally no-ops there.
const clerkProxyUrl = import.meta.env.DEV
  ? undefined
  : import.meta.env.VITE_CLERK_PROXY_URL;

const basePath = import.meta.env.BASE_URL.replace(/\/$/, "");

function stripBase(path: string): string {
  return basePath && path.startsWith(basePath)
    ? path.slice(basePath.length) || "/"
    : path;
}

// When VITE_CLERK_PUBLISHABLE_KEY is absent (e.g. offline Pi deployment) the
// app renders without Clerk; protected local fleet pages require a platform session.
const isOfflineMode = hubAuth.local;

// ⚠️  IMPORTANT: Do NOT call useClerk() or useUser() directly in page components.
//    Those hooks throw when there is no ClerkProvider ancestor (Pi / offline mode).
//    Use useAuth() from @/lib/authContext instead — it is always safe and exposes
//    { userEmail, isLoaded, isSignedIn, signOut, openBillingPortal }.

const clerkAppearance = {
  theme: shadcn,
  cssLayerName: "clerk",
  options: {
    logoPlacement: "inside" as const,
    logoLinkUrl: basePath || "/",
    logoImageUrl: `${window.location.origin}${basePath}/logo.svg`,
  },
  variables: {
    colorPrimary: "hsl(47 91% 65%)",
    colorForeground: "hsl(0 0% 100%)",
    colorMutedForeground: "hsl(145 12% 74%)",
    colorDanger: "hsl(0 84% 60%)",
    colorBackground: "hsl(151 28% 11%)",
    colorInput: "hsl(152 34% 7%)",
    colorInputForeground: "hsl(0 0% 100%)",
    colorNeutral: "hsl(140 20% 93%)",
    fontFamily: "var(--gp-font-ui, 'Inter', sans-serif)",
    borderRadius: "0.375rem",
  },
  elements: {
    rootBox: "w-full flex justify-center",
    cardBox: "rounded-2xl w-[420px] max-w-full overflow-hidden shadow-lg",
    card: "!shadow-none !border-0 !bg-transparent !rounded-none",
    footer: "!shadow-none !border-0 !bg-transparent !rounded-none",
    headerTitle: "text-[hsl(0_0%_100%)]",
    headerSubtitle: "text-[hsl(215_25%_75%)]",
    socialButtonsBlockButtonText: "text-[hsl(0_0%_100%)]",
    formFieldLabel: "text-[hsl(0_0%_100%)]",
    footerActionLink: "text-[hsl(47_91%_65%)] font-medium",
    footerActionText: "text-[hsl(215_25%_75%)]",
    dividerText: "text-[hsl(215_25%_75%)]",
    identityPreviewEditButton: "text-[hsl(47_91%_65%)]",
    formFieldSuccessText: "text-[hsl(0_0%_100%)]",
    alertText: "text-[hsl(0_0%_100%)]",
    logoImage: "h-10 w-auto",
    formButtonPrimary: "bg-[hsl(47_91%_65%)] hover:bg-[hsl(47_91%_65%)]/90 text-[hsl(152_34%_7%)]",
    formFieldInput: "bg-[hsl(152_34%_7%)] border-[hsl(151_21%_27%)] text-[hsl(0_0%_100%)]",
  },
};

const brownClerkAppearance = {
  ...clerkAppearance,
  options: {
    ...clerkAppearance.options,
    logoLinkUrl: `${basePath}/brown-federal-demo`,
    logoImageUrl: `${window.location.origin}${basePath}/brown-federal-mark.svg`,
  },
  variables: {
    ...clerkAppearance.variables,
    colorPrimary: "#1A6FD6",
    colorBackground: "#0A1628",
    colorInput: "#081224",
    colorNeutral: "#294869",
    colorMutedForeground: "hsl(215 25% 75%)",
    fontFamily: "'Inter', sans-serif",
  },
  elements: {
    ...clerkAppearance.elements,
    formButtonPrimary: "bg-[#1A6FD6] hover:bg-[#2680E8] text-white",
    footerActionLink: "text-[#6A9ED8] font-medium",
    identityPreviewEditButton: "text-[hsl(189_100%_50%)]",
    formFieldInput: "bg-[hsl(215_25%_16%)] border-[hsl(215_25%_25%)] text-[hsl(0_0%_100%)]",
  },
};

function safePostAuthPath(): string {
  if (typeof window === "undefined") return "/dashboard";
  const candidate = new URLSearchParams(window.location.search).get("next");
  if (
    !candidate ||
    !candidate.startsWith("/") ||
    candidate.startsWith("//") ||
    candidate.includes("\\")
  ) {
    return "/dashboard";
  }
  const pathname = candidate.split(/[?#]/, 1)[0];
  return /^\/[A-Za-z0-9_/-]*$/.test(pathname) ? pathname : "/dashboard";
}

function isBrownFederalAuthFlow(): boolean {
  return safePostAuthPath() === "/brown-federal-workspace";
}

function normalizedAppPath(location: string): string {
  const pathname = location.split("?")[0].replace(/\/+$/, "") || "/";
  return pathname.startsWith("/guardian-qs/")
    ? pathname.slice("/guardian-qs".length)
    : pathname;
}

function BrownFederalAccessUnavailable() {
  return (
    <main className="relative flex min-h-[100dvh] flex-col items-center justify-center overflow-hidden bg-[#050D1A] px-5 py-12 text-center text-white">
      <div className="pointer-events-none absolute inset-0 opacity-70" style={{
        backgroundImage: "radial-gradient(circle, rgba(26,111,214,0.10) 1px, transparent 1px)",
        backgroundSize: "28px 28px",
      }} />
      <div className="relative z-10 max-w-lg">
        <img
          src={`${basePath}/brown-federal-mark.svg`}
          alt="Brown Federal Services"
          className="mx-auto mb-6 h-20 w-20 object-contain drop-shadow-lg"
        />
        <p className="mb-3 text-[10px] font-semibold uppercase tracking-[0.18em] text-[#6A9ED8]">
          Brown Federal Services
        </p>
        <h1 className="mb-3 text-3xl font-semibold tracking-tight">Connected workspace unavailable</h1>
        <p className="mx-auto max-w-md text-sm leading-relaxed text-[#7A9ABE]">
          Secure authentication is required for this workspace. No connected telemetry is available while authentication services are offline.
        </p>
        <a
          href={`${basePath}/brown-federal-demo`}
          className="mt-7 inline-flex rounded-lg border border-[#1A6FD6]/35 bg-[#0A1628] px-4 py-2.5 text-sm font-semibold text-[#C0CEDD] transition-colors hover:bg-[#0F1F3A]"
        >
          Return to public demonstration
        </a>
      </div>
    </main>
  );
}

function AuthShell({
  children,
  brownFederal = false,
}: {
  children: React.ReactNode;
  brownFederal?: boolean;
}) {
  // The shared application is Jacob; customer-branded access stays separate below.
  const jacob = true;
  if (brownFederal) {
    return (
      <div className="relative flex min-h-[100dvh] flex-col items-center justify-center gap-8 overflow-hidden bg-[#050D1A] px-4 py-12">
        <div className="pointer-events-none absolute inset-0 opacity-70" style={{
          backgroundImage: "radial-gradient(circle, rgba(26,111,214,0.10) 1px, transparent 1px)",
          backgroundSize: "28px 28px",
        }} />
        <div className="pointer-events-none absolute left-1/2 top-1/3 h-[520px] w-[520px] -translate-x-1/2 -translate-y-1/2 rounded-full bg-[#1A6FD6]/10 blur-[130px]" />
        <a href={`${basePath}/brown-federal-demo`} className="relative z-10 flex flex-col items-center gap-3 text-center">
          <img src={`${basePath}/brown-federal-mark.svg`} alt="Brown Federal Services" className="h-20 w-20 object-contain drop-shadow-lg" />
          <span className="font-semibold text-xl tracking-tight text-white">Brown Federal Services</span>
          <span className="text-[10px] font-medium uppercase tracking-[0.18em] text-[#7A9ABE]">
            Secure pilot access
          </span>
        </a>
        <div className="relative z-10">{children}</div>
        <p className="relative z-10 max-w-md text-center text-xs leading-relaxed text-[#5A7EA8]">
          Connected workspaces require authenticated access and an active workspace subscription.
        </p>
      </div>
    );
  }

  return (
    <div data-testid="auth-shell-default" className="gp-forest-stage evidence-brand relative flex min-h-[100dvh] flex-col items-center justify-center gap-8 px-4 py-12 overflow-hidden">

      <a href={basePath || "/"} className="relative z-10 flex flex-col items-center gap-3 text-center">
        {jacob
          ? <JacobIdentity size={64} className="rounded-xl" data-testid="img-auth-jacob-identity" />
          : <img src={`${basePath}/guardian-posse-logo.png`} alt="Guardian Posse" className="w-16 h-16 object-contain" />}
        <span data-testid="text-auth-brand" className="font-bold text-2xl tracking-tight text-white">{jacob ? "Jacob · Guardian Posse™" : "Guardian Posse™"}</span>
        <span className="gp-forest-gold inline-flex items-center gap-2 text-[11px] font-mono uppercase tracking-widest">
          Secure sign-in · {jacob ? "Jacob workspace" : "Guardian QS workspace"}
        </span>
      </a>

      <section className="relative z-10 max-w-xl text-center" aria-label="What Jacob does">
        <h1 className="text-2xl font-semibold tracking-tight text-white sm:text-3xl">Engineering AI tools for the field.</h1>
        <p className="mt-3 text-sm leading-relaxed text-slate-300">
          Support compliance auditing and software-driven compliance with engineering
          calculations, organized evidence and human-reviewed results.
        </p>
      </section>
      <div className="relative z-10">{children}</div>
      <SdvosbBadge className="relative z-10" />
    </div>
  );
}

function SignInPage() {
  const nextPath = safePostAuthPath();
  const brownFederal = nextPath === "/brown-federal-workspace";
  const nextQuery = nextPath === "/dashboard" ? "" : `?next=${encodeURIComponent(nextPath)}`;
  return (
    <AuthShell brownFederal={brownFederal}>
      <SignIn
        routing="path"
        path={`${basePath}/sign-in`}
        signUpUrl={`${basePath}/sign-up${nextQuery}`}
        forceRedirectUrl={`${basePath}${nextPath}`}
      />
    </AuthShell>
  );
}

function SignUpPage() {
  const nextPath = safePostAuthPath();
  const brownFederal = nextPath === "/brown-federal-workspace";
  const nextQuery = nextPath === "/dashboard" ? "" : `?next=${encodeURIComponent(nextPath)}`;
  return (
    <AuthShell brownFederal={brownFederal}>
      <SignUp
        routing="path"
        path={`${basePath}/sign-up`}
        signInUrl={`${basePath}/sign-in${nextQuery}`}
        forceRedirectUrl={`${basePath}${nextPath}`}
      />
    </AuthShell>
  );
}

const PORTAL_DIRECT_LINK = "https://billing.stripe.com/p/login/cNi9ATcfO4hd0rU7boasg00";

function SubscriptionPending({
  email,
  onSignOut,
  brownFederal = false,
}: {
  email: string;
  onSignOut: () => void;
  brownFederal?: boolean;
}) {
  const API_BASE = getApiBase();
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function startCheckout() {
    setLoading(true);
    setError(null);
    try {
      // Fetch live plans first to get a real Stripe priceId
      const plansRes = await fetch(`${API_BASE}/api/stripe/plans`, { headers: apiHeaders() });
      let priceId: string | null = null;
      if (plansRes.ok) {
        const plans: { price_id: string; interval: string; amount: number }[] = await plansRes.json();
        const monthly = plans.find(p => p.interval === "month" && p.amount > 0 && p.price_id);
        if (monthly) priceId = monthly.price_id;
      }

      if (!priceId) {
        // No live plan found — send user directly to the billing portal
        window.open(PORTAL_DIRECT_LINK, "_blank");
        return;
      }

      const res = await fetch(`${API_BASE}/api/stripe/checkout`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        credentials: "include",
        body: JSON.stringify({ email, priceId }),
      });
      const data = await res.json();
      if (data.url) {
        window.location.href = data.url;
      } else {
        // API returned but no URL — fall back to billing portal
        window.open(PORTAL_DIRECT_LINK, "_blank");
      }
    } catch {
      setError("Could not start checkout. Opening billing portal…");
      setTimeout(() => window.open(PORTAL_DIRECT_LINK, "_blank"), 1200);
    } finally {
      setLoading(false);
    }
  }

  if (brownFederal) {
    return (
      <BrownFederalSubscriptionRequired
        markSrc={`${basePath}/brown-federal-mark.svg`}
        demoHref={`${basePath}/brown-federal-demo`}
        billingPortalHref={PORTAL_DIRECT_LINK}
        loading={loading}
        error={error}
        onSubscribe={startCheckout}
        onSignOut={onSignOut}
      />
    );
  }

  return (
    <div className="min-h-screen bg-[hsl(220_30%_10%)] flex flex-col items-center justify-center gap-6 p-8 text-center">
      <img src={`${basePath}/logo.svg`} alt="Guardian QS" className="w-12 h-12 opacity-60" />
      <h1 className="text-xl font-semibold text-white">Subscription Required</h1>
      <p className="text-sm text-white/60 max-w-sm">
        Guardian QS requires an active subscription. Subscribe now to unlock access.
      </p>
      {error && (
        <p className="text-xs text-amber-400 max-w-xs">{error}</p>
      )}
      <button
        type="button"
        onClick={startCheckout}
        disabled={loading}
        className="px-6 py-2.5 rounded-lg bg-[hsl(43_74%_56%)] text-[hsl(220_30%_10%)] text-sm font-semibold hover:opacity-90 transition-opacity disabled:opacity-60"
      >
        {loading ? "Loading…" : "Subscribe to Guardian QS"}
      </button>
      <a
        href={PORTAL_DIRECT_LINK}
        target="_blank"
        rel="noopener noreferrer"
        className="text-xs text-white/40 hover:text-white/70 transition-colors underline"
      >
        Already subscribed? Manage billing →
      </a>
      <button
        type="button"
        onClick={onSignOut}
        className="text-sm text-white/50 hover:text-white transition-colors font-mono underline"
      >
        Sign out
      </button>
    </div>
  );
}

function ClerkGate({ children }: { children: React.ReactNode }) {
  const { user, isLoaded } = useUser();
  const { signOut } = useClerk();
  const [location] = useLocation();

  const API_BASE = getApiBase();

  const { data: subData, isLoading: subLoading } = useQuery({
    queryKey: ["subscription-status", user?.id, user?.primaryEmailAddress?.emailAddress],
    enabled: !!user && isLoaded,
    queryFn: async ({ signal }) => {
      const email = user!.primaryEmailAddress?.emailAddress ?? "";
      if (isAdminEmail(email)) return { active: true, trialActive: false, isAdmin: true };
      return loadWorkspaceAccess(API_BASE, email, signal);
    },
    staleTime: 60_000,
  });

  if (!isLoaded || subLoading) return null;

  if (!user) {
    const dest = location && location !== "/" && location !== "/sign-in"
      ? `/sign-in?next=${encodeURIComponent(location)}`
      : "/sign-in";
    return <Redirect to={dest} />;
  }

  const email = user.primaryEmailAddress?.emailAddress ?? "";
  const hasAccess = isAdminEmail(email) || subData?.active || subData?.trialActive;

  if (!hasAccess) {
    const brownFederal = normalizedAppPath(location) === "/brown-federal-workspace";
    return (
      <SubscriptionPending
        email={email}
        brownFederal={brownFederal}
        onSignOut={() => signOut({
          redirectUrl: brownFederal ? `${basePath}/brown-federal-demo` : (basePath || "/"),
        })}
      />
    );
  }

  return <>{children}</>;
}

function ClerkQueryClientCacheInvalidator() {
  const { addListener } = useClerk();
  const { isLoaded } = useUser();
  const qc = useQueryClient();
  const prevUserIdRef = useRef<string | undefined>(undefined);
  const lastVerifiedSession = useRef<string | null>(null);

  useEffect(() => {
    if (!isLoaded) return;
    const unsubscribe = addListener(({ user, session }) => {
      const transition = jacobSessionTransition(
        prevUserIdRef.current, lastVerifiedSession.current,
        user?.id ?? null, session?.id ?? null,
      );
      if (transition.clearCaches) {
        qc.clear();
        clearJacobModuleCaches();
      }
      // Reset dormant legacy credential stores only on another verified session.
      // Clerk itself must finish sign-out before its configured redirect.
      if (transition.reload) window.location.replace(`${basePath}/jacob`);
      prevUserIdRef.current = transition.key;
      lastVerifiedSession.current = transition.lastVerified;
    });
    return unsubscribe;
  }, [isLoaded, addListener, qc]);

  return null;
}

function NavLogger() {
  const [location] = useLocation();
  const auth = useAuth();
  const lastNavigation = useRef<string | null>(null);
  useEffect(() => {
    if (!auth.isSignedIn || auth.apiSessionStatus !== "ready") return;
    const key = JSON.stringify([auth.authSource, auth.userId, auth.apiSessionEpoch, location]);
    if (lastNavigation.current !== key && logNav(location, "page_view")) lastNavigation.current = key;
  }, [location, auth.isSignedIn, auth.apiSessionStatus, auth.authSource, auth.userId, auth.apiSessionEpoch]);
  return null;
}

function ContextualOllamaBanner() {
  const [location] = useLocation();
  const normalized = normalizedAppPath(location);
  if (
    normalized === "/brown-federal-demo" ||
    normalized === "/brown-federal-workspace" ||
    isBrownFederalAuthFlow()
  ) {
    return null;
  }
  return <OllamaBanner />;
}

function PublicShell({ children }: { children: React.ReactNode }) {
  return (
    <>
      {children}
      <footer className="border-t border-border bg-background py-5 px-6">
        <div className="flex flex-col items-center gap-2 text-center text-xs text-muted-foreground">
          <SdvosbBadge />
          <p data-testid="text-public-org-footer">
            Guardian Posse · 215 S Arkansas Ave, Russellville, AR 72802 ·{" "}
            <a href="tel:4792643080" className="underline underline-offset-2 hover:text-foreground">(479) 264-3080</a> ·{" "}
            <a href="https://guardianposse.com" className="underline underline-offset-2 hover:text-foreground">https://guardianposse.com</a>
          </p>
        </div>
      </footer>
    </>
  );
}

function CompanyPage({ path, title, description, children }: { path: string; title?: string; description?: string; children: React.ReactNode }) {
  return <PublicShell>
    {title && description && <SiteMeta title={`${title} | Guardian Posse Software`} description={description} path={path} />}
    <CompanyNav base={import.meta.env.BASE_URL} current={path} />
    <main>{children}</main>
  </PublicShell>;
}

function workspaceRoutes() {
  return (
          <Switch>
            <Route path="/" component={JacobEntry} />
            <Route path="/full-hub-install" component={FullHubInstallPage} />
            <Route path="/dashboard" component={Dashboard} />
            <Route path="/projects" component={Dashboard} />
            <Route path="/jacob" component={JacobEntry} />
            <Route path="/jill" component={JillEntry} />
            <Route path="/cmmc-desktop-boundary" component={JacobCmmcBoundary} />
            <Route path="/jacob/tools" component={JacobTools} />
            <Route path="/cybersecurity-responses" component={CybersecurityResponses} />
            <Route path="/signin">{() => <Redirect to="/dashboard" />}</Route>
            <Route path="/intelligence" component={IntelligenceShowcase} />
            <Route path="/field-mode" component={FieldMode} />
            <Route path="/ai-console" component={AIConsole} />
            <Route path="/ai-workspace" component={GovernedAIWorkspace} />
            <Route path="/roles" component={Roles} />
            <Route path="/roles/:slug" component={RoleLanding} />
            <Route path="/projects/:id" component={ProjectDetail} />
            <Route path="/projects/:id/photos" component={ProjectPhotos} />
            <Route path="/projects/:id/ask" component={AskQuestion} />
            <Route path="/projects/:id/measurements" component={MeasurementsDashboard} />
            <Route path="/projects/:id/claims" component={ProgressClaims} />
            <Route path="/projects/:id/air-monitoring" component={ProjectAirMonitoring} />
            <Route path="/project/:id/air-monitoring" component={ProjectAirMonitoring} />
            <Route path="/projects/:id/marssim" component={MarssimSurvey} />
            <Route path="/projects/:id/marsame" component={MarsamePage} />
            <Route path="/projects/:id/alara" component={ALARADashboard} />
            <Route path="/projects/:id/timeline" component={ProjectTimeline} />
            <Route path="/projects/:id/risk" component={RiskRegister} />
            <Route path="/projects/:id/predictive-signals" component={PredictiveSignals} />
            <Route path="/projects/:id/issue-log" component={IssueLog} />
            <Route path="/projects/:id/variations" component={VariationsPage} />
            <Route path="/projects/:id/submittals" component={SubmittalRegister} />
            <Route path="/projects/:id/rfi-log" component={RFILog} />
            <Route path="/projects/:id/risk-report" component={RiskReport} />
            <Route path="/projects/:id/report" component={ProjectReport} />
            <Route path="/projects/:id/loop-datasheets" component={LoopDatasheets} />
            <Route path="/projects/:id/tag-register" component={TagRegister} />
            <Route path="/projects/:id/loop-performance" component={LoopPerformance} />
            <Route path="/projects/:id/asset-register" component={AssetRegister} />
            <Route path="/projects/:id/work-orders" component={WorkOrdersPage} />
            <Route path="/projects/:id/pm-schedules" component={PmSchedulesPage} />
            <Route path="/projects/:id/parts-inventory" component={PartsInventoryPage} />
            <Route path="/projects/:id/compliance-trail" component={ComplianceTrailPage} />
            <Route path="/projects/:id/oee-dashboard" component={OeeDashboard} />
            <Route path="/projects/:id/controls" component={ProjectControls} />
            <Route path="/projects/:id/cm-vault" component={CMVault} />
            <Route path="/projects/:id/cybersecurity" component={Cybersecurity} />
            <Route path="/projects/:id/monte-carlo" component={MonteCarloAnalysis} />
            <Route path="/projects/:id/supply-chain" component={SupplyChain} />
            <Route path="/projects/:id/intel-notes" component={IntelNotes} />
            <Route path="/projects/:id/baselines" component={BaselinesPage} />
            <Route path="/projects/:id/baseline-compare" component={BaselineComparePage} />
            <Route path="/projects/:id/fssr" component={FSSRPage} />
            <Route path="/projects/:id/rwp" component={RwpPage} />
            <Route path="/projects/:id/survey-plan" component={SurveyPlan} />
            <Route path="/projects/:id/dwp" component={DWPPage} />
            <Route path="/projects/:id/survey-units" component={SurveyUnitsReport} />
            <Route path="/projects/:id/hsa" component={HSABuilder} />
            <Route path="/projects/:id/waste-char" component={WasteChar} />
            <Route path="/projects/:id/char-survey" component={CharSurvey} />
            <Route path="/projects/:id/remediation-verify" component={RemediationVerify} />
            <Route path="/projects/:id/contingency-plan" component={ContingencyPlan} />
            <Route path="/projects/:id/rp-annual-report" component={RPAnnualReport} />
            <Route path="/projects/:id/restricted-release" component={RestrictedRelease} />
            <Route path="/projects/:id/llrw-manifest" component={LLRWManifest} />
            <Route path="/projects/:id/monthly-report" component={MonthlyReport} />
            <Route path="/projects/:id/pcm-cmii" component={PcmCmiiPage} />
            <Route path="/projects/:id/pcm-spine" component={PcmSpinePage} />
            <Route path="/projects/:id/enclave" component={ProjectEnclave} />
            <Route path="/psdar-builder" component={PSDARBuilder} />
            <Route path="/ltp-builder" component={LTPBuilder} />
            <Route path="/funding-plan" component={FundingPlan} />
            <Route path="/lt-checklist" component={LTChecklist} />
            <Route path="/certifications-5082" component={Certifications5082} />
            <Route path="/license-termination-report" component={LicenseTerminationReport} />
            <Route path="/license-amendment-request" component={LicenseAmendmentRequest} />
            <Route path="/psdar-annual-update" component={PSDARannualUpdate} />
            <Route path="/nrc-compliance-review" component={NRCComplianceReview} />
            <Route path="/project-data-hub" component={ProjectDataHub} />
            <Route path="/program" component={ProgramDashboard} />
            <Route path="/calendar" component={ProjectCalendar} />
            <Route path="/reports" component={Reports} />
            <Route path="/documents" component={Documents} />
            <Route path="/settings" component={Settings} />
            <Route path="/audit-evidence" component={AuditEvidence} />
            <Route path="/blogs" component={Blogs} />
            <Route path="/community" component={Community} />
            <Route path="/site-intelligence" component={SiteIntelligenceBrief} />
            <Route path="/knowledge-graph" component={KnowledgeGraph} />
            <Route path="/nuclear-project-tools/:tool">
              {params => <ProjectToolLauncher tool={params.tool} />}
            </Route>
            <Route path="/database-intelligence" component={DatabaseIntelligence} />
            <Route path="/schedule-snapshot" component={ScheduleSnapshot} />
            <Route path="/reg-assist" component={RegAssist} />
            <Route path="/contractor-forensics" component={ContractorForensics} />
            <Route path="/doc-intelligence" component={DocIntelligence} />
            <Route path="/command-log" component={CommandLog} />
            <Route path="/adams-search" component={AdamsSearch} />
            <Route path="/occupational-dose" component={OccupationalDose} />
            <Route path="/recruiting">{() => { window.location.href = "/kojie-tools/recruiting"; return null; }}</Route>
            <Route path="/governance-operations" component={GovernanceOperations} />
            <Route path="/admin" component={AdminPanel} />
            <Route path="/evidence-collection-center" component={EvidenceCollectionCenter} />
            <Route path="/cmmc-evidence" component={CmmcEvidence} />
            <Route path="/evidence-packages" component={EvidencePackages} />
            <Route path="/ai-risk-register" component={AiRiskRegister} />
            <Route path="/cmmc-monitor" component={CmmcMonitor} />
            <Route path="/siem-bridge" component={SiemBridge} />
            <Route path="/zeroclaw-platforms" component={ZeroClawPlatformHub} />
            <Route path="/sdk-console" component={SdkConsole} />
            <Route path="/automations" component={Automations} />
            <Route path="/chain-builder" component={ChainBuilder} />
            <Route path="/cyber-doc-upload" component={CyberDocUpload} />
            <Route path="/spiderclaw-rag" component={SpiderclawRag} />
            <Route path="/spiderclaw-shootout" component={SpiderclawShootout} />
            <Route path="/spiderclaw-jobs" component={SpiderclawJobs} />
            <Route path="/spiderclaw-relay" component={SpiderclawRelayChat} />
            <Route path="/spiderclaw-context-meter" component={SpiderclawContextMeter} />
            <Route path="/spiderclaw-agent-hub" component={SpiderclawAgentHub} />
            <Route path="/spiderclaw-hak5" component={SpiderclawHak5Hub} />
            <Route path="/spiderclaw-cmmc-coach" component={SpiderclawCmmcCoach} />
            <Route path="/spiderclaw-skill-packs" component={SpiderclawSkillPacks} />
            <Route path="/spiderclaw-offline-ops" component={SpiderclawOfflineOps} />
            <Route path="/spiderclaw-cmmc-l2" component={SpiderclawCmmcL2} />
            <Route path="/pi-roi-calculator" component={PiRoiCalculator} />
            <Route path="/spiderclaw-v2" component={SpiderclawV2} />
            <Route path="/vcg-trade-governance" component={VcgTradeGovernance} />
            <Route path="/sovereign-pi-demo" component={SovereignPiDemo} />
            <Route path="/pentest-pi" component={HubPentestPi} />
            <Route path="/pentest-hub" component={PentestHub} />
            <Route path="/pi-enclave" component={HubPiEnclave} />
            <Route path="/pi-calculator-bridge" component={HubPiCalculatorBridge} />
            <Route path="/pcap-analyzer" component={PcapAnalyzer} />
            <Route path="/pi-telemetry" component={PiTelemetry} />
            <Route path="/ai-governer" component={AIGoverner} />
            <Route path="/gov-agent-chain" component={GovAgentChain} />
            <Route path="/ctf-alignment" component={CtfAlignment} />
            <Route path="/fam-dac" component={FamDac} />
            <Route path="/cied-chain" component={CiedChain} />
            <Route path="/cgm-chain" component={CgmChain} />
            <Route path="/bci-chain" component={BciChain} />
            <Route path="/psy-chain" component={PsyChain} />
            <Route path="/sfx-chain" component={SfxChain} />
            <Route path="/ehr-chain" component={EhrChain} />
            <Route path="/rx-chain" component={RxChain} />
            <Route path="/medical-breakthroughs" component={MedicalBreakthroughs} />
            <Route path="/kojie" component={KojieHub} />
            <Route path="/loot" component={LootCaptures} />
            <Route path="/pcap-analyzer">{() => <Redirect to="/loot" />}</Route>
            <Route path="/hipaa-governance" component={HipaaGovernance} />
            <Route path="/family-demo" component={FamilyDemo} />
            <Route path="/log-agg" component={LogAggPage} />
            <Route path="/demo-live" component={DemoLivePage} />
            <Route path="/demo-live/cmmc" component={DemoLiveCmmcPage} />
            <Route path="/demo-station" component={DemoStation} />
            <Route path="/mint-networking" component={MintNetworking} />
            <Route path="/home-network-sovereignty" component={WithdrawnHomeNetworking} />
            <Route path="/gp-home-network" component={WithdrawnHomeNetworking} />
            <Route path="/hn-logs" component={HnLogs} />
            <Route path="/hak5-bunny" component={Hak5BunnyWizard} />
            <Route path="/verigate-sovereign-bridge" component={VeriGateSovereignBridge} />
            <Route path="/governance-chains" component={GovernanceChains} />
            <Route path="/verigate-admission" component={VeriGateAdmission} />
            <Route path="/vcg-bridge" component={VeriGateSovereignBridge} />
            <Route path="/vcg-supercharge" component={VcgSupercharge} />
            <Route path="/network-nucleus" component={NetworkNucleus} />
            <Route path="/sovereign-platform-network" component={SovereignPlatformNetwork} />
            <Route path="/sovereign-ai-router" component={SovereignAiRouter} />
            <Route path="/codebook-sovereignty" component={SovereignCodebookSuite} />
            <Route path="/codeword-encryption" component={SovereignCodewordEncryption} />
            <Route path="/nucleus-codec-attestation" component={SovereignNucleusCodecAttestation} />
            <Route path="/pcm-friend-chain" component={PcmFriendChain} />
            <Route path="/crm-patent-chain" component={CrmPatentChain} />
            <Route path="/drone-command" component={DroneCommandHub} />
            <Route path="/kev-catalog" component={KevCatalog} />
            <Route path="/evidence-relay" component={EvidenceRelayDashboard} />
            <Route path="/sovereign-messenger-service" component={SovereignMessengerService} />
            <Route path="/score/:token" component={ScoreCard} />
            <Route path="/attest/:receiptId" component={AttestationPage} />
            <Route path="/arc-certification" component={ArcCertification} />
            <Route path="/nuclear-compliance" component={NuclearComplianceWorkspace} />
          <Route path="/connection-fabric" component={GuardianConnectionFabric} />
          <Route path="/desktop-connect" component={DesktopConnect} />
            <Route path="/sovereign-visibility" component={SovereignVisibility} />
            <Route path="/ai-transparency" component={AiTransparency} />
            <Route path="/grid-sovereignty" component={GridSovereignty} />
            <Route path="/workstation-mesh" component={WorkstationMesh} />
            <Route path="/emergency-management" component={EmergencyManagement} />
            <Route path="/financial-infrastructure" component={FinancialInfrastructure} />
            <Route path="/sovereign-site-composer" component={SovereignSiteComposer} />
            <Route path="/ssc-access-admin" component={SscAccessAdmin} />
            <Route path="/quadradisic-compute" component={QuadradisicCompute} />
            <Route path="/gp-friends" component={GpFriends} />
            <Route path="/white-label-governance" component={WhiteLabelGovernance} />
            <Route path="/sovereign-composer" component={SovereignComposer} />
            <Route path="/white-label-updates" component={WhiteLabelUpdates} />
            <Route path="/white-label-registry" component={WhiteLabelRegistryPage} />
            <Route path="/nucleus-kiss-suite" component={NucleusKissSuite} />
            <Route path="/gp-rtos-ai" component={GpRtosAiSovereignty} />
            <Route path="/pcm4-stack" component={Pcm4SovereigntyStack} />
            <Route path="/bfs-partner-capstone" component={BfsPartnerCapstone} />
            <Route path="/site-composer-preview" component={SiteComposerPreview} />
            <Route path="/site-command-center" component={SiteCommandCenter} />
            <Route path="/artrails-bridge" component={ArtailsBridge} />
            <Route path="/safety-beacon" component={SafetyBeacon} />
            <Route path="/codesearcher-bridge" component={CodeSearcherBridge} />
            <Route path="/reg-tracker" component={RegUpdateFeed} />
            <Route path="/c2edge-hub" component={C2EdgeHub} />
            <Route path="/pi-crossover-provision" component={PiCrossoverProvision} />
            <Route path="/hub-provision-panel" component={HubProvisionPanel} />
            <Route path="/fleet-ops-panel" component={FleetOpsPanel} />
            <Route path="/hub-governance" component={HubGovernance} />
            <Route path="/crta-certificates" component={CrtaCertificates} />
            <Route path="/local-account" component={LocalHubAccess} />
            <Route path="/sign-in">{isOfflineMode ? <LocalHubAccess /> : <SignInPage />}</Route>
            <Route path="/login">{isOfflineMode ? <LocalHubAccess /> : <SignInPage />}</Route>
            <Route path="/setup">{isOfflineMode ? <LocalHubAccess /> : <SignInPage />}</Route>
            <Route path="/mac-hub-readiness" component={MacHubReadinessPanel} />
            <Route path="/mac-hub-moc" component={MacHubMissionOpsPanel} />
            <Route path="/hub-token-authority" component={HubTokenAuthorityPanel} />
            <Route path="/pi-identity-attestation" component={PiIdentityAttestationPanel} />
            <Route path="/fleet-command-crypto" component={FleetCommandCryptoPanel} />
            <Route path="/hub-network-control" component={HubNetworkControlPanel} />
            <Route path="/pq-key-rotation" component={PqKeyRotationPanel} />
            <Route path="/fleet-live" component={FleetLiveDashboard} />
            <Route path="/hub-automations" component={HubAutomations} />
            <Route path="/sovereign-hub" component={SovereignHubPage} />
            <Route path="/sovereign-desktop-agent" component={SovereignDesktopAgent} />
            <Route path="/lsoa-dashboard" component={LsoaDashboard} />
            <Route path="/agent-watchback" component={AgentWatchback} />
            <Route path="/otw-dashboard" component={OperatorThreatWatch} />
            <Route path="/csc-dashboard" component={CyberSituationalCompass} />
            <Route path="/eia-dashboard" component={EdgeIntelligenceAggregator} />
            <Route path="/stc-dashboard" component={SovereignThreatClassifier} />
            <Route path="/ztn-dashboard" component={ZeroTrustNetwork} />
            <Route path="/soc-dashboard" component={SovereignOperationsCenter} />
            <Route path="/vpr-dashboard" component={VulnerabilityPrioritization} />
            <Route path="/cpm-dashboard" component={ContinuousComplianceMonitor} />
            <Route path="/tai-dashboard" component={ThreatActorIntelligence} />
            <Route path="/ins-dashboard" component={InsiderThreatSurveillance} />
            <Route path="/dlp-dashboard" component={DataLossPrevention} />
            <Route path="/cri-dashboard" component={CyberRiskIntelligence} />
            <Route path="/scm-dashboard" component={SupplyChainSecurityMonitor} />
            <Route path="/irm-dashboard" component={IncidentResponseManagement} />
            <Route path="/acm-dashboard" component={AccessControlManagement} />
            <Route path="/ncm-dashboard" component={NetworkConfigMonitor} />
            <Route path="/avm-dashboard" component={AssetVulnerabilityManager} />
            <Route path="/tvm-dashboard" component={ThirdPartyVendorMonitor} />
            <Route path="/ctp-dashboard" component={ContinuousThreatProtection} />
            <Route path="/phm-dashboard" component={PrivacyHealthMonitor} />
            <Route path="/orm-dashboard" component={OperationalRiskManagement} />
            <Route path="/scr-dashboard" component={SecurityComplianceReporting} />
            <Route path="/dgv-dashboard" component={DataGovernance} />
            <Route path="/abm-dashboard" component={AdversarialBehaviorMonitor} />
            <Route path="/sra-dashboard" component={SecurityRiskAssessment} />
            <Route path="/iap-dashboard" component={IdentityAccessProvisioning} />
            <Route path="/epr-dashboard" component={EndpointProtectionResponse} />
            <Route path="/sec-dashboard" component={SecurityEventCorrelation} />
            <Route path="/dpr-dashboard" component={DataPrivacyRights} />
            <Route path="/bcm-dashboard" component={BusinessContinuityManagement} />
            <Route path="/ssm-dashboard" component={SupplyChainSecurityMonitor} />
            <Route path="/pht-dashboard" component={PhishingHumanThreat} />
            <Route path="/nrm-dashboard" component={NetworkRiskMonitor} />
            <Route path="/dlp-dashboard" component={DataLossPreventionEngine} />
            <Route path="/cmg-dashboard" component={ComplianceManagementGateway} />
            <Route path="/idm-dashboard" component={IdentityAccessGovernance} />
            <Route path="/csp-dashboard" component={CspPostureDash} />
            <Route path="/tim-dashboard" component={ThreatIntelligenceMarketplace} />
            <Route path="/edr-dashboard" component={EndpointDetectionResponse} />
            <Route path="/insider-threat" component={InsiderThreatAnomalyPlatform} />
            <Route path="/grcm-dashboard" component={GovernanceRiskComplianceHub} />
            <Route path="/srm-dashboard" component={SecurityRiskMetrics} />
            <Route path="/pam-dashboard" component={PrivilegedAccessManagement} />
            <Route path="/dce-dashboard" component={DataCenterEnvironmentSecurity} />
            <Route path="/cyb-dashboard" component={CybersecurityOperationsCenter} />
            <Route path="/thr-dashboard" component={ThreatHuntingPlatform} />
            <Route path="/air-dashboard" component={AIRiskGovernance} />
            <Route path="/nsm-dashboard" component={NetworkSecurityMonitoring} />
            <Route path="/frn-dashboard" component={ForensicsResponseNode} />
            <Route path="/saw-dashboard" component={SecurityAwarenessTraining} />
            <Route path="/orm2-dashboard" component={OperationalRiskManagement2} />
            <Route path="/bcr-dashboard" component={BusinessContinuityRecovery} />
            <Route path="/sct-dashboard" component={SupplyChainThirdPartyRisk} />
            <Route path="/cld-dashboard" component={CloudSecurityPosture} />
            <Route path="/erm-dashboard" component={EnterpriseRiskManagement} />
            <Route path="/grc-dashboard" component={GrcDashboard} />
            <Route path="/lan-network-analyst" component={LanNetworkAnalyst} />
            <Route path="/local-action-guard" component={LocalActionGuard} />
            <Route path="/sovereign-exchange" component={SovereignExchange} />
            <Route path="/local-channel-hub" component={LocalChannelHub} />
            <Route path="/sovereign-governance" component={SovereignGovernance} />
            <Route path="/local-agent-protocol" component={LocalAgentProtocol} />
            <Route path="/ai-task-scheduler" component={AiTaskScheduler} />
            <Route path="/inside-outside-posture" component={InsideOutsidePosture} />
            <Route path="/sovereign-threat" component={SovereignThreatPanel} />
            <Route path="/sovereign-vulnerability" component={SovereignVulnerabilityPanel} />
            <Route path="/sovereign-config" component={SovereignConfigPanel} />
            <Route path="/sovereign-package-install" component={SovereignPackageInstall} />
            <Route path="/sovereign-dogfooding" component={SovereignDogfoodingGate} />
            <Route path="/scripts-directory" component={ScriptsDirectory} />
            <Route path="/govrnd-council" component={GovrndCouncilHub} />
            <Route path="/zapier-evidence" component={ZapierEvidenceInbox} />
            <Route path="/project-controls-hub" component={ProjectControlsHub} />
            <Route path="/govrnd-hive-mind" component={GpgvHiveMind} />
            <Route path="/govrnd-cross-chain" component={GpccCrossChain} />
            <Route path="/assessor-report-gen" component={AssessorReportGenPanel} />
            <Route path="/tamper-proof-attestation" component={TamperProofAttestationPanel} />
            <Route path="/calc/:rest*"><CalcRoutes /></Route>
            <Route component={NotFound} />
          </Switch>
  );
}

function GatedRouter() {
  const [location] = useLocation();
  const router = useRouter();
  const routes = workspaceRoutes();
  // Match the actual route table before applying auth. Unknown URLs must not
  // masquerade as sign-in pages. Matching a route NEVER grants workspace access.
  const known = React.Children.toArray(routes.props.children).some(child =>
    React.isValidElement<{ path?: string }>(child) && child.props.path &&
    matchRoute(router.parser, child.props.path, location)[0],
  );
  if (!known) return <NotFound />;
  const content = (
    <AuthProvider>
        <AppLayout>
          <NavLogger />
          {routes}
        </AppLayout>
      </AuthProvider>
  );
  // Offline Pi: skip ClerkGate (no Clerk key, no internet — pass straight through)
  if (isOfflineMode) return content;
  return <ClerkGate>{content}</ClerkGate>;
}

function PublicCompanyMeta() {
  const [location] = useLocation();
  const path = normalizedAppPath(location);
  const page = publicPages[path as keyof typeof publicPages];
  return page ? <SiteMeta title={page.title} description={page.description} path={path} /> : null;
}

function Router() {
  const [location] = useLocation();
  // Strip the /guardian-qs artifact prefix when guardian-qs is accessed via
  // cross-artifact links (e.g. from kojie-tools at /guardian-qs/mint-networking).
  // The Replit proxy redirects root-relative paths back under /guardian-qs/ but
  // WouterRouter has no base stripping, so we do it here.
  const _raw = location.replace(/\/+$/, "") || "/";
  const normalized = _raw.startsWith("/guardian-qs/") || _raw === "/guardian-qs"
    ? _raw.slice("/guardian-qs".length) || "/"
    : _raw;
  const governanceDestination = legacyGovernanceDestination(normalized);
  if (governanceDestination) return <GovernanceLegacyRedirect destination={governanceDestination} />;

  // The QS artifact is mounted at /. Old cross-artifact links included a
  // /guardian-qs prefix; the outer router can read them, but GatedRouter's
  // Wouter routes cannot. Canonicalize before entering the gated route table.
  if (_raw !== normalized && basePath !== "/guardian-qs") {
    return <Redirect to={`${normalized}${window.location.search}${window.location.hash}`} />;
  }

  // aigoverner.com brand domain — send visitors to the AI Governer hub
  if (
    typeof window !== "undefined" &&
    window.location.hostname === "aigoverner.com" &&
    (normalized === "/" || normalized === "")
  ) {
    window.location.replace("/guardianposse-grid/");
    return null;
  }

  // Cloud visitors choose when to log in. Installed Hubs retain their existing
  // local entry; the workspace at /jacob remains behind its original gates.
  if (normalized === "/" || normalized === "") {
    if (isOfflineMode) return <Redirect to={`/jacob${window.location.search}${window.location.hash}`} />;
    return <JacobWelcome loginHref={`${basePath}/sign-in?next=%2Fjacob`} />;
  }
  if (normalized === "/guardian-hub" || normalized === "/hub-reference") return <Hub />;

  if (normalized === "/talent-scout" || normalized.startsWith("/talent-scout/")) {
    return <Redirect to={`/kojie-talent-scout${normalized.slice("/talent-scout".length)}${window.location.search}${window.location.hash}`} />;
  }
  const jacobModule = findJacobModule(normalized);
  if (jacobModule) {
    // Each real domain implementation retains its own guards/session bridges.
    // This does not impose QS entitlements on public product information or
    // transfer a QS/local identity into another product's owned records.
    return <AuthProvider><NavLogger /><JacobModuleFrame moduleId={jacobModule.id} clerkProvided={!isOfflineMode} clerkPublishableKey={clerkPubKey} /></AuthProvider>;
  }

  // Installation documentation and source tools only; no private workspace access.
  if (normalized === "/full-hub-install") return <PublicShell><FullHubInstallPage /></PublicShell>;

  if (normalized === "/about") return <CompanyPage path="/about"><About showNavigation={false} /></CompanyPage>;
  if (normalized === "/team") return <PublicShell><Team /></PublicShell>;
  if (normalized === "/family") return <PublicShell><Family /></PublicShell>;
  if (normalized === "/office-governance-demo") return <PublicShell><OfficeGovernanceDemo /></PublicShell>;
  if (normalized === "/rtos-telemetry") return <PublicShell><RtosTelemetry /></PublicShell>;
  if (normalized === "/radiological-survey-demo") return <PublicShell><RadiologicalSurveyDemo /></PublicShell>;
  if (normalized === "/air-monitoring-sandbox") return <PublicShell><AirMonitoringSandbox /></PublicShell>;
  if (normalized === "/trust") return <CompanyPage path="/trust" title="Trust" description="Review deployment options, evidence limits and compliance readiness."><TrustOverview servicesHref={`${basePath}/services`} evidenceHref={`${basePath}/audit-trail`} /></CompanyPage>;
  if (normalized === "/audit-trail") return <CompanyPage path="/audit-trail" title="Evidence" description="Organize work for review and verify signed evidence where supported."><EvidenceOverview evidenceHref="/ai-governance-evidence/" verificationHref="/sovereign-wl-composer/nucleus-verigate" /></CompanyPage>;
  if (normalized === "/nucleus") return <CompanyPage path="/nucleus" title="Nucleus compression" description="Byte-exact data compression and separately attributed video workflows with explicit custody."><NucleusOverview detailHref="/sovereign-wl-composer/launch" integrityHref="/sovereign-wl-composer/nucleus-verigate" /></CompanyPage>;
  if (normalized === "/partners/nls") return <PublicShell><NLSPartner /></PublicShell>;
  if (normalized === "/partners/brown-ai") return <PublicShell><BrownAiPartner /></PublicShell>;
  if (normalized === "/whitelabel-policy") return <PublicShell><WhitelabelPolicy /></PublicShell>;
  if (normalized === "/whitelabel-program") return <PublicShell><WhitelabelProgram /></PublicShell>;
  if (normalized === "/careers") return <PublicShell><Careers /></PublicShell>;
  if (normalized === "/white-label") return <CompanyPage path="/white-label" title="CMMC White Label" description="Protected document exchange for approved testers. Current pilot is non-CUI only; cloud CUI qualification is pending."><WhiteLabelOverview documentsHref={import.meta.env.VITE_WL_DOCUMENTS_WORKSPACE_URL} /></CompanyPage>;
  if (normalized === "/products") return <PublicShell><Products /></PublicShell>;
  if (normalized === "/verigate-squared") return <AuthProvider><VeigateSquaredPricing /></AuthProvider>;
  if (normalized === "/services") return <CompanyPage path="/services" title="Services" description="CMMC and FedRAMP readiness, NIST support, security testing and purpose-built software."><ServicesOverview contactHref="/guardianposse-grid/contact" softwareHref={`${basePath}/products`} /></CompanyPage>;
  if (normalized === "/service-catalogue") return <PublicShell><AuthProvider><Services /></AuthProvider></PublicShell>;
  if (normalized === "/legal") return <PublicShell><Legal /></PublicShell>;
  if (normalized === "/downloads") return <PublicShell><Downloads /></PublicShell>;
  if (normalized === "/baselines") return <AuthProvider><BaselinesHub /></AuthProvider>;
  if (normalized === "/baseline-compare") return <AuthProvider><BaselineCompareHub /></AuthProvider>;
  if (normalized === "/ai-console") return <PublicShell><AuthProvider><AIConsole /></AuthProvider></PublicShell>;
  if (normalized === "/preview/nuclear-hub-current") return <NuclearHubPreview variant="current" />;
  if (normalized === "/preview/nuclear-hub-sharpened") return <NuclearHubPreview variant="sharpened" />;
  if (normalized === "/demo-station") return <DemoStation />;
  if (normalized === "/brown-federal-demo") return <BrownFederalDemo />;
  if (normalized === "/brown-federal-workspace") {
    if (isOfflineMode) return <BrownFederalAccessUnavailable />;
    return <ClerkGate><AuthProvider><BrownFederalWorkspace /></AuthProvider></ClerkGate>;
  }
  if (normalized === "/recruiting") { window.location.href = "/kojie-tools/recruiting"; return null; }
  // In offline mode there is no Clerk — skip sign-in/up pages (they crash
  // without ClerkProvider) and send users straight to the gated app.
  if (!isOfflineMode && normalized.startsWith("/sign-in")) return <SignInPage />;
  if (!isOfflineMode && normalized.startsWith("/sign-up")) return <SignUpPage />;

  return <GatedRouter />;
}

// ── Clerk error boundary ────────────────────────────────────────────────────
// Clerk can throw during initialisation (stale session, key mismatch, network
// failure). Without a boundary React unmounts the whole tree → blank page in
// production. On error we fall back to OfflineApp which still renders every
// public route (hub, calculators, etc.) without auth.
class ClerkErrorBoundary extends React.Component<
  { children: React.ReactNode },
  { failed: boolean }
> {
  constructor(props: { children: React.ReactNode }) {
    super(props);
    this.state = { failed: false };
  }
  static getDerivedStateFromError() { return { failed: true }; }
  componentDidCatch(err: unknown) {
    console.warn("[guardian-qs] Clerk init error — falling back to public mode", err);
  }
  render() {
    if (this.state.failed) return <OfflineApp />;
    return this.props.children;
  }
}

function ClerkProviderWithRoutes() {
  const [currentLocation, setLocation] = useLocation();
  const brownFederalAuth = isBrownFederalAuthFlow();
  const jacobAuth = !brownFederalAuth;

  // The existing root landing document is public, too. Keep the marketing CTA
  // available without initializing identity; Router preserves domain redirects.
  // Private workspace paths still pass through Clerk and the existing gate.
  if (normalizedAppPath(currentLocation) === "/") {
    return <QueryClientProvider client={queryClient}><TooltipProvider>
      <Router /><Toaster />
    </TooltipProvider></QueryClientProvider>;
  }

  // Intentional fixed-reference public demo: renders without Clerk so it stays
  // available when authentication services are unavailable. No gated route is affected.
  if (normalizedAppPath(currentLocation) === "/radiological-survey-demo") {
    return (
      <QueryClientProvider client={queryClient}>
        <TooltipProvider>
          <PublicShell><RadiologicalSurveyDemo /></PublicShell>
          <Toaster />
        </TooltipProvider>
      </QueryClientProvider>
    );
  }

  // Browser-only air-monitoring sandbox. Does not read project APIs, accept
  // device connections, or turn a project query parameter into authorization.
  if (normalizedAppPath(currentLocation) === "/air-monitoring-sandbox") {
    return (
      <QueryClientProvider client={queryClient}>
        <TooltipProvider>
          <PublicShell><AirMonitoringSandbox /></PublicShell>
          <Toaster />
        </TooltipProvider>
      </QueryClientProvider>
    );
  }

  return (
    <ClerkProvider
      publishableKey={clerkPubKey!}
      proxyUrl={clerkProxyUrl}
      appearance={brownFederalAuth ? brownClerkAppearance : clerkAppearance}
      signInUrl={`${basePath}/sign-in`}
      signUpUrl={`${basePath}/sign-up`}
      localization={{
        signIn: {
          start: {
            title: brownFederalAuth ? "Sign in to Brown Federal Services" : jacobAuth ? "Sign in to Jacob" : "Sign in to Guardian QS",
            subtitle: brownFederalAuth ? "Access your connected pilot workspace" : jacobAuth ? "Your projects, connections, actions and history" : "Access your nuclear D&D project workspace",
          },
        },
        signUp: {
          start: {
            title: brownFederalAuth ? "Activate your pilot account" : "Create your account",
            subtitle: brownFederalAuth ? "Create an account, then activate an eligible workspace subscription" : jacobAuth ? "Start in Jacob; existing workspace permissions still apply" : "Start your Guardian QS trial today",
          },
        },
      }}
      routerPush={(to) => setLocation(stripBase(to))}
      routerReplace={(to) => setLocation(stripBase(to), { replace: true })}
    >
      <QueryClientProvider client={queryClient}>
        <TooltipProvider>
          <ClerkQueryClientCacheInvalidator />
            <ContextualOllamaBanner />
          <Switch>
            <Route path="/sign-in/*?" component={SignInPage} />
            <Route path="/sign-up/*?" component={SignUpPage} />
            <Route><Router /></Route>
          </Switch>
          <Toaster />
        </TooltipProvider>
      </QueryClientProvider>
    </ClerkProvider>
  );
}

function OfflineApp() {
  const [location] = useLocation();
  const brownFederalWorkspace = normalizedAppPath(location) === "/brown-federal-workspace";

  return (
    <QueryClientProvider client={queryClient}>
      <TooltipProvider>
        <ContextualOllamaBanner />
        <aside className="border-b p-2 text-sm" aria-label="Local authentication">
          <a href={`${basePath}/local-account`} className="underline">Local account setup / sign-in</a>
          <span> — no Clerk or internet required for local identity; application permissions still apply.</span>
        </aside>
        <Switch>
          <Route>
            {brownFederalWorkspace ? <BrownFederalAccessUnavailable /> : <Router />}
          </Route>
        </Switch>
        <Toaster />
      </TooltipProvider>
    </QueryClientProvider>
  );
}

function App() {
  if (hubAuth.error) return <main className="p-8" role="alert">
    <h1>Application login needs configuration</h1><p>{hubAuth.error}</p>
    <p>No unauthenticated access has been granted. Retry after configuration is restored.</p>
    <button onClick={() => window.location.reload()}>Retry</button>
  </main>;
  return (
    <WouterRouter base={basePath}>
      <PublicCompanyMeta />
      {isOfflineMode ? <LocalOperatorGate apiUrl={`${getApiBase()}/api`} appName="Guardian QS"><OfflineApp /></LocalOperatorGate> : (
        <ClerkErrorBoundary>
          <ClerkProviderWithRoutes />
        </ClerkErrorBoundary>
      )}
    </WouterRouter>
  );
}

export default App;
