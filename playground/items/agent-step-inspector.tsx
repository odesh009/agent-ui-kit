import type { Demo } from "../demos";
import { AgentStepInspectorScreen } from "../../src/screens/agent-step-inspector";

export default { component: AgentStepInspectorScreen, fill: true, props: { loading: false, empty: false } } satisfies Demo;
