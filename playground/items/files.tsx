import type { Demo } from "../demos";
import { FilesScreen } from "../../src/screens/files";

export default { component: FilesScreen, fill: true, skip: ["onWork"], props: { workspace: "Acme", user: { name: "Alex Morgan", email: "alex@example.com" }, loading: false, empty: false } } satisfies Demo;
