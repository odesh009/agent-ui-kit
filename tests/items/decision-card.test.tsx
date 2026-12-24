import { act, fireEvent, render, screen } from "@testing-library/react";
import { expect, it, vi } from "vitest";
import { DecisionCard } from "../../src/components/decision-card";

const options = [{ id: "a", title: "A" }, { id: "b", title: "B", recommended: true }];
it("answers with number keys, keeps the focus and takes own words", () => {
  const onDecide = vi.fn();
  render(<DecisionCard onDecide={onDecide} decisions={[{ id: "1", question: "One?", options }, { id: "2", question: "Two?", options }]} />);
  const b = screen.getByRole("option", { selected: true });
  expect(b.textContent).toContain("B");
  act(() => b.focus());
  fireEvent.keyDown(b, { key: "1" });
  expect(onDecide).toHaveBeenLastCalledWith("1", { option: "a" });
  expect(screen.getByText("Two?")).toBeTruthy();
  expect(document.activeElement?.getAttribute("role")).toBe("option");
  fireEvent.keyDown(document.activeElement!, { key: "3" });
  const field = screen.getByRole("textbox");
  expect(document.activeElement).toBe(field);
  fireEvent.change(field, { target: { value: " neither " } });
  fireEvent.keyDown(field, { key: "Enter" });
  expect(onDecide).toHaveBeenLastCalledWith("2", { text: "neither" });
});
it("Escape folds it", () => {
  const onLater = vi.fn();
  render(<DecisionCard onLater={onLater} decisions={[{ id: "1", question: "One?", kind: "approval" }]} />);
  fireEvent.keyDown(screen.getAllByRole("option")[0], { key: "Escape" });
  expect(onLater).toHaveBeenCalledWith("1");
  expect(screen.getAllByText("1 decision waiting").length).toBeGreaterThan(0);
});
