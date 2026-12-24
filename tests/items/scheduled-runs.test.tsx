import { fireEvent, render, screen } from "@testing-library/react";
import { expect, it, vi } from "vitest";
import { ScheduledRuns, planWeek, type ScheduledTask } from "../../src/components/scheduled-runs";

const short = (tasks: ScheduledTask[], more = {}) => planWeek(tasks, { days: 2, sessions: 2, ...more }).map((p) => `${p.task.id}${p.part}/${p.parts} ${p.day}.${p.session} ${p.usage}`);

it("splits big tasks, keeps small ones whole and leaves no tiny piece", () => {
  expect(short([{ id: "booked", title: "", usage: 40, at: { day: 0, session: 0 } }, { id: "big", title: "", usage: 140 }, { id: "small", title: "", usage: 30 }, { id: "none", title: "", usage: NaN }]))
    .toEqual(["booked1/1 0.0 40", "big1/2 0.0 60", "big2/2 0.1 80", "small1/1 1.0 30"]);
  expect(short([{ id: "a", title: "", usage: 105 }])).toEqual(["a1/2 0.0 90", "a2/2 0.1 15"]);
  expect(short([{ id: "a", title: "", usage: 500 }])).toEqual([]);
  expect(short([{ id: "a", title: "", usage: 50 }], { now: { day: 1, session: 1 } })).toEqual(["a1/1 1.1 50"]);
});

it("picks up, aims and drops with the keyboard", () => {
  const onPlace = vi.fn(), onMove = vi.fn();
  const task = { id: "t", title: "Report", usage: 40 };
  render(<ScheduledRuns tasks={[task]} defaultMode="manual" now={{ day: 0, session: 1 }} onPlace={onPlace} onMove={onMove} />);
  const card = screen.getByRole("button", { name: /^Report/ });
  card.focus();
  fireEvent.keyDown(card, { key: " " });
  fireEvent.keyDown(card, { key: "ArrowRight" });
  expect(screen.getByRole("status").textContent).toBe("Tue 12:00: 100 of 100 free");
  fireEvent.keyDown(card, { key: " " });
  expect(onPlace).toHaveBeenCalledWith(task, [{ task, day: 1, session: 1, usage: 40, part: 1, parts: 1 }]);
  const moved = document.activeElement!;
  expect(moved.getAttribute("aria-label")).toMatch(/Tue 12:00/);
  fireEvent.keyDown(moved, { key: " " });
  fireEvent.keyDown(moved, { key: "ArrowLeft" });
  fireEvent.keyDown(moved, { key: "ArrowUp" });
  fireEvent.keyDown(moved, { key: " " });
  expect(screen.getByRole("status").textContent).toBe("Can't drop on Mon 07:00: already over");
  fireEvent.keyDown(moved, { key: "ArrowDown" });
  fireEvent.keyDown(moved, { key: " " });
  expect(onMove.mock.calls[0][1]).toEqual({ day: 0, session: 1 });
});
