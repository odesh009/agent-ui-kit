"use client";

import { useEffect, useRef, useState, type CSSProperties, type KeyboardEvent } from "react";
import { Avatar, AvatarGroup } from "../components/avatar";
import { Button } from "../components/button";
import { Calendar, type CalendarEvent, type CalendarTone, type CalendarView } from "../components/calendar";
import { Dialog } from "../components/dialog";
import { DropdownMenu } from "../components/dropdown-menu";
import { Popover } from "../components/popover";
import { SegmentedControl } from "../components/segmented-control";
import { Dot, toneColor } from "../lib/agent";
import { AxButton, cx, Icon, Live, Styles } from "../lib/core";
import { appNav, AppShell, EmptyState, Loading, Page, PageHeader, PageToolbar, SearchField, ShellIcon, Skeleton, useNotify, type ShellUser } from "../lib/shell";

/*
 * Schedule – what's up next as cards with a join link, and under them the calendar. A meeting opens in a window over
 * the app with its people, agenda and notes.
 */

export type ScheduleReply = "yes" | "maybe" | "no" | "waiting";
export type ScheduleEvent = Omit<CalendarEvent, "people"> & {
  people?: { name: string; avatar?: string; reply?: ScheduleReply; /** e.g. "Host" or "Design" */ role?: string }[];
  agenda?: string[];
  notes?: string;
};
export type ScheduleScreenProps = {
  /** Every meeting; start and end as wall time, "2026-12-09T10:00". A sample week when left out */
  events?: ScheduleEvent[];
  /** The calendars in the filter, one per color */
  calendars?: { tone: CalendarTone; name: string }[];
  /** Today as "2026-12-09" – the sample's Wednesday, or the real today with your own events */
  today?: string;
  /** Minutes after midnight for now; the clock when left out */
  now?: number;
  /** New meeting in the bar */
  onNewMeeting?: () => void;
  /** Called with the label of a sidebar item */
  onNavigate?: (label: string) => void;
  /** Workspace name in the sidebar */
  workspace?: string;
  /** Account at the bottom of the sidebar */
  user?: ShellUser;
  /** Gray cards and calendar */
  loading?: boolean;
  /** Nothing on the calendar yet */
  empty?: boolean;
  /** Extra class on the root */
  className?: string;
};

const DAY = 1440, MIN = 60_000;
const pad = (n: number) => String(n).padStart(2, "0");
/** Wall time counted in UTC minutes, so no time zone moves a meeting */
const mins = (text: string) => { const m = /^(\d{4})-(\d\d)-(\d\d)(?:T(\d\d):(\d\d))?/.exec(text ?? ""); return m ? Date.UTC(+m[1], +m[2] - 1, +m[3], +(m[4] ?? 0), +(m[5] ?? 0)) / MIN : NaN; };
const iso = (min: number) => new Date(min * MIN).toISOString().slice(0, 10);
const add = (day: string, n: number) => iso(mins(day) + n * DAY);
const monday = (day: string) => add(day, -((new Date(mins(day) * MIN).getUTCDay() + 6) % 7));
const month = (day: string, n: number) => new Date(Date.UTC(+day.slice(0, 4), +day.slice(5, 7) - 1 + n, 1)).toISOString().slice(0, 10);
const say = (day: string, options: Intl.DateTimeFormatOptions) => (Number.isNaN(mins(day)) ? "" : new Intl.DateTimeFormat("en-US", { ...options, timeZone: "UTC" }).format(mins(day) * MIN));
const clock = (min: number) => { const m = ((min % DAY) + DAY) % DAY, h = Math.floor(m / 60); return `${h % 12 || 12}:${pad(m % 60)} ${h < 12 ? "AM" : "PM"}`; };
const length = (min: number) => (min < 60 ? `${min} min` : `${Math.floor(min / 60)} h${min % 60 ? ` ${min % 60} min` : ""}`);
const range = (view: CalendarView, day: string) => {
  if (view === "day") return say(day, { month: "short", day: "numeric", year: "numeric" });
  if (view === "month") return say(day, { month: "long", year: "numeric" });
  if (view === "year") return day.slice(0, 4);
  const from = monday(day), to = add(from, 6);
  return `${say(from, { month: "short", day: "numeric" })} – ${say(to, from.slice(0, 7) === to.slice(0, 7) ? { day: "numeric" } : { month: "short", day: "numeric" })}`;
};

