import type { Demo } from "../demos";
import { FolderScreen } from "../../src/screens/folder";

export default { component: FolderScreen, fill: true, skip: ["onWork"], props: { folder: "Q3 Campaign", workspace: "Acme", user: { name: "Alex Morgan", email: "alex@example.com" }, loading: false, empty: false } } satisfies Demo;
