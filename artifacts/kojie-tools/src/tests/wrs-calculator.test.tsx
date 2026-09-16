import { afterEach, describe, expect, test } from "vitest";
import { cleanup, fireEvent, render, screen } from "@testing-library/react";
import "@testing-library/jest-dom/vitest";
import WrsCalculator from "../pages/WrsCalculator";

describe("MARSSIM multi-RoC WRS calculator", () => {
  afterEach(cleanup);

  test("loads the uploaded fixed reference and survey sample without silently applying DCGLs", () => {
    render(<WrsCalculator />);
    expect(screen.getByLabelText("Fixed reference dataset")).toHaveValue("uploaded-background");
    expect(screen.getByText(/21 immutable reference locations/i)).toBeInTheDocument();
    expect(screen.getByText(/11 survey rows parsed/i)).toBeInTheDocument();
    expect(screen.getByText(/Enter positive approved DCGL values for all 11 remaining radionuclides/i)).toBeInTheDocument();
  });

  test("loads the qualified NRC surface-soil screening basis only after explicit confirmation", () => {
    render(<WrsCalculator />);
    fireEvent.click(screen.getByRole("button", { name: /load nrc surface-soil screening basis/i }));
    expect(screen.getByLabelText("Th-228 DCGL")).toHaveValue(4.7);
    expect(screen.getByLabelText("Np-237 DCGL")).toHaveValue(0.0918);
    expect(screen.getByText(/Confirm that the NRC surface-soil screening assumptions apply/i)).toBeInTheDocument();
    fireEvent.click(screen.getByLabelText(/confirm nrc screening assumptions/i));
    expect(screen.getByText("W_r")).toBeInTheDocument();
    expect(screen.getByRole("button", { name: /print complete multi-roc audit report/i })).toBeInTheDocument();
  });

  test("keeps the other six fixed reference slots disabled until supplied", () => {
    render(<WrsCalculator />);
    const select = screen.getByLabelText("Fixed reference dataset");
    expect(select.querySelectorAll("option")).toHaveLength(7);
    expect(select.querySelectorAll("option:disabled")).toHaveLength(6);
  });

  test("retains negative and zero survey results", () => {
    render(<WrsCalculator />);
    const survey = screen.getByLabelText("Survey data") as HTMLTextAreaElement;
    expect(survey.value).toContain("-0.0217");
    expect(survey.value).toContain("\t0\t");
    expect(screen.getByText(/Negative and zero results are retained/i)).toBeInTheDocument();
  });

  test("calculates T values and reports the W_r decision after all DCGLs are entered", () => {
    render(<WrsCalculator />);
    for (const input of screen.getAllByPlaceholderText("Required")) {
      fireEvent.change(input, { target: { value: "10" } });
    }
    expect(screen.getByText("W_r")).toBeInTheDocument();
    expect(screen.getByText("W_s")).toBeInTheDocument();
    expect(screen.getByText("W_crit")).toBeInTheDocument();
    expect(screen.getByText(/equation i 2 no ties/i)).toBeInTheDocument();
    expect(screen.getByText(/Rank-sum check/i)).toBeInTheDocument();
  });

  test("rejects malformed pasted survey rows", () => {
    render(<WrsCalculator />);
    fireEvent.change(screen.getByLabelText("Survey data"), {
      target: { value: "Location\tTh-228\nS-1\t1" },
    });
    expect(screen.getAllByText(/expected 12/i)).toHaveLength(2);
  });
});