import { Switch, Route, Router as WouterRouter, useLocation } from "wouter";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { useEffect } from "react";
import { Toaster } from "@/components/ui/toaster";
import { TooltipProvider } from "@/components/ui/tooltip";
import { AppLayout } from "@/components/layout/AppLayout";
import { SdvosbBadge } from "@/components/SdvosbBadge";
import { logNav } from "@/lib/api";

import { PaywallGate } from "@/components/PaywallGate";
import { OllamaBanner } from "@/components/OllamaBanner";
import Dashboard from "@/pages/dashboard";
import Hub from "@/pages/hub";
import IntelligenceShowcase from "@/pages/intelligence";
import FieldMode from "@/pages/FieldMode";
import Downloads from "@/pages/Downloads";
import AIConsole from "@/pages/AIConsole";
import Roles from "@/pages/Roles";
import RoleLanding from "@/pages/RoleLanding";
import ProjectDetail from "@/pages/project/index";
import ProjectPhotos from "@/pages/project/photos";
import AskQuestion from "@/pages/project/ask";
import MeasurementsDashboard from "@/pages/project/measurements";
import ProgressClaims from "@/pages/project/claims";
import MarssimSurvey from "@/pages/project/marssim";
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
import Reports from "@/pages/reports";
import Documents from "@/pages/documents";
import Settings from "@/pages/settings";
import Legal from "@/pages/legal";
import About from "@/pages/about";
import Team from "@/pages/team";
import Trust from "@/pages/trust";
import ArktosPartner from "@/pages/partners/arktos";
import NLSPartner from "@/pages/partners/nls";
import Leads from "@/pages/leads";
import Blogs from "@/pages/blogs";
import Community from "@/pages/community";
import SiteIntelligenceBrief from "@/pages/site-intelligence";
import KnowledgeGraph from "@/pages/knowledge-graph";
import AdminPanel from "@/pages/admin";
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
import CommandLog from "@/pages/command-log";
import AdamsSearch from "@/pages/adams-search";
import OccupationalDose from "@/pages/occupational-dose";
import Careers from "@/pages/careers";
import RecruitingModeration from "@/pages/recruiting-moderation";
import MonthlyReport from "@/pages/project/monthly-report";
import PcmCmiiPage from "@/pages/project/pcm-cmii";
import NotFound from "@/pages/not-found";
import { CalcRoutes, CALC_ROUTE_COUNT } from "@/routes/calcRoutes";

// Surface the parity number once at module load — HONESTY rule: if the
// mirror script regenerates fewer routes than expected, this is the
// canonical place a developer sees the count.
if (typeof console !== "undefined") {
  console.info(`[guardian-qs] Mirroring ${CALC_ROUTE_COUNT} kojie-tools calculator routes under /calc/*`);
}

const queryClient = new QueryClient({
  defaultOptions: {
    queries: {
      refetchOnWindowFocus: false,
      retry: false,
    },
  },
});

function NavLogger() {
  const [location] = useLocation();
  useEffect(() => {
    logNav(location, "page_view");
  }, [location]);
  return null;
}

