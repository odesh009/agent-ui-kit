import type { Demo } from "../demos";
import { AgentSequence, type SeqMessage, type SeqParticipant } from "../../src/components/agent-sequence";
import { Mark } from "../../src/lib/core";

const participants: SeqParticipant[] = [
  { id: "you", name: "You", kind: "person" },
  { id: "lead", name: "Lead", model: "Claude Opus", description: "Plans the fix and hands out the work." },
  { id: "research", name: "Researcher", model: "Claude Sonnet", description: "Finds causes in code and logs." },
  { id: "coder", name: "Coder", model: "Claude Sonnet", description: "Writes the patch and its tests." },
  { id: "github", name: "GitHub", kind: "tool", logo: <Mark name="GitHub" size={16} /> },
];
const messages: SeqMessage[] = [
  { id: "m1", from: "you", to: "lead", label: "Fix the checkout crash", at: 0 },
  { id: "m2", from: "lead", to: "lead", label: "Plan: find, patch, ship", at: 2_000 },
  { id: "m3", from: "lead", to: "research", label: "Find the cause", at: 3_000 },
  { id: "m4", from: "research", to: "github", label: 'search_code("emptyCart")', at: 5_000, frame: "par", detail: '{ "query": "emptyCart", "repo": "shop/web" }' },
  { id: "m5", from: "research", to: "github", label: "list_commits(cart.ts)", at: 5_200, frame: "par" },
  { id: "m6", from: "github", to: "research", label: "3 matches", kind: "reply", replyTo: "m4", at: 6_000 },
  { id: "m7", from: "github", to: "research", label: "502 Bad Gateway", kind: "reply", replyTo: "m5", status: "failed", at: 7_400, detail: "The request timed out after 2 s." },
  { id: "m8", from: "research", to: "lead", label: "Null total in cart.ts:42", kind: "reply", replyTo: "m3", at: 11_000 },
  { id: "m9", from: "lead", to: "coder", label: "Guard the empty cart", at: 12_000 },
  { id: "m10", from: "coder", to: "github", label: "open_pull_request", at: 31_000 },
  { id: "m11", from: "lead", to: "you", label: "Merge #482?", status: "waiting", at: 34_000 },
];
export default { component: AgentSequence, props: { title: "Fix the checkout crash", participants, messages, running: true } } satisfies Demo;
