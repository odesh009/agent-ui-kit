import { act, fireEvent, render, screen } from "@testing-library/react";
import { expect, it, vi } from "vitest";
import { isIpRange, SettingsSecurityScreen } from "../../src/screens/settings-security";

vi.setConfig({ testTimeout: 30_000 });

it("reads addresses and ranges", () => {
  for (const good of ["10.0.0.1", "203.0.113.0/24", "2001:db8::/32", "::1"]) expect(isIpRange(good), good).toBe(true);
  for (const bad of ["", "300.1.1.1", "10.0.0.0/33", "10.0.0", "2001:db8::1::2", "1:2:3", "10.0.0.0/8/8"]) expect(isIpRange(bad), bad).toBe(false);
});

it("unlocks joining once a domain is verified", async () => {
  const save = vi.fn(), check = vi.fn().mockResolvedValueOnce(false).mockResolvedValue(true);
  render(<SettingsSecurityScreen empty onSave={save} onVerifyDomain={check} />);
  expect((screen.getByLabelText("Join by domain") as HTMLInputElement).disabled).toBe(true);
  fireEvent.click(screen.getByRole("button", { name: "Add domain" }));
  const field = screen.getByLabelText("Domain");
  fireEvent.change(field, { target: { value: "https://www.Northwind.com/about" } });
  fireEvent.submit(field.closest("form")!);
  expect(save.mock.lastCall![0].domains).toEqual([{ domain: "northwind.com" }]);
  await act(async () => { fireEvent.click(screen.getByRole("button", { name: "Verify northwind.com" })); });
  expect(screen.getByText(/Not found yet/)).toBeTruthy();
  await act(async () => { fireEvent.click(screen.getByRole("button", { name: "Verify northwind.com" })); });
  expect(save.mock.lastCall![0].domains[0].verified).toBe(true);
  expect((screen.getByLabelText("Join by domain") as HTMLInputElement).disabled).toBe(false);
});
