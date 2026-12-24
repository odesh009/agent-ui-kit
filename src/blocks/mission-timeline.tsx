"use client";
import { useEffect, useLayoutEffect, useRef } from "react";
import { PixelMark } from "../lib/agent";
import { cx } from "../lib/core";
import { AgentLanes, type LaneTask } from "../components/agent-lanes";
import { MissionBoard, missionFlat, type MissionAgent as BoardAgent, type MissionControlProps, type MissionEvent as BoardEvent, type MissionView } from "./mission-control";

/** A piece of work on an agent's lane */
export type MissionTask = Omit<LaneTask, "agentId">;
/** An agent and its sub-agents; without `tasks` its own task is the block on its lane, once it has started */
export type MissionAgent = Omit<BoardAgent, "children"> & { tasks?: MissionTask[]; children?: MissionAgent[] };
/** What happened, and the id of the agent it belongs to */
export type MissionEvent = BoardEvent;
export type MissionTimelineProps = Omit<MissionControlProps<MissionAgent>, "onDismiss"> & {
  /** How far back the lanes reach, in ms */
  span?: number;
};
const useLayout = typeof window === "undefined" ? useEffect : useLayoutEffect;
const BLOCK = { running: "running", waiting: "waiting", failed: "failed", done: "done", stopped: "done" } as const;

/** The blocks of one agent. Once you have answered, what waited or failed last says so too */
function blocks(a: MissionAgent): LaneTask[] {
  if (!a.tasks) return a.status === "queued" || a.started === undefined ? [] : [{ id: a.id, agentId: a.id, title: a.task, status: BLOCK[a.status], start: a.started, end: a.ended, ask: a.ask, tools: a.tools, summary: a.status === "failed" && a.error ? [a.error] : undefined }];
  const last = a.tasks.findLastIndex((t) => t.status === "waiting" || t.status === "failed");
  return a.tasks.map((t, i) => {
    const task = { ask: a.ask, ...t, agentId: a.id };
    if (i !== last || a.status === "waiting" || a.status === "failed") return task;
    if (a.status === "running") return a.tasks!.slice(i + 1).some((x) => x.status === "running") ? task : { ...task, status: "running", end: undefined };
    return t.status === "waiting" ? { ...task, status: "failed" } : task;
  });
}

export function MissionTimeline({ title = "Mission timeline", now, span = 30 * 60_000, className, ...rest }: MissionTimelineProps) {
  return <MissionBoard<MissionAgent> {...rest} title={title} now={now} className={cx("ax-mission-timeline", className)}>{(view) => <Lanes {...view} now={now} span={span} />}</MissionBoard>;
}

function Lanes({ agents, resolve, pointed, now, span }: MissionView<MissionAgent> & { now?: number; span: number }) {
  const root = useRef<HTMLDivElement>(null), list = missionFlat(agents);
  // Agent Lanes draws names and lanes in the order of the agents
  useLayout(() => {
    for (const rows of [".ax-agent-lanes__name", ".ax-agent-lanes__track > ul"]) root.current?.querySelectorAll(rows).forEach((row, i) => row.toggleAttribute("data-away", pointed !== null && list[i]?.id !== pointed));
  });
  return <div ref={root}><AgentLanes title="Lanes" agents={list.map((a) => ({ id: a.id, name: a.name, model: a.model, avatar: a.avatar ?? <PixelMark id={a.name} size={20} active={a.status === "running"} /> }))} tasks={list.flatMap(blocks)} now={now} span={span} onApprove={(t) => resolve(t.agentId, "approve")} onReject={(t) => resolve(t.agentId, "reject")} /></div>;
}
