import type { Demo } from "../demos";
import { SettingsSecurityScreen } from "../../src/screens/settings-security";

export default { component: SettingsSecurityScreen, fill: true, props: { workspace: "Acme", user: { name: "Alex Morgan", email: "alex@example.com" }, loading: false, empty: false } } satisfies Demo;
