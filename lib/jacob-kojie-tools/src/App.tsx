import { Switch, Route, Router as WouterRouter, useLocation } from "wouter";
import { ShieldCheck, Lock, LogIn, UserPlus } from "lucide-react";
import { useEffect, useRef } from "react";
import { motion } from "framer-motion";
import { LocalOperatorGate, isLocalOperatorAccessEnabled } from "@workspace/api-client-react";
import { ClerkProvider, useUser, useClerk } from "@clerk/react";
import { publishableKeyFromHost } from "@clerk/react/internal";
import { initPostHog, identifyUser } from "@/lib/analytics";
import { trackCalcUse } from "@/lib/calcTrack";
import Recruiting from "@/pages/Recruiting";
import TimecardAI from "@/pages/TimecardAI";
import ExpenseAI from "@/pages/ExpenseAI";
import PQCInventory from "@/pages/PQCInventory";
import PQCMigrationRoadmap from "@/pages/PQCMigrationRoadmap";
import PQCBandwidth from "@/pages/PQCBandwidth";
import CryptoAgilityScorecard from "@/pages/CryptoAgilityScorecard";
import PQCSuiteRecommender from "@/pages/PQCSuiteRecommender";
import HNDLAdversaryCost from "@/pages/HNDLAdversaryCost";
import KATVerifier from "@/pages/KATVerifier";
import SampleSizeCalculator from "@/pages/SampleSizeCalculator";
import SignTestCalculator from "@/pages/SignTestCalculator";
import WasteClassCalculator from "@/pages/WasteClassCalculator";
import DecayStorageCalculator from "@/pages/DecayStorageCalculator";
import SmearConverter from "@/pages/SmearConverter";
import NuclearSuite from "@/pages/NuclearSuite";
import { NUCLEAR_SUITE_TOOLS } from "@/lib/nuclearSuiteCatalog";
import VolumeEstimator from "@/pages/VolumeEstimator";
import ShieldingCalculator from "@/pages/ShieldingCalculator";
import AlaraCalculator from "@/pages/AlaraCalculator";
import ScanPlanner from "@/pages/ScanPlanner";
import RealityCaptureCapacity from "@/pages/RealityCaptureCapacity";
import HotspotEvaluator from "@/pages/HotspotEvaluator";
import NuclearDataNormalizer from "@/pages/NuclearDataNormalizer";
import DeconMethodSelector from "@/pages/DeconMethodSelector";
import TimelineEstimator from "@/pages/TimelineEstimator";
import PUECalculator from "@/pages/PUECalculator";
import DCCoolingCalculator from "@/pages/DCCoolingCalculator";
import UPSRuntimeCalculator from "@/pages/UPSRuntimeCalculator";
import GridFeasibilityCalculator from "@/pages/GridFeasibilityCalculator";
import BessSizingCalculator from "@/pages/BessSizingCalculator";
import DirectLiquidCoolingCalc from "@/pages/DirectLiquidCoolingCalc";
import WbgtHeatStressCalc from "@/pages/WbgtHeatStressCalc";
import OnSiteGenerationCalc from "@/pages/OnSiteGenerationCalc";
import WaterConsumptionEstimator from "@/pages/WaterConsumptionEstimator";
import ChilledWaterSystemCalc from "@/pages/ChilledWaterSystemCalc";
import CoolingTowerSizing from "@/pages/CoolingTowerSizing";
import EconomizerAnalysis from "@/pages/EconomizerAnalysis";
import GeneratorSizingCalculator from "@/pages/GeneratorSizingCalculator";
import RackCapacityPlanner from "@/pages/RackCapacityPlanner";
import DataCenterTCO from "@/pages/DataCenterTCO";
import DCLoadBankSizing from "@/pages/DCLoadBankSizing";
import ConstructionFeasibility from "@/pages/ConstructionFeasibility";
import ConstructionManagement from "@/pages/ConstructionManagement";
import UPSTransferTime from "@/pages/UPSTransferTime";
import DCCommissioningPlanner from "@/pages/DCCommissioningPlanner";
import DCRedundancySizing from "@/pages/DCRedundancySizing";
import DCAvailabilityMTBF from "@/pages/DCAvailabilityMTBF";
import WireSizingCalculator from "@/pages/WireSizingCalculator";
import VoltageDropCalculator from "@/pages/VoltageDropCalculator";
import LaborRateCalculator from "@/pages/LaborRateCalculator";
import RadiationShieldingCalculator from "@/pages/RadiationShieldingCalculator";
import Iso14971RiskMatrix from "@/pages/Iso14971RiskMatrix";
import Iso14644Cleanroom from "@/pages/Iso14644Cleanroom";
import FdaPathwaySelector from "@/pages/FdaPathwaySelector";
import CfrPart11Assessor from "@/pages/CfrPart11Assessor";
import Iso10993Biocompat from "@/pages/Iso10993Biocompat";
import LinacGovernance from "@/pages/LinacGovernance";
import MDACalculator from "@/pages/MDACalculator";
import LoopPowerBudget from "@/pages/LoopPowerBudget";
import ConduitFillCalculator from "@/pages/ConduitFillCalculator";
import RTDCalculator from "@/pages/RTDCalculator";
import LoopScalingCalculator from "@/pages/LoopScalingCalculator";
import RadioactiveDecayCalculator from "@/pages/RadioactiveDecayCalculator";
import RadiationUnitConverter from "@/pages/RadiationUnitConverter";
import EVMCalculator from "@/pages/EVMCalculator";
import ThermocoupleCalculator from "@/pages/ThermocoupleCalculator";
import ArcFlashCalculator from "@/pages/ArcFlashCalculator";
import DPFlowCalculator from "@/pages/DPFlowCalculator";
import FaultCurrentCalculator from "@/pages/FaultCurrentCalculator";
import SpecificActivityCalculator from "@/pages/SpecificActivityCalculator";
import SCurveGenerator from "@/pages/SCurveGenerator";
import TCPICalculator from "@/pages/TCPICalculator";
import EACCalculator from "@/pages/EACCalculator";
import FloatBurnRateCalculator from "@/pages/FloatBurnRateCalculator";
import ScheduleCompressionCalculator from "@/pages/ScheduleCompressionCalculator";
import RiskRegister from "@/pages/RiskRegister";
import ProjectStatusReport from "@/pages/ProjectStatusReport";
import ThreePointEstimate from "@/pages/ThreePointEstimate";
import ChangeControl from "@/pages/ChangeControl";
import ConfigManagement from "@/pages/ConfigManagement";
import PipelinePressureDrop from "@/pages/PipelinePressureDrop";
import PumpCalculator from "@/pages/PumpCalculator";
import CompressorCalculator from "@/pages/CompressorCalculator";
import PipeWallThickness from "@/pages/PipeWallThickness";
import ConcreteStrengthCalculator from "@/pages/ConcreteStrengthCalculator";
import BeamCalculator from "@/pages/BeamCalculator";
import SoilBearingCapacity from "@/pages/SoilBearingCapacity";
import EarthworkVolume from "@/pages/EarthworkVolume";
import RetainingWall from "@/pages/RetainingWall";
import ManningsEquation from "@/pages/ManningsEquation";
import HazenWilliams from "@/pages/HazenWilliams";
import SteelSectionProperties from "@/pages/SteelSectionProperties";
import GearDriveCalculator from "@/pages/GearDriveCalculator";
import BearingLifeCalculator from "@/pages/BearingLifeCalculator";
import ShaftKeyCalculator from "@/pages/ShaftKeyCalculator";
import ToleranceCalculator from "@/pages/ToleranceCalculator";
import HydraulicCylinderCalculator from "@/pages/HydraulicCylinderCalculator";
import SpringDesignCalculator from "@/pages/SpringDesignCalculator";
import ThermalExpansionCalculator from "@/pages/ThermalExpansionCalculator";
import HeatExchangerLMTD from "@/pages/HeatExchangerLMTD";
import FastenerTorqueCalculator from "@/pages/FastenerTorqueCalculator";
import SubnetCalculator from "@/pages/SubnetCalculator";
import VLSMPlanner from "@/pages/VLSMPlanner";
import TCPThroughputCalculator from "@/pages/TCPThroughputCalculator";
import CVSSCalculator from "@/pages/CVSSCalculator";
import JWTDecoder from "@/pages/JWTDecoder";
import HashGenerator from "@/pages/HashGenerator";
import HTTPSecurityHeaders from "@/pages/HTTPSecurityHeaders";
import IPClassifier from "@/pages/IPClassifier";
import PortRiskReference from "@/pages/PortRiskReference";
import PasswordEntropyCalculator from "@/pages/PasswordEntropyCalculator";
import NIST171Tracker from "@/pages/NIST171Tracker";
import NistCsfAssessor from "@/pages/NistCsfAssessor";
import Iec62443SlAssessor from "@/pages/Iec62443SlAssessor";
import PcmEvidenceConnector from "@/pages/PcmEvidenceConnector";
import NistAiRmf from "@/pages/NistAiRmf";
import NuclearCyberScreener from "@/pages/NuclearCyberScreener";
import ZeroClawCompliance from "@/pages/ZeroClawCompliance";
import NercCipClassifier from "@/pages/NercCipClassifier";
import OccupationalDoseLedger from "@/pages/OccupationalDoseLedger";
import NeshapsStackScreener from "@/pages/NeshapsStackScreener";
import MetaPromptBuilder from "@/pages/MetaPromptBuilder";
import TechStackAdvisor from "@/pages/TechStackAdvisor";
import IdeaEngineering from "@/pages/IdeaEngineering";
import WiFiPathLossCalculator from "@/pages/WiFiPathLossCalculator";
import VoIPBandwidthCalculator from "@/pages/VoIPBandwidthCalculator";
import NetworkPPSCalculator from "@/pages/NetworkPPSCalculator";
import BaseConverter from "@/pages/BaseConverter";
import DataTransferTime from "@/pages/DataTransferTime";
import RaidCalculator from "@/pages/RaidCalculator";
import ResistorColorCode from "@/pages/ResistorColorCode";
import RCTimeConstant from "@/pages/RCTimeConstant";
import OpAmpGain from "@/pages/OpAmpGain";
import VoltageDivider from "@/pages/VoltageDivider";
import DoraMetrics from "@/pages/DoraMetrics";
import SemverCalculator from "@/pages/SemverCalculator";
import CIPipelineAnalyzer from "@/pages/CIPipelineAnalyzer";
import JenkinsCapacity from "@/pages/JenkinsCapacity";
import GitCommandBuilder from "@/pages/GitCommandBuilder";
import JenkinsfileGenerator from "@/pages/JenkinsfileGenerator";
import SlaUptimeCalculator from "@/pages/SlaUptimeCalculator";
import CronBuilder from "@/pages/CronBuilder";
import K8sResourcePlanner from "@/pages/K8sResourcePlanner";
import LoadTestCalculator from "@/pages/LoadTestCalculator";
import ApiRetryBackoff from "@/pages/ApiRetryBackoff";
import SprintPlanner from "@/pages/SprintPlanner";
import TransportIndexCalculator from "@/pages/TransportIndexCalculator";
import RespiratoryProtectionAdvisor from "@/pages/RespiratoryProtectionAdvisor";
import RpKnowledge from "@/pages/RpKnowledge";
import { Toaster } from "@/components/ui/toaster";
import { ThemeProvider } from "@/hooks/useTheme";
import { PcmChainProvider } from "@/context/PcmChainContext";
import Nav from "@/components/Nav";
import { VerificationBar } from "@/components/VerificationBar";
import GlobalSearch from "@/components/GlobalSearch";
import { PLATFORM_URL } from "@/lib/platform";
import Home from "@/pages/Home";
import DacCalculator from "@/pages/DacCalculator";
import SumOfFractionsCalculator from "@/pages/SumOfFractionsCalculator";
import AirSampleCalculator from "@/pages/AirSampleCalculator";
import SmearAnalysisCalculator from "@/pages/SmearAnalysisCalculator";
import DoseRateStayTime from "@/pages/DoseRateStayTime";
import EVMDashboard from "@/pages/EVMDashboard";
import UnitRateCalculator from "@/pages/UnitRateCalculator";
import SourceGeometryCalculator from "@/pages/SourceGeometryCalculator";
import NudatLookup from "@/pages/NudatLookup";
import SeismicHazard from "@/pages/SeismicHazard";
import FluidProperties from "@/pages/FluidProperties";
import SoilProfile from "@/pages/SoilProfile";
import DcglCalculator from "@/pages/DcglCalculator";
import ActivationInverseSolver from "@/pages/ActivationInverseSolver";
import BayesianSourceTerm from "@/pages/BayesianSourceTerm";
import AdaptiveSurveyAdequacy from "@/pages/AdaptiveSurveyAdequacy";
import CollectiveDoseSequencer from "@/pages/CollectiveDoseSequencer";
import MultiSourceShielding from "@/pages/MultiSourceShielding";
import ManipulatorFailureDose from "@/pages/ManipulatorFailureDose";
import LeadedGlassDisposal from "@/pages/LeadedGlassDisposal";
import WrsCalculator from "@/pages/WrsCalculator";
import H2SSafetyCalculator from "@/pages/H2SSafetyCalculator";
import PSVSizingCalculator from "@/pages/PSVSizingCalculator";
import DataCenterTierClassifier from "@/pages/DataCenterTierClassifier";
import PrecipitationIDF from "@/pages/PrecipitationIDF";
import PressureVesselDesign from "@/pages/PressureVesselDesign";
import FanSizingCalculator from "@/pages/FanSizingCalculator";
import MotorCircuitCalculator from "@/pages/MotorCircuitCalculator";
import PowerFactorCorrection from "@/pages/PowerFactorCorrection";
import Timer555Calculator from "@/pages/Timer555Calculator";
import RLCResonanceCalculator from "@/pages/RLCResonanceCalculator";
import PCBTraceWidth from "@/pages/PCBTraceWidth";
import TransformerSizing from "@/pages/TransformerSizing";
import APIGravityConverter from "@/pages/APIGravityConverter";
import PsychrometricCalculator from "@/pages/PsychrometricCalculator";
import GasZFactor from "@/pages/GasZFactor";
import BlogList from "@/pages/BlogList";
import BlogPost from "@/pages/BlogPost";
import MarsSimLanding from "@/pages/MarsSimLanding";
import GroundwaterDoseModel from "@/pages/GroundwaterDoseModel";
import DecomCostEstimate from "@/pages/DecomCostEstimate";
import CFR5059Screener from "@/pages/CFR5059Screener";
import PlutoniumShipmentRegMap from "@/pages/PlutoniumShipmentRegMap";
import LaserDeconFeasibility from "@/pages/LaserDeconFeasibility";
import VolumetricActivationEstimator from "@/pages/VolumetricActivationEstimator";
import CuttingSegmentationSelector from "@/pages/CuttingSegmentationSelector";
import DecayClassDemotion from "@/pages/DecayClassDemotion";
import MultiNuclidePhotonShielding from "@/pages/MultiNuclidePhotonShielding";
import CaskDecayHeatThermal from "@/pages/CaskDecayHeatThermal";
import TruDrumH2Radiolysis from "@/pages/TruDrumH2Radiolysis";
import FissileMassCriticalityScreen from "@/pages/FissileMassCriticalityScreen";
import Uf4MetallothermicReduction from "@/pages/Uf4MetallothermicReduction";
import Duf6Deconversion from "@/pages/Duf6Deconversion";
import HfByproductHazardScreen from "@/pages/HfByproductHazardScreen";
import DuMetalProperties from "@/pages/DuMetalProperties";
import DrumAtmosphereOxygenCO2 from "@/pages/DrumAtmosphereOxygenCO2";
import NFPA72DetectorSpacing from "@/pages/NFPA72DetectorSpacing";
import ConfinedSpaceClassifier from "@/pages/ConfinedSpaceClassifier";
import WellheadGasToPower from "@/pages/WellheadGasToPower";
import HazopWorksheet from "@/pages/HazopWorksheet";
import BowTieAnalyzer from "@/pages/BowTieAnalyzer";
import Api754Classifier from "@/pages/Api754Classifier";
import ContainerizedDCPowerBalance from "@/pages/ContainerizedDCPowerBalance";
import GasGeneratorFleetTopology from "@/pages/GasGeneratorFleetTopology";
import AdminAnalytics from "@/pages/AdminAnalytics";
import NotFound from "@/pages/not-found";
import ReportBuilder from "@/pages/ReportBuilder";
import ScenarioComparator from "@/pages/ScenarioComparator";
import PLCIOSizing from "@/pages/PLCIOSizing";
import ProjectWorkspace from "@/pages/ProjectWorkspace";
import ComplianceChecker from "@/pages/ComplianceChecker";
import PIDTuning from "@/pages/PIDTuning";
import ModbusRTUTiming from "@/pages/ModbusRTUTiming";
import RS485BusDesign from "@/pages/RS485BusDesign";
import FiberLinkBudget from "@/pages/FiberLinkBudget";
import PoEBudget from "@/pages/PoEBudget";
import ControlLoopResponse from "@/pages/ControlLoopResponse";
import SCADATagBandwidth from "@/pages/SCADATagBandwidth";
import IndustrialEthernet from "@/pages/IndustrialEthernet";
import OEECalculator from "@/pages/OEECalculator";
import LoopDatasheets from "@/pages/LoopDatasheets";
import SCADATagRegister from "@/pages/SCADATagRegister";
import LoopPerformanceLog from "@/pages/LoopPerformanceLog";
import MotorDriveAssets from "@/pages/MotorDriveAssets";
import OEEDashboard from "@/pages/OEEDashboard";
import TaktTimeCalculator from "@/pages/TaktTimeCalculator";
import ProcessCapability from "@/pages/ProcessCapability";
import NIOSHLifting from "@/pages/NIOSHLifting";
import MTBFCalculator from "@/pages/MTBFCalculator";
import EOQCalculator from "@/pages/EOQCalculator";
import QueuingCalculator from "@/pages/QueuingCalculator";
import LineBalancing from "@/pages/LineBalancing";
import MachinistTapDrill from "@/pages/MachinistTapDrill";
import MachinistFeedsAndSpeeds from "@/pages/MachinistFeedsAndSpeeds";
import MachinistTaperCalculator from "@/pages/MachinistTaperCalculator";
import MachinistGCodeTranslator from "@/pages/MachinistGCodeTranslator";
import MachinistKnurling from "@/pages/MachinistKnurling";
import MachinistAlaraCalculator from "@/pages/MachinistAlaraCalculator";
import MachinistGCodeScanner from "@/pages/MachinistGCodeScanner";
import MachinistSpindlePower from "@/pages/MachinistSpindlePower";
import MachinistEngineBuilder from "@/pages/MachinistEngineBuilder";
import CarpenterStairCalculator from "@/pages/CarpenterStairCalculator";
import CarpenterRafterCalculator from "@/pages/CarpenterRafterCalculator";
import CarpenterCrownMolding from "@/pages/CarpenterCrownMolding";
import CarpenterBoardFeet from "@/pages/CarpenterBoardFeet";
import CarpenterPostFooting from "@/pages/CarpenterPostFooting";
import PipefitterRollingOffset from "@/pages/PipefitterRollingOffset";
import PipefitterPipeSlope from "@/pages/PipefitterPipeSlope";
import PipefitterFittingMakeup from "@/pages/PipefitterFittingMakeup";
import PipefitterPipeSizing from "@/pages/PipefitterPipeSizing";
import PipefitterPipeOffset from "@/pages/PipefitterPipeOffset";
import MachinistWoodLathe from "@/pages/MachinistWoodLathe";
import MachinistRouterWood from "@/pages/MachinistRouterWood";
import MathVerification from "@/pages/MathVerification";
import SpectralPcm from "@/pages/SpectralPcm";
import LaserPhotonics from "@/pages/LaserPhotonics";
import OtAiCommandProvenance from "@/pages/OtAiCommandProvenance";
import WatchdogGovernance from "@/pages/WatchdogGovernance";
import PhysicsInformedAi from "@/pages/PhysicsInformedAi";
import NucleusDeploymentSDK from "@/pages/NucleusDeploymentSDK";
import NucleusAuditEngine from "@/pages/NucleusAuditEngine";
import AuthentiaadAudit from "@/pages/AuthentiaadAudit";
import AuthentiaadSdk from "@/pages/AuthentiaadSdk";
import AuthentiaadSpeed from "@/pages/AuthentiaadSpeed";
import PcmrtosDeck from "@/pages/PcmrtosDeck";
import GeodesicTamperMetric from "@/pages/GeodesicTamperMetric";
import CausalCodecChain from "@/pages/CausalCodecChain";
import { CompanyNav, EvidenceOverview, NucleusOverview, TrustOverview } from "@workspace/brand-tokens/company-nav";
import WhiteLabelOverview from "@workspace/brand-tokens/white-label-overview";
import { ServicesOverview } from "@workspace/brand-tokens/services-overview";
import SiteMeta from "@/components/SiteMeta";
import About from "@/pages/About";
import Products from "@/pages/Products";
import Team from "@/pages/Team";
import PriorArt from "@/pages/PriorArt";
import HotCellDecommissioning from "@/pages/HotCellDecommissioning";
import LeadOnPipeCalculator from "@/pages/LeadOnPipeCalculator";
import NondestructiveAssayReport from "@/pages/NondestructiveAssayReport";
import SmearSwipeRollup from "@/pages/SmearSwipeRollup";
import ContaminationAreaMapper from "@/pages/ContaminationAreaMapper";
import AlaraDoseBudget from "@/pages/AlaraDoseBudget";
import RwpBuilder from "@/pages/RwpBuilder";
import MachinistPipeThreading from "@/pages/MachinistPipeThreading";
import MachinistThreadRepair from "@/pages/MachinistThreadRepair";
import CarpenterJoistBoring from "@/pages/CarpenterJoistBoring";
import CarpenterFastenerTorque from "@/pages/CarpenterFastenerTorque";
import CarpenterPaintCalculator from "@/pages/CarpenterPaintCalculator";
import PipefitterDrainRoughIn from "@/pages/PipefitterDrainRoughIn";
import PipefitterHangerSpacing from "@/pages/PipefitterHangerSpacing";
import HVACDuctSizing from "@/pages/HVACDuctSizing";
import HVACBendAllowance from "@/pages/HVACBendAllowance";
import HVACCFMCalculator from "@/pages/HVACCFMCalculator";
import HVACDuctPressureDrop from "@/pages/HVACDuctPressureDrop";
import HVACRefrigerantSaturation from "@/pages/HVACRefrigerantSaturation";
import ColumnBuckling from "@/pages/ColumnBuckling";
import PanelScheduleBuilder from "@/pages/PanelScheduleBuilder";
import HvacCoolingLoad from "@/pages/HvacCoolingLoad";
import PipeExpansionLoop from "@/pages/PipeExpansionLoop";
import WallFramingCalculator from "@/pages/WallFramingCalculator";
import GroundingSystemDesign from "@/pages/GroundingSystemDesign";
import MotorStartingAnalysis from "@/pages/MotorStartingAnalysis";
import FoundationSettlement from "@/pages/FoundationSettlement";
import SteamPipeSizing from "@/pages/SteamPipeSizing";
import RegulationsLibrary from "@/pages/RegulationsLibrary";
import BaselineComparison from "@/pages/BaselineComparison";
import SitePowerScreener from "@/pages/SitePowerScreener";
import DataCenterCapexPerMW from "@/pages/DataCenterCapexPerMW";
import AIRackDensityCoolingSizer from "@/pages/AIRackDensityCoolingSizer";
import DataCenterSiteRankingComposite from "@/pages/DataCenterSiteRankingComposite";
import DataCenterNOIValuationBridge from "@/pages/DataCenterNOIValuationBridge";
import DataCenterIncentiveStack from "@/pages/DataCenterIncentiveStack";
import DataCenterDiligenceGateTracker from "@/pages/DataCenterDiligenceGateTracker";
import FiberCarrierProximityScreener from "@/pages/FiberCarrierProximityScreener";
import ReactorWaterSizing from "@/pages/ReactorWaterSizing";
import BrineMineralRecovery from "@/pages/BrineMineralRecovery";
import SoilGwRemediation from "@/pages/SoilGwRemediation";
import GeothermalDirectionalDrilling from "@/pages/GeothermalDirectionalDrilling";
import PentestPi from "@/pages/PentestPi";
import PiEnclave from "@/pages/PiEnclave";
import PiCalculatorBridge from "@/pages/PiCalculatorBridge";
import PentestHub from "@/pages/PentestHub";
import RmfHub from "@/pages/RmfHub";
import PcapAnalyzer from "@/pages/PcapAnalyzer";
import MarsameOffline from "@/pages/marsame-offline";
import HubPiLegacyRedirect from "@/components/HubPiLegacyRedirect";
import { legacyPiDestination } from "@/lib/hubPiLegacy";

