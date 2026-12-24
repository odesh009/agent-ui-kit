import { useEffect, useState } from "react";
import type { Demo } from "../demos";
import { ResponseStream, type ResponseStatus, type ResponseStreamProps } from "../../src/components/response-stream";

const answer = "The nightly export fails because the job reads the **old** bucket name. The rename shipped on Tuesday, but the job still has it in `EXPORT_BUCKET`.\n\nHere is the change:\n\n```ts\nexport const bucket =\n  process.env.EXPORT_BUCKET ?? \"acme-exports-eu\";\n```\n\nAfter that, run last night's export again. It takes about four minutes, and nothing else reads this bucket.";

/** Streams the text, and really stops, continues and fails once */
function Stream(props: ResponseStreamProps) {
  const [length, setLength] = useState(0);
  const [status, setStatus] = useState<ResponseStatus>("streaming");
  const [failed, setFailed] = useState(false);
  const [steer, setSteer] = useState(props.steer);
  useEffect(() => {
    if (status !== "streaming") return;
    const timer = setInterval(() => setLength((n) => {
      if (!failed && n > 330) { setFailed(true); setStatus("failed"); return n; }
      if (n >= answer.length) { setStatus("done"); return n; }
      return n + 4;
    }), 40);
    return () => clearInterval(timer);
  }, [status, failed]);
  return (
    <ResponseStream {...props} text={answer.slice(0, length)} status={status} steer={steer}
      onStop={() => { setStatus("stopped"); props.onStop?.(); }} onContinue={() => { setStatus("streaming"); props.onContinue?.(); }} onRetry={() => { setStatus("streaming"); props.onRetry?.(); }}
      onDismiss={() => { setLength(0); setStatus("streaming"); props.onDismiss?.(); }} onRegenerate={() => { setLength(0); setStatus("streaming"); props.onRegenerate?.(); }}
      onRemoveSteer={(id) => { setSteer((list) => list?.filter((s) => s.id !== id)); props.onRemoveSteer?.(id); }} />
  );
}

export default {
  component: ResponseStream,
  props: {
    agent: { id: "atlas", name: "Atlas" }, error: "The connection dropped after 6 seconds.", meta: { tokens: 1820, ms: 6400 },
    steer: [{ id: "s1", text: "Show the diff as well", kind: "steer" }, { id: "s2", text: "Then open a pull request", kind: "queued" }, { id: "s3", text: "And tell the data team", kind: "queued" }, { id: "s4", text: "Check the staging job too", kind: "queued" }],
    bends: [{ at: 148, text: "Show the diff as well" }],
  },
  render: (p) => <Stream {...p} />,
} satisfies Demo;
