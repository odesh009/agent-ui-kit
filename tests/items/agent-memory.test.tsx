import { act, fireEvent, render, screen } from "@testing-library/react";
import { expect, it, vi } from "vitest";
import { AgentMemoryScreen, type AgentMemoryItem } from "../../src/screens/agent-memory";

vi.setConfig({ testTimeout: 30_000 });
const memories: AgentMemoryItem[] = [
  { id: "a", text: "Alpha", source: { kind: "told", at: 1000 }, uses: 2, usedAt: 5000 }, { id: "b", text: "Beta", project: "North", source: { kind: "file", at: 1000, file: "x.md" } }, { id: "c", text: "Gamma", review: true, source: { kind: "thread", at: 1000 } },
];

it("moves through the tree, forgets with Undo and lights up a recalled memory", () => {
  vi.useFakeTimers();
  const forget = vi.fn(), restore = vi.fn(), create = vi.fn();
  const props = { onForget: forget, onRestore: restore, onCreate: create, defaultSelected: "a" };
  const { container, rerender } = render(<AgentMemoryScreen memories={memories} {...props} />);
  const item = (name: string) => container.querySelector<HTMLElement>(`[role="treeitem"][aria-label^="${name}"]`);
  const focused = () => document.activeElement?.getAttribute("aria-label");
  item("Alpha")!.focus();
  fireEvent.keyDown(item("Alpha")!, { key: "ArrowDown" });
  expect(focused()).toBe("North, 1");
  fireEvent.keyDown(item("North")!, { key: "ArrowLeft" });
  expect(item("Beta")).toBeNull();
  fireEvent.keyDown(item("North")!, { key: "ArrowRight" });
  fireEvent.keyDown(item("North")!, { key: "ArrowRight" });
  expect(focused()).toContain("Beta");
  fireEvent.keyDown(item("Beta")!, { key: "Delete" });
  act(() => { vi.advanceTimersByTime(400); });
  expect(forget).toHaveBeenCalledWith("b");
  expect(item("Beta")).toBeNull();
  fireEvent.click(screen.getByText("Undo"));
  expect(restore).toHaveBeenCalledWith(memories[1], 1);
  expect(item("Beta")).toBeTruthy();
  rerender(<AgentMemoryScreen memories={memories.map((m) => (m.id === "a" ? { ...m, uses: 3, usedAt: 9000 } : m))} {...props} />);
  expect(item("Alpha")!.dataset.lit).toBeTruthy();
  expect(item("Beta")!.dataset.lit).toBeUndefined();
  vi.useRealTimers();
});
