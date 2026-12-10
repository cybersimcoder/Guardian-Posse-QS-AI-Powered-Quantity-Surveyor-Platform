import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { cleanup, fireEvent, render, screen, waitFor } from "@testing-library/react";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { Router } from "wouter";
import OutreachReviews from "./OutreachReviews";

const reviewState = vi.hoisted(() => ({
  isAdmin: false,
  drafts: [] as any[],
  reviews: [] as any[],
  queue: [] as any[],
  request: vi.fn(),
  decide: vi.fn(),
}));

vi.mock("@/components/layout/AppLayout", () => ({
  AppLayout: ({ children }: { children: React.ReactNode }) => <div>{children}</div>,
}));
vi.mock("@/lib/auth", () => ({ useSession: () => ({ isAdmin: reviewState.isAdmin }) }));
vi.mock("@/hooks/use-toast", () => ({ useToast: () => ({ toast: vi.fn() }) }));
vi.mock("@/lib/api", () => ({
  listOutreachReviews: vi.fn(async () => ({ drafts: reviewState.drafts, reviews: reviewState.reviews })),
  listOutreachReviewQueue: vi.fn(async () => ({ reviews: reviewState.queue })),
  requestOutreachReview: (...args: unknown[]) => reviewState.request(...args),
  decideOutreachReview: (...args: unknown[]) => reviewState.decide(...args),
}));

const draft = {
  messageId: 41,
  subject: "A role aligned with your experience",
  bodyMd: "Hello Alex,\nWe would like to discuss an opportunity.",
  candidateName: "Alex Candidate",
  draftStatus: "draft",
};

const pendingReview = {
  id: 9,
  message_id: draft.messageId,
  requester_email: "recruiter@example.com",
  reviewer_email: "admin@example.com",
  status: "pending",
  subject: draft.subject,
  bodyMd: draft.bodyMd,
  candidateName: draft.candidateName,
  requested_at: new Date().toISOString(),
  decided_at: null,
  decision_note: null,
  is_current: true,
};

function renderPage() {
  const queryClient = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  return render(
    <QueryClientProvider client={queryClient}>
      <Router><OutreachReviews /></Router>
    </QueryClientProvider>,
  );
}

beforeEach(() => {
  reviewState.isAdmin = false;
  reviewState.drafts = [draft];
  reviewState.reviews = [];
  reviewState.queue = [];
  reviewState.request.mockReset();
  reviewState.decide.mockReset();
});

afterEach(cleanup);

describe("Talent Scout Draft Reviews", () => {
  it("surfaces an AI outreach draft and lets the recruiter request human review", async () => {
    reviewState.request.mockImplementation(async () => {
      reviewState.reviews = [pendingReview];
      return { review: pendingReview };
    });

    renderPage();

    expect(await screen.findByText(draft.subject)).toBeTruthy();
    expect(screen.getByText(/Approval records a decision only/)).toBeTruthy();
    fireEvent.click(screen.getByRole("button", { name: /Request Review/ }));

    fireEvent.change(screen.getByPlaceholderText("admin@guardianposse.com"), { target: { value: "admin@example.com" } });
    fireEvent.click(screen.getByRole("button", { name: "Request Review" }));

    await waitFor(() => expect(reviewState.request).toHaveBeenCalledWith(draft.messageId, "admin@example.com"));
    expect((await screen.findAllByText("Pending", { selector: "span" })).length).toBeGreaterThan(0);
    expect(reviewState.decide).not.toHaveBeenCalled();
  });

  it("records admin approval while keeping the draft explicitly unsent", async () => {
    reviewState.isAdmin = true;
    reviewState.reviews = [pendingReview];
    reviewState.queue = [pendingReview];
    reviewState.decide.mockImplementation(async () => {
      const approved = { ...pendingReview, status: "approved", decided_at: new Date().toISOString() };
      reviewState.reviews = [approved];
      reviewState.queue = [approved];
      return { review: approved };
    });

    renderPage();

    const queueTab = await screen.findByRole("tab", { name: "Review Queue" });
    fireEvent.mouseDown(queueTab, { button: 0 });
    fireEvent.click(queueTab);
    await waitFor(() => expect(queueTab.getAttribute("aria-selected")).toBe("true"));
    fireEvent.click(await screen.findByRole("button", { name: "Review Draft" }));
    fireEvent.click(await screen.findByRole("button", { name: "Approve" }));

    await waitFor(() => expect(reviewState.decide).toHaveBeenCalledWith(pendingReview.id, "approve", ""));
    expect(await screen.findByText("Approved · not sent")).toBeTruthy();
    expect(screen.getByText(/does not send outreach/)).toBeTruthy();
  });
});