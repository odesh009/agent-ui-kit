# Writing a screen on the App Shell

Import everything from `../lib/shell` (it also re-exports `EmptyState`, `Loading`, `Skeleton`, `Spinner`). You write the data, the rows and the panel; the shell does sidebar, tabs, drawers, resizing, focus and toasts. Real examples: `src/screens/agents.tsx`, `src/screens/settings-general.tsx`.

## A minimal screen

```tsx
"use client";
import { useState } from "react";
import { cx, Live, Styles } from "../lib/core";
import { AppShell, agentNav, Detail, DetailSection, EmptyState, Facts, List, ListRow, Loading, Page, PageHeader, PageTabs, PageToolbar, SearchField, SkeletonDetail, SkeletonRows, useNotify, useWorkArea, type ShellUser } from "../lib/shell";

export function RunsScreen({ runs = SAMPLE, defaultSelected = "r1", workspace, user, loading, empty, onNavigate, className }: RunsScreenProps) {
  const notify = useNotify();
  const [openId, setOpenId] = useState<string | null>(defaultSelected);
  const [query, setQuery] = useState("");
  const [tab, setTab] = useState<"all" | "failed">("all");
  const all = empty ? [] : runs;
  const open = all.find((r) => r.id === openId);
  const shown = all.filter((r) => (tab === "all" || r.failed) && r.title.toLowerCase().includes(query.toLowerCase()));
  const area = useWorkArea({
    newTab: false,
    tabs: [{ id: "run", title: "Run", content: loading ? <SkeletonDetail /> : open
      ? <Detail title={open.title} text={open.agent}><DetailSection title="About"><Facts items={[{ label: "Cost", value: open.cost }]} /></DetailSection></Detail>
      : <EmptyState bare tall icon={null} title="No run open" text="Pick one from the list." /> }],
  });
  return (
    <AppShell active="Runs" nav={agentNav({ Inbox: 5 })} sideCards={false} workspace={workspace} user={user} onNavigate={onNavigate}
      workArea={area} panelTitle="Run" notify={notify} className={cx("ax-runs", className)}>
      <Styles id="runs" css={css} />
      <PageHeader title="Runs" count={loading ? undefined : all.length} />
      <PageToolbar end={<SearchField value={query} onChange={setQuery} placeholder="Search runs" />}>
        <PageTabs label="Show" value={tab} onChange={setTab} tabs={[{ id: "all", label: "All" }, { id: "failed", label: "Failed", count: 2 }]} />
      </PageToolbar>
      <Page width={720}>
        {loading ? <Loading label="Loading runs"><SkeletonRows /></Loading>
          : !all.length ? <EmptyState title="No runs yet" text="Runs show up here once an agent starts." />
          : !shown.length ? <EmptyState bare icon={null} title="Nothing found" text="Try another word." />
          : <List label="Runs">{shown.map((r) => <ListRow key={r.id} title={r.title} text={r.agent} meta={r.at} selected={r.id === openId} onOpen={() => { setOpenId(r.id); area.show("run"); }} />)}</List>}
      </Page>
      <Live>{loading ? "" : `${shown.length} runs`}</Live>
    </AppShell>
  );
}
```

## Conventions

- `loading` wins over `empty`. Head and toolbar stay, only the data turns gray. `empty` means no data at all; a filter without hits gets its own bare note.
- `onNavigate(label)` gets the label of a sidebar entry, and the labels your spec names ("Tasks", "Permissions"). A callback that is missing falls back to it when the spec says so.
- Data props: keep a copy in state and follow the prop when it changes (`if (seen !== items) { setSeen(items); setList(items); }`).
- The right-hand panel is always the work area, never a column of your own. It becomes a drawer under 900px by itself.
- Your root class goes on `AppShell`: `className={cx("ax-<slug>", className)}`, your `<Styles>` inside it.
- Narrow layouts: `@container ax-shell-main (max-width: 560px)` measures the page without sidebar and work area; `ax-shell` the whole app.
- Screens agree on `sideCards={false}`. Pass `workspace` and `user` through.
- Demo: `fill: true`. Check with `&w=1200&h=760` and `&w=320&h=700`.

## The frame

| Export | Use |
| --- | --- |
| `AppShell` | `active`, `onNavigate`, `workspace`, `user {name, avatar?, email?}`, `nav`, `projects`, `chats` + `onOpenChat`, `onChatsChange`, `onChatAction`, `groups [{label, items}]`, `workArea`, `panelTitle`, `header {title, actions} \| false`, `layout`, `sidebarWidth`, `panelWidth`, `defaultSidebarOpen={false}` (starts as a rail), `sidebar` (own content instead of the menu), `rail` (icon column left of it, for a double sidebar), `onSearch`, `notify`, `sideCards`. Only a plain node on the right: `panel`, `defaultPanelOpen` |
| `agentNav(counts?)` | Menu of the agent screens: Thread, Inbox, Tasks, Agents, Schedules, Activity, Usage, Skills, Memory, Permissions |
| `appNav` | Menu of the others: New chat, Home, Mail, Calendar, CRM, Board, Files, Workflows, Analytics, Integrations |
| `ShellNav` | `items [{label, icon?, count?, to?}]`, `active`, `onNavigate`, `label?`: a sidebar list for `sidebar` |
| `useShell()` | Inside the shell: `{ workArea, narrow, navigate, notify, openSidebar }` |
| `useNotify()` | `notify("Saved", { kind: "success", description, action: {label, onClick} })`. Pass it as `notify` to the shell, which holds the toaster |
| `ShellIcon` | `name`: the icons of core.tsx plus chat, inbox, tasks, agents, activity, chart, memory, skills, clock, board, mail, building, plug, flow, bell, card, users, more, pin, share, archive, … |
| `ShellResizer` | `value, min, max, initial, onChange, label, side`: for a split of your own, inside a positioned box |

