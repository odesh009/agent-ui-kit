"use client";
import { useEffect, useState } from "react";
import { Icon, Styles, cx } from "../lib/core";
import { AgentStyles, PixelMark } from "../lib/agent";

export type AgentModeProps = {
  /** The placeholder while agent mode is off */
  placeholder?: string;
  /** The placeholder once agent mode is on */
  agentPlaceholder?: string;
  /** The pill's label */
  label?: string;
  /** The agent's id – its pixel pattern comes from it */
  agent?: string;
  /** true holds it on, false holds it off – leave it out and it follows the pointer */
  active?: boolean;
  className?: string;
};

const GLIDE = 460; // the cursor's way to the pill, in ms

export function AgentMode({ placeholder = "Ask anything", agentPlaceholder = "Give the agent a task", label = "Agent", agent = "agent", active, className }: AgentModeProps) {
  const [over, setOver] = useState(false);
  const near = active ?? over;
  const [on, setOn] = useState(active === true);
  const [press, setPress] = useState(false);
  useEffect(() => {
    if (!near) { setOn(false); setPress(false); return; }
    const timers = [setTimeout(() => setPress(true), GLIDE), setTimeout(() => { setPress(false); setOn(true); }, GLIDE + 120)];
    return () => timers.forEach(clearTimeout);
  }, [near]);

  return (
    <div className={cx("ax ax-agent-mode", className)} aria-hidden="true" data-near={near || undefined} data-on={on || undefined} data-press={press || undefined} onPointerEnter={() => setOver(true)} onPointerLeave={() => setOver(false)}>
      <Styles id="agent-mode" css={css} />
      <AgentStyles />
      <div className="ax-agent-mode__sky"><i /><i /><i /><i /></div>
      <div className="ax-agent-mode__composer">
        <div className="ax-agent-mode__text"><i /><span data-off>{placeholder}</span><span data-task>{agentPlaceholder}</span></div>
        <div className="ax-agent-mode__bar">
          <span className="ax-agent-mode__round"><Icon name="plus" size={20} /></span>
          <span className="ax-agent-mode__pill"><PixelMark id={agent} size={16} color="currentColor" active={on} />{label}
            <svg className="ax-agent-mode__cursor" viewBox="0 0 28 30" width="28" height="30"><path d="M5 3.500l17.500 9.300c1 .5.800 1.900-.200 2.200l-7.300 1.800-3.700 6.900c-.5.900-1.900.8-2.200-.2z" fill="#111" stroke="#fff" strokeWidth="1.800" strokeLinejoin="round" /></svg>
          </span>
          <span className="ax-agent-mode__pill" data-plain><Icon name="globe" size={17} />Search</span>
        </div>
      </div>
    </div>
  );
}

