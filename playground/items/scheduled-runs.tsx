import type { Demo } from "../demos";
import { ScheduledRuns } from "../../src/components/scheduled-runs";

export default {
  component: ScheduledRuns,
  props: {
    now: { day: 0, session: 1 }, note: "5-hour sessions", limit: 100, minPiece: 15, autoRun: true, loop: false, defaultMode: "auto",
    days: [{ name: "Mon", date: "12" }, { name: "Tue", date: "13" }, { name: "Wed", date: "14" }],
    tasks: [
      { id: "standup", title: "Standup notes", agent: "Scribe", usage: 30, at: { day: 0, session: 0 }, detail: "Turns the call into notes and tasks." },
      { id: "metrics", title: "Weekly metrics report", agent: "Analyst", usage: 40, at: { day: 1, session: 0 }, detail: "Pulls the numbers from the warehouse and writes the summary." },
      { id: "oauth", title: "Migrate auth to OAuth 2.1", agent: "Coder", usage: 140, detail: "Replaces the session cookies and updates every client." },
      { id: "flaky", title: "Fix flaky checkout test", agent: "Coder", usage: 35 },
      { id: "triage", title: "Triage new issues", agent: "Scribe", usage: 20 },
      { id: "docs", title: "Rewrite the API docs", agent: "Writer", usage: 65, detail: "Every endpoint gets an example that runs." },
      { id: "huge", title: "Re-index the archive", agent: "Analyst", usage: 900 },
    ],
  },
} satisfies Demo;
