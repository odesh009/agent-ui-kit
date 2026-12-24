import { AgentOverlapMap, type OverlapConflict, type OverlapPerson } from "../../src/components/agent-overlap-map";
import { Mark } from "../../src/lib/core";
import type { Demo } from "../demos";

const people: OverlapPerson[] = [{ id: "priya", name: "Priya Nair", note: "Pricing page and plan limits" }, { id: "lena", name: "Lena Vogel", note: "Billing emails" }, { id: "kit", name: "🦊 Kit Fox", note: "Design tokens" }, { id: "omar", name: "Omar Haddad", note: "Checkout" }, { id: "jonas", name: "Jonas Weber", note: "Onboarding flow" }, { id: "yuki", name: "Yuki Sato" }];
const side = (personId: string, agentName: string, harness: string) => ({ personId, agentName, harness }), P = side("priya", "Claude Code", "claude-code"), L = side("lena", "Codex", "codex"), K = side("kit", "Claude Code", "claude-code"), O = side("omar", "Gemini CLI", "gemini"), P2 = side("priya", "Codex", "codex");
const conflicts: OverlapConflict[] = [
  { id: "c3", label: "Same work", title: "Omar's and Priya's agents both build a coupon field", severity: "medium", sides: [O, P2] }, { id: "c1", label: "Contradicts", title: "Priya's agent raises the Pro limit to 50 seats while Lena's keeps 25 in the emails", severity: "high", sides: [P, L] },
  { id: "c2", label: "Same files", title: "Three agents edit checkout/summary.tsx", severity: "medium", sides: [P, K, O] }, { id: "c4", label: "Out of sync", title: "Kit's agent works on tokens from last week", severity: "low", sides: [K, L] },
];
const harnesses = { "claude-code": { name: "Claude Code", logo: <Mark name="Claude" size={13} /> }, codex: { name: "Codex", logo: <Mark name="OpenAI" size={13} /> }, gemini: { name: "Gemini CLI", logo: <Mark name="Gemini" size={13} /> } };
export default { component: AgentOverlapMap, props: { people, conflicts, harnesses }, skip: ["onHighlightConflict"] } satisfies Demo;
