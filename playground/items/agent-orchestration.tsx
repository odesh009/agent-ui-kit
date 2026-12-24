import type { Demo } from "../demos";
import { AgentOrchestrationScreen } from "../../src/screens/agent-orchestration";

export default { component: AgentOrchestrationScreen, fill: true, props: { live: true, defaultTab: "Trace", loading: false, empty: false } } satisfies Demo;
