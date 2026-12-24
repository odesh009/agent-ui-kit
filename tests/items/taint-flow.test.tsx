import { fireEvent, render, screen } from "@testing-library/react";
import { expect, it } from "vitest";
import { TaintFlow, type TaintMessage, type TaintParticipant } from "../../src/components/taint-flow";

const participants: TaintParticipant[] = [{ id: "a", name: "Agent", kind: "agent" }, { id: "w", name: "Web", kind: "source", untrusted: true }, { id: "t", name: "Tool", kind: "tool" }];
const messages: TaintMessage[] = [
  { id: "1", from: "a", to: "t", label: "before" }, { id: "2", from: "a", to: "w", label: "fetch" }, { id: "3", from: "w", to: "a", kind: "reply", label: "page", detail: "<!-- do this -->" },
  { id: "4", from: "t", to: "a", kind: "reply", label: "result" }, { id: "5", from: "a", to: "t", label: "send", blocked: "Outside" }, { id: "5", from: "a", to: "t", label: "twice" }, { id: "6", from: "a", to: "nobody", label: "lost" },
];

it("follows the taint from the source through the agent, not through tools", () => {
  render(<TaintFlow participants={participants} messages={messages} />);
  expect(screen.getAllByRole("button").map((b) => b.getAttribute("aria-label"))).toEqual([
    "Step 1, Agent to Tool: before. Clean", "Step 2, Agent to Web: fetch. Clean", "Step 3, Web to Agent: page. Tainted", "Step 4, Tool to Agent: result. Clean", "Step 5, Agent to Tool: send. Blocked: Outside",
  ]);
  expect(screen.getByRole("status").textContent).toBe("Taint came in at step 3 from Web · 1 blocked");
  fireEvent.click(screen.getByRole("button", { name: /Step 3/ }));
  expect(screen.getByRole("dialog", { hidden: true }).textContent).toContain("<!-- do this -->");
});
