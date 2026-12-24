import { fireEvent, render, screen, within } from "@testing-library/react";
import { expect, it, vi } from "vitest";
import { AgentFindings, type Finding } from "../../src/components/agent-findings";

const agents = [{ id: "a", name: "Auth", done: 3, total: 3 }, { id: "b", name: "Deps", done: 0, total: 0, step: "Reading" }];
const f = (id: string, agentId: string, at: number): Finding => ({ id, agentId, title: `T${id}`, severity: "critical", at });
it("shows the newest first, up to rows, and filters by agent", () => {
  const onOpen = vi.fn(), findings = [f("1", "a", 1000), f("2", "b", 3000), f("3", "a", 2000)];
  render(<AgentFindings agents={agents} findings={findings} rows={2} now={130_000} onOpen={onOpen} />);
  const feed = within(screen.getByRole("list", { name: "Findings" }));
  expect(feed.getAllByRole("button").map((b) => b.textContent)).toEqual(["Critical: T2Deps2m", "Critical: T3Auth2m"]);
  const auth = screen.getByRole("button", { name: /^Auth/ });
  fireEvent.click(auth);
  expect(auth.getAttribute("aria-pressed")).toBe("true");
  expect(feed.getAllByRole("button")).toHaveLength(2);
  fireEvent.click(feed.getAllByRole("button")[1]);
  expect(onOpen).toHaveBeenCalledWith(findings[0]);
});
