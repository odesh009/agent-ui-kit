import { fireEvent, render, screen } from "@testing-library/react";
import { expect, it, vi } from "vitest";
import { AgentMetroMap } from "../../src/components/agent-metro-map";

const stations = [{ id: "a", label: "Brief", col: 0, row: 0 }, { id: "b", label: "Review", col: 1, row: 1 }, { id: "c", label: "Live", col: 2, row: 0, status: "waiting" as const }, { id: "x", label: "Nowhere", col: NaN, row: 0 }];
const lines = [{ id: "p", name: "Planner", stations: ["a", "gone", "b", "c"], at: "b" }, { id: "q", name: "Coder", model: "Codex", stations: ["b", "c"], status: "idle" as const }];
it("names stations and lines with their state and approves a waiting one", () => {
  const onApprove = vi.fn(), onSelect = vi.fn();
  render(<AgentMetroMap stations={stations} lines={lines} onApprove={onApprove} onSelect={onSelect} />);
  expect(screen.getByRole("button", { name: "Review, interchange, Planner and Coder lines, a train is here" })).toBeTruthy();
  expect(screen.getByRole("button", { name: "Planner line, at Review, 2 of 3 stations" })).toBeTruthy();
  expect(screen.getByRole("button", { name: "Coder line, Codex, not started, 0 of 2 stations" })).toBeTruthy();
  expect(screen.queryByText("Nowhere")).toBeNull();
  fireEvent.click(screen.getByRole("button", { name: /^Live, / }));
  fireEvent.click(screen.getByText("Approve"));
  expect(onApprove).toHaveBeenCalledWith(stations[2]);
  expect(onSelect).toHaveBeenLastCalledWith(null);
});
