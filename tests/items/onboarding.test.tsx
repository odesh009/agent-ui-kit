import { fireEvent, render, screen } from "@testing-library/react";
import { expect, it, vi } from "vitest";
import { OnboardingScreen } from "../../src/screens/onboarding";

vi.setConfig({ testTimeout: 30_000 });

it("walks through the steps and hands everything over", () => {
  const complete = vi.fn(), go = vi.fn();
  render(<OnboardingScreen defaultStep={1} onComplete={complete} onNavigate={go} />);
  const name = screen.getByLabelText("Workspace name");
  fireEvent.change(name, { target: { value: "" } });
  fireEvent.submit(name.closest("form")!);
  expect(screen.getByText("Give your workspace a name")).toBeTruthy();
  fireEvent.change(name, { target: { value: "Café Nørd" } });
  fireEvent.submit(name.closest("form")!);
  fireEvent.click(screen.getByLabelText("Connect GitHub"));
  fireEvent.click(screen.getByText("Continue"));
  fireEvent.click(screen.getByText("Skip"));
  fireEvent.keyDown(screen.getAllByRole("radio")[0], { key: "ArrowRight" });
  fireEvent.click(screen.getByText("Create agent"));
  expect(complete).toHaveBeenCalledOnce();
  expect(complete.mock.lastCall![0]).toMatchObject({ workspace: "Café Nørd", slug: "cafe-n-rd", template: "scribe", invites: ["jamie@acme.com"] });
  expect(complete.mock.lastCall![0].tools).toHaveLength(3);
  fireEvent.click(screen.getByText("Start a chat"));
  expect(go).toHaveBeenCalledWith("Chat");
});
