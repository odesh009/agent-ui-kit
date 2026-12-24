import { fireEvent, render, screen } from "@testing-library/react";
import { expect, it, vi } from "vitest";
import { AgentOrgChart, type OrgNode } from "../../src/components/agent-org-chart";

const nodes: OrgNode[] = [
  { id: "lena", kind: "person", name: "Lena" }, { id: "noah", kind: "person", name: "Noah", role: "Support", parent: "lena" }, { id: "triage", kind: "agent", name: "Triage", parent: "noah", status: "working" }, { id: "sub", kind: "agent", name: "Sub", parent: "triage" },
  { id: "x", kind: "agent", name: "X", parent: "y" }, { id: "y", kind: "agent", name: "Y", parent: "x" },
];
it("sends a request to the nearest person above and approves it there", () => {
  const onApprove = vi.fn(), e = { id: "1", from: "sub", label: "Refund $240" };
  render(<AgentOrgChart nodes={nodes} escalations={[e, { id: "2", from: "nobody" }]} onApprove={onApprove} />);
  expect(screen.getByRole("treeitem", { name: "Sub, Waiting" }).getAttribute("aria-level")).toBe("4");
  fireEvent.click(screen.getByRole("treeitem", { name: "Noah, Support, owns 2 agents, 1 request waiting" }));
  fireEvent.click(screen.getByText("Approve"));
  expect(onApprove).toHaveBeenCalledWith(e);
});
it("walks up and down the tree, and survives a circle of parents", () => {
  render(<AgentOrgChart nodes={nodes} />);
  expect(screen.getAllByRole("treeitem")).toHaveLength(6);
  const noah = screen.getByRole("treeitem", { name: /^Noah/ });
  noah.focus();
  fireEvent.keyDown(noah, { key: "ArrowDown" });
  expect(document.activeElement?.getAttribute("aria-label")).toBe("Triage, Working");
  fireEvent.keyDown(document.activeElement!, { key: "Home" });
  expect(document.activeElement?.getAttribute("aria-label")).toBe("Lena");
});
