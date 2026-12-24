import type { Demo } from "../demos";
import { AgentGuardrailsScreen } from "../../src/screens/agent-guardrails";

export default { component: AgentGuardrailsScreen, fill: true, skip: ["onTest"], props: { defaultOpen: "refund", loading: false, empty: false } } satisfies Demo;
