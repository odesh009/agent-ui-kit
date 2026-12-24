import { act, fireEvent, render, screen, within } from "@testing-library/react";
import { afterEach, beforeEach, expect, it, vi } from "vitest";
import { AgentHqScreen } from "../../src/screens/agent-hq";

vi.setConfig({ testTimeout: 30_000 });
// jsdom has no show and close
beforeEach(() => {
  vi.useFakeTimers();
  Object.assign(HTMLDialogElement.prototype, { show(this: HTMLDialogElement) { this.setAttribute("open", ""); }, close(this: HTMLDialogElement) { this.removeAttribute("open"); } });
});
afterEach(() => { vi.useRealTimers(); });

it("opens what waits, takes the answer and clears it from the board", () => {
  const decide = vi.fn();
  render(<AgentHqScreen live={false} onDecide={decide} />);
  fireEvent.click(screen.getByRole("button", { name: "Review billing-api" }));
  const box = screen.getByRole("dialog");
  expect(box.textContent).toContain("Claude Code waits for your answer");
  fireEvent.click(within(box).getByText("Approve"));
  expect(decide).toHaveBeenCalledWith({ project: expect.objectContaining({ id: "billing" }), agent: expect.objectContaining({ id: "claude" }), approved: true });
  expect(screen.queryByRole("button", { name: "Review billing-api" })).toBeNull();
});

it("keeps the sample arriving, and opens an update and its agent", () => {
  render(<AgentHqScreen />);
  const list = () => within(screen.getByRole("region", { name: "Updates" })).getAllByRole("button");
  const before = list().length;
  act(() => { vi.advanceTimersByTime(4300); });
  expect(list()).toHaveLength(before + 1);
  expect(list()[0].textContent).toContain("Moved the tokens to one file");
  fireEvent.click(list()[0]);
  const box = screen.getByRole("dialog");
  fireEvent.click(within(box).getByRole("button", { name: "Codex" }));
  expect(box.textContent).toContain("Fixes bugs from the queue");
});

it("draws your own updates, with ids it does not know", () => {
  render(<AgentHqScreen agents={[{ id: "a", name: "Ada" }]} projects={[{ id: "p", name: "Site" }]} updates={[{ id: "1", agent: "x", project: "y", text: "Lost", at: "nonsense" }, { id: "1", agent: "a", project: "p", text: "Found", at: Date.now() }]} />);
  expect(screen.getByRole("button", { name: /Removed agent in Removed project: Lost/ })).toBeTruthy();
});