// ── AutoSpec calculators (migrated from standalone artifact) ─────────────────
import VfdSizer from "@/pages/vfd-sizer";
import MotorLoad from "@/pages/motor-load";
import ServoInertia from "@/pages/inertia";
import BrakingResistor from "@/pages/braking-resistor";
import SoftStarterSelector from "@/pages/starter-selector";
import PowerFactorCalc from "@/pages/power-factor";
import RobotJointTorque from "@/pages/robot-joint";
import MotionProfileBuilder from "@/pages/motion-profile";
import RobotSafetyDistance from "@/pages/robot-safety-distance";
import CobotPfl from "@/pages/cobot-pfl";
import HarmonicThd from "@/pages/harmonic-thd";
import AccelTime from "@/pages/accel-time";
import PanelHeat from "@/pages/panel-heat";
import PidTuningAutospec from "@/pages/pid-tuning";
import ControlValveCv from "@/pages/control-valve-cv";
import SilPfd from "@/pages/sil-pfd";
import LopaCalc from "@/pages/lopa";
import AlarmRationalization from "@/pages/alarm-rationalization";
import PsvSizingAutospec from "@/pages/psv-sizing";
import PsmApplicability from "@/pages/psm-applicability";
import HazAreaClass from "@/pages/haz-area-class";
import SffHft from "@/pages/sff-hft";
import Api521Flare from "@/pages/api521-flare";
import Isa106ProcAuto from "@/pages/isa106-proc-auto";
import Iec6007914Install from "@/pages/iec60079-14-install";
import EpaRmpScreening from "@/pages/epa-rmp-screening";
import RoDesal from "@/pages/ro-desal";
import WueCalc from "@/pages/wue";
import DemoStation from "@/pages/DemoStation";

