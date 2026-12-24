import { fireEvent, render, screen } from "@testing-library/react";
import { expect, it, vi } from "vitest";
import { ConflictRadar } from "../../src/components/conflict-radar";

const agents = [{ id: "a", name: "Auth" }, { id: "b", name: "Perf" }];
const files = [
  { path: "src/one.ts", edits: [{ agentId: "a", lines: [1, 20] as [number, number], summary: "Cookie" }, { agentId: "b", lines: [10, 12] as [number, number], summary: "Memory" }] },
  { path: "src/two.ts", edits: [{ agentId: "a", lines: [1, 5] as [number, number] }, { agentId: "b", lines: [6, 9] as [number, number] }] },
  { path: "src/three.ts", edits: [{ agentId: "a", lines: [4, 4] as [number, number] }, { agentId: "b", lines: [4, 8] as [number, number] }, { agentId: "ghost", lines: [1, 9] as [number, number] }] },
];
it("walks the conflicts, then allows the merge", () => {
  const onMerge = vi.fn(), onResolve = vi.fn();
  render(<ConflictRadar agents={agents} files={files} onMerge={onMerge} onResolve={onResolve} />);
  const merge = screen.getByRole("button", { name: "Merge" }) as HTMLButtonElement;
  expect(screen.getByRole("status").textContent).toBe("2 open conflicts");
  expect(screen.getByText("Perf changed lines 10–12, in conflict")).toBeTruthy();
  expect(screen.getByText("Perf changed lines 6–9")).toBeTruthy();
  fireEvent.click(screen.getByRole("radio", { name: /Memory/ }));
  expect(onResolve).toHaveBeenCalledWith("src/one.ts", "b");
  expect(screen.getByRole("radiogroup").getAttribute("aria-label")).toContain("three.ts");
  expect(document.activeElement).toBe(screen.getAllByRole("radio")[0]);
  expect(merge.disabled).toBe(true);
  fireEvent.click(screen.getAllByRole("radio")[0]);
  expect(screen.getByText("Auth changed lines 1–20, set aside")).toBeTruthy();
  fireEvent.click(merge); expect(onMerge).toHaveBeenCalledTimes(1);
});
it("waits for agents that still work", () => {
  render(<ConflictRadar agents={[{ ...agents[0], status: "running" }]} files={[]} onMerge={() => {}} />);
  expect((screen.getByRole("button", { name: "Merge" }) as HTMLButtonElement).disabled).toBe(true);
});
