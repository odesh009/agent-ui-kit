import { fireEvent, render, screen } from "@testing-library/react";
import { expect, it, vi } from "vitest";
import { AgentReleasesScreen, type ArlRelease } from "../../src/screens/agent-releases";

vi.setConfig({ testTimeout: 30_000 });
const releases: ArlRelease[] = [{ id: "b", version: "v2", summary: "New", at: 0, status: "canary", share: 0.5 }, { id: "a", version: "v1", summary: "Old", at: 0, status: "live" }];
const metrics = [{ id: "s", label: "Success", unit: "%", stable: 90, canary: 80, better: "higher" as const, gate: 85 }];

it("finishes at the last step and retires the old version", () => {
  const promote = vi.fn();
  const { container } = render(<AgentReleasesScreen releases={releases} metrics={metrics} now={1000} defaultOpen={null} onPromote={promote} />);
  expect(container.querySelector(".ax-agent-releases-broken")?.textContent).toContain("Success is past the gate");
  fireEvent.click(screen.getByText("Finish"));
  expect(promote).toHaveBeenCalledWith(releases[0], 1);
  const names = [...container.querySelectorAll('ul[aria-label="Releases"] button')].map((b) => b.getAttribute("aria-label"));
  expect(names[0]).toContain("Live");
  expect(names[1]).toContain("Retired");
});

it("rolls back and leaves the live version alone", () => {
  const rollback = vi.fn();
  const { container } = render(<AgentReleasesScreen releases={releases} now={1000} defaultOpen={null} onRollback={rollback} />);
  fireEvent.click(screen.getByText("Roll back"));
  expect(rollback).toHaveBeenCalledWith(releases[0]);
  expect(container.textContent).toContain("v1 serves every run");
});
