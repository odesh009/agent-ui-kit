import { fireEvent, render, screen } from "@testing-library/react";
import { expect, it, vi } from "vitest";
import { ToolCallsNetwork, type NetworkCall } from "../../src/components/tool-calls-network";

const agents = [{ id: "a", name: "Coder" }];
const calls: NetworkCall[] = [
  { id: "1", name: "opus", detail: "plan", kind: "llm", status: "done", agent: "a", start: 0, end: 5000, tokensIn: 100 },
  { id: "2", name: "browser.open", detail: "acme", kind: "tool", status: "failed", code: 401, agent: "a", start: 5000, end: 6400, error: "Login needed" },
  { id: "3", name: "shell.run", kind: "tool", status: "done", agent: "a", start: 7000, end: 15000, retries: [{ start: 6000, duration: 500, code: 503 }] },
];
const names = () => screen.getAllByRole("row").slice(1).map((r) => r.dataset.id);

it("reads a row as one line, filters and sorts", () => {
  render(<ToolCallsNetwork calls={calls} agents={agents} />);
  expect(screen.getByRole("row", { name: "browser.open acme, Tool call by Coder, Failed 401, 1.4s" })).toBeTruthy();
  fireEvent.click(screen.getByRole("button", { name: "Time" }));
  expect(names()).toEqual(["3", "1", "2"]);
  expect(screen.getByRole("columnheader", { name: "Time" }).getAttribute("aria-sort")).toBe("descending");
  fireEvent.click(screen.getByRole("radio", { name: "Retries" }));
  expect(names()).toEqual(["3"]);
});
it("opens details that follow the arrows and closes them with Escape", () => {
  const onOpenChange = vi.fn();
  render(<ToolCallsNetwork calls={calls} agents={agents} onOpenChange={onOpenChange} />);
  const grid = screen.getByRole("treegrid");
  fireEvent.keyDown(grid, { key: "Enter" });
  expect(onOpenChange).toHaveBeenLastCalledWith("1", calls[0]);
  fireEvent.keyDown(grid, { key: "ArrowDown" });
  expect(screen.getByRole("complementary", { name: "Details of browser.open" }).textContent).toContain("Login needed");
  fireEvent.keyDown(grid, { key: "Escape" });
  expect(screen.queryByRole("complementary")).toBeNull();
});
it("draws only the rows in view and keeps a picked time range", () => {
  const many = Array.from({ length: 500 }, (_, i) => ({ ...calls[0], id: `m${i}`, start: i * 100, end: i * 100 + 50 }));
  render(<ToolCallsNetwork calls={many} agents={agents} />);
  expect(names().length).toBeLessThan(30);
  fireEvent.keyDown(screen.getByRole("slider", { name: "Time range" }), { key: "ArrowRight" });
  expect(screen.getByText(/\/ 500 calls/)).toBeTruthy();
});
