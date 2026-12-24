import { fireEvent, render, screen, within } from "@testing-library/react";
import { expect, it, vi } from "vitest";
import { RootCauseTree, type Cause } from "../../src/components/root-cause-tree";

const failure: Cause = { id: "f", title: "Broken", children: [{ id: "a", title: "Network", status: "ruled-out", verdict: "All 200." }, { id: "b", title: "Config", gate: "and", status: "confirmed", children: [{ id: "c", title: "Wrong key", status: "confirmed" }, { id: "d", title: "No fallback", status: "open" }] }] };

it("walks the tree, shows evidence and offers a fix on root causes only", () => {
  const onAction = vi.fn();
  render(<RootCauseTree failure={failure} onAction={onAction} />);
  const top = screen.getByRole("treeitem", { name: /^Broken, Failed/ });
  top.focus();
  fireEvent.keyDown(top, { key: "ArrowDown" });
  fireEvent.keyDown(document.activeElement!, { key: "ArrowRight" });
  expect(document.activeElement?.getAttribute("aria-label")).toBe("Config, Confirmed, caused by all of the ones below together");
  fireEvent.click(screen.getByRole("treeitem", { name: "Network, Ruled out" }));
  expect(within(screen.getByRole("region", { name: /Evidence/ })).getByText("All 200.")).toBeTruthy();
  expect(screen.queryByRole("button", { name: "Fix it" })).toBeNull();
  fireEvent.keyDown(document.activeElement!, { key: "Escape" });
  fireEvent.click(screen.getByRole("button", { name: "Fix it" }));
  expect(onAction.mock.calls[0]).toEqual([failure.children![1].children![0], "fix"]);
});
