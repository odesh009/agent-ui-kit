import type { Demo } from "../demos";
import { AgentAnalyticsScreen } from "../../src/screens/agent-analytics";

export default { component: AgentAnalyticsScreen, fill: true, props: { project: "Support Copilot", loading: false, empty: false } } satisfies Demo;
