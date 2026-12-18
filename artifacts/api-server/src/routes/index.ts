import { CLOUD_PILOT_BUILD } from "../lib/cloudPilotBootPolicy.js";
import { Router, type IRouter } from "express";
import { auditMiddleware, requireAuth, optionalAuth, requireApiKey, requireParentOrigin } from "../middleware/security.js";
import agentsRouter from "./agents";
import partnerRouter from "./partner";
import partnerBfsRouter from "./partner-bfs";
import partnerBfsPitchRouter from "./partner-bfs-pitch";
import evidencePackagesRouter from "./evidence-packages";
import partnerNlsRouter from "./partner-nls";
import partnerBrownAiRouter from "./partner-brown-ai";
import healthRouter from "./health";
import brandLogoRouter from "./brand-logo";
import aiConfigRouter from "./ai-config";
import ollamaHealthRouter from "./ollama-health";
import hubHealthRouter from "./hubHealth";
import projectsRouter from "./projects";
import airMonitoringRouter from "./air-monitoring.js";
import auditEvidenceRouter from "./audit-evidence.js";
import commandCenterRouter from "./command-center.js";
import storageRouter from "./storage";
import fpeSampleDownloadsRouter from "./fpeSampleDownloads";
import marssimRouter from "./marssim";
import marsameRouter from "./marsame";
import photosRouter from "./photos";
import reportsRouter from "./reports";
import documentsRouter from "./documents";
import schedulesRouter from "./schedules";
import contractRouter from "./contract";
import leadsRouter from "./leads";
import leadsAdminRouter from "./leadsAdmin.js";
import contactRouter from "./contact";
import stripeRouter from "./stripe";
import nuclearSuiteStripeRouter from "./nuclear-suite-stripe";
import gpRtosStripeRouter from "./gp-rtos-stripe";
import authRouter from "./auth";
import platformAuthRouter from "./platform-auth";
import platformHubEvidenceRouter from "./platform-hub-evidence.js";
import worldsocialRouter from "./worldsocial";
import intakeRouter from "./intake";
import siteBriefRouter from "./site-brief";
import chatRouter from "./chat";
import alaraRouter from "./alara";
import calendarRouter from "./calendar";
import settingsRouter from "./settings";
import relayRouter from "./relay";
import visionQuestionRouter from "./vision-question";
import dataNormalizeRouter from "./data-normalize";
import auditRouter, { auditExportRouter } from "./audit";
import calcEventsRouter from "./calc-events";
import calcSessionsRouter from "./calc-sessions";
import regulatoryCalculationRunsRouter from "./regulatory-calculation-runs";
import dbIntelligenceRouter from "./db-intelligence";
import nudatRouter from "./nudat";
import seismicRouter from "./seismic";
import nistRouter from "./nist";
import nist800160Router from "./nist-800-160.js";
import soilsRouter from "./soils";
import eiaRouter from "./eia";
import noaaRouter from "./noaa";
import loopDatasheetsRouter from "./loop-datasheets";
import tagRegisterRouter from "./tag-register";
import loopPerformanceRouter from "./loop-performance";
import motorAssetsRouter from "./motor-assets";
import workOrdersRouter from "./work-orders";
import pmSchedulesRouter from "./pm-schedules";
import partsRouter from "./parts";
import complianceRouter from "./compliance";
import oeeRecordsRouter from "./oee-records";
import evmRouter from "./evm";
import variationsRouter from "./variations";
import cmRouter from "./cm";
import recommendCalculatorsRouter from "./recommend-calculators";
import pageIntelligenceRouter from "./page-intelligence";
import cybersecurityRouter from "./cybersecurity";
import watchdogRouter from "./watchdog";
import quickAskRouter from "./quick-ask";
import demoSeedRouter from "./demo-seed";
import triadRouter from "./triad";
import autospecAiRouter from "./autospec-ai";
import nuclearAiRouter from "./nuclear-ai";
import ndaIsotopeIdRouter from "./nda-isotope-id";
import leadOnPipeAiRouter from "./lead-on-pipe-ai";
import blogAskRouter from "./blog-ask";
import monteCarloRouter from "./monte-carlo";
import fredRouter from "./fred";
import radnetRouter from "./radnet";
import envirofactsRouter from "./envirofacts";
import regAssistRouter from "./reg-assist";
import evidenceJacobRouter from "./evidence-jacob.js";
import contractorForensicsRouter from "./contractor-forensics";
import supplyChainRouter from "./supply-chain";
import intelNotesRouter from "./intel-notes";
import baselinesRouter from "./baselines";
import commandLogRouter from "./command-log";
import gmailRouter from "./gmail";
import rwpRouter from "./rwp";
import complianceReviewRouter from "./compliance-review";
import documentAssistRouter from "./document-assist";
import analyticsRouter from "./analytics";
import parseUniversalRouter from "./parse-universal";
import recruitingRouter from "./recruiting";
import recruitingSavedRouter from "./recruiting-saved";
import { recruitComplianceRouter } from "./recruitCompliance.js";
import recruitingPublicRouter from "./recruiting-public";
import recruiterAgentRouter from "./recruiter-agent";
import recruiterSelectionRouter from "./recruiter-selection";
import recruitingDailyBriefRouter from "./recruiting-daily-brief";
import outreachReviewsRouter from "./outreach-reviews";
import voiceRouter from "./voice";
import voiceDialogRouter from "./voiceDialog";
import regwatchRouter from "./regwatch";
import rpRouter from "./rp";
import legalVerifyRouter from "./legal-verify";
import legalCorpusRouter from "./legal-corpus";
import rtosSdkCheckRouter from "./rtos-sdk-check";
import verigateRouter from "./verigate";
import verigateNativeEvidenceRouter from "./verigate-native-evidence.js";
import governanceObserverRouter from "./governance-observer.js";
import zoConnectionsRouter from "./zo-connections.js";
import verigateKeysRouter from "./verigate-keys";
import nucleusKeysRouter from "./nucleus-keys";
import verigateNuclearRouter from "./verigate-nuclear";
import verigateTestbedRouter from "./verigate-testbed.js";
import verigateSquaredRouter from "./verigate-squared.js";
import verigate2SubsRouter from "./verigate2-subscriptions.js";
import nucleusC2Router from "./nucleus-c2";
import nucleusFieldRouter from "./nucleus-field.js";
import nucleusPipelineControlRouter from "./nucleus-pipeline-control.js";
import pi1GovernanceTrailRouter from "./pi1-governance-trail.js";
import nucleusProxyRouter from "./nucleus-proxy.js";
import nucleusFieldServerRouter from "./nucleus-field-server.js";
import nuclearEvidenceBrokerRouter from "./nuclear-evidence-broker.js";
import jacobCmmcRouter from "./jacob-cmmc.js";
import complianceFoundationRouter from "./compliance-foundation.js";
import adminSettingsRouter from "./admin-settings";
import adminOtpRouter     from "./admin-otp";
import oversightRouter from "./oversight";
import monitoringReviewRouter from "./monitoring-review";
import accountabilityRouter from "./accountability";
import calibrationRouter from "./calibration";
import driftRouter from "./drift";
import incidentRouter from "./incident";
import freshnessRouter from "./freshness";
import deploymentRouter from "./deployment";
import promptRouter from "./prompt";
import retentionRouter from "./retention";
import redteamRouter from "./redteam";
import pentestRouter from "./pentest";
import aiEscapePentestRouter from "./ai-escape-pentest.js";
import audittrailRouter from "./audittrail";
import policyRouter from "./policy";
import feedbackRouter from "./feedback";
import vulncorrectionRouter from "./vulncorrection";
import supplychainRouter from "./supplychain";
import trainingconfigRouter from "./trainingconfig";
import biasassessmentRouter from "./biasassessment";
import consentfairnessRouter from "./consentfairness";
import explainabilityRouter from "./explainability";
import overrideRouter from "./override";
import datacurrencyRouter from "./datacurrency";
import postmarketmonitoringRouter from "./postmarketmonitoring";
import pqccompliancebundleRouter from "./pqccompliancebundle";
import rtostaskcrtaRouter from "./rtostaskcrta";
import formalcompliancepredicateRouter from "./formalcompliancepredicate";
import rtospqckemRouter from "./rtospqckem";
import spiderclawFieldRouter from "./spiderclaw-field.js";
import spiderclawCoreRouter from "./spiderclaw-core.js";
import spiderclawReceiptsRouter from "./spiderclaw-receipts.js";
import spiderclawInstallRouter from "./spiderclaw-install.js";
import scCommandAgentRouter from "./sc-command-agent.js";
import scInferenceAuditRouter from "./sc-inference-audit.js";
// Sprint 8: rtosPCM FAM-T (PCM-LXXIII–LXXVI)
import stcreceiptRouter from "./stcreceipt";
import wecreceiptRouter from "./wecreceipt";
import mcrreceiptRouter from "./mcrreceipt";
import rdareceiptRouter from "./rdareceipt";
// Sprint 9: rtosPCM FAM-U (PCM-LXXVII–LXXX)
import rhareceiptRouter from "./rhareceipt";
import rfgreceiptRouter from "./rfgreceipt";
import risreceiptRouter from "./risreceipt";
import rcpreceiptRouter from "./rcpreceipt";
import ccbRouter from "./ccb";
import agpRouter from "./agp";
import stgRouter from "./stg";
import rmfRouter from "./rmf";
// Sprint 10: rtosPCM FAM-V Production Bridge (PCM-LXXXI–LXXXIV)
import harreceiptRouter from "./harreceipt";
import acrreceiptRouter from "./acrreceipt";
import scrreceiptRouter from "./scrreceipt";
import cbrreceiptRouter from "./cbrreceipt";
// Sprint 10: rtosPCM FAM-W Lifecycle & Compliance (PCM-LXXXV–LXXXVIII)
import crrreceiptRouter from "./crrreceipt";
import dtareceiptRouter from "./dtareceipt";
import fumreceiptRouter from "./fumreceipt";
import cabexportRouter from "./cabexport";
// Sprint 11: rtosPCM FAM-X Power-Adaptive Encoding (PCM-LXXXIX–XCII)
import pbrreceiptRouter from "./pbrreceipt";
import wcrreceiptRouter from "./wcrreceipt";
import thrreceiptRouter from "./thrreceipt";
import ecrreceiptRouter from "./ecrreceipt";
// Sprint 11: rtosPCM FAM-Y Production SDK Integrity (PCM-XCIII–XCVI)
import spareceiptRouter from "./spareceipt";
import vmrreceiptRouter from "./vmrreceipt";
import ucbreceiptRouter from "./ucbreceipt";
import svrreceiptRouter from "./svrreceipt";
import bparreceiptRouter from "./bparreceipt";
import rcrreceiptRouter from "./rcrreceipt";
import sperreceiptRouter from "./sperreceipt";
import rccrreceiptRouter from "./rccrreceipt";
import lecrreceiptRouter from "./lecrreceipt";
import vcgRouter from "./vcg";
import otRouter from "./ot";
import cmmcRouter from "./cmmc";
import siemRouter from "./siem";
import crossPlatformSdkRouter from "./cross-platform-sdk";
import secureMeetNotifyRouter from "./secure-meet-notify.js";
import timecardAiRouter from "./timecard-ai.js";
import expenseAiRouter from "./expense-ai.js";
import candidatePacksRouter from "./candidate-packs.js";
import adminSecretsRouter from "./admin-secrets.js";
import automationsRouter from "./automations.js";
import chainEngineRouter from "./chain-engine.js";
import conventionRouter from "./convention.js";
import { crmRouter } from "./crm.js";
import { recruitingCrmBridgeRouter } from "./recruiting-crm-bridge.js";
// FAM-SACL — Sovereign Agentic Command Loop (GP-#2240–#2249)
import { fpeRouter } from "./fpe.js";
import { fpeHarvestDemoRouter } from "./fpe-harvest-demo.js";
import saclRouter from "./sacl.js";
import arcRouter from "./arc.js";
import qgxComputePathRouter from "./qgxComputePath.js";
import aitRouter from "./ait.js";
import grdRouter from "./grd.js";
import wsmRouter from "./wsm.js";
import { sovereignPackageRouter } from "./sovereign-package.js";
import { sovereignDogfoodingRouter } from "./sovereign-dogfooding.js";
import operationalConvergenceRouter from "./operational-convergence.js";
import { governedLearningRouter } from "./governed-learning.js";
import governedTrainingRouter from "./governed-training.js";
import { governanceReportWorkspacesRouter } from "./governance-report-workspaces.js";
import { governanceContextRouter } from "./governance-context.js";
import { geospatialGovernanceProtectedRouter, geospatialGovernancePublicRouter } from "./geospatial-governance.js";
import guardianConnectionFabricRouter from "./guardian-connection-fabric.js";
import { agentActivityPublicRouter, agentActivityRouter } from "./agent-activity-ledger.js";
import mintLayer3SupportRouter from "./mint-layer3-support.js";
import lsoaModelPreparationVerifyRouter from "./lsoa-model-preparation-verify.js";
import { pi2EvidenceRouter } from "./pi2-evidence.js";
import landingTelemetryRouter from "./landing-telemetry.js";
import cybersecurityResponsesRouter from "./cybersecurity-responses.js";
import officeGovernanceDemoRouter from "./office-governance-demo.js";
import rtosTelemetryRouter from "./rtos-telemetry.js";
import radiologicalDemoRouter from "./radiological-demo.js";

