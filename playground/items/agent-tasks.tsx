import type { Demo } from "../demos";
import { AgentTasksScreen } from "../../src/screens/agent-tasks";

export default { component: AgentTasksScreen, fill: true, props: { loading: false, empty: false } } satisfies Demo;
