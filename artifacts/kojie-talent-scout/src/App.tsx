import { Switch, Route, Router as WouterRouter } from "wouter";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { Toaster } from "@/components/ui/toaster";
import { TooltipProvider } from "@/components/ui/tooltip";
import NotFound from "@/pages/not-found";

import Home from "@/pages/Home";
import Auth from "@/pages/Auth";
import Scouts from "@/pages/app/Scouts";
import Inbox from "@/pages/app/Inbox";
import Sources from "@/pages/app/Sources";
import Feedback from "@/pages/app/Feedback";

const queryClient = new QueryClient();

function Router() {
  return (
    <Switch>
      <Route path="/" component={Home} />
      <Route path="/auth" component={Auth} />
      <Route path="/app" component={Scouts} />
      <Route path="/app/scouts" component={Scouts} />
      <Route path="/app/inbox" component={Inbox} />
      <Route path="/app/sources" component={Sources} />
      <Route path="/app/feedback" component={Feedback} />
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
