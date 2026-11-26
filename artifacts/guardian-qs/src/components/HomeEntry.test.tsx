import React from "react";
import appSource from "../App.tsx?raw";
import { afterEach, describe, expect, it, vi } from "vitest";
import { cleanup, render, screen } from "@testing-library/react";
import { HomeEntry } from "./HomeEntry";

const session = vi.hoisted(() => ({
  isLoaded: false,
  isSignedIn: false,
  read: vi.fn(),
}));
vi.mock("@clerk/react", () => ({
  useAuth: () => {
    session.read();
    return session;
  },
}));
vi.mock("wouter", () => ({
  Redirect: ({ to }: { to: string }) => <p role="status">Enter {to}</p>,
}));

afterEach(() => {
  cleanup();
  session.isLoaded = false;
  session.isSignedIn = false;
  session.read.mockClear();
});

describe("home entry", () => {
  it("leaves the public page available while hosted identity loads", () => {
    render(<HomeEntry hostedSession><h1>Public home</h1></HomeEntry>);
    expect(screen.getByRole("heading").textContent).toBe("Public home");
    expect(screen.queryByRole("status")).toBeNull();
  });

  it("keeps signed-out visitors on the public home", () => {
    session.isLoaded = true;
    render(<HomeEntry hostedSession><h1>Public home</h1></HomeEntry>);
    expect(screen.getByRole("heading").textContent).toBe("Public home");
    expect(screen.queryByRole("status")).toBeNull();
  });

  it("enters the same gated workspace once the hosted session is confirmed", () => {
    const { rerender } = render(
      <HomeEntry hostedSession><h1>Public home</h1></HomeEntry>,
    );
    session.isLoaded = true;
    session.isSignedIn = true;
    rerender(<HomeEntry hostedSession><h1>Public home</h1></HomeEntry>);
    expect(screen.getByRole("status").textContent).toBe("Enter /kojie");
    expect(screen.queryByRole("heading")).toBeNull();
  });

  it("does not redirect an unconfirmed session", () => {
    session.isSignedIn = true;
    render(<HomeEntry hostedSession><h1>Public home</h1></HomeEntry>);
    expect(screen.getByRole("heading").textContent).toBe("Public home");
    expect(screen.queryByRole("status")).toBeNull();
  });

  it("never asks Clerk for identity in the local or error fallback", () => {
    session.isLoaded = true;
    session.isSignedIn = true;
    render(<HomeEntry><h1>Local public home</h1></HomeEntry>);
    expect(session.read).not.toHaveBeenCalled();
    expect(screen.getByRole("heading").textContent).toBe("Local public home");
    expect(screen.queryByRole("status")).toBeNull();
  });

  it("wires hosted home inside Clerk without moving local fallbacks inside it", () => {
    const app = appSource;
    const provider = app.slice(
      app.indexOf("function ClerkProviderWithRoutes()"),
      app.indexOf("function OfflineApp()"),
    );
    expect(provider).toContain("<Route><Router hostedSession /></Route>");
    expect(provider).not.toMatch(/normalizedAppPath\(currentLocation\) === "\/"/);
    const offline = app.slice(app.indexOf("function OfflineApp()"), app.indexOf("function App()"));
    expect(offline).toContain("<Router />");
    expect(offline).not.toContain("<Router hostedSession");
    expect(app).toContain("<HomeEntry hostedSession={hostedSession}><Hub /></HomeEntry>");
  });
});
