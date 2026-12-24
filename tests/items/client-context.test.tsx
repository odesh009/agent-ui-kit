import { fireEvent, render, screen } from "@testing-library/react";
import { expect, it, vi } from "vitest";
import { ClientContext } from "../../src/blocks/client-context";

const clients = [{ id: "a", name: "Alpha", reports: [{ id: "r", name: "Cash plan", rows: [] }] }, { id: "b", name: "Beta" }];
it("adds a note with a mention on ⌘Enter", () => {
  const onAdd = vi.fn();
  render(<ClientContext clients={clients} onAddContext={onAdd} />);
  const field = screen.getByRole("textbox", { name: "Add context for Alpha" }) as HTMLTextAreaElement;
  fireEvent.change(field, { target: { value: "See @Ca", selectionStart: 7 } });
  expect(screen.getByRole("listbox", { name: "Reports" })).toBeTruthy();
  fireEvent.keyDown(field, { key: "Enter" });
  expect(field.value).toBe("See @Cash plan ");
  fireEvent.keyDown(field, { key: "Enter", metaKey: true });
  expect(onAdd).toHaveBeenCalledWith("a", "See @Cash plan", []);
  fireEvent.click(screen.getByRole("button", { name: "Cash plan" }));
  expect(screen.getByRole("tab", { name: "Reports" }).getAttribute("aria-selected")).toBe("true");
});
it("switches and creates clients from the switcher", () => {
  const onCreate = vi.fn();
  render(<ClientContext clients={clients} onCreateClient={onCreate} />);
  fireEvent.click(screen.getByRole("button", { name: /Alpha/ }));
  const list = screen.getByRole("listbox", { name: "Clients" });
  fireEvent.keyDown(list, { key: "ArrowDown" });
  fireEvent.keyDown(list, { key: "Enter" });
  fireEvent.click(screen.getByRole("button", { name: /Beta/ }));
  const field = screen.getByRole("textbox", { name: "Name of the new client" });
  fireEvent.change(field, { target: { value: "Gamma" } });
  fireEvent.submit(field.closest("form")!);
  expect(onCreate).toHaveBeenCalledWith("Gamma");
  expect(screen.getByRole("region", { name: "Gamma, client context" })).toBeTruthy();
});
