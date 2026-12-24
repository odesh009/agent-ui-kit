import type { Demo } from "../demos";
import { PromptExplorerScreen } from "../../src/screens/prompt-explorer";

export default { component: PromptExplorerScreen, fill: true, skip: ["onAnalyse"], props: { workspace: "Acme", title: "Explore what people are prompting ChatGPT", loading: false, empty: false } } satisfies Demo;