const css = /* css */ `
.ax-agent-mode { --ui-agmd-on: var(--x-blue); --ui-agmd-on-bg: color-mix(in srgb, var(--x-blue) 13%, transparent); --ui-agmd-composer: var(--x-surface); --ui-agmd-content: 304px; --sky: #eef3fb; position: relative; width: 100%; height: 100%; min-width: 0; min-height: 400px; overflow: hidden; background: var(--sky); isolation: isolate; user-select: none; cursor: default; }
:where(.dark, [data-theme="dark"]) .ax-agent-mode { --sky: #0f1420; }
.ax-agent-mode__sky { position: absolute; inset: -20%; z-index: -1; filter: blur(48px); } .ax-agent-mode__sky i { position: absolute; width: 62%; height: 58%; border-radius: 50%; opacity: .75; animation: ax-agent-mode-drift 18s ease-in-out infinite alternate; }
.ax-agent-mode__sky i:nth-child(1) { left: 0; top: 4%; background: #a9cbff; } .ax-agent-mode__sky i:nth-child(2) { right: 0; top: 0; background: #d3c6ff; animation-duration: 23s; animation-direction: alternate-reverse; } .ax-agent-mode__sky i:nth-child(3) { left: 14%; bottom: 0; background: #ffd9cf; animation-duration: 27s; } .ax-agent-mode__sky i:nth-child(4) { right: 4%; bottom: 6%; background: #bfe6f5; animation-duration: 21s; animation-direction: alternate-reverse; }
:where(.dark, [data-theme="dark"]) .ax-agent-mode__sky i { opacity: .38; } :where(.dark, [data-theme="dark"]) .ax-agent-mode__sky i:nth-child(1) { background: #2454a8; } :where(.dark, [data-theme="dark"]) .ax-agent-mode__sky i:nth-child(2) { background: #5140a8; } :where(.dark, [data-theme="dark"]) .ax-agent-mode__sky i:nth-child(3) { background: #8a4260; } :where(.dark, [data-theme="dark"]) .ax-agent-mode__sky i:nth-child(4) { background: #1c6b84; }
.ax-agent-mode__composer { position: absolute; top: 50%; left: max(8px, 50% - var(--ui-agmd-content) / 2 - 24px); width: max(100%, 560px); padding: 24px 24px 18px; border-radius: 28px; background: var(--ui-agmd-composer); box-shadow: 0 0 0 .5px var(--x-border), 0 24px 60px -18px rgba(24, 40, 90, .28), 0 4px 14px -4px rgba(24, 40, 90, .1); transform: translateY(-50%); }
.ax-agent-mode__text { position: relative; height: 32px; font-size: 21px; line-height: 32px; letter-spacing: -.01em; color: var(--x-faint); } .ax-agent-mode__text span { position: absolute; left: 5px; white-space: nowrap; transition: opacity .28s, filter .28s, transform .34s var(--x-ease); } .ax-agent-mode__text [data-task], .ax-agent-mode[data-on] [data-off] { opacity: 0; filter: blur(6px); } .ax-agent-mode__text [data-task] { transform: translateY(8px); } .ax-agent-mode[data-on] [data-off] { transform: translateY(-8px); } .ax-agent-mode[data-on] [data-task] { opacity: 1; filter: none; transform: none; color: var(--x-muted); }
.ax-agent-mode__text i { position: absolute; left: 0; top: 4px; width: 2px; height: 24px; border-radius: 1px; background: var(--x-blue); animation: ax-agent-mode-blink 1.1s steps(1) infinite; }
.ax-agent-mode__bar { display: flex; align-items: center; gap: 8px; margin-top: 44px; } .ax-agent-mode__round, .ax-agent-mode__pill { display: inline-flex; align-items: center; justify-content: center; gap: 8px; height: 40px; border-radius: 20px; box-shadow: inset 0 0 0 1px var(--x-border); color: var(--x-muted); } .ax-agent-mode__round { width: 40px; }
.ax-agent-mode__pill { position: relative; padding: 0 16px 0 13px; font-size: 16px; font-weight: 500; transition: color .22s, background-color .22s, box-shadow .22s, transform .2s var(--x-ease); } .ax-agent-mode[data-press] .ax-agent-mode__pill:not([data-plain]) { transform: scale(.955); } .ax-agent-mode[data-on] .ax-agent-mode__pill:not([data-plain]) { color: var(--ui-agmd-on); background: var(--ui-agmd-on-bg); box-shadow: inset 0 0 0 1px color-mix(in srgb, var(--ui-agmd-on) 26%, transparent); }
.ax-agent-mode__cursor { position: absolute; left: 62%; top: 54%; z-index: 2; filter: drop-shadow(0 2px 4px rgba(0, 0, 0, .28)); transform: translate(120px, 104px); transition: transform ${GLIDE}ms cubic-bezier(.45, .05, .2, 1); } .ax-agent-mode[data-near] .ax-agent-mode__cursor { transform: none; } .ax-agent-mode[data-press] .ax-agent-mode__cursor { transform: scale(.88); transition-duration: .1s; }
@keyframes ax-agent-mode-drift { from { transform: translate(-6%, -4%) scale(.95); } to { transform: translate(9%, 7%) scale(1.120); } }
@keyframes ax-agent-mode-blink { 50% { opacity: 0; } }
`;
