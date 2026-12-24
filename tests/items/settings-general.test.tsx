import { fireEvent, render, screen } from "@testing-library/react";
import { expect, it, vi } from "vitest";
import { SettingsGeneralScreen } from "../../src/screens/settings-general";

vi.setConfig({ testTimeout: 30_000 });

it("saves the whole workspace on blur, refuses a bad address and asks for the name", () => {
  HTMLDialogElement.prototype.showModal ??= function (this: HTMLDialogElement) { this.open = true; };
  HTMLDialogElement.prototype.close ??= function (this: HTMLDialogElement) { this.open = false; };
  const save = vi.fn(), remove = vi.fn();
  render(<SettingsGeneralScreen workspace={{ name: "Acme", slug: "acme", context: "" }} onSave={save} onDelete={remove} />);
  const name = screen.getByLabelText("Name"), slug = screen.getByLabelText("Address");
  fireEvent.change(name, { target: { value: " Northwind " } });
  expect(save).not.toHaveBeenCalled();
  fireEvent.blur(name);
  expect(save).toHaveBeenLastCalledWith({ name: "Northwind", slug: "acme", context: "" });
  fireEvent.change(slug, { target: { value: "No Good" } });
  fireEvent.blur(slug);
  expect(save).toHaveBeenCalledTimes(1);
  expect(screen.getByText(/Use lowercase/)).toBeTruthy();
  fireEvent.click(screen.getAllByText("Delete workspace").find((el) => el.closest("button"))!.closest("button")!);
  const confirm = screen.getAllByText("Delete workspace").at(-1)!.closest("button")!;
  expect(confirm.disabled).toBe(true);
  fireEvent.change(screen.getByLabelText(/to confirm/), { target: { value: "Northwind" } });
  fireEvent.click(confirm);
  expect(remove).toHaveBeenCalledOnce();
});
