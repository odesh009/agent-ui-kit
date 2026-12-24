import { cleanup, render, screen, waitFor } from "@testing-library/react";
import { afterEach, expect, test, vi } from "vitest";
import { ScreenReveal } from "../../src/illustrations/screen-reveal";

afterEach(() => { cleanup(); delete (Element.prototype as { animate?: unknown }).animate; });

test("plays every marked part once, again on a new replayKey, and reports the end", () => {
  const made: { onfinish: (() => void) | null; cancel: () => void }[] = [];
  Element.prototype.animate = vi.fn(() => { const a = { onfinish: null, cancel: vi.fn(), pause: vi.fn(), play: vi.fn(), playState: "running" }; made.push(a); return a as unknown as Animation; });
  const done = vi.fn();
  const view = (key: number) => <ScreenReveal trigger="mount" replayKey={key} onDone={done}><i data-reveal="rail" /><h1 data-reveal="title">Usage</h1><p data-reveal="unknown" /></ScreenReveal>;
  const { rerender } = render(view(1));
  expect(made).toHaveLength(3); // camera, rail, title
  made[0].onfinish?.();
  expect(done).toHaveBeenCalledOnce();
  rerender(view(2));
  expect(made[0].cancel).toHaveBeenCalled();
  expect(made).toHaveLength(6);
});

test("without animations the screen is simply there", async () => {
  const done = vi.fn();
  render(<ScreenReveal onDone={done}><h1 data-reveal="title">Usage</h1></ScreenReveal>);
  expect(screen.getByRole("heading", { name: "Usage" })).toBeTruthy();
  await waitFor(() => expect(done).toHaveBeenCalledOnce());
});
