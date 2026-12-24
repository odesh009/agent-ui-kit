import { fireEvent, render, screen } from "@testing-library/react";
import { expect, it } from "vitest";
import { RepoMap } from "../../src/components/repo-map";

it("names conflicts, walks files with the arrows and picks an agent", () => {
  render(<RepoMap files={[{ path: "a/x.ts", lines: 10, edits: [{ agent: "one", added: 4, removed: 1 }] }, { path: "a/y.ts", lines: NaN }, { path: "a/y.ts", lines: 5 }]}
    agents={[{ id: "one", name: "One", file: "a/x.ts" }, { id: "two", name: "Two", file: "a/x.ts" }]} />);
  const x = screen.getByRole("button", { name: "a/x.ts, 10 lines, conflict, One and Two editing, changed by One, 4 added, 1 removed" });
  x.focus();
  fireEvent.keyDown(x, { key: "ArrowRight" });
  expect(document.activeElement?.getAttribute("aria-label")).toBe("a/y.ts, 1 lines");
  const agent = screen.getByRole("button", { name: "One, 1 file" });
  fireEvent.click(agent);
  expect(agent.getAttribute("aria-pressed")).toBe("true");
});