const router: IRouter = Router();
// This product runs only in its separately bound minimal deployment. Never
// silently adopt the shared platform database, storage or identity authority.
router.use("/white-label-documents", (_req, res) => {
  res.status(503).json({ error: "dedicated_document_deployment_not_configured" });
});
// Exact public projection before catch-all child guards and audit DB writes.
// Existing telemetry, Governor and RTOS mutation authorization is untouched.
router.use(landingTelemetryRouter);
router.use(cybersecurityResponsesRouter);
router.use(officeGovernanceDemoRouter);
router.use(rtosTelemetryRouter);
router.use(radiologicalDemoRouter);
// Exact-path routers above have no catch-all middleware. This path-scoped
// catalog still precedes every unrelated root-mounted authorization guard.
// Readback authenticates itself and must precede the command router's local-host wall.
router.use("/spiderclaw", scInferenceAuditRouter);
router.use("/spiderclaw", scCommandAgentRouter);
router.use(auditMiddleware);

// Telemetry owns endpoint-specific owner/operator/ticket/signature guards.
// Mount before unrelated root-mounted catch-all routers so machine enrollment
// and signed beacons reach those guards, without weakening authentication.
router.use(piTelemetryRouter);

// Narrow public native-Mac verification read. Keep before the protected wall;
// it authenticates only the HMAC plan ticket and has no mutation endpoints.
router.use(lsoaModelPreparationVerifyRouter);

// Authenticated tenant-scoped convergence must precede broad/public routers and
// the protectedRouter wall so no catch-all middleware can shadow its exact path.
router.use(operationalConvergenceRouter);
// Tenant-scoped governed learning owns its own authenticated/admin boundaries.
router.use(governedLearningRouter);
// Hash-only tool usage evidence becomes a governed candidate only; it never trains a model.
router.use(governedTrainingRouter);
// The protocol contract and its machine-signed endpoints own their own
// credential boundary, so they must precede the broad browser JWT wall.
router.use(geospatialGovernancePublicRouter);
// A distinct public-key-only protocol boundary; it is intentionally mounted
// before the browser JWT wall and does not share relay/SSO/HMAC credentials.
router.use(guardianConnectionFabricRouter);
// The signed ingestion boundary is intentionally public-key authenticated and
// must precede the broad browser-auth wall; all other ledger routes self-gate.
router.use(agentActivityPublicRouter);
// Pi2 evidence has a separate registered-Ed25519 receipt boundary and remains
// strictly passive; owner/global reads and admin binding routes gate themselves.
router.use(pi2EvidenceRouter);
// User-authored Defense Case material has its own signed-in-only API route.
// MINT Layer 3 support policy and deterministic fail-closed decisions.
// Mounted before the auth wall, but each endpoint enforces requireAuth itself.
router.use(mintLayer3SupportRouter);

// ── Public routes (no auth token required) ───────────────────────────────────
router.use(healthRouter);
router.use(brandLogoRouter);
// Public, non-secret AI-mode indicator (local model vs hosted) — see
// ai-config.ts for why only the boolean is ever exposed.
router.use(aiConfigRouter);
router.use(ollamaHealthRouter);
router.use(hubHealthRouter);    // deep health check for Pi pre-flight (/api/hub/health)
router.use(leadsRouter);
// Clerk-authenticated CRM lead admin routes (Bearer token from useAuth().getToken()).
// Must follow leadsRouter: requireAdmin in leadsRouter calls next('router') when a
// Bearer token is present, so Clerk requests fall through here automatically.
router.use(leadsAdminRouter);
router.use(contactRouter);
router.use(stripeRouter);
// Fixed-product Nuclear Calculator Suite billing. This router is intentionally
// separate from legacy Stripe routes so their caller contracts remain intact.
router.use(nuclearSuiteStripeRouter);
router.use(gpRtosStripeRouter);
router.use(authRouter);
router.use(platformAuthRouter);
// Exact handlers authenticate local accounts themselves, before the Clerk wall.
import localGovernorRouter from "./local-governor.js";
router.use(localGovernorRouter);
import nativeHubLogsRouter from "./native-hub-logs.js";
router.use(nativeHubLogsRouter);
import macHubNetworkRouter from "./mac-hub-network.js";
router.use(macHubNetworkRouter);
import networkNucleusRouter from "./network-nucleus.js";
router.use(networkNucleusRouter);
router.use(platformHubEvidenceRouter);
router.use(worldsocialRouter);
router.use(intakeRouter);
router.use(siteBriefRouter);
router.use(relayRouter);
router.use(calcEventsRouter);
router.use(calcSessionsRouter);
router.use(regulatoryCalculationRunsRouter);
router.use(analyticsRouter);
router.use(nudatRouter);
router.use(seismicRouter);
router.use(nistRouter);
router.use(nist800160Router);
router.use(soilsRouter);
router.use(eiaRouter);
router.use(noaaRouter);
router.use(recommendCalculatorsRouter);
router.use(secureMeetNotifyRouter);
router.use(timecardAiRouter);
router.use(expenseAiRouter);
router.use(candidatePacksRouter);
router.use(blogAskRouter);
router.use(ndaIsotopeIdRouter);
router.use(leadOnPipeAiRouter);
router.use(legalVerifyRouter);
router.use(legalCorpusRouter);
router.use(rtosSdkCheckRouter);
router.use(verigateRouter);
router.use(verigateNativeEvidenceRouter);
router.use(governanceObserverRouter);
router.use(zoConnectionsRouter);
router.use(verigateKeysRouter);
router.use(nucleusKeysRouter);
router.use(verigateNuclearRouter);
router.use(verigateTestbedRouter);
router.use(verigateSquaredRouter);
router.use(verigate2SubsRouter);
router.use(nucleusC2Router);
router.use(nucleusFieldRouter);
router.use(nucleusPipelineControlRouter);
router.use(pi1GovernanceTrailRouter);
router.use(nucleusProxyRouter);
router.use(nucleusFieldServerRouter);
router.use(fredRouter);
router.use(radnetRouter);
router.use(envirofactsRouter);
router.use(recruitingPublicRouter);
// Regulation watch — public, read-only, cached. No auth required because
// it's just a proxy onto the public Federal Register API.
router.use(regwatchRouter);
// Radiation Protection knowledge corpus — public read-only API onto the
// rp_docs/rp_sections/rp_glossary tables (P121, future DOE/NRC docs).
// Ingestion happens out-of-band via scripts/ingest-rp-doc.ts; no mutating
// HTTP endpoints, so safe to mount as fully public.
router.use(rpRouter);
// MPS Time Tracker — standalone app with its own auth (email+password).
// All routes are gated by `requireMpsAuth` inside the router itself, so it
// mounts on the public router but only `/mps/auth/*` is actually reachable
// without a token.
// Recruiting CRM is now a free, anonymous tool exposed via kojie-tools.
// Mounted with `optionalAuth` so:
//   • Signed-in guardian-qs users (Bearer JWT) still resolve to their
//     verified email — legacy email-keyed contacts/pipeline/notes remain
//     visible after the move.
//   • Anonymous kojie-tools visitors fall back to a per-browser
//     `X-Recruiting-Session` UUID (localStorage) which is namespaced as
//     `guest:<uuid>` inside ownerOf() so it can never collide with a real
//     email. Mutating handlers below require a non-empty owner key, so a
//     request with neither auth nor session header cannot poison shared
//     tables (jobs, companies, aggregated jobs).
router.use(optionalAuth, recruitingRouter);
// Regulatory Composition Score + Compliance Brief Generator — no auth required
// for RCS (deterministic math) and read-only targets list; brief generation
// is also public (no DB writes). Sits alongside the recruiting router.
router.use(recruitComplianceRouter);
// Saved jobs — per-owner bookmarks. Same auth posture as recruitingRouter
// (optionalAuth → verified email or guest:<uuid>), so anonymous bookmarks
// survive across reloads but never collide with a real user's list.
router.use(optionalAuth, recruitingSavedRouter);

// Talent Scout agent loop — admin-gated server-side via requireAuth +
// requireAdmin chained inside the router itself. Mounted at the top level
// because the gate is enforced inside, not by mounting position.
router.use(recruiterAgentRouter);
router.use(outreachReviewsRouter);
router.use(recruiterSelectionRouter);
router.use(recruitingDailyBriefRouter);

// Outbound voice calls (Twilio + ElevenLabs). The TwiML status/recording
// callback POSTs from Twilio are unauthenticated and the in-router handlers
// only mutate the row whose `:id` is in the URL. The mutating POST /calls
// route enforces admin server-side. `optionalAuth` runs so the admin email
// is resolved from the Bearer token when present.
router.use(optionalAuth, voiceRouter);

// Bidirectional AI voice dialog (Phase-2). Sibling to voiceRouter —
// dispatches outbound calls that bridge the candidate's live audio to
// an ElevenLabs Conversational AI agent over Twilio Media Streams.
// POST /voice/dialog/start is admin-gated inside the router; the TwiML
// fetch route is unauthenticated (Twilio fetches with no credentials)
// but reveals only a single-use HMAC-signed wss URL — see voiceDialog.ts.
router.use(optionalAuth, voiceDialogRouter);

// Pi Upgrades catalog status — public GET, admin-key PUT ─────────────────────
// Stores "available" / "preview" / "coming-soon" per node ID so BFS can flip
// a node live without a code deploy. Falls back to hardcoded defaults in the
// frontend when this endpoint is unreachable.
import piUpgradesStatusRouter from "./pi-upgrades-status.js";
router.use(piUpgradesStatusRouter);

// Kojie Tools public access gate — POST /api/kojie-gate/claim + GET /verify.
// Must stay PUBLIC: it's the front door for anonymous visitors.
import kojieGateRouter from "./kojie-gate";
router.use(kojieGateRouter);

// Public CAN-SPAM unsubscribe endpoint. MUST stay before requireAuth so
// cold-outreach recipients (who don't have a kojie.works account) can use
// it. Auth is the HMAC-signed token in the query string. See
// services/emailFooter.ts and routes/unsubscribe.ts.
import unsubscribeRouter from "./unsubscribe";
router.use(unsubscribeRouter);

// ── Demo Live Telemetry — public SSE booth dashboard (no auth required) ───────
// Must stay BEFORE protectedRouter — protectedRouter.use(requireAuth) has no
// path guard and rejects all unauthenticated requests before they reach routes
// mounted after it.  Demo endpoints are intentionally public for booth use.
import demoLiveRouter from "./demo-live.js";
router.use(demoLiveRouter);

// ── Pi Dashboard — local-only kiosk page, no auth (Pi has no browser session)
// GET /pi-dashboard  → full-screen HTML dashboard for a monitor plugged into Pi
// GET /api/pi-status → JSON system stats (CPU, RAM, temp, disk, services)
// Must stay BEFORE protectedRouter so the Pi's Chromium kiosk can reach it.
import piDashboardRouter from "./piDashboard.js";
router.use(piDashboardRouter);

// ── FPE AI Governor — offline-first project controls governance engine ─────────
// POST /fpe/govern        → runs governance scan via local Ollama or cloud AI
// GET  /fpe/govern/models → lists installed Ollama models + Pi model guide
// Called from the FPE frontend (bearer-tokenless Vite dev environment).
import fpeGovernorRouter from "./fpeGovernor.js";
router.use(fpeGovernorRouter);

// ── FPE Training Packs — regulation corpus management ─────────────────────────
// GET    /fpe/training-packs             → list all packs + install status
// POST   /fpe/training-packs/:id/install → mark pack as installed
// DELETE /fpe/training-packs/:id         → uninstall pack
// GET    /fpe/training-packs/corpus-stats → summary counts
import fpeTrainingPacksRouter from "./fpeTrainingPacks.js";
router.use(fpeTrainingPacksRouter);

// ── SovereignPi Node Registry — first-boot registration + fleet listing ────────
// POST /pi/register             → first-boot registration
// PUT  /pi/nodes/:id/heartbeat  → update last_seen
// GET  /pi/nodes                → fleet listing
// GET  /pi/nodes/:id            → single node detail
import piNodesRouter from "./piNodes.js";
router.use(piNodesRouter);

// ── Governed Pi orchestration — outbound polling for DHCP/NAT nodes ───────────
import piOrchestrationRouter from "./pi-orchestration.js";
router.use(piOrchestrationRouter);

// ── Hub Integrity & Tamper Monitoring — GP-#1886–#1888 ───────────────────────
// POST /api/hub/seal                (admin) Run harden-hub.sh + record seal
// GET  /api/hub/integrity           (admin) Latest seal record + tamper summary
// POST /api/hub/report-tamper       (node/admin) Pi tamper report → hub alert
// GET  /api/hub/tamper-log          (admin) Full tamper event log
// POST /api/hub/tamper-log/:id/ack  (admin) Acknowledge investigated event
// Regulatory: SI-7, IR-6, AU-2, AU-9, CA-7
import hubIntegrityRouter from "./hub-integrity.js";
router.use(hubIntegrityRouter);

// ── Pi Network Sovereignty — GP-#1889 PILW-CR ────────────────────────────────
// GET  /api/pi/network/info               Node network identity (IP, hostname)
// GET  /api/pi/network/scan               ARP/neighbor scan → device list
// GET  /api/pi/network/firewall/rules     Current allow/deny rules
// POST /api/pi/network/firewall/allow     Allow an IP (admin-auth)
// POST /api/pi/network/firewall/deny      Block an IP (admin-auth)
// DELETE /api/pi/network/firewall/rules/:id  Remove a rule (admin-auth)
// Regulatory: SC-7, AC-3, AC-17, CA-7, SI-4
import piNetworkRouter from "./pi-network.js";
router.use(piNetworkRouter);

