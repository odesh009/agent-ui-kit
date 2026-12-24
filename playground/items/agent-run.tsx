import type { Demo } from "../demos";
import { AgentRunScreen } from "../../src/screens/agent-run";

export default { component: AgentRunScreen, fill: true, props: { title: "Prepare the Q3 board update", agent: "Board prep", autoRun: true, workspace: "Acme", user: { name: "Alex Morgan", email: "alex@example.com" }, loading: false, empty: false } } satisfies Demo;
