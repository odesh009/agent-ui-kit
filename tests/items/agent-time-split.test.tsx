import { render, screen } from "@testing-library/react";
import { expect, it } from "vitest";
import { AgentTimeSplit } from "../../src/components/agent-time-split";

const min = 60_000;
it("gives every part a tick, adds the shares up and joins small parts", () => {
  const slices = [["Work", 600], ["Tools", 300], ["Wait", 90], ["Sync", 5], ["Sleep", 1], ["Bad", NaN], ["Minus", -4]].map(([label, m]) => ({ id: `${label}`, label: `${label}`, ms: (m as number) * min }));
  const { container } = render(<AgentTimeSplit slices={slices} ticks={20} />);
  expect(screen.getAllByRole("listitem").map((li) => li.getAttribute("aria-label"))).toEqual(["Work: 10h 0m, 60%", "Tools: 5h 0m, 30%", "Wait: 1h 30m, 9%", "Other (4): 6m 0s, <1%"]);
  expect(container.querySelectorAll(".ax-agent-time-split__strip > i")).toHaveLength(20);
});
it("reads long totals in days", () => {
  render(<AgentTimeSplit slices={[{ id: "a", label: "Work", ms: 108 * 60 * min }]} />);
  expect(screen.getByRole("listitem").getAttribute("aria-label")).toBe("Work: 4d 12h, 100%");
});
