import { lazy, Suspense, useEffect, useRef, useState } from "react";
import { HelmetProvider } from "react-helmet-async";
import { Switch, Route, Router as WouterRouter, useLocation } from "wouter";
import { motion, useReducedMotion } from "framer-motion";
import { ClerkProvider, useUser, useClerk } from "@clerk/react";
import { publishableKeyFromHost } from "@clerk/react/internal";
import { initPostHog, identifyUser } from "@/lib/analytics";
import { Header } from "@/components/Header";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { ShieldCheck, Lock, LogIn, UserPlus } from "lucide-react";
import { Toaster } from "@/components/ui/toaster";
import { TooltipProvider } from "@/components/ui/tooltip";
import { API_BASE, LOCAL_HUB_MODE } from "@/lib/api";
import { GridClerkContext } from "@/lib/GridClerkContext";
import { LocalOperatorGate, isLocalOperatorAccessEnabled } from "@workspace/api-client-react";

// ── Lazy page imports — each loads only when its route is visited ─────────────
const NotFound                           = lazy(() => import("@/pages/not-found"));
const ExecDeck                           = lazy(() => import("@/pages/ExecDeck"));
const Home                               = lazy(() => import("@/pages/Home"));
const BridgeDemo                         = lazy(() => import("@/pages/BridgeDemo"));
const CmmcReadiness                      = lazy(() => import("@/pages/CmmcReadiness"));
const RtosGate                           = lazy(() => import("@/pages/RtosGate"));
const RtosSdkCheck                       = lazy(() => import("@/pages/RtosSdkCheck"));
const RtosCompliance                     = lazy(() => import("@/pages/RtosCompliance"));
const Drones                             = lazy(() => import("@/pages/Drones"));
const TeamMatrix                         = lazy(() => import("@/pages/TeamMatrix"));
const LivePipeline                       = lazy(() => import("@/pages/LivePipeline"));
const VerigatePiTestbed                  = lazy(() => import("@/pages/VerigatePiTestbed"));
const VerigateProduct                    = lazy(() => import("@/pages/VerigateProduct"));
const VirtualSwitchTestbed               = lazy(() => import("@/pages/VirtualSwitchTestbed"));
const VerigateSovereignBridge            = lazy(() => import("@/pages/VerigateSovereignBridge"));
const SovereignPlatformNetwork           = lazy(() => import("@/pages/SovereignPlatformNetwork"));
const NucleusCodecTelemetry              = lazy(() => import("@/pages/NucleusTelemetry"));
const NucleusHowItWorks                  = lazy(() => import("@/pages/NucleusHowItWorks"));
const Maritime                           = lazy(() => import("@/pages/Maritime"));
const AccreditationMatrix                = lazy(() => import("@/pages/AccreditationMatrix"));
const ReceiptLedger                      = lazy(() => import("@/pages/ReceiptLedger"));
const NucleusFirstUseCase                = lazy(() => import("@/pages/NucleusFirstUseCase"));
const NuclearTelemetry                   = lazy(() => import("@/pages/NuclearTelemetry"));
const GpNuclearRtos                      = lazy(() => import("@/pages/GpNuclearRtos"));
const LinacOpticalLab                    = lazy(() => import("@/pages/LinacOpticalLab"));
const CommsChainHub                      = lazy(() => import("@/pages/CommsChainHub"));
const SecurityPostureBriefing            = lazy(() => import("@/pages/SecurityPostureBriefing"));
const NucleusTestbed                     = lazy(() => import("@/pages/NucleusTestbed"));
const QuantumReadiness                   = lazy(() => import("@/pages/QuantumReadiness"));
const NucleusCodec                       = lazy(() => import("@/pages/NucleusCodec"));
const NucleusCompression                 = lazy(() => import("@/pages/NucleusCompression"));
const NucleusTelemetry                   = lazy(() => import("@/pages/NucleusTelemetry"));
const NucleusLlmGovernance               = lazy(() => import("@/pages/NucleusLlmGovernance"));
const NucleusAiIntegrity                 = lazy(() => import("@/pages/NucleusAiIntegrity"));
const NucleusDistributedLegal            = lazy(() => import("@/pages/NucleusDistributedLegal"));
const NucleusLegalExecution              = lazy(() => import("@/pages/NucleusLegalExecution"));
const NucleusPrivilegePreservation       = lazy(() => import("@/pages/NucleusPrivilegePreservation"));
const NucleusEvidenceChain               = lazy(() => import("@/pages/NucleusEvidenceChain"));
const NucleusMultiAgent                  = lazy(() => import("@/pages/NucleusMultiAgent"));
const NucleusLocalAgent                  = lazy(() => import("@/pages/NucleusLocalAgent"));
const NucleusRetroGov                    = lazy(() => import("@/pages/NucleusRetroGov"));
const NucleusContinuousGov               = lazy(() => import("@/pages/NucleusContinuousGov"));
const NucleusSupplyChain                 = lazy(() => import("@/pages/NucleusSupplyChain"));
const NucleusPostQuantum                 = lazy(() => import("@/pages/NucleusPostQuantum"));
const NucleusVideoCodec                  = lazy(() => import("@/pages/NucleusVideoCodec"));
const NucleusDeployAuth                  = lazy(() => import("@/pages/NucleusDeployAuth"));
const NucleusFederatedGov                = lazy(() => import("@/pages/NucleusFederatedGov"));
const NucleusZkProofs                    = lazy(() => import("@/pages/NucleusZkProofs"));
const NucleusImageGov                    = lazy(() => import("@/pages/NucleusImageGov"));
const NucleusHumanOversight              = lazy(() => import("@/pages/NucleusHumanOversight"));
const NucleusEmbeddedAi                  = lazy(() => import("@/pages/NucleusEmbeddedAi"));
const NucleusOtGov                       = lazy(() => import("@/pages/NucleusOtGov"));
const NucleusCodecGov                    = lazy(() => import("@/pages/NucleusCodecGov"));
const CodecSovereignty                   = lazy(() => import("@/pages/CodecSovereignty"));
const AiGovernerCodec                    = lazy(() => import("@/pages/AiGovernerCodec"));
const C2LinkIntelligence                 = lazy(() => import("@/pages/C2LinkIntelligence"));
const OnPremAiInference                  = lazy(() => import("@/pages/OnPremAiInference"));
const GovernedEvidenceChain              = lazy(() => import("@/pages/GovernedEvidenceChain"));
const NucleusC2Deploy                    = lazy(() => import("@/pages/NucleusC2Deploy"));
const NucleusCiGov                       = lazy(() => import("@/pages/NucleusCiGov"));
const NucleusZeroclawGov                 = lazy(() => import("@/pages/NucleusZeroclawGov"));
const NucleusAuthorityBridge             = lazy(() => import("@/pages/NucleusAuthorityBridge"));
const NucleusSapBridge                   = lazy(() => import("@/pages/NucleusSapBridge"));
const NucleusLifecycleSpine              = lazy(() => import("@/pages/NucleusLifecycleSpine"));
const NucleusRecoverySupply              = lazy(() => import("@/pages/NucleusRecoverySupply"));
const NucleusAutonomousUpdate            = lazy(() => import("@/pages/NucleusAutonomousUpdate"));
const NucleusPostQuantumEvidence         = lazy(() => import("@/pages/NucleusPostQuantumEvidence"));
const NucleusFullChainCore               = lazy(() => import("@/pages/NucleusFullChainCore"));
const NucleusFullChainExtended           = lazy(() => import("@/pages/NucleusFullChainExtended"));
const NucleusChangeControl               = lazy(() => import("@/pages/NucleusChangeControl"));
const NucleusIncidentMgmt                = lazy(() => import("@/pages/NucleusIncidentMgmt"));
const NucleusAiGovChain                  = lazy(() => import("@/pages/NucleusAiGovChain"));
const NucleusDroneIsrGov                 = lazy(() => import("@/pages/NucleusDroneIsrGov"));
const Visualizer                         = lazy(() => import("@/pages/Visualizer"));
const NucleusMaritimeGov                 = lazy(() => import("@/pages/NucleusMaritimeGov"));
const NucleusVrDomainGov                 = lazy(() => import("@/pages/NucleusVrDomainGov"));
const NucleusIsrIntelGov                 = lazy(() => import("@/pages/NucleusIsrIntelGov"));
const NucleusCrossDomainOps              = lazy(() => import("@/pages/NucleusCrossDomainOps"));
const NucleusOtAiCommandProv             = lazy(() => import("@/pages/NucleusOtAiCommandProv"));
const NucleusWatchdogGov                 = lazy(() => import("@/pages/NucleusWatchdogGov"));
const NucleusPhysicsAi                   = lazy(() => import("@/pages/NucleusPhysicsAi"));
const LaserPhotonics                     = lazy(() => import("@/pages/LaserPhotonics"));
const NucleusCybersecurity               = lazy(() => import("@/pages/NucleusCybersecurity"));
const NucleusRtosSdk                     = lazy(() => import("@/pages/NucleusRtosSdk"));
const GovernanceSpine                    = lazy(() => import("@/pages/GovernanceSpine"));
const AiGoverner                         = lazy(() => import("@/pages/AiGoverner"));
const AiGovernerCyber                    = lazy(() => import("@/pages/AiGovernerCyber"));
const PcmCybersecurity                   = lazy(() => import("@/pages/PcmCybersecurity"));
const RtosPcm                            = lazy(() => import("@/pages/RtosPcm"));
const NucleusC2Demo                      = lazy(() => import("@/pages/NucleusC2Demo"));
const NucleusGcq                         = lazy(() => import("@/pages/NucleusGcq"));
const NucleusNativeCodec                 = lazy(() => import("@/pages/NucleusNativeCodec"));
const GpGovernerCouncil                  = lazy(() => import("@/pages/GpGovernerCouncil"));
const AiGovernerRtos                     = lazy(() => import("@/pages/AiGovernerRtos"));
const AiGovernerRtosMaritime             = lazy(() => import("@/pages/AiGovernerRtosMaritime"));
const NucleusAiGovernerRtos              = lazy(() => import("@/pages/NucleusAiGovernerRtos"));
const AiGovernerRtosFips                 = lazy(() => import("@/pages/AiGovernerRtosFips"));
const AiGovernerGovernance               = lazy(() => import("@/pages/AiGovernerGovernance"));
const AiGovernerDeployment               = lazy(() => import("@/pages/AiGovernerDeployment"));
const LegalAiGovernerBridge              = lazy(() => import("@/pages/LegalAiGovernerBridge"));
const SpiderClaw                         = lazy(() => import("@/pages/SpiderClaw"));
const SpiderClawAutoReport               = lazy(() => import("@/pages/SpiderClawAutoReport"));
const ContinuousAto                      = lazy(() => import("@/pages/ContinuousAto"));
const FedAtoPackage                      = lazy(() => import("@/pages/FedAtoPackage"));
const AtoRoiCalculator                   = lazy(() => import("@/pages/AtoRoiCalculator"));
const CyberInsurance                     = lazy(() => import("@/pages/CyberInsurance"));
const CmmcC3pao                          = lazy(() => import("@/pages/CmmcC3pao"));
const ItarProvenance                     = lazy(() => import("@/pages/ItarProvenance"));
const PatentWall                         = lazy(() => import("@/pages/PatentWall"));
const SovereignPiSeries                  = lazy(() => import("@/pages/SovereignPiSeries"));
const PersonalHubNetworking              = lazy(() => import("@/pages/PersonalHubNetworking"));
const LogAggregationSuite                = lazy(() => import("@/pages/LogAggregationSuite"));
const SovereignDetectionResponse         = lazy(() => import("@/pages/SovereignDetectionResponse"));
const ZeroTrustArchitecture              = lazy(() => import("@/pages/ZeroTrustArchitecture"));
const FirmwareSupplyChain                = lazy(() => import("@/pages/FirmwareSupplyChain"));
const SovereignRecoveryContinuity        = lazy(() => import("@/pages/SovereignRecoveryContinuity"));
const ComplianceMeshOrchestration        = lazy(() => import("@/pages/ComplianceMeshOrchestration"));
const OTNetworkSovereignty               = lazy(() => import("@/pages/OTNetworkSovereignty"));
const BusinessOperationsParser           = lazy(() => import("@/pages/BusinessOperationsParser"));
const SchedulePatternIntelligence        = lazy(() => import("@/pages/SchedulePatternIntelligence"));
const OnPremDeploy                       = lazy(() => import("@/pages/OnPremDeploy"));
const OfflineGovernanceProof             = lazy(() => import("@/pages/OfflineGovernanceProof"));
const OfflineBusinessOps                 = lazy(() => import("@/pages/OfflineBusinessOps"));
const ComplianceAgentDashboard           = lazy(() => import("@/pages/ComplianceAgentDashboard"));
const OfflineComplianceChain             = lazy(() => import("@/pages/OfflineComplianceChain"));
const GpRtosCore                         = lazy(() => import("@/pages/GpRtosCore"));
const ArtailsBridge                      = lazy(() => import("@/pages/ArtailsBridge"));
const RtosAgnosticWrapper                = lazy(() => import("@/pages/RtosAgnosticWrapper"));
const LocalTrainingGovernance            = lazy(() => import("@/pages/LocalTrainingGovernance"));
const NucleusOtComplyBridge              = lazy(() => import("@/pages/NucleusOtComplyBridge"));
const NucleusFieldTopology               = lazy(() => import("@/pages/NucleusFieldTopology"));
const NucleusRtosMaritime                = lazy(() => import("@/pages/NucleusRtosMaritime"));
const NucleusNuclearRtos                 = lazy(() => import("@/pages/NucleusNuclearRtos"));
const NuclearRtosSecurity                = lazy(() => import("@/pages/NuclearRtosSecurity"));
const LwqpCheckpointVerifier             = lazy(() => import("@/pages/LwqpCheckpointVerifier"));
const CyberAiGovernance                  = lazy(() => import("@/pages/CyberAiGovernance"));
const WaterConservation                  = lazy(() => import("@/pages/WaterConservation"));
const NuclearWaterWells                  = lazy(() => import("@/pages/NuclearWaterWells"));
const ScadaChain                         = lazy(() => import("@/pages/ScadaChain"));
const DroneSwarm                         = lazy(() => import("@/pages/DroneSwarm"));
const MedicalDevice                      = lazy(() => import("@/pages/MedicalDevice"));
const AcousticUltrasoundChain            = lazy(() => import("@/pages/AcousticUltrasoundChain"));
const PowerGrid                          = lazy(() => import("@/pages/PowerGrid"));
const ElectricalGridChain                = lazy(() => import("@/pages/ElectricalGridChain"));
const DataCenterChain                    = lazy(() => import("@/pages/DataCenterChain"));
const ChangeControlChain                 = lazy(() => import("@/pages/ChangeControlChain"));
const FullChainAudit                     = lazy(() => import("@/pages/FullChainAudit"));
const AutonomousVehicle                  = lazy(() => import("@/pages/AutonomousVehicle"));
const WaterTreatment                     = lazy(() => import("@/pages/WaterTreatment"));
const RaptorChain                        = lazy(() => import("@/pages/RaptorChain"));
const WaterDeluge                        = lazy(() => import("@/pages/WaterDeluge"));
const StarshipLoading                    = lazy(() => import("@/pages/StarshipLoading"));
const MaritimeChain                      = lazy(() => import("@/pages/MaritimeChain"));
const BvlosChain                         = lazy(() => import("@/pages/BvlosChain"));
const ColoradoRiver                      = lazy(() => import("@/pages/ColoradoRiver"));
const RailroadChain                      = lazy(() => import("@/pages/RailroadChain"));
const FoodSafetyChain                    = lazy(() => import("@/pages/FoodSafetyChain"));
const BridgeChain                        = lazy(() => import("@/pages/BridgeChain"));
const AiGovernanceChain                  = lazy(() => import("@/pages/AiGovernanceChain"));
const TrainingDataChain                  = lazy(() => import("@/pages/TrainingDataChain"));
const ModelDriftChain                    = lazy(() => import("@/pages/ModelDriftChain"));
const AiExplainabilityChain              = lazy(() => import("@/pages/AiExplainabilityChain"));
const AiIncidentChain                    = lazy(() => import("@/pages/AiIncidentChain"));
const AiProcurementChain                 = lazy(() => import("@/pages/AiProcurementChain"));
const PcmCalculators                     = lazy(() => import("@/pages/PcmCalculators"));
const PipelineLeakChain                  = lazy(() => import("@/pages/PipelineLeakChain"));
const SeismicChain                       = lazy(() => import("@/pages/SeismicChain"));
const PqMessenger                        = lazy(() => import("@/pages/PqMessenger"));
const SecureCommsHub                     = lazy(() => import("@/pages/SecureCommsHub"));
const SovereignMessengerService          = lazy(() => import("@/pages/SovereignMessengerService"));
const PqcVideoStreamHub                  = lazy(() => import("@/pages/PqcVideoStreamHub"));
const PqMessengerBridgePage              = lazy(() => import("@/pages/PqMessengerBridgePage"));
const AiGovGraphicA                      = lazy(() => import("@/pages/AiGovGraphicA"));
const AiGovGraphicB                      = lazy(() => import("@/pages/AiGovGraphicB"));
const AiGovGraphicC                      = lazy(() => import("@/pages/AiGovGraphicC"));
const AiGovKernel                        = lazy(() => import("@/pages/AiGovKernel"));
const VcgIntegration                     = lazy(() => import("@/pages/VcgIntegration"));
const VcgSdk                             = lazy(() => import("@/pages/VcgSdk"));
const VcgSupercharge                     = lazy(() => import("@/pages/VcgSupercharge"));
const OtGovern                           = lazy(() => import("@/pages/OtGovern"));
const GoverBenchmark                     = lazy(() => import("@/pages/GoverBenchmark"));
const InferenceCrta                      = lazy(() => import("@/pages/InferenceCrta"));
const PqcManifest                        = lazy(() => import("@/pages/PqcManifest"));
const HumanoidRobot                      = lazy(() => import("@/pages/HumanoidRobot"));
const HumanoidRobotSpec                  = lazy(() => import("@/pages/HumanoidRobotSpec"));
const HumanoidBridge                     = lazy(() => import("@/pages/HumanoidBridge"));
const HumanoidGovernance                 = lazy(() => import("@/pages/HumanoidGovernance"));
const HumanoidRtos                       = lazy(() => import("@/pages/HumanoidRtos"));
const HumanoidDemo                       = lazy(() => import("@/pages/HumanoidDemo"));
const Prosthetics                        = lazy(() => import("@/pages/Prosthetics"));
const SurgicalRobot                      = lazy(() => import("@/pages/SurgicalRobot"));
const SpaceRobot                         = lazy(() => import("@/pages/SpaceRobot"));
const PcmBot                             = lazy(() => import("@/pages/PcmBot"));
const PcmBotRoi                          = lazy(() => import("@/pages/PcmBotRoi"));
const RoiSpace                           = lazy(() => import("@/pages/RoiSpace"));
const RoiNuclear                         = lazy(() => import("@/pages/RoiNuclear"));
const RoiAutomotive                      = lazy(() => import("@/pages/RoiAutomotive"));
const RoiSubsea                          = lazy(() => import("@/pages/RoiSubsea"));
const RoiVr                              = lazy(() => import("@/pages/RoiVr"));
const RoiRecruiting                      = lazy(() => import("@/pages/RoiRecruiting"));
const GridRoiCalculator                  = lazy(() => import("@/pages/GridRoiCalculator"));
const UnderwaterRov                      = lazy(() => import("@/pages/UnderwaterRov"));
const AuthorityContinuity                = lazy(() => import("@/pages/AuthorityContinuity"));
const OtComplianceL2                     = lazy(() => import("@/pages/OtComplianceL2"));
const Soc2Readiness                      = lazy(() => import("@/pages/Soc2Readiness"));
const BrownAiFde                         = lazy(() => import("@/pages/BrownAiFde"));
const CmmcL1Readiness                    = lazy(() => import("@/pages/CmmcL1Readiness"));
const GovernedDistribution               = lazy(() => import("@/pages/GovernedDistribution"));
const GetSpiderclaw                      = lazy(() => import("@/pages/GetSpiderclaw"));
const OtNetworkDefense                   = lazy(() => import("@/pages/OtNetworkDefense"));
const OtGapBridge                        = lazy(() => import("@/pages/OtGapBridge"));
const AiGovernanceEvidence               = lazy(() => import("@/pages/AiGovernanceEvidence"));
const ConfigMgmtEvidence                 = lazy(() => import("@/pages/ConfigMgmtEvidence"));
const IncidentResponseEvidence           = lazy(() => import("@/pages/IncidentResponseEvidence"));
const ItOtBridgeEvidence                 = lazy(() => import("@/pages/ItOtBridgeEvidence"));
const DistributedArchEvidence            = lazy(() => import("@/pages/DistributedArchEvidence"));
const NucleusDeploymentEvidence          = lazy(() => import("@/pages/NucleusDeploymentEvidence"));
const NucleusOperationalEvidence         = lazy(() => import("@/pages/NucleusOperationalEvidence"));
const RecoveryVerificationEvidence       = lazy(() => import("@/pages/RecoveryVerificationEvidence"));
const AutonomousUpdateEvidence           = lazy(() => import("@/pages/AutonomousUpdateEvidence"));
const SupplyChainEvidence                = lazy(() => import("@/pages/SupplyChainEvidence"));
const PqcMigrationEvidence               = lazy(() => import("@/pages/PqcMigrationEvidence"));
const SpecialAccessPrograms              = lazy(() => import("@/pages/SpecialAccessPrograms"));
const FipsReadiness                      = lazy(() => import("@/pages/FipsReadiness"));
const OtManagedCompliance                = lazy(() => import("@/pages/OtManagedCompliance"));
const SbirCapability                     = lazy(() => import("@/pages/SbirCapability"));
const SapCapabilityBrief                 = lazy(() => import("@/pages/SapCapabilityBrief"));
const LawComplianceBridge                = lazy(() => import("@/pages/LawComplianceBridge"));
const AiGovernanceRoadmap                = lazy(() => import("@/pages/AiGovernanceRoadmap"));
const GovernanceCoherence                = lazy(() => import("@/pages/GovernanceCoherence"));
const PrecisionEvidenceProtocol          = lazy(() => import("@/pages/PrecisionEvidenceProtocol"));
const WsvContinuity                      = lazy(() => import("@/pages/WsvContinuity"));
const VrFrameAnchor                      = lazy(() => import("@/pages/VrFrameAnchor"));
const OperatorTestimonyReceipt           = lazy(() => import("@/pages/OperatorTestimonyReceipt"));
const SatelliteRelayNode                 = lazy(() => import("@/pages/SatelliteRelayNode"));
const SatelliteTelemetry                 = lazy(() => import("@/pages/SatelliteTelemetry"));
const MaritimeMeshRelay                  = lazy(() => import("@/pages/MaritimeMeshRelay"));
const ReviewAuthorityAccess              = lazy(() => import("@/pages/ReviewAuthorityAccess"));
const OrbitalReconvergence               = lazy(() => import("@/pages/OrbitalReconvergence"));
const ElectronicWarfareChain             = lazy(() => import("@/pages/ElectronicWarfareChain"));
const DarkMissionReceipt                 = lazy(() => import("@/pages/DarkMissionReceipt"));
const MissionCoveragePlan                = lazy(() => import("@/pages/MissionCoveragePlan"));
const MultinationalRelayBridge           = lazy(() => import("@/pages/MultinationalRelayBridge"));
const EmergencyRecoveryReceipt           = lazy(() => import("@/pages/EmergencyRecoveryReceipt"));
const MissionAmendmentReceipt            = lazy(() => import("@/pages/MissionAmendmentReceipt"));
const CivilianRelayAuth                  = lazy(() => import("@/pages/CivilianRelayAuth"));
const TamperEvidenceReceipt              = lazy(() => import("@/pages/TamperEvidenceReceipt"));
const ThermalFrameChain                  = lazy(() => import("@/pages/ThermalFrameChain"));
const AcousticSensorReceipt              = lazy(() => import("@/pages/AcousticSensorReceipt"));
const AiInferenceGovernance              = lazy(() => import("@/pages/AiInferenceGovernance"));
const Contact                            = lazy(() => import("@/pages/Contact"));
const VrAiAccountability                 = lazy(() => import("@/pages/VrAiAccountability"));
const AiMissionAuth                      = lazy(() => import("@/pages/AiMissionAuth"));
const AiGovernanceContinuity             = lazy(() => import("@/pages/AiGovernanceContinuity"));
const DroneSwarmAiGovernance             = lazy(() => import("@/pages/DroneSwarmAiGovernance"));
const InfrastructureAiGovernance         = lazy(() => import("@/pages/InfrastructureAiGovernance"));
const LegalAiGovernance                  = lazy(() => import("@/pages/LegalAiGovernance"));
const NuclearAiGovernance                = lazy(() => import("@/pages/NuclearAiGovernance"));
const AiGovernancePentest                = lazy(() => import("@/pages/AiGovernancePentest"));
const Layer2TopologyForensics            = lazy(() => import("@/pages/Layer2TopologyForensics"));
const RingTopologyAgentReceipt           = lazy(() => import("@/pages/RingTopologyAgentReceipt"));
const AisTrackIntegrity                  = lazy(() => import("@/pages/AisTrackIntegrity"));
const SatelliteObservedDarkReceipt       = lazy(() => import("@/pages/SatelliteObservedDarkReceipt"));
const LifecycleEvidenceSpine             = lazy(() => import("@/pages/LifecycleEvidenceSpine"));
const NuclearCap                         = lazy(() => import("@/pages/NuclearCap"));
const RadconFieldReceipts                = lazy(() => import("@/pages/RadconFieldReceipts"));
const AlaraDoseChain                     = lazy(() => import("@/pages/AlaraDoseChain"));
const Cfr5059Screen                      = lazy(() => import("@/pages/Cfr5059Screen"));
const LicenseTerminationChain            = lazy(() => import("@/pages/LicenseTerminationChain"));
const DecomCostAssurance                 = lazy(() => import("@/pages/DecomCostAssurance"));
const SilFunctionalSafety                = lazy(() => import("@/pages/SilFunctionalSafety"));
const LopaProcessSafety                  = lazy(() => import("@/pages/LopaProcessSafety"));
const AlarmManagementChain               = lazy(() => import("@/pages/AlarmManagementChain"));
const Isa62443LoopChain                  = lazy(() => import("@/pages/Isa62443LoopChain"));
const WorkPermitReceiptChain             = lazy(() => import("@/pages/WorkPermitReceiptChain"));
const DataReleaseAuthorizationReceipt    = lazy(() => import("@/pages/DataReleaseAuthorizationReceipt"));
const CrossSiteLineageImprint            = lazy(() => import("@/pages/CrossSiteLineageImprint"));
const CrossSpineNormalizationReceipt     = lazy(() => import("@/pages/CrossSpineNormalizationReceipt"));
const AirSeaEvidenceFusionReceipt        = lazy(() => import("@/pages/AirSeaEvidenceFusionReceipt"));
const VesselLaunchedDroneAuthorizationReceipt = lazy(() => import("@/pages/VesselLaunchedDroneAuthorizationReceipt"));
const MaritimeExclusionZoneDroneReceipt  = lazy(() => import("@/pages/MaritimeExclusionZoneDroneReceipt"));
const SecureMeetLanding                  = lazy(() => import("@/pages/SecureMeet/Landing"));
const SecureMeetPreJoin                  = lazy(() => import("@/pages/SecureMeet/PreJoin"));
const SecureMeetRoom                     = lazy(() => import("@/pages/SecureMeet/Room"));
const RiskRegister                       = lazy(() => import("@/pages/RiskRegister"));
const ComplianceHub                      = lazy(() => import("@/pages/ComplianceHub"));
const PolicyLibrary                      = lazy(() => import("@/pages/PolicyLibrary"));
const GpRelayLive                        = lazy(() => import("@/pages/GpRelayLive"));
const VideoCodecAnnouncement             = lazy(() => import("@/pages/VideoCodecAnnouncement"));
const SovereignVideoEngine               = lazy(() => import("@/pages/SovereignVideoEngine"));
const PiUpgrades                         = lazy(() => import("@/pages/PiUpgrades"));
const WithdrawnHomeNetworking            = lazy(() => import("@/pages/WithdrawnHomeNetworking"));
const SpiderClawProduct                  = lazy(() => import("@/pages/SpiderClawProduct"));
const PenTestingPiProduct            = lazy(() => import("@/pages/PenTestingPiProduct"));
const PiFleetDashboard                   = lazy(() => import("@/pages/PiFleetDashboard"));
const DefenseCase                        = lazy(() => import("@/pages/DefenseCase"));
const DoeDemoPage                        = lazy(() => import("@/pages/DoeDemoPage"));
const InstallerPiPage                    = lazy(() => import("@/pages/InstallerPiPage"));
const ZeroClawCompliance                 = lazy(() => import("@/pages/ZeroClawCompliance"));
const AiGovernorHub                      = lazy(() => import("@/pages/AiGovernorHub"));
const ChainEvidenceExplorer              = lazy(() => import("@/pages/ChainEvidenceExplorer"));
const NuclearOpsHub                      = lazy(() => import("@/pages/NuclearOpsHub"));
const DroneOpsHub                        = lazy(() => import("@/pages/DroneOpsHub"));
const MaritimeOpsHub                     = lazy(() => import("@/pages/MaritimeOpsHub"));
const ComplianceConsole                  = lazy(() => import("@/pages/ComplianceConsole"));
const LootViewer                         = lazy(() => import("@/pages/LootViewer"));
// ── Platform auth (local account system — offline / customer-owned Hub) ───────
const PlatformSetup                      = lazy(() => import("@/pages/PlatformSetup"));
const PlatformLogin                      = lazy(() => import("@/pages/PlatformLogin"));
const AcceptInvite                       = lazy(() => import("@/pages/AcceptInvite"));
const UserManagement                     = lazy(() => import("@/pages/UserManagement"));
const LocalHubEvidence                   = lazy(() => import("@/pages/LocalHubEvidence"));
const FormalEvidence                     = lazy(() => import("@/pages/FormalEvidence"));

