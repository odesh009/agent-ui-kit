import { act, fireEvent, render, screen } from "@testing-library/react";
import { expect, it, vi } from "vitest";
import { AgentRecap, type RecapEvent } from "../../src/components/agent-recap";

const events: RecapEvent[] = [
  { id: "r", kind: "needs", at: 2000, title: "Refund $240", doneLabel: "Approved" }, { id: "s", kind: "failed", at: 3000, title: "Sync" }, { id: "x", kind: "done", at: "never", title: "No time" },
  ...[1, 2, 3, 4].map((n): RecapEvent => ({ id: `d${n}`, kind: "done", at: n * 1000, title: `Task ${n}` })),
];
const tick = () => act(async () => { await new Promise((r) => setTimeout(r, 5)); });
it("acts, moves the focus to Undo and takes it back", async () => {
  const onAction = vi.fn(async () => {}), onUndo = vi.fn();
  render(<AgentRecap events={events} since={0} until={100_000} replay={0} onAction={onAction} onUndo={onUndo} />);
  fireEvent.click(screen.getByRole("button", { name: "Approve: Refund $240" }));
  expect(screen.getByText("Working")).toBeTruthy();
  await tick();
  expect(screen.getByRole("status").textContent).toBe("Approved: Refund $240");
  const undo = screen.getByRole("button", { name: "Undo: Refund $240" });
  expect(document.activeElement).toBe(undo);
  fireEvent.click(undo);
  await tick();
  expect(onUndo).toHaveBeenCalledWith(events[0]);
  expect(document.activeElement).toBe(screen.getByRole("button", { name: "Approve: Refund $240" }));
});
it("puts a card back when its action fails, and counts beyond the limit", async () => {
  render(<AgentRecap events={events} since={0} until={100_000} replay={0} onAction={() => Promise.reject(new Error("no"))} />);
  expect(screen.getByText("1 more")).toBeTruthy();
  expect(screen.queryByText("No time")).toBeNull();
  fireEvent.click(screen.getByRole("button", { name: "Retry: Sync" }));
  await tick();
  expect(screen.getByRole("button", { name: "Retry: Sync" })).toBeTruthy();
});