// ── Pi Installer Enclave — FAM-PIE GP-#2220–#2229 GP-NP-133 ──────────────────
// "The One Pi to Rule Them All" — crossover-cable super-admin installer.
// MUST stay before protectedRouter — enclave endpoints authenticate via their
// own short-lived JWT (source:"enclave-crossover"), not the standard Clerk/platform
// auth.  The Hub's trust anchor is the source IP being on the enclave subnet.
//
// GET  /api/pi-enclave/ping                        — detect enclave subnet (PIEA-CR)
// POST /api/pi-enclave/key-ceremony                — HMAC challenge/response (PIEF-CR)
// POST /api/pi-enclave/announce                    — issue super-admin JWT (PIEB-CR)
// POST /api/pi-enclave/heartbeat                   — keepalive (PIED-CR)
// GET  /api/pi-enclave/install/progress/:sessionId — SSE stream (PIEH-CR)
// POST /api/pi-enclave/install/push-bundle         — stream offline bundle (PIEC-CR)
// POST /api/pi-enclave/install/run-step            — execute install step (PIEH-CR)
// GET  /api/pi-enclave/status                      — session status (PIEE-CR)
// POST /api/pi-enclave/install/rollback            — restore checkpoint (PIEI-CR)
// POST /api/pi-enclave/seal                        — Merkle sovereignty capstone (PIEQ-CR)
// GET  /api/pi-enclave/install-script              — download bash installer
// GET  /api/pi-enclave/audit                       — read audit chain (PIEE-CR)
import { piEnclaveRouter } from "./pi-enclave.js";
router.use(piEnclaveRouter);

// ── Pi2 Pen Testing Enclave — FAM-PTP GP-#1766–#1775 ─────────────────────────
// PIE-style session/key ceremony/SSE protocol for the Pen Testing Pi.
// Network-connected (LAN) rather than crossover cable; trust via admin key +
// key ceremony + source-IP-bound JWT.
//
// GET  /api/pi2-enclave/install-script  — generate Pi2 bootstrap shell script
// POST /api/pi2-enclave/key-ceremony    — nonce + HMAC challenge (10-min TTL)
// POST /api/pi2-enclave/announce        — validate ceremony → IP-bound JWT
// POST /api/pi2-enclave/heartbeat       — keepalive
// GET  /api/pi2-enclave/progress/:id    — SSE install progress stream
// GET  /api/pi2-enclave/status          — session + audit summary
// POST /api/pi2-enclave/push-bundle     — declare bundle hash/size (PT2B-CR)
// POST /api/pi2-enclave/run-step        — execute Pi2 install step (PT2S-CR)
// POST /api/pi2-enclave/rollback        — revert to checkpoint (PT2R-CR)
// POST /api/pi2-enclave/seal            — Merkle capstone (PT2Q-CR)
// GET  /api/pi2-enclave/audit           — audit log entries
// GET  /api/pi2-enclave/bundle-hash     — declared bundle SHA-256 for verification
import pi2EnclaveRouter from "./pi2-enclave.js";
router.use("/pi2-enclave", pi2EnclaveRouter);

// ── Regulation Update Tracker — GP-#1992 ─────────────────────────────────────
// Public read endpoints (frameworks, events, status) + admin-gated manual run.
// MUST stay before protectedRouter — public endpoints need no auth.
import regTrackerRouter from "./reg-tracker.js";
router.use(regTrackerRouter);

// ── LSOA Early Access — public, no auth required ─────────────────────────────
// MUST stay before protectedRouter — anyone landing on the public product page
// should be able to sign up without a Guardian Posse account.
import lsoaRouter from "./lsoa.js";
router.use(lsoaRouter);

// FAM-SCS — Sovereign Code Seal (GP-#2355–#2357)
// Merkle-tree + CRTA chain seal of source code — IP protection
import sourceSealRouter from "./sourceSeal.js";
router.use(sourceSealRouter);

import awbRouter from "./awb.js";
router.use(awbRouter);

import grcRelayRouter from "./grc-relay.js";
router.use(grcRelayRouter);

import fdaCorpusRouter from "./fda-corpus.js";
router.use(fdaCorpusRouter);

// FAM-HNL — Home Network Log Intelligence (GP-#2380–#2384)
import { hnlPublicRouter, hnlProtectedRouter } from "./hn-logs.js";
router.use(hnlPublicRouter);            // POST /hn-logs/ingest — Pi bearer token, before auth wall

// FAM-HCC — Hub Cluster Command endpoints (GP-#2945–#2954)
// Pi poll/ACK/alert routes use per-node HMAC; fleet and workspace actions verify
// Clerk workspace membership internally. This router stays before protectedRouter.
import { hccPublicRouter } from "./hcc.js";
router.use(hccPublicRouter);

// FAM-BBW — Bash Bunny Wizard (GP-#2385–#2394)
import { bbwPublicRouter, bbwPrivateRouter } from "./hak5-bbw.js";
router.use(bbwPublicRouter);            // POST /hak5-bbw/usb-report, /hak5-bbw/loot — PENTEST/KOJIE key

// FAM-HTB — Hak5 RTOS Telemetry Bridge (GP-#2210–#2219)
// SSE /stream, GET /health, GET /receipts are public for dashboard polling.
// All mutating endpoints enforce Bearer PENTEST_API_KEY internally — safe before auth wall.
import { hak5RtosRouter } from "./hak5-rtos.js";
router.use(hak5RtosRouter);

// FAM-LCH — Local Channel Hub public endpoints (GP-#2290–#2299)
// No auth — localhost trust model. POST /send, GET /feed (SSE), GET /status, POST /subscribe
import { lchPublicRouter, lchProtectedRouter } from "./lch.js";
router.use(lchPublicRouter);

// FAM-LAP — Local Agent Protocol public endpoints (GP-#2310–#2319)
// No user JWT — agent identity requires LAP-Agent-Id plus an active session token.
import { lapPublicRouter, lapProtectedRouter } from "./lap.js";
router.use(lapPublicRouter);

// White Label Registry — public GETs only (GlobalNav fetches active partners
// without requiring the user to be signed in).
import { wlrPublicRouter, wlrProtectedRouter } from "./white-label-registry.js";
router.use(wlrPublicRouter);

// Authenticated, tenant-scoped operational telemetry for white-label workspaces.
// The router verifies Clerk sessions itself so browser cookie auth works before
// the legacy bearer-token protectedRouter wall.
import whiteLabelTelemetryRouter from "./white-label-telemetry.js";
router.use(whiteLabelTelemetryRouter);

// Clerk-authorized customer installation claims use a separately pinned key
// from an existing owner-scoped enrollment; they are not HCC fleet status.
import whiteLabelInstallationReceiptsRouter from "./white-label-installation-receipts.js";
router.use(whiteLabelInstallationReceiptsRouter);

// Customer provisioning and private tenant resources require verified Clerk
// identity; mount before the broad legacy bearer-token auth wall.
import whiteLabelCustomersRouter from "./white-label-customers.js";
router.use(whiteLabelCustomersRouter);

// Command center activity accepts exchanged Clerk sessions and active local
// platform accounts with its own read-only identity check; mount it before the
// legacy bearer wall so that wall stays unchanged for every other route.
router.use(commandCenterRouter);

// ── Protected routes (valid JWT Bearer token required) ───────────────────────
const protectedRouter = Router();
// Owner-approved historical case downloads only; generic storage stays protected.
router.use(fpeSampleDownloadsRouter);
protectedRouter.use(requireAuth);
protectedRouter.use(agentActivityRouter);
// Immutable, owner-scoped governance report workspaces.
protectedRouter.use(governanceReportWorkspacesRouter);
protectedRouter.use(governanceContextRouter);
protectedRouter.use(geospatialGovernanceProtectedRouter);
// Customer-scoped install planning and AI provider secrets. This is mounted
// behind the verified-auth wall: provider configuration never accepts headers
// that merely claim an owner identity.
protectedRouter.use("/sovereign-package", sovereignPackageRouter);
protectedRouter.use(sovereignDogfoodingRouter);

import calcWorkflowsRouter from "./calc-workflows";
import calcPhaseTagsRouter from "./calc-phase-tags";
import calcSheetEmailRouter from "./calc-sheet-email.js";
// FAM-LNA — LAN Network Analyst (GP-#2260–#2269)
import lnaRouter from "./lna.js";
protectedRouter.use(lnaRouter);
protectedRouter.use(calcSheetEmailRouter); // POST /calc-sheet/email — nuclear calc sheets by email
protectedRouter.use(wlrProtectedRouter); // White Label Registry mutations

protectedRouter.use(hnlProtectedRouter); // GET /hn-logs/stream|entries|threats|analyze|status
protectedRouter.use(bbwPrivateRouter);   // GET/POST /hak5-bbw/devices|templates|payloads|loot|campaigns

// FAM-GRC-M — Governance Risk & Compliance Management Hub (GP-#2815–#2824) · GP-NP-188
import grcmRouter from "./grcm.js";
protectedRouter.use(grcmRouter);

// FAM-SRM — Security Risk Metrics (GP-#2825–#2834) · GP-NP-189
import { srmRouter } from "./srm.js";
protectedRouter.use(srmRouter);

// FAM-PAM — Privileged Access Management (GP-#2835–#2844) · GP-NP-190
import { pamRouter } from "./pam.js";
protectedRouter.use(pamRouter);

// FAM-DCE — Data Center & Environment Security (GP-#2845–#2854) · GP-NP-191
import { dceRouter } from "./dce.js";
protectedRouter.use(dceRouter);

// FAM-CYB — Cybersecurity Operations Center (GP-#2855–#2864) · GP-NP-192
import { cybRouter } from "./cyb.js";
protectedRouter.use(cybRouter);

// FAM-THR — Threat Hunting Platform (GP-#2865–#2874) · GP-NP-193
import { thrRouter } from "./thr.js";
protectedRouter.use(thrRouter);

// FAM-AIR — AI Risk Governance (GP-#2875–#2884) · GP-NP-194
import { airRouter } from "./air.js";
import { sovereignAirRoutingRouter } from "./sovereign-air-routing.js";
protectedRouter.use("/air", sovereignAirRoutingRouter);
protectedRouter.use(airRouter);

// FAM-NSM — Network Security Monitoring (GP-#2885–#2894) · GP-NP-195
import { nsmRouter } from "./nsm.js";
protectedRouter.use(nsmRouter);

// FAM-FRN — Forensics & Response Node (GP-#2895–#2904) · GP-NP-196
import { frnRouter } from "./frn.js";
protectedRouter.use(frnRouter);

// FAM-SAW — Security Awareness & Training (GP-#2905–#2914) · GP-NP-197
import { sawRouter } from "./saw.js";
protectedRouter.use(sawRouter);

// FAM-IAP — Insider Threat & Anomaly Platform (GP-#2805–#2814) · GP-NP-187
import iapRouter from "./iap.js";
protectedRouter.use(iapRouter);

// FAM-EDR — Endpoint Detection & Response (GP-#2795–#2804) · GP-NP-186
import edrRouter from "./edr.js";
protectedRouter.use(edrRouter);

// FAM-TIM — Threat Intelligence Marketplace (GP-#2785–#2794) · GP-NP-185
import timRouter from "./tim.js";
protectedRouter.use(timRouter);

// FAM-CSP — Cloud Security Posture (GP-#2775–#2784) · GP-NP-184
import cspRouter from "./csp.js";
protectedRouter.use(cspRouter);

// FAM-IDM — Identity & Access Governance (GP-#2765–#2774) · GP-NP-183
import idmRouter from "./idm.js";
protectedRouter.use(idmRouter);

// FAM-CMG — Compliance Management Gateway (GP-#2755–#2764) · GP-NP-182
import cmgRouter from "./cmg.js";
protectedRouter.use(cmgRouter);

// FAM-DLP — Data Loss Prevention Engine (GP-#2745–#2754) · GP-NP-181
import dlpRouter from "./dlp.js";
protectedRouter.use(dlpRouter);

// FAM-NRM — Network Risk Monitor (GP-#2735–#2744) · GP-NP-180
import nrmRouter from "./nrm.js";
protectedRouter.use(nrmRouter);

// FAM-PHT — Phishing & Human Threat Engine (GP-#2725–#2734) · GP-NP-179
import phtRouter from "./pht.js";
protectedRouter.use(phtRouter);

// FAM-SSM — Supply Chain Security Monitor (GP-#2715–#2724) · GP-NP-178
import ssmRouter from "./ssm.js";
protectedRouter.use(ssmRouter);

// FAM-BCM — Business Continuity Management (GP-#2705–#2714) · GP-NP-177
import bcmRouter from "./bcm.js";
protectedRouter.use(bcmRouter);

// FAM-DPR — Data Privacy & Rights Engine (GP-#2695–#2704) · GP-NP-176
// GDPR/CCPA/HIPAA lifecycle: 18 data categories, consent ledger, DSAR 30-day
// tracker, DPIA risk assessor, retention engine, 72-hour breach reporter,
// cross-border transfers, privacy notice manager, minimization scanner.
import dprRouter from "./dpr.js";
protectedRouter.use(dprRouter);

// FAM-SEC — Security Event Correlation (GP-#2685–#2694) · GP-NP-175
// SIEM-grade event correlation: 15 correlation rules, dedup/suppression,
// incident case manager, escalation workflow, 6 TI feeds, MITRE chain, artifact vault.
import secRouter from "./sec.js";
protectedRouter.use(secRouter);

