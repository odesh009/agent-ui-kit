import type { Demo } from "../demos";
import { AgentExecutionsScreen } from "../../src/screens/agent-executions";

export default { component: AgentExecutionsScreen, fill: true, props: { title: "Support Ops", defaultOpen: "b1", loading: false, empty: false } } satisfies Demo;
