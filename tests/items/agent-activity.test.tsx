import { fireEvent, render } from "@testing-library/react";
import { expect, it, vi } from "vitest";
import { AgentActivityScreen } from "../../src/screens/agent-activity";

vi.setConfig({ testTimeout: 30_000 });

it("takes a step back with U, filters and falls back to onNavigate", () => {
  const undo = vi.fn(), go = vi.fn();
  const { container } = render(<AgentActivityScreen onUndo={undo} onNavigate={go} />);
  const row = (text: string) => container.querySelector<HTMLElement>(`[data-rove][aria-label*="${text}"]`)!;
  row("Moved the design review").focus();
  fireEvent.keyDown(row("Moved the design review"), { key: "u" });
  expect(undo).toHaveBeenCalledWith(expect.objectContaining({ id: "a2" }));
  expect(row("Moved the design review").getAttribute("aria-label")).toContain("Undone");
  row("Refunded").focus();
  fireEvent.keyDown(row("Refunded"), { key: "u" });
  expect(undo).toHaveBeenCalledTimes(1);
  fireEvent.click(container.querySelector(".ax-agent-activity-task")!);
  expect(go).toHaveBeenLastCalledWith("Tasks");
  fireEvent.change(container.querySelector('input[type="search"]')!, { target: { value: "stripe" } });
  expect(container.querySelectorAll(".ax-shell-list [data-rove]")).toHaveLength(1);
});
