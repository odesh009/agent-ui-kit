import { useEffect, useState } from "react";
import type { Demo } from "../demos";
import { ConfidenceGate, type GateDecision } from "../../src/components/confidence-gate";

const said = [["Charged twice for my order", "I see two payments of $38.00 for order #4821 on my card.", "refund", "Intercom"], ["Where is my parcel?", "Tracking has said 'in transit' for nine days now.", "shipping", "Email"], ["Change my plan", "Can we move to yearly billing before the next invoice?", "billing", "Intercom"]];
const make = (i: number): GateDecision => { const r = Math.abs(Math.sin(i * 12.9898) * 43758.5453) % 1, score = 0.995 - r * 0.44, [title, text, value, name] = said[i % 3]; return { id: `t_${4700 + i}`, score, correct: i % 11 === 5 ? undefined : Math.abs(Math.sin(i * 7.7)) < 0.35 + score * 0.68, title, text, source: { name }, output: { name: "intent", value } }; };
function Run(props: any) {
  const [n, setN] = useState(80);
  useEffect(() => { const t = setInterval(() => setN((x) => x + 1), 3600); return () => clearInterval(t); }, []);
  return <ConfidenceGate {...props} decisions={Array.from({ length: 80 }, (_, i) => make(n - 80 + i))} />;
}
export default { component: ConfidenceGate, props: { model: { id: "intent-reader", name: "Intent reader", subtitle: "Reads the intent, typed" }, auto: { label: "On its own", via: "Refund, reply or route" }, review: { label: "Human review", via: "Support team" } }, skip: ["threshold"], render: (p) => <Run {...p} /> } satisfies Demo;
