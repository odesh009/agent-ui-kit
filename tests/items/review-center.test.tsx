import { fireEvent, render, screen } from "@testing-library/react";
import { expect, it, vi } from "vitest";
import { ReviewCenter, type ReviewItem } from "../../src/components/review-center";

const item = (id: string, risk: ReviewItem["risk"], more: Partial<ReviewItem> = {}): ReviewItem => ({ id, title: id, agent: "Agent", type: "Refund", risk, confidence: 0.9, createdAt: 0, ...more });
const items = [item("Low", "low"), item("High", "high", { body: "Hello", fields: [{ label: "Amount", value: [{ text: "$5", note: "Check" }] }] })];
const press = (key: string, more = {}) => fireEvent.keyDown(document.activeElement!, { key, ...more });

it("sorts by risk, decides on single keys and undoes", () => {
  const onDecide = vi.fn(), onUndo = vi.fn();
  render(<ReviewCenter items={items} onDecide={onDecide} onUndo={onUndo} now={60_000} reviewed={3} />);
  expect(screen.getByRole("heading", { level: 3 }).textContent).toBe("High");
  screen.getByRole("region").focus();
  press("r"); press("2");
  expect(onDecide).toHaveBeenLastCalledWith(items[1], { decision: "rejected", reason: "Tone" });
  expect(screen.getByRole("heading", { level: 3 }).textContent).toBe("Low");
  expect(screen.getByText("4 of 5")).toBeTruthy();
  press("z");
  expect(onUndo).toHaveBeenCalledWith(items[1], { decision: "rejected", reason: "Tone" });
  expect(screen.getByRole("heading", { level: 3 }).textContent).toBe("High");
});

it("sends only what was edited", () => {
  const onDecide = vi.fn();
  render(<ReviewCenter items={items} onDecide={onDecide} now={60_000} />);
  screen.getByRole("region").focus();
  press("e");
  fireEvent.change(screen.getByRole("textbox", { name: "Amount" }), { target: { value: "$4" } });
  fireEvent.keyDown(screen.getByRole("textbox", { name: "Proposal" }), { key: "a" });
  expect(onDecide).not.toHaveBeenCalled();
  fireEvent.keyDown(screen.getByRole("textbox", { name: "Proposal" }), { key: "Enter", metaKey: true });
  expect(onDecide).toHaveBeenCalledWith(items[1], { decision: "approved", fields: { Amount: "$4" } });
});
