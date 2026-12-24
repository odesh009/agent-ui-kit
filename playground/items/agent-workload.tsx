import type { Demo } from "../demos";
import { AgentWorkloadScreen } from "../../src/screens/agent-workload";

export default { component: AgentWorkloadScreen, fill: true, props: { loading: false, empty: false } } satisfies Demo;
