import { render, screen, within } from "@testing-library/react";
import { expect, it } from "vitest";
import { ContextRelay, type RelayTask } from "../../src/components/context-relay";

const one = { id: "a", name: "Agent #1", used: 174_000, limit: 200_000, status: "working" as const };
const task = (id: string, owner: string): RelayTask => ({ id, title: `Task ${id}`, owner, status: "queued" });
it("moves the open tasks to the next instance and says so", () => {
  const { rerender, container } = render(<ContextRelay instances={[one]} tasks={[task("1", "a"), task("2", "a")]} slots={2} />);
  expect(screen.getByText("Next instance")).toBeTruthy();
  expect(container.querySelector("[data-level=high]")).toBeTruthy();
  rerender(<ContextRelay slots={2} instances={[{ ...one, status: "retired" as const }, { id: "b", name: "Agent #2", used: NaN, limit: 0 }]} tasks={[task("1", "a"), task("2", "b")]} handoffs={[{ from: "a", to: "b", summary: "Go on with 2" }]} />);
  expect(screen.queryByText("Next instance")).toBeNull();
  expect(within(screen.getByRole("list", { name: "Agent #2's tasks" })).getAllByRole("listitem").map((l) => l.textContent)).toEqual([expect.stringContaining("Go on with 2"), expect.stringContaining("Task 2")]);
  expect(screen.getByRole("status").textContent).toBe("Agent #1 hands off to Agent #2");
});
