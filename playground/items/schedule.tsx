import type { Demo } from "../demos";
import { ScheduleScreen } from "../../src/screens/schedule";

export default { component: ScheduleScreen, fill: true, props: { today: "2026-12-09", now: 580, loading: false, empty: false } } satisfies Demo;
