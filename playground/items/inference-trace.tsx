import type { Demo } from "../demos";
import { InferenceTrace } from "../../src/components/inference-trace";

const steps = [
  { id: "load", label: "Load weights", detail: "4.9 GB", kind: "load" as const, start: 0, end: 820 },
  { id: "tok", label: "Tokenize", detail: "1,240 tokens", kind: "tokenize" as const, start: 820, end: 842 },
  { id: "pre", label: "Prefill", detail: "1,240 tokens", kind: "prefill" as const, start: 842, end: 1190 },
  { id: "kv", label: "KV cache", detail: "312 MB", kind: "cache" as const, start: 1120, end: 1240 },
];
export default {
  component: InferenceTrace,
  props: {
    model: { name: "Llama 3.1 8B", detail: "Q4_K_M · MacBook Pro M3 Max" }, now: 3460, span: 6000, firstToken: 1190, tokens: 96, speed: 42.3,
    steps: [...steps, { id: "dec", label: "Decode", detail: "96 tokens", kind: "decode" as const, start: 1190 }, { id: "out", label: "Stream to client", detail: "SSE", kind: "stream" as const, start: 1210 }, { id: "save", label: "Save the chat", start: 5200 }],
  },
  render: (p) => (
    <div style={{ display: "grid", gap: 14, width: "100%" }}>
      <InferenceTrace {...p} />
      <InferenceTrace model={{ name: "Qwen 2.5 14B Instruct", detail: "Q8_0 · Mac mini M4 Pro" }} firstToken={1190} tokens={212} speed={38.7} steps={[...steps, { id: "dec", label: "Decode", detail: "212 tokens", kind: "decode", start: 1190, end: 6660 }]} />
    </div>
  ),
} satisfies Demo;
