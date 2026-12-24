import type { Demo } from "../demos";
import { AgentMemoryScreen } from "../../src/screens/agent-memory";

export default { component: AgentMemoryScreen, fill: true, skip: ["onOpenSource"], props: { defaultTab: "saved", defaultSelected: "friday", inboxCount: 5, loading: false, empty: false } } satisfies Demo;
