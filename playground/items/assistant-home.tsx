import type { Demo } from "../demos";
import { AssistantHomeScreen } from "../../src/screens/assistant-home";

export default { component: AssistantHomeScreen, fill: true, skip: ["onSend"], props: { workspace: "Acme", user: { name: "Alex Morgan", email: "alex@example.com" }, loading: false } } satisfies Demo;
