import { useEffect, useState } from "react";
import type { Demo } from "../demos";
import { RunControls, type RunControlsProps, type RunControlsStatus } from "../../src/components/run-controls";

const text = "Three days in Lisbon works well in October. Stay near Príncipe Real: it is quiet at night, and most things are a walk away.\n\nDay one is for Alfama and the castle, early, before the tour buses. Day two takes the train to Sintra, with lunch at the market. Day three is slow, with the tile museum in the morning and the river at sunset.\n\nThe whole trip comes to about €640 per person with flights.";

/** A run that really stops, resumes, takes notes and works through its queue */
function Run(props: RunControlsProps) {
  const [prompt, setPrompt] = useState(props.prompt);
  const [length, setLength] = useState(150);
  const [status, setStatus] = useState<RunControlsStatus>("running");
  const [steers, setSteers] = useState(props.steers ?? []);
  const [queue, setQueue] = useState(props.queue ?? []);
  const start = (ask: string) => { setPrompt(ask); setLength(0); setSteers([]); setStatus("running"); };
  useEffect(() => {
    if (status !== "running") return;
    const timer = setInterval(() => setLength((n) => Math.min(text.length, n + 2)), 45);
    return () => clearInterval(timer);
  }, [status]);
  useEffect(() => {
    if (length < text.length || status !== "running") return;
    if (queue.length) { start(queue[0].text); setQueue(queue.slice(1)); } else setStatus("done");
  }, [length, status, queue]);
  return <RunControls {...props} prompt={prompt} answer={text.slice(0, length)} status={status} steers={steers} queue={queue} context={0.42 + length / 1600}
    onSend={(t) => { start(t); props.onSend?.(t); }} onSteer={(t) => { setSteers([...steers, { at: length, text: t }]); props.onSteer?.(t); }} onQueue={(t) => { setQueue([...queue, { id: `${Date.now()}`, text: t }]); props.onQueue?.(t); }}
    onUnqueue={(id) => { setQueue(queue.filter((q) => q.id !== id)); props.onUnqueue?.(id); }} onStop={() => { setStatus("stopped"); props.onStop?.(); }} onResume={() => { setStatus("running"); props.onResume?.(); }}
    onRetry={() => { start(prompt ?? ""); props.onRetry?.(); }} onDismiss={() => { setPrompt(undefined); setStatus("idle"); props.onDismiss?.(); }} />;
}

export default {
  component: RunControls, skip: ["onModeChange", "onPermissionChange"],
  props: { agent: { id: "travel", name: "Trip planner" }, prompt: "Plan a long weekend in Lisbon for two", steers: [{ at: 120, text: "Keep it to three days" }], queue: [{ id: "q1", text: "Add a packing list" }], took: 14 },
  render: (p) => <Run {...p} />,
} satisfies Demo;