// ── Shared query client ────────────────────────────────────────────────────────
const queryClient = new QueryClient();

// ── Minimal page-transition fallback shown while a chunk loads ────────────────
function PageLoader() {
  return (
    <div className="flex items-center justify-center min-h-[60vh]">
      <div className="w-8 h-8 rounded-full border-2 border-primary border-t-transparent animate-spin" />
    </div>
  );
}

function ScrollToTop() {
  const [location] = useLocation();
  useEffect(() => { window.scrollTo(0, 0); }, [location]);
  return null;
}

function Router() {
  return (
    <>
      <ScrollToTop />
      <Header clerkEnabled={!usesLocalGridIdentity() && !!clerkPubKey} />
      <div className="pt-20 md:pt-32">
        <Suspense fallback={<PageLoader />}>
          <Switch>
            <Route path="/exec-deck" component={ExecDeck} />
            <Route path="/" component={Home} />
            <Route path="/verigate" component={VerigateProduct} />
            <Route path="/verigate-pi-testbed" component={VerigatePiTestbed} />
            <Route path="/virtual-switch-testbed" component={VirtualSwitchTestbed} />
            <Route path="/verigate-sovereign-bridge" component={VerigateSovereignBridge} />
            <Route path="/sovereign-platform-network" component={SovereignPlatformNetwork} />
            <Route path="/pcm-telemetry" component={NucleusCodecTelemetry} />
            <Route path="/pcm-how-it-works" component={NucleusHowItWorks} />
            <Route path="/maritime" component={Maritime} />
            <Route path="/accreditation" component={AccreditationMatrix} />
            <Route path="/pipeline" component={LivePipeline} />
            <Route path="/bridge" component={BridgeDemo} />
            <Route path="/cmmc" component={CmmcReadiness} />
            <Route path="/rtos" component={RtosGate} />
            <Route path="/rtos-compliance" component={RtosCompliance} />
            <Route path="/rtos-sdk" component={RtosSdkCheck} />
            <Route path="/drones" component={Drones} />
            <Route path="/team" component={TeamMatrix} />
            <Route path="/contact" component={Contact} />
            <Route path="/receipts" component={ReceiptLedger} />
            <Route path="/formal" component={FormalEvidence} />
            <Route path="/verigate-first-use-case" component={NucleusFirstUseCase} />
            <Route path="/nuclear-telemetry" component={NuclearTelemetry} />
            <Route path="/gpnuclear-rtos" component={GpNuclearRtos} />
            <Route path="/linac" component={LinacOpticalLab} />
            <Route path="/comms-chain" component={CommsChainHub} />
            <Route path="/security-briefing" component={SecurityPostureBriefing} />
            <Route path="/pcm-testbed" component={NucleusTestbed} />
            <Route path="/nucleus-testbed" component={NucleusTestbed} />
            <Route path="/quantum-readiness" component={QuantumReadiness} />
            <Route path="/lwqp-checkpoint" component={LwqpCheckpointVerifier} />
            <Route path="/cyber-ai-governance" component={CyberAiGovernance} />
            <Route path="/water-conservation" component={WaterConservation} />
            <Route path="/nuclear-water-wells" component={NuclearWaterWells} />
            <Route path="/zeroclaw" component={SpiderClaw} />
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
            <Route path="/pcm-deployment" component={NucleusDeploymentEvidence} />
            <Route path="/pcm-operational" component={NucleusOperationalEvidence} />
            <Route path="/recovery-verification" component={RecoveryVerificationEvidence} />
            <Route path="/autonomous-update" component={AutonomousUpdateEvidence} />
            <Route path="/supply-chain-evidence" component={SupplyChainEvidence} />
            <Route path="/pqc-migration-evidence" component={PqcMigrationEvidence} />
            <Route path="/special-access-programs" component={SpecialAccessPrograms} />
            <Route path="/fips-readiness" component={FipsReadiness} />
            <Route path="/ot-managed-compliance" component={OtManagedCompliance} />
            <Route path="/sbir-capability" component={SbirCapability} />
            <Route path="/sap-capability-brief" component={SapCapabilityBrief} />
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
            <Route path="/sovereign-messenger-service" component={SovereignMessengerService} />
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
            <Route path="/vcg-supercharge" component={VcgSupercharge} />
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
            <Route path="/grid-roi-calculator" component={GridRoiCalculator} />
            <Route path="/roi-automotive" component={RoiAutomotive} />
            <Route path="/roi-subsea" component={RoiSubsea} />
            <Route path="/roi-vr" component={RoiVr} />
            <Route path="/roi-recruiting" component={RoiRecruiting} />
            <Route path="/pcm-underwater-rov" component={UnderwaterRov} />
            <Route path="/pcm-authority-continuity" component={AuthorityContinuity} />
            <Route path="/nucleus-codec" component={NucleusCodec} />
            <Route path="/nucleus-compression" component={NucleusCompression} />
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
            <Route path="/rtospcm" component={RtosPcm} />
            <Route path="/pcm-c2" component={NucleusC2Demo} />
            <Route path="/nucleus-gcq" component={NucleusGcq} />
            <Route path="/nucleus-native-codec" component={NucleusNativeCodec} />
            <Route path="/gp-governer-council" component={GpGovernerCouncil} />
            <Route path="/aigoverner-rtos" component={AiGovernerRtos} />
            <Route path="/aigoverner-rtos-maritime" component={AiGovernerRtosMaritime} />
            <Route path="/aigoverner-rtos-fips" component={AiGovernerRtosFips} />
            <Route path="/nucleus-aigoverner-rtos" component={NucleusAiGovernerRtos} />
            <Route path="/spiderclaw-standalone" component={SpiderClawProduct} />
            <Route path="/spiderclaw" component={SpiderClaw} />
            <Route path="/spiderclaw-autoreport" component={SpiderClawAutoReport} />
            <Route path="/continuous-ato" component={ContinuousAto} />
            <Route path="/fed-ato-package" component={FedAtoPackage} />
            <Route path="/ato-roi-calculator" component={AtoRoiCalculator} />
            <Route path="/cyber-insurance" component={CyberInsurance} />
            <Route path="/cmmc-c3pao" component={CmmcC3pao} />
            <Route path="/itar-provenance" component={ItarProvenance} />
            <Route path="/patent-wall" component={PatentWall} />
            <Route path="/sovereignpi-series" component={SovereignPiSeries} />
            <Route path="/personal-hub-networking" component={PersonalHubNetworking} />
            <Route path="/log-aggregation-suite" component={LogAggregationSuite} />
            <Route path="/sovereign-detection-response" component={SovereignDetectionResponse} />
            <Route path="/zero-trust-architecture" component={ZeroTrustArchitecture} />
            <Route path="/firmware-supply-chain" component={FirmwareSupplyChain} />
            <Route path="/sovereign-recovery-continuity" component={SovereignRecoveryContinuity} />
            <Route path="/compliance-mesh-orchestration" component={ComplianceMeshOrchestration} />
            <Route path="/ot-network-sovereignty" component={OTNetworkSovereignty} />
            <Route path="/business-operations-parser" component={BusinessOperationsParser} />
            <Route path="/schedule-pattern-intelligence" component={SchedulePatternIntelligence} />
            <Route path="/on-prem-deploy" component={OnPremDeploy} />
            <Route path="/offline-governance-proof" component={OfflineGovernanceProof} />
            <Route path="/offline-business-ops" component={OfflineBusinessOps} />
            <Route path="/bo-agent-dashboard" component={ComplianceAgentDashboard} />
            <Route path="/offline-compliance-chain" component={OfflineComplianceChain} />
            <Route path="/gp-rtos" component={GpRtosCore} />
            <Route path="/artrails-bridge" component={ArtailsBridge} />
            <Route path="/rtos-agnostic-wrapper" component={RtosAgnosticWrapper} />
            <Route path="/local-training-governance" component={LocalTrainingGovernance} />
            <Route path="/nucleus-field-topology" component={NucleusFieldTopology} />
            <Route path="/nucleus-rtos-maritime" component={NucleusRtosMaritime} />
            <Route path="/nucleus-nuclear-rtos" component={NucleusNuclearRtos} />
            <Route path="/nuclear-rtos-security" component={NuclearRtosSecurity} />
            <Route path="/risk-register" component={RiskRegister} />
            <Route path="/compliance-hub" component={ComplianceHub} />
            <Route path="/policy-library" component={PolicyLibrary} />
            <Route path="/gp-relay-live" component={GpRelayLive} />
            <Route path="/video-codec-announcement" component={VideoCodecAnnouncement} />
            <Route path="/sovereign-video-engine" component={SovereignVideoEngine} />
            <Route path="/pi-upgrades" component={PiUpgrades} />
            <Route path="/home-network" component={WithdrawnHomeNetworking} />
            <Route path="/pen-testing-pi" component={PenTestingPiProduct} />
            <Route path="/pi-fleet" component={PiFleetDashboard} />
            <Route path="/pi-fleet/defense-case" component={DefenseCase} />
            <Route path="/doe-demo" component={DoeDemoPage} />
            <Route path="/loot-viewer" component={LootViewer} />
            <Route path="/installer-pi" component={InstallerPiPage} />
            {/* Platform auth — local accounts for offline / customer Hub deployments */}
            <Route path="/platform-setup" component={PlatformSetup} />
            <Route path="/platform-login" component={PlatformLogin} />
            <Route path="/accept-invite" component={AcceptInvite} />
            <Route path="/user-management" component={UserManagement} />
            <Route path="/local-hub-evidence" component={LocalHubEvidence} />
            <Route path="/spiderclaw-compliance" component={ZeroClawCompliance} />
            <Route path="/ai-governor" component={AiGovernorHub} />
            <Route path="/chain-evidence" component={ChainEvidenceExplorer} />
            <Route path="/nuclear-ops" component={NuclearOpsHub} />
            <Route path="/drone-ops" component={DroneOpsHub} />
            <Route path="/maritime-ops" component={MaritimeOpsHub} />
            <Route path="/compliance" component={ComplianceConsole} />
            <Route component={NotFound} />
          </Switch>
        </Suspense>
      </div>
    </>
  );
}

