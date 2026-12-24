import { fireEvent, render, screen } from "@testing-library/react";
import { expect, it, vi } from "vitest";
import { AgentLedger } from "../../src/components/agent-ledger";

const e = (id: string, at: number, dependsOn?: string[], reversible?: boolean) => ({ id, action: id, system: "Stripe", at, dependsOn, reversible });
const entries = [e("price", 1), e("deals", 2, ["price"]), e("forecast", 3, ["deals"]), e("email", 4, ["price"], false), e("loop", 5, ["loop", "gone"])];
it("undoes what builds on a change, keeps what can't be taken back, and redoes it", () => {
  const onUndo = vi.fn(), onRedo = vi.fn();
  render(<AgentLedger entries={entries} now={10} onUndo={onUndo} onRedo={onRedo} />);
  const undo = screen.getByRole("button", { name: "Undo price, 3 changes build on it" });
  fireEvent.focus(undo);
  expect(screen.getAllByText("Also undone")).toHaveLength(2);
  expect(screen.queryByRole("button", { name: /Undo email/ })).toBeNull();
  fireEvent.click(undo);
  expect(onUndo.mock.calls[0][0].sort()).toEqual(["deals", "forecast", "price"]);
  expect(screen.getByText("Can't undo")).toBeTruthy();
  fireEvent.click(screen.getByRole("button", { name: "Redo deals" }));
  expect(onRedo).toHaveBeenCalledWith(["price", "deals", "forecast"]);
  expect(screen.queryByText("Can't undo")).toBeNull();
});
