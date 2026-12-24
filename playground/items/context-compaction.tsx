import { useEffect, useState } from "react";
import type { Demo } from "../demos";
import { ContextCompaction, type ContextEntry } from "../../src/components/context-compaction";

const base: ContextEntry[] = [
  { id: "sys", kind: "system", label: "System prompt", tokens: 3200 },
  { id: "tools", kind: "tools", label: "14 tool definitions", tokens: 9800, apps: [{ name: "GitHub" }, { name: "Linear" }, { name: "Slack" }], total: 5 },
  { id: "u1", kind: "user", label: "The cart total is off by a cent", tokens: 1400 },
  { id: "f1", kind: "file", label: "src/cart/cart.ts", tokens: 38400 },
  { id: "t1", kind: "tool", label: "run_tests · 48 tests", tokens: 46300 },
  { id: "a1", kind: "assistant", label: "The rounding happens twice", tokens: 12100 },
  { id: "f2", kind: "file", label: "src/cart/money.ts", tokens: 41200 },
  { id: "t2", kind: "tool", label: "run_tests · 48 passed", tokens: 21000 },
];
const folded = ["u1", "f1", "t1", "a1"];
const after: ContextEntry[] = [...base.slice(0, 2), { id: "s1", kind: "summary", label: "Cart rounds twice, fix in money.ts", tokens: 4100, replaces: folded, before: 98200 }, ...base.slice(6)];
function Run(props: any) {
  const [step, setStep] = useState(0);
  useEffect(() => { const t = setTimeout(() => setStep((s) => (s + 1) % 6), step === 3 ? 1800 : step === 5 ? 5000 : 1600); return () => clearTimeout(t); }, [step]);
  return <ContextCompaction {...props} entries={step >= 4 ? after : base.slice(0, 5 + Math.min(step, 3))} compacting={step === 3 ? folded : []} onCompact={() => { props.onCompact?.(); setStep(3); }} />;
}
export default { component: ContextCompaction, props: { title: "Fix the cart total", model: "Fast model", limit: 200_000 }, render: (p) => <Run {...p} /> } satisfies Demo;
