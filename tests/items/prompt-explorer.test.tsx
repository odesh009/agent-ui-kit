import { act, fireEvent, render } from "@testing-library/react";
import { expect, it, vi } from "vitest";
import { PromptExplorerScreen } from "../../src/screens/prompt-explorer";

vi.setConfig({ testTimeout: 30_000 });

it("completes, picks with the keyboard and analyses line by line in bulk", async () => {
  const analyse = vi.fn(async (list: string[]) => list.map((text) => ({ text, volume: 549_400, change: -2, share: 0.4 })));
  const { container } = render(<PromptExplorerScreen onAnalyse={analyse} prompts={[{ id: "a", text: "best laptop", volume: 10, change: 1 }, { id: "b", text: "best laptop for students", volume: 20, change: 1 }]} />);
  const input = () => container.querySelector<HTMLInputElement>(".ax-prompt-explorer-input")!;
  fireEvent.change(input(), { target: { value: "lap" } });
  expect(container.querySelectorAll('[role="option"]')).toHaveLength(2);
  fireEvent.keyDown(input(), { key: "ArrowDown" });
  await act(async () => { fireEvent.keyDown(input(), { key: "Enter" }); });
  expect(analyse).toHaveBeenLastCalledWith(["best laptop for students"], "keyword");
  expect(container.querySelector("tbody")!.textContent).toContain("549.4k");
  fireEvent.click(container.querySelector('input[role="switch"]')!);
  fireEvent.change(input(), { target: { value: "one\n\ntwo\none" } });
  fireEvent.keyDown(input(), { key: "Enter" });
  expect(analyse).toHaveBeenCalledTimes(1);
  await act(async () => { fireEvent.keyDown(input(), { key: "Enter", metaKey: true }); });
  expect(analyse).toHaveBeenLastCalledWith(["one", "two"], "keyword");
});

it("says when the analysis fails", async () => {
  const { container, getByText } = render(<PromptExplorerScreen onAnalyse={() => Promise.reject(new Error("no"))} />);
  fireEvent.change(container.querySelector(".ax-prompt-explorer-input")!, { target: { value: "zzz" } });
  await act(async () => { fireEvent.click(getByText("Analyse")); });
  expect(getByText("Try again")).toBeTruthy();
});
