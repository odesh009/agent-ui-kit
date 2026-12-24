import { fireEvent, render, screen } from "@testing-library/react";
import { expect, it, vi } from "vitest";
import { AgentOpsSidebar } from "../../src/blocks/agent-ops-sidebar";

const agents = [{ id: "a", name: "Alpha", on: true, runs: NaN }, { id: "a", name: "Double" }, { id: "b", name: "Beta", on: false }];
it("skips duplicate agents and reports the switch and the pick", () => {
  const onToggle = vi.fn(), onSelect = vi.fn();
  render(<AgentOpsSidebar workspace={{ name: "W" }} agents={agents} onToggleAgent={onToggle} onSelect={onSelect} />);
  expect(screen.queryByText("Double")).toBeNull();
  fireEvent.click(screen.getByRole("switch", { name: "Beta" }));
  expect(onToggle).toHaveBeenCalledWith("b", true);
  fireEvent.click(screen.getByRole("button", { name: /^Alpha, Idle, 0 runs/ }));
  expect(onSelect).toHaveBeenCalledWith("a");
});
it("steps through the hours and folds", () => {
  render(<AgentOpsSidebar workspace={{ name: "W" }} activity={{ hours: [3, NaN, 5], retries: [0] }} />);
  const chart = screen.getByRole("img", { name: /8 runs.*1 hour with retries/ });
  fireEvent.keyDown(chart, { key: "End" });
  expect(screen.getByRole("status").textContent).toBe("This hour: 5 runs");
  fireEvent.keyDown(chart, { key: "Home" });
  expect(screen.getByRole("status").textContent).toMatch(/3 runs with retries/);
  fireEvent.keyDown(chart, { key: "Escape" });
  expect(screen.getByRole("status").textContent).toBe("");
  fireEvent.click(screen.getByRole("button", { name: "Fold the sidebar" }));
  expect(screen.getByRole("complementary").hasAttribute("data-collapsed")).toBe(true);
});
