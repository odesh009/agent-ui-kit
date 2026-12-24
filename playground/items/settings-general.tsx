import type { Demo } from "../demos";
import { SettingsGeneralScreen } from "../../src/screens/settings-general";

export default { component: SettingsGeneralScreen, fill: true, props: { workspace: { name: "Acme", slug: "acme", context: "We make scheduling software for small clinics. Say “patients”, never “users”." }, user: { name: "Alex Morgan", email: "alex@example.com" }, loading: false } } satisfies Demo;
