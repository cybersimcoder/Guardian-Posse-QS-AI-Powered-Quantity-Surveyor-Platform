import { Switch, Route, Router as WouterRouter } from "wouter";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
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
import TeamMatrix from "@/pages/TeamMatrix";

const queryClient = new QueryClient();

function Router() {
  return (
    <Switch>
      <Route path="/" component={Home} />
      <Route path="/verigate" component={Verigate} />
      <Route path="/bridge" component={BridgeDemo} />
      <Route path="/cmmc" component={CmmcReadiness} />
      <Route path="/readiness" component={ReadinessDashboard} />
      <Route path="/rtos" component={RtosGate} />
      <Route path="/rtos-sdk" component={RtosSdkCheck} />
      <Route path="/team" component={TeamMatrix} />
      <Route component={NotFound} />
    </Switch>
  );
}

function App() {
  return (
    <QueryClientProvider client={queryClient}>
      <TooltipProvider>
        <WouterRouter base={import.meta.env.BASE_URL.replace(/\/$/, "")}>
          <Router />
        </WouterRouter>
        <Toaster />
      </TooltipProvider>
    </QueryClientProvider>
  );
}

export default App;
