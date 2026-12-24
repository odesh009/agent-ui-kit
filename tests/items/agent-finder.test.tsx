import { fireEvent, render, screen } from "@testing-library/react";
import { expect, it, vi } from "vitest";
import { AgentFinder, type FinderAgent } from "../../src/components/agent-finder";

// jsdom has no showModal
HTMLDialogElement.prototype.showModal ??= function () { this.open = true; };
HTMLDialogElement.prototype.close ??= function () { this.open = false; };
const agents: FinderAgent[] = [{ id: "p", name: "Planner", status: "running", children: [{ id: "w", name: "Writer", status: "waiting", files: [{ id: "f", name: "out.log", failed: true, request: "{}" }] }] }, { id: "t", name: "Tester" }];
const option = (name: string) => screen.getByRole("option", { name });
it("opens folders and documents, and moves an icon with the keyboard", () => {
  const onOpenFile = vi.fn(), onSelect = vi.fn(), onArrange = vi.fn();
  render(<AgentFinder agents={agents} onOpenFile={onOpenFile} onSelect={onSelect} onArrange={onArrange} />);
  const planner = option("Planner, Running, 1 subagent");
  fireEvent.focus(planner);
  fireEvent.keyDown(planner, { key: "ArrowRight" });
  expect(document.activeElement).toBe(option("Tester, Idle, empty"));
  expect(onSelect).toHaveBeenLastCalledWith(agents[1], undefined);
  fireEvent.keyDown(planner, { key: "ArrowDown", altKey: true });
  expect(onArrange.mock.calls[0][1]).toBeNull();
  fireEvent.keyDown(planner, { key: "Enter" });
  fireEvent.keyDown(option("Writer, Waiting, 1 document"), { key: "Enter" });
  fireEvent.doubleClick(option("out.log, Log file, failed"));
  expect(onOpenFile).toHaveBeenCalledWith(agents[0].children![0].files![0], agents[0].children![0]);
  fireEvent.click(screen.getByLabelText("Back"));
  expect(option("Writer, Waiting, 1 document")).toBeTruthy();
});
it("is a treegrid as a list", () => {
  render(<AgentFinder agents={agents} defaultView="list" />);
  const row = screen.getByRole("row", { name: /^Planner/ });
  fireEvent.keyDown(row, { key: "ArrowRight" });
  expect(row.getAttribute("aria-expanded")).toBe("true");
  expect(screen.getByRole("row", { name: /^Writer/ }).getAttribute("aria-level")).toBe("2");
});
