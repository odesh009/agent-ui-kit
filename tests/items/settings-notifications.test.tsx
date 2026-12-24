import { fireEvent, render, screen } from "@testing-library/react";
import { expect, it, vi } from "vitest";
import { SettingsNotificationsScreen } from "../../src/screens/settings-notifications";

vi.setConfig({ testTimeout: 30_000 });

it("sets every type from the table head and shows times only with their switch", () => {
  const save = vi.fn();
  render(<SettingsNotificationsScreen onSave={save} />);
  expect(screen.getByLabelText("Digest time")).toBeTruthy();
  fireEvent.click(screen.getByLabelText("Daily digest"));
  expect(save.mock.lastCall![0].digest).toBe(false);
  expect(screen.queryByLabelText("Digest time")).toBeNull();
  fireEvent.click(screen.getByLabelText("Notify on, for every type"));
  fireEvent.click(screen.getByRole("option", { name: /Inbox only/, hidden: true }));
  const types = save.mock.lastCall![0].types;
  expect(types.length).toBeGreaterThan(1);
  expect(types.every((t: { channel: string }) => t.channel === "inbox")).toBe(true);
});
