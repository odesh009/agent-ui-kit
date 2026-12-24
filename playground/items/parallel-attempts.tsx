import { useEffect, useState } from "react";
import { ParallelAttempts, type Attempt, type ParallelAttemptsProps } from "../../src/components/parallel-attempts";
import type { Demo } from "../demos";

/** The running attempt finishes after a while and takes the lead */
function Race(props: ParallelAttemptsProps) {
  const [tests, setTests] = useState(9);
  useEffect(() => { if (tests >= 20) return; const timer = setTimeout(() => setTests(tests + 1), 700); return () => clearTimeout(timer); }, [tests]);
  const attempts = props.attempts.map((a): Attempt => (a.status !== "running" ? a : tests < 20 ? { ...a, progress: tests / 20, step: `Running tests ${tests}/20` } : { ...a, status: "done", score: 97, note: "20/20 runs green, no mocks", took: 184000, cost: 0.41 }));
  return <ParallelAttempts {...props} attempts={attempts} />;
}
export default { component: ParallelAttempts, props: { task: "Fix the flaky checkout test", attempts: [
  { id: "a", name: "Opus", approach: "Add a retry with backoff", status: "running", progress: 0.45, step: "Running tests 9/20" }, { id: "b", name: "GPT-6 Sol", approach: "Mock the payment API", status: "done", score: 94, note: "20/20 runs green", took: 125000, cost: 0.27 },
  { id: "c", name: "Gemini", approach: "Wait for the network to settle", status: "done", score: 71, note: "17/20 runs green, slower", took: 98000, cost: 0.12 }, { id: "d", name: "Haiku", approach: "Raise the timeout", status: "failed", progress: 0.6, note: "Still times out on CI", took: 41000, cost: 0.03 } ] }, render: (p) => <Race {...p} /> } satisfies Demo;