function ScrollToTop() {
  const [location] = useLocation();
  useEffect(() => {
    window.scrollTo({ top: 0, behavior: "instant" });
  }, [location]);
  return null;
}

const FULLSCREEN_ROUTES = new Set(["/pcmrtos-deck"]);

const companyBase = import.meta.env.BASE_URL.replace(/\/$/, "");
function KojieServices() {
  return <><SiteMeta title="Services | Guardian Posse Software" description="CMMC and FedRAMP readiness, NIST support, security testing and purpose-built software." path="/services" />
    <ServicesOverview contactHref="/guardianposse-grid/contact" softwareHref="/products" /></>;
}
function KojieNucleus() {
  return <><SiteMeta title="Nucleus for Data Centers | Guardian Posse Software" description="Guardian Posse’s NC2 lossless data codec. Explore the interactive PCM Testbed, byte-exact restoration and storage and transfer workload evaluation." path="/nucleus" />
    <NucleusOverview detailHref="/sovereign-wl-composer/launch" integrityHref="/sovereign-wl-composer/nucleus-verigate" /></>;
}
function KojieEvidence() {
  return <><SiteMeta title="Evidence | Guardian Posse Software" description="Organize work for review and verify signed evidence where supported." path="/audit-trail" />
    <EvidenceOverview evidenceHref="/ai-governance-evidence/" verificationHref="/sovereign-wl-composer/nucleus-verigate" /></>;
}
function KojieTrust() {
  return <><SiteMeta title="Trust | Guardian Posse Software" description="Review deployment options, evidence limits and compliance readiness." path="/trust" />
    <TrustOverview servicesHref={`${companyBase}/services`} evidenceHref={`${companyBase}/audit-trail`} /></>;
}

