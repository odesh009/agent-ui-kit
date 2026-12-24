import { act, fireEvent, render, screen } from "@testing-library/react";
import { expect, it, vi } from "vitest";
import { AssistantHomeScreen } from "../../src/screens/assistant-home";

vi.setConfig({ testTimeout: 30_000 });

it("hands messages to onSend, and answers with a sample without it", () => {
  vi.useFakeTimers();
  const send = vi.fn();
  const { rerender, container } = render(<AssistantHomeScreen onSend={send} />);
  fireEvent.click(screen.getByText("Check the launch budget"));
  expect(send).toHaveBeenCalledWith("Check the launch budget. Where are we over plan?");
  expect(container.querySelector(".ax-assistant-home-ask")).toBeNull();
  rerender(<AssistantHomeScreen />);
  fireEvent.click(screen.getByText("Check the launch budget"));
  act(() => { vi.advanceTimersByTime(1200); });
  expect(container.querySelector(".ax-assistant-home-scroll")!.textContent).toContain("Launch budget.xlsx");
  vi.useRealTimers();
});
