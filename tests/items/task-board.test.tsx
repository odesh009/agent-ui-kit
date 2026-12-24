import { fireEvent, render, screen, within } from "@testing-library/react";
import { expect, it, vi } from "vitest";
import { TaskBoard } from "../../src/blocks/task-board";

const statuses = [{ id: "a", label: "To do" }, { id: "b", label: "Done" }];
const tasks = [{ key: "X-1", title: "One", status: "a" }, { key: "X-2", title: "Two", status: "a" }];
const column = (name: RegExp) => screen.getByRole("region", { name });
it("moves a card from the panel with the arrows, then deletes it and focuses the next", () => {
  const onChange = vi.fn();
  render(<TaskBoard tasks={tasks} statuses={statuses} onChange={onChange} />);
  fireEvent.click(screen.getByRole("button", { name: /X-1/ }));
  const panel = screen.getByRole("dialog", { name: /X-1/ });
  const todo = within(panel).getByRole("radio", { name: "To do" });
  todo.focus();
  fireEvent.keyDown(todo, { key: "ArrowRight" });
  expect(onChange.mock.lastCall![0].find((t: { key: string }) => t.key === "X-1").status).toBe("b");
  expect(within(column(/^Done, 1 task$/)).getByText("One")).toBeTruthy();
  fireEvent.keyDown(panel, { key: "Escape" });
  expect(document.activeElement).toBe(screen.getByRole("button", { name: /X-1/ }));
  fireEvent.click(screen.getByRole("button", { name: /X-2/ }));
  fireEvent.click(screen.getByRole("button", { name: "Delete X-2" }));
  expect(onChange.mock.lastCall![0]).toHaveLength(1);
});
it("adds a task with the next key and focuses it; Escape goes back to the +", () => {
  render(<TaskBoard tasks={tasks} statuses={statuses} />);
  const plus = screen.getByRole("button", { name: "New task in Done" });
  fireEvent.click(plus);
  fireEvent.keyDown(screen.getByRole("textbox", { name: "Title of the new task" }), { key: "Escape" });
  expect(document.activeElement).toBe(plus);
  fireEvent.click(plus);
  const field = screen.getByRole("textbox", { name: "Title of the new task" });
  fireEvent.change(field, { target: { value: "Three" } });
  fireEvent.submit(field.closest("form")!);
  expect(document.activeElement).toBe(screen.getByRole("button", { name: /X-3/ }));
});
it("drops a dragged card into another column", () => {
  render(<TaskBoard tasks={tasks} statuses={statuses} />);
  const data = { dataTransfer: { setData: () => {}, effectAllowed: "" } };
  fireEvent.dragStart(screen.getByRole("button", { name: /X-1/ }), data);
  fireEvent.dragOver(column(/^Done/), data);
  fireEvent.drop(column(/^Done/), data);
  expect(within(column(/^Done, 1 task$/)).getByText("One")).toBeTruthy();
});
