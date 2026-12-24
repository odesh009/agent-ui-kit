import { useEffect, useState } from "react";
import { AgentBoard, type BoardUpdate } from "../../src/components/agent-board";
import type { Demo } from "../demos";

const agents = [{ id: "claude", name: "Claude Code", tone: "orange" }, { id: "codex", name: "Codex", tone: "blue" }, { id: "triage", name: "Triage bot", tone: "purple" }, { id: "docs", name: "Docs agent", tone: "teal" }];
const projects = [
  { id: "billing", name: "billing-api", source: { name: "GitHub" }, needs: { agent: "claude", text: "Sign off the Stripe v2 migration" } },
  { id: "design", name: "Design system", source: { name: "GitHub" } },
  { id: "support", name: "Support inbox", source: { name: "Intercom" } },
  { id: "site", name: "Docs site", source: { name: "Notion" } },
];
const outputs = [{ id: "prs", name: "Pull requests" }, { id: "replies", name: "Replies" }, { id: "pages", name: "Pages" }];
const updates: BoardUpdate[] = [
  { id: "u1", agent: "codex", project: "billing", text: "Opened PR #598, retry failed webhooks", output: "prs", ref: "#598" },
  { id: "u2", agent: "triage", project: "support", text: "Answered 14 billing tickets", output: "replies", ref: "#4812" },
  { id: "u3", agent: "claude", project: "billing", text: "Drafted the Stripe v2 migration", output: "prs", ref: "#601" },
  { id: "u4", agent: "claude", project: "design", text: "Opened PR #603, focus rings for menus", output: "prs", ref: "#603" },
  { id: "u5", agent: "docs", project: "site", text: "Rewrote the quickstart", output: "pages", ref: "Quickstart" },
  { id: "u6", agent: "docs", project: "support", text: "Turned a long thread into a help page", output: "pages", ref: "Refunds" },
];
const next = [["codex", "design", "Moved the tokens to one file", "prs"], ["triage", "support", "Sorted 9 new tickets", "replies"], ["docs", "site", "Added a page on webhooks", "pages"], ["claude", "design", "Fixed the dialog on small screens", "prs"]];
function Live({ updates: initial, onHighlight, ...rest }: any) {
  const [list, setList] = useState<BoardUpdate[]>(initial);
  const [hot, setHot] = useState<string | null>(null);
  useEffect(() => { const t = setInterval(() => setList((l) => { const [agent, project, text, output] = next[l.length % 4]; return l.length > 40 ? l : [...l, { id: `n${l.length}`, agent, project, text, output, ref: `#${604 + l.length}` }]; }), 3200); return () => clearInterval(t); }, []);
  return <AgentBoard {...rest} updates={list} highlight={hot} onHighlight={(id) => { setHot(id); onHighlight?.(id); }} />;
}
export default { component: Live, props: { agents, projects, outputs, updates, leads: [{ id: "lead", name: "Orchestrator", agents: ["claude", "codex", "triage", "docs"] }], destinations: [{ id: "prod", name: "Production", from: ["prs", "pages"] }, { id: "customers", name: "Customers", from: ["replies"] }] } } satisfies Demo;