// FAM-CLD — Cloud Security Posture (GP-#2675–#2684) · GP-NP-174
// CSPM: multi-cloud asset inventory, 25 CIS misconfig findings,
// IAM overprivilege scanner, storage exposure, 5-framework mapper, CSPM score.
import cldRouter from "./cld.js";
protectedRouter.use(cldRouter);

// FAM-EPR — Endpoint Protection & Response (GP-#2665–#2674) · GP-NP-173
// EDR: 15 behavioral patterns, quarantine log, forensic timeline,
// live response sessions, health scorecard 0–100, 10 hunt queries, lateral movement.
import eprRouter from "./epr.js";
protectedRouter.use(eprRouter);

// FAM-ERM — Enterprise Risk Management (GP-#2655–#2664) · GP-NP-172
// COSO ERM 2017 + ISO 31000; 40-risk universe (8 categories), 12 KRIs,
// bow-tie, stress-test, interconnection mapper, board risk report.
import ermRouter from "./erm.js";
protectedRouter.use(ermRouter);

// FAM-IAP — Identity & Access Provisioning (GP-#2645–#2654) · GP-NP-171
// Superseded by FAM-IAP Insider Threat & Anomaly Platform (GP-#2805–#2814).
// Router already mounted above — do not re-import.

// FAM-SRA — Security Risk Assessment (GP-#2635–#2644) · GP-NP-170
// NIST SP 800-30 5×5 matrix, 15 threat scenarios, control maturity scorer,
// residual risk calc, RAR workflow, treatment planner, 90-day review cadence.
import sraRouter from "./sra.js";
protectedRouter.use(sraRouter);

// FAM-ABM — Adversarial Behavior Monitor (GP-#2625–#2634) · GP-NP-169
// 20 ATT&CK techniques, 10 detection rules, emulation planner, purple team,
// red team findings, honeypot traps, dwell-time analytics, alert correlation.
import abmRouter from "./abm.js";
protectedRouter.use(abmRouter);

// FAM-DGV — Data Governance & Classification (GP-#2615–#2624) · GP-NP-168
// 5-tier classification, 15 governance policies, ownership registry, quality scorecard,
// MDM golden record, lineage mapper, metadata manager, access audit.
import dgvRouter from "./dgv.js";
protectedRouter.use(dgvRouter);

// FAM-SCR — Security Compliance Reporting (GP-#2605–#2614) · GP-NP-167
// 200+ seeded controls, test engine, deficiency tracker, POAM generator,
// evidence traceability, 30-day score trend, gap analyzer, attestation workflow.
import scrRouter from "./scr.js";
protectedRouter.use(scrRouter);

// FAM-ORM — Operational Risk Management (GP-#2595–#2604) · GP-NP-166
// Risk register (5×5), BIA, BCP tracker, RTO/RPO monitor, RAR workflow,
// operational events, crisis checklist, KRI engine. ISO 22301/31000, NIST CP-1–12.
import ormRouter from "./orm.js";
protectedRouter.use(ormRouter);

// FAM-PHM — PHI/PII Privacy & Health Monitor (GP-#2585–#2594) · GP-NP-165
// 20-category PII/PHI catalog, consent management, data flow mapper, HIPAA breach,
// GDPR/CCPA rights tracker, retention enforcer, de-ID audit, PIA generator.
import phmRouter from "./phm.js";
protectedRouter.use(phmRouter);

// FAM-CTP — Continuous Threat Protection (GP-#2575–#2584) · GP-NP-164
// Endpoint telemetry, 10 behavioral patterns, IoC correlation, threat hunting,
// intel feeds, alert dedup, auto-containment, forensic artifacts, dwell-time tracker.
// Regulatory: NIST SP 800-53 SI-3/SI-4/SI-7, CMMC IR.2.092/SI.1.210/SI.2.214.
import ctpRouter from "./ctp.js";
protectedRouter.use(ctpRouter);

// FAM-TVM — Third-Party Vendor Monitor (GP-#2565–#2574) · GP-NP-163
// Vendor registry+tiering, 20-Q security questionnaire, contract compliance,
// fourth-party risk mapper, vendor incidents, SLA monitoring, risk score engine.
// Regulatory: NIST SP 800-161r1 C-SCRM, CMMC SR.1.016/SR.2.002, PCI DSS 12.8.
import tvmRouter from "./tvm.js";
protectedRouter.use(tvmRouter);

// FAM-AVM — Asset & Vulnerability Manager (GP-#2555–#2564) · GP-NP-162
// CMDB asset register, vuln-to-asset mapping, CISA KEV 15-day SLA tracking,
// risk-weighted remediation queue, asset risk scorer, SBOM linker, patch compliance.
// Regulatory: NIST SP 800-53 CM-8/RA-5/SI-2, CMMC RA.3.077/RA.3.078, PCI DSS 6.3.
import avmRouter from "./avm.js";
protectedRouter.use(avmRouter);

// FAM-NCM — Network Configuration Monitor (GP-#2545–#2554) · GP-NP-161
// Baseline config capture, drift detection, 20 STIG checks, change control workflow,
// firewall/ACL rule reviewer, config compliance map, versioned config history.
// Regulatory: NIST SP 800-53 CM-1–CM-11, CMMC CM.2.061/CM.2.062, PCI DSS 1.1/1.2.
import ncmRouter from "./ncm.js";
protectedRouter.use(ncmRouter);

// FAM-ACM — Access Control Management (GP-#2535–#2544) · GP-NP-160
// RBAC engine, PAM session tracking, JIT access workflow, access review/certification,
// orphaned account detector, SoD conflict detector, least-privilege scorer,
// privileged account inventory, identity governance report, CRTA-sealed evidence.
// Regulatory: NIST SP 800-53 AC-1–AC-20, CMMC AC.1.001/AC.3.014, PCI DSS 7.1/8.1.
import acmRouter from "./acm.js";
protectedRouter.use(acmRouter);

// FAM-IRM — Incident Response Management (GP-#2525–#2534) · GP-NP-159
// Full IR lifecycle: triage, 12 NIST SP 800-61r2 playbooks, containment, eradication,
// recovery tracking, lessons-learned, MTTD/MTTR SLA, team assignment, exec IR brief.
// Regulatory: NIST SP 800-61r2, CMMC IR.2.092/IR.2.093, PCI DSS 12.10, ISO 27035.
import irmRouter from "./irm.js";
protectedRouter.use(irmRouter);

// FAM-SCM — Supply Chain Security Monitor (GP-#2515–#2524) · GP-NP-158
// Vendor risk register, SBOM ingestion, dependency vuln linker, provenance attestation,
// vendor security questionnaire, critical vendor tiering, incident tracker, CISA SCRM
// guidance mapper, exec brief, CRTA-sealed evidence bundle.
// Regulatory: NIST SP 800-161r1, EO 14028 §4, CMMC SR.2.111/SR.2.119, NERC CIP-013.
import famScmRouter from "./scm.js";
protectedRouter.use(famScmRouter);

// FAM-CRI — Cyber Risk Intelligence (GP-#2505–#2514) · GP-NP-157
// FAIR-lite ALE quantification, 5×5 matrix, residual risk calculator, treatment tracker,
// risk acceptance workflow, heat map, board-ready exec brief, CRTA-sealed evidence.
// Regulatory: NIST SP 800-39, NIST SP 800-53 RA-2/RA-3, CMMC RA.2.141, ISO 27005.
import criRouter from "./cri.js";
protectedRouter.use(criRouter);

// FAM-INS — Insider Threat Surveillance (GP-#2485–#2494) · GP-NP-155
// Behavioral baseline, anomaly scoring, privilege escalation monitor, data exfil
// detector, after-hours access, account sharing, cumulative user risk score (0-100),
// case lifecycle manager, HR integration flag, CRTA-sealed case evidence bundle.
// Regulatory: NIST SP 800-53 AU-12/PS-4/SI-4, CMMC AU.2.041/PS.2.127, EO 13587.
import insRouter from "./ins.js";
protectedRouter.use(insRouter);

// FAM-TAI — Threat Actor Intelligence (GP-#2475–#2484) · GP-NP-154
// APT/nation-state actor profiles (5 seeded), IOC tracker with STIX export,
// attack pattern correlator (SOC→ATT&CK TTP), probabilistic attribution engine,
// dark web signal monitor, org threat score, CRTA-sealed TI evidence bundle.
// Regulatory: NIST SP 800-150, SP 800-53 PM-16/RA-10, EO 14028 §6, STIX 2.1.
import taiRouter from "./tai.js";
protectedRouter.use(taiRouter);

// FAM-CPM — Continuous Compliance Posture Monitor (GP-#2465–#2474) · GP-NP-153
// Live control health across NIST/CMMC/FedRAMP; composite 0-100 score; evidence
// freshness (90d); drift detection (30m snapshots); multi-framework NIST↔CMMC↔DISA
// mapping; deficiency pipeline; executive attestation generator.
// Regulatory: NIST SP 800-137 ISCM, SP 800-53 CA-7/CA-2, CMMC CA.2.157/CA.3.161.
import cpmRouter from "./cpm.js";
protectedRouter.use(cpmRouter);

// FAM-VPR — Vulnerability Prioritization & Remediation (GP-#2455–#2464) · GP-NP-152
// CVE/CVSS ingestion, risk-scored prioritization (CVSS×asset×exploit), CISA KEV-aware
// SLA scheduler, POAM generator, patch verification gate, risk acceptance workflow,
// CRTA-sealed evidence bundles per vuln.
// Regulatory: NIST SP 800-40 Rev 4, SP 800-53 SI-2/RA-5, CMMC SI.2.214/RM.2.141.
import vprRouter from "./vpr.js";
protectedRouter.use(vprRouter);

// FAM-SOC — Sovereign Operations Center (GP-#2445–#2454) · GP-NP-151
// Capstone SOC command layer: unified alert queue (OTW+HNL+BBW+STC), analyst
// workflow state machine, MTTD/MTTR SLA, shift handoff, escalation chain,
// CRTA-sealed evidence bundles, daily compliance report generator.
// Regulatory: NIST SP 800-61 Rev 2, IR-4/IR-5/IR-6/IR-8, CMMC IR.3.098/IR.3.099.
import socRouter from "./soc.js";
protectedRouter.use(socRouter);

// FAM-ZTN — Zero Trust Network (GP-#2435–#2444) · GP-NP-150
// NIST SP 800-207 ZTA, CISA ZTM v2.0 five-pillar maturity scoring, PDP decision
// log, micro-segmentation, continuous trust re-evaluation, DoD ZT evidence bundle.
// Regulatory: NIST SP 800-207, DoD ZT Strategy 2022, CISA ZTM v2.0.
import ztnRouter from "./ztn.js";
protectedRouter.use(ztnRouter);

// FAM-STC — Sovereign Threat Classifier (GP-#2425–#2434) · GP-NP-149
// MITRE ATT&CK tactic/technique classification, Lockheed Martin kill-chain
// mapping, SP 800-61 Rev 2 playbook routing, threat correlation, Navigator export.
// Regulatory: NIST SP 800-61 Rev 2, IR-4/IR-5/SI-3/SI-4, CMMC IR.3.098.
import stcRouter from "./stc.js";
protectedRouter.use(stcRouter);

// FAM-EIA — Edge Intelligence Aggregator (GP-#2415–#2424) · GP-NP-148
// Daily sovereign intelligence digest: 7-day trend analysis, risk projection,
// AI executive brief, scheduled email delivery, CRTA-sealed digest archive.
// Regulatory: NIST SP 800-53 AU-6/CA-7/PM-12, CMMC L2 CA.2.157, SP 800-137.
import famEiaRouter from "./eia.js";
protectedRouter.use(famEiaRouter);

// FAM-CSC — Cyber Situational Compass (GP-#2405–#2414) · GP-NP-147
// Sovereign capstone: aggregates OTW+HNL+LNA+BBW into NIST CSF per-function
// scoring, CMMC L2 practice coverage, gap analysis, AI remediation plan, and
// CRTA-sealed posture snapshots. Regulatory: NIST CSF 2.0, CMMC L2, IEC 62443.
import cscRouter from "./csc.js";
protectedRouter.use(cscRouter);

// FAM-OTW — Operator Threat Watch (GP-#2395–#2404) · GP-NP-146
// Sovereign threat aggregation: BBW loot + HNL network logs → unified watch
// surface with severity scoring, CRTA receipts, email/SMS alerting, AI brief.
// Regulatory: NIST SP 800-53 IR-4/5/6, SI-4, AU-6; CMMC L2 IR.2.092/IR.3.098.
import otwRouter from "./otw.js";
protectedRouter.use(otwRouter);

// FAM-LAG — Local Action Guard (GP-#2270–#2279)
import lagRouter from "./lag.js";
protectedRouter.use(lagRouter);

// FAM-SXC — Sovereign Exchange Channel (GP-#2280–#2289)
import sxcRouter from "./sxc.js";
protectedRouter.use(sxcRouter);

// FAM-LCH — Local Channel Hub protected endpoints (history + subscribers)
protectedRouter.use(lchProtectedRouter);

// FAM-SGG — Sovereign Governance Gateway (GP-#2300–#2309)
import sggRouter from "./sgg.js";
protectedRouter.use(sggRouter);

// FAM-LAP — Local Agent Protocol protected admin views (GP-#2310–#2319)
protectedRouter.use(lapProtectedRouter);

