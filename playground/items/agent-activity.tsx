import type { Demo } from "../demos";
import { AgentActivityScreen } from "../../src/screens/agent-activity";

export default { component: AgentActivityScreen, fill: true, skip: ["onOpenTask"], props: { defaultSelected: "a1", loading: false, empty: false } } satisfies Demo;
