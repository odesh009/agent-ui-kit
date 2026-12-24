import { fireEvent, render, screen } from "@testing-library/react";
import { expect, it, vi } from "vitest";
import { SettingsModelsScreen, type Provider } from "../../src/screens/settings-models";

vi.setConfig({ testTimeout: 30_000 });
const providers: Provider[] = [{ id: "a", name: "Alpha", region: "eu", models: [{ id: "a1", name: "Alpha One", kind: "chat", on: true }, { id: "a2", name: "Alpha Draw", kind: "image", on: true }] }];

it("falls back when a default is switched off and opens cards on a search hit", () => {
  const save = vi.fn();
  render(<SettingsModelsScreen providers={providers} defaultChat="a1" defaultImage="a2" onSave={save} />);
  const card = screen.getByRole("button", { name: /of 2 on/ });
  fireEvent.change(screen.getByLabelText("Search models"), { target: { value: "one" } });
  expect(card.getAttribute("aria-expanded")).toBe("true");
  fireEvent.click(screen.getByLabelText("Alpha One"));
  expect(save.mock.lastCall![0]).toMatchObject({ defaultChat: "auto", defaultImage: "a2" });
});

it("adds a key masked and hands the full text out once", () => {
  const save = vi.fn(), add = vi.fn();
  render(<SettingsModelsScreen providers={providers} onSave={save} onAddKey={add} />);
  fireEvent.click(screen.getByRole("button", { name: "Add key" }));
  const field = screen.getByLabelText("API key", { selector: "input" });
  fireEvent.change(field, { target: { value: "sample-not-a-real-key-9876" } });
  fireEvent.submit(field.closest("form")!);
  expect(add).toHaveBeenCalledWith("Alpha", "sample-not-a-real-key-9876");
  expect(save.mock.lastCall![0].keys[0]).toMatchObject({ provider: "Alpha", masked: "sam…9876" });
});
