import { fireEvent, render, screen } from "@testing-library/react";
import { expect, it, vi } from "vitest";
import { AgentFlameGraph, type FlameNode } from "../../src/components/agent-flame-graph";

const root: FlameNode = { id: "r", name: "Lead", kind: "agent", start: 0, end: 10_000, children: [
  { id: "a", name: "opus", kind: "llm", start: 0, end: 4000, tokens: 300, cost: Number.NaN, children: [{ id: "a1", name: "get_file", kind: "tool", tool: "GitHub", start: 1000, end: 2000 }] },
  { id: "b", name: "shell.run", kind: "tool", start: 4000, end: 6000, tokens: 100, status: "failed" }, { id: "c", name: "shell.run", kind: "tool", start: 5000, end: 9000, tokens: -5 }] };
const item = (name: RegExp) => screen.getAllByRole("treeitem", { name })[0];
it("adds children up, sizes by the metric and zooms", () => {
  const onZoomChange = vi.fn();
  render(<AgentFlameGraph root={root} onZoomChange={onZoomChange} />);
  expect(item(/^Lead/).getAttribute("aria-label")).toBe("Lead, Agent, Done, 10s, 400 tokens");
  expect(item(/^opus/).style.width).toContain("40%");
  fireEvent.click(screen.getByRole("radio", { name: "Tokens" }));
  expect(item(/^opus/).style.width).toContain("75%");
  fireEvent.keyDown(item(/^opus/), { key: "Enter" });
  expect(onZoomChange).toHaveBeenLastCalledWith("a");
  expect(item(/^opus/).style.width).toContain("100%");
  fireEvent.keyDown(item(/^opus/), { key: "Escape" });
  expect(onZoomChange).toHaveBeenLastCalledWith(null);
});
it("walks the tree, retries and counts matches without counting time twice", () => {
  const onRetry = vi.fn();
  render(<AgentFlameGraph root={root} onRetry={onRetry} />);
  fireEvent.keyDown(item(/^Lead/), { key: "ArrowDown" });
  fireEvent.keyDown(document.activeElement!, { key: "ArrowRight" });
  fireEvent.keyDown(document.activeElement!, { key: "r" });
  expect(onRetry).toHaveBeenCalledWith(root.children![1]);
  fireEvent.change(screen.getByLabelText("Search calls"), { target: { value: "SHELL" } });
  expect(screen.getByRole("status").textContent).toBe("2 matches, 50% of the time");
});
