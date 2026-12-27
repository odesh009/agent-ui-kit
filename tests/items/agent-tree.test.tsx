import { fireEvent, render, screen } from "@testing-library/react";
import { expect, it, vi } from "vitest";
import { AgentTree, type TreeAgent } from "../../src/components/agent-tree";

const root: TreeAgent = { id: "a", name: "Lead", task: "Run", status: "running", cost: 0.4, children: [
  { id: "b", name: "Coder", task: "Build", status: "done", cost: 0.25, children: [{ id: "c", name: "Tester", task: "Test", status: "waiting", ask: "Ship?", cost: 0.1 }, { id: "a", name: "Loop", task: "", status: "done", cost: 9 }] },
] };

it("adds costs up each branch and leaves repeated ids out", () => {
  const { container } = render(<AgentTree root={root} now={0} />);
  expect(screen.getAllByRole("treeitem")).toHaveLength(3);
  expect([...container.querySelectorAll('[role="tree"] .ax-agent-tree__foot > :last-child')].map((n) => n.textContent)).toEqual(["$0.75", "$0.35", "$0.10"]);
});
it("folds a branch and answers a waiting agent", () => {
  const onCollapsedChange = vi.fn(), onResolve = vi.fn();
  render(<AgentTree root={root} now={0} onCollapsedChange={onCollapsedChange} onResolve={onResolve} />);
  fireEvent.click(screen.getByRole("button", { name: "Needs you" }));
  fireEvent.click(screen.getByRole("button", { name: "Approve", hidden: true }));
  expect(onResolve).toHaveBeenCalledWith(expect.objectContaining({ id: "c" }), "approve");
  fireEvent.click(screen.getByRole("button", { name: "Hide 1 sub-agent of Coder" }));
  expect(onCollapsedChange).toHaveBeenCalledWith(["b"]);
  expect(screen.getByRole("treeitem", { name: "Coder, Done" }).getAttribute("aria-expanded")).toBe("false");
});

it("clears exiting paths on rapid re-expansion", () => {
  const { container } = render(<AgentTree root={root} now={0} />);
  fireEvent.click(screen.getByRole("button", { name: /Hide .*Coder/ }));
  expect(container.querySelector("path[data-gone]")).toBeTruthy();
  fireEvent.click(screen.getByRole("button", { name: /Show .*Coder/ }));
  expect(container.querySelector("[data-gone]")).toBeNull();
});
