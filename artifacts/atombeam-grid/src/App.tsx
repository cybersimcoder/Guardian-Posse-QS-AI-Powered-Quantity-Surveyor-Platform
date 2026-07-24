import { HelmetProvider } from "react-helmet-async";
import { Switch, Route, Router as WouterRouter, useLocation } from "wouter";
import { motion, useReducedMotion } from "framer-motion";
import ExecDeck from "@/pages/ExecDeck";
import { useEffect } from "react";
import { ClerkProvider, useUser } from "@clerk/react";
import { publishableKeyFromHost } from "@clerk/react/internal";
import { initPostHog, identifyUser } from "@/lib/analytics";
import { SignInPromptModal } from "@/components/SignInPromptModal";
import { Header } from "@/components/Header";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { ShieldCheck } from "lucide-react";
import { Toaster } from "@/components/ui/toaster";
import { TooltipProvider } from "@/components/ui/tooltip";
import NotFound from "@/pages/not-found";
import Home from "@/pages/Home";
import Verigate from "@/pages/Verigate";
import BridgeDemo from "@/pages/BridgeDemo";
import CmmcReadiness from "@/pages/CmmcReadiness";
import ReadinessDashboard from "@/pages/ReadinessDashboard";
import RtosGate from "@/pages/RtosGate";
import RtosSdkCheck from "@/pages/RtosSdkCheck";
import RtosCompliance from "@/pages/RtosCompliance";
import Drones from "@/pages/Drones";
import TeamMatrix from "@/pages/TeamMatrix";
import LivePipeline from "@/pages/LivePipeline";
import VerigateIntegration from "@/pages/VerigateIntegration";
import VerigateAtombeam from "@/pages/VerigateAtombeam";
import NeurPacTelemetry from "@/pages/NeurPacTelemetry";
import NeurPacHowItWorks from "@/pages/NeurPacHowItWorks";
import RtosPcm from "@/pages/RtosPcm";
import Maritime from "@/pages/Maritime";
import AccreditationMatrix from "@/pages/AccreditationMatrix";
import ReceiptLedger from "@/pages/ReceiptLedger";
import NeurPacFirstUseCase from "@/pages/NeurPacFirstUseCase";
import NuclearTelemetry from "@/pages/NuclearTelemetry";
import GpNuclearRtos from "@/pages/GpNuclearRtos";
import LinacOpticalLab from "@/pages/LinacOpticalLab";
import SecurityPostureBriefing from "@/pages/SecurityPostureBriefing";
import NeurPacC2Demo from "@/pages/NeurPacC2Demo";
import VerigateReference from "@/pages/VerigateReference";
import NeurPacTestbed from "@/pages/NeurPacTestbed";
import QuantumReadiness from "@/pages/QuantumReadiness";
import NucleusCodec from "@/pages/NucleusCodec";
import NucleusCompression from "@/pages/NucleusCompression";
import NucleusGcq from "@/pages/NucleusGcq";
import NucleusTelemetry from "@/pages/NucleusTelemetry";
import NucleusLlmGovernance from "@/pages/NucleusLlmGovernance";
import NucleusAiIntegrity from "@/pages/NucleusAiIntegrity";
import NucleusDistributedLegal from "@/pages/NucleusDistributedLegal";
import NucleusLegalExecution from "@/pages/NucleusLegalExecution";
import NucleusPrivilegePreservation from "@/pages/NucleusPrivilegePreservation";
import NucleusEvidenceChain from "@/pages/NucleusEvidenceChain";
import NucleusMultiAgent from "@/pages/NucleusMultiAgent";
import NucleusLocalAgent from "@/pages/NucleusLocalAgent";
import NucleusRetroGov from "@/pages/NucleusRetroGov";
import NucleusContinuousGov from "@/pages/NucleusContinuousGov";
import NucleusSupplyChain from "@/pages/NucleusSupplyChain";
import NucleusPostQuantum from "@/pages/NucleusPostQuantum";
import NucleusVideoCodec from "@/pages/NucleusVideoCodec";
import NucleusDeployAuth from "@/pages/NucleusDeployAuth";
import NucleusFederatedGov from "@/pages/NucleusFederatedGov";
import NucleusZkProofs from "@/pages/NucleusZkProofs";
import NucleusImageGov from "@/pages/NucleusImageGov";
import NucleusHumanOversight from "@/pages/NucleusHumanOversight";
import NucleusEmbeddedAi from "@/pages/NucleusEmbeddedAi";
import NucleusOtGov from "@/pages/NucleusOtGov";
import NucleusCodecGov from "@/pages/NucleusCodecGov";
import NucleusNativeCodec from "@/pages/NucleusNativeCodec";
import CodecSovereignty from "@/pages/CodecSovereignty";
import AiGovernerCodec from "@/pages/AiGovernerCodec";
import C2LinkIntelligence from "@/pages/C2LinkIntelligence";
import OnPremAiInference from "@/pages/OnPremAiInference";
import GovernedEvidenceChain from "@/pages/GovernedEvidenceChain";
import NucleusC2Deploy from "@/pages/NucleusC2Deploy";
import NucleusCiGov from "@/pages/NucleusCiGov";
import NucleusZeroclawGov from "@/pages/NucleusZeroclawGov";
import NucleusAuthorityBridge from "@/pages/NucleusAuthorityBridge";
import NucleusSapBridge from "@/pages/NucleusSapBridge";
import NucleusLifecycleSpine from "@/pages/NucleusLifecycleSpine";
import NucleusRecoverySupply from "@/pages/NucleusRecoverySupply";
import NucleusAutonomousUpdate from "@/pages/NucleusAutonomousUpdate";
import NucleusPostQuantumEvidence from "@/pages/NucleusPostQuantumEvidence";
import NucleusFullChainCore from "@/pages/NucleusFullChainCore";
import NucleusFullChainExtended from "@/pages/NucleusFullChainExtended";
import NucleusChangeControl from "@/pages/NucleusChangeControl";
import NucleusIncidentMgmt from "@/pages/NucleusIncidentMgmt";
import NucleusAiGovChain from "@/pages/NucleusAiGovChain";
import NucleusDroneIsrGov from "@/pages/NucleusDroneIsrGov";
import Visualizer from "@/pages/Visualizer";
import NucleusMaritimeGov from "@/pages/NucleusMaritimeGov";
import NucleusVrDomainGov from "@/pages/NucleusVrDomainGov";
import NucleusIsrIntelGov from "@/pages/NucleusIsrIntelGov";
import NucleusCrossDomainOps from "@/pages/NucleusCrossDomainOps";
import NucleusOtAiCommandProv from "@/pages/NucleusOtAiCommandProv";
import NucleusWatchdogGov from "@/pages/NucleusWatchdogGov";
import NucleusPhysicsAi from "@/pages/NucleusPhysicsAi";
import LaserPhotonics from "@/pages/LaserPhotonics";
import NucleusCybersecurity from "@/pages/NucleusCybersecurity";
import NucleusRtosSdk from "@/pages/NucleusRtosSdk";
import GovernanceSpine from "@/pages/GovernanceSpine";
import AiGoverner from "@/pages/AiGoverner";
import AiGovernerCyber from "@/pages/AiGovernerCyber";
import PcmCybersecurity from "@/pages/PcmCybersecurity";
import GpGovernerCouncil from "@/pages/GpGovernerCouncil";
import AiGovernerRtos from "@/pages/AiGovernerRtos";
import AiGovernerRtosMaritime from "@/pages/AiGovernerRtosMaritime";
import NucleusAiGovernerRtos from "@/pages/NucleusAiGovernerRtos";
import AiGovernerRtosFips from "@/pages/AiGovernerRtosFips";
import AiGovernerGovernance from "@/pages/AiGovernerGovernance";
import AiGovernerDeployment from "@/pages/AiGovernerDeployment";
import LegalAiGovernerBridge from "@/pages/LegalAiGovernerBridge";
import SpiderClaw from "@/pages/SpiderClaw";
import SpiderClawAutoReport from "@/pages/SpiderClawAutoReport";
import ContinuousAto from "@/pages/ContinuousAto";
import FedAtoPackage from "@/pages/FedAtoPackage";
import AtoRoiCalculator from "@/pages/AtoRoiCalculator";
import CyberInsurance from "@/pages/CyberInsurance";
import CmmcC3pao from "@/pages/CmmcC3pao";
import ItarProvenance from "@/pages/ItarProvenance";
import PatentWall from "@/pages/PatentWall";
import OnPremDeploy from "@/pages/OnPremDeploy";
import OfflineGovernanceProof from "@/pages/OfflineGovernanceProof";
import OfflineBusinessOps from "@/pages/OfflineBusinessOps";
import ComplianceAgentDashboard from "@/pages/ComplianceAgentDashboard";
import OfflineComplianceChain from "@/pages/OfflineComplianceChain";
import GpRtosCore from "@/pages/GpRtosCore";
import RtosAgnosticWrapper from "@/pages/RtosAgnosticWrapper";
import LocalTrainingGovernance from "@/pages/LocalTrainingGovernance";
import NucleusOtComplyBridge from "@/pages/NucleusOtComplyBridge";
import NeurPacFieldTopology from "@/pages/NeurPacFieldTopology";
import NucleusRtosMaritime from "@/pages/NucleusRtosMaritime";
import NucleusNuclearRtos from "@/pages/NucleusNuclearRtos";
import NuclearRtosSecurity from "@/pages/NuclearRtosSecurity";
import LwqpCheckpointVerifier from "@/pages/LwqpCheckpointVerifier";
import CyberAiGovernance from "@/pages/CyberAiGovernance";
import WaterConservation from "@/pages/WaterConservation";
import NuclearWaterWells from "@/pages/NuclearWaterWells";
import ZeroClaw from "@/pages/ZeroClaw";
import ScadaChain from "@/pages/ScadaChain";
import DroneSwarm from "@/pages/DroneSwarm";
import MedicalDevice from "@/pages/MedicalDevice";
import AcousticUltrasoundChain from "@/pages/AcousticUltrasoundChain";
import PowerGrid from "@/pages/PowerGrid";
import ElectricalGridChain from "@/pages/ElectricalGridChain";
import DataCenterChain from "@/pages/DataCenterChain";
import ChangeControlChain from "@/pages/ChangeControlChain";
import FullChainAudit from "@/pages/FullChainAudit";
import AutonomousVehicle from "@/pages/AutonomousVehicle";
import WaterTreatment from "@/pages/WaterTreatment";
import RaptorChain from "@/pages/RaptorChain";
import WaterDeluge from "@/pages/WaterDeluge";
import StarshipLoading from "@/pages/StarshipLoading";
import MaritimeChain from "@/pages/MaritimeChain";
import BvlosChain from "@/pages/BvlosChain";
import ColoradoRiver from "@/pages/ColoradoRiver";
import RailroadChain from "@/pages/RailroadChain";
import FoodSafetyChain from "@/pages/FoodSafetyChain";
import BridgeChain from "@/pages/BridgeChain";
import AiGovernanceChain from "@/pages/AiGovernanceChain";
import TrainingDataChain from "@/pages/TrainingDataChain";
import ModelDriftChain from "@/pages/ModelDriftChain";
import AiExplainabilityChain from "@/pages/AiExplainabilityChain";
import AiIncidentChain from "@/pages/AiIncidentChain";
import AiProcurementChain from "@/pages/AiProcurementChain";
import PcmCalculators from "@/pages/PcmCalculators";
import PipelineLeakChain from "@/pages/PipelineLeakChain";
import SeismicChain from "@/pages/SeismicChain";
import PqMessenger from "@/pages/PqMessenger";
import SecureCommsHub from "@/pages/SecureCommsHub";
import PqcVideoStreamHub from "@/pages/PqcVideoStreamHub"; // FAM-VC
import PqMessengerBridgePage from "@/pages/PqMessengerBridgePage"; // Governance Bridge
import AiGovGraphicA from "@/pages/AiGovGraphicA";
import AiGovGraphicB from "@/pages/AiGovGraphicB";
import AiGovGraphicC from "@/pages/AiGovGraphicC";
import AiGovKernel from "@/pages/AiGovKernel";
import VcgIntegration from "@/pages/VcgIntegration";
import VcgSdk from "@/pages/VcgSdk";
import OtGovern from "@/pages/OtGovern";
import GoverBenchmark from "@/pages/GoverBenchmark";
import InferenceCrta from "@/pages/InferenceCrta";
import PqcManifest from "@/pages/PqcManifest";
import HumanoidRobot from "@/pages/HumanoidRobot";
import HumanoidRobotSpec from "@/pages/HumanoidRobotSpec";
import HumanoidBridge from "@/pages/HumanoidBridge";
import HumanoidGovernance from "@/pages/HumanoidGovernance";
import HumanoidRtos from "@/pages/HumanoidRtos";
import HumanoidDemo from "@/pages/HumanoidDemo";
import Prosthetics from "@/pages/Prosthetics";
import SurgicalRobot from "@/pages/SurgicalRobot";
import SpaceRobot from "@/pages/SpaceRobot";
import PcmBot from "@/pages/PcmBot";
import PcmBotRoi from "@/pages/PcmBotRoi";
import RoiSpace from "@/pages/RoiSpace";
import RoiNuclear from "@/pages/RoiNuclear";
import RoiAutomotive from "@/pages/RoiAutomotive";
import RoiSubsea from "@/pages/RoiSubsea";
import RoiVr from "@/pages/RoiVr";
import RoiRecruiting from "@/pages/RoiRecruiting";
import UnderwaterRov from "@/pages/UnderwaterRov";
import AuthorityContinuity from "@/pages/AuthorityContinuity";
import OtComplianceL2 from "@/pages/OtComplianceL2";
import Soc2Readiness from "@/pages/Soc2Readiness";
import BrownAiFde from "@/pages/BrownAiFde";
import CmmcL1Readiness from "@/pages/CmmcL1Readiness";
import GovernedDistribution from "@/pages/GovernedDistribution";
import GetSpiderclaw from "@/pages/GetSpiderclaw";
import OtNetworkDefense from "@/pages/OtNetworkDefense";
import OtGapBridge from "@/pages/OtGapBridge";
import AiGovernanceEvidence from "@/pages/AiGovernanceEvidence";
import ConfigMgmtEvidence from "@/pages/ConfigMgmtEvidence";
import IncidentResponseEvidence from "@/pages/IncidentResponseEvidence";
import ItOtBridgeEvidence from "@/pages/ItOtBridgeEvidence";
import DistributedArchEvidence from "@/pages/DistributedArchEvidence";
import NeurPacDeploymentEvidence from "@/pages/NeurPacDeploymentEvidence";
import NeurPacOperationalEvidence from "@/pages/NeurPacOperationalEvidence";
import RecoveryVerificationEvidence from "@/pages/RecoveryVerificationEvidence";
import AutonomousUpdateEvidence from "@/pages/AutonomousUpdateEvidence";
import SupplyChainEvidence from "@/pages/SupplyChainEvidence";
import PqcMigrationEvidence from "@/pages/PqcMigrationEvidence";
import SpecialAccessPrograms from "@/pages/SpecialAccessPrograms";
import FipsReadiness from "@/pages/FipsReadiness";
import OtManagedCompliance from "@/pages/OtManagedCompliance";
import SbirCapability from "@/pages/SbirCapability";
import SapCapabilityBrief from "@/pages/SapCapabilityBrief";
import VerigateLawEnforcement from "@/pages/VerigateLawEnforcement";
import LawComplianceBridge from "@/pages/LawComplianceBridge";
import AiGovernanceRoadmap from "@/pages/AiGovernanceRoadmap";
import GovernanceCoherence from "@/pages/GovernanceCoherence";
import PrecisionEvidenceProtocol from "@/pages/PrecisionEvidenceProtocol";
import WsvContinuity from "@/pages/WsvContinuity";
import VrFrameAnchor from "@/pages/VrFrameAnchor";
import OperatorTestimonyReceipt from "@/pages/OperatorTestimonyReceipt";
import SatelliteRelayNode from "@/pages/SatelliteRelayNode";
import SatelliteTelemetry from "@/pages/SatelliteTelemetry";
import MaritimeMeshRelay from "@/pages/MaritimeMeshRelay";
import ReviewAuthorityAccess from "@/pages/ReviewAuthorityAccess";
import OrbitalReconvergence from "@/pages/OrbitalReconvergence";
import ElectronicWarfareChain from "@/pages/ElectronicWarfareChain";
import DarkMissionReceipt from "@/pages/DarkMissionReceipt";
import MissionCoveragePlan from "@/pages/MissionCoveragePlan";
import MultinationalRelayBridge from "@/pages/MultinationalRelayBridge";
import EmergencyRecoveryReceipt from "@/pages/EmergencyRecoveryReceipt";
import MissionAmendmentReceipt from "@/pages/MissionAmendmentReceipt";
import CivilianRelayAuth from "@/pages/CivilianRelayAuth";
import TamperEvidenceReceipt from "@/pages/TamperEvidenceReceipt";
import ThermalFrameChain from "@/pages/ThermalFrameChain";
import AcousticSensorReceipt from "@/pages/AcousticSensorReceipt";
import AiInferenceGovernance from "@/pages/AiInferenceGovernance";
import Contact from "@/pages/Contact";
import VrAiAccountability from "@/pages/VrAiAccountability";
import AiMissionAuth from "@/pages/AiMissionAuth";
import AiGovernanceContinuity from "@/pages/AiGovernanceContinuity";
import DroneSwarmAiGovernance from "@/pages/DroneSwarmAiGovernance";
import InfrastructureAiGovernance from "@/pages/InfrastructureAiGovernance";
import LegalAiGovernance from "@/pages/LegalAiGovernance";
import NuclearAiGovernance from "@/pages/NuclearAiGovernance";
import AiGovernancePentest from "@/pages/AiGovernancePentest";
import Layer2TopologyForensics from "@/pages/Layer2TopologyForensics";
import RingTopologyAgentReceipt from "@/pages/RingTopologyAgentReceipt";
import AisTrackIntegrity from "@/pages/AisTrackIntegrity";
import SatelliteObservedDarkReceipt from "@/pages/SatelliteObservedDarkReceipt";
import LifecycleEvidenceSpine from "@/pages/LifecycleEvidenceSpine";
import NuclearCap from "@/pages/NuclearCap";
import RadconFieldReceipts from "@/pages/RadconFieldReceipts";
import AlaraDoseChain from "@/pages/AlaraDoseChain";
import Cfr5059Screen from "@/pages/Cfr5059Screen";
import LicenseTerminationChain from "@/pages/LicenseTerminationChain";
import DecomCostAssurance from "@/pages/DecomCostAssurance";
import SilFunctionalSafety from "@/pages/SilFunctionalSafety";
import LopaProcessSafety from "@/pages/LopaProcessSafety";
import AlarmManagementChain from "@/pages/AlarmManagementChain";
import Isa62443LoopChain from "@/pages/Isa62443LoopChain";
import WorkPermitReceiptChain from "@/pages/WorkPermitReceiptChain";
import DataReleaseAuthorizationReceipt from "@/pages/DataReleaseAuthorizationReceipt";
import CrossSiteLineageImprint from "@/pages/CrossSiteLineageImprint";
import CrossSpineNormalizationReceipt from "@/pages/CrossSpineNormalizationReceipt";
import AirSeaEvidenceFusionReceipt from "@/pages/AirSeaEvidenceFusionReceipt";
import VesselLaunchedDroneAuthorizationReceipt from "@/pages/VesselLaunchedDroneAuthorizationReceipt";
import MaritimeExclusionZoneDroneReceipt from "@/pages/MaritimeExclusionZoneDroneReceipt";
import SecureMeetLanding from "@/pages/SecureMeet/Landing";
import SecureMeetPreJoin from "@/pages/SecureMeet/PreJoin";
import SecureMeetRoom from "@/pages/SecureMeet/Room";
import RiskRegister from "@/pages/RiskRegister";
import ComplianceHub from "@/pages/ComplianceHub";
import PolicyLibrary from "@/pages/PolicyLibrary";