function Router() {
  const [loc, setLoc] = useLocation();
  const isFullscreen = FULLSCREEN_ROUTES.has(loc);

  if (isFullscreen) {
    return (
      <Switch>
        <Route path="/pcmrtos-deck" component={PcmrtosDeck} />
      </Switch>
    );
  }

  return (
    <div className="min-h-screen bg-background">
      <ScrollToTop />
      <GlobalSearch />
      <Nav />
      <VerificationBar />
      <main>
        <Switch>
          <Route path="/" component={Home} />
          <Route path="/nuclear-suite">{() => <NuclearSuite />}</Route>
          <Route path="/rp" component={RpKnowledge} />
          <Route path="/timecard-ai" component={TimecardAI} />
          <Route path="/expense-ai" component={ExpenseAI} />
          <Route path="/recruiting" component={Recruiting} />
          <Route path="/pqc-inventory" component={PQCInventory} />
          <Route path="/pqc-migration-roadmap" component={PQCMigrationRoadmap} />
          <Route path="/pqc-bandwidth" component={PQCBandwidth} />
          <Route path="/crypto-agility-scorecard" component={CryptoAgilityScorecard} />
          <Route path="/pqc-suite-recommender" component={PQCSuiteRecommender} />
          <Route path="/hndl-adversary-cost" component={HNDLAdversaryCost} />
          <Route path="/kat-verifier" component={KATVerifier} />
          <Route path="/math-verification" component={MathVerification} />
          <Route path="/spectral-pcm" component={SpectralPcm} />
          <Route path="/laser-photonics" component={LaserPhotonics} />
          <Route path="/ot-ai-command" component={OtAiCommandProvenance} />
          <Route path="/watchdog-governance" component={WatchdogGovernance} />
          <Route path="/physics-informed-ai" component={PhysicsInformedAi} />
          <Route path="/nucleus-deployment-sdk" component={NucleusDeploymentSDK} />
          <Route path="/nucleus-audit-engine" component={NucleusAuditEngine} />
          <Route path="/authentiaad-audit" component={AuthentiaadAudit} />
          <Route path="/authentiaad-sdk" component={AuthentiaadSdk} />
          <Route path="/authentiaad-speed" component={AuthentiaadSpeed} />
          <Route path="/pcmrtos-deck" component={PcmrtosDeck} />
          <Route path="/geodesic-tamper-metric" component={GeodesicTamperMetric} />
          <Route path="/causal-codec-chain" component={CausalCodecChain} />
          <Route path="/audit-trail" component={KojieEvidence} />
          <Route path="/about" component={About} />
          <Route path="/services" component={KojieServices} />
          <Route path="/nucleus" component={KojieNucleus} />
          <Route path="/products" component={Products} />
          <Route path="/trust" component={KojieTrust} />
          <Route path="/team" component={Team} />
          <Route path="/legal/prior-art" component={PriorArt} />

          <Route path="/hot-cell-decommissioning" component={HotCellDecommissioning} />
          <Route path="/lead-on-pipe-calculator" component={LeadOnPipeCalculator} />
          <Route path="/nda-report" component={NondestructiveAssayReport} />
          <Route path="/smear-rollup" component={SmearSwipeRollup} />
          <Route path="/contamination-mapper" component={ContaminationAreaMapper} />
          <Route path="/alara-dose-budget" component={AlaraDoseBudget} />
          <Route path="/rwp-builder" component={RwpBuilder} />
          <Route path="/dac-calculator" component={DacCalculator} />
          <Route path="/sum-of-fractions" component={SumOfFractionsCalculator} />
          <Route path="/air-sample-calculator" component={AirSampleCalculator} />
          <Route path="/smear-analysis-calculator" component={SmearAnalysisCalculator} />
          <Route path="/dose-rate-stay-time" component={DoseRateStayTime} />
          <Route path="/evm-dashboard" component={EVMDashboard} />
          <Route path="/unit-rate-calculator" component={UnitRateCalculator} />
          <Route path="/source-geometry-calculator" component={SourceGeometryCalculator} />
          <Route path="/nudat-lookup" component={NudatLookup} />
          <Route path="/seismic-hazard" component={SeismicHazard} />
          <Route path="/fluid-properties" component={FluidProperties} />
          <Route path="/soil-profile" component={SoilProfile} />
          <Route path="/dcgl-calculator" component={DcglCalculator} />
          <Route path="/activation-inverse-solver" component={ActivationInverseSolver} />
          <Route path="/bayesian-source-term" component={BayesianSourceTerm} />
          <Route path="/adaptive-survey-adequacy" component={AdaptiveSurveyAdequacy} />
          <Route path="/collective-dose-sequencer" component={CollectiveDoseSequencer} />
          <Route path="/multi-source-shielding" component={MultiSourceShielding} />
          <Route path="/manipulator-failure-dose" component={ManipulatorFailureDose} />
          <Route path="/leaded-glass-disposal" component={LeadedGlassDisposal} />
          <Route path="/wrs-calculator" component={WrsCalculator} />
          <Route path="/groundwater-dose-model" component={GroundwaterDoseModel} />
          <Route path="/reactor-water-sizing" component={ReactorWaterSizing} />
          <Route path="/brine-mineral-recovery" component={BrineMineralRecovery} />
          <Route path="/soil-gw-remediation" component={SoilGwRemediation} />
          <Route path="/geothermal-directional-drilling" component={GeothermalDirectionalDrilling} />
          <Route path="/pentest-pi" component={PentestPi} />
          <Route path="/pi-enclave" component={PiEnclave} />
          <Route path="/pi-calculator-bridge" component={PiCalculatorBridge} />
          <Route path="/demo-station" component={DemoStation} />
          <Route path="/pentest-hub" component={PentestHub} />
              <Route path="/rmf-hub" component={RmfHub} />
          <Route path="/pcap-analyzer" component={PcapAnalyzer} />
          <Route path="/marsame-offline" component={MarsameOffline} />
          <Route path="/decom-cost-estimate" component={DecomCostEstimate} />
          <Route path="/cfr-5059-screener" component={CFR5059Screener} />
          <Route path="/nfpa72-detector-spacing" component={NFPA72DetectorSpacing} />
          <Route path="/confined-space-classifier" component={ConfinedSpaceClassifier} />
          <Route path="/transport-index-calculator" component={TransportIndexCalculator} />
          <Route path="/plutonium-shipment-regulatory-map" component={PlutoniumShipmentRegMap} />
          <Route path="/laser-decon-feasibility" component={LaserDeconFeasibility} />
          <Route path="/volumetric-activation-estimator" component={VolumetricActivationEstimator} />
          <Route path="/cutting-segmentation-selector" component={CuttingSegmentationSelector} />
          <Route path="/decay-class-demotion" component={DecayClassDemotion} />
          <Route path="/multi-nuclide-shielding" component={MultiNuclidePhotonShielding} />
          <Route path="/cask-decay-heat-thermal" component={CaskDecayHeatThermal} />
          <Route path="/tru-drum-h2-radiolysis" component={TruDrumH2Radiolysis} />
          <Route path="/fissile-mass-criticality-screen" component={FissileMassCriticalityScreen} />
          <Route path="/uf4-metallothermic-reduction" component={Uf4MetallothermicReduction} />
          <Route path="/duf6-deconversion-mass-balance" component={Duf6Deconversion} />
          <Route path="/hf-byproduct-hazard-screen" component={HfByproductHazardScreen} />
          <Route path="/du-metal-properties" component={DuMetalProperties} />
          <Route path="/drum-atmosphere-o2-co2" component={DrumAtmosphereOxygenCO2} />
          <Route path="/respiratory-protection-advisor" component={RespiratoryProtectionAdvisor} />
          <Route path="/blog" component={BlogList} />
          <Route path="/blog/:slug" component={BlogPost} />
          <Route path="/marssim-software" component={MarsSimLanding} />
          <Route path="/sample-size-calculator" component={SampleSizeCalculator} />
          <Route path="/sign-test-calculator" component={SignTestCalculator} />
          <Route path="/waste-classification" component={WasteClassCalculator} />
          <Route path="/decay-storage" component={DecayStorageCalculator} />
          <Route path="/smear-converter" component={SmearConverter} />
          <Route path="/volume-estimator" component={VolumeEstimator} />
          <Route path="/shielding-calculator" component={ShieldingCalculator} />
          <Route path="/alara-calculator" component={AlaraCalculator} />
          <Route path="/scan-planner" component={ScanPlanner} />
          <Route path="/reality-capture-capacity" component={RealityCaptureCapacity} />
          <Route path="/hotspot-evaluator" component={HotspotEvaluator} />
          <Route path="/data-normalizer" component={NuclearDataNormalizer} />
          <Route path="/decon-method-selector" component={DeconMethodSelector} />
          <Route path="/timeline-estimator" component={TimelineEstimator} />
          <Route path="/site-power-screener" component={SitePowerScreener} />
          <Route path="/dc-capex-per-mw" component={DataCenterCapexPerMW} />
          <Route path="/ai-rack-density-cooling" component={AIRackDensityCoolingSizer} />
          <Route path="/dc-site-ranking-composite" component={DataCenterSiteRankingComposite} />
          <Route path="/dc-noi-valuation-bridge" component={DataCenterNOIValuationBridge} />
          <Route path="/dc-incentive-stack" component={DataCenterIncentiveStack} />
          <Route path="/dc-diligence-gates" component={DataCenterDiligenceGateTracker} />
          <Route path="/fiber-carrier-proximity" component={FiberCarrierProximityScreener} />
          <Route path="/pue-calculator" component={PUECalculator} />
          <Route path="/dc-cooling-calculator" component={DCCoolingCalculator} />
          <Route path="/ups-runtime-calculator" component={UPSRuntimeCalculator} />
          <Route path="/generator-sizing-calculator" component={GeneratorSizingCalculator} />
          <Route path="/rack-capacity-planner" component={RackCapacityPlanner} />
          <Route path="/dc-grid-feasibility" component={GridFeasibilityCalculator} />
          <Route path="/bess-sizing" component={BessSizingCalculator} />
          <Route path="/direct-liquid-cooling" component={DirectLiquidCoolingCalc} />
          <Route path="/wbgt-heat-stress" component={WbgtHeatStressCalc} />
          <Route path="/on-site-generation" component={OnSiteGenerationCalc} />
          <Route path="/water-consumption-estimator" component={WaterConsumptionEstimator} />
          <Route path="/chilled-water-system" component={ChilledWaterSystemCalc} />
          <Route path="/cooling-tower-sizing" component={CoolingTowerSizing} />
          <Route path="/economizer-analysis" component={EconomizerAnalysis} />
          <Route path="/data-center-tco" component={DataCenterTCO} />
          <Route path="/dc-load-bank-sizing" component={DCLoadBankSizing} />
          <Route path="/construction-feasibility" component={ConstructionFeasibility} />
          <Route path="/construction-management" component={ConstructionManagement} />
          <Route path="/ups-transfer-time" component={UPSTransferTime} />
          <Route path="/dc-commissioning-planner" component={DCCommissioningPlanner} />
          <Route path="/dc-redundancy-sizing" component={DCRedundancySizing} />
          <Route path="/dc-availability-mtbf" component={DCAvailabilityMTBF} />
          <Route path="/wire-sizing-calculator" component={WireSizingCalculator} />
          <Route path="/voltage-drop-calculator" component={VoltageDropCalculator} />
          <Route path="/labor-rate-calculator" component={LaborRateCalculator} />
          <Route path="/radiation-shielding-calculator" component={RadiationShieldingCalculator} />
          <Route path="/iso-14971-risk-matrix" component={Iso14971RiskMatrix} />
          <Route path="/iso-14644-cleanroom" component={Iso14644Cleanroom} />
          <Route path="/fda-pathway-selector" component={FdaPathwaySelector} />
          <Route path="/cfr-part-11-assessor" component={CfrPart11Assessor} />
          <Route path="/iso-10993-biocompat" component={Iso10993Biocompat} />
          <Route path="/linac-governance" component={LinacGovernance} />
          <Route path="/mda-calculator" component={MDACalculator} />
          <Route path="/loop-power-budget" component={LoopPowerBudget} />
          <Route path="/conduit-fill-calculator" component={ConduitFillCalculator} />
          <Route path="/rtd-calculator" component={RTDCalculator} />
          <Route path="/loop-scaling-calculator" component={LoopScalingCalculator} />
          <Route path="/radioactive-decay-calculator" component={RadioactiveDecayCalculator} />
          <Route path="/radiation-unit-converter" component={RadiationUnitConverter} />
          <Route path="/evm-calculator" component={EVMCalculator} />
          <Route path="/thermocouple-calculator" component={ThermocoupleCalculator} />
          <Route path="/arc-flash-calculator" component={ArcFlashCalculator} />
          <Route path="/dp-flow-calculator" component={DPFlowCalculator} />
          <Route path="/fault-current-calculator" component={FaultCurrentCalculator} />
          <Route path="/specific-activity-calculator" component={SpecificActivityCalculator} />
          <Route path="/s-curve-generator" component={SCurveGenerator} />
          <Route path="/tcpi-calculator" component={TCPICalculator} />
          <Route path="/eac-calculator" component={EACCalculator} />
          <Route path="/float-burn-rate" component={FloatBurnRateCalculator} />
          <Route path="/schedule-compression" component={ScheduleCompressionCalculator} />
          <Route path="/risk-register" component={RiskRegister} />
          <Route path="/project-status-report" component={ProjectStatusReport} />
          <Route path="/three-point-estimate" component={ThreePointEstimate} />
          <Route path="/change-control" component={ChangeControl} />
          <Route path="/config-management" component={ConfigManagement} />
          <Route path="/pipeline-pressure-drop" component={PipelinePressureDrop} />
          <Route path="/hazop-worksheet" component={HazopWorksheet} />
          <Route path="/bow-tie-analyzer" component={BowTieAnalyzer} />
          <Route path="/api-754-classifier" component={Api754Classifier} />
          <Route path="/pump-calculator" component={PumpCalculator} />
          <Route path="/compressor-calculator" component={CompressorCalculator} />
          <Route path="/steam-pipe-sizing" component={SteamPipeSizing} />
          <Route path="/regulations-library" component={RegulationsLibrary} />
          <Route path="/pipe-wall-thickness" component={PipeWallThickness} />
          <Route path="/h2s-safety-calculator" component={H2SSafetyCalculator} />
          <Route path="/psv-sizing" component={PSVSizingCalculator} />
          <Route path="/dc-tier-classifier" component={DataCenterTierClassifier} />
          <Route path="/precipitation-idf" component={PrecipitationIDF} />
          <Route path="/pressure-vessel-design" component={PressureVesselDesign} />
          <Route path="/fan-sizing" component={FanSizingCalculator} />
          <Route path="/motor-circuit-calculator" component={MotorCircuitCalculator} />
          <Route path="/grounding-system-design" component={GroundingSystemDesign} />
          <Route path="/motor-starting-analysis" component={MotorStartingAnalysis} />
          <Route path="/power-factor-correction" component={PowerFactorCorrection} />
          <Route path="/timer-555-calculator" component={Timer555Calculator} />
          <Route path="/rlc-resonance" component={RLCResonanceCalculator} />
          <Route path="/pcb-trace-width" component={PCBTraceWidth} />
          <Route path="/transformer-sizing" component={TransformerSizing} />
          <Route path="/api-gravity-converter" component={APIGravityConverter} />
          <Route path="/psychrometric-calculator" component={PsychrometricCalculator} />
          <Route path="/gas-z-factor" component={GasZFactor} />
          <Route path="/concrete-mix-design" component={ConcreteStrengthCalculator} />
          <Route path="/beam-calculator" component={BeamCalculator} />
          <Route path="/column-buckling" component={ColumnBuckling} />
          <Route path="/panel-schedule-builder" component={PanelScheduleBuilder} />
          <Route path="/soil-bearing-capacity" component={SoilBearingCapacity} />
          <Route path="/earthwork-volume" component={EarthworkVolume} />
          <Route path="/retaining-wall" component={RetainingWall} />
          <Route path="/foundation-settlement" component={FoundationSettlement} />
          <Route path="/mannings-equation" component={ManningsEquation} />
          <Route path="/hazen-williams" component={HazenWilliams} />
          <Route path="/steel-section-properties" component={SteelSectionProperties} />
          <Route path="/gear-drive-calculator" component={GearDriveCalculator} />
          <Route path="/bearing-life-calculator" component={BearingLifeCalculator} />
          <Route path="/shaft-key-calculator" component={ShaftKeyCalculator} />
          <Route path="/tolerance-calculator" component={ToleranceCalculator} />
          <Route path="/hydraulic-cylinder-calculator" component={HydraulicCylinderCalculator} />
          <Route path="/spring-design-calculator" component={SpringDesignCalculator} />
          <Route path="/thermal-expansion-calculator" component={ThermalExpansionCalculator} />
          <Route path="/heat-exchanger-lmtd" component={HeatExchangerLMTD} />
          <Route path="/fastener-torque-calculator" component={FastenerTorqueCalculator} />
          <Route path="/subnet-calculator" component={SubnetCalculator} />
          <Route path="/vlsm-planner" component={VLSMPlanner} />
          <Route path="/tcp-throughput" component={TCPThroughputCalculator} />
          <Route path="/wifi-path-loss" component={WiFiPathLossCalculator} />
          <Route path="/voip-bandwidth" component={VoIPBandwidthCalculator} />
          <Route path="/network-pps" component={NetworkPPSCalculator} />
          <Route path="/cvss-calculator" component={CVSSCalculator} />
          <Route path="/jwt-decoder" component={JWTDecoder} />
          <Route path="/hash-generator" component={HashGenerator} />
          <Route path="/http-security-headers" component={HTTPSecurityHeaders} />
          <Route path="/ip-classifier" component={IPClassifier} />
          <Route path="/port-risk" component={PortRiskReference} />
          <Route path="/password-entropy" component={PasswordEntropyCalculator} />
          <Route path="/nist-800-171" component={NIST171Tracker} />
          <Route path="/nist-csf-assessment" component={NistCsfAssessor} />
          <Route path="/iec62443-sl-assessor" component={Iec62443SlAssessor} />
          <Route path="/pcm-evidence-connector" component={PcmEvidenceConnector} />
          <Route path="/nist-ai-rmf" component={NistAiRmf} />
          <Route path="/nuclear-cyber-screener" component={NuclearCyberScreener} />
          <Route path="/zeroclaw-compliance" component={ZeroClawCompliance} />
          <Route path="/nerc-cip-classifier" component={NercCipClassifier} />
          <Route path="/occupational-dose-ledger" component={OccupationalDoseLedger} />
          <Route path="/neshaps-stack-screener" component={NeshapsStackScreener} />
          <Route path="/idea-engineering" component={IdeaEngineering} />
          <Route path="/meta-prompt-builder" component={MetaPromptBuilder} />
          <Route path="/tech-stack-advisor" component={TechStackAdvisor} />
          <Route path="/base-converter" component={BaseConverter} />
          <Route path="/data-transfer-time" component={DataTransferTime} />
          <Route path="/raid-calculator" component={RaidCalculator} />
          <Route path="/resistor-color-code" component={ResistorColorCode} />
          <Route path="/rc-time-constant" component={RCTimeConstant} />
          <Route path="/op-amp-gain" component={OpAmpGain} />
          <Route path="/voltage-divider" component={VoltageDivider} />
          <Route path="/dora-metrics" component={DoraMetrics} />
          <Route path="/semver-calculator" component={SemverCalculator} />
          <Route path="/ci-pipeline" component={CIPipelineAnalyzer} />
          <Route path="/jenkins-capacity" component={JenkinsCapacity} />
          <Route path="/git-command-builder" component={GitCommandBuilder} />
          <Route path="/jenkinsfile-generator" component={JenkinsfileGenerator} />
          <Route path="/sla-uptime" component={SlaUptimeCalculator} />
          <Route path="/cron-builder" component={CronBuilder} />
          <Route path="/k8s-resource-planner" component={K8sResourcePlanner} />
          <Route path="/load-test-calculator" component={LoadTestCalculator} />
          <Route path="/api-retry-backoff" component={ApiRetryBackoff} />
          <Route path="/sprint-planner" component={SprintPlanner} />
          <Route path="/wellhead-gas-to-power" component={WellheadGasToPower} />
          <Route path="/containerized-dc-power-balance" component={ContainerizedDCPowerBalance} />
          <Route path="/gas-generator-fleet-topology" component={GasGeneratorFleetTopology} />
          <Route path="/admin/analytics" component={AdminAnalytics} />
          <Route path="/report-builder" component={ReportBuilder} />
          <Route path="/scenario-comparator" component={ScenarioComparator} />
          <Route path="/plc-io-sizing" component={PLCIOSizing} />
          <Route path="/project-workspace" component={ProjectWorkspace} />
          <Route path="/compliance-checker" component={ComplianceChecker} />
          <Route path="/oee-calculator" component={OEECalculator} />
          <Route path="/loop-datasheets" component={LoopDatasheets} />
          <Route path="/scada-tag-register" component={SCADATagRegister} />
          <Route path="/loop-performance-log" component={LoopPerformanceLog} />
          <Route path="/motor-drive-assets" component={MotorDriveAssets} />
          <Route path="/oee-dashboard" component={OEEDashboard} />
          <Route path="/takt-time-calculator" component={TaktTimeCalculator} />
          <Route path="/process-capability" component={ProcessCapability} />
          <Route path="/niosh-lifting-equation" component={NIOSHLifting} />
          <Route path="/mtbf-calculator" component={MTBFCalculator} />
          <Route path="/eoq-calculator" component={EOQCalculator} />
          <Route path="/queuing-calculator" component={QueuingCalculator} />
          <Route path="/line-balancing" component={LineBalancing} />
          <Route path="/machinist-tap-drill" component={MachinistTapDrill} />
          <Route path="/machinist-feeds-speeds" component={MachinistFeedsAndSpeeds} />
          <Route path="/machinist-taper-calculator" component={MachinistTaperCalculator} />
          <Route path="/machinist-gcode-translator" component={MachinistGCodeTranslator} />
          <Route path="/machinist-knurling" component={MachinistKnurling} />
          <Route path="/machinist-alara" component={MachinistAlaraCalculator} />
          <Route path="/machinist-gcode-scanner" component={MachinistGCodeScanner} />
          <Route path="/machinist-spindle-power" component={MachinistSpindlePower} />
          <Route path="/machinist-engine-builder" component={MachinistEngineBuilder} />
          <Route path="/carpenter-stair-calculator" component={CarpenterStairCalculator} />
          <Route path="/carpenter-rafter-calculator" component={CarpenterRafterCalculator} />
          <Route path="/carpenter-crown-molding" component={CarpenterCrownMolding} />
          <Route path="/carpenter-board-feet" component={CarpenterBoardFeet} />
          <Route path="/carpenter-post-footing" component={CarpenterPostFooting} />
          <Route path="/pipefitter-rolling-offset" component={PipefitterRollingOffset} />
          <Route path="/pipefitter-pipe-slope" component={PipefitterPipeSlope} />
          <Route path="/pipefitter-fitting-makeup" component={PipefitterFittingMakeup} />
          <Route path="/pipefitter-pipe-sizing" component={PipefitterPipeSizing} />
          <Route path="/pipefitter-pipe-offset" component={PipefitterPipeOffset} />
          <Route path="/machinist-wood-lathe" component={MachinistWoodLathe} />
          <Route path="/machinist-router-wood" component={MachinistRouterWood} />
          <Route path="/machinist-pipe-threading" component={MachinistPipeThreading} />
          <Route path="/machinist-thread-repair" component={MachinistThreadRepair} />
          <Route path="/carpenter-joist-boring" component={CarpenterJoistBoring} />
          <Route path="/carpenter-fastener-torque" component={CarpenterFastenerTorque} />
          <Route path="/carpenter-paint-calculator" component={CarpenterPaintCalculator} />
          <Route path="/wall-framing-calculator" component={WallFramingCalculator} />
          <Route path="/pipefitter-drain-roughin" component={PipefitterDrainRoughIn} />
          <Route path="/pipefitter-hanger-spacing" component={PipefitterHangerSpacing} />
          <Route path="/pipe-expansion-loop" component={PipeExpansionLoop} />
          <Route path="/hvac-duct-sizing" component={HVACDuctSizing} />
          <Route path="/hvac-bend-allowance" component={HVACBendAllowance} />
          <Route path="/hvac-cfm-calculator" component={HVACCFMCalculator} />
          <Route path="/hvac-duct-pressure-drop" component={HVACDuctPressureDrop} />
          <Route path="/hvac-refrigerant-saturation" component={HVACRefrigerantSaturation} />
          <Route path="/hvac-cooling-load" component={HvacCoolingLoad} />
          <Route path="/pid-tuning" component={PIDTuning} />
          <Route path="/modbus-rtu-timing" component={ModbusRTUTiming} />
          <Route path="/rs485-bus-design" component={RS485BusDesign} />
          <Route path="/fiber-link-budget" component={FiberLinkBudget} />
          <Route path="/poe-budget" component={PoEBudget} />
          <Route path="/control-loop-response" component={ControlLoopResponse} />
          <Route path="/scada-tag-bandwidth" component={SCADATagBandwidth} />
          <Route path="/industrial-ethernet" component={IndustrialEthernet} />
          <Route path="/baseline-comparison" component={BaselineComparison} />
          {/* ── AutoSpec calculators (migrated) ── */}
          <Route path="/vfd-sizer" component={VfdSizer} />
          <Route path="/motor-load" component={MotorLoad} />
          <Route path="/servo-inertia" component={ServoInertia} />
          <Route path="/braking-resistor" component={BrakingResistor} />
          <Route path="/soft-starter-selector" component={SoftStarterSelector} />
          <Route path="/power-factor-calc" component={PowerFactorCalc} />
          <Route path="/robot-joint-torque" component={RobotJointTorque} />
          <Route path="/motion-profile" component={MotionProfileBuilder} />
          <Route path="/robot-safety-distance" component={RobotSafetyDistance} />
          <Route path="/cobot-pfl" component={CobotPfl} />
          <Route path="/harmonic-thd" component={HarmonicThd} />
          <Route path="/accel-time" component={AccelTime} />
          <Route path="/panel-heat" component={PanelHeat} />
          <Route path="/pid-tuning-as" component={PidTuningAutospec} />
          <Route path="/control-valve-cv" component={ControlValveCv} />
          <Route path="/sil-pfd" component={SilPfd} />
          <Route path="/lopa-calc" component={LopaCalc} />
          <Route path="/alarm-rationalization" component={AlarmRationalization} />
          <Route path="/psv-sizing-as" component={PsvSizingAutospec} />
          <Route path="/psm-applicability" component={PsmApplicability} />
          <Route path="/haz-area-class" component={HazAreaClass} />
          <Route path="/sff-hft" component={SffHft} />
          <Route path="/api521-flare" component={Api521Flare} />
          <Route path="/isa106-proc-auto" component={Isa106ProcAuto} />
          <Route path="/iec60079-14-install" component={Iec6007914Install} />
          <Route path="/epa-rmp-screening" component={EpaRmpScreening} />
          <Route path="/ro-desal" component={RoDesal} />
          <Route path="/wue-calc" component={WueCalc} />
          <Route component={NotFound} />
        </Switch>
      </main>
      <footer className="border-t border-border mt-20 pt-12 pb-8 px-6">
        <div className="max-w-6xl mx-auto space-y-10">
          {/* Discovery surfaces — moved out of the top nav to keep the
              workspace bar focused on tools. Each card carries enough
              copy to communicate intent before the click. */}
          <div className="grid gap-6 md:grid-cols-2">
            <button
              type="button"
              onClick={() => setLoc("/marssim-software")}
              className="group block text-left rounded-xl border border-border bg-card/30 hover:bg-card/60 hover:border-primary/40 p-5 transition-colors"
            >
              <div className="text-[10px] font-mono uppercase tracking-widest text-primary mb-1">Featured platform</div>
              <div className="font-display font-bold text-foreground text-lg group-hover:text-primary transition-colors">
                MARSSIM Software <span className="text-primary">→</span>
              </div>
              <p className="text-xs text-muted-foreground mt-1.5 leading-relaxed">
                The only purpose-built MARSSIM Final Status Survey, ALARA, and NRC compliance platform. Survey-unit tracking, automated WRS / Sign tests, DCGL management, 4-agent AI consensus, and NRC-ready FSS reports under 10 CFR 20.1402.
              </p>
            </button>
            <button
              type="button"
              onClick={() => setLoc("/blog")}
              className="group block text-left rounded-xl border border-border bg-card/30 hover:bg-card/60 hover:border-primary/40 p-5 transition-colors"
            >
              <div className="text-[10px] font-mono uppercase tracking-widest text-primary mb-1">Knowledge base</div>
              <div className="font-display font-bold text-foreground text-lg group-hover:text-primary transition-colors">
                Engineering Blog <span className="text-primary">→</span>
              </div>
              <p className="text-xs text-muted-foreground mt-1.5 leading-relaxed">
                Peer-reviewed technical articles from licensed engineers — nuclear decommissioning (MARSSIM, DCGL, NRC licence termination), electrical (arc flash, NEC), mechanical, civil &amp; structural, data center, and O&amp;G process engineering.
              </p>
            </button>
          </div>

          <div className="flex justify-center">
            <div className="inline-flex items-center gap-2.5 rounded-lg border border-primary/40 bg-primary/10 px-3.5 py-2">
              <ShieldCheck className="w-4 h-4 text-primary shrink-0" />
              <div className="leading-tight text-left">
                <div className="text-xs font-bold tracking-wider text-foreground">SDVOSB</div>
                <div className="text-[10px] text-muted-foreground tracking-wide">Service-Disabled Veteran-Owned Small Business · Guardian Posse, LLC</div>
              </div>
            </div>
          </div>

          <div className="flex flex-col md:flex-row justify-between items-center gap-4 text-sm text-muted-foreground border-t border-border pt-6">
            <div>
              <span className="text-primary font-bold font-display tracking-wider">KOJIE</span><span className="font-bold font-display tracking-wider">.WORKS</span>
              <a href="https://gpcybersecurity.com" target="_blank" rel="noopener noreferrer" className="gold-text font-bold ml-2 text-xs tracking-widest hover:underline">· POWERED BY GUARDIAN POSSE ↗</a>
            </div>
            <p className="text-xs">Commercially licensed calculator bundle · Nuclear (MARSSIM · NRC 10 CFR 20.1402) · Electrical · Mechanical · Computer · Civil · Data Center · O&amp;G · Project Controls</p>
            <div className="flex items-center gap-3 text-xs">
              <a href={PLATFORM_URL} className="text-primary hover:underline">Access Kojie Platform →</a>
              <span className="opacity-30">·</span>
              <a href="https://gpcybersecurity.com" target="_blank" rel="noopener noreferrer" className="text-muted-foreground hover:text-foreground hover:underline">GPCybersecurity.com ↗</a>
            </div>
          </div>
        </div>
      </footer>
    </div>
  );
}

