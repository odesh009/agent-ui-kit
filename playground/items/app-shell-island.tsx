import type { Demo } from "../demos";
import { AppShellIsland } from "../../src/screens/app-shell-island";
import { shell } from "./app-shell";

export default { component: AppShellIsland, fill: true, props: { ...shell, sideCards: false } } satisfies Demo;
