import { useEffect, useState } from "react";
import { PlanVsActual, type PlanStep, type PlanVsActualProps } from "../../src/components/plan-vs-actual";
import type { Demo } from "../demos";

const steps: PlanStep[] = [ { id: "brief", title: "Read the brief", plan: 20000, start: 0, end: 16000 }, { id: "layout", title: "Build the layout", plan: 40000, deps: ["brief"], start: 17000, end: 71000 }, { id: "copy", title: "Write the copy", plan: 30000, deps: ["brief"], start: 17000 }, { id: "stripe", title: "Wire up Stripe", plan: 45000, deps: ["layout"], start: 72000 }, { id: "test", title: "Test checkout", plan: 25000, deps: ["stripe", "copy"] }, { id: "ship", title: "Ship it", plan: 10000, deps: ["test"] } ];
/** The copy runs over and finishes, the rest moves along */
function Run(props: PlanVsActualProps) {
  const [now, setNow] = useState(props.now);
  useEffect(() => { if (now >= 112000) return; const timer = setTimeout(() => setNow(now + 1000), 1000); return () => clearTimeout(timer); }, [now]);
  return <PlanVsActual {...props} now={now} steps={props.steps.map((s) => (s.id === "copy" && now > 90000 ? { ...s, end: 90000 } : s))} />;
}
export default { component: PlanVsActual, props: { task: "Ship the pricing page", now: 82000, steps }, render: (p) => <Run {...p} /> } satisfies Demo;