function PixelTracker() {
  const [loc] = useLocation();
  useEffect(() => {
    if (typeof window !== "undefined" && (window as any).fbq) {
      (window as any).fbq("track", "PageView");
    }
  }, [loc]);
  return null;
}

const NON_CALC_SLUGS = new Set(["", "blog", "marssim-software", "not-found"]);

function RouteTracker() {
  const [loc] = useLocation();
  useEffect(() => {
    const slug = loc.replace(/^\//, "").split("?")[0].split("#")[0];
    if (!slug || NON_CALC_SLUGS.has(slug) || slug.startsWith("blog/")) return;
    trackCalcUse(slug);
  }, [loc]);
  return null;
}

const configuredClerkPubKey = import.meta.env.VITE_CLERK_PUBLISHABLE_KEY as string | undefined;
const clerkPubKey = configuredClerkPubKey
  ? (import.meta.env.DEV ? configuredClerkPubKey : publishableKeyFromHost(window.location.hostname, configuredClerkPubKey))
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
        app: "kojie-tools",
      });
    }
  }, [isSignedIn, user]);
  return null;
}

// ── Site-wide auth gate ───────────────────────────────────────────────────────
const BASE_KT = ((import.meta as { env?: { BASE_URL?: string } }).env?.BASE_URL ?? "").replace(/\/$/, "");
const KT_API  = import.meta.env.PROD ? "/api/" : BASE_KT.replace("/kojie-tools", "/api-server/api/");

