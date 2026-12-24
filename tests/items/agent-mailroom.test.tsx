import { fireEvent, render, screen, within } from "@testing-library/react";
import { beforeAll, expect, it } from "vitest";
import { AgentMailroom, type MailroomMail } from "../../src/components/agent-mailroom";

beforeAll(() => { HTMLDialogElement.prototype.showModal ??= function (this: HTMLDialogElement) { this.open = true; }; HTMLDialogElement.prototype.close ??= function (this: HTMLDialogElement) { this.open = false; }; });
const teams = [{ id: "billing", name: "Billing", count: 9, agents: [{ id: "refunds", name: "Refunds" }] }];
const mail: MailroomMail[] = [
  { id: "1", from: "Lena", subject: "Charged twice", state: "routed", to: "refunds", body: "Twice on March 3rd" }, { id: "1", from: "X", subject: "Copy" }, { id: "2", from: "Kit", subject: "Terms", state: "routed", to: "nobody" },
  { id: "3", from: "Dana", subject: "Pause", state: "routing", to: "refunds" }, { id: "4", from: "A", subject: "One" }, { id: "5", from: "B", subject: "Two" },
];
it("puts every request where it belongs and opens it", () => {
  render(<AgentMailroom mail={mail} teams={teams} limit={1} />);
  const billing = screen.getByRole("region", { name: "Billing" });
  expect(within(billing).getByText("10")).toBeTruthy();
  expect(within(screen.getByRole("region", { name: "You" })).getByRole("button", { name: "Terms, from Kit, Waits for you" })).toBeTruthy();
  expect(screen.getByText("1 more")).toBeTruthy();
  expect(screen.getByRole("status").textContent).toBe("Dispatcher sends Pause to Refunds in Billing");
  fireEvent.click(within(billing).getByRole("button", { name: /Charged twice/ }));
  expect(screen.getByText("Twice on March 3rd")).toBeTruthy();
});
