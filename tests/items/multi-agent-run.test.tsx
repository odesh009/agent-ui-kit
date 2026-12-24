import { fireEvent, render, screen } from "@testing-library/react";
import { expect, it, vi } from "vitest";
import { MultiAgentRun, type AgentRun } from "../../src/components/multi-agent-run";

const runs: AgentRun[] = [{ id: "r", title: "Page", lead: { id: "c", name: "Claude" }, result: "Shipped", agents: [{ id: "a", name: "Ada", task: "Write", state: "done" }, { id: "b", name: "Bo", task: "Test", state: "working" }] }];
it("folds a lead, reads agents as one line and swaps in the result and Run again at the end", () => {
  const onStop = vi.fn(), onRestart = vi.fn(), props = { title: "Launch", onStop, onRestart, startedAt: 0, endedAt: 65000 };
  const { rerender } = render(<MultiAgentRun {...props} runs={runs} />);
  expect(screen.getByText("Bo, at work: Test")).toBeTruthy();
  const lead = screen.getByRole("button", { name: /Page/ });
  fireEvent.click(lead);
  expect(lead.getAttribute("aria-expanded")).toBe("false");
  fireEvent.click(screen.getByText("Stop"));
  expect(onStop).toHaveBeenCalled();
  rerender(<MultiAgentRun {...props} state="done" runs={[{ ...runs[0], agents: runs[0].agents.map((a) => ({ ...a, state: "done" })) }]} />);
  expect(screen.getByText("Shipped")).toBeTruthy();
  expect(screen.getByRole("status").textContent).toBe("Launch: Done");
  fireEvent.click(screen.getByText("Run again"));
  expect(onRestart).toHaveBeenCalled();
});
