import { act, fireEvent, render, screen } from "@testing-library/react";
import { afterEach, beforeEach, expect, it, vi } from "vitest";
import { InboxScreen } from "../../src/screens/inbox";

vi.setConfig({ testTimeout: 30_000 });
beforeEach(() => { vi.useFakeTimers(); });
afterEach(() => { vi.useRealTimers(); });
const press = (key: string, on: Element = document.body) => fireEvent.keyDown(on, { key });

it("answers from the keyboard, one after another", () => {
  const decide = vi.fn();
  const { container } = render(<InboxScreen onDecide={decide} />);
  const title = () => container.querySelector("article h2, .ax-inbox-all h2")?.textContent;
  const wait = () => act(() => { vi.advanceTimersByTime(1300); });
  press("2");
  press("Enter");
  expect(decide).toHaveBeenLastCalledWith("queue", { option: "redis" });
  expect(document.activeElement?.tagName).toBe("H2");
  wait();
  expect(title()).toBe("Which header fits the pricing page?");
  expect(document.activeElement?.textContent).toBe(title());
  press("j");
  expect(title()).toContain("Refund $312.00");
  press("Enter");
  expect(decide).toHaveBeenLastCalledWith("refund", "approve");
  wait();
  expect(title()).toContain("release note");
  fireEvent.click(screen.getByText("Formal"));
  press("Enter", screen.getByLabelText("Type your answer"));
  expect(decide).toHaveBeenLastCalledWith("tone", { text: "Formal" });
  wait();
  press("Enter");
  expect(decide).toHaveBeenLastCalledWith("header", { option: "a" });
  wait();
  expect(title()).toBe("You're all caught up");
});

it("moves an item to the end with Later, and reopens a done one", () => {
  const later = vi.fn(), reopen = vi.fn();
  const { container } = render(<InboxScreen onLater={later} onReopen={reopen} />);
  const rows = () => [...container.querySelectorAll('[role="option"] b')].map((b) => b.textContent);
  press("l");
  expect(later).toHaveBeenCalledWith("queue");
  expect(rows()[3]).toBe("Which queue should the new import use?");
  fireEvent.click(screen.getByText("Done"));
  fireEvent.click(screen.getByText("Reopen"));
  expect(reopen).toHaveBeenCalledWith("d1");
  fireEvent.click(screen.getByText("Open"));
  expect(rows()[0]).toContain("old export button");
});
