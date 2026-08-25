import React from "react";
import { afterEach, describe, expect, it } from "vitest";
import { cleanup, render } from "@testing-library/react";

import SovereignDesktopAgent from "../SovereignDesktopAgent";

afterEach(cleanup);

describe("Sovereign Desktop Agent product bridge", () => {
  it("renders the canonical product status and two-view architecture", () => {
    render(<SovereignDesktopAgent />);

    const content = document.body.textContent ?? "";
    expect(content).toContain("PRODUCTION CAPABILITY MAP");
    expect(content).toContain("CORE SERVICES OPERATIONAL");
    expect(content).toContain("DESKTOP DISTRIBUTION · CONTROLLED RELEASE");
    expect(content).toContain("Why two views beat one");
    expect(content).toContain("Cloud Hub — Outside View");
    expect(content).toContain("Desktop Agent — Inside View");
    expect(content).toContain("Combined — Complete Picture");
  });

  it("links back to installation and into the Guardian Hub", () => {
    render(<SovereignDesktopAgent />);

    expect(
      document.querySelector('a[href="/lsoa-desktop-agent/#install"]'),
    ).not.toBeNull();
    expect(
      document.querySelector('a[href="/lsoa-dashboard"]'),
    ).not.toBeNull();
  });

  it("describes governed local compression without claiming the unaccepted codebook path is live", () => {
    render(<SovereignDesktopAgent />);

    const content = document.body.textContent ?? "";
    expect(content).toContain("Governed Local Compression");
    expect(content).toContain("Loopback Hub only");
    expect(content).toContain("Lossless-only policy with verified round trip");
    expect(content).toContain("Codebook-driven Full mode fails closed pending acceptance");
  });
});