const queryClient = new QueryClient();

function ScrollToTop() {
  const [location] = useLocation();
  useEffect(() => { window.scrollTo(0, 0); }, [location]);
  return null;
}

function Router() {
  const [location] = useLocation();
  return (
    <>
      <ScrollToTop />
      <Header />
    <div className="pt-20 md:pt-32">
    <Switch>
      <Route path="/exec-deck" component={ExecDeck} />
      <Route path="/" component={Home} />
      <Route path="/verigate" component={Verigate} />
      <Route path="/verigate-integration" component={VerigateIntegration} />
      <Route path="/verigate-atombeam" component={VerigateAtombeam} />
      <Route path="/neurpac-telemetry" component={NeurPacTelemetry} />
      <Route path="/neurpac-how-it-works" component={NeurPacHowItWorks} />
      <Route path="/rtospcm" component={RtosPcm} />
      <Route path="/maritime" component={Maritime} />
      <Route path="/accreditation" component={AccreditationMatrix} />
      <Route path="/pipeline" component={LivePipeline} />
      <Route path="/bridge" component={BridgeDemo} />
      <Route path="/cmmc" component={CmmcReadiness} />
      <Route path="/readiness" component={ReadinessDashboard} />
      <Route path="/rtos" component={RtosGate} />
      <Route path="/rtos-compliance" component={RtosCompliance} />
      <Route path="/rtos-sdk" component={RtosSdkCheck} />
      <Route path="/drones" component={Drones} />
      <Route path="/team" component={TeamMatrix} />
      <Route path="/contact" component={Contact} />
      <Route path="/receipts" component={ReceiptLedger} />
      <Route path="/verigate-first-use-case" component={NeurPacFirstUseCase} />
      <Route path="/nuclear-telemetry" component={NuclearTelemetry} />
      <Route path="/gpnuclear-rtos" component={GpNuclearRtos} />
      <Route path="/linac" component={LinacOpticalLab} />
      <Route path="/security-briefing" component={SecurityPostureBriefing} />
      <Route path="/neurpac-c2" component={NeurPacC2Demo} />
      <Route path="/verigate-reference" component={VerigateReference} />
      <Route path="/neurpac-testbed" component={NeurPacTestbed} />
      <Route path="/quantum-readiness" component={QuantumReadiness} />
      <Route path="/lwqp-checkpoint" component={LwqpCheckpointVerifier} />
      <Route path="/cyber-ai-governance" component={CyberAiGovernance} />
      <Route path="/water-conservation" component={WaterConservation} />
      <Route path="/nuclear-water-wells" component={NuclearWaterWells} />
      <Route path="/zeroclaw" component={ZeroClaw} />
      <Route path="/scada-chain" component={ScadaChain} />
      <Route path="/ot-compliance-l2" component={OtComplianceL2} />
      <Route path="/soc2-readiness" component={Soc2Readiness} />
      <Route path="/brown-ai-fde" component={BrownAiFde} />
      <Route path="/cmmc-l1-readiness" component={CmmcL1Readiness} />
      <Route path="/governed-distribution" component={GovernedDistribution} />
      <Route path="/get-spiderclaw" component={GetSpiderclaw} />
      <Route path="/visualizer" component={Visualizer} />
      <Route path="/ot-network-defense" component={OtNetworkDefense} />
      <Route path="/ot-gap-bridge" component={OtGapBridge} />
      <Route path="/ai-governance-evidence" component={AiGovernanceEvidence} />
      <Route path="/config-mgmt-evidence" component={ConfigMgmtEvidence} />
      <Route path="/incident-response-evidence" component={IncidentResponseEvidence} />
      <Route path="/it-ot-bridge" component={ItOtBridgeEvidence} />
      <Route path="/distributed-arch" component={DistributedArchEvidence} />
      <Route path="/neurpac-deployment" component={NeurPacDeploymentEvidence} />
      <Route path="/neurpac-operational" component={NeurPacOperationalEvidence} />
      <Route path="/recovery-verification" component={RecoveryVerificationEvidence} />
      <Route path="/autonomous-update" component={AutonomousUpdateEvidence} />
      <Route path="/supply-chain-evidence" component={SupplyChainEvidence} />
      <Route path="/pqc-migration-evidence" component={PqcMigrationEvidence} />
      <Route path="/special-access-programs" component={SpecialAccessPrograms} />
      <Route path="/fips-readiness" component={FipsReadiness} />
      <Route path="/ot-managed-compliance" component={OtManagedCompliance} />
      <Route path="/sbir-capability" component={SbirCapability} />
      <Route path="/sap-capability-brief" component={SapCapabilityBrief} />
      <Route path="/verigate-law-enforcement" component={VerigateLawEnforcement} />
      <Route path="/law-compliance-bridge" component={LawComplianceBridge} />
      <Route path="/ai-governance-roadmap" component={AiGovernanceRoadmap} />
      <Route path="/governance-coherence" component={GovernanceCoherence} />
      <Route path="/precision-evidence-protocol" component={PrecisionEvidenceProtocol} />
      <Route path="/wsv-continuity" component={WsvContinuity} />
      <Route path="/vr-frame-anchor" component={VrFrameAnchor} />
      <Route path="/operator-testimony-receipt" component={OperatorTestimonyReceipt} />
      <Route path="/satellite-relay-node" component={SatelliteRelayNode} />
      <Route path="/maritime-mesh-relay" component={MaritimeMeshRelay} />
      <Route path="/review-authority-access" component={ReviewAuthorityAccess} />
      <Route path="/orbital-reconvergence" component={OrbitalReconvergence} />
      <Route path="/electronic-warfare-chain" component={ElectronicWarfareChain} />
      <Route path="/dark-mission-receipt" component={DarkMissionReceipt} />
      <Route path="/mission-coverage-plan" component={MissionCoveragePlan} />
      <Route path="/multinational-relay-bridge" component={MultinationalRelayBridge} />
      <Route path="/emergency-recovery-receipt" component={EmergencyRecoveryReceipt} />
      <Route path="/mission-amendment-receipt" component={MissionAmendmentReceipt} />
      <Route path="/civilian-relay-auth" component={CivilianRelayAuth} />
      <Route path="/tamper-evidence-receipt" component={TamperEvidenceReceipt} />
      <Route path="/thermal-frame-chain" component={ThermalFrameChain} />
      <Route path="/acoustic-sensor-receipt" component={AcousticSensorReceipt} />
      <Route path="/ai-inference-governance" component={AiInferenceGovernance} />
      <Route path="/vr-ai-accountability" component={VrAiAccountability} />
      <Route path="/ai-mission-auth" component={AiMissionAuth} />
      <Route path="/ai-governance-continuity" component={AiGovernanceContinuity} />
      <Route path="/drone-swarm-ai-governance" component={DroneSwarmAiGovernance} />
      <Route path="/infrastructure-ai-governance" component={InfrastructureAiGovernance} />
      <Route path="/legal-ai-governance" component={LegalAiGovernance} />
      <Route path="/legal-ai-governer-bridge" component={LegalAiGovernerBridge} />
      <Route path="/nuclear-ai-governance" component={NuclearAiGovernance} />
      <Route path="/ai-governance-pentest" component={AiGovernancePentest} />
      <Route path="/layer2-topology-forensics" component={Layer2TopologyForensics} />
      <Route path="/ring-topology-agent-receipt" component={RingTopologyAgentReceipt} />
      <Route path="/ais-track-integrity" component={AisTrackIntegrity} />
      <Route path="/satellite-observed-dark" component={SatelliteObservedDarkReceipt} />
      <Route path="/satellite-telemetry" component={SatelliteTelemetry} />
      <Route path="/nuclear-cap" component={NuclearCap} />
      <Route path="/radcon-field-receipts" component={RadconFieldReceipts} />
      <Route path="/alara-dose-chain" component={AlaraDoseChain} />
      <Route path="/cfr-50-59-screen" component={Cfr5059Screen} />
      <Route path="/license-termination-chain" component={LicenseTerminationChain} />
      <Route path="/decom-cost-assurance" component={DecomCostAssurance} />
      <Route path="/sil-functional-safety" component={SilFunctionalSafety} />
      <Route path="/lopa-process-safety" component={LopaProcessSafety} />
      <Route path="/alarm-management-chain" component={AlarmManagementChain} />
      <Route path="/isa-62443-loop-chain" component={Isa62443LoopChain} />
      <Route path="/lifecycle-evidence-spine" component={LifecycleEvidenceSpine} />
      <Route path="/work-permit-receipt-chain" component={WorkPermitReceiptChain} />
      <Route path="/data-release-authorization" component={DataReleaseAuthorizationReceipt} />
      <Route path="/cross-site-lineage-imprint" component={CrossSiteLineageImprint} />
      <Route path="/cross-spine-normalization" component={CrossSpineNormalizationReceipt} />
      <Route path="/air-sea-evidence-fusion" component={AirSeaEvidenceFusionReceipt} />
      <Route path="/vessel-launched-drone-auth" component={VesselLaunchedDroneAuthorizationReceipt} />
      <Route path="/maritime-exclusion-zone-drone" component={MaritimeExclusionZoneDroneReceipt} />
      <Route path="/drone-swarm" component={DroneSwarm} />
      <Route path="/medical-device-chain" component={MedicalDevice} />
      <Route path="/acoustic-ultrasound-chain" component={AcousticUltrasoundChain} />
      <Route path="/power-grid-chain" component={PowerGrid} />
      <Route path="/electrical-grid-chain" component={ElectricalGridChain} />
      <Route path="/data-center-chain" component={DataCenterChain} />
      <Route path="/change-control-chain" component={ChangeControlChain} />
      <Route path="/full-chain-audit" component={FullChainAudit} />
      <Route path="/av-chain" component={AutonomousVehicle} />
      <Route path="/water-treatment-chain" component={WaterTreatment} />
      <Route path="/raptor-chain" component={RaptorChain} />
      <Route path="/water-deluge-chain" component={WaterDeluge} />
      <Route path="/starship-loading-chain" component={StarshipLoading} />
      <Route path="/maritime-chain" component={MaritimeChain} />
      <Route path="/bvlos-chain" component={BvlosChain} />
      <Route path="/colorado-river-chain" component={ColoradoRiver} />
      <Route path="/railroad-chain" component={RailroadChain} />
      <Route path="/food-safety-chain" component={FoodSafetyChain} />
      <Route path="/bridge-chain" component={BridgeChain} />
      <Route path="/ai-governance-chain" component={AiGovernanceChain} />
      <Route path="/training-data-chain" component={TrainingDataChain} />
      <Route path="/model-drift-chain" component={ModelDriftChain} />
      <Route path="/ai-explainability-chain" component={AiExplainabilityChain} />
      <Route path="/ai-incident-chain" component={AiIncidentChain} />
      <Route path="/ai-procurement-chain" component={AiProcurementChain} />
      <Route path="/pcm-calculators" component={PcmCalculators} />
      <Route path="/pipeline-leak-chain" component={PipelineLeakChain} />
      <Route path="/seismic-chain" component={SeismicChain} />
      <Route path="/pq-messenger" component={PqMessenger} />
      <Route path="/secure-comms" component={SecureCommsHub} />
      <Route path="/pqc-video-stream" component={PqcVideoStreamHub} />
      <Route path="/pq-messenger-bridge" component={PqMessengerBridgePage} />
      <Route path="/secure-meet" component={SecureCommsHub} />
      <Route path="/secure-meet/start" component={SecureMeetLanding} />
      <Route path="/secure-meet/prejoin/:roomId" component={SecureMeetPreJoin} />
      <Route path="/secure-meet/room/:roomId" component={SecureMeetRoom} />
      <Route path="/ai-gov-graphic-a" component={AiGovGraphicA} />
      <Route path="/ai-gov-graphic-b" component={AiGovGraphicB} />
      <Route path="/ai-gov-graphic-c" component={AiGovGraphicC} />
      <Route path="/ai-governance-kernel" component={AiGovKernel} />
      <Route path="/vcg-integration" component={VcgIntegration} />
      <Route path="/vcg-sdk" component={VcgSdk} />
      <Route path="/ot-govern" component={OtGovern} />
      <Route path="/govern-benchmark" component={GoverBenchmark} />
      <Route path="/inference-crta" component={InferenceCrta} />
      <Route path="/pqc-manifest" component={PqcManifest} />
      <Route path="/pcm-humanoid" component={HumanoidRobot} />
      <Route path="/pcm-humanoid-spec" component={HumanoidRobotSpec} />
      <Route path="/pcm-humanoid-bridge" component={HumanoidBridge} />
      <Route path="/pcm-humanoid-governance" component={HumanoidGovernance} />
      <Route path="/pcm-humanoid-rtos" component={HumanoidRtos} />
      <Route path="/pcm-humanoid-demo" component={HumanoidDemo} />
      <Route path="/pcm-prosthetics" component={Prosthetics} />
      <Route path="/pcm-surgical" component={SurgicalRobot} />
      <Route path="/pcm-space-robots" component={SpaceRobot} />
      <Route path="/pcm-bot" component={PcmBot} />
      <Route path="/pcm-bot-roi" component={PcmBotRoi} />
      <Route path="/roi-space" component={RoiSpace} />
      <Route path="/roi-nuclear" component={RoiNuclear} />
      <Route path="/roi-automotive" component={RoiAutomotive} />
      <Route path="/roi-subsea" component={RoiSubsea} />
      <Route path="/roi-vr" component={RoiVr} />
      <Route path="/roi-recruiting" component={RoiRecruiting} />
      <Route path="/pcm-underwater-rov" component={UnderwaterRov} />
      <Route path="/pcm-authority-continuity" component={AuthorityContinuity} />
      <Route path="/nucleus-codec" component={NucleusCodec} />
      <Route path="/nucleus-compression" component={NucleusCompression} />
      <Route path="/nucleus-gcq" component={NucleusGcq} />
      <Route path="/nucleus-telemetry" component={NucleusTelemetry} />
      <Route path="/nucleus-llm-governance" component={NucleusLlmGovernance} />
      <Route path="/nucleus-ai-integrity" component={NucleusAiIntegrity} />
      <Route path="/nucleus-distributed-legal" component={NucleusDistributedLegal} />
      <Route path="/nucleus-legal-execution" component={NucleusLegalExecution} />
      <Route path="/nucleus-privilege-preservation" component={NucleusPrivilegePreservation} />
      <Route path="/nucleus-evidence-chain" component={NucleusEvidenceChain} />
      <Route path="/nucleus-multi-agent" component={NucleusMultiAgent} />
      <Route path="/nucleus-local-agent" component={NucleusLocalAgent} />
      <Route path="/nucleus-retro-gov" component={NucleusRetroGov} />
      <Route path="/nucleus-continuous-gov" component={NucleusContinuousGov} />
      <Route path="/nucleus-supply-chain" component={NucleusSupplyChain} />
      <Route path="/nucleus-post-quantum" component={NucleusPostQuantum} />
      <Route path="/nucleus-video-codec" component={NucleusVideoCodec} />
      <Route path="/nucleus-deployment-auth" component={NucleusDeployAuth} />
      <Route path="/nucleus-federated-gov" component={NucleusFederatedGov} />
      <Route path="/nucleus-zk-proofs" component={NucleusZkProofs} />
      <Route path="/nucleus-image-gov" component={NucleusImageGov} />
      <Route path="/nucleus-human-oversight" component={NucleusHumanOversight} />
      <Route path="/nucleus-embedded-ai" component={NucleusEmbeddedAi} />
      <Route path="/nucleus-ot-gov" component={NucleusOtGov} />
      <Route path="/nucleus-codec-gov" component={NucleusCodecGov} />
      <Route path="/nucleus-native-codec" component={NucleusNativeCodec} />
      <Route path="/codec-sovereignty" component={CodecSovereignty} />
      <Route path="/ai-governed-compression" component={AiGovernerCodec} />
      <Route path="/c2-link-intelligence" component={C2LinkIntelligence} />
      <Route path="/on-prem-ai-inference" component={OnPremAiInference} />
      <Route path="/governed-evidence-chain" component={GovernedEvidenceChain} />
      <Route path="/nucleus-c2-deploy" component={NucleusC2Deploy} />
      <Route path="/nucleus-ci-gov" component={NucleusCiGov} />
      <Route path="/nucleus-zeroclaw-gov" component={NucleusZeroclawGov} />
      <Route path="/nucleus-authority-bridge" component={NucleusAuthorityBridge} />
      <Route path="/nucleus-sap-bridge" component={NucleusSapBridge} />
      <Route path="/nucleus-lifecycle-spine" component={NucleusLifecycleSpine} />
      <Route path="/nucleus-recovery-supply" component={NucleusRecoverySupply} />
      <Route path="/nucleus-autonomous-update" component={NucleusAutonomousUpdate} />
      <Route path="/nucleus-pq-evidence" component={NucleusPostQuantumEvidence} />
      <Route path="/nucleus-full-chain-core" component={NucleusFullChainCore} />
      <Route path="/nucleus-full-chain-extended" component={NucleusFullChainExtended} />
      <Route path="/nucleus-change-control" component={NucleusChangeControl} />
      <Route path="/nucleus-incident-mgmt" component={NucleusIncidentMgmt} />
      <Route path="/nucleus-ai-gov-chain" component={NucleusAiGovChain} />
      <Route path="/nucleus-drone-isr-gov" component={NucleusDroneIsrGov} />
      <Route path="/nucleus-maritime-gov" component={NucleusMaritimeGov} />
      <Route path="/nucleus-vr-domain-gov" component={NucleusVrDomainGov} />
      <Route path="/nucleus-isr-intel-gov" component={NucleusIsrIntelGov} />
      <Route path="/nucleus-cross-domain-ops" component={NucleusCrossDomainOps} />
      <Route path="/nucleus-ot-ai-command" component={NucleusOtAiCommandProv} />
      <Route path="/nucleus-watchdog-gov" component={NucleusWatchdogGov} />
      <Route path="/watchdog-governance" component={NucleusWatchdogGov} />
      <Route path="/nucleus-physics-ai" component={NucleusPhysicsAi} />
      <Route path="/physics-informed-ai" component={NucleusPhysicsAi} />
      <Route path="/nucleus-otcomply-bridge" component={NucleusOtComplyBridge} />
      <Route path="/laser-photonics" component={LaserPhotonics} />
      <Route path="/nucleus-cybersecurity" component={NucleusCybersecurity} />
      <Route path="/nucleus-rtos-sdk" component={NucleusRtosSdk} />
      <Route path="/governance-spine" component={GovernanceSpine} />
      <Route path="/ai-governer" component={AiGoverner} />
      <Route path="/aigoverner-governance" component={AiGovernerGovernance} />
      <Route path="/ai-governer-deployment" component={AiGovernerDeployment} />
      <Route path="/ai-governer-cyber" component={AiGovernerCyber} />
      <Route path="/pcm-cybersecurity" component={PcmCybersecurity} />
      <Route path="/gp-governer-council" component={GpGovernerCouncil} />
      <Route path="/aigoverner-rtos" component={AiGovernerRtos} />
      <Route path="/aigoverner-rtos-maritime" component={AiGovernerRtosMaritime} />
      <Route path="/aigoverner-rtos-fips" component={AiGovernerRtosFips} />
      <Route path="/nucleus-aigoverner-rtos" component={NucleusAiGovernerRtos} />
      <Route path="/spiderclaw" component={SpiderClaw} />
      <Route path="/spiderclaw-autoreport" component={SpiderClawAutoReport} />
      <Route path="/continuous-ato" component={ContinuousAto} />
      <Route path="/fed-ato-package" component={FedAtoPackage} />
      <Route path="/ato-roi-calculator" component={AtoRoiCalculator} />
      <Route path="/cyber-insurance" component={CyberInsurance} />
      <Route path="/cmmc-c3pao" component={CmmcC3pao} />
      <Route path="/itar-provenance" component={ItarProvenance} />
      <Route path="/patent-wall" component={PatentWall} />
      <Route path="/on-prem-deploy" component={OnPremDeploy} />
      <Route path="/offline-governance-proof" component={OfflineGovernanceProof} />
      <Route path="/offline-business-ops" component={OfflineBusinessOps} />
      <Route path="/bo-agent-dashboard" component={ComplianceAgentDashboard} />
      <Route path="/offline-compliance-chain" component={OfflineComplianceChain} />
      <Route path="/gp-rtos" component={GpRtosCore} />
      <Route path="/rtos-agnostic-wrapper" component={RtosAgnosticWrapper} />
      <Route path="/local-training-governance" component={LocalTrainingGovernance} />
      <Route path="/nucleus-field-topology" component={NeurPacFieldTopology} />
      <Route path="/nucleus-rtos-maritime" component={NucleusRtosMaritime} />
      <Route path="/nucleus-nuclear-rtos" component={NucleusNuclearRtos} />
      <Route path="/nuclear-rtos-security" component={NuclearRtosSecurity} />
      <Route path="/risk-register" component={RiskRegister} />
      <Route path="/compliance-hub" component={ComplianceHub} />
      <Route path="/policy-library" component={PolicyLibrary} />
      <Route component={NotFound} />
    </Switch>
    </div>
    </>
  );
}

