import { act, fireEvent, render, screen } from "@testing-library/react";
import { expect, it, vi } from "vitest";
import { ApprovalCard } from "../../src/components/approval-card";

it("stays pending when the approval fails, resolves when it works", async () => {
  let fail = true;
  const onApprove = vi.fn(() => (fail ? Promise.reject(new Error("no")) : Promise.resolve()));
  render(<ApprovalCard title="Send" onApprove={onApprove} />);
  fireEvent.click(screen.getByRole("checkbox"));
  const button = screen.getByRole("button", { name: /Approve/ });
  await act(async () => { fireEvent.click(button); });
  expect(screen.getByRole("status").textContent).toContain("didn't work");
  fail = false; button.focus();
  await act(async () => { fireEvent.keyDown(button, { key: "Enter", metaKey: true }); });
  expect(onApprove).toHaveBeenLastCalledWith({ always: true });
  expect(screen.getByRole("status").textContent).toBe("Approved: Send");
  expect(document.activeElement?.textContent).toContain("Approved");
});
it("expires by itself, but not while someone is in it", () => {
  vi.useFakeTimers();
  const onDeny = vi.fn(), onExpire = vi.fn();
  render(<ApprovalCard title="Send" expiresIn={2} onDeny={onDeny} onExpire={onExpire} />);
  const card = screen.getByRole("group", { name: "Send" });
  fireEvent.pointerEnter(card);
  act(() => { vi.advanceTimersByTime(5000); });
  expect(onExpire).not.toHaveBeenCalled();
  fireEvent.pointerLeave(card);
  act(() => { vi.advanceTimersByTime(1000); }); act(() => { vi.advanceTimersByTime(1000); });
  expect(onExpire).toHaveBeenCalledTimes(1);
  expect(onDeny).toHaveBeenCalledExactlyOnceWith({ reason: "timeout" });
  vi.useRealTimers();
});