// FAM-ATS — AI Task Scheduler public endpoints (GP-#2325–#2334)
// No user auth — Pi agents submit results & progress via task credentials.
import { atsPublicRouter, atsProtectedRouter } from "./ats.js";
router.use(atsPublicRouter);

// FAM-ATS — AI Task Scheduler protected admin views (GP-#2325–#2334)
protectedRouter.use(atsProtectedRouter);

// FAM-CAC — Compliance Automation & Control Suite (GP-#2335–#2344)
import cacRouter, { cacTableReady } from "./cac.js";
router.use(cacRouter);   // public endpoints (trigger/fire, gate/evaluate, connections, relay/ingest)
if (!CLOUD_PILOT_BUILD) cacTableReady().catch(e => console.error("[DB] CAC bootstrap error:", e.message));

// FAM-IOP — Inside/Outside Posture Convergence Suite (GP-#2345–#2354)
import iopRouter, { iopTableReady } from "./iop.js";
router.use(iopRouter);   // public spec/published broadcast; posture reads and writes authenticate in-router

import sveRouter from "./sve.js";
router.use("/api/sve", sveRouter);   // public: /api/sve/encode, /api/sve/modes, /api/sve/spec
if (!CLOUD_PILOT_BUILD) iopTableReady().catch(e => console.error("[DB] IOP bootstrap error:", e.message));

protectedRouter.use(calcWorkflowsRouter);
protectedRouter.use(calcPhaseTagsRouter);
// leadsAdminRouter has its own requireClerkAuth gate — see leadsAdmin.ts
protectedRouter.use(projectsRouter);
// Project-scoped private raw iCAM originals and unapproved calculation snapshots.
protectedRouter.use(airMonitoringRouter);
protectedRouter.use(auditEvidenceRouter);
protectedRouter.use(storageRouter);
protectedRouter.use(marssimRouter);
protectedRouter.use(marsameRouter);
protectedRouter.use(alaraRouter);
protectedRouter.use(photosRouter);
protectedRouter.use(reportsRouter);
protectedRouter.use(documentsRouter);
// CUI document custody and transfer.  This remains behind requireAuth and
// never uses the generic object-storage download paths.
protectedRouter.use(schedulesRouter);
protectedRouter.use(contractRouter);
protectedRouter.use(chatRouter);
protectedRouter.use(calendarRouter);
protectedRouter.use(settingsRouter);
protectedRouter.use(adminSecretsRouter);
protectedRouter.use(automationsRouter);
protectedRouter.use(chainEngineRouter);
protectedRouter.use(visionQuestionRouter);
protectedRouter.use(dataNormalizeRouter);
protectedRouter.use(auditRouter);
protectedRouter.use(dbIntelligenceRouter);
protectedRouter.use(loopDatasheetsRouter);
protectedRouter.use(tagRegisterRouter);
protectedRouter.use(loopPerformanceRouter);
protectedRouter.use(motorAssetsRouter);
protectedRouter.use(workOrdersRouter);
protectedRouter.use(pmSchedulesRouter);
protectedRouter.use(partsRouter);
protectedRouter.use(complianceRouter);
protectedRouter.use(oeeRecordsRouter);
protectedRouter.use(evmRouter);
protectedRouter.use(variationsRouter);
protectedRouter.use(cmRouter);
protectedRouter.use(pageIntelligenceRouter);
protectedRouter.use(cybersecurityRouter);
protectedRouter.use(watchdogRouter);
protectedRouter.use(quickAskRouter);
protectedRouter.use("/projects", triadRouter);
protectedRouter.use(autospecAiRouter);
protectedRouter.use(nuclearAiRouter);
protectedRouter.use(monteCarloRouter);
protectedRouter.use(regAssistRouter);
protectedRouter.use(evidenceJacobRouter);
protectedRouter.use(contractorForensicsRouter);
import predictionsRouter from "./predictions";
protectedRouter.use(predictionsRouter);
protectedRouter.use(supplyChainRouter);
protectedRouter.use(intelNotesRouter);
protectedRouter.use(baselinesRouter);
protectedRouter.use(commandLogRouter);
protectedRouter.use(gmailRouter);
protectedRouter.use(rwpRouter);
protectedRouter.use(complianceReviewRouter);
protectedRouter.use(documentAssistRouter);
protectedRouter.use(demoSeedRouter);
protectedRouter.use(parseUniversalRouter);
// Admin-only platform settings (currently: local-model wait time). The
// router itself chains requireAuth + requireAdmin, so this is safe to mount
// alongside every other JWT-protected route.
protectedRouter.use(adminSettingsRouter);
protectedRouter.use(adminOtpRouter);
protectedRouter.use("/governance-actions", governanceActionsRouter);
protectedRouter.use("/quadradisic", quadradisicGovernorRouter);

// ── PCM-XLI/XLII/XLIII compliance receipt chains (admin-only) ────────────────
// Human Oversight Receipts (EU Art. 22), Monitoring Review Receipts (ISO
// 42001 §9.1), and Accountability Assignment Receipts (NIST GOVERN 2.2/2.4/2.5).
// Each router internally gates on requireAdmin — mounting here under
// protectedRouter adds the outer requireAuth layer.
protectedRouter.use("/oversight", oversightRouter);
protectedRouter.use("/monitoring-review", monitoringReviewRouter);
protectedRouter.use("/accountability", accountabilityRouter);
protectedRouter.use("/calibration", calibrationRouter);
protectedRouter.use("/drift", driftRouter);
protectedRouter.use("/incident", incidentRouter);
protectedRouter.use("/freshness", freshnessRouter);
protectedRouter.use("/deployment", deploymentRouter);
protectedRouter.use("/prompt", promptRouter);
protectedRouter.use("/retention", retentionRouter);
protectedRouter.use("/redteam", redteamRouter);
protectedRouter.use("/audittrail", audittrailRouter);
protectedRouter.use("/policy", policyRouter);
protectedRouter.use("/feedback", feedbackRouter);
protectedRouter.use("/vulncorrection", vulncorrectionRouter);
protectedRouter.use("/supplychain", supplychainRouter);
protectedRouter.use("/trainingconfig", trainingconfigRouter);
protectedRouter.use("/biasassessment", biasassessmentRouter);
protectedRouter.use("/consentfairness", consentfairnessRouter);
protectedRouter.use("/explainability", explainabilityRouter);
protectedRouter.use("/override", overrideRouter);
protectedRouter.use("/datacurrency", datacurrencyRouter);
protectedRouter.use("/postmarketmonitoring", postmarketmonitoringRouter);
// Sprint 7: PCM-LXV–LXVIII (PQC × RTOS × Formal Compliance)
protectedRouter.use("/pqc-compliance-bundle", pqccompliancebundleRouter);
protectedRouter.use("/rtos-task-crta", rtostaskcrtaRouter);
protectedRouter.use("/formal-compliance-predicate", formalcompliancepredicateRouter);
protectedRouter.use("/rtos-pqc-kem", rtospqckemRouter);
// Sprint 8: rtosPCM FAM-T (PCM-LXXIII–LXXVI) — CRTA chains on PCM cell state
protectedRouter.use("/stc-receipt", stcreceiptRouter);
protectedRouter.use("/wec-receipt", wecreceiptRouter);
protectedRouter.use("/mcr-receipt", mcrreceiptRouter);
protectedRouter.use("/rda-receipt", rdareceiptRouter);
// Sprint 9: rtosPCM FAM-U (PCM-LXXVII–LXXX) — VeriGate on PCM hardware state
protectedRouter.use("/rha-receipt", rhareceiptRouter);
protectedRouter.use("/rfg-receipt", rfgreceiptRouter);
protectedRouter.use("/ris-receipt", risreceiptRouter);
protectedRouter.use("/rcp-receipt", rcpreceiptRouter);
protectedRouter.use("/ccb", ccbRouter);
protectedRouter.use("/agp", agpRouter);
protectedRouter.use("/stg", stgRouter);
protectedRouter.use("/rmf", rmfRouter);
// Sprint 10: rtosPCM FAM-V Production Bridge (PCM-LXXXI–LXXXIV) — firmware, array, scrub, cold-boot
protectedRouter.use("/har-receipt", harreceiptRouter);
protectedRouter.use("/acr-receipt", acrreceiptRouter);
protectedRouter.use("/scr-receipt", scrreceiptRouter);
protectedRouter.use("/cbr-receipt", cbrreceiptRouter);
// Sprint 10: rtosPCM FAM-W Lifecycle & Compliance (PCM-LXXXV–LXXXVIII) — retire, dual-time, firmware-update, audit
protectedRouter.use("/crr-receipt", crrreceiptRouter);
protectedRouter.use("/dta-receipt", dtareceiptRouter);
protectedRouter.use("/fum-receipt", fumreceiptRouter);
protectedRouter.use("/cab-export", cabexportRouter);
// Sprint 11: rtosPCM FAM-X Power-Adaptive Encoding (PCM-LXXXIX–XCII) — power budget, wear-cost, thermal, cascade
protectedRouter.use("/pbr-receipt", pbrreceiptRouter);
protectedRouter.use("/wcr-receipt", wcrreceiptRouter);
protectedRouter.use("/thr-receipt", thrreceiptRouter);
protectedRouter.use("/ecr-receipt", ecrreceiptRouter);
// Sprint 11: rtosPCM FAM-Y Production SDK Integrity (PCM-XCIII–XCVI) — sdk anchor, version matrix, channel, self-verify
protectedRouter.use("/spa-receipt", spareceiptRouter);
protectedRouter.use("/vmr-receipt", vmrreceiptRouter);
protectedRouter.use("/ucb-receipt", ucbreceiptRouter);
protectedRouter.use("/svr-receipt", svrreceiptRouter);
// Sprint 12: rtosPCM FAM-Z Boot Posture Attestation (PCM-XCVII)
protectedRouter.use("/bpar-receipt", bparreceiptRouter);
protectedRouter.use("/rcr-receipt", rcrreceiptRouter);
// Sprint 14: QS PCM FAM-AB Site Photo + Video Evidence (PCM-XCIX, PCM-C)
protectedRouter.use("/site-evidence", sperreceiptRouter);
// Sprint 15: Talent Scout PCM FAM-AC Recruiting Chain (PCM-CI, PCM-CII)
protectedRouter.use("/recruiting-chain", rccrreceiptRouter);
// Sprint 16: Legal Engine PCM FAM-AD Compliance Chain (PCM-CIII, PCM-CIV, PCM-CV)
protectedRouter.use("/legal-chain", lecrreceiptRouter);
// VCG Trade Governance Bridge — webhook (api-key) + audit trail (protected)
router.use(vcgRouter);
// OT SCADA Command Authorization Gate — webhook (api-key) + audit trail (protected)
router.use(otRouter);

// CMMC L2 Evidence — posture/sprs require auth; evidence-pack requires admin.
// Auth is handled internally so mount on the main router.
router.use("/cmmc", cmmcRouter);

// AI Risk Register — full CRUD for org-scoped AI risk records. Auth enforced
// per-handler via verifiedEmail(req); all mutations scope to owner_email.
import aiRiskRouter from "./ai-risk.js";
router.use(aiRiskRouter);

// Guardian Posse CRM — Provable Business Development (FAM-CRM GP-#1236+)
// Every action emits a SHA256-chained CRTA receipt co-signed by GOV^RND.
// Auth handled internally; dashboard + pipeline are public-read; writes require auth.
router.use(recruitingCrmBridgeRouter);
router.use("/crm", crmRouter);
router.use("/convention", conventionRouter);
router.use(arcRouter);
router.use(qgxComputePathRouter);

// ── Guardian Posse™ Loot Ingest API (HaK5 / OMG Cable / Pi2 field nodes) ────
import { lootRouter } from "./loot.js";
router.use("/loot", lootRouter);

// FAM-VSF — Sovereign Site Composer download-access gate (GP-#1563–#1572)
// bundle-access-request (public) · bundle-access-check (auth) · approve (admin)
import sscRouter from "./ssc.js";
router.use(sscRouter);
import wlgRouter from "./wlg.js";
router.use(wlgRouter);

// FAM-AIT — AI Transparency & Explainability Chain (GP-#1513–#1522)
// NIST AI RMF 2.0 · EU AI Act 2024/1689 · ISO/IEC 42001 · IEEE 7001/7003
router.use(aitRouter);

// FAM-GRD — Grid Sovereignty Chain (GP-#1523–#1532)
// NERC CIP · FERC Orders · IEC 62443 · IEEE 1547/2030 · ISO 15118
router.use(grdRouter);

// FAM-WSM — Workstation Sovereign Mesh (GP-#1533–#1542)
// HIPAA · SOC2 · CMMC L2 · NIST SP 800-207 Zero Trust · Windows/macOS/Linux
router.use(wsmRouter);

// SIEM Receipt Bridge — webhook adapter for Datadog, Sumo Logic, Elastic, etc.
// Auth handled internally (events=auth, push=admin).
router.use("/siem", siemRouter);

// GPCybersecurity.com Pen Test Bridge — FAM-PT GP-#1025–#1034
// Auth handled internally: admin routes use requireAdmin; webhook uses HMAC sig.
// Enables 12 GP agents to submit pen test jobs and receive chain-sealed findings.
router.use("/pentest", pentestRouter);

