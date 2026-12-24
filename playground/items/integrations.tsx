import type { Demo } from "../demos";
import { IntegrationsScreen } from "../../src/screens/integrations";

export default { component: IntegrationsScreen, fill: true, props: { workspace: "Acme", user: { name: "Alex Morgan", email: "alex@example.com" }, loading: false, empty: false } } satisfies Demo;
