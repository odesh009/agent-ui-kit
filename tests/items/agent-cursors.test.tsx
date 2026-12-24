import { fireEvent, render, screen } from "@testing-library/react";
import { expect, it, vi } from "vitest";
import { AgentCursors, acceptSuggestion } from "../../src/components/agent-cursors";

const blocks = [{ id: "p", text: "We lose 41% of the week." }, { id: "t", kind: "table" as const, rows: [[{ id: "c", text: "Owner" }]] }];
const s = (id: string, at: number, remove?: string, insert?: string, block = "p") => ({ id, agent: "r", block, at, remove, insert });
it("writes a suggestion and moves the others along", () => {
  const r = acceptSuggestion(blocks, [s("1", 8, "41%", "a third"), s("2", 19, "week", "month"), s("3", 9, "1"), s("4", 0, "We", "Teams")], "1");
  expect(r.blocks[0].text).toBe("We lose a third of the week.");
  expect(r.suggestions.map((x) => [x.id, x.at])).toEqual([["2", 23], ["4", 0]]);
  expect(acceptSuggestion(r.blocks, r.suggestions, "2").blocks[0].text).toBe("We lose a third of the month.");
  expect(acceptSuggestion(blocks, [s("5", 5, undefined, "s", "c")], "5").blocks[1].rows![0][0].text).toBe("Owners");
  expect(blocks[0].text).toBe("We lose 41% of the week.");
});
it("opens a window on focus, answers, and follows an agent", () => {
  const onReject = vi.fn(), onFollowingChange = vi.fn(), one = s("1", 8, undefined, "38% ");
  render(<AgentCursors agents={[{ id: "r", name: "Researcher" }]} blocks={blocks} suggestions={[one]} cursors={{ r: { block: "p", doing: "Reading" } }} onReject={onReject} onFollowingChange={onFollowingChange} />);
  fireEvent.focus(screen.getByLabelText("Researcher suggests adding: 38%"));
  fireEvent.click(screen.getByText("Reject"));
  expect(onReject).toHaveBeenCalledWith(one);
  fireEvent.click(screen.getByLabelText("Researcher, Reading"));
  expect(onFollowingChange).toHaveBeenCalledWith("r");
});
