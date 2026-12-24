import type { Demo } from "../demos";
import { AppShellFloating } from "../../src/screens/app-shell-floating";
import { shell } from "./app-shell";

export default { component: AppShellFloating, fill: true, props: { ...shell, sideCards: false } } satisfies Demo;