function usesLocalGridIdentity() {
  return LOCAL_HUB_MODE || import.meta.env.VITE_GP_AUTH_MODE === "local" || isLocalOperatorAccessEnabled();
}

const configuredClerkPubKey = usesLocalGridIdentity()
  ? undefined
  : import.meta.env.VITE_CLERK_PUBLISHABLE_KEY as string | undefined;
const clerkPubKey = configuredClerkPubKey
  ? publishableKeyFromHost(window.location.hostname, configuredClerkPubKey)
  : undefined;

// Replit-managed Clerk uses its development FAPI directly in preview. The
// production-only same-origin proxy is supplied to published builds.
const clerkProxyUrl = import.meta.env.DEV
  ? undefined
  : import.meta.env.VITE_CLERK_PROXY_URL;
initPostHog();

function PostHogIdentifier() {
  const { user, isSignedIn } = useUser();
  useEffect(() => {
    if (isSignedIn && user) {
      identifyUser(user.id, {
        email: user.primaryEmailAddress?.emailAddress,
        name: user.fullName ?? undefined,
        app: "guardianposse-grid",
      });
    }
  }, [isSignedIn, user]);
  return null;
}

// ── Site-wide auth gate ───────────────────────────────────────────────────────
// Full-screen sign-in wall. Unauthenticated visitors cannot browse IP-rich
// pages. Every authenticated access is logged to the audit trail.
// Routes that are publicly accessible without sign-in (convention demos, etc.)
const PUBLIC_PATHS = [
  "/contact", "/doe-demo", "/installer-pi", "/formal", "/loot-viewer", "/gp-rtos", "/verigate", "/pen-testing-pi", "/spiderclaw-standalone",
  // Platform-auth pages use their own JWT system (no Clerk required)
  "/platform-setup", "/platform-login", "/accept-invite", "/user-management",
];
function isPublicPath() {
  const path = window.location.pathname.replace(/^\/guardianposse-grid/, "");
  return PUBLIC_PATHS.some(p => path === p || path.startsWith(p + "/"));
}

