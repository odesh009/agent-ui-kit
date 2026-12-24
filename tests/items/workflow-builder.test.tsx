import { act, fireEvent, render, screen, waitFor } from "@testing-library/react";
import { afterEach, expect, it, vi } from "vitest";
import { workflowBuilderPlan, WorkflowBuilderScreen, type WorkflowBuilderEdge, type WorkflowBuilderNode } from "../../src/screens/workflow-builder";

vi.setConfig({ testTimeout: 30_000 });
afterEach(() => vi.useRealTimers());
const nodes: WorkflowBuilderNode[] = [
  { id: "t", type: "form", title: "Start", x: 0, y: 0, config: { source: "Website form" } }, { id: "b", type: "branch", title: "Big?", x: 0, y: 100 },
  { id: "y", type: "email", title: "Mail", x: -120, y: 200 }, { id: "n", type: "task", title: "Task", x: 120, y: 200 },
];
const edges: WorkflowBuilderEdge[] = [{ id: "1", from: "t", port: "out", to: "b" }, { id: "2", from: "b", port: "yes", to: "y" }, { id: "3", from: "b", port: "no", to: "n" }, { id: "4", from: "b", port: "no", to: "gone" }];

it("plans a run: yes at a branch, and nothing after an error", () => {
  expect(workflowBuilderPlan({ nodes, edges }, "t", {}).map((s) => s.id)).toEqual(["t", "b", "y"]);
  expect(workflowBuilderPlan({ nodes, edges }, "t", { b: { error: "No size" } }).map((s) => s.id)).toEqual(["t", "b"]);
});

it("moves, deletes and undoes with the keyboard; the canvas is one Tab stop", async () => {
  const onChange = vi.fn();
  render(<WorkflowBuilderScreen nodes={nodes} edges={edges} onChange={onChange} />);
  const node = (name: string) => screen.getByRole("button", { name: new RegExp(`^${name.replace("?", "\\?")}, `) });
  node("Start").focus();
  fireEvent.keyDown(node("Start"), { key: "ArrowDown" });
  await waitFor(() => expect(document.activeElement).toBe(node("Big?")));
  expect(["Start", "Big?", "Mail", "Task"].filter((n) => node(n).tabIndex === 0)).toEqual(["Big?"]);
  fireEvent.keyDown(node("Big?"), { key: "e" });
  const edge = screen.getByRole("button", { name: "Connection from Big? to Mail" });
  await waitFor(() => expect(document.activeElement).toBe(edge));
  fireEvent.keyDown(edge, { key: "Delete" });
  expect(onChange.mock.lastCall![0].edges.map((e: WorkflowBuilderEdge) => e.id)).toEqual(["1", "3"]);
  fireEvent.keyDown(node("Big?"), { key: "z", metaKey: true });
  expect(screen.getByRole("button", { name: "Connection from Big? to Mail" })).toBeTruthy();
  fireEvent.click(node("Mail"));
  fireEvent.click(screen.getByRole("button", { name: "Next: connect to…" }));
  expect(screen.getAllByRole("menuitem", { hidden: true }).map((i) => i.textContent)).toContain("Task");
  expect(screen.queryByRole("menuitem", { name: "Big?", hidden: true })).toBeNull();
});

it("plays a run to its error, and asks for the trigger's source first", () => {
  vi.useFakeTimers();
  const view = render(<WorkflowBuilderScreen nodes={nodes} edges={edges} stepResults={{ t: { ms: 1000 }, b: { error: "No size" } }} />);
  fireEvent.click(screen.getByRole("button", { name: "Run" }));
  for (let i = 0; i < 4; i++) act(() => { vi.advanceTimersByTime(1600); });
  expect(screen.getByRole("button", { name: "Start, Form submitted, done in 1.0s" })).toBeTruthy();
  expect(screen.getByRole("button", { name: "Big?, Branch, failed: No size" })).toBeTruthy();
  view.unmount();
  render(<WorkflowBuilderScreen nodes={[{ ...nodes[0], config: {} }]} edges={[]} />);
  fireEvent.click(screen.getByRole("button", { name: "Run" }));
  expect(screen.getByRole("region", { name: "Settings for Start" })).toBeTruthy();
});