const P = { alex: { name: "Alex Morgan" }, priya: { name: "Priya Shah" }, jonas: { name: "Jonas Weber" }, mei: { name: "Mei Tanaka" }, luca: { name: "Luca Rossi" }, sofia: { name: "Sofia Alvarez" }, noor: { name: "Noor Haddad" } };
const TODAY = "2026-12-09", NOW = 9 * 60 + 40;
const meet = (id: string, title: string, day: number, from: string, to: string, tone: CalendarTone, people: ScheduleEvent["people"] = [], rest: Partial<ScheduleEvent> = {}): ScheduleEvent => ({ id, title, start: `2026-12-${pad(day)}T${from}`, end: `2026-12-${pad(day)}T${to}`, tone, people, ...rest });
const call = { label: "Join call", href: "https://meet.example.com/acme" };
const SAMPLE: ScheduleEvent[] = [
  meet("e1", "Weekly kickoff", 7, "09:00", "09:45", "blue", [{ ...P.alex, reply: "yes", role: "Host" }, { ...P.priya, reply: "yes" }, { ...P.jonas, reply: "yes" }, { ...P.mei, reply: "yes" }], { link: call }),
  meet("e2", "Checkout redesign", 7, "13:00", "14:00", "orange", [{ ...P.mei, reply: "yes", role: "Host" }, { ...P.alex, reply: "yes" }], { link: call }),
  meet("e3", "Interview: support lead", 8, "10:00", "11:00", "teal", [{ ...P.sofia, reply: "yes", role: "Host" }, { ...P.alex, reply: "yes" }], { link: call }),
  meet("e4", "Focus: planning", 8, "14:00", "16:00", "gray"),
  meet("e5", "Standup", 9, "09:30", "10:00", "blue", [{ ...P.alex, reply: "yes" }, { ...P.jonas, reply: "yes", role: "Host" }, { ...P.luca, reply: "maybe" }], { link: call }),
  meet("e6", "Clinic pilot with Dr. Haddad", 9, "10:30", "11:30", "red", [{ ...P.alex, reply: "yes", role: "Host" }, { ...P.noor, reply: "yes", role: "Customer" }, { ...P.priya, reply: "maybe", role: "Product" }, { ...P.sofia, reply: "waiting", role: "Support" }], { link: call, agenda: ["How the first two weeks went", "Open questions about reminders", "What the front desk needs next", "Date for the full rollout"], notes: "Noor joins from her phone. Keep it short and send the summary the same day." }),
  meet("e7", "Design review", 9, "13:00", "14:00", "violet", [{ ...P.mei, reply: "yes", role: "Host" }, { ...P.alex, reply: "yes" }, { ...P.luca, reply: "no" }], { link: call, agenda: ["Empty states", "Dark mode colors", "Next week's scope"] }),
  meet("e8", "Interview: data analyst", 9, "15:00", "15:45", "teal", [{ ...P.priya, reply: "yes", role: "Host" }, { ...P.alex, reply: "waiting" }], { link: call }),
  meet("e9", "Budget 2027", 10, "09:30", "11:00", "blue", [{ ...P.alex, reply: "yes", role: "Host" }, { ...P.jonas, reply: "yes" }], { agenda: ["Numbers so far", "Hiring plan"] }),
  meet("e10", "Focus: launch note", 10, "13:00", "15:00", "gray"), meet("e11", "Rollout check", 10, "15:30", "16:15", "orange", [{ ...P.jonas, reply: "yes", role: "Host" }, { ...P.alex, reply: "maybe" }], { link: call }),
  meet("e12", "Quarterly review", 11, "10:00", "11:30", "violet", [{ ...P.alex, reply: "yes" }, { ...P.priya, reply: "yes", role: "Host" }, { ...P.mei, reply: "yes" }, { ...P.sofia, reply: "yes" }], { link: call }),
  meet("e13", "Team lunch", 11, "12:00", "13:00", "blue", [{ ...P.alex, reply: "yes" }, { ...P.mei, reply: "yes" }, { ...P.luca, reply: "yes" }]), meet("e14", "Planning for January", 16, "10:00", "11:00", "orange", [{ ...P.alex, reply: "yes" }], { link: call }),
];
const CALENDARS: { tone: CalendarTone; name: string }[] = [{ tone: "blue", name: "Team" }, { tone: "orange", name: "Projects" }, { tone: "teal", name: "Interviews" }, { tone: "red", name: "Customers" }, { tone: "violet", name: "Reviews" }, { tone: "gray", name: "Focus" }];
const REPLY: Record<ScheduleReply, { label: string; tone: string }> = { yes: { label: "Going", tone: "green" }, maybe: { label: "Maybe", tone: "amber" }, no: { label: "Can't come", tone: "red" }, waiting: { label: "No answer", tone: "gray" } };
const color = (tone?: CalendarTone) => toneColor(tone === "violet" ? "purple" : tone ?? "blue");
const safe = (href?: string) => (href && /^(https?:|mailto:|\/|#)/i.test(href) ? href : undefined);
const NONE: ScheduleEvent[] = [];

/** The visitor's clock, known in the browser only */
function useClock() {
  const [at, setAt] = useState<{ day: string; min: number } | null>(null);
  useEffect(() => {
    const read = () => { const d = new Date(); setAt({ day: `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`, min: d.getHours() * 60 + d.getMinutes() }); };
    read();
    const timer = setInterval(read, 20_000);
    return () => clearInterval(timer);
  }, []);
  return at;
}

export function ScheduleScreen({ events, calendars = CALENDARS, today: todayProp, now: nowProp, onNewMeeting, onNavigate, workspace = "Acme", user, loading, empty, className }: ScheduleScreenProps) {
  const notify = useNotify(), real = useClock();
  const list = empty ? NONE : events ?? SAMPLE;
  const today = todayProp ?? (events ? real?.day ?? list[0]?.start.slice(0, 10) ?? TODAY : TODAY);
  const now = nowProp ?? (real && real.day === today ? real.min : NOW);
  const [picked, setPicked] = useState<string | null>(null);
  const [view, setView] = useState<CalendarView>("week");
  const [query, setQuery] = useState("");
  const [hidden, setHidden] = useState<CalendarTone[]>([]);
  const [openId, setOpenId] = useState<string | null>(null);
  const [jump, setJump] = useState(false);
  const day = picked ?? today, at = mins(today) + now;

  const words = query.trim().toLowerCase();
  const shown = list.filter((e) => !hidden.includes(e.tone ?? "blue") && (!words || `${e.title} ${(e.people ?? []).map((p) => p.name).join(" ")}`.toLowerCase().includes(words)));
  const next = shown.filter((e) => mins(e.end) > at).sort((a, b) => mins(a.start) - mins(b.start)).slice(0, 4);
  const open = list.find((e) => e.id === openId);
  const starts = (e: ScheduleEvent) => {
    const wait = mins(e.start) - at, days = Math.round((mins(e.start.slice(0, 10)) - mins(today)) / DAY);
    return wait <= 0 ? "Now" : wait < 60 ? `In ${wait} min` : days === 0 ? `In ${Math.floor(wait / 60)} h${wait % 60 ? ` ${wait % 60} min` : ""}` : days === 1 ? "Tomorrow" : days < 7 ? say(e.start, { weekday: "long" }) : say(e.start, { month: "short", day: "numeric" });
  };
  const time = (e: ScheduleEvent) => `${clock(mins(e.start)).replace(":00", "")} – ${clock(mins(e.end)).replace(":00", "")}`;
  const add2 = () => { if (onNewMeeting) onNewMeeting(); else notify("New meeting opens your composer"); };
  const isToday = view === "day" && day === today, isWeek = view === "week" && monday(day) === monday(today);

  return (
    <AppShell active="Calendar" nav={appNav} sideCards={false} workspace={workspace} user={user} onNavigate={onNavigate} notify={notify} className={cx("ax-schedule", className)}>
      <Styles id="schedule" css={css} />
      <PageHeader title="Schedule" actions={<Button size="sm" variant="primary" icon={<Icon name="plus" size={14} />} aria-label="New meeting" disabled={loading} onClick={add2}><span className="ax-schedule-wide">New meeting</span></Button>} />
      <Page>
        {(loading || next.length > 0) && <section aria-label="Up next" className="ax-schedule-next">
          <h2>Up next</h2>
          {loading ? <Loading label="Loading meetings"><ul>{[0, 1, 2, 3].map((i) => <li key={i} className="ax-card ax-schedule-card"><Skeleton width={56} height={9} line={18} /><Skeleton width="78%" height={11} line={20} /><Skeleton width="54%" height={9} line={18} /><footer><Skeleton width={52} height={20} radius={10} /></footer></li>)}</ul></Loading> : (
            <ul>{next.map((e, i) => { const soon = mins(e.start) - at < 60, href = safe(e.link?.href); return (
              <li key={`${e.id}${i}`} className="ax-card ax-schedule-card" style={{ "--tone": color(e.tone) } as CSSProperties}>
                <span className="ax-num" data-soon={soon || undefined}>{starts(e)}</span>
                <button type="button" aria-haspopup="dialog" aria-label={`${e.title}, ${time(e)}, ${starts(e)}`} onClick={() => setOpenId(e.id)}><b className="ax-cut" title={e.title}>{e.title}</b></button>
                <small className="ax-num">{time(e)}</small>
                <footer>{e.people?.length ? <AvatarGroup max={3} size={20}>{e.people.map((p, j) => <Avatar key={j} name={p.name} src={p.avatar} />)}</AvatarGroup> : <small>Just you</small>}{href && <a className="ax-btn" data-tone={soon ? "primary" : "secondary"} href={href} target="_blank" rel="noreferrer" aria-label={`Join ${e.title}`}>Join</a>}</footer>
              </li>
            ); })}</ul>
          )}
        </section>}
        <PageToolbar label="Calendar" className="ax-schedule-bar" end={<SegmentedControl size="sm" variant="tray" aria-label="View" value={view} onChange={setView} options={(["day", "week", "month", "year"] as const).map((v) => ({ value: v, label: v[0].toUpperCase() + v.slice(1) }))} />}>
          <SearchField value={query} onChange={setQuery} placeholder="Search meetings" />
          <AxButton aria-pressed={isToday} disabled={loading} onClick={() => { setPicked(null); setView("day"); }}>Today</AxButton>
          <AxButton aria-pressed={isWeek} disabled={loading} onClick={() => { setPicked(null); setView("week"); }}>This week</AxButton>
          <span className="ax-schedule-range">
            <AxButton tone="secondary" aria-haspopup="dialog" aria-expanded={jump} aria-label={`${range(view, day)}. Pick a day`} disabled={loading} onClick={() => setJump(!jump)}><Icon name="calendar" size={14} /><span className="ax-num">{range(view, day)}</span></AxButton>
            <Popover open={jump} onClose={() => setJump(false)} align="start" focusOnOpen aria-label="Pick a day"><MiniMonth day={day} today={today} onPick={(d) => { setPicked(d); setJump(false); }} /></Popover>
          </span>
          <DropdownMenu title="Calendars" width={190} trigger={({ triggerProps }) => <AxButton {...triggerProps} tone="secondary" disabled={loading} aria-label={hidden.length ? `Calendars, ${hidden.length} hidden` : "Calendars"}><Icon name="list" size={14} /><span className="ax-schedule-wide">Calendars</span>{hidden.length > 0 && <span className="ax-num ax-muted">{calendars.filter((c) => !hidden.includes(c.tone)).length}/{calendars.length}</span>}</AxButton>}
            items={calendars.map((c) => ({ label: c.name, icon: <Dot tone={color(c.tone)} />, type: "checkbox" as const, checked: !hidden.includes(c.tone), keepOpen: true, onSelect: () => setHidden((h) => (h.includes(c.tone) ? h.filter((t) => t !== c.tone) : [...h, c.tone])) }))} />
        </PageToolbar>
        {loading ? <Loading label="Loading calendar"><div className="ax-card ax-schedule-gray">{Array.from({ length: 5 }, (_, i) => <div key={i}><Skeleton width={44} height={9} line={24} />{[0, 1, 2].filter((n) => (i + n) % 3).map((n) => <Skeleton key={n} height={48 + ((i * 17 + n * 31) % 50)} radius={6} style={{ marginTop: 18 + ((i * 23 + n * 11) % 40) }} />)}</div>)}</div></Loading>
          : !list.length ? <EmptyState title="Nothing on your calendar" text="Plan the first meeting, and it shows up here." icon={<Icon name="calendar" />} action={<Button size="sm" variant="secondary" onClick={add2}>New meeting</Button>} />
          : <>
            {!shown.length && <p className="ax-schedule-none">{words ? `No meetings match “${query.trim()}”.` : "Every calendar is hidden."} <button type="button" onClick={() => { setQuery(""); setHidden([]); }}>Show all</button></p>}
            <Calendar events={shown} bar={false} date={day} onDateChange={setPicked} view={view} onViewChange={setView} today={`${today}T${pad(Math.floor(now / 60) % 24)}:${pad(Math.floor(now) % 60)}`} onEventClick={(e) => setOpenId(e.id)} />
          </>}
        <Live>{loading ? "" : words ? `${shown.length} meetings found` : range(view, day)}</Live>
      </Page>
      <Dialog open={!!open} onOpenChange={(o) => !o && setOpenId(null)} width={620} title={open ? <span className="ax-schedule-title"><i style={{ background: color(open.tone) }} aria-hidden="true" /><bdi>{open.title}</bdi></span> : ""}
        description={open && `${say(open.start, { weekday: "long", month: "long", day: "numeric" })}, ${time(open)}`}
        footer={open && <><Button variant="secondary" onClick={() => setOpenId(null)}>Close</Button>{safe(open.link?.href) && <a className="ax-schedule-join" href={safe(open.link!.href)} target="_blank" rel="noreferrer">{open.link!.label ?? "Join"}</a>}</>}>
        {open && <Meeting event={open} starts={starts(open)} calendar={calendars.find((c) => c.tone === (open.tone ?? "blue"))?.name} />}
      </Dialog>
    </AppShell>
  );
}

function Meeting({ event: e, starts, calendar }: { event: ScheduleEvent; starts: string; calendar?: string }) {
  const people = e.people ?? [], going = people.filter((p) => p.reply === "yes").length;
  return (
    <div className="ax ax-schedule-meeting">
      <dl><div><dt>Starts</dt><dd className="ax-num">{starts}</dd></div><div><dt>Length</dt><dd className="ax-num">{length(Math.max(0, mins(e.end) - mins(e.start)))}</dd></div><div><dt>Going</dt><dd className="ax-num">{people.length ? `${going} of ${people.length}` : "Just you"}</dd></div>{calendar && <div><dt>Calendar</dt><dd>{calendar}</dd></div>}</dl>
      <div className="ax-schedule-columns">
        <section><h3>Agenda</h3>{e.agenda?.length ? <ol>{e.agenda.map((a, i) => <li key={i}><span className="ax-num">{i + 1}</span>{a}</li>)}</ol> : <p className="ax-muted">No agenda yet</p>}{e.notes && <><h3>Notes</h3><p>{e.notes}</p></>}</section>
        {people.length > 0 && <section><h3>People</h3><ul>{people.map((p, i) => { const r = REPLY[p.reply ?? "waiting"] ?? REPLY.waiting; return <li key={i}><Avatar name={p.name} src={p.avatar} size={24} aria-hidden="true" /><span><bdi className="ax-cut">{p.name}</bdi>{p.role && <small>{p.role}</small>}</span><small><Dot tone={r.tone} size={6} />{r.label}</small></li>; })}</ul></section>}
      </div>
    </div>
  );
}

/** One month to pick a day from; one Tab stop, arrows move by day and week */
function MiniMonth({ day, today, onPick }: { day: string; today: string; onPick: (day: string) => void }) {
  const [at, setAt] = useState(day);
  const box = useRef<HTMLDivElement>(null), move = useRef(false);
  const first = `${at.slice(0, 7)}-01`, from = monday(first);
  useEffect(() => { if (move.current) { move.current = false; box.current?.querySelector<HTMLElement>(`[data-day="${at}"]`)?.focus(); } }, [at]);
  const keys = (e: KeyboardEvent) => {
    const by = ({ ArrowLeft: -1, ArrowRight: 1, ArrowUp: -7, ArrowDown: 7 } as Record<string, number>)[e.key];
    const to = by ? add(at, by) : e.key === "PageUp" ? month(at, -1) : e.key === "PageDown" ? month(at, 1) : null;
    if (to) { e.preventDefault(); move.current = true; setAt(to); }
  };
  return (
    <div ref={box} className="ax ax-schedule-mini">
      <header><b aria-live="polite">{say(first, { month: "long", year: "numeric" })}</b><AxButton square aria-label="Previous month" onClick={() => setAt(month(at, -1))}><Icon name="left" size={14} /></AxButton><AxButton square aria-label="Next month" onClick={() => setAt(month(at, 1))}><Icon name="right" size={14} /></AxButton></header>
      <div onKeyDown={keys}>
        {Array.from({ length: 7 }, (_, i) => <span key={i} aria-hidden="true">{say(add(from, i), { weekday: "narrow" })}</span>)}
        {Array.from({ length: 42 }, (_, i) => add(from, i)).map((d) => <button key={d} type="button" data-day={d} data-out={d.slice(0, 7) !== first.slice(0, 7) || undefined} data-today={d === today || undefined} aria-current={d === today ? "date" : undefined} aria-pressed={d === day} tabIndex={d === at ? 0 : -1} aria-label={say(d, { weekday: "long", month: "long", day: "numeric" })} onClick={() => onPick(d)} className="ax-num">{+d.slice(8)}</button>)}
      </div>
    </div>
  );
}

const css = /* css */ `
.ax-schedule-next h2 { margin: 4px 0 8px; font-size: 13px; font-weight: 600; } .ax-schedule-next ul { display: grid; grid-template-columns: repeat(4, minmax(0, 1fr)); gap: 10px; }
.ax-schedule-card { position: relative; display: flex; flex-direction: column; min-width: 0; padding: 12px 12px 12px 16px; transition: transform .2s var(--x-ease), box-shadow .2s; } .ax-schedule-card::before { content: ""; position: absolute; left: 7px; top: 14px; bottom: 14px; width: 3px; border-radius: 2px; background: var(--tone, var(--x-border)); } @media (hover: hover) { .ax-schedule-card:hover { transform: translateY(-2px); } }
.ax-schedule-card > span:first-child, .ax-schedule-card small { font-size: 12px; line-height: 18px; color: var(--x-muted); } .ax-schedule-card > [data-soon] { font-weight: 500; color: var(--x-ink) !important; } .ax-schedule-card > button { display: grid; text-align: left; } .ax-schedule-card > button::after { content: ""; position: absolute; inset: 0; border-radius: var(--x-rl); } .ax-schedule-card > button:focus-visible { outline: none; } .ax-schedule-card > button:focus-visible::after { outline: 2px solid var(--x-focus); outline-offset: 1px; } .ax-schedule-card b { font-weight: 500; }
.ax-schedule-card footer { display: flex; align-items: center; justify-content: space-between; min-height: 26px; margin-top: 10px; } .ax-schedule .ax-schedule-card .ax-btn { position: relative; z-index: 1; height: 24px; padding: 0 9px; font-size: 12px; }
.ax-schedule .ax-schedule-bar { padding: 18px 0 10px; } .ax-schedule-bar [aria-pressed="true"] { background: var(--x-subtle); color: var(--x-ink) !important; } .ax-schedule-range { position: relative; }
.ax-schedule-gray { display: grid; grid-template-columns: repeat(5, 1fr); gap: 12px; height: 420px; padding: 10px 14px; overflow: hidden; }
.ax-schedule-none { margin-bottom: 8px; font-size: 12px; color: var(--x-muted); } .ax-schedule-none button { font-weight: 500; color: var(--x-ink); text-decoration: underline; text-underline-offset: 2px; }
.ax-schedule-title { display: flex; align-items: center; gap: 10px; } .ax-schedule-title i { width: 4px; height: 18px; flex: none; border-radius: 2px; }
.ax-schedule-meeting { container-type: inline-size; } .ax-schedule-meeting dl { display: grid; grid-template-columns: repeat(auto-fit, minmax(110px, 1fr)); gap: 10px; padding: 12px 14px; border-radius: 10px; background: var(--x-subtle); } .ax-schedule-meeting dt { font-size: 12px; color: var(--x-muted); } .ax-schedule-meeting dd { font-weight: 500; }
.ax-schedule-columns { display: grid; grid-template-columns: minmax(0, 1fr) minmax(0, 1fr); gap: 28px; margin-top: 16px; } .ax-schedule-columns section:only-child { grid-column: 1 / -1; } .ax-schedule-columns h3 { margin-bottom: 6px; font-size: 12px; font-weight: 500; color: var(--x-muted); } .ax-schedule-columns p + h3 , .ax-schedule-columns ol + h3 { margin-top: 16px; }
.ax-schedule-columns li { display: flex; align-items: center; gap: 10px; min-height: 32px; } .ax-schedule-columns ol li { align-items: baseline; min-height: 26px; } .ax-schedule-columns ol span { width: 12px; flex: none; font-size: 12px; color: var(--x-faint); } .ax-schedule-columns ul li > span:nth-child(2) { display: flex; gap: 6px; flex: 1; min-width: 0; } .ax-schedule-columns small { flex: none; display: flex; align-items: center; gap: 5px; font-size: 12px; color: var(--x-muted); }
.ax-schedule-join { display: inline-flex; align-items: center; justify-content: center; height: 32px; padding: 0 14px; border-radius: var(--x-r); background: var(--x-primary); font-weight: 500; font-size: 13px; color: var(--x-on-primary) !important; } .ax-schedule-join:hover { opacity: .88; } .ax-schedule-join:focus-visible { outline: 2px solid var(--x-focus); outline-offset: 2px; }
.ax-schedule-mini { width: 224px; } .ax-schedule-mini header { display: flex; align-items: center; margin-bottom: 4px; } .ax-schedule-mini header b { flex: 1; padding-left: 6px; font-weight: 600; } .ax-schedule-mini > div { display: grid; grid-template-columns: repeat(7, 32px); text-align: center; } .ax-schedule-mini span { font-size: 11px; line-height: 24px; color: var(--x-faint); }
.ax-schedule-mini [data-day] { height: 30px; border-radius: 8px; font-size: 12px; text-align: center; } .ax-schedule-mini [data-day]:hover { background: var(--x-subtle); } .ax-schedule-mini [data-out] { color: var(--x-faint); } .ax-schedule-mini [data-today] { font-weight: 700; color: var(--x-blue); } .ax-schedule-mini [aria-pressed="true"] { background: var(--x-primary); color: var(--x-on-primary); }
@container ax-shell-main (max-width: 860px) { .ax-schedule-next ul { grid-template-columns: repeat(2, minmax(0, 1fr)); } }
@container ax-shell-main (max-width: 560px) {
  .ax-schedule-next ul { grid-template-columns: none; grid-auto-flow: column; grid-auto-columns: 78%; margin: -4px -12px; padding: 4px 12px; overflow-x: auto; scroll-snap-type: x mandatory; scroll-padding: 12px; scrollbar-width: none; } .ax-schedule-card { scroll-snap-align: start; }
  .ax-schedule-wide { display: none; } .ax-schedule .ax-schedule-bar > :first-child { flex: 1 0 100%; max-width: none; width: 100%; }
}
@container (max-width: 460px) { .ax-schedule-columns { grid-template-columns: minmax(0, 1fr); gap: 16px; } }
`;