function SiteAuthGate({ children }: { children: React.ReactNode }) {
  const { isLoaded, isSignedIn, user } = useUser();
  const { openSignIn, openSignUp } = useClerk();
  const logged = useRef(false);

  // Log first access after sign-in (fire-and-forget, non-blocking)
  useEffect(() => {
    if (!isSignedIn || !user || logged.current) return;
    logged.current = true;
    fetch(`${API_BASE}audit/nav`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        page: window.location.pathname,
        action: "site_access",
        app: "guardianposse-grid",
        userId: user.id,
        email: user.primaryEmailAddress?.emailAddress ?? null,
        ts: new Date().toISOString(),
        ua: navigator.userAgent.slice(0, 120),
      }),
    }).catch(() => {});
  }, [isSignedIn, user]);

  // Public demo routes — no auth required
  if (isPublicPath()) return <>{children}</>;

  // Loading: show dark screen (no flash)
  if (!isLoaded) {
    return (
      <div className="fixed inset-0 bg-[#060b14] flex items-center justify-center">
        <div className="w-6 h-6 rounded-full border-2 border-cyan-400/40 border-t-cyan-400 animate-spin" />
      </div>
    );
  }

  // Not signed in: show hard gate
  if (!isSignedIn) {
    return (
      <div className="fixed inset-0 bg-[#060b14] flex flex-col items-center justify-center p-6"
        style={{ backgroundImage: "radial-gradient(ellipse 80% 60% at 50% -10%, rgba(0,229,255,0.07), transparent)" }}>
        {/* subtle grid */}
        <div className="absolute inset-0 pointer-events-none opacity-20"
          style={{ backgroundImage: "radial-gradient(circle, rgba(0,229,255,0.12) 1px, transparent 1px)", backgroundSize: "32px 32px" }} />

        <motion.div className="relative z-10 w-full max-w-sm flex flex-col items-center gap-6 text-center"
          initial={{ opacity: 0, y: 20 }} animate={{ opacity: 1, y: 0 }}
          transition={{ duration: 0.45, ease: "easeOut" }}>

          {/* brand mark */}
          <div className="flex flex-col items-center gap-3">
            <div className="p-3.5 rounded-2xl border border-cyan-400/25 bg-cyan-400/8">
              <Lock className="w-7 h-7 text-cyan-400" />
            </div>
            <div>
              <div className="font-mono text-[10px] uppercase tracking-widest text-cyan-400/60 mb-1">
                Guardian Posse™ · PCM^RTOS
              </div>
              <h1 className="text-2xl font-bold text-white">
                Restricted Platform
              </h1>
            </div>
          </div>

          {/* access notice */}
          <div className="rounded-xl border border-cyan-400/15 bg-cyan-400/5 px-5 py-4 text-left space-y-1.5">
            <div className="flex items-center gap-2 text-cyan-300 text-xs font-semibold">
              <ShieldCheck className="w-3.5 h-3.5 shrink-0" />
              Access is monitored and logged
            </div>
            <p className="text-xs text-slate-400 leading-relaxed">
              This platform contains proprietary IP, patent-pending inventions, and
              deployment tooling. All access events are timestamped and recorded. Sign in
              to continue.
            </p>
          </div>

          {/* actions */}
          <div className="flex flex-col gap-2.5 w-full">
            <button
              onClick={() => openSignIn({})}
              className="flex items-center justify-center gap-2 w-full rounded-xl py-3 font-semibold text-sm text-[#060b14] transition-all hover:opacity-90"
              style={{ background: "linear-gradient(135deg, #00E5FF, #0ab6f8)" }}>
              <LogIn className="w-4 h-4" />
              Sign in to access
            </button>
            <button
              onClick={() => openSignUp({})}
              className="flex items-center justify-center gap-2 w-full rounded-xl border border-white/10 py-3 font-semibold text-sm text-white/70 hover:text-white hover:border-white/20 transition-all">
              <UserPlus className="w-4 h-4" />
              Create account
            </button>
          </div>

          <p className="font-mono text-[10px] text-slate-600">
            GP-#1219–#1883 · VeriGate · PCM^RTOS · SDVOSB
          </p>
        </motion.div>
      </div>
    );
  }

  return <>{children}</>;
}