## Work area

`const area = useWorkArea(options)`, then `workArea={area}`. If the page never opens anything, pass the options to `AppShell` directly.

Options: `tabs` (`{ id, title, label?, icon?, count?, content }` or `{ artifact: "file.md", from? }`), `defaultTabs` (ids, file names or `"new"`; also what comes back after the last tab was closed), `initialTabs`, `defaultOpen` (default true), `artifacts` (content by file name), `onOpenArtifact(name, from)`, `onArtifactChange(name, artifact)`, `newTab: { tools, sources, onOpen } | false`.

Result: `show(id)` for your own tab, `open(name, from?)` for a file, `openNew()`, `close(...ids)`, `setOpen(bool)`, `artifact(name)`, `isOpen`, `active` (`"run"`, `"file:budget.csv"`, `"new:1"`). `show` and `open` also bring the drawer on narrow screens, so call them on a click, not in an effect. Tab content may change on every render.

An artifact is `{ doc }`, `{ table, sheet? }`, `{ code }`, `{ image }`, `{ files }` or `{ preview: node }`; see `ShellArtifact` in `src/lib/artifacts.tsx`. `<ArtifactView name artifact onChange />` shows one anywhere with a height. `<ArtifactChips names onOpen={area.open} />` shows files as chips.

## Page parts

| Export | Use |
| --- | --- |
| `PageHeader` | `title`, `count?`, `icon?`, `onBack?`, `actions?`, children between. The first thing on a page; it leaves room for the shell's buttons. A page without it pads with `var(--shell-left)` and `var(--shell-right)` |
| `PageToolbar` | Children on the left, `end` on the right |
| `PageTabs` | `tabs [{id, label, count?}]`, `value`, `onChange`, `label` |
| `SearchField` | `value`, `onChange(text)`, `placeholder` (also its name). `/` focuses it from anywhere, Esc empties, ↓ goes to the `List` |
| `Page` | The scrolling part; `width={720}` centers a column, `pad={false}` for boards and canvases |
| `List` | `label`, `follow?` (moving also opens). ↑ ↓ Home End, J K from anywhere |
| `ListRow` | `title`, `text?`, `leading?`, `meta?`, `selected?`, `unread?`, `label?`, `onOpen?`, `actions?` (buttons go here, never in `title`) |
| `ListHead` | Heading over a group: `count?`, `action?` |
| `Detail` | Panel content: `leading?`, `title`, `text?`, `actions?`, `foot?` (stays at the bottom) |
| `DetailSection`, `Facts` | `title`, `action?` · `items [{label, value}]`, empty values stay away |
| `useHotkeys({ key: fn })` | For keys like U or L: `const scope = useHotkeys({ u: undo })`, then `<Page ref={scope}>`. Never fires while someone types or in a menu or dialog |
| `useRove(ref, axis?)` | One Tab stop for a grid or toolbar of your own: mark the buttons `data-rove`, put the result on `onKeyDown`, give them no `tabIndex` |
| `SkeletonRows`, `SkeletonLines`, `SkeletonDetail` | `count`; put the first two into `<Loading label="Loading …">`, `SkeletonDetail` brings its own |

## Settings pages

```tsx
<SettingsShell active="Security" title="Security" description="…" onNavigate={onNavigate} workspace={workspace} user={user} notify={notify} className={className}>
  <SettingsSection title="Sign-in" description="…" action={<Button size="sm">Add</Button>}>
    <SettingsRow label="Two-step verification" hint="For every member" inline><Switch aria-label="Two-step verification" … /></SettingsRow>
    <SettingsRow label="Metadata URL" htmlFor="url"><SaveField id="url" value={v.url} check={(t) => (t ? undefined : "Add a URL")} onSave={(url) => save({ url })} /></SettingsRow>
  </SettingsSection>
</SettingsShell>
```

`active` is one of Profile, Preferences, Notifications, Privacy, General, Members, Billing, Models, Security, Integrations. `SettingsSection`: `danger` for a red title, `plain` without the card (tables, an `EmptyState`). `SettingsRow`: `inline` keeps switches and buttons on the label's line, `stack` puts a wide control below. `SaveField` is a `TextField` that saves on blur or Enter; Esc takes back.
