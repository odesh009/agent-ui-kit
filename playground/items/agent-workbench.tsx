import { useEffect, useState } from "react";
import type { Demo } from "../demos";
import { AgentWorkbench, type WorkbenchStep, type WorkbenchTool } from "../../src/components/agent-workbench";
import { Mark } from "../../src/lib/core";

const logo = (name: string) => <Mark name={name} size={18} />;
const tools: WorkbenchTool[] = [
  { id: "gmail", name: "Gmail", logo: logo("Gmail"), scope: "Read & send · ryan@lumen.co", last: "Sent the weekly digest", when: "2h ago", details: [{ label: "Account", value: "ryan@lumen.co" }, { label: "Asks before", value: "Sending" }] },
  { id: "calendar", name: "Google Calendar", logo: logo("Calendar"), scope: "Read & book · Work", last: "Booked a room", when: "1d ago" },
  { id: "drive", name: "Google Drive", logo: logo("Drive"), scope: "Read · Shared drives" },
  { id: "slack", name: "Slack", logo: logo("Slack"), scope: "Post · #sales", last: "Posted the summary", when: "3h ago" },
  { id: "crm", name: "HubSpot", logo: logo("HubSpot"), scope: "Read · Contacts" },
];
const script: Omit<WorkbenchStep, "id">[] = [
  { text: "Reading Ryan's request", at: "user" }, { text: "Reading budget-q4.xlsx", at: "files" }, { text: "Checking Marc's calendar next week", at: "calendar" }, { text: "Drafting the invitation", at: "gmail" }, { text: "Looking Marc up in the CRM", at: "crm" }, { text: "Booking Tuesday, 14:00", at: "calendar" },
];
function Run(props: any) {
  const [n, setN] = useState(3);
  useEffect(() => { const t = setInterval(() => setN((i) => (i > script.length ? 1 : i + 1)), 2800); return () => clearInterval(t); }, []);
  const done = n > script.length;
  const steps = script.slice(0, n).map((s, i) => ({ ...s, id: `s${i}`, running: i === n - 1 }));
  return <AgentWorkbench {...props} steps={steps} done={done} reading={steps[steps.length - 1].at === "files" ? "budget" : undefined} />;
}
export default {
  component: AgentWorkbench, fill: false, render: (p) => <Run {...p} />,
  props: { user: { name: "Ryan Brooks", photo: "/missing.jpg", message: "Find 30 minutes with Marc next week to go over the Q4 budget. Mornings are bad, and please send him the sheet." }, agent: { id: "assistant", name: "Assistant", subtitle: "Works in your Google account", details: [{ label: "Model", value: "Opus 5.5" }] }, tools, files: [{ id: "budget", name: "budget-q4.xlsx", meta: "48 KB", details: [{ label: "Added", value: "Today, 9:12" }] }, { id: "notes", name: "notes-from-the-last-review.md", meta: "3 KB" }] },
} satisfies Demo;