function Router() {
  return (
    <AppLayout>
      <NavLogger />
      <Switch>
        <Route path="/" component={Hub} />
        <Route path="/dashboard" component={Dashboard} />
        {/* Returning-user sign-in deep-link. PaywallGate gates everything; the
            gate detects pathname === "/signin" and routes straight to the OTP
            sign-in step. Falls through to Dashboard once auth completes. */}
        <Route path="/signin" component={Dashboard} />
        <Route path="/intelligence" component={IntelligenceShowcase} />
        <Route path="/field-mode" component={FieldMode} />
        <Route path="/downloads" component={Downloads} />
        <Route path="/ai-console" component={AIConsole} />
        <Route path="/roles" component={Roles} />
        <Route path="/roles/:slug" component={RoleLanding} />
        
        {/* Project Specific Routes */}
        <Route path="/projects/:id" component={ProjectDetail} />
        <Route path="/projects/:id/photos" component={ProjectPhotos} />
        <Route path="/projects/:id/ask" component={AskQuestion} />
        <Route path="/projects/:id/measurements" component={MeasurementsDashboard} />
        <Route path="/projects/:id/claims" component={ProgressClaims} />
        <Route path="/projects/:id/marssim" component={MarssimSurvey} />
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

        {/* Global Routes */}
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
        <Route path="/legal" component={Legal} />
        <Route path="/about" component={About} />
        <Route path="/team" component={Team} />
        <Route path="/partners/arktos" component={ArktosPartner} />
        <Route path="/partners/nls" component={NLSPartner} />
        <Route path="/leads" component={Leads} />
        <Route path="/blogs" component={Blogs} />
        <Route path="/community" component={Community} />
        <Route path="/site-intelligence" component={SiteIntelligenceBrief} />
        <Route path="/knowledge-graph" component={KnowledgeGraph} />
        <Route path="/database-intelligence" component={DatabaseIntelligence} />
        <Route path="/schedule-snapshot" component={ScheduleSnapshot} />
        <Route path="/reg-assist" component={RegAssist} />
        <Route path="/command-log" component={CommandLog} />
        <Route path="/adams-search" component={AdamsSearch} />
        <Route path="/occupational-dose" component={OccupationalDose} />
        {/* /recruiting moved to kojie-tools (free, no signup). Redirect old
            bookmarks rather than 404. */}
        <Route path="/recruiting">{() => { window.location.href = "/kojie-tools/recruiting"; return null; }}</Route>
        <Route path="/careers" component={Careers} />
        <Route path="/recruiting-moderation" component={RecruitingModeration} />
        <Route path="/admin" component={AdminPanel} />

        {/* Mirrored kojie-tools calculator routes — full parity, /calc/* prefix.
            Wrapped in a Route with explicit /calc/:rest* matcher so it only
            handles /calc/* URLs; otherwise wouter's <Switch> would treat the
            path-less <CalcRoutes /> as a catch-all and suppress NotFound. */}
        <Route path="/calc/:rest*"><CalcRoutes /></Route>

        <Route component={NotFound} />
      </Switch>
    </AppLayout>
  );
}

function PublicShell({ children }: { children: React.ReactNode }) {
  return (
    <>
      {children}
      <footer className="border-t border-border bg-background py-5 px-6">
        <div className="flex justify-center">
          <SdvosbBadge />
        </div>
      </footer>
    </>
  );
}

function PublicOrGated() {
  const [location] = useLocation();
  const normalized = location.replace(/\/+$/, "") || "/";
  if (normalized === "/about") {
    return <PublicShell><About /></PublicShell>;
  }
  if (normalized === "/team") {
    return <PublicShell><Team /></PublicShell>;
  }
  if (normalized === "/trust") {
    return <PublicShell><Trust /></PublicShell>;
  }
  // Featured-partner showcase (Ark-Tos × Guardian Posse). Partner- and
  // procurement-shareable, so it must render without a paywall.
  if (normalized === "/partners/arktos") {
    return <PublicShell><ArktosPartner /></PublicShell>;
  }
  // Partner careers showcase (Next Logical Step). Shareable with candidates and
  // procurement, so it must render without a paywall.
  if (normalized === "/partners/nls") {
    return <PublicShell><NLSPartner /></PublicShell>;
  }
  if (normalized === "/careers") {
    return <PublicShell><Careers /></PublicShell>;
  }
  // Downloads is a procurement-shareable landing page for the Kojie
  // Field Toolkit (Windows installer, Linux AppImage, Spark/Ollama
  // setup). It MUST render without a paywall — procurement officers,
  // DOE IT vetters, and SCCM admins receive the URL directly and
  // verify SHA-256 / Authenticode / GPG signatures before deploying.
  if (normalized === "/downloads") {
    return <PublicShell><Downloads /></PublicShell>;
  }
  // AI Console renders a SaaS-mode landing in the browser explaining
  // the toolkit's on-prem AI (NVIDIA Spark / Ollama) setup and links
  // back to /downloads. It only becomes the live streaming chat surface
  // inside the desktop Electron build. Keep it public so the route is
  // discoverable from marketing / sidebar without bouncing through the
  // paywall.
  if (normalized === "/ai-console") {
    return <PublicShell><AIConsole /></PublicShell>;
  }
  // Recruiting moved to kojie-tools as a free, no-signup tool. Redirect old
  // bookmarks BEFORE the paywall gate so signed-out users land on the new
  // home instead of hitting a sign-in wall.
  if (normalized === "/recruiting") {
    window.location.href = "/kojie-tools/recruiting";
    return null;
  }
  return (
    <PaywallGate>
      <Router />
    </PaywallGate>
  );
}

function App() {
  return (
    <QueryClientProvider client={queryClient}>
      <TooltipProvider>
        <OllamaBanner />
        <WouterRouter base={import.meta.env.BASE_URL.replace(/\/$/, "")}>
          <PublicOrGated />
        </WouterRouter>
        <Toaster />
      </TooltipProvider>
    </QueryClientProvider>
  );
}

export default App;
