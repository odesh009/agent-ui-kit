import { fireEvent, render, screen } from "@testing-library/react";
import { expect, it, vi } from "vitest";
import { SettingsPrivacyScreen } from "../../src/screens/settings-privacy";

vi.setConfig({ testTimeout: 30_000 });

it("signs out sessions, stops shares and deletes only after asking", () => {
  HTMLDialogElement.prototype.showModal ??= function (this: HTMLDialogElement) { this.open = true; };
  HTMLDialogElement.prototype.close ??= function (this: HTMLDialogElement) { this.open = false; };
  const save = vi.fn(), wipe = vi.fn();
  render(<SettingsPrivacyScreen onSave={save} onDeleteChats={wipe} />);
  expect(screen.getByText("This device")).toBeTruthy();
  fireEvent.click(screen.getByRole("button", { name: "Sign out iPhone app" }));
  expect(save.mock.lastCall![0].sessions).toHaveLength(2);
  fireEvent.click(screen.getByRole("tab", { name: /Public/ }));
  while (screen.queryAllByRole("button", { name: /^Stop sharing/ })[0]) fireEvent.click(screen.getAllByRole("button", { name: /^Stop sharing/ })[0]);
  expect(save.mock.lastCall![0].shared.every((c: { scope: string }) => c.scope === "workspace")).toBe(true);
  expect(screen.getByText("No public links")).toBeTruthy();
  fireEvent.click(screen.getByRole("button", { name: "Delete chats" }));
  expect(wipe).not.toHaveBeenCalled();
  fireEvent.click(screen.getAllByText("Delete chats").at(-1)!.closest("button")!);
  expect(wipe).toHaveBeenCalledOnce();
});
