import { fireEvent, render, screen } from "@testing-library/react";
import { expect, it, vi } from "vitest";
import { AgentHandoff } from "../../src/components/agent-handoff";

const agents = [{ id: "r", name: "Researcher" }, { id: "w", name: "Writer" }, { id: "e", name: "Editor" }];
const h = { id: "1", from: "r", to: "w", task: "Post", items: [{ id: "a", label: "brief.md" }, { id: "b", label: "Quotes", lost: true, why: "Too long" }] };
const tasks = [{ id: "t", title: "Post", status: "working" as const, agent: "w" }, { id: "n", title: "Pricing", status: "todo" as const }];
it("picks a card up with a double click and gives it to an agent further on", () => {
  const onAssign = vi.fn();
  render(<AgentHandoff agents={agents} handoffs={[h]} tasks={tasks} onAssign={onAssign} />);
  fireEvent.click(screen.getByRole("button", { name: "Post, Researcher to Writer, 1 passed on, 1 lost" }), { detail: 2 });
  expect(screen.queryByLabelText("Give Post to Researcher")).toBeNull();
  fireEvent.click(screen.getByLabelText("Give Post to Editor"));
  expect(onAssign).toHaveBeenCalledWith(tasks[0], agents[2]);
});
it("says why something got lost and adds it back", () => {
  const onRestore = vi.fn();
  render(<AgentHandoff agents={agents} handoffs={[h, { ...h, id: "2", from: "x", to: "y" }]} onRestore={onRestore} />);
  const lost = screen.getByRole("button", { name: "Quotes, lost" });
  fireEvent.click(lost);
  expect(lost.getAttribute("aria-expanded")).toBe("true");
  fireEvent.click(screen.getByText("Add back"));
  expect(onRestore).toHaveBeenCalledWith(h, h.items[1]);
});
