// AUTO-GENERATED. Run scripts/regen-calc-routes.mjs to refresh.

import { Route, Router as WouterRouter } from "wouter";
import {
  APIGravityConverter,
  About,
  ActivationInverseSolver,
  AdaptiveSurveyAdequacy,
  AdminAnalytics,
  AirSampleCalculator,
  AlaraCalculator,
  AlaraDoseBudget,
  Api754Classifier,
  ApiRetryBackoff,
  ArcFlashCalculator,
  AuditTrail,
  BaseConverter,
  BaselineComparison,
  BayesianSourceTerm,
  BeamCalculator,
  BearingLifeCalculator,
  BessSizingCalculator,
  BlogList,
  BlogPost,
  BowTieAnalyzer,
  CFR5059Screener,
  CIPipelineAnalyzer,
  CVSSCalculator,
  CarpenterBoardFeet,
  CarpenterCrownMolding,
  CarpenterFastenerTorque,
  CarpenterJoistBoring,
  CarpenterPaintCalculator,
  CarpenterPostFooting,
  CarpenterRafterCalculator,
  CarpenterStairCalculator,
  CfrPart11Assessor,
  ChangeControl,
  ChilledWaterSystemCalc,
  CollectiveDoseSequencer,
  ColumnBuckling,
  ComplianceChecker,
  CompressorCalculator,
  ConcreteStrengthCalculator,
  ConduitFillCalculator,
  ConfigManagement,
  ConfinedSpaceClassifier,
  ConstructionFeasibility,
  ConstructionManagement,
  ContainerizedDCPowerBalance,
  ContaminationAreaMapper,
  ControlLoopResponse,
  CoolingTowerSizing,
  CronBuilder,
  CryptoAgilityScorecard,
  DCAvailabilityMTBF,
  DCCommissioningPlanner,
  DCCoolingCalculator,
  DCLoadBankSizing,
  DCRedundancySizing,
  DPFlowCalculator,
  DacCalculator,
  DataCenterTCO,
  DataCenterTierClassifier,
  DataTransferTime,
  DcglCalculator,
  DecayStorageCalculator,
  DecomCostEstimate,
  DeconMethodSelector,
  DirectLiquidCoolingCalc,
  DoraMetrics,
  DoseRateStayTime,
  EACCalculator,
  EOQCalculator,
  EVMCalculator,
  EVMDashboard,
  EarthworkVolume,
  EconomizerAnalysis,
  FanSizingCalculator,
  FastenerTorqueCalculator,
  FaultCurrentCalculator,
  FdaPathwaySelector,
  FiberLinkBudget,
  FloatBurnRateCalculator,
  FluidProperties,
  FoundationSettlement,
  GasGeneratorFleetTopology,
  GasZFactor,
  GearDriveCalculator,
  GeneratorSizingCalculator,
  GitCommandBuilder,
  GridFeasibilityCalculator,
  GroundingSystemDesign,
  GroundwaterDoseModel,
  H2SSafetyCalculator,
  HNDLAdversaryCost,
  HTTPSecurityHeaders,
  HVACBendAllowance,
  HVACCFMCalculator,
  HVACDuctPressureDrop,
  HVACDuctSizing,
  HVACRefrigerantSaturation,
  HashGenerator,
  HazenWilliams,
  HazopWorksheet,
  HeatExchangerLMTD,
  Home,
  HotCellDecommissioning,
  HotspotEvaluator,
  HvacCoolingLoad,
  HydraulicCylinderCalculator,
  IPClassifier,
  IdeaEngineering,
  Iec62443SlAssessor,
  IndustrialEthernet,
  Iso10993Biocompat,
  Iso14644Cleanroom,
  Iso14971RiskMatrix,
  JWTDecoder,
  JenkinsCapacity,
  JenkinsfileGenerator,
  K8sResourcePlanner,
  KATVerifier,
  LaborRateCalculator,
  LeadOnPipeCalculator,
  LeadedGlassDisposal,
  LineBalancing,
  LoadTestCalculator,
  LoopDatasheets,
  LoopPerformanceLog,
  LoopPowerBudget,
  LoopScalingCalculator,
  MDACalculator,
  MTBFCalculator,
  MachinistAlaraCalculator,
  MachinistEngineBuilder,
  MachinistFeedsAndSpeeds,
  MachinistGCodeScanner,
  MachinistGCodeTranslator,
  MachinistKnurling,
  MachinistPipeThreading,
  MachinistRouterWood,
  MachinistSpindlePower,
  MachinistTapDrill,
  MachinistTaperCalculator,
  MachinistThreadRepair,
  MachinistWoodLathe,
  ManipulatorFailureDose,
  ManningsEquation,
  MarsSimLanding,
  MathVerification,
  MetaPromptBuilder,
  ModbusRTUTiming,
  MotorCircuitCalculator,
  MotorDriveAssets,
  MotorStartingAnalysis,
  MultiSourceShielding,
  NFPA72DetectorSpacing,
  NIOSHLifting,
  NIST171Tracker,
  NercCipClassifier,
  NeshapsStackScreener,
  NetworkPPSCalculator,
  NistAiRmf,
  NistCsfAssessor,
  NondestructiveAssayReport,
  NuclearCyberScreener,
  NuclearDataNormalizer,
  NudatLookup,
  OEECalculator,
  OEEDashboard,
  OccupationalDoseLedger,
  OnSiteGenerationCalc,
  OpAmpGain,
  PCBTraceWidth,
  PIDTuning,
  PLCIOSizing,
  PQCBandwidth,
  PQCInventory,
  PQCMigrationRoadmap,
  PQCSuiteRecommender,
  PSVSizingCalculator,
  PUECalculator,
  PanelScheduleBuilder,
  PasswordEntropyCalculator,
  PipeExpansionLoop,
  PipeWallThickness,
  PipefitterDrainRoughIn,
  PipefitterFittingMakeup,
  PipefitterHangerSpacing,
  PipefitterPipeOffset,
  PipefitterPipeSizing,
  PipefitterPipeSlope,
  PipefitterRollingOffset,
  PipelinePressureDrop,
  PlutoniumShipmentRegMap,
  PoEBudget,
  PortRiskReference,
  PowerFactorCorrection,
  PrecipitationIDF,
  PressureVesselDesign,
  ProcessCapability,
  ProjectStatusReport,
  ProjectWorkspace,
  PsychrometricCalculator,
  PumpCalculator,
  QueuingCalculator,
  RCTimeConstant,
  RLCResonanceCalculator,
  RS485BusDesign,
  RTDCalculator,
  RackCapacityPlanner,
  RadiationShieldingCalculator,
  RadiationUnitConverter,
  RadioactiveDecayCalculator,
  RaidCalculator,
  Recruiting,
  RegulationsLibrary,
  ReportBuilder,
  ResistorColorCode,
  RespiratoryProtectionAdvisor,
  RetainingWall,
  RiskRegister,
  RwpBuilder,
  SCADATagBandwidth,
  SCADATagRegister,
  SCurveGenerator,
  SampleSizeCalculator,
  ScanPlanner,
  ScenarioComparator,
  ScheduleCompressionCalculator,
  SeismicHazard,
  SemverCalculator,
  ShaftKeyCalculator,
  ShieldingCalculator,
  SignTestCalculator,
  SlaUptimeCalculator,
  SmearAnalysisCalculator,
  SmearConverter,
  SmearSwipeRollup,
  SoilBearingCapacity,
  SoilProfile,
  SourceGeometryCalculator,
  SpecificActivityCalculator,
  SpringDesignCalculator,
  SprintPlanner,
  SteamPipeSizing,
  SteelSectionProperties,
  SubnetCalculator,
  SumOfFractionsCalculator,
  TCPICalculator,
  TCPThroughputCalculator,
  TaktTimeCalculator,
  TechStackAdvisor,
  ThermalExpansionCalculator,
  ThermocoupleCalculator,
  ThreePointEstimate,
  TimelineEstimator,
  Timer555Calculator,
  ToleranceCalculator,
  TransformerSizing,
  TransportIndexCalculator,
  Trust,
  UPSRuntimeCalculator,
  UPSTransferTime,
  UnitRateCalculator,
  VLSMPlanner,
  VoIPBandwidthCalculator,
  VoltageDivider,
  VoltageDropCalculator,
  VolumeEstimator,
  WallFramingCalculator,
  WasteClassCalculator,
  WaterConsumptionEstimator,
  WbgtHeatStressCalc,
  WellheadGasToPower,
  WiFiPathLossCalculator,
  WireSizingCalculator,
  WrsCalculator,
} from "@workspace/kojie-tools/pages";

