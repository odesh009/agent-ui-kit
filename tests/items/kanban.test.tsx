import { fireEvent, render, screen } from "@testing-library/react";
import { expect, it, vi } from "vitest";
import { KanbanScreen } from "../../src/screens/kanban";

vi.setConfig({ testTimeout: 30_000 });

it("moves a card by dragging, writes it down and creates an issue", () => {
  HTMLDialogElement.prototype.showModal ??= function (this: HTMLDialogElement) { this.open = true; };
  HTMLDialogElement.prototype.close ??= function (this: HTMLDialogElement) { this.open = false; };
  const change = vi.fn();
  const { container } = render(<KanbanScreen onCardsChange={change} />);
  const card = container.querySelector('[data-card="ACM-118"]')!, high = container.querySelector('section[aria-label^="High"]')!;
  const dataTransfer = { setData() {}, effectAllowed: "" };
  fireEvent.dragStart(card, { dataTransfer });
  fireEvent.dragOver(high, { dataTransfer });
  fireEvent.drop(high, { dataTransfer });
  expect(change.mock.lastCall![0].find((c: { id: string }) => c.id === "ACM-118").column).toBe("high");
  fireEvent.click(container.querySelector('button[aria-label^="ACM-118"]')!);
  expect(container.querySelector(".ax-kanban-log")!.textContent).toContain("moved it to High");
  fireEvent.click(container.querySelector('button[aria-label="New issue in Medium"]')!);
  const title = screen.getByPlaceholderText("What needs doing?");
  fireEvent.change(title, { target: { value: "Ship it" } });
  fireEvent.keyDown(title, { key: "Enter", ctrlKey: true });
  expect(change.mock.lastCall![0][0]).toMatchObject({ id: "ACM-127", title: "Ship it", column: "medium" });
});