// Routes that bypass auth entirely (booth demos, public landing pages).
// The home page is the public front door; calculators and platform surfaces
// remain protected by the gate below.
// Nuclear calculations and basic results are public. Professional report/export
// workflows remain entitlement-gated inside the calculator UI.
const PUBLIC_PATHS = ["/", "/demo-station", "/nuclear-suite", ...NUCLEAR_SUITE_TOOLS.map((tool) => tool.path)];

function SiteAuthGate({ children }: { children: React.ReactNode }) {
  const { isLoaded, isSignedIn, user } = useUser();
  const { openSignIn, openSignUp } = useClerk();
  const logged = useRef(false);

  // Bypass auth for public demo paths
  const rawPath = window.location.pathname;
  const base = ((import.meta as { env?: { BASE_URL?: string } }).env?.BASE_URL ?? "").replace(/\/$/, "");
  const relativePath = rawPath.startsWith(base) ? rawPath.slice(base.length) : rawPath;
  if (PUBLIC_PATHS.some(p => relativePath === p || relativePath.startsWith(p + "/"))) {
    return <>{children}</>;
  }

  useEffect(() => {
    if (!isSignedIn || !user || logged.current) return;
    logged.current = true;
    fetch(`${KT_API}audit/nav`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        page: window.location.pathname,
        action: "site_access",
        app: "kojie-tools",
        userId: user.id,
        email: user.primaryEmailAddress?.emailAddress ?? null,
        ts: new Date().toISOString(),
        ua: navigator.userAgent.slice(0, 120),
      }),
    }).catch(() => {});
  }, [isSignedIn, user]);

  if (!isLoaded) {
    return (
      <div className="gp-forest-stage fixed inset-0 flex items-center justify-center">
        <div className="w-6 h-6 rounded-full border-2 border-amber-400/40 border-t-amber-400 animate-spin" />
      </div>
    );
  }

  if (!isSignedIn) {
    return (
      <div className="gp-forest-stage fixed inset-0 flex flex-col items-center justify-center p-6">
        <div className="absolute inset-0 pointer-events-none opacity-20"
          style={{ backgroundImage: "radial-gradient(circle, rgba(245,158,11,0.10) 1px, transparent 1px)", backgroundSize: "32px 32px" }} />

        <motion.div className="relative z-10 w-full max-w-sm flex flex-col items-center gap-6 text-center"
          initial={{ opacity: 0, y: 20 }} animate={{ opacity: 1, y: 0 }}
          transition={{ duration: 0.45, ease: "easeOut" }}>

          <div className="flex flex-col items-center gap-3">
            <div className="p-3.5 rounded-2xl border border-amber-400/25 bg-amber-400/8">
              <Lock className="w-7 h-7 text-amber-400" />
            </div>
            <div>
              <div className="font-mono text-[10px] uppercase tracking-widest text-amber-400/60 mb-1">
                Kojie AI · Nuclear Decommissioning Tools
              </div>
              <h1 className="text-2xl font-bold text-white">
                Restricted Platform
              </h1>
            </div>
          </div>

          <div className="rounded-xl border border-amber-400/15 bg-amber-400/5 px-5 py-4 text-left space-y-1.5">
            <div className="flex items-center gap-2 text-amber-300 text-xs font-semibold">
              <ShieldCheck className="w-3.5 h-3.5 shrink-0" />
              Access is monitored and logged
            </div>
            <p className="text-xs text-slate-400 leading-relaxed">
              This platform contains proprietary IP, patent-pending nuclear
              decommissioning calculators, and deployment tooling. All access events
              are timestamped and recorded. Sign in to continue.
            </p>
          </div>

          <div className="flex flex-col gap-2.5 w-full">
            <button
              onClick={() => openSignIn({})}
              className="flex items-center justify-center gap-2 w-full rounded-xl py-3 font-semibold text-sm text-black transition-all hover:opacity-90"
              style={{ background: "linear-gradient(135deg, #F59E0B, #fbbf24)" }}>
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
            Kojie AI · Guardian Posse™ · SDVOSB · Access Tracked
          </p>
        </motion.div>
      </div>
    );
  }

  return <>{children}</>;
}

