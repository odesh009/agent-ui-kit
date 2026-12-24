import { useState } from "react";
import type { Demo } from "../demos";
import { PromptHistory, type PromptHistoryProps, type PromptTurn } from "../../src/components/prompt-history";

const turns: PromptTurn[] = [
  { id: "t1", prompt: "Draft a launch email for our new pricing", files: ["Pricing launch/", "launch-email.docx", "pricing.xlsx"], cost: 0.04 },
  { id: "t2", parent: "t1", prompt: "Make it shorter", files: ["launch-email.docx"], cost: 0.02 },
  { id: "t3", parent: "t2", prompt: "Add a chart that compares the three plans side by side", files: ["plans-compared-side-by-side.pdf"], cost: 0.03, status: "failed" },
  { id: "t4", parent: "t1", prompt: "Make it more playful", files: ["launch-email.docx"], cost: 0.02 },
  { id: "t5", parent: "t4", prompt: "Write the subject lines too", status: "stopped", cost: 0.01 },
  { id: "t6", parent: "t4", prompt: "Write five subject lines and a preview text", files: ["subject-lines.csv", "launch-email.docx"], status: "writing" },
];

/** Keeps the turns, as a chat would */
function Chat({ turns: initial, head: first, onEdit, onOpen, ...rest }: PromptHistoryProps) {
  const [list, setList] = useState(initial);
  const [head, setHead] = useState(first);
  return (
    <PromptHistory {...rest} turns={list} head={head}
      onEdit={(turn, prompt) => {
        const id = `n${list.length}`;
        setList([...list.map((t) => (t.status === "writing" ? { ...t, status: "stopped" as const } : t)), { id, prompt, parent: turn.parent, status: "writing", files: turn.files }]);
        setHead(id);
        onEdit?.(turn, prompt);
      }}
      onOpen={(turn) => {
        let last = turn;
        for (let next; (next = list.filter((t) => t.parent === last.id).at(-1)); ) last = next;
        setHead(last.id);
        onOpen?.(turn);
      }} />
  );
}

export default { component: PromptHistory, props: { turns, head: "t6", chat: "Launch email", agent: { id: "writer", name: "Writer" } }, render: (p) => <Chat {...p} /> } satisfies Demo;
