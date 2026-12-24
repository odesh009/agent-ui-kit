import { act, fireEvent, render } from "@testing-library/react";
import { expect, it, vi } from "vitest";
import { AgentTasksScreen } from "../../src/screens/agent-tasks";

vi.setConfig({ testTimeout: 30_000 });
const rows = (root: HTMLElement) => [...root.querySelectorAll<HTMLElement>("[data-row]")];

it("creates a task at the top of its project", async () => {
  const onCreate = vi.fn();
  const { container } = render(<AgentTasksScreen onCreate={onCreate} />);
  fireEvent.keyDown(document.body, { key: "c" });
  await act(async () => { await new Promise((r) => setTimeout(r, 30)); });
  const field = container.querySelector<HTMLInputElement>(".ax-agent-tasks-new input")!;
  fireEvent.change(field, { target: { value: "Write the changelog" } });
  fireEvent.submit(field.form!);
  expect(onCreate).toHaveBeenCalledWith(expect.objectContaining({ title: "Write the changelog", project: "Northwind", status: "planning" }));
  expect(rows(container)[1].textContent).toContain("Write the changelog");
  expect(field.value).toBe("");
});

it("folds groups with the arrow keys and sends a decision to the Inbox", () => {
  const onOpenInbox = vi.fn();
  const { container } = render(<AgentTasksScreen onOpenInbox={onOpenInbox} />);
  const count = rows(container).length, head = rows(container)[0];
  fireEvent.keyDown(rows(container)[1], { key: "ArrowLeft" });
  expect(document.activeElement).toBe(head);
  fireEvent.keyDown(head, { key: "ArrowLeft" });
  expect(head.getAttribute("aria-expanded")).toBe("false");
  expect(rows(container).length).toBe(count - 2);
  fireEvent.click([...container.querySelectorAll("button")].find((b) => b.textContent === "Decide")!);
  expect(onOpenInbox).toHaveBeenCalledWith("ingest", "queue");
});
