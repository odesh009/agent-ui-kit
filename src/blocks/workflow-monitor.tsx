"use client";
import { useEffect, useRef } from "react";
import { cx, prefersReduced, Styles } from "../lib/core";
import { ComputerUse, type ComputerUseProps } from "../components/computer-use";
import { WorkflowRunTimeline, type PhaseKind, type WorkflowRun } from "../components/workflow-run-timeline";

export type WorkflowMonitorProps = {
  /** The workflow's name: the label of the region for screen readers */
  title?: string;
  /** Everything Computer Use takes, with the page as children */
  agent: ComputerUseProps;
  /** The log: a run per page the agent visits, its clicks and entries as phases. A phase with start = end is a dot */
  runs: WorkflowRun[];
  /** Where the time axis starts; under a day it runs in seconds or minutes */
  from: number | Date;
  /** Where it ends */
  to: number | Date;
  /** A clock you control; without it the now line follows real time */
  now?: number;
  /** Your own names for the phase kinds in the legend */
  labels?: Partial<Record<PhaseKind, string>>;
  /** Shows buttons beside the range to move it */
  onShift?: (dir: -1 | 1) => void;
  /** Called when a run on the timeline is clicked */
  onOpen?: (id: string) => void;
  /** Extra class on the root */
  className?: string;
};
const ROWS = 3;

export function WorkflowMonitor({ title = "Workflow", agent, runs, from, to, now, labels, onShift, onOpen, className }: WorkflowMonitorProps) {
  const root = useRef<HTMLElement>(null);
  const count = new Set(runs.map((r) => r.id)).size, before = useRef(0);
  // A new page scrolls into view, unless someone looks further up
  useEffect(() => {
    const tray = root.current?.querySelector<HTMLElement>(".ax-workflow-run-timeline__scroll"), old = before.current;
    before.current = count;
    if (!tray?.scrollTo || count <= old) return;
    const row = tray.querySelector<HTMLElement>("li")?.offsetHeight ?? 66, away = tray.scrollHeight - tray.scrollTop - tray.clientHeight;
    if (old && away > row * (count - old + 1)) return;
    const share = (Number(runs.at(-1)?.phases[0]?.start ?? from) - Number(from)) / (Number(to) - Number(from) || 1);
    tray.scrollTo({ top: tray.scrollHeight, left: (Number.isFinite(share) ? share : 0) * tray.scrollWidth - tray.clientWidth / 3, behavior: old && !prefersReduced() ? "smooth" : "auto" });
  }, [count]); // eslint-disable-line react-hooks/exhaustive-deps
  return (
    <section ref={root} className={cx("ax ax-card ax-workflow-monitor", className)} aria-label={title} data-more={count > ROWS || undefined}>
      <Styles id="workflow-monitor" css={css} />
      <ComputerUse {...agent} />
      <WorkflowRunTimeline runs={runs} from={from} to={to} now={now} labels={labels} onShift={onShift} onOpen={onOpen} />
    </section>
  );
}

const css = /* css */ `
.ax-workflow-monitor { container-type: inline-size; width: 100%; --ui-wrtc-max-height: 250px; }
.ax-workflow-monitor > .ax-card { max-width: none; border-radius: inherit; background: none; box-shadow: none; }
.ax-workflow-monitor > .ax-computer-use { position: relative; }
/* Take over sits on the page's corner */
.ax-workflow-monitor .ax-computer-use__foot > .ax-btn { position: absolute; z-index: 2; inset-inline-end: 20px; bottom: 58px; box-shadow: 0 0 0 1px var(--x-border2), 0 4px 14px rgb(0 0 0 / .14); }
/* The log lies on a tray, its legend under it */
.ax-workflow-monitor .ax-workflow-run-timeline { --tray: color-mix(in srgb, var(--x-ink) 3%, var(--x-surface)); }
.ax-workflow-monitor .ax-workflow-run-timeline__scroll { height: 250px; margin: 0 10px; border-radius: 10px; background: var(--tray); }
/* Entries lie on the line of whoever has the screen: their titles would overlap, and stay in the run's card */
.ax-workflow-monitor .ax-workflow-run-timeline__phase em { display: none; }
.ax-workflow-monitor .ax-workflow-run-timeline__axis { background: var(--tray); }
.ax-workflow-monitor .ax-workflow-run-timeline footer { position: relative; border-top: 0; }
.ax-workflow-monitor[data-more] .ax-workflow-run-timeline footer::before { content: ""; position: absolute; bottom: 100%; inset-inline: 10px; height: 26px; border-radius: 0 0 10px 10px; background: linear-gradient(transparent, var(--tray)); pointer-events: none; }
@media (pointer: coarse) { .ax-workflow-monitor .ax-computer-use__foot > .ax-btn { bottom: 66px; } }
`;