export const CALC_ROUTE_COUNT = 274;

export function CalcRoutes() {
  return (
    <WouterRouter base="/calc">
      <Route path="/" component={Home} />
      <Route path="/recruiting" component={Recruiting} />
      <Route path="/pqc-inventory" component={PQCInventory} />
      <Route path="/pqc-migration-roadmap" component={PQCMigrationRoadmap} />
      <Route path="/pqc-bandwidth" component={PQCBandwidth} />
      <Route path="/crypto-agility-scorecard" component={CryptoAgilityScorecard} />
      <Route path="/pqc-suite-recommender" component={PQCSuiteRecommender} />
      <Route path="/hndl-adversary-cost" component={HNDLAdversaryCost} />
      <Route path="/kat-verifier" component={KATVerifier} />
      <Route path="/math-verification" component={MathVerification} />
      <Route path="/audit-trail" component={AuditTrail} />
      <Route path="/about" component={About} />
      <Route path="/trust" component={Trust} />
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
      <Route path="/decom-cost-estimate" component={DecomCostEstimate} />
      <Route path="/cfr-5059-screener" component={CFR5059Screener} />
      <Route path="/nfpa72-detector-spacing" component={NFPA72DetectorSpacing} />
      <Route path="/confined-space-classifier" component={ConfinedSpaceClassifier} />
      <Route path="/transport-index-calculator" component={TransportIndexCalculator} />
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
      <Route path="/hotspot-evaluator" component={HotspotEvaluator} />
      <Route path="/data-normalizer" component={NuclearDataNormalizer} />
      <Route path="/decon-method-selector" component={DeconMethodSelector} />
      <Route path="/timeline-estimator" component={TimelineEstimator} />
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
      <Route path="/nist-ai-rmf" component={NistAiRmf} />
      <Route path="/nuclear-cyber-screener" component={NuclearCyberScreener} />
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
      <Route path="/plutonium-shipment-regulatory-map" component={PlutoniumShipmentRegMap} />
      <Route path="/control-loop-response" component={ControlLoopResponse} />
      <Route path="/scada-tag-bandwidth" component={SCADATagBandwidth} />
      <Route path="/industrial-ethernet" component={IndustrialEthernet} />
      <Route path="/baseline-comparison" component={BaselineComparison} />
    </WouterRouter>
  );
}
