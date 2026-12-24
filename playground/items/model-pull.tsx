import type { Demo } from "../demos";
import { ModelPull } from "../../src/components/model-pull";

const layers = [
  { id: "w1", label: "Weights", part: "1 of 2", kind: "weights" as const, digest: "sha256:60e05f2100071479f596b964f89f510f", size: 2.4e9, done: 1.9e9 },
  { id: "w2", label: "Weights", part: "2 of 2", kind: "weights" as const, digest: "sha256:a4b8c1d9e2f3a4b5c6d7e8f9a0b1c2d3", size: 2.3e9, done: 0.8e9 },
  { id: "tok", label: "Tokenizer", kind: "tokenizer" as const, size: 7e6, done: 7e6 },
  { id: "tpl", label: "Template", kind: "template" as const, size: 1600, done: 0 },
];
const full = layers.map((l) => ({ ...l, done: l.size }));
export default {
  component: ModelPull,
  props: { model: { name: "Qwen 2.5 Coder 7B", detail: "Q4_K_M" }, layers, phase: "pulling", speed: 480e6, eta: 8 },
  render: (p) => (
    <div style={{ display: "grid", gap: 14, width: "100%" }}>
      <ModelPull {...p} />
      <ModelPull {...p} layers={full.map((l, i) => ({ ...l, status: i < 2 ? "verified" : "verifying" }))} phase="verifying" />
      <ModelPull {...p} layers={full.slice(0, 2)} phase="loading" loaded={0.64} />
      <ModelPull {...p} layers={full.slice(0, 2)} phase="ready" />
      <ModelPull {...p} layers={layers.slice(0, 2)} phase="failed" error="The connection was lost" />
    </div>
  ),
} satisfies Demo;
