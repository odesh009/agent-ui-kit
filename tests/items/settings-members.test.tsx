import { fireEvent, render, screen } from "@testing-library/react";
import { expect, it, vi } from "vitest";
import { membersCsv, SettingsMembersScreen, type Member } from "../../src/screens/settings-members";

vi.setConfig({ testTimeout: 30_000 });
const members: Member[] = [
  { id: "a", name: "Ada", email: "ada@x.com", role: "Owner", plan: "Pro", usage: 0.5 }, { id: "b", name: "Ben", email: "ben@x.com", role: "Member", plan: "Pro", usage: 0.1 }, { id: "c", name: "Cleo", email: "cleo@x.com", role: "Guest", plan: "Standard", usage: 0 },
];

it("removes everyone ticked but never you, and takes them out of their teams", () => {
  const change = vi.fn();
  render(<SettingsMembersScreen me="a" members={members} teams={[{ id: "t", name: "T", members: ["a", "b"] }]} onChange={change} />);
  fireEvent.click(screen.getByLabelText("Select everyone shown"));
  expect(screen.getByText("2 selected")).toBeTruthy();
  fireEvent.click(screen.getByRole("button", { name: "Remove" }));
  expect(change.mock.lastCall![0].members.map((m: Member) => m.id)).toEqual(["a"]);
  expect(change.mock.lastCall![0].teams[0].members).toEqual(["a"]);
});

it("invites with Enter: once for the address, once to send", () => {
  const change = vi.fn();
  render(<SettingsMembersScreen empty onChange={change} />);
  fireEvent.click(screen.getByRole("button", { name: "Invite members" }));
  const field = screen.getByLabelText("Email addresses");
  fireEvent.change(field, { target: { value: "Dan@x.com" } });
  fireEvent.keyDown(field, { key: "Enter" });
  expect(change).not.toHaveBeenCalled();
  fireEvent.keyDown(field, { key: "Enter" });
  expect(change.mock.lastCall![0].members[0]).toMatchObject({ email: "dan@x.com", invited: true, role: "Member" });
});

it("keeps formulas out of the export", () => {
  expect(membersCsv([{ ...members[0], name: '=1+1,"x"' }]).split("\n")[1]).toBe(`"'=1+1,""x""",ada@x.com,Owner,Pro,50%,Active`);
});