function AppInner() {
  return (
    <ThemeProvider>
      <WouterRouter base={import.meta.env.BASE_URL.replace(/\/$/, "")}>
        <PcmChainProvider>
          <PixelTracker />
          <RouteTracker />
          <Router />
        </PcmChainProvider>
      </WouterRouter>
      <Toaster />
    </ThemeProvider>
  );
}

function App() {
  // Resolve old Pi bookmarks before the sibling's auth shell. The destination
  // remains protected by the Hub's own gate; credentials are never forwarded.
  const piDestination = legacyPiDestination(window.location.pathname, import.meta.env.BASE_URL);
  if (piDestination) return <HubPiLegacyRedirect destination={piDestination} />;
  // Public product explanation only. No calculator, workspace, file, identity
  // or API operations are mounted here; their authorization remains unchanged.
  const marketingPath = window.location.pathname.replace(/\/+$/, "");
  if (marketingPath === `${companyBase}/white-label`) {
    return <ThemeProvider><CompanyNav base={companyBase} current="/white-label" /><SiteMeta title="CMMC White Label | Guardian Posse" description="Protected document exchange for approved testers. Current pilot is non-CUI only; cloud CUI qualification is pending." path="/white-label" /><WhiteLabelOverview documentsHref={import.meta.env.VITE_WL_DOCUMENTS_WORKSPACE_URL} /></ThemeProvider>;
  }
  if (marketingPath === `${companyBase}/nucleus`) {
    return <ThemeProvider><CompanyNav base={companyBase} current="/nucleus" /><KojieNucleus /></ThemeProvider>;
  }
  // Login-free Hub computer: no Clerk provider and no site sign-in wall.
  if (isLocalOperatorAccessEnabled()) {
    return <LocalOperatorGate apiUrl={`${window.location.origin}/api`} appName="Kojie Tools"><AppInner /></LocalOperatorGate>;
  }
  if (!clerkPubKey) return <AppInner />;
  return (
    <ClerkProvider
      publishableKey={clerkPubKey}
      proxyUrl={clerkProxyUrl}
    >
      <PostHogIdentifier />
      <SiteAuthGate>
        <AppInner />
      </SiteAuthGate>
    </ClerkProvider>
  );
}

export default App;
