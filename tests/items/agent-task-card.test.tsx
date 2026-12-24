import { fireEvent, render, screen } from "@testing-library/react";
import { expect, it, vi } from "vitest";
import { AgentTaskCard } from "../../src/components/agent-task-card";

const agents = [{ id: "a", name: "Scout" }];
const subtasks = [{ id: "1", label: "Research", done: true, agent: "a", retry: "Tone check" }, { id: "2", label: "Build", working: true, progress: 0.5 }];

it("counts the working subtask in, opens on a click and folds on Escape", () => {
  const onOpenChange = vi.fn();
  render(<AgentTaskCard title="Pricing" agents={agents} subtasks={subtasks} runtime={2207} priority="urgent" onOpenChange={onOpenChange} />);
  const toggle = screen.getByRole("button", { name: "Pricing, 75% done, urgent priority, runtime 36 min 47 s, Scout. Show details" });
  fireEvent.click(toggle);
  expect(screen.getByText("Done, Scout, retried 1 time: Tone check")).toBeTruthy();
  fireEvent.keyDown(toggle, { key: "Escape" });
  expect(onOpenChange.mock.calls).toEqual([[true], [false]]);
  expect(document.activeElement).toBe(toggle);
});
