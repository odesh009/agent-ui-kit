import { useState } from "react";
import type { Demo } from "../demos";
import { WorkflowRunTimeline, type WorkflowRun, type WorkflowRunTimelineProps } from "../../src/components/workflow-run-timeline";

const day = new Date(2026, 11, 14).getTime(), at = (hours: number) => day + hours * 36e5;
const runs: WorkflowRun[] = [
  { id: "1281", label: "Run #1281", subject: "Halden Studio", phases: [{ id: "a", kind: "trigger", title: "Form filled", start: at(3), end: at(3.4) }, { id: "b", kind: "lookup", title: "Company lookup", start: at(3.4), end: at(7) }, { id: "c", kind: "agent", title: "Write the intro", start: at(7), end: at(13) }, { id: "d", kind: "action", title: "Send email", start: at(13), end: at(15) }, { id: "e", kind: "record", title: "Update CRM", start: at(15), end: at(18) }] },
  { id: "1283", label: "Run #1283", subject: "Vela Freight", until: at(64), phases: [{ id: "a", kind: "trigger", title: "Reply received", start: at(10), end: at(10.4) }, { id: "b", kind: "agent", title: "Draft the offer", start: at(10.4), end: at(22) }, { id: "c", kind: "approval", title: "Approve the offer", start: at(22), status: "waiting", note: "Discount is above 15%" }] },
  { id: "1284", label: "Run #1284", subject: "Norde Labs", phases: [{ id: "a", kind: "trigger", title: "New lead", start: at(20), end: at(20.5) }, { id: "b", kind: "lookup", title: "Enrich", start: at(20.5), end: at(24) }, { id: "c", kind: "action", title: "Post to Slack", start: at(24), end: at(26), status: "failed", note: "The channel was archived" }] },
  { id: "1285", label: "Run #1285", subject: "Pine & Co", until: at(70), phases: [{ id: "a", kind: "trigger", title: "New lead", start: at(16), end: at(16.5) }, { id: "b", kind: "action", title: "Send email", start: at(16.5), end: at(19) }, { id: "c", kind: "wait", title: "Wait for a reply", start: at(19), end: at(35) }, { id: "d", kind: "agent", title: "Write the follow-up", start: at(35) }] },
  { id: "1290", label: "Run #1290", subject: "Weekly digest", scheduled: true, phases: [{ id: "a", kind: "trigger", title: "Schedule", start: at(56), end: at(57) }, { id: "b", kind: "agent", title: "Write the digest", start: at(57), end: at(66) }] },
];
function Shifting(props: WorkflowRunTimelineProps) {
  const [by, setBy] = useState(0);
  return <WorkflowRunTimeline {...props} from={Number(props.from) + by * 864e5} to={Number(props.to) + by * 864e5} onShift={(dir) => setBy(by + dir)} />;
}
export default { component: WorkflowRunTimeline, props: { runs, from: day, to: at(72), now: at(41), labels: { wait: "Waiting for reply" }, onOpen: () => {} }, render: (p) => <Shifting {...p} /> } satisfies Demo;