// FAM-PTP Pen Testing Pi — GP-#1766–#1775 (HKAT-CR through PTKB-CR)
// Offline-deployable Pi node: HAK5 integration, passive PCAP, L4 scoped scan, receipted C2.
// Active only when PENTEST_PI_MODE=1 OR PENTEST_API_KEY is set.
import pentestPiRouter from "./pentest-pi.js";
if (process.env.PENTEST_PI_MODE === "1" || process.env.PENTEST_API_KEY) {
  router.use("/pentest-pi", pentestPiRouter);
}

// Synthetic AI-style egress/exfiltration checks. This router is mounted before
// the legacy protectedRouter wall; /status and /run therefore carry explicit
// Clerk/platform/legacy admin middleware, while /gates is intentionally public.
router.use("/ai-escape-pentest", aiEscapePentestRouter);

// Cross-Platform SDK — K8s admission webhook + platform manifest + receipt verifier.
// Auth handled internally (all routes require auth).
router.use("/gp-sdk", crossPlatformSdkRouter);

import qsrRouter from "./qsr.js";
import inferenceCrtaRouter from "./inference-crta.js";
router.use("/qsr", qsrRouter);
router.use("/inference-crta", inferenceCrtaRouter);

import sdkRouter from "./sdk.js";
router.use(sdkRouter);

import zeroClawRouter from "./zeroclaw.js";
router.use(zeroClawRouter);

import aiGovernerGovernanceRouter from "./ai-governer-governance.js";
router.use(aiGovernerGovernanceRouter);
import governanceActionsRouter from "./governance-actions.js";
import isabelleSandboxRouter from "./isabelle-sandbox.js";
router.use("/isabelle-sandbox", isabelleSandboxRouter);
import pcmRoundTripSandboxRouter from "./pcm-roundtrip-sandbox.js";
router.use("/pcm-roundtrip-sandbox", pcmRoundTripSandboxRouter);
import quadradisicGovernorRouter from "./quadradisic-governor.js";

// ── Intelligence layer (agents) ──────────────────────────────────────────────
// API-key + parent-origin gated. Mounted under an explicit /agents prefix so
// the requireApiKey / requireParentOrigin middleware ONLY runs for agents
// routes — never for the JWT-protected APIs below. See routes/agents.ts for
// the full security model.
router.use("/agents", requireParentOrigin, requireApiKey, agentsRouter);
router.use("/spiderclaw", spiderclawFieldRouter);
router.use("/spiderclaw", spiderclawCoreRouter);
router.use(spiderclawReceiptsRouter);
router.use("/spiderclaw", spiderclawInstallRouter);

import authentiaadSpeedRouter from "./authentiaad-speed.js";
router.use(authentiaadSpeedRouter);
import authentiaadSectionsRouter from "./authentiaad-sections.js";
router.use(authentiaadSectionsRouter);
import authentiaadCalibrationRouter from "./authentiaad-calibration.js";
router.use(authentiaadCalibrationRouter);
import kojieHubRouter from "./kojie-hub.js";
router.use(kojieHubRouter);

// ── SpiderClaw Local AI Inventions #6–#10 ─────────────────────────────────────
// #10 RAG · #9 Model Shootout · #8 Scheduled Jobs · #7 Relay Chat · #6 Context Meter
import scRagRouter from "./sc-rag.js";
import scShootoutRouter from "./sc-shootout.js";
import scJobsRouter from "./sc-jobs.js";
import scRelayChatRouter from "./sc-relay-chat.js";
import scContextMeterRouter from "./sc-context-meter.js";
import scAgentEquipmentRouter from "./sc-agent-equipment.js";
import scDailyBriefingRouter from "./sc-daily-briefing.js";
import scJillNetworkingRouter from "./sc-jill-networking.js";
import scJillCloudNetworkingRouter from "./sc-jill-cloud-networking.js";
import scCloudConsultationRouter from "./sc-cloud-consultation.js";
import gpCloudAgentRouter from "./gp-cloud-agent.js";
router.use("/gp-cloud", gpCloudAgentRouter);
router.use("/spiderclaw", scCloudConsultationRouter);
router.use("/spiderclaw", scJillCloudNetworkingRouter);
router.use("/spiderclaw", scRagRouter);
router.use("/spiderclaw", scShootoutRouter);
router.use("/spiderclaw", scJobsRouter);
router.use("/spiderclaw", scRelayChatRouter);
router.use("/spiderclaw", scContextMeterRouter);
// FAM-GOA: Governed Offline Agent Platform (GP-#1085–#1124)
router.use("/spiderclaw", scAgentEquipmentRouter);
router.use("/spiderclaw", scDailyBriefingRouter);
router.use("/spiderclaw", scJillNetworkingRouter);
// FAM-GOA UX: CMMC L1 Coach (17/17 control coverage)
import scCmmcCoachRouter from "./sc-cmmc-coach.js";
router.use("/spiderclaw", scCmmcCoachRouter);
// FAM-AEQ: Skill Pack Ingestor (GP-#1085–#1094)
import scSkillPacksRouter from "./sc-skill-packs.js";
router.use("/spiderclaw", scSkillPacksRouter);
// Compliance Portal — customer/assessor read-only view + assessor tokens
import scCompliancePortalRouter from "./sc-compliance-portal.js";
router.use("/spiderclaw", scCompliancePortalRouter);
// CMMC L2 Coach — all 110 NIST SP 800-171 practices (progressive disclosure)
import scCmmcL2Router from "./sc-cmmc-l2.js";
router.use("/spiderclaw", scCmmcL2Router);
// Pi Deployment Package (FAM-PID) — bootstrap script + node registry
import scPiDeployRouter from "./sc-pi-deploy.js";
router.use("/spiderclaw", scPiDeployRouter);

// ── Authentia C2 Bridge (FAM-ATHR · GP-#1075–#1084) ──────────────────────────
// Live Authentia AI-detection API → GP receipt chain (ATHR/ATHP/ATHI/ATHV-CR)
import authentiaBridgeRouter from "./authentia-bridge.js";
router.use("/authentia", authentiaBridgeRouter);

// ── OTComply Document Intelligence (FAM-OBI · GP-#617–#620) ─────────────────
// OTPI-CR parse, OTAG-CR AI governance map, OTRG-CR citation graph, OTDD-CR drift
import otcomplyIntelligenceRouter from "./otcomply-intelligence.js";
router.use("/otcomply/intelligence", otcomplyIntelligenceRouter);

// ── CMMC Evidence Hub — unified status, evidence table, Excel/PDF exports, email
import cmmcEvidenceHubRouter from "./cmmc-evidence-hub.js";
import otcomplyReadObservationRouter from "./otcomply-read-observation.js";
router.use("/cmmc-hub", otcomplyReadObservationRouter);
router.use("/cmmc-hub", cmmcEvidenceHubRouter);

// ── Multi-framework Evidence Hubs — FedRAMP · HIPAA · NERC CIP · SOC 2 ──────
// Shared engine: evidenceHubEngine.ts (POAM + Evidence Excel builder)
import fedrampEvidenceHubRouter  from "./fedramp-evidence-hub.js";
import hipaaEvidenceHubRouter    from "./hipaa-evidence-hub.js";
import nercEvidenceHubRouter     from "./nerc-evidence-hub.js";
import soc2EvidenceHubRouter     from "./soc2-evidence-hub.js";
import pciDssEvidenceHubRouter   from "./pci-dss-evidence-hub.js";
import iso27001EvidenceHubRouter from "./iso27001-evidence-hub.js";
import nist800171EvidenceHubRouter from "./nist800171-evidence-hub.js";
router.use("/fedramp-hub",    fedrampEvidenceHubRouter);
router.use("/hipaa-hub",      hipaaEvidenceHubRouter);
router.use("/nerc-hub",       nercEvidenceHubRouter);
router.use("/soc2-hub",       soc2EvidenceHubRouter);
router.use("/pci-hub",        pciDssEvidenceHubRouter);
router.use("/iso27001-hub",   iso27001EvidenceHubRouter);
router.use("/nist800171-hub", nist800171EvidenceHubRouter);

// ── CEXR · OSCAL · ARC — executive reports + machine-readable compliance ─────
import { cexrRouter }        from "./evidence-hub-cexr.js";
import { oscalRouter }       from "./evidence-hub-oscal.js";
import { arcRouter as evidenceArcRouter } from "./evidence-hub-arc.js";
router.use("/evidence-hub/cexr",  requireAuth, cexrRouter);
router.use("/evidence-hub/oscal", requireAuth, oscalRouter);
router.use("/evidence-hub/arc",   requireAuth, evidenceArcRouter);

// ── CPRE · CATOIE · ECCL — new evidence intelligence inventions ───────────────
import { cpreRouter }   from "./evidence-hub-cpre.js";
import { catoieRouter } from "./evidence-hub-catoie.js";
import { ecclRouter }   from "./evidence-hub-eccl.js";
router.use("/evidence-hub/cpre",   requireAuth, cpreRouter);
router.use("/evidence-hub/catoie", requireAuth, catoieRouter);
router.use("/evidence-hub/eccl",   ecclRouter);   // eccl mounts its own requireAuth per-route

// ── Compliance posture trend snapshots ────────────────────────────────────────
// GET /api/evidence-hub/trend           — 30-day score history for all hubs
// GET /api/evidence-hub/trend/:hubId    — 30-day history for one hub
import { trendRouter } from "./evidence-hub-trend.js";
router.use("/evidence-hub", trendRouter);

// ── Cross-framework crosswalk xlsx ────────────────────────────────────────────
// GET /api/evidence-hub/export/crosswalk.xlsx
import { buildCrosswalkWorkbook } from "../services/evidenceHubCrosswalk.js";
router.get("/evidence-hub/export/crosswalk.xlsx", requireAuth, async (req, res) => {
  try {
    const wb = buildCrosswalkWorkbook();
    res.setHeader("Content-Type", "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet");
    res.setHeader("Content-Disposition", `attachment; filename="gp-multi-framework-crosswalk-${new Date().toISOString().slice(0,10)}.xlsx"`);
    await wb.xlsx.write(res);
    res.end();
  } catch (err) {
    console.error("[evidence-hub] crosswalk export error:", err);
    res.status(500).json({ error: "Crosswalk export failed", detail: String(err) });
  }
});

// ── Consolidated multi-framework evidence export ──────────────────────────────
// GET /api/evidence-hub/export/consolidated.xlsx
// Returns a single workbook with all 8 frameworks: cover summary + per-framework POAM tabs
router.get("/evidence-hub/export/consolidated.xlsx", requireAuth, async (req, res) => {
  try {
    const [
      { default: fedrampRouter },
      { default: hipaaRouter },
      { default: nercRouter },
      { default: soc2Router },
      { default: pciRouter },
      { default: isoRouter },
      { default: nistRouter },
    ] = await Promise.all([
      import("./fedramp-evidence-hub.js"),
      import("./hipaa-evidence-hub.js"),
      import("./nerc-evidence-hub.js"),
      import("./soc2-evidence-hub.js"),
      import("./pci-dss-evidence-hub.js"),
      import("./iso27001-evidence-hub.js"),
      import("./nist800171-evidence-hub.js"),
    ]);
    // Each hub exports its controls and notes via a named helper; build inline
    const fsLib = await import("node:fs");
    const pathLib = await import("node:path");
    const osLib = await import("node:os");
    const { buildConsolidatedWorkbook } = await import("../services/evidenceHubEngine.js");

    function readNotes(hubDir: string): Record<string, string[]> {
      const p = pathLib.join(osLib.homedir(), ".local", "state", hubDir, "poam-notes.json");
      try { return JSON.parse(fsLib.readFileSync(p, "utf8")) as Record<string, string[]>; } catch { return {}; }
    }

    // Import each route module's CONTROLS via a lightweight re-read approach
    // (Route modules export default router; re-import with named helpers isn't available,
    //  so we call each hub's /status endpoint inline to get counts then build workbook
    //  using the same control arrays that are statically defined in each file.)
    // Simpler: each route module is already loaded; serialize by calling GET /api/{hub}/controls
    const hubDefs = [
      { name: "FedRAMP Moderate",    id: "FEDRAMP",       dir: "fedramp-hub",    url: "/api/fedramp-hub/controls" },
      { name: "HIPAA Security Rule", id: "HIPAA",         dir: "hipaa-hub",      url: "/api/hipaa-hub/controls" },
      { name: "NERC CIP",            id: "NERC-CIP",      dir: "nerc-hub",       url: "/api/nerc-hub/controls" },
      { name: "SOC 2 Type II",       id: "SOC2",          dir: "soc2-hub",       url: "/api/soc2-hub/controls" },
      { name: "PCI DSS 4.0",         id: "PCI-DSS-4.0",   dir: "pci-hub",        url: "/api/pci-hub/controls" },
      { name: "ISO/IEC 27001:2022",  id: "ISO-27001-2022",dir: "iso27001-hub",   url: "/api/iso27001-hub/controls" },
      { name: "NIST SP 800-171 Rev 2",id:"NIST-800-171",  dir: "nist800171-hub", url: "/api/nist800171-hub/controls" },
    ];

    // Collect controls by internally fetching each hub — use a simple in-process approach
    const baseUrl = `http://127.0.0.1:${process.env["PORT"] ?? 5000}`;
    const token = req.headers["authorization"] ?? "";

    const results = await Promise.all(hubDefs.map(async h => {
      const r = await fetch(`${baseUrl}${h.url}`, { headers: { authorization: token } });
      if (!r.ok) return null;
      const d = await r.json() as { controls?: unknown[] };
      return { frameworkName: h.name, frameworkId: h.id, controls: (d.controls ?? []) as Parameters<typeof buildConsolidatedWorkbook>[0]["frameworks"][0]["controls"], notes: readNotes(h.dir) };
    }));

    const frameworks = results.filter(Boolean) as Parameters<typeof buildConsolidatedWorkbook>[0]["frameworks"];
    const wb = buildConsolidatedWorkbook({ frameworks });
    res.setHeader("Content-Type", "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet");
    res.setHeader("Content-Disposition", `attachment; filename="gp-all-frameworks-evidence-${new Date().toISOString().slice(0,10)}.xlsx"`);
    await wb.xlsx.write(res);
    res.end();
  } catch (err) {
    console.error("[evidence-hub] consolidated export error:", err);
    res.status(500).json({ error: "Consolidated export failed", detail: String(err) });
  }
});

