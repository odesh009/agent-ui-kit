"use client";
import { useEffect, useId, useLayoutEffect, useRef, useState, type ReactNode } from "react";
import { AgentStyles, PixelMark } from "../lib/agent";
import { cx, Live, Styles, useControllable } from "../lib/core";
import { AgentFleet, type FleetAgent } from "../components/agent-fleet";
import { AgentInbox, type AgentTask } from "../components/agent-inbox";
import { AgentRecap, type RecapEvent } from "../components/agent-recap";
import { SegmentedControl } from "../components/segmented-control";

/** An agent and its sub-agents. A waiting one's `ask` and a failed one's `error` land in the inbox */
export type MissionAgent = Omit<FleetAgent, "children"> & { children?: MissionAgent[] };
/** What happened, and the id of the agent it belongs to */
export type MissionEvent = RecapEvent & { agent: string };
export type MissionFilter = "all" | "running" | "waiting" | "failed";
export type MissionControlProps<A extends MissionAgent = MissionAgent> = {
  /** The agents and their sub-agents */
  agents: A[];
  /** What happened since you looked */
  events?: MissionEvent[];
  /** When you last looked (epoch ms): the curve starts here. The first event when left out */
  since?: number;
  /** The clock for running times and the end of the curve, in epoch ms; real time when left out */
  now?: number;
  /** Picks agents by status. "waiting" counts those that ask and those that failed */
  filter?: MissionFilter;
  /** The filter it starts with */
  defaultFilter?: MissionFilter;
  /** Called when another filter is picked */
  onFilterChange?: (filter: MissionFilter) => void;
  /** Yes to a waiting agent; update its status in your data */
  onApprove?: (agent: A) => void;
  /** No to a waiting agent */
  onReject?: (agent: A) => void;
  /** Another try for a failed agent */
  onRetry?: (agent: A) => void;
  /** Lets a failed agent go, from the fleet: it then counts as done */
  onDismiss?: (agent: A) => void;
  /** Heading above it all */
  title?: string;
  /** Extra class on the root */
  className?: string;
};
export type MissionAction = "approve" | "reject" | "retry" | "dismiss";
/** What the middle of the board gets to draw */
export type MissionView<A extends MissionAgent> = {
  /** Filtered, with your answers applied */
  agents: A[];
  resolve: (id: string, action: MissionAction) => void;
  /** Id of the agent a dot on the curve points at */
  pointed: string | null;
};

const useLayout = typeof window === "undefined" ? useEffect : useLayoutEffect;
const AFTER = { approve: "running", reject: "stopped", retry: "running", dismiss: "done" } as const;
const SAID = { approve: "approved", reject: "rejected", retry: "tries again", dismiss: "dismissed" };
const FILTERS: [MissionFilter, string][] = [["all", "All"], ["running", "Running"], ["waiting", "Needs you"], ["failed", "Failed"]];
const fits = (a: MissionAgent, f: MissionFilter) => f === "all" || a.status === f || (f === "waiting" && a.status === "failed");
/** An agent with everything under it, itself first */
export const missionFlat = <A extends MissionAgent>(list: A[]): A[] => list.flatMap((a) => [a, ...missionFlat((a.children ?? []) as A[])]);

