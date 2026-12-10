import { render, screen, fireEvent, cleanup } from "@testing-library/react";
import { afterEach, expect, it, vi } from "vitest";
import { TaskScopePolicyFields, TaskResourcePolicySummary } from "../components/governor/TaskScopePolicyFields";

afterEach(cleanup);
it("collects explicit identifiers and explains the limited qualification claim", () => {
  const callbacks = { onEnabled: vi.fn(), onAgent: vi.fn(), onTask: vi.fn(), onResources: vi.fn() };
  render(<TaskScopePolicyFields enabled agentId="agent-a" taskId="" resources="" agents={["agent-a"]} {...callbacks} />);
  fireEvent.change(screen.getByLabelText("Approved task ID"), { target: { value: "task-a" } });
  fireEvent.change(screen.getByLabelText("Approved resource IDs (comma-separated)"), { target: { value: "resource-a" } });
  expect(callbacks.onTask).toHaveBeenCalledWith("task-a");
  expect(callbacks.onResources).toHaveBeenCalledWith("resource-a");
  expect(screen.getByText(/does not read a resource/)).toBeTruthy();
});
it("displays restored rules without treating legacy or empty policies as task coverage", () => {
  const { rerender } = render(<TaskResourcePolicySummary rules={undefined} />);
  expect(screen.getByText(/no task\/resource scope configured/)).toBeTruthy();
  rerender(<TaskResourcePolicySummary rules={[]} />);
  expect(screen.getByText(/no requests granted/)).toBeTruthy();
  rerender(<TaskResourcePolicySummary rules={[{ agentId: "agent-a", toolId: "echo.record", action: "record", taskId: "task-a", resourceIds: ["resource-a"] }]} />);
  expect(screen.getByText(/task task-a \/ resources resource-a/)).toBeTruthy();
});