import type { Demo } from "../demos";
import { SettingsNotificationsScreen } from "../../src/screens/settings-notifications";

export default { component: SettingsNotificationsScreen, fill: true, props: { workspace: "Acme", user: { name: "Alex Morgan", email: "alex@example.com" }, loading: false } } satisfies Demo;