// ── CyberDoc — Cybersecurity Document Audit Pipeline (V3→V2) ─────────────────
// guardian-qs upload → local AI analysis → Nucleus chain seal → gpcybersecurity.com
import cyberdocRouter from "./cyberdoc.js";
import whopRouter from "./whop.js";
router.use(cyberdocRouter);

// ── Partner bridge (gpcybersecurity.com careers push/pull) ───────────────────
// Same security posture as /agents: api-key + parent-origin gated. See
// routes/partner.ts for the full contract.
router.use("/partner", requireParentOrigin, requireApiKey, partnerRouter);

// ── Brown Federal Services featured-partner board (manual curation) ─────────
// Public GET, admin-gated POST/DELETE handled per-handler inside the router
// so signed-out visitors can still see the BFS card on the Jobs page.
router.use(partnerBfsRouter);
router.use(partnerBfsPitchRouter);
router.use("/evidence-packages", evidencePackagesRouter);
router.use(partnerNlsRouter);
router.use(partnerBrownAiRouter);

router.use("/whop", whopRouter);

// ── gpcybersecurity.com Hot Relay: KEV / Scorecard / Attestation ─────────────
import kevRouter from "./kev.js";
import scorecardRouter from "./scorecard.js";
import attestationRouter from "./attestation.js";
router.use("/kev", kevRouter);
router.use("/scorecard", scorecardRouter);
router.use("/attestation", attestationRouter);

// ── Pi Cubed: live telemetry mesh (FAM-PCT GP-#1264–#1271) ───────────────────
import piTelemetryRouter from "./pi-telemetry.js";
import piComplianceIntelligenceRouter from "./pi-compliance-intelligence.js";
router.use(piComplianceIntelligenceRouter);

// Reference-only compliance broker: proposes and independently reviews
// verified direct evidence; it never asserts automatic compliance.
router.use(nuclearEvidenceBrokerRouter);
router.use(jacobCmmcRouter);
protectedRouter.use(complianceFoundationRouter);

// ── CMMC Hardware & Software Inventory (CM.L2-3.4.1 / CM.L2-3.4.2) ─────────
// Collected by CMMC-Pi agent, LSOA agent, or SpiderClaw offline model.
// POST /api/cmmc-inventory/report    — Pi submits inventory
// GET  /api/cmmc-inventory/scans     — list latest per Pi
// POST /api/cmmc-inventory/analyze   — AI narrative via local Ollama
import cmmcInventoryRouter from "./cmmc-inventory.js";
router.use("/cmmc-inventory", cmmcInventoryRouter);

// ── FAM-C2E: C2 Edge Sovereignty Suite (GP-#2020–#2029) ─────────────────────
// Mac Mini C2 Edge node: ARCS self-cert, heartbeat/absence protocol,
// delegation handshake, resume attestation, log flush, fleet orchestration,
// key grant refresh, WireGuard session recording, VeriGate anchor submission.
import { c2EdgeRouter } from "./c2-edge.js";
router.use("/c2edge", c2EdgeRouter);

// ── FAM-HPA: Hub Provisioning Automation Suite (GP-#2030–#2039) ──────────────
// 10 sovereign provisioning mechanisms: auto-scan, DHCP-less IP assignment,
// SSE bundle stream deploy, config chain receipt, verified provisioning receipt,
// PQ key bootstrap (ML-KEM-768), manifest lock (SBOM seal), policy baseline push
// (NIST CM-7), replay-safe idempotent re-provision, cross-certification exchange.
// Patent: GP-NP-114 (preparing). Regulatory: NIST CM-2/CM-6/CM-7/IA-3/SC-5/
// SC-8/SI-7/AU-10; CMMC L2 CM.L2-3.4.x/IA.L2-3.5.3; IEC 62443-2-1 §4.3.3.6.
import { hubProvisionRouter } from "./hub-provision.js";
router.use("/hub-provision", hubProvisionRouter);

// ── FAM-ARG: Assessor Report Generation Suite (GP-#2080–#2089) ───────────────
// 10-invention report layer: SAR (ARGA — narrative audit report + determination),
// POAM (ARGB — CA-5 plan of action, 30/90/180-day milestone schedule),
// executive summary (ARGC — AO/C-suite one-pager, risk color, recommendation),
// control findings table (ARGD — S/S-P/NS rows per SP 800-53A),
// evidence citation index (ARGE — CRTA-tag→control citation lookup),
// risk posture statement (ARGF — AO/ISSO-signable residual-risk statement),
// continuous authorization report (ARGG — SP 800-137 trend+re-attest schedule),
// assessor handoff package (ARGH — completeness-checked 6-doc bundle manifest),
// audit trail export (ARGI — JSONL for Splunk/Elastic/Archer/XACTA/Drata/Vanta),
// and report quantum seal (ARGQ — ML-KEM-768/SHA-384 AO submission package).
// Patent: GP-NP-119 (preparing).
// Regulatory: NIST SP 800-53A, SP 800-37 Rev 2, SP 800-115, SP 800-137,
//             SP 800-18 (SSP/SAR), OMB A-130, CMMC L2 Assessment Guide,
//             DoD CMMC Scoping Guide, CISA CNSA 2.0, NIST SP 800-208.
import { argRouter } from "./assessor-report-gen.js";
router.use("/arg", argRouter);

// ── FAM-TPA: Tamper-Proof Attestation & Regulatory Bridge (GP-#2090–#2099) ──
// Makes CRTA forgery cryptographically impossible: TPAA-CR re-derives the
// HMAC-SHA256 tag from the submitted payload and SESSION_SECRET — a forged
// tag (structurally valid but wrong value) returns HTTP 422 and is sealed in
// the tamper evidence log. Also provides: replay attack guard (TPAB, 5-min
// window + jti nonce store), receipt genealogy verifier (TPAC, parent→child
// chain), versioned key rotation (TPAD), dual-layer seal (TPAE, inner+outer
// HMAC), tamper evidence log (TPAF, each entry itself HMAC-sealed), regulatory
// completeness bridge (TPAG, every FAM-C2E→ARG mechanism → NIST/CMMC/IEC
// 62443/EO 14028 citation), CMMC practice evidence bridge (TPAH, objective/
// method/result per L2 practice), IEC 62443 OT zone bridge (TPAI, SL-1→SL-4
// per zone), and production readiness quantum seal (TPAQ, ML-KEM-768/SHA-384
// AO submission package, score ≥ 80/100 = recommend authorization).
// Patent: GP-NP-120 (preparing). TOTAL_INVENTIONS = 1099.
// Regulatory: FIPS 198-1 (HMAC), NIST SP 800-53 (AU-10, SC-12/13, IA-2/5),
//   SP 800-57 Part 1, SP 800-131A, SP 800-63B §5.1.4, SP 800-37 Rev 2,
//   CMMC L2 Assessment Guide, IEC 62443-2-1, IEC 62443-3-3,
//   CISA CNSA 2.0, NIST SP 800-208 (ML-KEM-768), EO 14028 §4.
import { tpaRouter } from "./tamper-proof-attestation.js";
router.use("/tpa", tpaRouter);

// ── FAM-CEA: Compliance Evidence & Audit Package Suite (GP-#2070–#2079) ──────
// 10-invention evidence layer: control evidence mapper (CEAA — CRTA→control+remark),
// audit remark engine (CEAB — SSP-ready human remarks per control), evidence chain
// validator (CEAC — unbroken CRTA sequence check), control coverage matrix (CEAD —
// MET/PARTIAL/NOT_MET per control), auditor evidence pack (CEAE — per-family bundle),
// gap analysis report (CEAF — missing evidence + remediation), OSCAL statement
// generator (CEAG — OSCAL 1.1.2 implemented-requirements), continuous monitoring
// report (CEAH — SP 800-137 freshness + re-attest schedule), regulatory cross-walk
// (CEAI — NIST↔CMMC↔IEC 62443↔EO 14028 simultaneously), and audit package
// quantum seal (CEAQ — ML-KEM-768/SHA-384 submission-ready PQ seal).
// Patent: GP-NP-118 (preparing).
// Regulatory: NIST SP 800-53A, SP 800-137, SP 800-171A, SP 800-18 (SSP),
//             CMMC L2 Assessment Guide, OSCAL 1.1.2, IEC 62443-2-1, EO 14028,
//             CISA CNSA 2.0, NIST SP 800-208.
import { ceaRouter } from "./compliance-evidence-audit.js";
router.use("/cea", ceaRouter);

// ── FAM-MOC: Mac Hub Mission Operations Center (GP-#2060–#2069) ──────────────
// 10-invention command layer for a cleared Mac Hub: active mission controller
// (MOCA, per-step CRTA chain), sovereign SITREP (MOCB, threat level GREEN/AMBER/RED),
// compliance evidence harvester (MOCC), incident response terminal (MOCD,
// SP 800-61 Rev 2 three-phase), fleet posture reassessment (MOCE), mission
// after-action report (MOCF), operator handoff ceremony (MOCG, MFA re-auth),
// hub downgrade protection (MOCH, OS regression → MISSION_HOLD), mission abort
// & graceful shutdown (MOCI, per-node stand-down receipts), and post-mission
// ML-KEM-768 / SHA-384 quantum seal (MOCQ).  Patent: GP-NP-117 (preparing).
// Regulatory: NIST IR-4/5/6/8, CP-2/4/10, AU-6/10/11, SI-2/4/7, CM-6/7,
//             IA-2/5, SC-5/8/12/13, SA-10; CMMC L2 IR/CP/AU/SI/CM/IA/SC;
//             NIST SP 800-61 Rev 2; CISA CNSA 2.0; SP 800-208; EO 14028.
import { macHubMocRouter } from "./mac-hub-mission-ops.js";
router.use("/moc", macHubMocRouter);

// ── FAM-MOR: Mac Hub Operational Readiness Suite (GP-#2050–#2059) ────────────
// 10-invention pipeline that moves a MacBook Pro / Mac Mini Hub from cold boot
// to sovereign operational readiness.  Stages: Secure Boot attestation (MORA),
// network sovereignty lock (MORB), Pi fleet mDNS beacon (MORC), ML-KEM-768
// key ceremony (MORD), operational health dashboard (MORE), macOS firmware &
// patch gate (MORF), governance baseline lock (MORG), offline readiness proof
// (MORH), MFA mission authorisation terminal (MORI), and PQ quantum seal
// "cleared-for-ops" anchor (MORQ).  Patent: GP-NP-116 (preparing).
// Regulatory: NIST SI-2/7/CM-6/7/IA-2/5/SC-5/7/8/12/13/AU-2/10/CP-9/10/SA-10;
//             CMMC L2; CISA CNSA 2.0; SP 800-208; Apple Platform Security; EO 14028.
import { macHubReadinessRouter } from "./mac-hub-readiness.js";
router.use("/mac-hub-readiness", macHubReadinessRouter);

// ── FAM-FSO: Fleet Sovereign Operations Suite (GP-#2040–#2049) ───────────────
// 10-invention sovereign fleet command pipeline: health attestation (Merkle
// aggregate), delta-deploy, C2 mission broadcast, compliance quorum (N/M),
// coordinated rollback, ML-KEM-768 fleet PQ key rotation, SBOM-sealed firmware
// attestation, governance gate, egress control, and quantum seal (ML-KEM-768 /
// SHA-384 fleet state snapshot).  Every op emits a CRTA receipt.
// Patent: GP-NP-115 (preparing).
// Regulatory: NIST CM-2/6/7/IA-3/SC-5/7/8/10/12/13/SI-3/7/AU-10/CP-9/10/SA-10;
//             CMMC L2 CM/IA/SC/MA/SI; IEC 62443-2-1; CISA CNSA 2.0; EO 14028.
import { fleetOpsRouter } from "./fleet-ops.js";
router.use("/fleet-ops", fleetOpsRouter);

// ── FAM-LAG: Log Aggregation, Search & Sift Suite (GP-#1854–#1883) ───────────
// 30 sovereign log intelligence mechanisms: stream routing, timeframe/effect
// search, FTS, AI Q&A, causal analysis, impact mapping, ML anomaly detection,
// NERC CIP/NRC/CMMC/FedRAMP/IEC 62443 compliance mapping, OSCAL export,
// webhook bridge, SIEM connector, retention tiers, dashboard analytics.
import logAggRouter, { publicLogAggRouter } from "./log-agg.js";
import agentReadableActivityRouter from "./agent-readable-activity.js";
// Mount public (no-auth) endpoints first — POST /api/log-agg/ingest and
// GET /api/log-agg/install-readiness. Pi devices post receipts without a
// browser session; local installers use the metadata-only readiness probe.
router.use("/log-agg", publicLogAggRouter);
// Session-owned metadata readback must not inherit the admin-only aggregate-log boundary.
router.use("/log-agg", agentReadableActivityRouter);
// Protected log-agg router — requireAuth + requireAdmin applied globally inside.
// Path-prefixed so the global auth guard doesn't block unrelated routes.
router.use("/log-agg", logAggRouter);

