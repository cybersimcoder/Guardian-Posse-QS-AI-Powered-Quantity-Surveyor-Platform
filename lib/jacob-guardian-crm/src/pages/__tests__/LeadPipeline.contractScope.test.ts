import { afterEach, describe, expect, it } from "vitest";
import { isPersistableScope, loadContracts, saveContracts } from "../LeadPipeline";

afterEach(() => localStorage.clear());

describe("lead contract value cache scope", () => {
  it("never consumes legacy shared or platform entries", () => {
    localStorage.setItem("gqs-bd-pipeline:platform", JSON.stringify({ 1: 5000 }));
    localStorage.setItem("gqs-bd-pipeline", JSON.stringify({ 1: 7000 }));
    expect(loadContracts("platform")).toEqual({});
    expect(loadContracts("signed-out")).toEqual({});
    expect(isPersistableScope("platform")).toBe(false);
  });
  it("does not write for platform sessions and leaves legacy values untouched", () => {
    localStorage.setItem("gqs-bd-pipeline:platform", JSON.stringify({ 1: 5000 }));
    saveContracts("platform", { 1: 999 });
    expect(localStorage.getItem("gqs-bd-pipeline:platform")).toBe(JSON.stringify({ 1: 5000 }));
  });
  it("persists and reads per-Clerk identity caches in isolation", () => {
    saveContracts("clerk:user_a", { 2: 31250 });
    expect(loadContracts("clerk:user_a")).toEqual({ 2: 31250 });
    expect(loadContracts("clerk:user_b")).toEqual({});
  });
});