export function LocalHubAuthGate({ children }: { children: React.ReactNode }) {
  const [location, navigate] = useLocation();
  const [status, setStatus] = useState<"checking" | "signed-in" | "signed-out">("checking");
  const [verifiedLocation, setVerifiedLocation] = useState<string | null>(null);
  // The shared device gate has already verified the Hub-computer session; an
  // obsolete human sign-in wall must never replace it, even after expiry.
  const deviceOperator = isLocalOperatorAccessEnabled();

  useEffect(() => {
    if (isPublicPath() || deviceOperator) return;
    setVerifiedLocation(null);

    const token = localStorage.getItem("platform_token");
    if (!token) {
      const desired = `${location}${window.location.search}`;
      if (location !== "/platform-login" && location !== "/platform-setup") {
        sessionStorage.setItem("local-hub-return-path", desired);
      }
      setStatus("signed-out");
      return;
    }

    let active = true;
    setStatus("checking");
    fetch(`${API_BASE}platform/me`, { headers: { Authorization: `Bearer ${token}` } })
      .then(async response => response.ok ? response.json() : null)
      .then(body => {
        if (!active) return;
        if (!body?.user || typeof body.user !== "object") {
          if (location !== "/platform-login" && location !== "/platform-setup"
            && !sessionStorage.getItem("local-hub-return-path")) {
            sessionStorage.setItem("local-hub-return-path", `${location}${window.location.search}`);
          }
          localStorage.removeItem("platform_token");
          localStorage.removeItem("platform_user");
          setStatus("signed-out");
          return;
        }
        setStatus("signed-in");
        setVerifiedLocation(location);
        if (location === "/user-management") {
          const returnPath = sessionStorage.getItem("local-hub-return-path");
          if (returnPath && returnPath.startsWith("/") && !returnPath.startsWith("//")) {
            sessionStorage.removeItem("local-hub-return-path");
            navigate(returnPath);
          }
        }
      })
      .catch(() => {
        if (active) {
          if (location !== "/platform-login" && location !== "/platform-setup"
            && !sessionStorage.getItem("local-hub-return-path")) {
            sessionStorage.setItem("local-hub-return-path", `${location}${window.location.search}`);
          }
          setStatus("signed-out");
        }
      });
    return () => { active = false; };
  }, [location, navigate, deviceOperator]);

  if (isPublicPath() || deviceOperator) return <>{children}</>;
  if (status === "checking" || (status === "signed-in" && verifiedLocation !== location)) {
    return (
      <div className="fixed inset-0 bg-[#060b14] flex flex-col items-center justify-center gap-4 text-cyan-200">
        <div className="w-6 h-6 rounded-full border-2 border-cyan-400/40 border-t-cyan-400 animate-spin" />
        <p className="font-mono text-xs">Verifying local Hub session…</p>
      </div>
    );
  }
  if (status !== "signed-in") {
    const loginPath = `${import.meta.env.BASE_URL}platform-login`;
    const setupPath = `${import.meta.env.BASE_URL}platform-setup`;
    return (
      <div className="fixed inset-0 bg-[#060b14] flex flex-col items-center justify-center gap-5 p-6 text-center">
        <Lock className="h-8 w-8 text-cyan-400" />
        <div>
          <h1 className="text-xl font-bold text-white">Local Hub sign-in required</h1>
          <p className="mt-2 max-w-md text-sm text-slate-400">
            Sign in with a Hub account to access this protected page. After sign-in, you’ll be returned here.
          </p>
        </div>
        <a href={loginPath} className="rounded-xl bg-cyan-400 px-5 py-3 text-sm font-bold text-slate-950">
          Sign in to the local Hub
        </a>
        <a href={setupPath} className="text-xs text-slate-400 underline">Set up this Hub</a>
      </div>
    );
  }
  return <>{children}</>;
}

