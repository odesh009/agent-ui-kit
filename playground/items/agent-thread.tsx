import type { Demo } from "../demos";
import { AgentThreadScreen } from "../../src/screens/agent-thread";

export default { component: AgentThreadScreen, fill: true, skip: ["onOpenInbox", "onShowTask"], props: { loading: false, empty: false } } satisfies Demo;
