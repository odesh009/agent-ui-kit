import { fireEvent, render, screen } from "@testing-library/react";
import { expect, it, vi } from "vitest";
import { AgentLoop, type LoopStep } from "../../src/components/agent-loop";

const steps: LoopStep[] = [{ id: "plan", label: "Plan", status: "done" }, { id: "build", label: "Build", status: "running", time: 12000, tokens: 4800 }, { id: "qa", label: "QA", status: "queued", time: NaN }];
const loops = [{ from: "qa", to: "build", label: "checks failed", count: 2, reasons: ["Off by one"] }, { from: "plan", to: "qa", count: 3 }, { from: "qa", to: "gone", count: 1 }];
it("counts the rounds, leaves impossible loops out and opens the reasons", () => {
  const onSelect = vi.fn();
  render(<AgentLoop steps={steps} loops={loops} onSelect={onSelect} />);
  expect(screen.getByText("Round 3")).toBeTruthy();
  expect(screen.getAllByRole("button", { name: /back to/ })).toHaveLength(1);
  fireEvent.click(screen.getByRole("button", { name: "checks failed: QA back to Build, 2 times" }));
  expect(onSelect).toHaveBeenLastCalledWith({ loop: loops[0] });
  expect(screen.getByText("Off by one")).toBeTruthy();
});
it("walks the steps with arrows", () => {
  render(<AgentLoop steps={steps} loops={loops} />);
  const build = screen.getByRole("button", { name: "Build, step 2 of 3, Running, 12s, 4.8K tokens, ran 3 times" });
  build.focus();
  fireEvent.keyDown(build, { key: "ArrowRight" });
  expect(document.activeElement?.getAttribute("aria-label")).toMatch(/^QA, step 3/);
});
