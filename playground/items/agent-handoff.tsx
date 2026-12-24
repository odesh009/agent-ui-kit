import { useEffect, useState } from "react";
import { AgentHandoff, type Handoff, type HandoffTask } from "../../src/components/agent-handoff";
import { Mark } from "../../src/lib/core";
import type { Demo } from "../demos";

const logo = <Mark name="Notion" size={14} />;
const agents = [{ id: "research", name: "Researcher", model: "Opus 5.5", description: "Finds sources and quotes" }, { id: "writer", name: "Writer", model: "GPT-5", description: "Turns notes into a draft" }, { id: "editor", name: "Editor", model: "Sonnet 5.5", description: "Checks facts and tone" }];
const handoffs: Handoff[] = [
  { id: "launch-1", from: "research", to: "writer", task: "Launch post", items: [{ id: "brief", label: "launch-brief.md", kind: "file" }, { id: "rivals", label: "4 competitor pages", kind: "source" }, { id: "quotes", label: "3 user quotes", kind: "note", lost: true, why: "Over the writer's context budget" }] },
  { id: "faq-1", from: "research", to: "writer", task: "Help center FAQ", items: [{ id: "top", label: "Top 20 questions", kind: "fact" }] },
  { id: "faq-2", from: "writer", to: "editor", task: "Help center FAQ", items: [{ id: "draft", label: "faq-draft.md", kind: "file" }, { id: "tone", label: "Keep it informal", kind: "decision", lost: true, why: "The writer didn't mention it" }] },
];
const tasks: HandoffTask[] = [
  { id: "launch", title: "Launch post", logo, status: "working", agent: "writer", note: "Drafting the second section" },
  { id: "faq", title: "Help center FAQ", logo, status: "warning", agent: "editor", note: "Two answers contradict each other" },
  { id: "pricing", title: "Pricing page copy", logo, status: "todo" }, { id: "mail", title: "Launch email", logo, status: "todo" },
];
function Live({ handoffs: h0, tasks: t0, onAssign, onRestore, ...rest }: any) {
  const [h, setH] = useState<Handoff[]>(h0), [t, setT] = useState<HandoffTask[]>(t0);
  useEffect(() => { const x = setTimeout(() => { setH((l) => [...l, { id: "launch-2", from: "writer", to: "editor", task: "Launch post", items: [{ id: "d", label: "launch-post.md", kind: "file" }, { id: "b", label: "launch-brief.md", kind: "file" }] }]); setT((l) => l.map((k) => (k.id === "launch" ? { ...k, agent: "editor", note: "Checking the numbers" } : k))); }, 2500); return () => clearTimeout(x); }, []);
  return <AgentHandoff {...rest} handoffs={h} tasks={t} onAssign={(task, a) => { onAssign?.(task, a); setT((l) => l.map((k) => (k.id === task.id ? { ...k, status: "working", agent: a.id, note: `Given to ${a.name} by you` } : k))); }}
    onRestore={(x, i) => { onRestore?.(x, i); setH((l) => l.map((k) => (k.id === x.id ? { ...k, items: k.items.map((j) => (j.id === i.id ? { ...j, lost: false } : j)) } : k))); }} />;
}
export default { component: Live, props: { agents, handoffs, tasks } } satisfies Demo;
