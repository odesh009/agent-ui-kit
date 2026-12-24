import type { Demo } from "../demos";
import { EvalsScreen } from "../../src/screens/evals";

export default { component: EvalsScreen, fill: true, skip: ["onRun", "onAddCase"], props: { workspace: "Acme", user: { name: "Alex Morgan", email: "alex@example.com" }, title: "Support agent", loading: false, empty: false } } satisfies Demo;
