import { fireEvent, render, screen } from "@testing-library/react";
import { expect, it } from "vitest";
import { AgentWorkbench } from "../../src/components/agent-workbench";

const tools = ["Gmail", "Drive", "Slack", "Linear", "Notion"].map((name) => ({ id: name, name }));
const props = { user: { name: "Ryan", message: "Hi" }, agent: { id: "a", name: "Atlas" }, tools };

it("sums up tools past four, says what is called and opens one card at a time", () => {
  render(<AgentWorkbench {...props} files={[{ id: "f", name: "q4.xlsx" }]} steps={[{ id: "1", text: "Reading mail", at: "Gmail" }, { id: "2", text: "", at: "Drive", running: true }]} />);
  expect(screen.getByText("+2 more tools")).toBeTruthy();
  expect(screen.getByText("Calling")).toBeTruthy();
  expect(screen.getAllByText("Working…")).toHaveLength(2);
  fireEvent.click(screen.getByRole("button", { name: "Gmail, details" }));
  expect(screen.getByRole("dialog", { hidden: true }).textContent).toContain("For this requestReading mail");
  fireEvent.click(screen.getByRole("button", { name: "q4.xlsx, details" }));
  expect(screen.getAllByRole("dialog", { hidden: true })).toHaveLength(1);
});
it("holds without steps", () => {
  render(<AgentWorkbench {...props} steps={[]} />);
  expect(screen.getByText("Waiting for a request")).toBeTruthy();
});
