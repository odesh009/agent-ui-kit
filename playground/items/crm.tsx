import type { Demo } from "../demos";
import { CrmScreen } from "../../src/screens/crm";

export default { component: CrmScreen, fill: true, skip: ["onAdd"], props: { workspace: "Acme", user: { name: "Alex Morgan", email: "alex@example.com" }, loading: false, empty: false } } satisfies Demo;
