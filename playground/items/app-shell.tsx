import type { Demo } from "../demos";
import { AppShell } from "../../src/screens/app-shell";
import { List, ListRow, Page, PageHeader, useShellWorkArea, type ShellArtifact } from "../../src/lib/shell";
import { AxButton } from "../../src/lib/core";

export const artifacts: Record<string, ShellArtifact> = {
  "launch-brief.md": { updated: "Edited 2 min ago", doc: { title: "Launch brief", paragraphs: ["The spring release goes out on Tuesday, 14 April. It brings shared folders, faster search and a calmer inbox.", "We tell existing teams first, then everyone else. Support gets the notes a day early."], bullets: ["[x] Agree on the date", "[x] Draft the notes", "[ ] Record the two-minute tour", "[ ] Brief support"] } },
  "budget.csv": { updated: "Edited yesterday", table: [["Item", "Planned", "Spent", "Left"], ["Video", "4200", "3150", "=B2-C2"], ["Ads", "9000", "6400", "=B3-C3"], ["Events", "2500", "2800", "=B4-C4"], ["Design", "1800", "900", "=B5-C5"], ["Total", "=SUM(B2:B5)", "=SUM(C2:C5)", "=SUM(D2:D5)"], ["Used", "", "=C6/B6", '=IF(D6<0,"Over","Fine")']],
    sheet: { widths: { 0: 88, 1: 96, 2: 96, 3: 96 }, styles: { "5:0": { bold: true }, "5:1": { bold: true, format: "currency" }, "5:2": { bold: true, format: "currency" }, "5:3": { bold: true, format: "currency" }, "6:2": { format: "percent" } } } },
  "schedule.ts": { code: 'import { every } from "./cron";\n\n// Tells each region when it is morning there\nexport const announce = every("tuesday", async (region) => {\n  const teams = await region.teams({ active: true });\n  return teams.map((team) => team.notify("release"));\n});\n' },
  "tour-frame.png": { image: [{ x: 8, y: 8, w: 28, h: 64, shade: 0.15 }, { x: 42, y: 8, w: 70, h: 30, shade: 0.4 }, { x: 42, y: 44, w: 33, h: 28, shade: 0.2 }, { x: 79, y: 44, w: 33, h: 28, shade: 0.2 }] },
  "Launch files": { files: ["launch-brief.md", { name: "budget.csv", size: 2140, modified: "2026-04-01T09:00:00Z" }, { name: "schedule.ts", size: 312 }, { name: "tour-frame.png", size: 48200 }, { name: "Press", files: [{ name: "quotes.md", size: 900 }, { name: "logo.svg", size: 3100 }] }] },
};
export function Files({ head = true }: { head?: boolean }) {
  const area = useShellWorkArea();
  return (
    <>
      {head && <PageHeader title="Spring launch" count={5} actions={<AxButton tone="secondary" onClick={() => area?.openNew()}>New tab</AxButton>} />}
      <Page width={640}>
        <List label="Files">{Object.entries(artifacts).map(([name, a]) => <ListRow key={name} title={name} text={a.updated} selected={area?.active === `file:${name}`} onOpen={() => area?.open(name, "Spring launch")} />)}</List>
      </Page>
    </>
  );
}

export const shell = {
  active: "launch", workspace: "Acme", user: { name: "Alex Morgan", email: "alex@example.com" }, projects: ["Spring launch", "Research"],
  chats: [{ id: "launch", title: "Launch plan", folder: "Spring launch" }, { id: "press", title: "Press quotes", folder: "Spring launch", unread: true }, { id: "tour", title: "Tour script", running: true }, { id: "ideas", title: "Names for the spring release", pinned: true }, { id: "trip", title: "Offsite travel" }],
  workArea: { tabs: [{ artifact: "launch-brief.md", from: "Spring launch" }, { artifact: "budget.csv", from: "Spring launch" }], artifacts, newTab: { sources: [{ id: "s1", title: "Launch files", source: "Folder in Spring launch", artifact: "Launch files" }, { id: "s2", title: "schedule.ts", source: "Changed today", artifact: "schedule.ts" }] } },
  children: <Files />,
};
export default { component: AppShell, fill: true, props: shell } satisfies Demo;
