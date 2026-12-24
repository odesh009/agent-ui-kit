import { useState, type ComponentType, type ReactNode } from "react";
import { Copy01Icon, Delete02Icon, Folder01Icon, PencilEdit02Icon, Search01Icon, Calendar03Icon, PinIcon } from "@hugeicons/core-free-icons";
import * as UI from "../src";

/* Sample data per component. Everything else (controls, tables) comes from the docs. */

export type Demo = {
  /** The component itself – files in ./items set it, so they load on their own */
  component?: ComponentType<any>;
  /** Name in src/index.ts when it isn't the slug in PascalCase */
  export?: string;
  props?: Record<string, any>;
  /** Callback → prop it feeds back, so controlled demos stay live */
  bind?: Record<string, string>;
  /** Callbacks left out, because passing them changes how the component behaves */
  skip?: string[];
  /** For parts that only make sense together */
  render?: (props: any) => ReactNode;
  /** Fills the stage instead of sitting in the middle */
  fill?: boolean;
};

const face = (name: string, hue: number) => `data:image/svg+xml,${encodeURIComponent(`<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 80 80"><rect width="80" height="80" fill="hsl(${hue} 60% 78%)"/><circle cx="40" cy="32" r="14" fill="hsl(${hue} 45% 40%)"/><path d="M12 80c2-20 14-28 28-28s26 8 28 28" fill="hsl(${hue} 45% 40%)"/><title>${name}</title></svg>`)}`;
const cover = (hue: number) => `data:image/svg+xml,${encodeURIComponent(`<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 200 200"><defs><linearGradient id="g" x2="1" y2="1"><stop stop-color="hsl(${hue} 80% 65%)"/><stop offset="1" stop-color="hsl(${hue + 60} 70% 35%)"/></linearGradient></defs><rect width="200" height="200" fill="url(#g)"/><circle cx="130" cy="80" r="46" fill="#fff" opacity=".25"/></svg>`)}`;
const people = [["Maya Chen", 210], ["Jonas Weber", 30], ["Lena Hart", 330]] as const;
const ago = (minutes: number) => new Date(Date.now() - minutes * 60_000);
const glyph = (d: string) => <svg viewBox="0 0 24 24" width="100%" height="100%" fill="currentColor"><path d={d} /></svg>;
const shapes = ["M12 2l9 5v10l-9 5-9-5V7z", "M12 2a10 10 0 100 20 10 10 0 000-20zm0 5a5 5 0 110 10 5 5 0 010-10z", "M3 3h8v8H3zM13 13h8v8h-8zM13 3h8v8h-8z", "M12 2l3 7 7 3-7 3-3 7-3-7-7-3 7-3z", "M4 20L12 4l8 16z", "M2 12a10 10 0 0110-10v20A10 10 0 012 12z"];
const hero = (title: string) => <div style={{ display: "grid", placeItems: "center", height: "100%", fontSize: 30, fontWeight: 600 }}>{title}</div>;
const gradient = (title: string): Demo => ({ fill: true, props: { children: hero(title), speed: 20, fade: 1, intensity: 0.75 } });
const templates = [
  { id: "meeting", title: "Summarize a meeting", category: "Notes", body: "Summarize the meeting below for {audience} in under {length}.", variables: { length: { default: "150 words" }, audience: { description: "Who reads it" } } },
  { id: "error", title: "Explain an error", category: "Debug", body: "Explain this {language} error in plain words: {error}." },
  { id: "release", title: "Write release notes", category: "Writing", body: "Write release notes for {product}. Mention {highlight} first and keep {product} in the title." },
];
const TipKey = UI.TipsPanelKbd;

type Wizard = { name: string; slug: string; invites: string[]; plan: string };
const wizard: UI.Step<Wizard>[] = [
  { id: "workspace", title: "Workspace", heading: "Name your workspace", description: "You can change this later.", render: ({ values, setValues }) => (<>
    <UI.StepperField name="name" label="Workspace name"><UI.StepperInput value={values.name} onChange={(e) => setValues({ name: e.target.value, slug: e.target.value.toLowerCase().replace(/\W+/g, "-") })} /></UI.StepperField>
    <UI.StepperField name="slug" label="Workspace URL" hint="Letters, numbers and dashes"><UI.StepperInput prefix="acme.app/" value={values.slug} onChange={(e) => setValues({ slug: e.target.value })} /></UI.StepperField></>),
    validate: (v) => ({ name: v.name.trim() ? undefined : "Give your workspace a name", slug: v.slug ? undefined : "Choose a URL" }) },
  { id: "team", title: "Team", heading: "Invite your team", render: ({ values, setValues }) => <UI.StepperField name="invites" label="Email addresses" optional><UI.StepperTags value={values.invites} onChange={(invites) => setValues({ invites })} /></UI.StepperField> },
  { id: "plan", title: "Plan", heading: "Pick a plan", render: ({ values, setValues }) => <UI.StepperChoices label="Plan" value={values.plan} onChange={(plan) => setValues({ plan })} options={[{ value: "free", title: "Free", aside: "$0", description: "For trying things out" }, { value: "pro", title: "Pro", aside: "$20", badge: "Popular", description: "For growing teams" }]} /> },
  { id: "review", title: "Review", heading: "Everything right?", render: ({ values, goTo }) => <UI.StepperReview onEdit={goTo} rows={[{ label: "Workspace", value: values.name, step: "workspace" }, { label: "Invites", value: values.invites.join(", "), step: "team" }, { label: "Plan", value: values.plan, step: "plan" }]} /> },
];
function ToastDemo(props: UI.ToasterProps) {
  const [n, setN] = useState(1);
  return (
    <div style={{ position: "relative", width: "100%", height: 360, display: "flex", flexWrap: "wrap", gap: 8, alignContent: "flex-start" }}>
      <UI.Button variant="secondary" onClick={() => { UI.toast(`File ${n} moved to trash`, { description: "Q3 report.pdf", action: { label: "Undo", onClick: () => UI.toast.success("Restored") } }); setN(n + 1); }}>Toast with action</UI.Button>
      <UI.Button variant="secondary" onClick={() => UI.toast.success("Draft saved")}>Success</UI.Button>
      <UI.Button variant="secondary" onClick={() => UI.toast.error("Sync failed", { description: "Connection lost" })}>Error</UI.Button>
      <UI.Button variant="secondary" onClick={() => UI.toast.promise(new Promise((r) => setTimeout(r, 1800)), { loading: { title: "Uploading report…" }, success: "Report uploaded", error: "Upload failed" })}>Promise</UI.Button>
      <UI.Toaster {...props} />
    </div>
  );
}

export const demos: Record<string, Demo> = {
  /* ---------- Chat ---------- */
  "ai-answer": { export: "AIAnswer", props: { question: "Where should we hold the team offsite?", framed: true, animate: true, speed: 38,
    answer: "**Lisbon** fits best: it is inside the budget and most people can make the dates [1,2].\n\n- Flights average €180 from both offices [3]\n- The venue holds 24 people and has two workshop rooms [1]\n\nBook before **March 14** to keep the group rate [4].",
    sources: [{ name: "Notion", title: "Offsite plan – shortlist and budget", href: "https://example.com/plan", snippet: "Budget €4,500 for three nights, 24 people." }, { name: "Slack", title: "#team-offsite – who can make which dates", snippet: "19 of 24 can make the second week of May." }, { name: "Sheets", title: "Flight prices by city", snippet: "Lisbon: €180 on average." }, { name: "Gmail", title: "Group rate from the venue", snippet: "The rate is held until March 14." }], followUps: ["What would Porto cost?", "Who can't make those dates?"] } },
  "chat-composer": { props: { placeholder: "Start by typing...", approval: "ask", tray: true, folders: ["Website", "Q3 report", "Research"] } },
  "cited-answer": { props: { pagesRead: 12, action: { label: "Follow up", onClick: () => {} },
    segments: [{ text: "Prompt caching reuses the processed start of your prompt, so repeated calls get faster.", cite: ["caching"] }, { text: " Streaming makes the rest feel quicker." , cite: ["latency"] }, { text: "Measure the time to the first token, not the total.", cite: ["latency", "metrics"], paragraph: true }],
    sources: [{ id: "caching", site: "Tokenwise", title: "Prompt caching, explained", url: "https://example.com/caching", date: "Sep 18, 2026", quote: "A cached prefix is read instead of recomputed, which cuts the wait on repeated calls.", highlight: ["read instead of recomputed"] }, { id: "latency", site: "Latency Notes", title: "Why streaming feels faster", url: "https://example.com/latency", quote: "Readers judge speed by the first token. Streaming hides the rest of the wait." }, { id: "metrics", site: "Ops Weekly", title: "Measure what people feel", quote: "Track the time to the first token at the 95th percentile." }] } },
  "comments-panel": { props: { title: "Comments", currentUser: { name: "Maya Chen" }, comments: [{ id: "1", author: { name: "Jonas Weber" }, createdAt: ago(4).toISOString(), text: "The second paragraph repeats the intro." }, { id: "2", author: { name: "Lena Hart" }, createdAt: ago(75).toISOString(), text: "/edit Shorten the headline to six words" }, { id: "3", author: { name: "Sara Okafor" }, createdAt: ago(1500).toISOString(), text: "Numbers checked.", resolved: true }] } },
  "model-picker": { props: { defaultValue: "sonnet", models: [{ id: "auto", name: "Auto", description: "Picks per message" }, { id: "opus", name: "Opus", description: "Hardest problems", speed: 2, quality: 5, cost: 5, latencyMs: 2100, pricePerM: 25 }, { id: "sonnet", name: "Sonnet", description: "Everyday work", speed: 4, quality: 4, cost: 3, latencyMs: 900, pricePerM: 15 }, { id: "haiku", name: "Haiku", description: "Quick and light", speed: 5, quality: 3, cost: 1, latencyMs: 400, pricePerM: 4 }] } },
  "thinking-state": { props: { doneLabel: "Finished thinking", stepMs: 1300, steps: [{ kind: "search", label: "Searched the web", sources: [{ label: "acme.com", href: "https://example.com" }, { label: "docs.acme.com" }], moreSources: [{ label: "status.acme.com" }, { label: "forum.acme.com" }] }, { kind: "step", label: "Reading the sources" }, { kind: "step", label: "Drafting your answer" }] } },
  "writing-assistant": { props: { name: "Quill", tagline: "Your writing companion.", greeting: "What should we write?", speech: "simulate" } },
  "message-actions": { props: { text: "Lisbon fits the budget and the dates.", versions: 3, quiet: false } },
  "comment-thread": { props: { currentUser: { name: "Maya Chen" }, assistant: { name: "Atlas", assistant: true }, messages: [{ id: "1", author: { name: "Jonas Weber" }, createdAt: ago(42), text: "Can we ship this on Thursday?" }, { id: "2", author: { name: "Atlas", assistant: true }, createdAt: ago(40), text: "Yes. Two checks are left and both finish tomorrow.", status: "Checked 3 sources", details: ["Read the release plan", "Checked open issues"] }] } },
  /* ---------- Navigation, cards, feedback ---------- */
  "command-menu": { props: { placeholder: "Type a command or search…" } },
  "integration-picker": { props: { appName: "AgentUI", action: "explore" } },
  "project-card": { skip: ["onTasksChange", "onOpenChange"], props: { title: "Onboarding flow", status: "progress", due: "Oct 24", trigger: "hover", members: [{ name: "Mara Lind" }, { name: "Jonas Weber" }], action: { label: "Open", onClick: () => {} }, tasks: [{ id: "welcome", label: "Welcome screen", done: true, assignee: "Mara Lind" }, { id: "workspace", label: "Workspace setup", done: true, assignee: "Jonas Weber" }, { id: "invite", label: "Invite teammates", assignee: "Mara Lind" }, { id: "email", label: "First email", assignee: "Jonas Weber" }] } },
  "setup-guide": { props: { title: "Setup guide", groups: [{ id: "workspace", title: "Set up your workspace", tasks: [{ id: "name", label: "Choose a workspace name", done: true }, { id: "invite", label: "Invite your teammates" }, { id: "tools", label: "Connect your tools" }] }, { id: "verify", title: "Verify your account", tasks: [{ id: "email", label: "Confirm your email" }] }] } },
  toaster: { props: { position: "bottom-right", inline: true, duration: 4000, visibleToasts: 3 }, render: (p) => <ToastDemo {...p} />, fill: true },
  breadcrumb: { props: { items: [{ label: "Agents", href: "#" }, { label: "Research", href: "#" }, { label: "Runs", href: "#" }, { label: "Weekly summary" }] } },
  pagination: { props: { page: 3, total: 480, pageSize: 25, pageSizes: [25, 50, 100] }, bind: { onPageChange: "page", onPageSizeChange: "pageSize" } },
  "profile-menu": { props: { name: "Lena Hartmann", email: "lena@example.com", items: [{ id: "settings", label: "Settings", icon: <UI.SettingsIcon /> }, { id: "docs", label: "Docs", icon: <UI.DocsIcon />, badge: "New" }, { id: "logout", label: "Logout", icon: <UI.LogoutIcon /> }], setup: { done: 3, total: 5, next: "Add a profile photo" } } },
  "tips-panel": { props: { title: "Tips", tips: [{ id: "search", title: "Quick search", description: <>Press <TipKey>⌘K</TipKey> to jump anywhere.</>, action: "Try it" }, { id: "pro", title: "Ready for more?", description: "Unlimited projects and priority support.", action: "See plans", primary: true }] } },
  "notification-stack": { props: { notices: [{ id: "m", badge: "Notice", title: "Scheduled maintenance", text: "We'll be offline on Sunday from 02:00 to 03:00 UTC.", action: { label: "View status" }, pattern: "grid" }, { id: "n", badge: "New", title: "Shared folders", text: "Work on files together.", pattern: "orbit" }, { id: "o", badge: "Tip", title: "Try shortcuts", text: "Press ? to see all of them.", pattern: "rays" }] } },
  "progress-tracker": { props: { title: "Getting started", steps: [{ id: "tools", label: "Connect your tools", done: true }, { id: "notify", label: "Turn on notifications" }, { id: "project", label: "Create a project" }] } },
  "empty-state": { props: { icon: Calendar03Icon, title: "No schedules yet", text: "Runs you ask an agent to repeat show up here.", action: <UI.Button variant="secondary" size="sm">New schedule</UI.Button> } },
  card: { render: (p) => <UI.Card {...p} style={{ width: 340 }}><UI.CardHeader title="Support triage" description="Sorts new tickets and drafts the first reply" /><UI.CardContent>142 tickets this week · 96% resolved</UI.CardContent><UI.CardFooter>Running · started 2 min ago</UI.CardFooter></UI.Card> },
  "change-summary": { props: { period: "This week", changes: [{ label: "Active users", change: "Up 6.1% to 18.2K", tone: "good" }, { label: "Churn", change: "Down to 2.1% from 2.6%", tone: "good", direction: "down" }, { label: "Support tickets", change: "Up 14% to 312", tone: "bad", direction: "up" }] } },
  "smart-recommendation": { props: { options: [{ id: "inc", label: "Incremental sync", reason: "Only 4% of rows changed.", signal: 3 }, { id: "full", label: "Full refresh", reason: "Rebuilds every table.", signal: 1 }] } },
  "decision-inbox": { props: { decisions: [{ id: "renewal", title: "Renew Figma for the design team?", detail: "12 seats · $1,800 per year", primary: "Renew", secondary: "Change seats" }, { id: "access", title: "Give Jonas access to billing?", detail: "Asked 2 hours ago", primary: "Allow", secondary: "Decline" }] } },
  "email-draft": { props: { reference: "SUB-1182", account: "Northwind Logistics", amount: "$8,900", status: "Renews in 5 days", agent: "Renewal agent", attachment: "Renewal-quote.pdf" } },
  /* ---------- Inputs ---------- */
  "billing-schedule": { props: { title: "Create a billing schedule", phase: "Build-out phase", currency: "$", defaultStart: "2026-01-01" } },
  combobox: { bind: { onChange: "value" }, props: { label: "Reviewers", placeholder: "Add reviewers…", value: ["maya", "sara"], creatable: true, options: [{ value: "maya", label: "Maya Chen", hint: "Product Designer", avatar: true, group: "Design" }, { value: "lena", label: "Lena Hart", hint: "Design Lead", avatar: true, group: "Design" }, { value: "sara", label: "Sara Okafor", hint: "Staff Engineer", avatar: true, group: "Engineering" }, { value: "jonas", label: "Jonas Weber", hint: "Engineer", avatar: true, group: "Engineering" }, { value: "elif", label: "Elif Yilmaz", hint: "Head of Product", avatar: true, group: "Product" }] } },
  "date-range-picker": { props: { compare: true, defaultCompare: "previous", weekStartsOn: 1 } },
  dropzone: { skip: ["onUpload"], props: { autoplay: true, accept: [".pdf", ".png", ".jpg", ".xlsx"] } },
  "integration-settings": { skip: ["onGenerateKey"], props: { name: "Web store", count: 128, meta: "Connected on March 4, 2026", defaultValues: { siteUrl: "lumen-studio.com", timeZone: "(GMT +01:00) Berlin" } } },
  "prompt-library": { props: { title: "Prompts", useLabel: "Use prompt", templates } },
  "stepper-form": { props: { steps: wizard, initialValues: { name: "", slug: "", invites: [], plan: "pro" }, submitLabel: "Create workspace" }, skip: ["onComplete"] },
  checkbox: { props: { label: "Email me about mentions", description: "At most one email a day", defaultChecked: true } },
  "color-picker": { props: { label: "Agent color", value: "#0190fe", presets: ["#0190fe", "#13b3a0", "#e8b000", "#a651f0"] }, bind: { onValueChange: "value" } },
  "date-picker": { props: { label: "First run", hint: "Runs start at 9:00." } },
  "filter-menu": { bind: { onChange: "value" }, props: { value: { stage: ["new"] }, groups: [{ id: "stage", label: "Stage", options: [{ id: "new", label: "New lead" }, { id: "won", label: "Won" }] }, { id: "size", label: "Deal size", chipPrefix: "Deal: ", options: [{ id: "s", label: "Under $5k" }, { id: "l", label: "Over $50k" }] }] } },
  "form-field": { props: { label: "Budget per run", hint: "In US dollars.", counter: "2/6" }, render: (p) => <UI.FormField {...p} style={{ width: 280 }}><input defaultValue="40" /></UI.FormField> },
  "number-input": { bind: { onValueChange: "value" }, props: { label: "Max tokens per run", unit: "tokens", value: 32000, min: 1000, max: 200000, step: 1000, hint: "The answer stops here." } },
  "otp-input": { bind: { onChange: "value" }, props: { value: "", separator: true, resendIn: 30 } },
  rating: { bind: { onValueChange: "value" }, props: { "aria-label": "Rate this run", value: 3 } },
  "segmented-control": { bind: { onChange: "value" }, props: { "aria-label": "Section", value: "overview", options: [{ value: "overview", label: "Overview" }, { value: "analytics", label: "Analytics" }, { value: "alerts", label: "Alerts", count: 4 }] } },
  select: { bind: { onChange: "value" }, props: { label: "Default model", value: "auto", options: [{ value: "auto", label: "Auto", description: "Picks the model for each message" }, { value: "opus", label: "Opus", description: "Best for hard questions" }, { value: "custom", label: "Your own model", description: "Add an endpoint first", disabled: true }] } },
  switch: { props: { label: "Daily digest", description: "Runs that finished or failed", defaultChecked: true } },
  "tag-input": { bind: { onChange: "value" }, props: { label: "Invite people", value: ["maya@example.com"], placeholder: "name@company.com", avatar: true, splitOnSpace: true } },
  "text-area": { props: { label: "Company context", hint: "Added to every chat.", maxLength: 2000, counter: true, minRows: 3, maxRows: 8, expandable: true } },
  "text-field": { props: { label: "Workspace URL", prefix: "acme.app/", hint: "Lowercase letters, numbers and dashes.", clearable: true, defaultValue: "northwind" } },
  "time-picker": { bind: { onChange: "value" }, props: { label: "Run at", value: "09:30", step: 15 } },
  "toggle-group": { bind: { onChange: "value" }, props: { "aria-label": "Show runs", value: ["running"], items: [{ value: "running", label: "Running" }, { value: "waiting", label: "Needs you" }, { value: "done", label: "Done" }] } },
  /* ---------- Display ---------- */
  avatar: { props: { name: "Maya Chen", size: 40, status: "online", shape: "circle", kind: "person" } },
  badge: { props: { children: "Running", tone: "info", live: true } },
  button: { props: { children: "Save changes", variant: "primary", size: "md", loading: false } },
  "icon-button": { props: { icon: PinIcon, label: "Pinned runs only", variant: "secondary" } },
  kbd: { props: { keys: ["mod", "K"] } },
  "code-block": { props: { language: "ts", filename: "agents/reviewer.ts", showLineNumbers: true, highlightLines: [3], code: `export const reviewer = defineAgent({\n  name: "Code reviewer",\n  approval: { required: true, timeout: "2h" },\n  maxSteps: 24,\n});` } },
  separator: { render: (p) => <div style={{ display: "flex", flexDirection: p.orientation === "vertical" ? "row" : "column", gap: 10, minWidth: 160 }}><span>12 runs</span><UI.Separator {...p} /><span>1 failed</span></div> },
  skeleton: { props: { width: 220, height: 12 } },
  spinner: { props: { size: 20, label: "Loading" } },
  "tool-call-card": { props: { name: "search_tickets", summary: "Open tickets about billing", status: "success", args: { query: "billing", status: "open", limit: 20 }, result: { count: 7, newest: "TCK-1042" }, duration: 1240, defaultOpen: true } },
  "tree-view": { bind: { onSelect: "selected" }, props: { "aria-label": "Files", defaultExpanded: ["prompts"], selected: "agent", items: [{ id: "prompts", label: "prompts", children: [{ id: "p1", label: "system.md" }, { id: "p2", label: "tools.md" }] }, { id: "agent", label: "agent.yaml", meta: "2 KB" }] } },
  "reaction-bar": { props: { reactions: { like: { count: 1284, active: true }, comment: { count: 48 }, repost: { count: 96 }, share: { count: 12 } } } },
  resizable: { fill: true, props: { direction: "horizontal", keyboardStep: 5 }, render: (p) => <div style={{ height: 300, width: "100%" }}><UI.ResizablePanelGroup {...p}><UI.ResizablePanel defaultSize={35} minSize={20} collapsible><div style={{ padding: 16 }}>Runs</div></UI.ResizablePanel><UI.ResizableHandle withHandle aria-label="Resize" /><UI.ResizablePanel defaultSize={65} minSize={30}><div style={{ padding: 16 }}>Output</div></UI.ResizablePanel></UI.ResizablePanelGroup></div> },
  "scroll-area": { props: { maxHeight: 200, fade: true, "aria-label": "Sources" }, render: (p) => <UI.ScrollArea {...p} style={{ width: 280 }}><ul style={{ margin: 0, padding: 12, listStyle: "none", lineHeight: 2.2 }}>{Array.from({ length: 24 }, (_, i) => <li key={i}>Source {i + 1} · example.com</li>)}</ul></UI.ScrollArea> },
  /* ---------- Overlays ---------- */
  "context-menu": { props: { "aria-label": "File actions", items: [{ label: "Rename", icon: PencilEdit02Icon }, { label: "Duplicate", icon: Copy01Icon, shortcut: "⌘D" }, { label: "Delete file", icon: Delete02Icon, danger: true, divider: true }] }, render: (p) => <UI.ContextMenu {...p}><div tabIndex={0} style={{ padding: "50px 70px", border: "1.5px dashed currentColor", borderRadius: 12, opacity: 0.6 }}>Right-click here</div></UI.ContextMenu> },
  dialog: { skip: ["onOpenChange"], props: { title: "Edit agent", description: "Changes apply from its next run." }, render: (p) => <DialogDemo {...p} /> },
  "dropdown-menu": { skip: ["onOpenChange"], props: { title: "Run", items: [{ label: "Duplicate", icon: Copy01Icon, shortcut: "⌘D" }, { label: "Move to", icon: Folder01Icon, submenu: [{ label: "Research", checked: true }, { label: "Archive", checked: false }] }, { label: "Delete run", icon: Delete02Icon, danger: true, divider: true }] }, render: (p) => <UI.DropdownMenu {...p} trigger={({ triggerProps }) => <UI.Button variant="secondary" {...triggerProps}>Actions</UI.Button>} /> },
  "hover-card": { skip: ["onOpenChange"], props: { width: 260, side: "bottom" }, render: (p) => <UI.HoverCard {...p} content={<div><strong>Research agent</strong><p style={{ margin: "4px 0 0" }}>Reads sources and writes summaries.</p></div>}><a href="#/hover-card">Research agent</a></UI.HoverCard> },
  popover: { skip: ["onClose"], props: { title: "Invite to the workspace", description: "They get an email with a link to join.", width: 300 }, render: (p) => <PopoverDemo {...p} /> },
  tooltip: { skip: ["onOpenChange"], props: { content: "Search runs", shortcut: "⌘K", side: "top" }, render: (p) => <UI.Tooltip {...p}><UI.IconButton variant="secondary" icon={Search01Icon} label="Search runs" title="" /></UI.Tooltip> },
  "thinking-loader": { props: { phases: ["Thinking", "Searching the web", "Reading sources", "Writing response"], interval: 2200 } },
  /* ---------- Motion ---------- */
  "apricot-gradient": gradient("Ideas that flow"), "iris-gradient": gradient("Soft and calm"), "lagoon-gradient": gradient("Clear water"),
  "gradient-floor": { fill: true, props: { children: hero("Ideas start to glow"), speed: 3, colors: ["#FF7700", "#FF0055", "#0073FF"] } },
  "blur-crossfade": { props: { duration: 420, blur: 10, morph: "both" }, render: (p) => <CrossfadeDemo {...p} /> },
  "gradient-text": { props: { children: "Interfaces people feel.", speed: 8, sweep: true }, render: (p) => <div style={{ fontSize: 44, fontWeight: 700, letterSpacing: "-.02em" }}><UI.GradientText key={`${p.sweep}`} {...p} /></div> },
  "tilt-card": { props: { maxTilt: 10, glare: true, scale: 1.02, perspective: 900 }, render: (p) => <UI.TiltCard {...p}><div style={{ width: 320, height: 190, padding: 22, boxSizing: "border-box", borderRadius: 16, color: "#fff", background: "linear-gradient(130deg,#26263a,#5e3ee0)", display: "flex", flexDirection: "column", justifyContent: "space-between" }}><b>Member</b><span>•••• 4821</span></div></UI.TiltCard> },
  "grid-background": { fill: true, props: { children: hero("Build on a steady grid"), size: 48, direction: "diagonal" } },
  "number-ticker": { props: { value: 48240, format: { style: "currency", currency: "USD", maximumFractionDigits: 0 } }, render: (p) => <div style={{ fontSize: 40, fontWeight: 600 }}><UI.NumberTicker {...p} /></div> },
  "shimmer-loader": { export: "ShimmerSkeleton", props: { width: 220, height: 12 }, render: (p) => <div style={{ display: "grid", gap: 12 }}><UI.ShimmerSkeleton {...p} /><UI.ShimmerText>Generating summary…</UI.ShimmerText></div> },
  "text-reveal": { props: { text: "Words that arrive one at a time.", as: "h2" } },
  /* ---------- Blocks and illustrations ---------- */
  "logo-marquee": { fill: true, props: { speed: 36, rows: 1, labels: "beside", logos: ["Northwind", "Ledgerline", "Fieldnote", "Lumen", "Okto", "Harbor"].map((name, i) => ({ name, svg: glyph(shapes[i]), color: `hsl(${i * 60} 60% 50%)` })) } },
  "testimonial-wall": { fill: true, props: { speed: 26, columns: 3, items: ["We replaced three half-finished kits in a sprint.", "The motion is the part nobody notices, which is the point.", "Our approvals went from hours to minutes.", "Setup took an afternoon. The team has not looked back since, and support tickets about the console dropped.", "Dark mode just worked.", "Clear props, clear docs.", "It feels like our own product.", "The keyboard support is excellent.", "Easy to theme."].map((quote, i) => ({ quote, name: people[i % 3][0], role: ["Design Lead", "Staff Engineer", "Product Manager"][i % 3], company: ["Fieldnote", "Ledgerline", "Lumen"][i % 3], rating: i % 2 ? undefined : 5, verified: i % 3 === 0 })) } },
  "agent-team": { props: { prompt: "Build a team to work my inbound pipeline", members: [{ role: "Lead Researcher", avatar: face("Maya", 210), tools: ["linkedin", "hubspot"] }, { role: "Inbound Qualifier", avatar: face("Jonas", 30), tools: ["hubspot", "slack"] }, { role: "Outbound SDR", avatar: face("Lena", 330), tools: ["gmail", "salesforce"] }] } },
  "cover-flow": { fill: true, props: { "aria-label": "New releases", items: ["Low Tide", "Night Drive", "Paper Moon", "Glasshouse", "Slow Signal"].map((title, i) => ({ id: i, title, subtitle: ["Mara Lind", "Okto", "Ilse & June"][i % 3], image: cover(i * 70) })) }, skip: ["onIndexChange"] },
  "layer-stack": { props: { items: [{ title: "Triggered by events", hint: "Webhooks", icon: "bolt" }, { title: "Grounded in your data", hint: "Context", icon: "database" }, { title: "Connected to your apps", hint: "APIs", icon: "plug" }, { title: "Works with any model", hint: "Routing", icon: "spark" }, { title: "Traced at every step", hint: "Logs", icon: "pulse" }] } },
  "team-invite": { props: { avatars: people.map(([name, hue]) => ({ name, src: face(name, hue) })) } },
};

function DialogDemo(props: any) {
  const [open, setOpen] = useState(false);
  return <UI.Dialog {...props} open={open} onOpenChange={setOpen} trigger={<UI.Button variant="secondary">Edit agent</UI.Button>} footer={<><UI.Button variant="secondary" onClick={() => setOpen(false)}>Cancel</UI.Button><UI.Button onClick={() => setOpen(false)}>Save</UI.Button></>}><UI.TextField label="Name" defaultValue="Research agent" /></UI.Dialog>;
}
function PopoverDemo(props: any) {
  const [open, setOpen] = useState(false);
  return <span style={{ position: "relative", display: "inline-flex" }}><UI.Button variant="secondary" aria-haspopup="dialog" aria-expanded={open} onClick={() => setOpen(!open)}>Invite members</UI.Button><UI.Popover {...props} open={open} onClose={() => setOpen(false)}><UI.TextField aria-label="Email" placeholder="name@company.com" /></UI.Popover></span>;
}
function CrossfadeDemo(props: any) {
  const words = ["Save", "Saving your changes…", "Saved"];
  const [i, setI] = useState(0);
  return <UI.Button variant="secondary" onClick={() => setI((i + 1) % 3)}><UI.BlurCrossfade {...props} id={i} as="span">{words[i]}</UI.BlurCrossfade></UI.Button>;
}

export const exportName = (slug: string) => demos[slug]?.export ?? slug.split("-").map((s) => s[0].toUpperCase() + s.slice(1)).join("");
/** Demos of their own in ./items/<slug>.tsx, loaded when they are opened */
const files = import.meta.glob("./items/*.tsx") as Record<string, () => Promise<{ default: Demo }>>;
export const isLoaded = (slug: string) => slug in demos || !files[`./items/${slug}.tsx`];
export async function loadDemo(slug: string) { if (!isLoaded(slug)) demos[slug] = (await files[`./items/${slug}.tsx`]()).default; }

/** Props a demo really gets: sample data, edits, and callbacks that report to the event log */
export function Preview({ slug, props, callbacks, onEvent, onProps }: { slug: string; props: Record<string, any>; callbacks: string[]; onEvent?: (name: string, args: unknown[]) => void; onProps?: (change: Record<string, any>) => void }) {
  const demo = demos[slug] ?? {};
  const all: Record<string, any> = { ...props };
  for (const name of callbacks) {
    if (demo.skip?.includes(name)) continue;
    all[name] = (...args: unknown[]) => { onEvent?.(name, args); const target = demo.bind?.[name]; if (target) onProps?.({ [target]: args[0] }); };
  }
  if (demo.render) return demo.render(all);
  const Component = demo.component ?? (UI as any)[exportName(slug)];
  return <Component {...all} />;
}
