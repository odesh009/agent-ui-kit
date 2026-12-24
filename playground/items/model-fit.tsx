import type { Demo } from "../demos";
import { ModelFit } from "../../src/components/model-fit";

export default {
  component: ModelFit,
  bind: { onQuantChange: "quant" },
  props: {
    machine: { name: "MacBook Pro", detail: "M3 Max", total: 36, free: 28 },
    models: [
      { id: "llama-8b", name: "Llama 3.1", params: 8, context: "128K" },
      { id: "qwen-14b", name: "Qwen 2.5", params: 14, context: "128K" },
      { id: "mistral-24b", name: "Mistral Small 3", params: 24, context: "32K" },
      { id: "gemma-27b", name: "Gemma 3", params: 27, context: "128K" },
      { id: "qwq-32b", name: "QwQ Reasoning Preview", params: 32, context: "32K", sizes: { q4: 19.9 } },
      { id: "llama-70b", name: "Llama 3.3", params: 70, context: "128K" },
    ],
  },
} satisfies Demo;
