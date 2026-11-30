import { afterEach, describe, expect, it, vi } from "vitest";
import { cleanup, render, screen } from "@testing-library/react";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { Router } from "wouter";
import { memoryLocation } from "wouter/memory-location";
import { readFileSync } from "node:fs";
import { legacyInboxToReviews, parseSection } from "@/lib/reviewRoutes";
import { recruitingNavigation } from "@/components/layout/recruitingNavigation";
import DraftReviews, { LegacyInboxRedirect } from "./DraftReviews";

vi.mock("@/components/layout/AppLayout", () => ({ AppLayout: ({ children }: any) => <div>{children}</div> }));
vi.mock("@/lib/auth", () => ({ useSession: () => ({ isAdmin: false }) }));
vi.mock("@/hooks/use-toast", () => ({ useToast: () => ({ toast: vi.fn() }) }));
vi.mock("@/lib/api", () => ({
  listOutreachReviews: vi.fn(async () => ({ drafts: [], reviews: [] })),
  listOutreachReviewQueue: vi.fn(async () => ({ reviews: [] })),
  requestOutreachReview: vi.fn(), decideOutreachReview: vi.fn(),
  listAllMessages: vi.fn(async () => []), listScouts: vi.fn(async () => ({ sequences: [] })),
  approveAndSend: vi.fn(), sendReply: vi.fn(), revealSequenceEmails: vi.fn(),
  getMessageBrief: vi.fn(), triageMessage: vi.fn(), updateContact: vi.fn(), deleteContact: vi.fn(),
}));

afterEach(cleanup);
const wrap = (path: string, ui: React.ReactNode) => {
  const loc = memoryLocation({ path, record: true });
  const qc = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  render(<QueryClientProvider client={qc}><Router hook={loc.hook} searchHook={loc.searchHook}>{ui}</Router></QueryClientProvider>);
  return loc;
};

describe("Draft Reviews consolidation", () => {
  it("menu has Draft Reviews once, no Inbox or Sources", () => {
    const labels = recruitingNavigation(true).flatMap(section => section.items.map(item => item.label));
    expect(labels.filter(label => label === "Draft Reviews")).toHaveLength(1);
    expect(labels).not.toContain("Inbox");
    expect(labels).not.toContain("Sources");
    expect(readFileSync("src/App.tsx", "utf8")).toContain('path="/app/sources"');
  });
  it("maps legacy inbox links preserving context", () => {
    expect(legacyInboxToReviews("?scoutId=4&tab=found&messageId=12")).toBe("/app/reviews?scoutId=4&tab=found&messageId=12&section=email");
    expect(parseSection("scoutId=4&tab=found")).toBe("email");
    expect(parseSection("draft=41")).toBe("reviews");
    expect(parseSection("")).toBe("reviews");
  });
  it("redirects /app/inbox to /app/reviews with query", async () => {
    const loc = wrap("/app/inbox?scoutId=4&tab=found", <LegacyInboxRedirect />);
    await screen.findByText?.length;
    expect(loc.history?.at(-1)).toContain("/app/reviews?scoutId=4&tab=found&section=email");
  });
  it("offers both review and email workflow views, and review approval stays non-sending", async () => {
    wrap("/app/reviews", <DraftReviews />);
    expect(screen.getByRole("tab", { name: "Email workflow" })).toBeTruthy();
    expect(await screen.findByText(/Approval records a decision only/)).toBeTruthy();
    const api = await import("@/lib/api");
    expect(api.approveAndSend).not.toHaveBeenCalled();
    const inbox = readFileSync("src/pages/app/Inbox.tsx", "utf8");
    expect(inbox).toContain("approveAndSend");
    expect(readFileSync("src/pages/app/OutreachReviews.tsx", "utf8")).not.toContain("approveAndSend");
    expect(readFileSync("src/pages/app/OutreachReviews.tsx", "utf8")).toContain("requestOutreachReview(draft!.messageId, reviewerEmail)");
  });
});
