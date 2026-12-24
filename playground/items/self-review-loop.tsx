import { useEffect, useState } from "react";
import type { Demo } from "../demos";
import { SelfReviewLoop, type ReviewRound, type SelfReviewLoopProps } from "../../src/components/self-review-loop";

const rounds: ReviewRound[] = [
  { id: "r1", draft: "wrote the first draft, 182 words", critique: "Too long, no price in the subject", score: 58 },
  { id: "r2", draft: "cut it to 96 words, price in the subject", critique: "Tone too formal for our list", score: 74 },
  { id: "r3", draft: "rewrote the opening in our voice", critique: "Clear, warm and on brand", score: 91 },
];
/** Plays the loop: writing, reviewing, scored, next round */
function Loop({ rounds: all, ...rest }: SelfReviewLoopProps) {
  const [step, setStep] = useState(5);
  const last = all.length * 3 - 1;
  useEffect(() => {
    const timer = setTimeout(() => setStep(step >= last ? 0 : step + 1), step >= last ? 5000 : step % 3 === 2 ? 900 : 2000);
    return () => clearTimeout(timer);
  }, [step, last]);
  const shown = all.slice(0, Math.floor(step / 3) + 1).map((r, i, list) => (i < list.length - 1 || step % 3 === 2 ? r : { id: r.id, draft: step % 3 ? r.draft : "", phase: step % 3 ? ("reviewing" as const) : ("writing" as const) }));
  return <SelfReviewLoop {...rest} rounds={shown} />;
}
export default { component: SelfReviewLoop, props: { rounds, writer: { id: "writer", name: "Writer" }, critic: { id: "critic", name: "Critic" }, threshold: 85, maxRounds: 5, task: "Launch email for Pricing v2" }, render: (p) => <Loop {...p} /> } satisfies Demo;
