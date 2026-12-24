import type { Demo } from "../demos";
import { AppShellFlat } from "../../src/screens/app-shell-flat";
import { Files, shell } from "./app-shell";

export default { component: AppShellFlat, fill: true, props: { ...shell, sideCards: false, children: <Files head={false} /> } } satisfies Demo;
