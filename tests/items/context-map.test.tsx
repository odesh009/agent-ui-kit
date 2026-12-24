import { fireEvent, render, screen } from "@testing-library/react";
import { expect, it, vi } from "vitest";
import { ContextMap, type ContextBlock } from "../../src/components/context-map";

const blocks: ContextBlock[] = [{ id: "s", label: "Prompt", kind: "system", tokens: 10_000 }, { id: "x", label: "Broken", kind: "file", tokens: NaN }, { id: "sum", label: "Summary", kind: "summary", tokens: 5000 }];
const before: ContextBlock[] = [blocks[0], { id: "chat", label: "Chat", kind: "chat", tokens: 60_000 }];
it("lists the parts, pins one and switches to the map before the compaction", () => {
  const onSelect = vi.fn();
  render(<ContextMap blocks={blocks} limit={100_000} onSelect={onSelect} compaction={{ before, summarized: ["chat"], summary: "sum" }} />);
  const names = () => screen.getAllByRole("listitem").map((l) => l.querySelector("button")!.getAttribute("aria-label"));
  expect(names()).toEqual(["Prompt, System, 10K tokens", "Summary, Summary, 5K tokens", "Free, 85K tokens"]);
  expect(screen.getByText("1 summarized, 0 dropped - 70K to 15K")).toBeTruthy();
  fireEvent.click(screen.getByRole("radio", { name: "Before" }));
  expect(names()).toEqual(["Prompt, System, 10K tokens", "Chat, Chat, 60K tokens", "Free, 30K tokens"]);
  fireEvent.click(screen.getByRole("button", { name: /^Chat/ }));
  expect(onSelect).toHaveBeenLastCalledWith(before[1]);
  expect(screen.getByRole("dialog", { hidden: true }).textContent).toContain("Summarized");
  fireEvent.click(screen.getByRole("button", { name: /^Free/ }));
  expect(onSelect).toHaveBeenLastCalledWith(null);
  expect(screen.queryByRole("dialog", { hidden: true })).toBeNull();
});
