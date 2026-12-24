import { act, fireEvent, render } from "@testing-library/react";
import { expect, it, vi } from "vitest";
import { AgentHandoffsScreen } from "../../src/screens/agent-handoffs";

vi.setConfig({ testTimeout: 30_000 });
const status = (root: HTMLElement) => root.querySelector(".ax-agent-handoffs-status")!.textContent;
const tick = async (ms: number) => { for (let i = 0; i < ms / 500; i++) await act(async () => { await vi.advanceTimersByTimeAsync(500); }); };

it("plays, holds at the approval and goes on once approved", async () => {
  vi.useFakeTimers();
  const onApprove = vi.fn();
  const { container } = render(<AgentHandoffsScreen onApprove={onApprove} />);
  expect(status(container)).toBe("Running");
  await tick(30_000);
  expect(status(container)).toBe("Waiting for you");
  fireEvent.click(container.querySelector('[aria-label="Approve: Approve release"]')!);
  expect(onApprove).toHaveBeenCalledWith(expect.objectContaining({ id: "approve" }));
  await tick(10_000);
  expect(status(container)).toBe("Shipped");
  vi.useRealTimers();
});

it("stops at a rejection of a pinned step", () => {
  const onReject = vi.fn();
  const { container } = render(<AgentHandoffsScreen step={4} onReject={onReject} />);
  fireEvent.click(container.querySelector('[aria-label="Reject: Approve release"]')!);
  expect(onReject).toHaveBeenCalledOnce();
  expect(status(container)).toBe("Rejected");
});
