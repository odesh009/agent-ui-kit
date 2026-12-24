import { fireEvent, render, screen } from "@testing-library/react";
import { expect, it, vi } from "vitest";
import { AgentSwimlaneCard } from "../../src/components/agent-swimlane-card";

const agents = [{ id: "o", name: "Lead" }, { id: "b", name: "Builder" }];
const steps = [{ id: "1", agent: "o", label: "Plan", start: 0, end: 10 }, { id: "2", agent: "b", label: "Build", start: 10, end: 20, from: "1" }];

it("sums up the run in the folded card's name and opens into the lanes", () => {
  const onOpenChange = vi.fn();
  render(<AgentSwimlaneCard title="Pricing" agents={agents} steps={steps} time={15} priority="high" onOpenChange={onOpenChange} />);
  const toggle = screen.getByRole("button", { name: "Pricing, 75% done, Builder: Build, runtime 15 s, high priority. Show the lanes" });
  fireEvent.click(toggle);
  expect(onOpenChange).toHaveBeenLastCalledWith(true);
  expect(screen.getByText("Builder: Build, in progress, handed over by Lead")).toBeTruthy();
  fireEvent.keyDown(screen.getByRole("button", { name: "Builder" }), { key: "Escape" });
  expect(onOpenChange).toHaveBeenLastCalledWith(false);
  expect(document.activeElement).toBe(toggle);
});
