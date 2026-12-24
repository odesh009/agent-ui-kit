import type { Demo } from "../demos";
import { TokenBudget } from "../../src/components/token-budget";

const models = ["opus", "gpt", "gemini"];
export default { component: TokenBudget, props: { title: "Research agent tokens", limit: 250_000, models: [{ id: "opus", name: "Opus 5.5" }, { id: "gpt", name: "GPT-5" }, { id: "gemini", name: "Gemini 3" }],
  runs: Array.from({ length: 28 }, (_, i) => ({ id: `r${i}`, label: `Run #${412 + i}`, model: models[(i * 7) % 5 % 3], tokens: i === 17 ? 910_000 : 90_000 + ((i * 7919) % 13) * 15_500 })) } } satisfies Demo;
