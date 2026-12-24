import { fireEvent, render, screen } from "@testing-library/react";
import { expect, it, vi } from "vitest";
import { AgentIsland } from "../../src/components/agent-island";

const steps = [{ id: "a", label: "Reading a.ts" }, { id: "b", label: "Running tests" }];
it("opens, pauses and closes with Escape back on the pill", () => {
  const onPauseChange = vi.fn(), onOpenChange = vi.fn();
  render(<AgentIsland agent={{ name: "Lumen" }} steps={steps} elapsed={42} onPauseChange={onPauseChange} onOpenChange={onOpenChange} />);
  const pill = screen.getByRole("button", { name: "Agent Lumen: Running tests. Show details" });
  fireEvent.click(pill);
  fireEvent.click(screen.getByText("Pause"));
  expect(onPauseChange).toHaveBeenCalledWith(true);
  expect(screen.queryByText("Stop")).toBeNull();
  fireEvent.keyDown(screen.getByText("Pause"), { key: "Escape" });
  expect(onOpenChange.mock.calls).toEqual([[true], [false]]);
  expect(document.activeElement).toBe(pill);
});
