import { fireEvent, render, screen } from "@testing-library/react";
import { expect, it, vi } from "vitest";
import { SettingsPreferencesScreen } from "../../src/screens/settings-preferences";

vi.setConfig({ testTimeout: 30_000 });

it("saves text on blur, keeps paused instructions and forgets a memory", () => {
  const save = vi.fn();
  render(<SettingsPreferencesScreen onSave={save} />);
  const about = screen.getByLabelText("About you") as HTMLTextAreaElement;
  fireEvent.change(about, { target: { value: "I run support" } });
  expect(save).not.toHaveBeenCalled();
  fireEvent.blur(about);
  expect(save.mock.lastCall![0].instructions.about).toBe("I run support");
  fireEvent.click(screen.getByLabelText("Use my instructions"));
  expect(about.disabled).toBe(true);
  expect(about.value).toBe("I run support");
  fireEvent.click(screen.getByRole("checkbox", { name: "Voice" }));
  expect(save.mock.lastCall![0].tools).toContain("voice");
  const count = save.mock.lastCall![0].memories.length;
  fireEvent.click(screen.getAllByRole("button", { name: /^Forget/ })[0]);
  expect(save.mock.lastCall![0].memories).toHaveLength(count - 1);
});

it("offers to turn memory on while it is off and empty", () => {
  const save = vi.fn(), go = vi.fn();
  render(<SettingsPreferencesScreen empty onSave={save} onNavigate={go} />);
  fireEvent.click(screen.getByText("Start a chat"));
  expect(go).toHaveBeenCalledWith("New chat");
  fireEvent.click(screen.getByLabelText("Remember things"));
  fireEvent.click(screen.getByText("Turn on memory"));
  expect(save.mock.lastCall![0].memoryOn).toBe(true);
});
