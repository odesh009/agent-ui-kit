import type { Demo } from "../demos";
import { AgentsScreen } from "../../src/screens/agents";

export default { component: AgentsScreen, fill: true, skip: ["onMessage"], props: { defaultView: "grid", defaultOpen: "builder", loading: false, empty: false } } satisfies Demo;