const clerkPubKey = publishableKeyFromHost(
  window.location.hostname,
  import.meta.env.VITE_CLERK_PUBLISHABLE_KEY,
);
initPostHog();

function PostHogIdentifier() {
  const { user, isSignedIn } = useUser();
  useEffect(() => {
    if (isSignedIn && user) {
      identifyUser(user.id, {
        email: user.primaryEmailAddress?.emailAddress,
        name: user.fullName ?? undefined,
        app: "atombeam-grid",
      });
    }
  }, [isSignedIn, user]);
  return null;
}

// ── Global ambient background — floating orbs in GP brand colors ────────────
// Elevates every page at once: deep navy + neon cyan/electric-blue/violet/amber.
// Respects prefers-reduced-motion. z-index kept at -1 so it never captures clicks.
function GlobalAmbientBg() {
  const reduce = useReducedMotion();
  return (
    <div className="fixed inset-0 -z-10 overflow-hidden pointer-events-none" aria-hidden="true">
      {/* Neon cyan — top-left */}
      <motion.div
        className="absolute -top-48 -left-48 w-[700px] h-[700px] rounded-full blur-[160px]"
        style={{ background: "rgba(0,229,255,0.11)" }}
        animate={reduce ? undefined : { x: [0, 72, 0], y: [0, 48, 0] }}
        transition={{ duration: 26, repeat: Infinity, ease: "easeInOut" }}
      />
      {/* Electric blue — top-right */}
      <motion.div
        className="absolute -top-32 right-[-180px] w-[620px] h-[620px] rounded-full blur-[150px]"
        style={{ background: "rgba(10,166,241,0.09)" }}
        animate={reduce ? undefined : { x: [0, -60, 0], y: [0, 65, 0] }}
        transition={{ duration: 31, repeat: Infinity, ease: "easeInOut" }}
      />
      {/* Violet — bottom-center (crypto/chain accent) */}
      <motion.div
        className="absolute bottom-[-220px] left-1/3 w-[600px] h-[600px] rounded-full blur-[150px]"
        style={{ background: "rgba(124,58,237,0.08)" }}
        animate={reduce ? undefined : { x: [0, 44, 0], y: [0, -44, 0] }}
        transition={{ duration: 36, repeat: Infinity, ease: "easeInOut" }}
      />
      {/* Amber gold — mid-right (patent/mission accent) */}
      <motion.div
        className="absolute top-1/3 right-[-140px] w-[500px] h-[500px] rounded-full blur-[140px]"
        style={{ background: "rgba(251,191,36,0.06)" }}
        animate={reduce ? undefined : { x: [0, -50, 0], y: [0, 82, 0] }}
        transition={{ duration: 29, repeat: Infinity, ease: "easeInOut" }}
      />
    </div>
  );
}

