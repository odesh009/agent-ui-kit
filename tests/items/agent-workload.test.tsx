import { fireEvent, render } from "@testing-library/react";
import { expect, it, vi } from "vitest";
import { AgentWorkloadScreen } from "../../src/screens/agent-workload";

vi.setConfig({ testTimeout: 30_000 });

it("reads the map by key and opens an agent", () => {
  const now = new Date(2026, 10, 19, 10, 40).getTime(), onSelect = vi.fn();
  const agents = [{ id: "a", name: "Triage", limit: 4, load: [0, 0, 0, 0, 0, 0, 0, 0, 0.5, 1, 1], runs: [3, 4], waits: [NaN, 20] }];
  const { container } = render(<AgentWorkloadScreen agents={agents} now={now} runsYesterday={14} onSelect={onSelect} />);
  const map = container.querySelector<HTMLElement>(".ax-agent-workload-grid")!;
  fireEvent.keyDown(map, { key: "ArrowLeft" });
  expect(container.querySelector(".ax-agent-workload-tip")!.textContent).toBe("Triage 100%, at its limit10:30 to 11:00");
  expect(container.querySelector(".ax-agent-workload-stats")!.textContent).toContain("↓50% on yesterday");
  fireEvent.click(container.querySelector(".ax-agent-workload-row")!);
  expect(onSelect).toHaveBeenCalledWith("a");
  expect(container.querySelector(".ax-agent-workload-full")!.textContent).toBe("09:00 to now2 h");
});
