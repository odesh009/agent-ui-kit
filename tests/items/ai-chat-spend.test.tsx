import { act, fireEvent, render } from "@testing-library/react";
import { expect, it, vi } from "vitest";
import { SpendChatScreen, type SpendChatScreenTurn } from "../../src/screens/ai-chat-spend";

vi.setConfig({ testTimeout: 30_000 });
const reply = { role: "assistant" as const, text: "Done" };

it("lets the savings follow the levers and quotes the plan", async () => {
  const ask = vi.fn(async () => reply);
  const turns: SpendChatScreenTurn[] = [{ role: "assistant", text: "Plan", chart: { kind: "plan", now: 1000, growth: 0, months: ["Now", "Next"], levers: [{ id: "a", label: "Small model", detail: "d", kind: "range", base: 400, save: 0.5, value: 0 }, { id: "b", label: "Batch", detail: "d", kind: "switch", base: 100, save: 0.5, value: 0 }] } }];
  const { container, getByText } = render(<SpendChatScreen turns={turns} onAsk={ask} />);
  const slider = container.querySelector<HTMLInputElement>('input[type="range"]')!;
  fireEvent.change(slider, { target: { value: "50" } });
  expect(slider.getAttribute("aria-valuetext")).toBe("50%, saves $100 a month");
  fireEvent.click(container.querySelector('input[role="switch"]')!);
  expect(container.querySelector(".ax-ai-chat-spend-plan dl .ax-sr")!.textContent).toBe("$150");
  await act(async () => { fireEvent.click(getByText("Turn into rules")); });
  expect(ask).toHaveBeenCalledWith("Turn this plan into rules", expect.objectContaining({ detail: "saves $150 a month · Small model, 50% · Batch" }));
});

it("asks about a bar", async () => {
  const ask = vi.fn(async () => reply);
  const { container } = render(<SpendChatScreen onAsk={ask} turns={[{ role: "assistant", text: "Split", chart: { kind: "split", title: "October", previous: [100, 50], since: "on September", groups: [{ name: "One", parts: [{ name: "x", value: 90 }] }, { name: "Two", parts: [{ name: "y", value: 75 }] }] } }]} />);
  fireEvent.click(container.querySelectorAll(".ax-model-usage__bars > button")[1]);
  const field = container.querySelector<HTMLInputElement>(".ax-ai-chat-spend-plot form input")!;
  fireEvent.change(field, { target: { value: "Why?" } });
  await act(async () => { fireEvent.submit(field.closest("form")!); });
  expect(ask).toHaveBeenCalledWith("Why?", expect.objectContaining({ label: "Two", detail: "$75 · +50.0% on September" }));
});
