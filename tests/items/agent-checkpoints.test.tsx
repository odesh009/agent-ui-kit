import { fireEvent, render, screen } from "@testing-library/react";
import { expect, it, vi } from "vitest";
import { AgentCheckpoints, type Checkpoint } from "../../src/components/agent-checkpoints";

const list: Checkpoint[] = [{ id: "a", title: "A" }, { id: "b", parent: "a", title: "B", status: "failed", cost: 0.4 }, { id: "c", parent: "a", title: "C", cost: 0.02 }];
it("branches attempts, names every row and rewinds from the keyboard", () => {
  const onRewind = vi.fn();
  render(<AgentCheckpoints checkpoints={list} onRewind={onRewind} />);
  const rows = screen.getAllByRole("button");
  expect(rows.map((r) => r.getAttribute("aria-label"))).toEqual(["A, attempt 1, done, press Enter to rewind", "B, attempt 1, failed, left behind, press Enter to rewind", "C, attempt 2, done, current"]);
  expect(rows[2].getAttribute("aria-current")).toBe("step");
  expect(rows.map((r) => r.tabIndex)).toEqual([-1, -1, 0]);
  rows[2].focus();
  fireEvent.keyDown(rows[2], { key: "Home" });
  expect(document.activeElement).toBe(rows[0]);
  fireEvent.click(rows[0], { detail: 0 });
  expect(onRewind).toHaveBeenCalledWith(list[0]);
  fireEvent.click(rows[1], { detail: 1 });
  expect(onRewind).toHaveBeenCalledTimes(1);
  expect(screen.getByText(/\$0\.42/)).toBeTruthy();
});
