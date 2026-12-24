import { HandoffRelay } from "../../src/components/handoff-relay";
import type { Demo } from "../demos";

export default { component: HandoffRelay, props: { title: "Handoff Relay", task: "Summarize churn drivers from Q2 tickets", autoPlay: true, speed: 1,
  agents: [{ id: "triage", name: "Triage", role: "Router", model: "Haiku 5.5", doing: "is classifying the request" }, { id: "researcher", name: "Researcher", role: "Analyst", model: "Opus 5.5", doing: "is pulling 6 sources" }, { id: "writer", name: "Writer", role: "Author", model: "Sonnet 5.5", doing: "is drafting the summary" }, { id: "reviewer", name: "Reviewer", role: "Checks facts", model: "Opus 5.5", doing: "is checking every number" }],
  events: [
    { at: 0, agent: "triage", text: "Run started", cost: 0.001 }, { at: 1800, agent: "triage", to: "researcher", text: "classified as research" }, { at: 3200, agent: "researcher", text: "Searched 412 tickets", cost: 0.04 }, { at: 4600, agent: "researcher", text: "6 sources shortlisted", cost: 0.02 }, { at: 5100, agent: "researcher", to: "writer", text: "6 sources attached" },
    { at: 7400, agent: "writer", text: "Draft ready", cost: 0.03 }, { at: 7900, agent: "writer", to: "reviewer", text: "draft attached" }, { at: 9300, agent: "reviewer", to: "writer", text: "one number is off" }, { at: 10800, agent: "writer", to: "reviewer", text: "number corrected" }, { at: 12600, agent: "reviewer", text: "Approved", note: "draft signed off", end: "approved", cost: 0.02 } ] } } satisfies Demo;
