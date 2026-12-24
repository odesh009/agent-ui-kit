import { act, fireEvent, render, screen } from "@testing-library/react";
import { afterEach, expect, it, vi } from "vitest";
import { VoiceSession, type VoiceTurn } from "../../src/components/voice-session";

afterEach(() => vi.useRealTimers());
const agent = { id: "a", name: "Atlas" };
const turns: VoiceTurn[] = [
  { id: "1", speaker: "person", text: "Hi there" }, { id: "2", speaker: "agent", text: "Hello", responseMs: 500 },
  { id: "3", speaker: "person", text: "Refund me" }, { id: "4", speaker: "agent", text: "Right away then", spoken: 0.3, responseMs: 1200, latency: { stt: 200, llm: 1000 } },
];
it("measures the pause between the voices and splits it up", () => {
  vi.useFakeTimers();
  const props = { agent, budgetMs: 800, levels: { person: 0.5 } };
  const { rerender, container } = render(<VoiceSession {...props} status="thinking" turns={turns.slice(0, 3)} />);
  act(() => void vi.advanceTimersByTime(1000));
  rerender(<VoiceSession {...props} status="speaking" turns={turns} />);
  act(() => void vi.advanceTimersByTime(300));
  expect(screen.getByRole("button", { name: "Atlas took 1.2s, over budget: hearing 200ms, thinking 1.0s" })).toBeTruthy();
  expect(container.textContent).toContain("Over 800ms");
  expect(container.textContent).toContain("P50 500ms");
});
it("reads a turn out only once it is over, and barges in only while the agent speaks", () => {
  const onBargeIn = vi.fn(), onPauseChange = vi.fn();
  const { rerender } = render(<VoiceSession agent={agent} status="speaking" turns={turns} onBargeIn={onBargeIn} onPauseChange={onPauseChange} />);
  expect(screen.getAllByRole("status").at(-1)!.textContent).toBe("You: Refund me");
  fireEvent.click(screen.getByRole("button", { name: "Barge in" }));
  fireEvent.click(screen.getByRole("button", { name: "Pause" }));
  expect(onBargeIn).toHaveBeenCalledOnce();
  expect(onPauseChange).toHaveBeenCalledWith(true);
  rerender(<VoiceSession agent={agent} status="listening" turns={turns} onBargeIn={onBargeIn} />);
  expect(screen.getByRole<HTMLButtonElement>("button", { name: "Barge in" }).disabled).toBe(true);
});
