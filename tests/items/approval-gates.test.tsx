import { useState } from "react";
import { fireEvent, render, screen } from "@testing-library/react";
import { expect, it, vi } from "vitest";
import { ApprovalGates, type ApprovalGate } from "../../src/components/approval-gates";

const gate = (id: string, more: Partial<ApprovalGate> = {}): ApprovalGate => ({ id, agent: "Coder", kind: "tool", action: `Do ${id}`, reason: "Why", status: "open", ...more });
const onDecide = vi.fn();
function Demo() {
  const [gates, set] = useState([gate("a", { input: "x = 1" }), gate("b"), gate("c")]);
  return <ApprovalGates gates={gates} onDecide={(id, status, value) => { onDecide(id, status, value); set((l) => l.map((g) => (g.id === id ? { ...g, status } : g))); }} />;
}
it("decides, edits and moves the focus on to the next card", () => {
  render(<Demo />);
  const button = (name: string) => screen.getAllByRole("button", { name }).find((b) => !b.closest("[inert]"))!;
  fireEvent.click(button("Edit"));
  const field = screen.getByRole("textbox");
  expect((field as HTMLTextAreaElement).value).toBe("x = 1");
  fireEvent.keyDown(field, { key: "Escape" });
  expect(document.activeElement).toBe(button("Edit"));
  fireEvent.click(button("Edit"));
  fireEvent.change(screen.getByRole("textbox"), { target: { value: "x = 2" } });
  fireEvent.keyDown(screen.getByRole("textbox"), { key: "Enter", metaKey: true });
  expect(onDecide).toHaveBeenLastCalledWith("a", "edited", "x = 2");
  expect(screen.getByRole("group", { name: "2 requests wait for you. On top: Do b" }).contains(document.activeElement)).toBe(true);
  fireEvent.keyDown(document.activeElement!, { key: "ArrowRight" });
  fireEvent.click(button("Reject"));
  expect(onDecide).toHaveBeenLastCalledWith("c", "rejected", undefined);
  expect(screen.getByRole("status").textContent).toBe("Stopped the run: Do c. 1 request left");
});
