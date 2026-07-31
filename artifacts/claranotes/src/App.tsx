import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { Toaster } from "@/components/ui/toaster";
import { TooltipProvider } from "@/components/ui/tooltip";
import { Route, Switch, Router as WouterRouter } from "wouter";
import { Layout } from "@/components/Layout";
import { Dashboard } from "@/pages/Dashboard";
import { Cases } from "@/pages/Cases";
import { CaseWorkspace, GeneratePage } from "@/pages/CaseWorkspace";
import { AuditLog } from "@/pages/AuditLog";
import NotFound from "@/pages/not-found";

const queryClient = new QueryClient({
  defaultOptions: { queries: { retry: 1, staleTime: 30_000 } },
});

export default function App() {
  return (
    <QueryClientProvider client={queryClient}>
      <TooltipProvider>
        <WouterRouter base={import.meta.env.BASE_URL.replace(/\/$/, "")}>
          <Layout>
            <Switch>
              <Route path="/" component={Dashboard} />
              <Route path="/cases" component={Cases} />
              <Route path="/cases/:id">
                {(params: { id: string }) => <CaseWorkspace caseId={Number(params.id)} />}
              </Route>
              <Route path="/generate" component={GeneratePage} />
              <Route path="/audit" component={AuditLog} />
              <Route component={NotFound} />
            </Switch>
          </Layout>
        </WouterRouter>
        <Toaster />
      </TooltipProvider>
    </QueryClientProvider>
  );
}