// ── Pi Node Status — operator-visible hardware tier / codebook / patch panel ──
// Reads /tmp/gp-hw-profile.json, .nucleus/codebook-profile.json, and
// /var/gp/state/* written by hw-profile.sh / codebook-adapt.sh / patch-manager.sh
// No auth required: data is non-secret operational metadata; operators poll
// this from Guardian QS without a session token.
import piNodeStatusRouter from "./pi-node-status.js";
router.use("/pi-node", piNodeStatusRouter);

// ── SovereignPi commissioning — durable canonical seven-role fleet ───────────
// Every endpoint is behind the protectedRouter authentication wall and the
// route's requireAdmin guard. It reads accepted pi_telemetry_packets only.
import piCommissioningRouter from "./pi-commissioning.js";
protectedRouter.use(piCommissioningRouter);

import piMeshRouter from "./pi-mesh.js";
router.use(piMeshRouter);

import piNuclearDoeRouter from "./pi-nuclear-doe.js";
router.use(piNuclearDoeRouter);

// ── Desktop Cybersecurity Sovereign Agent — FAM-DCSA GP-#1428–#1437 ──────────
// KOJIE_API_KEY bypass covers /api/desktop/agent/* POST paths (app.ts).
// Script download + agent list + topology require Clerk session.
import desktopAgentRouter from "./desktop-agent.js";
router.use(desktopAgentRouter);

// ── SpiderClaw Offline Business Ops — Agentic automation hub ─────────────────
// Offline: local Ollama AI; Online: Zapier + GP MCP server; N8N-style workflows
// Passive network security scan → human approval queue before any remediation
import scOfflineOpsRouter from "./sc-offline-ops.js";
router.use("/spiderclaw", scOfflineOpsRouter);
import slackBridgeRouter from "./slack-bridge.js";
router.use(slackBridgeRouter);

// FAM-PQE Post-Quantum Enclave — GP-#1756–#1765
// ML-KEM-768 (FIPS 203) · ML-DSA-65 (FIPS 204) · AES-256-GCM (SP 800-111)
// Per-project PQC key vault, sealed-asset chain, SIEM bridge, C2 dispatch
import pqeEnclaveRouter from "./pqe-enclave.js";
router.use(pqeEnclaveRouter);

// ── Compliance Posture Repository — VeriGate CRTA document integrity ──────────
// Hash-anchors SpiderClaw + OTComply evidence docs; enforces Change Order gate
// before re-anchor; GP sync via MARKETING_API_KEY → gpcybersecurity.com
import complianceRepoRouter from "./compliance-repo.js";
router.use("/compliance-repo", complianceRepoRouter);

// ── GP_RTOS Live API — FAM-GPOS GP-#1964–#1973 · GP-NP-105 ─────────────────
// MUST be before protectedRouter — protectedRouter.use(requireAuth) is a
// path-prefix-less middleware that runs for every request and returns 401 for
// unauthenticated callers. Pi devices and gpos-install.sh carry no Clerk session.
import gpRtosRouter from "./gp-rtos.js";
router.use(gpRtosRouter);
import gpMeza2124Router from "./gp-meza-21-24.js";
router.use(gpMeza2124Router);
import gpMeza5358Router from "./gp-meza-53-58.js";
router.use(gpMeza5358Router);
import { gpMeza2629Router } from "./gp-meza-26-29.js";
router.use(gpMeza2629Router);
import gpMeza30Router from "./gp-meza-30.js";
router.use(gpMeza30Router);

// ── GP Writing Platform Bridge — FAM-GPWB GP-#2005–#2009 · GP-NP-112 ──────────
// Bidirectional relay between gpwriting.replit.app (GP Creative Platform) and GP.
// VCG govern gate (x-api-key). Status + SDK endpoints are public;
// platform-sync, posture, content-receipt, content-governance require KOJIE_API_KEY.
// MUST be before protectedRouter for the same requireAuth reason as gp-rtos.
import gpwritingBridgeRouter from "./gpwriting-bridge.js";
router.use(gpwritingBridgeRouter);

// HIPAA Wellness Governance Bridge — SpiderClaw V2 + 45 CFR Part 164 + DOE contracts
import hipaaWellnessBridgeRouter from "./hipaa-wellness-bridge.js";
router.use(hipaaWellnessBridgeRouter);

// ── ARTrails VCG Bridge — FAM-ARTB GP-#1974–#1979 · GP-NP-106 ───────────────
// Bidirectional relay between ARtrails.replit.app (DuckHuntingAR.com) and GP.
// VCG govern gate (x-api-key). Status + intelligence endpoints are public;
// telemetry, vcg-gate, spiderclaw require KOJIE_API_KEY.
// MUST be before protectedRouter for the same requireAuth reason as gp-rtos.
import artailsBridgeRouter from "./artrails-bridge.js";
router.use(artailsBridgeRouter);

import emergencyBeaconRouter from "./emergency-beacon.js";
router.use(emergencyBeaconRouter);

// ── GP Brand Agent Brief — machine-readable brand instruction package ─────────
// Returns CSS tokens, badge HTML, text replacements, verification checklist,
// and a ready-to-paste Replit Agent prompt for partner projects.
// Public — no auth required (external agents need to read this without a key).
import brandAgentBriefRouter from "./brand-agent-brief.js";
router.use(brandAgentBriefRouter);

// ── CodeSearcher Sovereign Bridge — FAM-CSB GP-#1986–#1991 · GP-NP-108 ────────
// Bidirectional relay between codesearcher.replit.app and GP.
// VCG govern gate (x-api-key). Status + intel endpoints are public;
// query, spiderclaw, ai-govern require KOJIE_API_KEY.
// MUST be before protectedRouter for the same requireAuth reason as gp-rtos.
import codesearcherBridgeRouter from "./codesearcher-bridge.js";
router.use(codesearcherBridgeRouter);

// ── Forward Plan Engine — Project Controls Intelligence ───────────────────────
// Must be before ClaraNotes (ClaraNotes has a broad auth guard that intercepts
// all unmatched routes and returns not_found if mounted first).
router.use(fpeRouter);
router.use(fpeHarvestDemoRouter);

// ── FAM-FPI — Forward Plan Intelligence Hub (GP-#2975–#2984) ─────────────────
// Schedule upload + pattern extraction + AI recommendation engine.
import { fpeIntelligenceRouter } from "./fpe-intelligence.js";
router.use(fpeIntelligenceRouter);

// FAM-FBS — Forward Plan Baseline Studio (AI-assisted baseline generation)
// Upload completed project baselines → generate next baseline, lessons-learned Q&A, risk register.
import { fpeBaselineStudioRouter } from "./fpe-baseline-studio.js";
router.use(fpeBaselineStudioRouter);

// ── FAM-SACL — Sovereign Agentic Command Loop (GP-#2240–#2249) ───────────────
// Public-mounted: POST /api/agentic/report is called by Pi agents and Zapier
// without a Clerk session (they use x-api-key / HMAC CRTA signing instead).
// GET /api/agentic/stream is an SSE endpoint with no session requirement.
// POST /api/agentic/synthesize and /api/agentic/command are trusted-network only.
router.use(saclRouter);

// ── InstallerPi Enclave ───────────────────────────────────────────────────────
// MUST be before protectedRouter — the route handler enforces its own BFS
// contact-gate (contactToken or x-admin-key); no Clerk session required.
import { installerPiRouter } from "./installer-pi.js";
router.use("/installer-pi", installerPiRouter);

// ── Audit log export — MUST be before protectedRouter (no Clerk session required).
// Gated by X-Admin-Key or platform JWT inside the handler.
router.use(auditExportRouter);

// ── GP Intelligence Layer MCP Server — MUST be before protectedRouter.
// The MCP server handles its own key-based auth internally; it must NOT
// be inside protectedRouter or the requireAuth middleware blocks all
// unauthenticated callers (including gp_kb_summary which is intentionally open).
import mcpIntelRouter from "./mcp-intelligence.js";
router.use(mcpIntelRouter);

// ── FAM-HNS Home Network Sovereignty Suite (GP-#1613–#1622) ──────────────────
// Grandma-friendly home network protection. POST /hns/deploy is intentionally
// PUBLIC (no auth) so unauthenticated users can register a new homeId.
// MUST be before protectedRouter so the global requireAuth doesn't block it.
import hnsRouter from "./hns.js";
router.use(hnsRouter);

// ── Protected routes must be mounted BEFORE ClaraNotes — ClaraNotes has a
// broad router.use() auth guard that intercepts all requests if mounted first,
// producing "Unauthorized — sign in to access ClaraNotes" on unrelated routes.
// Guardian Posse AI Governor: project-scoped admin control plane.
import guardianGovernorRouter from "./guardian-governor.js";
import projectFileGovernanceRouter from "./project-file-governance.js";
import cybersecuritySourcesRouter from "./cybersecurity-sources.js";
protectedRouter.use("/otcomply/intelligence/cybersecurity-sources", cybersecuritySourcesRouter);
protectedRouter.use("/project-file-governance", projectFileGovernanceRouter);
protectedRouter.use("/guardian-governor", guardianGovernorRouter);
// Local platform sessions use the inventory-specific owner gate, not legacy auth.
import { spiderclawPiInventoryRouter } from "./spiderclaw-v2.js";
router.use("/vgs/spiderclaw-v2/pi-inventory", spiderclawPiInventoryRouter);
router.use(protectedRouter);

// ── ClaraNotes — Clinical Documentation AI ────────────────────────────────────
import claraNotesCnRouter from "./claranotes.js";
router.use(claraNotesCnRouter);

// ── FAM-VGS VeriGate Sovereign Composer Bridge (GP-#1623–#1632) ─────────────
// "Blockchain on blockchain with codewords." Bridges VTG × VG2 × VSF × SCO.
import vgsRouter from "./vgs.js";
router.use(vgsRouter);

// ── FAM-PHN Personal Hub Networking Stack (GP-#2010–#2019) ───────────────────
// Your own hardware on the Pi Chain. PHNI→WGAT→HNFW→MNAT→PQTL→HBWL→HSID→HNRL→HPSI→PHNX
import phnRouter from "./phn.js";
router.use("/phn", phnRouter);
import spnRouter from "./spn.js";
import cbsRouter from "./cbs.js";
import cweRouter from "./cwe.js";
import ncaRouter from "./nca.js";
import wupRouter from "./wup.js";
import gpHomeRouter from "./gp-home-network.js";
import htaRouter from "./hub-token-authority.js";
import piaRouter from "./pi-identity-attestation.js";
import fccRouter from "./fleet-command-crypto.js";
import hncRouter from "./hub-network-control.js";
import pqrRouter from "./pq-key-rotation.js";
import taxRouter from "./tax-intelligence.js";
import staRouter from "./sovereign-threat-analytics.js";
import svcRouter from "./sovereign-vulnerability-chain.js";
import legacyScmRouter from "./sovereign-config-management.js";
import gpcrRouter from "./govrnd-chain-relay.js";
import zebRouter  from "./zapier-evidence-bridge.js";
router.use("/spn", spnRouter);
router.use("/air", airRouter);
router.use("/cbs", cbsRouter);
router.use("/cwe", cweRouter);
router.use("/nca", ncaRouter);
router.use("/wup", wupRouter);
router.use("/gp-home", gpHomeRouter);
router.use("/hub-ta", htaRouter);
router.use("/pi-ia", piaRouter);
router.use("/fcc", fccRouter);
router.use("/hnc", hncRouter);
router.use("/pqr", pqrRouter);
router.use("/tax", taxRouter);
router.use("/sta", staRouter);
router.use("/svc", svcRouter);
router.use("/scm", legacyScmRouter);
router.use("/gpcr",   gpcrRouter);
router.use("/zapier", zebRouter);

// ── Patent Filing Asset Server — Drawing PDFs for applications #56–#58 ───────
// Auditors access USPTO filing packets directly from the GP Codec Sovereignty
// Stack pages. Allowlist-gated; no directory traversal possible.
import patentFilingRouter from "./patent-filing.js";
router.use(patentFilingRouter);

// ── FAM-ORM2 — Operational Risk Management 2.0 (GP-#2915–#2924, GP-NP-198) ──
import { orm2Router } from "./orm2.js";
router.use(orm2Router);

// ── FAM-BCR — Business Continuity & Recovery (GP-#2925–#2934, GP-NP-199) ────
import { bcrRouter } from "./bcr.js";
router.use(bcrRouter);

// ── FAM-SCT — Supply Chain & Third-Party Risk (GP-#2935–#2944, GP-NP-200) ───
import { sctRouter } from "./sct.js";
router.use(sctRouter);

// FAM-HCC — Hub Cluster Command protected endpoints (GP-#2945–#2954)
// HCCB fleet snapshot, HCCC command dispatch, HCCG alert reads, HCCJ audit chain.
// Each handler carries its own requireAuth + requireAdmin — safe after protectedRouter.
import { hccRouter } from "./hcc.js";
router.use(hccRouter);

// FAM-HAZ — Hub Automation Zapier Bridge (GP-#2955–#2964)
// Manual triggers + Pi-offline watcher → outbound Zapier webhooks with HMAC signing.
// All routes carry requireAuth + requireAdmin. Pi offline watcher starts on import.
import { hubAutomationsRouter } from "./hub-automations.js";
router.use(hubAutomationsRouter);
export default router;
