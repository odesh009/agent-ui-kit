import { act, fireEvent, render, screen, waitFor } from "@testing-library/react";
import { expect, it, vi } from "vitest";
import { RevenueChat, type RevenueChatTurn } from "../../src/blocks/revenue-chat";

const chart = { kind: "trend" as const, labels: ["W1", "W2", "W3"], current: [100, 120, 80], previous: [100, 100, 100] };
const turns: RevenueChatTurn[] = [{ role: "assistant", text: "Hi", chart, caption: "Weeks" }];
it("asks about a stretch picked with the keyboard", async () => {
  const onAsk = vi.fn(async () => ({ role: "assistant" as const, text: "Because of a launch" }));
  render(<RevenueChat turns={turns} onAsk={onAsk} />);
  const plot = screen.getByRole("group", { name: "Weeks" });
  fireEvent.keyDown(plot, { key: "Home" });
  fireEvent.keyDown(plot, { key: "Enter" });
  fireEvent.keyDown(plot, { key: "ArrowRight" });
  fireEvent.keyDown(plot, { key: "Enter" });
  const field = screen.getByRole("textbox", { name: "Ask about W1 – W2, $220K · +10.0% on last year" });
  expect(document.activeElement).toBe(field);
  fireEvent.change(field, { target: { value: "Why?" } });
  await act(async () => { fireEvent.submit(field.closest("form")!); });
  expect(onAsk).toHaveBeenCalledWith("Why?", expect.objectContaining({ from: 0, to: 1, label: "W1 – W2" }));
  await waitFor(() => expect(screen.getByText("Because of a launch")).toBeTruthy(), { timeout: 3000 });
});
it("offers another try when the answer fails", async () => {
  const onAsk = vi.fn().mockRejectedValue(new Error("no"));
  render(<RevenueChat onAsk={onAsk} />);
  const field = screen.getByRole("textbox", { name: "Ask a question" });
  fireEvent.change(field, { target: { value: "Revenue?" } });
  await act(async () => { fireEvent.keyDown(field, { key: "Enter" }); });
  fireEvent.click(screen.getByRole("button", { name: "Try again" }));
  expect(onAsk).toHaveBeenCalledTimes(2);
  await act(async () => {});
});
