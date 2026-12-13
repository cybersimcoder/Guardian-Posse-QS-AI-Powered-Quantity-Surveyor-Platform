import "@testing-library/jest-dom/vitest";
import { cleanup, fireEvent, render, screen } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";
import { SignedOutWelcome } from "./App";

afterEach(cleanup);

describe("Grid welcome presentation", () => {
  it("uses the softer product identity while retaining the access notice", () => {
    render(<SignedOutWelcome onSignIn={vi.fn()} onSignUp={vi.fn()} />);
    expect(screen.getByText("Guardian Posse Grid")).toBeInTheDocument();
    expect(screen.getByRole("heading", { level: 1 })).toHaveTextContent(
      "AI governance and AI cybersecurity",
    );
    expect(screen.getByText("Access is monitored and logged")).toBeInTheDocument();
    expect(screen.getByRole("img", { name: "Guardian Posse" })).toHaveAttribute(
      "src", `${import.meta.env.BASE_URL}guardian-posse-logo.png`,
    );
    expect(screen.queryByText("Restricted Platform")).not.toBeInTheDocument();
  });

  it("keeps sign-in and account creation as separate, working actions", () => {
    const onSignIn = vi.fn();
    const onSignUp = vi.fn();
    render(<SignedOutWelcome onSignIn={onSignIn} onSignUp={onSignUp} />);
    fireEvent.click(screen.getByRole("button", { name: "Sign in to access" }));
    expect(onSignIn).toHaveBeenCalledTimes(1);
    expect(onSignUp).not.toHaveBeenCalled();
    fireEvent.click(screen.getByRole("button", { name: "Create account" }));
    expect(onSignUp).toHaveBeenCalledTimes(1);
    expect(onSignIn).toHaveBeenCalledTimes(1);
    const hubLink = screen.getByTestId("link-hub-portal-signin");
    expect(hubLink).toHaveAttribute("href", expect.stringContaining("platform-login?returnTo="));
  });
});
