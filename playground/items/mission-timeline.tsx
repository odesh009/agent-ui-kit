import { MissionTimeline, type MissionAgent, type MissionTask } from "../../src/blocks/mission-timeline";
import type { Demo } from "../demos";
import control from "./mission-control";

const now = Date.now(), min = (n: number) => now - n * 60_000;
const tasks: Record<string, MissionTask[]> = {
  support: [{ id: "queue", title: "Answer 38 tickets", status: "running", start: min(29) }],
  triage: [{ id: "sort", title: "Sort new tickets", status: "done", start: min(28), end: min(17), handoffTo: "tag" }, { id: "tag", title: "Tag by urgency", status: "running", start: min(16) }],
  launch: [{ id: "plan", title: "Plan the page", status: "done", start: min(30), end: min(14), handoffTo: "copy" }, { id: "watch", title: "Review the build", status: "running", start: min(8) }],
  writer: [{ id: "copy", title: "Write the copy", status: "done", start: min(13), end: min(6) }, { id: "tone", title: "Pick a tone", status: "waiting", start: min(6) }],
};
const add = (a: any): MissionAgent => ({ ...a, tasks: tasks[a.id], children: a.children?.map(add) });
export default { component: MissionTimeline, bind: { onFilterChange: "filter" }, props: { ...control.props, agents: control.props.agents.map(add) } } satisfies Demo;
