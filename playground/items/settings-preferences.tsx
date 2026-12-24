import type { Demo } from "../demos";
import { SettingsPreferencesScreen } from "../../src/screens/settings-preferences";

export default { component: SettingsPreferencesScreen, fill: true, props: { workspace: "Acme", user: { name: "Alex Morgan", email: "alex@example.com" }, loading: false, empty: false } } satisfies Demo;
