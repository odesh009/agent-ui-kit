import { render, screen } from "@testing-library/react";
import { expect, it } from "vitest";
import { AgentConsensus } from "../../src/components/agent-consensus";

const agents = ["a", "b", "c"].map((id) => ({ id, name: id.toUpperCase() }));
const options = [{ id: "x", label: "X" }, { id: "y", label: "Y" }];
const say = () => screen.getByRole("status").textContent;
it("counts votes, finds a majority and writes out who disagrees", () => {
  const { rerender } = render(<AgentConsensus agents={agents} options={options} round={1} votes={[{ agent: "a", option: "x" }, { agent: "b" }, { agent: "zz", option: "x" }, { agent: "c", option: "nope" }]} />);
  expect(say()).toBe("Round 1 · 1 of 3 answered");
  rerender(<AgentConsensus agents={agents} options={options} votes={[{ agent: "a", option: "x" }, { agent: "b", option: "x" }, { agent: "c", option: "y", reason: "it is safer" }]} />);
  expect(say()).toBe("2 of 3 agree");
  expect(screen.getByRole("list", { name: "Who disagrees" }).textContent).toBe("C disagrees: it is safer");
  rerender(<AgentConsensus agents={agents} options={options} quorum={0.9} votes={[{ agent: "a", option: "x" }, { agent: "b", option: "x" }, { agent: "c", option: "y" }]} />);
  expect(say()).toBe("No consensus");
});
