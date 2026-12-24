import { useState } from "react";
import { DecisionCard, type Decision, type DecisionCardProps } from "../../src/components/decision-card";
import type { Demo } from "../demos";

const all: Decision[] = [
  { id: "queue", task: "Ingest pipeline", question: "Which queue should the ingest service use?", options: [
    { id: "kafka", title: "Kafka", summary: "A durable log – a day of events to replay", recommended: true },
    { id: "sqs", title: "SQS", summary: "Managed, nothing to run – but no replay" },
    { id: "pg", title: "Postgres queue", summary: "The database you already have" } ] },
  { id: "layout", task: "Pricing page", kind: "pick", question: "Which layout should I build out?", options: [
    { id: "a", title: "Stacked", summary: "One plan per row", blocks: ["title", "text", "text", "button"] },
    { id: "b", title: "Side by side", summary: "Plans next to each other", blocks: ["title", "columns", "button"], recommended: true },
    { id: "c", title: "Picture first", summary: "Hero, then plans", blocks: ["image", "title", "text"] } ] },
  { id: "deploy", task: "Release 4.2", kind: "approval", question: "Deploy release 4.2 to production now?", facts: [{ label: "Changes", value: "14 commits, 2 migrations" }, { label: "Tests", value: "842 passed" }, { label: "Rollback", value: "One click, about 2 min" }] },
];
function Chat(props: DecisionCardProps) {
  const [open, setOpen] = useState(props.decisions);
  return <DecisionCard {...props} decisions={open} onDecide={(id, answer) => { props.onDecide?.(id, answer); setOpen((list) => list.filter((d) => d.id !== id)); }} />;
}
export default { component: DecisionCard, props: { decisions: all, defaultFolded: false }, render: (p) => <Chat {...p} /> } satisfies Demo;
