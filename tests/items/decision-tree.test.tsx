import { act, fireEvent, render, screen } from "@testing-library/react";
import { expect, it, vi } from "vitest";
import { DecisionTree } from "../../src/components/decision-tree";

const decisions = [{ id: "1", question: "Q1?", agent: "A", options: [{ label: "One" }, { label: "Two", next: { question: "How?", options: [{ label: "Fast" }, { label: "Slow" }] } }] }, { id: "2", question: "Q2?", agent: "A", options: [{ label: "X" }, { label: "Y" }] }];
it("picks a branch and its follow-up by number, then moves on", async () => {
  vi.useFakeTimers();
  const onChoose = vi.fn();
  render(<DecisionTree decisions={decisions} onChoose={onChoose} />);
  const root = screen.getByRole("group", { name: "Decisions" });
  fireEvent.keyDown(root, { key: "2" });
  expect(onChoose).not.toHaveBeenCalled();
  await act(async () => { fireEvent.keyDown(root, { key: "1" }); });
  expect(onChoose.mock.calls[0][1]).toMatchObject({ index: 1, then: { index: 0, option: { label: "Fast" } } });
  act(() => { vi.advanceTimersByTime(2000); });
  expect(screen.getByText("Q2?")).toBeTruthy();
  vi.useRealTimers();
});
it("sends an own instruction and shows the answer", async () => {
  const onChoose = vi.fn(async () => "On it");
  render(<DecisionTree decisions={decisions} onChoose={onChoose} />);
  fireEvent.keyDown(screen.getByRole("group", { name: "Decisions" }), { key: "3" });
  const field = screen.getByLabelText("Your own instruction");
  fireEvent.change(field, { target: { value: "Wait" } });
  await act(async () => { fireEvent.keyDown(field, { key: "Enter" }); });
  expect(onChoose).toHaveBeenCalledWith(decisions[0], { other: "Wait" });
  expect(screen.getAllByText("On it").length).toBeGreaterThan(0);
});
