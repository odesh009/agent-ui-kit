"use client";
import { Icon, Mark, Styles } from "../lib/core";
import { AgentStyles, Dot, PixelMark } from "../lib/agent";
import { InspectStage } from "./inspect-composer";

export type InspectAgent = {
  name: string;
  model: string;
  /** A picture – the agent's pixel mark when left out */
  avatar?: string;
  /** Names of its tools, shown as small marks */
  tools?: string[];
  task: string;
  status: "running" | "done";
  /** Already formatted, e.g. "$0.42" */
  cost: string;
  /** Already formatted, e.g. "3m 12s" */
  time: string;
};
export type InspectAgentCardProps = {
  /** The card in focus */
  agent?: InspectAgent;
  /** The card faded out above it – null leaves it out */
  above?: InspectAgent | null;
  /** Walks the selection through the rows – false holds it on the header */
  playing?: boolean;
  /** How long the selection stays on a row, in ms */
  hold?: number;
  /** Wait before the first selection, in ms */
  delay?: number;
  /** Tilted the other way and fading out to the left */
  mirror?: boolean;
  /** No tilt */
  flat?: boolean;
  className?: string;
};

const AGENT: InspectAgent = { name: "Research", model: "Claude Opus 5.5", tools: ["Search", "Docs", "Browser"], task: "Compare pricing pages of six competitors and list what changed", status: "running", cost: "$0.42", time: "3m 12s" };
const ABOVE: InspectAgent = { name: "Writer", model: "Claude Sonnet 5.5", tools: ["Docs", "Mail"], task: "Draft the launch note", status: "done", cost: "$0.18", time: "1m 40s" };

function Card({ agent, rows }: { agent: InspectAgent; rows?: boolean }) {
  const row = (i: number, tag: string) => (rows ? { "data-row": i, "data-tag": tag } : {});
  return (
    <div className="ax-inspect-composer__card ax-inspect-agent-card" data-card data-above={!rows || undefined}>
      <div className="ax-inspect-agent-card__head" {...row(0, "Header")}>
        {agent.avatar ? <img src={agent.avatar} alt="" draggable={false} /> : <span className="ax-inspect-agent-card__mark"><PixelMark id={agent.name} size={20} /></span>}
        <span className="ax-inspect-agent-card__name"><strong className="ax-cut">{agent.name}</strong><span className="ax-cut">{agent.model}</span></span>
        <span className="ax-inspect-agent-card__tools">{agent.tools?.slice(0, 3).map((t, i) => <Mark key={i} name={t} size={20} />)}</span>
      </div>
      <p {...row(1, "Task")}>{agent.task}</p>
      <div className="ax-inspect-agent-card__meta ax-num" {...row(2, "Meta")}>
        <span>{agent.status === "running" ? <Dot tone="blue" /> : <Icon name="check" size={13} strokeWidth={2.25} />}{agent.status === "running" ? "Running" : "Done"}</span><span>{agent.time}</span><span>{agent.cost}</span>
      </div>
    </div>
  );
}

export function InspectAgentCard({ agent = AGENT, above = ABOVE, mirror = false, ...stage }: InspectAgentCardProps) {
  return (
    <InspectStage mirror={mirror} {...stage}>
      <Styles id="inspect-agent-card" css={css} />
      <AgentStyles />
      {above !== null && <Card agent={above} />}
      <Card agent={agent} rows />
    </InspectStage>
  );
}

const css = /* css */ `
.ax .ax-inspect-agent-card { top: 146px; } .ax .ax-inspect-agent-card[data-above] { top: -8px; }
.ax-inspect-agent-card__head { display: flex; align-items: center; gap: 10px; } .ax-inspect-agent-card__head img, .ax-inspect-agent-card__mark { width: 34px; height: 34px; flex: none; border-radius: 10px; object-fit: cover; } .ax-inspect-agent-card__mark { display: grid; place-items: center; background: var(--x-subtle); }
.ax-inspect-agent-card__name { display: grid; flex: 1; min-width: 0; line-height: 17px; } .ax-inspect-agent-card__name strong { font-weight: 600; } .ax-inspect-agent-card__name span { font-size: 12px; color: var(--x-muted); } .ax-inspect-agent-card__tools { display: flex; gap: 4px; }
.ax .ax-inspect-agent-card p { margin-top: 14px; font-size: 13px; line-height: 19px; color: var(--x-muted); } .ax-inspect-agent-card__meta { display: flex; gap: 16px; margin-top: 14px; font-size: 12px; line-height: 18px; color: var(--x-muted); } .ax-inspect-agent-card__meta span { display: inline-flex; align-items: center; gap: 6px; } .ax-inspect-agent-card__meta span:first-child { margin-right: auto; color: var(--x-ink); }
`;
