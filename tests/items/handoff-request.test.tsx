import { act, fireEvent, render, screen } from "@testing-library/react";
import { expect, it, vi } from "vitest";
import { HandoffRequest } from "../../src/components/handoff-request";

it("waits for the promise, takes over, and stays put when it fails", async () => {
  let settle = () => {};
  const onHandBack = vi.fn(async () => { throw new Error("no"); });
  render(<HandoffRequest customer="Ty" agents={[]} waitingSince={Date.now() - 185_000} onTakeOver={() => new Promise<void>((r) => { settle = r; })} onHandBack={onHandBack} />);
  expect(screen.getByText("Waiting for 3 minutes")).toBeTruthy();
  const button = screen.getByRole("button", { name: "Take over the live chat with Ty" });
  fireEvent.click(button);
  expect(button.getAttribute("aria-busy")).toBe("true");
  await act(async () => settle());
  expect(button.getAttribute("aria-label")).toBe("Hand Ty back to the agents");
  await act(async () => { fireEvent.click(button); });
  expect(button.getAttribute("aria-label")).toBe("Hand Ty back to the agents");
  expect(screen.getByRole("status").textContent).toContain("didn't work");
});