/** The parts Mission Control and Mission Timeline share: filter, curve, inbox, and one state for all of them */
export function MissionBoard<A extends MissionAgent>({ agents: data, events = [], since, now, filter: filterProp, defaultFilter = "all", onFilterChange, onApprove, onReject, onRetry, onDismiss, title, className, children }: MissionControlProps<A> & { children: (view: MissionView<A>) => ReactNode }) {
  const uid = useId();
  const root = useRef<HTMLElement>(null), body = useRef<HTMLDivElement>(null), inbox = useRef<HTMLElement>(null), tall = useRef([0, 0]);
  const [filter, setFilter] = useControllable<MissionFilter>(filterProp, defaultFilter, onFilterChange);
  const [hot, setHot] = useState<string | null>(null), [said, setSaid] = useState("");
  // An answer holds until the agent's status changes in the data. Its events stay settled
  const [own, setOwn] = useState<Record<string, { from: MissionAgent["status"]; to: MissionAgent["status"] }>>({});
  const [settled, setSettled] = useState<string[]>([]);

  const seen = new Set<string>();
  const once = (list: A[]): A[] => list.flatMap((a) => (seen.has(a.id) ? [] : (seen.add(a.id), [{ ...a, children: a.children && once(a.children as A[]) }])));
  const given = once(data), before = new Map(missionFlat(given).map((a) => [a.id, a]));
  const answered = (list: A[]): A[] => list.map((a) => {
    const to = own[a.id]?.from === a.status ? own[a.id].to : undefined;
    return { ...a, ...(to && { status: to }), ...(to === "running" && { ended: undefined }), children: a.children && answered(a.children as A[]) };
  });
  const tree = answered(given), all = missionFlat(tree), byId = new Map(all.map((a) => [a.id, a]));
  // A lead stays with the sub-agents that fit
  const sift = (list: A[]): A[] => list.flatMap((a) => { const kids = sift((a.children ?? []) as A[]); return fits(a, filter) || kids.length ? [{ ...a, children: kids }] : []; });
  const agents = filter === "all" ? tree : sift(tree);

  const statuses = [...before.values()].map((a) => `${a.id}:${a.status}`).join("\n");
  useEffect(() => setOwn((o) => { const keep = Object.entries(o).filter(([id, x]) => before.get(id)?.status === x.from); return keep.length === Object.keys(o).length ? o : Object.fromEntries(keep); }), [statuses]); // eslint-disable-line react-hooks/exhaustive-deps

  const resolve = (id: string, action: MissionAction) => {
    const agent = before.get(id);
    if (!agent || own[id]?.from === agent.status) return;
    setOwn((o) => ({ ...o, [id]: { from: agent.status, to: AFTER[action] } }));
    setSettled((s) => [...s, ...events.filter((e) => e.agent === id && e.kind !== "done").map((e) => e.id)]);
    setSaid(`${agent.name} ${SAID[action]}`);
    ({ approve: onApprove, reject: onReject, retry: onRetry, dismiss: onDismiss })[action]?.(missionFlat(data).find((a) => a.id === id) ?? agent);
    // The card that was answered is gone, so the focus goes to the next one
    if (inbox.current?.contains(document.activeElement)) setTimeout(() => { if (!inbox.current?.contains(document.activeElement)) (inbox.current?.querySelector<HTMLElement>("[data-card] > button") ?? inbox.current)?.focus(); });
  };

  const moments = events.filter((e) => (filter === "all" ? true : byId.has(e.agent) && fits(byId.get(e.agent)!, filter))).map((e) => (settled.includes(e.id) ? { ...e, kind: "done" as const } : e));
  const spot = moments.find((e) => e.id === hot)?.agent, pointed = spot !== undefined && byId.has(spot) ? spot : null;
  const tasks = all.filter((a) => (a.status === "waiting" || a.status === "failed") && fits(a, filter)).map((a): AgentTask => ({ id: a.id, title: a.task, description: a.status === "waiting" ? a.ask : a.error, agent: a.name, status: a.status as "waiting" | "failed", startedAt: a.status === "waiting" ? a.started : undefined }));

  // Agent Recap keeps the dot under the pointer to itself but marks its card, so that is what we watch
  useEffect(() => {
    const el = root.current?.querySelector(".ax-agent-recap__board");
    if (!el || typeof MutationObserver === "undefined") return;
    const watch = new MutationObserver(() => setHot(el.querySelector<HTMLElement>("[data-hot]")?.dataset.card ?? null));
    watch.observe(el, { subtree: true, childList: true, attributeFilter: ["data-hot"] });
    return () => watch.disconnect();
  }, []);
  useLayout(() => { inbox.current?.querySelectorAll<HTMLElement>("[data-card]").forEach((card) => card.toggleAttribute("data-away", pointed !== null && card.dataset.card !== pointed)); });
  // A filter keeps the height the row had with everything in it
  useLayout(() => {
    const el = body.current;
    if (!el) return;
    el.style.minHeight = filter !== "all" && tall.current[0] === el.offsetWidth ? `${tall.current[1]}px` : "";
    if (filter !== "all") return;
    const measure = () => { tall.current = [el.offsetWidth, el.offsetHeight]; };
    measure();
    if (typeof ResizeObserver === "undefined") return;
    const watch = new ResizeObserver(measure);
    watch.observe(el);
    return () => watch.disconnect();
  }, [filter]);

  return (
    <section ref={root} className={cx("ax ax-mission-control", className)} aria-labelledby={`${uid}t`}>
      <Styles id="mission-control" css={css} /><AgentStyles />
      <header>
        <h2 id={`${uid}t`}>{title}</h2>
        <SegmentedControl<MissionFilter> size="sm" variant="tray" aria-label="Show agents" value={filter} onChange={setFilter} options={FILTERS.map(([value, label]) => ({ value, label, count: all.filter((a) => fits(a, value)).length }))} />
      </header>
      <AgentRecap title="Since you looked" events={moments} since={since ?? NaN} until={now} limit={Math.max(1, moments.length)} />
      <div ref={body} className="ax-mission-control__body">
        <div className="ax-mission-control__middle">{agents.length ? children({ agents, resolve, pointed }) : <p className="ax-mission-control__none">{filter === "all" ? "No agents yet" : "No agent fits this filter"}</p>}</div>
        <section ref={inbox} tabIndex={-1} className="ax-mission-control__inbox" aria-labelledby={`${uid}i`}>
          <h3 id={`${uid}i`}>Inbox<span className="ax-num ax-muted">{tasks.length}</span></h3>
          <div className="ax-mission-control__cards">
            {tasks.length ? <AgentInbox view="list" tasks={tasks} onApprove={(t) => resolve(t.id, "approve")} onReject={(t) => resolve(t.id, "reject")} onRetry={(t) => resolve(t.id, "retry")} /> : <p className="ax-mission-control__none">Nothing needs you</p>}
          </div>
        </section>
      </div>
      <Live>{said}</Live>
    </section>
  );
}

