/**
 * GP Mastery — NotFound page smoke test
 */
import React from "react";
import { describe, it, expect, afterEach } from "vitest";
import { render, cleanup } from "@testing-library/react";

afterEach(cleanup);

describe("GP Mastery — not-found page smoke", () => {
  it("renders without throwing", async () => {
    const { default: NotFound } = await import("../not-found");
    render(<NotFound />);
    expect(document.body.firstChild).toBeTruthy();
  });
});
