import { fireEvent, render, screen } from "@testing-library/react";
import { expect, it, vi } from "vitest";
import { SettingsProfileScreen } from "../../src/screens/settings-profile";

vi.setConfig({ testTimeout: 30_000 });

it("saves the whole profile on blur, choices at once, and refuses a bad email", () => {
  const save = vi.fn(), password = vi.fn();
  render(<SettingsProfileScreen onSave={save} onPassword={password} />);
  const email = screen.getByLabelText("Email");
  fireEvent.change(email, { target: { value: "nope" } });
  fireEvent.blur(email);
  expect(save).not.toHaveBeenCalled();
  const first = screen.getByLabelText("First name");
  fireEvent.change(first, { target: { value: "Sam" } });
  fireEvent.blur(first);
  expect(save.mock.lastCall![0]).toMatchObject({ firstName: "Sam", lastName: "Morgan", email: "alex@acme.com" });
  fireEvent.click(screen.getByRole("radio", { name: "Sunday" }));
  expect(save.mock.lastCall![0]).toMatchObject({ firstName: "Sam", weekStart: "Sunday" });
  fireEvent.click(screen.getByText("Change password"));
  expect(password).toHaveBeenCalledOnce();
});
