import { cleanup, fireEvent, render, screen } from "@testing-library/react";
import { afterEach, expect, test, vi } from "vitest";
import { VoiceOrb } from "../../src/illustrations/voice-orb";

afterEach(cleanup);

test("is an image named after its state, and a button with onPress", () => {
  const press = vi.fn();
  const { rerender } = render(<VoiceOrb state="thinking" label={{ thinking: "One moment" }} />);
  expect(screen.getByRole("img", { name: "One moment" })).toBeTruthy();
  expect(screen.getByRole("status").textContent).toBe("One moment");
  rerender(<VoiceOrb state="listening" onPress={press} />);
  fireEvent.click(screen.getByRole("button", { name: "Listening…" }));
  expect(press).toHaveBeenCalledOnce();
});
