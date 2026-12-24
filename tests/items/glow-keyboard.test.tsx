import { act, cleanup, fireEvent, render, screen } from "@testing-library/react";
import { afterEach, beforeEach, expect, test, vi } from "vitest";
import { GlowKeyboard } from "../../src/illustrations/glow-keyboard";

beforeEach(() => { vi.useFakeTimers(); vi.stubGlobal("IntersectionObserver", undefined); });
afterEach(() => { cleanup(); vi.useRealTimers(); vi.unstubAllGlobals(); });

test("the demo types a prompt, corrects its typo and sends it", () => {
  const submit = vi.fn();
  render(<GlowKeyboard prompts={["Hi there"]} onSubmit={submit} />);
  for (let i = 0; i < 60 && !submit.mock.calls.length; i++) act(() => { vi.advanceTimersByTime(100); });
  expect(submit).toHaveBeenCalledExactlyOnceWith("Hi there");
});

test("focus stops the demo; own keys light up and Enter sends", () => {
  const submit = vi.fn();
  const { container } = render(<GlowKeyboard onSubmit={submit} />);
  act(() => { vi.advanceTimersByTime(2000); });
  const input = screen.getByRole<HTMLInputElement>("textbox");
  expect(input.value).not.toBe("");
  act(() => input.focus());
  act(() => { vi.advanceTimersByTime(3000); });
  expect(input.value).toBe("");
  fireEvent.keyDown(input, { key: "?", code: "Slash" });
  expect(container.querySelector("[data-down]")!.textContent).toBe("/");
  fireEvent.keyUp(input, { key: "?", code: "Slash" });
  expect(container.querySelector("[data-down]")).toBeNull();
  fireEvent.change(input, { target: { value: "Hello" } });
  fireEvent.keyDown(input, { key: "Enter" });
  expect(submit).toHaveBeenCalledExactlyOnceWith("Hello");
  expect(input.value).toBe("");
});
