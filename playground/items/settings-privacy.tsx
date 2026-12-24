import type { Demo } from "../demos";
import { SettingsPrivacyScreen } from "../../src/screens/settings-privacy";

export default { component: SettingsPrivacyScreen, fill: true, props: { workspace: "Acme", user: { name: "Alex Morgan", email: "alex@example.com" }, loading: false, empty: false } } satisfies Demo;