function AppInner() {
  return (
    <QueryClientProvider client={queryClient}>
      <TooltipProvider>
        <WouterRouter base={import.meta.env.BASE_URL.replace(/\/$/, "")}>
          <GlobalAmbientBg />
          <div className="pcm-grid-bg" aria-hidden="true" />
          <Router />
          <footer className="border-t border-border bg-background pt-8 pb-6 px-6">
            <div className="container mx-auto max-w-5xl space-y-6">

              {/* Domain links */}
              <div className="flex flex-wrap items-center justify-center gap-x-6 gap-y-2">
                <span className="text-[13px] font-mono uppercase tracking-[0.25em] text-muted-foreground/40 shrink-0">Our Domains</span>
                <a href="https://aigoverner.com/guardianposse-grid/"    target="_blank" rel="noopener noreferrer" className="text-[13px] font-mono font-bold text-violet-400 hover:text-violet-300 transition-colors tracking-wide">aigoverner.com ↗</a>
                <a href="https://guardianposse.com" target="_blank" rel="noopener noreferrer" className="text-[13px] font-mono font-bold text-primary  hover:text-primary/80 transition-colors tracking-wide">guardianposse.com ↗</a>
                <a href="https://kojie.works"       target="_blank" rel="noopener noreferrer" className="text-[13px] font-mono font-bold text-sky-400   hover:text-sky-300  transition-colors tracking-wide">kojie.works ↗</a>
                <a href="https://kojieai.com"       target="_blank" rel="noopener noreferrer" className="text-[13px] font-mono font-bold text-sky-400   hover:text-sky-300  transition-colors tracking-wide">kojieai.com ↗</a>
                <a href="https://kojak.works"       target="_blank" rel="noopener noreferrer" className="text-[13px] font-mono font-bold text-amber-400 hover:text-amber-300 transition-colors tracking-wide">kojak.works ↗</a>
              </div>

              {/* Divider */}
              <div className="border-t border-border/30" />

              {/* SDVOSB badge + copyright */}
              <div className="flex flex-col sm:flex-row items-center justify-between gap-4">
                <div className="inline-flex items-center gap-2.5 rounded-lg border border-primary/40 bg-primary/10 px-3.5 py-2">
                  <ShieldCheck className="w-4 h-4 text-primary shrink-0" />
                  <div className="leading-tight text-left">
                    <div className="text-xs font-bold tracking-wider text-foreground">SDVOSB</div>
                    <div className="text-xs text-muted-foreground tracking-wide">Service-Disabled Veteran-Owned Small Business &middot; Guardian Posse, LLC</div>
                  </div>
                </div>
                <div className="text-[13px] font-mono text-muted-foreground/40 text-center sm:text-right leading-relaxed">
                  <span className="text-violet-400/70 font-bold">AI Governer</span>
                  <sup className="text-[7px] text-cyan-400/70">RTOS</sup>
                  {' '}·{' '}
                  <span style={{ color: '#00E5FF', opacity: 0.7 }}>VeriGate</span>
                  {' '}·{' '}
                  <span className="text-amber-400/70">Nucleus</span>
                  <sup className="text-[7px] text-green-400/70">RTOS</sup>
                  {' '}· © {new Date().getFullYear()} Guardian Posse, LLC. All rights reserved.
                </div>
              </div>
            </div>
          </footer>
        </WouterRouter>
        <Toaster />
      </TooltipProvider>
    </QueryClientProvider>
  );
}

function AppWithClerk() {
  if (!clerkPubKey) return <AppInner />;
  return (
    <ClerkProvider
      publishableKey={clerkPubKey}
      proxyUrl={import.meta.env.VITE_CLERK_PROXY_URL}
    >
      <PostHogIdentifier />
      <SignInPromptModal />
      <AppInner />
    </ClerkProvider>
  );
}

export default function App() {
  return (
    <HelmetProvider>
      <AppWithClerk />
    </HelmetProvider>
  );
}