export function MissionControl({ title = "Mission control", now, ...rest }: MissionControlProps) {
  const [open, setOpen] = useState<string | null | undefined>(undefined);
  return (
    <MissionBoard {...rest} title={title} now={now}>
      {({ agents, resolve, pointed }) => {
        const lead = pointed ? agents.find((a) => missionFlat([a]).some((x) => x.id === pointed)) : undefined;
        const own = open === undefined || (open && !agents.some((a) => a.id === open)) ? agents[0].id : open;
        // The mark carries whether its card stays, because the fleet draws the cards. Its pattern comes from the name, as in the inbox
        const mark = (list: MissionAgent[], main = true): FleetAgent[] => list.map((a) => ({ ...a, avatar: <span className="ax-mission-control__mark" data-away={(pointed && a.id !== pointed && !(main && a === lead)) || undefined}>{a.avatar ?? <PixelMark id={a.name} size={main ? 18 : 15} active={a.status === "running"} />}</span>, children: a.children && mark(a.children, false) }));
        return <AgentFleet title="Fleet" now={now} agents={mark(agents)} open={lead?.id ?? own} onOpenChange={setOpen} onResolve={(a, action) => resolve(a.id, action)} />;
      }}
    </MissionBoard>
  );
}

const css = /* css */ `
.ax-mission-control { container-type: inline-size; width: 100%; }
.ax-mission-control > header { display: flex; flex-wrap: wrap; align-items: center; justify-content: space-between; gap: 8px 16px; margin-bottom: 16px; }
.ax-mission-control > header h2 { margin: 0; font-size: 16px; line-height: 24px; font-weight: 600; }
/* The curve with its three counts; what waits is in the inbox */
.ax-mission-control .ax-agent-recap > header h2 { font-size: 13px; }
.ax-mission-control .ax-agent-recap__board { display: flex; flex-wrap: wrap; gap: 2px 16px; }
.ax-mission-control .ax-agent-recap__board :is(ul, small) { display: none; }
.ax-mission-control .ax-agent-recap h3 { margin: 0; font-size: 12px; }
.ax-mission-control__body { display: grid; grid-template-columns: minmax(0, 1fr) 300px; gap: 20px; margin-top: 16px; padding-top: 16px; border-top: 1px solid var(--x-border); }
.ax-mission-control__middle { min-width: 0; }
.ax-mission-control__middle .ax-agent-lanes { max-width: none; }
/* The white tile is for logos */
.ax-mission-control .ax-agent-lanes__avatar:has(> .ax-pix) { background: none; box-shadow: none; }
.ax-mission-control__inbox { display: flex; flex-direction: column; min-width: 0; min-height: 300px; outline: 0; }
.ax-mission-control__inbox > h3 { display: flex; gap: 6px; margin: 0 0 10px; font-size: 13px; line-height: 20px; font-weight: 600; }
.ax-mission-control__inbox > h3 span { font-weight: 400; }
/* As tall as the middle: more cards scroll */
.ax-mission-control__cards { flex: 1 1 0; min-height: 0; margin: -3px; padding: 3px; overflow: auto; scrollbar-width: thin; }
.ax-mission-control__cards :is(.ax-agent-inbox__bar, h3, .ax-agent-inbox__more > .ax-muted) { display: none; }
.ax-mission-control__cards .ax-agent-inbox__acts { margin-top: 0; }
.ax-mission-control__cards [data-card] { transition: opacity .2s, box-shadow .2s; }
.ax-mission-control__none { display: grid; place-items: center; min-height: 96px; margin: 0; border: 1px dashed var(--x-border2); border-radius: var(--x-r); font-size: 12px; color: var(--x-muted); }
.ax-mission-control__mark { display: grid; place-items: center; }
.ax-mission-control :is(.ax-agent-fleet__main, .ax-agent-fleet__card) { transition: opacity .2s, box-shadow .2s; }
.ax-mission-control :is(.ax-agent-fleet__main, .ax-agent-fleet__card):has([data-away]), .ax-mission-control [data-away]:is([data-card], .ax-agent-lanes__name, ul) { opacity: .3; }
@container (max-width: 859px) {
  .ax-mission-control__body { grid-template-columns: minmax(0, 1fr); }
  .ax-mission-control__inbox { min-height: 0; }
  .ax-mission-control__cards { flex: none; margin: 0; padding: 0; overflow: visible; }
}
@media (prefers-reduced-motion: reduce) { .ax-mission-control :is([data-card], .ax-agent-fleet__main, .ax-agent-fleet__card, .ax-agent-lanes__name, ul) { transition: none; } }
`;