// ── Global ambient background — floating orbs in GP brand colors ────────────
function GlobalAmbientBg() {
  const reduce = useReducedMotion();
  return (
    <div className="fixed inset-0 -z-10 overflow-hidden pointer-events-none" aria-hidden="true">
      <motion.div
        className="absolute -top-48 -left-48 w-[700px] h-[700px] rounded-full blur-[160px]"
        style={{ background: "rgba(0,229,255,0.11)" }}
        animate={reduce ? undefined : { x: [0, 72, 0], y: [0, 48, 0] }}
        transition={{ duration: 26, repeat: Infinity, ease: "easeInOut" }}
      />
      <motion.div
        className="absolute -top-32 right-[-180px] w-[620px] h-[620px] rounded-full blur-[150px]"
        style={{ background: "rgba(10,166,241,0.09)" }}
        animate={reduce ? undefined : { x: [0, -60, 0], y: [0, 65, 0] }}
        transition={{ duration: 31, repeat: Infinity, ease: "easeInOut" }}
      />
      <motion.div
        className="absolute bottom-[-220px] left-1/3 w-[600px] h-[600px] rounded-full blur-[150px]"
        style={{ background: "rgba(124,58,237,0.08)" }}
        animate={reduce ? undefined : { x: [0, 44, 0], y: [0, -44, 0] }}
        transition={{ duration: 36, repeat: Infinity, ease: "easeInOut" }}
      />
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
          {usesLocalGridIdentity()
            ? <LocalHubAuthGate><Router /></LocalHubAuthGate>
            : <Router />}
          <footer className="border-t border-border bg-background pt-8 pb-6 px-6">
            <div className="container mx-auto max-w-5xl space-y-6">
              <div className="flex flex-wrap items-center justify-center gap-x-6 gap-y-2">
                <span className="text-[13px] font-mono uppercase tracking-[0.25em] text-muted-foreground/40 shrink-0">Our Domains</span>
                <a href="https://aigoverner.com/guardianposse-grid/"    target="_blank" rel="noopener noreferrer" className="text-[13px] font-mono font-bold text-violet-400 hover:text-violet-300 transition-colors tracking-wide">aigoverner.com ↗</a>
                <a href="https://guardianposse.com" target="_blank" rel="noopener noreferrer" className="text-[13px] font-mono font-bold text-primary  hover:text-primary/80 transition-colors tracking-wide">guardianposse.com ↗</a>
                <a href="https://kojie.works"       target="_blank" rel="noopener noreferrer" className="text-[13px] font-mono font-bold text-sky-400   hover:text-sky-300  transition-colors tracking-wide">kojie.works ↗</a>
                <a href="https://kojieai.com"       target="_blank" rel="noopener noreferrer" className="text-[13px] font-mono font-bold text-sky-400   hover:text-sky-300  transition-colors tracking-wide">kojieai.com ↗</a>
                <a href="https://kojak.works"       target="_blank" rel="noopener noreferrer" className="text-[13px] font-mono font-bold text-amber-400 hover:text-amber-300 transition-colors tracking-wide">kojak.works ↗</a>
              </div>
              <div className="border-t border-border/30" />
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
  if (isLocalOperatorAccessEnabled()) {
    return <LocalOperatorGate apiUrl={API_BASE} appName="Guardian Posse Grid"><AppInner /></LocalOperatorGate>;
  }
  if (usesLocalGridIdentity()) return <AppInner />;
  if (!clerkPubKey) {
    if (isPublicPath()) return <AppInner />;
    return <main className="min-h-screen bg-[#0f172a] p-8 text-slate-100">
      <h1 className="text-2xl font-bold">Hosted sign-in is not configured</h1>
      <p className="mt-3">This hosted build cannot open protected workspaces without its Clerk configuration.
        Native Hub builds use local identity instead and do not require Clerk.</p>
      <a className="mt-4 inline-block text-cyan-300 underline" href={`${import.meta.env.BASE_URL}platform-login`}>Open local account sign-in</a>
    </main>;
  }
  return (
    <ClerkProvider
      publishableKey={clerkPubKey}
      proxyUrl={clerkProxyUrl}
      signUpFallbackRedirectUrl="/"
      signInFallbackRedirectUrl="/"
    >
      <GridClerkContext.Provider value={true}>
        <PostHogIdentifier />
        <SiteAuthGate>
          <AppInner />
        </SiteAuthGate>
      </GridClerkContext.Provider>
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
