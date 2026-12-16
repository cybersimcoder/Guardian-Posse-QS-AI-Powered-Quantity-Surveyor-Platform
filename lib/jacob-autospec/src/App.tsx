import { Switch, Route, Router as WouterRouter } from "wouter";
import { useEffect } from "react";
import { LocalOperatorGate, isLocalOperatorAccessEnabled } from "@workspace/api-client-react";
import { ClerkProvider, useUser } from "@clerk/react";
import { PcmChainProvider } from "@/context/PcmChainContext";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { Toaster } from "@/components/ui/toaster";
import { TooltipProvider } from "@/components/ui/tooltip";
import { initPostHog, identifyUser } from "@/lib/analytics";
import { SignInPromptModal } from "@/components/SignInPromptModal";
import NotFound from "@/pages/not-found";

import { Layout } from "@/components/layout";
import Home from "@/pages/home";
import VfdSizer from "@/pages/vfd-sizer";
import MotorLoad from "@/pages/motor-load";
import Inertia from "@/pages/inertia";
import BrakingResistor from "@/pages/braking-resistor";
import SoftStarterSelector from "@/pages/starter-selector";
import PowerFactor from "@/pages/power-factor";
import RobotJoint from "@/pages/robot-joint";
import MotionProfile from "@/pages/motion-profile";
import RobotSafetyDistance from "@/pages/robot-safety-distance";
import CobotPfl from "@/pages/cobot-pfl";
import HarmonicThd from "@/pages/harmonic-thd";
import AccelTime from "@/pages/accel-time";
import PanelHeat from "@/pages/panel-heat";
import PidTuning from "@/pages/pid-tuning";
import ControlValveCv from "@/pages/control-valve-cv";
import SilPfd from "@/pages/sil-pfd";
import Lopa from "@/pages/lopa";
import AlarmRationalization from "@/pages/alarm-rationalization";
import PsvSizing from "@/pages/psv-sizing";
import PsmApplicability from "@/pages/psm-applicability";
import HazAreaClass from "@/pages/haz-area-class";
import SffHft from "@/pages/sff-hft";
import Api521Flare from "@/pages/api521-flare";
import Isa106ProcAuto from "@/pages/isa106-proc-auto";
import Iec6007914Install from "@/pages/iec60079-14-install";
import EpaRmpScreening from "@/pages/epa-rmp-screening";
import RoDesal from "@/pages/ro-desal";
import Wue from "@/pages/wue";
import Legal from "@/pages/legal";
import About from "@/pages/about";
import Pro from "@/pages/pro";

const queryClient = new QueryClient();

function Router() {
  return (
    <Layout>
      <Switch>
        <Route path="/" component={Home} />
        <Route path="/vfd-sizer" component={VfdSizer} />
        <Route path="/motor-load" component={MotorLoad} />
        <Route path="/inertia" component={Inertia} />
        <Route path="/braking-resistor" component={BrakingResistor} />
        <Route path="/starter-selector" component={SoftStarterSelector} />
        <Route path="/power-factor" component={PowerFactor} />
        <Route path="/robot-joint" component={RobotJoint} />
        <Route path="/motion-profile" component={MotionProfile} />
        <Route path="/robot-safety-distance" component={RobotSafetyDistance} />
        <Route path="/cobot-pfl" component={CobotPfl} />
        <Route path="/harmonic-thd" component={HarmonicThd} />
        <Route path="/accel-time" component={AccelTime} />
        <Route path="/panel-heat" component={PanelHeat} />
        <Route path="/pid-tuning" component={PidTuning} />
        <Route path="/control-valve-cv" component={ControlValveCv} />
        <Route path="/sil-pfd" component={SilPfd} />
        <Route path="/lopa" component={Lopa} />
        <Route path="/alarm-rationalization" component={AlarmRationalization} />
        <Route path="/psv-sizing" component={PsvSizing} />
        <Route path="/psm-applicability" component={PsmApplicability} />
        <Route path="/haz-area-class" component={HazAreaClass} />
        <Route path="/sff-hft" component={SffHft} />
        <Route path="/api521-flare" component={Api521Flare} />
        <Route path="/isa106-proc-auto" component={Isa106ProcAuto} />
        <Route path="/iec60079-14-install" component={Iec6007914Install} />
        <Route path="/epa-rmp-screening" component={EpaRmpScreening} />
        <Route path="/ro-desal" component={RoDesal} />
        <Route path="/wue" component={Wue} />
        <Route path="/pro" component={Pro} />
        <Route path="/legal" component={Legal} />
        <Route path="/about" component={About} />
        <Route component={NotFound} />
      </Switch>
    </Layout>
  );
}

const clerkPubKey = import.meta.env.VITE_CLERK_PUBLISHABLE_KEY as string | undefined;
initPostHog();

function PostHogIdentifier() {
  const { user, isSignedIn } = useUser();
  useEffect(() => {
    if (isSignedIn && user) {
      identifyUser(user.id, {
        email: user.primaryEmailAddress?.emailAddress,
        name: user.fullName ?? undefined,
        app: "autospec",
      });
    }
  }, [isSignedIn, user]);
  return null;
}

function AppInner() {
  return (
    <QueryClientProvider client={queryClient}>
      <TooltipProvider>
        <div className="pcm-grid-bg" />
        <WouterRouter base={import.meta.env.BASE_URL.replace(/\/$/, "")}>
          <PcmChainProvider>
            <Router />
          </PcmChainProvider>
        </WouterRouter>
        <Toaster />
      </TooltipProvider>
    </QueryClientProvider>
  );
}

function App() {
  // Login-free Hub computer: no Clerk provider, no sign-in prompt.
  if (isLocalOperatorAccessEnabled()) {
    return <LocalOperatorGate apiUrl={`${window.location.origin}/api`} appName="AutoSpec"><AppInner /></LocalOperatorGate>;
  }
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

export default App;
