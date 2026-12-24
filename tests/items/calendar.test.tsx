import { fireEvent, render, screen, within } from "@testing-library/react";
import { expect, it, vi } from "vitest";
import { Calendar } from "../../src/components/calendar";

const events = [
  { id: "a", title: "Standup", start: "2026-01-30T09:00", end: "2026-01-30T09:15" },
  { id: "a", title: "Twice", start: "2026-01-30T09:00", end: "2026-01-30T09:15" },
  { id: "b", title: "Critique", start: "2026-01-30T14:00", end: "2026-01-30T15:00", people: [{ name: "Lena Brooks" }], link: { href: "https://e.com" } },
  { id: "c", title: "Broken", start: "soon", end: "later" },
];
it("steps by week and month, and returns to today", () => {
  const onDateChange = vi.fn();
  render(<Calendar events={events} today="2026-01-31" onDateChange={onDateChange} />);
  expect(screen.getByRole("heading", { level: 2 }).textContent).toBe("Jan 26 – Feb 1, 2026");
  expect(screen.queryByText("Twice")).toBeNull();
  expect((screen.getByRole("button", { name: "Today" }) as HTMLButtonElement).disabled).toBe(true);
  fireEvent.click(screen.getByRole("radio", { name: "Month" }));
  fireEvent.click(screen.getByRole("button", { name: "Next month" }));
  expect(onDateChange).toHaveBeenLastCalledWith("2026-02-28");
  fireEvent.click(screen.getByRole("button", { name: "Today" }));
  expect(onDateChange).toHaveBeenLastCalledWith("2026-01-31");
});
it("opens a day from the month, moves with arrows and shows the picked meeting", () => {
  render(<Calendar events={events} today="2026-01-31" view={undefined} />);
  fireEvent.click(screen.getByRole("radio", { name: "Month" }));
  const day = screen.getByRole("button", { name: "January 31, 2026, no meetings" });
  day.focus();
  fireEvent.keyDown(day, { key: "ArrowLeft" });
  expect(document.activeElement!.getAttribute("aria-label")).toBe("January 30, 2026, 2 meetings");
  fireEvent.click(document.activeElement!);
  fireEvent.click(screen.getByRole("button", { name: "Critique" }));
  const side = within(screen.getByRole("complementary"));
  expect(side.getByText("Lena Brooks")).toBeTruthy();
  expect(side.getByRole("link", { name: "Join" }).getAttribute("href")).toBe("https://e.com");
});
