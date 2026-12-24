import { fireEvent, render } from "@testing-library/react";
import { expect, it, vi } from "vitest";
import { RevenueChatScreen } from "../../src/screens/ai-chat-revenue";

vi.setConfig({ testTimeout: 30_000 });

it("starts over with New chat", () => {
  const fresh = vi.fn();
  const { container } = render(<RevenueChatScreen onNewChat={fresh} />);
  expect(container.querySelectorAll(".ax-revenue-chat__answer").length).toBeGreaterThan(0);
  const button = [...container.querySelectorAll<HTMLElement>('button[aria-label="New chat"]')].at(-1)!;
  fireEvent.click(button);
  expect(fresh).toHaveBeenCalledTimes(1);
  expect(container.querySelector(".ax-revenue-chat__hello")).toBeTruthy();
});
