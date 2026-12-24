import type { Demo } from "../demos";
import { KanbanScreen } from "../../src/screens/kanban";

export default { component: KanbanScreen, fill: true, skip: ["onAdd"], props: { workspace: "Acme", user: { name: "Alex Morgan", email: "alex@example.com" }, loading: false, empty: false } } satisfies Demo;
