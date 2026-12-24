import { act, fireEvent, render, screen } from "@testing-library/react";
import { expect, it, vi } from "vitest";
import { FeedbackMemory } from "../../src/components/feedback-memory";

it("keeps and forgets rules by itself, or leaves it to you", () => {
  vi.useFakeTimers();
  const feedback = [{ id: "1", text: "Shorter", rule: "a" }], rules = [{ id: "a", text: "Be short", state: "new" as const }, { id: "b", text: "Be kind", state: "new" as const }];
  const { rerender } = render(<FeedbackMemory feedback={feedback} rules={rules} />);
  fireEvent.click(screen.getByRole("button", { name: "Keep: Be kind" }));
  expect(screen.queryByRole("button", { name: "Keep: Be kind" })).toBeNull();
  fireEvent.click(screen.getByRole("button", { name: "Forget: Be short" }));
  act(() => { vi.advanceTimersByTime(400); });
  expect(screen.queryByText("Be short")).toBeNull();
  expect(screen.getByText("Not kept")).toBeTruthy();
  const onForget = vi.fn();
  rerender(<FeedbackMemory feedback={feedback} rules={[{ id: "c", text: "Be calm", state: "new" }]} onForget={onForget} />);
  fireEvent.click(screen.getByRole("button", { name: "Forget: Be calm" }));
  expect(onForget).toHaveBeenCalledWith("c");
  expect(screen.getByText("Be calm")).toBeTruthy();
  vi.useRealTimers();
});
