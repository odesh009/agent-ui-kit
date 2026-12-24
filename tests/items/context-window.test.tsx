import { act, fireEvent, render, screen } from "@testing-library/react";
import { afterEach, beforeEach, expect, it, vi } from "vitest";
import { ContextWindow, type ContextPart } from "../../src/components/context-window";

const parts: ContextPart[] = [{ id: "sys", label: "System", tokens: NaN, locked: true }, { id: "files", label: "Files", items: [{ id: "a", label: "a.ts", tokens: 10_000 }, { id: "b", label: "b.ts", tokens: 20_000 }] }, { id: "chat", label: "Chat", tokens: 60_000, compact: true }];
const pass = (ms: number) => act(async () => { await vi.advanceTimersByTimeAsync(ms); });
beforeEach(() => { vi.useFakeTimers(); });
afterEach(() => { vi.useRealTimers(); });

it("removes files and compacts on its own", async () => {
  render(<ContextWindow parts={parts} limit={100_000} />);
  expect(screen.getByText("90K of 100K tokens used")).toBeTruthy();
  expect(screen.getByRole("status").textContent).toBe("10K left");
  fireEvent.click(screen.getByRole("button", { name: "Files" }));
  fireEvent.click(screen.getByRole("button", { name: "Remove a.ts" }));
  expect(document.activeElement).toBe(screen.getByRole("button", { name: "Remove b.ts" }));
  await pass(300);
  expect(screen.getByText("80K of 100K tokens used")).toBeTruthy();
  fireEvent.click(screen.getByRole("button", { name: "Compact Chat" }));
  expect(screen.getByRole("status").textContent).toBe("Compacting…");
  await pass(1600);
  expect(screen.getByRole("status").textContent).toBe("Saved 48K tokens");
  await pass(2000);
  expect(screen.queryByRole("button", { name: /Compact/ })).toBeNull();
});
it("leaves the numbers to the parent when it listens", async () => {
  const onRemoveItem = vi.fn(), onCompact = vi.fn(() => Promise.reject(new Error("no")));
  render(<ContextWindow parts={parts} limit={100_000} onRemoveItem={onRemoveItem} onCompact={onCompact} />);
  fireEvent.click(screen.getByRole("button", { name: "Files" }));
  fireEvent.click(screen.getByRole("button", { name: "Remove b.ts" }));
  fireEvent.click(screen.getByRole("button", { name: "Compact Chat" }));
  await pass(300);
  expect(onRemoveItem).toHaveBeenCalledWith("files", "b");
  expect(screen.getByText("90K of 100K tokens used")).toBeTruthy();
  expect(screen.getByRole("button", { name: "Compact Chat" })).toBeTruthy();
});
