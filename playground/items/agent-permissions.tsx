import type { Demo } from "../demos";
import { AgentPermissionsScreen } from "../../src/screens/agent-permissions";

export default { component: AgentPermissionsScreen, fill: true, skip: ["onConnect"], props: { defaultApp: "stripe", loading: false, empty: false } } satisfies Demo;
