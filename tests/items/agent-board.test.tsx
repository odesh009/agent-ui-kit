import { act, fireEvent, render, screen } from "@testing-library/react";
import { expect, it, vi } from "vitest";
import { AgentBoard } from "../../src/components/agent-board";

const props = { agents: [{ id: "a", name: "Codex" }], projects: [{ id: "p", name: "billing", needs: { text: "Sign off" } }], outputs: [{ id: "o", name: "Pull requests" }] };
const one = { id: "1", agent: "a", project: "p", text: "Opened a PR", output: "o", ref: "#1" };
it("names cards, counts updates, reviews and opens", () => {
  const onReview = vi.fn(), onOpen = vi.fn();
  render(<AgentBoard {...props} updates={[one, { ...one, id: "2", ref: "#2" }]} onReview={onReview} onOpen={onOpen} />);
  fireEvent.click(screen.getByRole("button", { name: "Pull requests: 2, latest #2" }));
  expect(onOpen).toHaveBeenCalledWith({ kind: "output", id: "o" });
  expect(screen.getByRole("button", { name: "billing, needs you: Sign off" })).toBeTruthy();
  fireEvent.click(screen.getByRole("button", { name: "Review billing" }));
  expect(onReview).toHaveBeenCalledWith(props.projects[0]);
});
it("lands a new update after its spark and announces it", () => {
  vi.useFakeTimers();
  const { rerender } = render(<AgentBoard {...props} updates={[one]} />);
  rerender(<AgentBoard {...props} updates={[one, { ...one, id: "2", ref: "#2" }]} />);
  expect(screen.getByRole("status").textContent).toBe("Codex: Opened a PR in billing");
  act(() => { vi.advanceTimersByTime(2000); });
  expect(screen.getByLabelText("Pull requests: 2, latest #2")).toBeTruthy();
  vi.useRealTimers();
});
