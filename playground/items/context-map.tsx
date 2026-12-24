import type { Demo } from "../demos";
import { ContextMap, type ContextBlock } from "../../src/components/context-map";

const stable: ContextBlock[] = [
  { id: "system", label: "System prompt", kind: "system", tokens: 6200 },
  { id: "tools", label: "Tool definitions", kind: "tools", tokens: 14800, items: [{ label: "read_file" }, { label: "run_tests" }, { label: "web_search" }] },
  { id: "memory", label: "Memory", kind: "memory", tokens: 5400 },
  { id: "spec", label: "checkout.spec.ts", kind: "file", tokens: 18200, detail: "Read at 0:09" },
];
const recent: ContextBlock[] = [{ id: "chat", label: "Chat", kind: "chat", tokens: 21000 }, { id: "last", label: "Last test run", kind: "result", tokens: 9400 }];
export default {
  component: ContextMap, bind: { onViewChange: "view" },
  props: {
    limit: 200_000, model: "Large model", view: "after",
    agents: [{ id: "fixer", name: "Fixer" }, { id: "reviewer", name: "Reviewer", limit: 400_000 }],
    blocks: [...stable, { id: "summary", label: "Summary of 38 turns", kind: "summary", tokens: 7600 }, ...recent],
    compaction: { before: [...stable, { id: "turns", label: "Turns 1–38", kind: "chat", tokens: 62000 }, { id: "runs", label: "Test runs · 20×", kind: "result", tokens: 31400 }, { id: "diff", label: "Old diff", kind: "file", tokens: 12800 }, ...recent], summarized: ["turns", "runs"], dropped: ["diff"], summary: "summary" },
  },
} satisfies Demo;
