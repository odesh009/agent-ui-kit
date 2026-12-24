import { AgentBranches } from "../../src/components/agent-branches";
import type { Demo } from "../demos";

export default {
  component: AgentBranches,
  props: {
    title: "Q4 market report", duration: 44,
    agents: [
      { id: "lead", name: "Report lead" },
      { id: "market", name: "Market research", parent: "lead", start: 6.5, summary: 2400 },
      { id: "rivals", name: "Competitors", parent: "lead", start: 6.5, summary: 3100 },
      { id: "survey", name: "Survey reader", parent: "market", start: 11, summary: 1800 },
      { id: "charts", name: "Charts", parent: "lead", start: 32.5, summary: 900 },
    ],
    tasks: [
      { id: "t1", agent: "lead", label: "Plan", start: 0, end: 6, tokens: 4000 },
      { id: "t2", agent: "market", label: "Read 12 sources", start: 7.5, end: 22, tokens: 96000, tool: "Web search" },
      { id: "t3", agent: "rivals", label: "Compare pricing", start: 7.5, end: 20, tokens: 54000 },
      { id: "t4", agent: "rivals", label: "Check changelogs", start: 21, end: 28, tokens: 162000, failed: true },
      { id: "t5", agent: "survey", label: "Read 900 answers", start: 12, end: 19, tokens: 119000 },
      { id: "t6", agent: "lead", label: "Outline", start: 29.5, end: 32, tokens: 2000 },
      { id: "t7", agent: "charts", label: "Draw 4 charts", start: 33.5, end: 39, tokens: 18000 },
      { id: "t8", agent: "lead", label: "Write the draft", start: 40, end: 44, tokens: 14000 },
    ],
  },
} satisfies Demo;
