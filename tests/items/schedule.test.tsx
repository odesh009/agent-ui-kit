import { fireEvent, render, screen, within } from "@testing-library/react";
import { expect, it, vi } from "vitest";
import { ScheduleScreen, type ScheduleEvent } from "../../src/screens/schedule";

vi.setConfig({ testTimeout: 30_000 });
const events: ScheduleEvent[] = [
  { id: "a", title: "Over", start: "2026-03-04T08:00", end: "2026-03-04T08:30" }, { id: "b", title: "Review", start: "2026-03-04T10:00", end: "2026-03-04T11:00", tone: "red", people: [{ name: "Ada", reply: "maybe" }], link: { href: "javascript:alert(1)" }, agenda: ["Numbers"] },
  { id: "c", title: "Lunch", start: "2026-03-05T12:00", end: "2026-03-05T13:00" },
];

it("shows what is next from now on, and opens a meeting with its people", () => {
  HTMLDialogElement.prototype.showModal ??= function (this: HTMLDialogElement) { this.open = true; };
  HTMLDialogElement.prototype.close ??= function (this: HTMLDialogElement) { this.open = false; };
  render(<ScheduleScreen events={events} today="2026-03-04" now={9 * 60 + 35} />);
  const next = screen.getByRole("region", { name: "Up next" });
  expect(within(next).getAllByRole("button").map((b) => b.getAttribute("aria-label"))).toEqual(["Review, 10 AM – 11 AM, In 25 min", "Lunch, 12 PM – 1 PM, Tomorrow"]);
  expect(within(next).queryByRole("link")).toBeNull();
  fireEvent.click(within(next).getByRole("button", { name: /^Review/ }));
  expect(screen.getByText("Numbers")).toBeTruthy();
  expect(screen.getByText("Maybe")).toBeTruthy();
});

it("jumps to a picked day and searches people", () => {
  render(<ScheduleScreen events={events} today="2026-03-04" now={0} />);
  fireEvent.click(screen.getByRole("button", { name: "Mar 2 – 8. Pick a day" }));
  fireEvent.click(screen.getByLabelText("Friday, March 20"));
  expect(screen.getByRole("button", { name: "Mar 16 – 22. Pick a day" })).toBeTruthy();
  fireEvent.change(screen.getByLabelText("Search meetings"), { target: { value: "ada" } });
  expect(screen.queryByRole("button", { name: /^Lunch/ })).toBeNull();
});
