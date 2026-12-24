import { fireEvent, render, screen } from "@testing-library/react";
import { expect, it, vi } from "vitest";
import { AgentRoadmap, type RoadmapLane } from "../../src/components/agent-roadmap";

const agent = { id: "m", name: "Migrator" };
const lanes: RoadmapLane[] = [
  { id: "a", name: "Node 22", agent, start: "2026-03-02", target: "2026-05-15", projected: "2026-06-26", progress: 0.78 }, { id: "b", name: "Docs", agent, start: "2026-04-01", target: "2026-05-20", progress: NaN, needs: { text: "Pick a tone", action: "Choose" }, after: ["a", "gone"] },
  { id: "c", name: "Broken", agent, start: "soon", target: "2026-05-20", progress: 0 }, { id: "d", name: "Late", agent, start: "2026-03-01", target: "2026-05-01", progress: 0.5 },
];
it("works out the health, and an open card follows the arrows", () => {
  const onAction = vi.fn();
  render(<AgentRoadmap lanes={lanes} today="2026-05-11" onAction={onAction} />);
  const node = screen.getByRole("button", { name: "Node 22, Off track, 78% done, Migrator, target May 15, 6 weeks late" });
  expect(screen.getByRole("button", { name: "Late, Off track, 50% done, Migrator, target May 1" })).toBeTruthy();
  expect(screen.queryByText("Broken")).toBeNull();
  fireEvent.click(node);
  fireEvent.keyDown(node, { key: "ArrowDown" });
  expect(document.activeElement?.getAttribute("aria-label")).toBe("Docs, Needs you, 0% done, Migrator, target May 20");
  fireEvent.click(screen.getByText("Choose"));
  expect(onAction).toHaveBeenCalledWith(lanes[1]);
});
