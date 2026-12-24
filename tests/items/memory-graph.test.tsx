import { fireEvent, render, screen } from "@testing-library/react";
import { expect, it, vi } from "vitest";
import { MemoryGraph } from "../../src/components/memory-graph";

const agent = { id: "a", name: "Ada" };
const memories = Array.from({ length: 8 }, (_, i) => ({ id: `m${i}`, text: `Memory ${i}`, learned: i ? NaN : 0, replaces: i === 1 ? "m0" : undefined }));
it("holds the rest behind +N, marks what was replaced and walks with the arrows", () => {
  const onSelect = vi.fn();
  render(<MemoryGraph agent={agent} memories={memories} tools={[{ id: "t", name: "Git" }]} using={["t", "nope"]} onSelect={onSelect} />);
  expect(screen.getByText("+3 more")).toBeTruthy();
  const old = screen.getByRole("button", { name: "Memory 0, outdated" });
  old.focus();
  fireEvent.keyDown(old, { key: "ArrowRight" });
  expect(document.activeElement!.getAttribute("aria-label")).toBe("Ada, Using Git");
  fireEvent.keyDown(document.activeElement!, { key: "ArrowRight" });
  expect(document.activeElement!.getAttribute("aria-label")).toBe("Git, in use");
  fireEvent.click(old);
  expect(onSelect).toHaveBeenLastCalledWith(memories[0]);
});
it("says what is learned and never uses a switched-off tool", () => {
  const onToggle = vi.fn(), tools = [{ id: "t", name: "Git" }];
  const { rerender } = render(<MemoryGraph agent={agent} memories={[]} tools={tools} using={["t"]} onToggle={onToggle} />);
  fireEvent.click(screen.getByRole("button", { name: "Git, in use" }));
  fireEvent.click(screen.getByRole("switch", { hidden: true }));
  expect(onToggle).toHaveBeenCalledWith("tool", "t", false);
  expect(screen.getByRole("button", { name: "Git, switched off" })).toBeTruthy();
  rerender(<MemoryGraph agent={agent} memories={[{ id: "x", text: "Likes tea", via: "gone" }]} tools={tools} using={["t"]} onToggle={onToggle} />);
  expect(screen.getByRole("status").textContent).toBe("Learned: Likes tea");
});
