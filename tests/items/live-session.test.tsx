import { fireEvent, render, screen } from "@testing-library/react";
import { expect, it, vi } from "vitest";
import { LiveSession } from "../../src/blocks/live-session";

const agents = [{ id: "r", name: "Researcher" }, { id: "w", name: "Writer" }];
const steps = [{ id: "1", title: "Compare", agent: "r" }, { id: "2", title: "Draft", agent: "w" }, { id: "2", title: "Again" }, { id: "3", title: "Decide", agent: "you" }];
const row = (text: string) => screen.getByText(text).closest("li")!;

it("fades the steps of the others while an agent is picked", () => {
  const onFocus = vi.fn();
  render(<LiveSession agents={agents} messages={[]} steps={steps} task="Launch" onFocusAgentChange={onFocus} />);
  expect(screen.getByRole("region", { name: "Launch" })).toBeTruthy();
  expect(screen.queryByText("Again")).toBeNull();
  expect(row("Decide").dataset.who).toBe("You");
  fireEvent.click(screen.getByRole("button", { name: "Writer" }));
  expect(onFocus).toHaveBeenCalledWith("w");
  expect([row("Compare"), row("Draft"), row("Decide")].map((r) => r.hasAttribute("data-off"))).toEqual([true, false, true]);
  fireEvent.keyDown(screen.getByRole("button", { name: "Writer" }), { key: "Escape" });
  expect(row("Compare").hasAttribute("data-off")).toBe(false);
});
