import { afterEach, describe, expect, it, vi } from "vitest";
import { cleanup, fireEvent, render, screen, waitFor } from "@testing-library/react";
import { runVerification } from "@/lib/api";
import MutationAnalysis from "../MutationAnalysis";

vi.mock("@clerk/react", () => ({
  useUser: () => ({ isSignedIn: true }),
}));
vi.mock("@/lib/api", () => ({
  API_BASE: "/api/",
  runVerification: vi.fn(),
}));

afterEach(() => {
  cleanup();
  vi.restoreAllMocks();
});

describe("mutation analysis verification handoff", () => {
  it("sends the verified answer to the mutation engine", async () => {
    vi.mocked(runVerification).mockResolvedValue({
      verifiedAnswer: "The grounded legal answer",
      verdict: "verified",
      confidence: 92,
      citations: [],
    } as unknown as Awaited<ReturnType<typeof runVerification>>);
    const fetchMock = vi.spyOn(globalThis, "fetch").mockResolvedValue(
      new Response(JSON.stringify({
        ok: true,
        fragility: { score: 0, rating: "STABLE", flippedCount: 0, totalMutations: 5 },
        mutations: [],
        loadBearingCitations: [],
        minimumMutationSet: [],
        gp: "Test receipt",
      }), { headers: { "Content-Type": "application/json" } }),
    );

    render(<MutationAnalysis />);
    fireEvent.change(screen.getByPlaceholderText(/Can an employer/i), { target: { value: "What does the law require?" } });
    fireEvent.click(screen.getByRole("button", { name: /Run Mutation Analysis/i }));

    await waitFor(() => expect(fetchMock).toHaveBeenCalledOnce());
    expect(JSON.parse(String(fetchMock.mock.calls[0][1]?.body))).toMatchObject({
      question: "What does the law require?",
      answer: "The grounded legal answer",
      verdict: "verified",
    });
    await waitFor(() => expect(screen.getAllByText("Fragility Report").length).toBeGreaterThan(0));
  });

  it("does not mutate an abstained answer", async () => {
    vi.mocked(runVerification).mockResolvedValue({
      verifiedAnswer: "",
      verdict: "abstained",
      confidence: 0,
      citations: [],
    } as unknown as Awaited<ReturnType<typeof runVerification>>);
    const fetchMock = vi.spyOn(globalThis, "fetch");

    render(<MutationAnalysis />);
    fireEvent.change(screen.getByPlaceholderText(/Can an employer/i), { target: { value: "What does the law require?" } });
    fireEvent.click(screen.getByRole("button", { name: /Run Mutation Analysis/i }));

    await waitFor(() => expect(screen.getByText(/Verification abstained or returned no answer/i)).toBeTruthy());
    expect(fetchMock).not.toHaveBeenCalled();
  });
});