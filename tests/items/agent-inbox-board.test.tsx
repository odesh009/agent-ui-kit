import { act, fireEvent, render, screen } from "@testing-library/react";
import { expect, it, vi } from "vitest";
import { AgentInboxBoardScreen } from "../../src/screens/agent-inbox-board";

vi.setConfig({ testTimeout: 30_000 });

it("shows a decision in place first, then moves the card; starts a new task", () => {
  HTMLDialogElement.prototype.showModal ??= function (this: HTMLDialogElement) { this.open = true; };
  HTMLDialogElement.prototype.close ??= function (this: HTMLDialogElement) { this.open = false; };
  vi.useFakeTimers();
  const approve = vi.fn(), create = vi.fn();
  const { container } = render(<AgentInboxBoardScreen onApprove={approve} onCreate={create} />);
  const cards = (column: string) => [...container.querySelectorAll(`section[aria-label="${column}"] button`)].map((b) => b.getAttribute("aria-label")!);
  fireEvent.click(screen.getByText("Approve"));
  expect(approve).toHaveBeenCalledWith(expect.objectContaining({ id: "migrate" }));
  expect(cards("Needs you")[0]).toContain("Running");
  act(() => { vi.advanceTimersByTime(800); });
  expect(cards("Needs you")).toHaveLength(1);
  expect(cards("Running")).toHaveLength(4);
  fireEvent.click(container.querySelector('button[aria-label="New task"]')!);
  const field = screen.getByLabelText("What should it do?");
  fireEvent.change(field, { target: { value: "Count the stars\nAll of them" } });
  fireEvent.keyDown(field, { key: "Enter", ctrlKey: true });
  expect(create).toHaveBeenCalledWith(expect.objectContaining({ title: "Count the stars", description: "All of them", agent: "builder", status: "running" }));
  expect(cards("Running")[0]).toContain("Count the stars");
  vi.useRealTimers();
});
