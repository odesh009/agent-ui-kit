import type { Demo } from "../demos";
import { AgentInboxBoardScreen } from "../../src/screens/agent-inbox-board";

export default { component: AgentInboxBoardScreen, fill: true, props: { defaultView: "board", defaultOpen: "migrate", loading: false, empty: false } } satisfies Demo;
