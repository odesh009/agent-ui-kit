import { act, fireEvent, render } from "@testing-library/react";
import { expect, it, vi } from "vitest";
import { AgentSkillsScreen, agentSkillsParse } from "../../src/screens/agent-skills";

vi.setConfig({ testTimeout: 30_000 });

it("keeps the ring until the promise settles, then moves the skill to Installed", async () => {
  vi.useFakeTimers();
  let settle = () => {};
  const onInstall = vi.fn(() => new Promise<void>((r) => { settle = r; }));
  const { container } = render(<AgentSkillsScreen onInstall={onInstall} />);
  const names = (part: string) => container.querySelector(`[data-part="${part}"]`)!.textContent;
  fireEvent.click(container.querySelector('[aria-label="Install Slide deck"]')!);
  await act(async () => { await vi.advanceTimersByTimeAsync(3000); });
  expect(onInstall).toHaveBeenCalledWith("deck");
  expect(names("discover")).toContain("Slide deck");
  await act(async () => { settle(); await vi.advanceTimersByTimeAsync(600); });
  expect(names("installed")).toContain("Slide deck");
  vi.useRealTimers();
});

it("reads a SKILL.md", () => {
  expect(agentSkillsParse("---\nname: \"Weekly report\"\ndescription: Sums up the week\n---\n# Title\n1. Collect\n- Write\n")).toEqual({ name: "Weekly report", description: "Sums up the week", steps: "Collect\nWrite" });
});
