"use client";
import { useEffect, useRef, useState, type CSSProperties, type KeyboardEvent } from "react";
import { Icon, Styles, cx, useInView, useLatest, useReducedMotion } from "../lib/core";

export type GlowKeyboardProps = {
  /** Prompts the demo types one after another; each one is sent with Enter */
  prompts?: string[];
  /** Placeholder of the chat input */
  placeholder?: string;
  /** Called when a prompt is sent with Enter – by the demo or the user */
  onSubmit?: (text: string) => void;
  /** Accessible name of the scene */
  label?: string;
  className?: string;
};

const PROMPTS = ["Plan a three-day hike in the Dolomites", "What should I pack for a hut tour?", "Find a quiet trail near Innsbruck"];

/** id, width in key units, legend. Widths of a row add up to 15 */
type Key = [id: string, width: number, legend?: string];
const plain = (keys: string): Key[] => [...keys].map((k) => [k, 1]);
const ROWS: Key[][] = [
  [...plain("`1234567890-="), ["Backspace", 2, "delete"]],
  [["Tab", 1.5, "tab"], ...plain("qwertyuiop[]"), ["\\", 1.5]],
  [["CapsLock", 1.8, "caps lock"], ...plain("asdfghjkl;'"), ["Enter", 2.2, "return"]],
  [["Shift", 2.4, "shift"], ...plain("zxcvbnm,./"), ["ShiftRight", 2.6, "shift"]],
  [["Fn", 1, "fn"], ["Control", 1, "⌃"], ["Alt", 1, "⌥"], ["Meta", 1.3, "⌘"], [" ", 6.4, ""], ["MetaRight", 1.3, "⌘"], ["AltRight", 1, "⌥"], ["ArrowLeft", 1, "←"], ["ArrowRight", 1, "→"]],
];
/** Where the middle of each key sits, in % of the keyboard's width */
const SPOT: Record<string, number> = {};
for (const row of ROWS) { let x = 0; for (const [id, width] of row) { SPOT[id] = ((x + width / 2) / 15) * 100; x += width; } }
const SHIFTED = Object.fromEntries([...'~!@#$%^&*()_+{}|:"<>?'].map((c, i) => [c, "`1234567890-=[]\\;',./"[i]]));
/** The drawn key for a typed character or a KeyboardEvent.key */
const keyOf = (key: string) => (key.length > 1 ? key : (SHIFTED[key] ?? key.toLowerCase()));

type Step = { press?: string; release?: string; text?: string; send?: boolean; wait: number };
/** One prompt as key presses: uneven rhythm, Shift for capitals, and one typo that gets corrected */
function script(prompt: string, seed: number): Step[] {
  const steps: Step[] = [], letters = [...prompt], slip = Math.floor(letters.length * 0.55);
  const pace = (i: number) => 62 + (((Math.sin((i + 1) * 12.9898 + seed * 7.1) * 43758.5453) % 1) + 1) % 1 * 95;
  let text = "";
  const hit = (key: string, next: string, wait: number) => { text = next; steps.push({ press: key, text, wait: 85 }, { release: key, wait }); };
  letters.forEach((letter, i) => {
    if (i === slip && /[a-z]/.test(letter)) {
      const row = ROWS.find((r) => r.some(([k]) => k === letter))!, at = row.findIndex(([k]) => k === letter), wrong = row[at + 1]?.[0].length === 1 ? row[at + 1][0] : row[at - 1][0];
      hit(wrong, text + wrong, 330);
      hit("Backspace", text.slice(0, -1), 190);
    }
    const shift = letter !== keyOf(letter);
    if (shift) steps.push({ press: "Shift", wait: 120 });
    hit(keyOf(letter), text + letter, pace(i) + (letter === " " ? 45 : 0));
    if (shift) steps.push({ release: "Shift", wait: 40 });
  });
  steps.push({ wait: 700 }, { press: "Enter", wait: 120, send: true }, { release: "Enter", wait: 1500 });
  return steps;
}

export function GlowKeyboard({ prompts = PROMPTS, placeholder = "Ask AI anything...", onSubmit, label = "AI chat input above a glass keyboard that lights up with every key", className }: GlowKeyboardProps) {
  const root = useRef<HTMLDivElement>(null), input = useRef<HTMLInputElement>(null);
  const seen = useInView(root), reduced = useReducedMotion();
  const [text, setText] = useState("");
  const [down, setDown] = useState<string[]>([]);
  const [waves, setWaves] = useState<{ id: number; x: number }[]>([]);
  const [taken, setTaken] = useState(false); // the user has the keyboard
  const count = useRef(0);
  const latest = useLatest({ onSubmit, prompts, reduced });

  const press = (id: string) => {
    setDown((all) => (all.includes(id) ? all : [...all, id]));
    if (id in SPOT && !latest.current.reduced) setWaves((all) => [...all.slice(-11), { id: count.current++, x: SPOT[id] }]);
  };
  const release = (id: string) => setDown((all) => all.filter((k) => k !== id));
  const send = (value: string) => { if (value.trim()) latest.current.onSubmit?.(value); setText(""); };
  const act = useLatest({ press, release, send });

  const plan = prompts.join("\n");
  useEffect(() => {
    if (taken || reduced || !seen || !plan.trim()) return;
    let turn = 0, at = 0, steps: Step[] = [], typed = "";
    let timer = setTimeout(function next() {
      if (at >= steps.length) {
        const list = latest.current.prompts.filter((p) => p.trim());
        steps = script(list[turn % list.length], turn); turn++; at = 0;
      }
      const step = steps[at++];
      if (step.press) act.current.press(step.press);
      if (step.release) act.current.release(step.release);
      if (step.text !== undefined) setText((typed = step.text));
      if (step.send) act.current.send(typed);
      timer = setTimeout(next, step.wait);
    }, 900);
    return () => { clearTimeout(timer); setDown([]); setText(""); };
  }, [taken, reduced, seen, plan, act, latest]);

  const onKeyDown = (event: KeyboardEvent<HTMLInputElement>) => {
    if (event.nativeEvent.isComposing) return;
    const side = /^(Shift|Meta|Alt)Right$/.test(event.code);
    press(side ? event.code : keyOf(event.key));
    if (event.key === "Enter") { event.preventDefault(); send(text); }
  };
  const onKeyUp = (event: KeyboardEvent<HTMLInputElement>) => {
    // While ⌘ is held the browser reports no other key as released
    if (event.key === "Meta") return setDown([]);
    release(/^(Shift|Alt)Right$/.test(event.code) ? event.code : keyOf(event.key));
  };

  return (
    <div ref={root} className={cx("ax ax-glow-keyboard", className)} role="group" aria-label={label} onClick={() => input.current?.focus({ preventScroll: true })}>
      <Styles id="glow-keyboard" css={css} />
      <div className="ax-glow-keyboard__scene">
        <div className="ax-glow-keyboard__floor" aria-hidden="true">
          <div><i /><i /><i /></div>
          {waves.map((w) => <span key={w.id} style={{ "--x": w.x } as CSSProperties} onAnimationEnd={() => setWaves((all) => all.filter((o) => o.id !== w.id))} />)}
          <div data-light><i /><i /></div>
        </div>
        <div className="ax-glow-keyboard__field">
          <span className="ax-glow-keyboard__glow" aria-hidden="true">{waves.map((w) => <i key={w.id} style={{ "--x": w.x } as CSSProperties} />)}</span>
          <div className="ax-glow-keyboard__box">
            {!taken && text && <span className="ax-glow-keyboard__caret" aria-hidden="true"><b>{text}</b><i /></span>}
            <input ref={input} type="text" aria-label={placeholder || "Message"} placeholder={placeholder} value={text} autoComplete="off" spellCheck={false} onChange={(event) => setText(event.target.value)} onFocus={() => { setText(""); setTaken(true); }} onBlur={() => { setDown([]); if (!text) setTaken(false); }} onKeyDown={onKeyDown} onKeyUp={onKeyUp} />
            <span className="ax-glow-keyboard__send" data-on={!!text || undefined} aria-hidden="true"><Icon name="up" strokeWidth={2.25} /></span>
          </div>
        </div>
        <div className="ax-glow-keyboard__keys" aria-hidden="true">
          {ROWS.map((row, i) => <div key={i}>{row.map(([id, width, legend]) => <span key={id} data-down={down.includes(id) || undefined} data-word={legend !== undefined && legend.length > 1 ? (SPOT[id] > 50 ? "right" : "left") : undefined} style={{ flexGrow: width }}>{legend ?? id.toUpperCase()}</span>)}</div>)}
        </div>
      </div>
    </div>
  );
}

const css = /* css */ `
.ax-glow-keyboard { --ui-gk-bg: #fafafa; --key: rgba(255, 255, 255, .46); --edge: rgba(255, 255, 255, .8); --legend: rgba(20, 20, 28, .62); --panel: rgba(255, 255, 255, .3); container-type: inline-size; width: 100%; aspect-ratio: 11 / 6; overflow: hidden; background: var(--ui-gk-bg); cursor: text; user-select: none; }
:where(.dark, [data-theme="dark"]) .ax-glow-keyboard { --ui-gk-bg: #111113; --key: rgba(255, 255, 255, .09); --edge: rgba(255, 255, 255, .2); --legend: rgba(255, 255, 255, .72); --panel: rgba(255, 255, 255, .06); }
.ax-glow-keyboard__scene { position: relative; display: flex; flex-direction: column; align-items: center; width: 100%; height: 54.545cqw; isolation: isolate; }
.ax-glow-keyboard__floor, .ax-glow-keyboard__floor div { position: absolute; inset: 0; z-index: -1; } .ax-glow-keyboard__floor div { filter: blur(4.500cqw); } .ax-glow-keyboard__floor i { position: absolute; border-radius: 50%; animation: ax-glow-keyboard-drift 9s ease-in-out infinite alternate; }
.ax-glow-keyboard__floor i:nth-child(1) { left: -8%; bottom: -30%; width: 62%; height: 72%; background: #ff7a1a; } .ax-glow-keyboard__floor i:nth-child(2) { left: 24%; bottom: -36%; width: 58%; height: 78%; background: #ff2d6f; animation-duration: 12s; animation-direction: alternate-reverse; } .ax-glow-keyboard__floor i:nth-child(3) { right: -10%; bottom: -30%; width: 58%; height: 74%; background: #3a7bff; animation-duration: 10s; }
.ax-glow-keyboard__floor [data-light] { mix-blend-mode: plus-lighter; opacity: .55; } .ax-glow-keyboard__floor [data-light] i:nth-child(1) { left: 10%; bottom: -52%; width: 46%; height: 66%; background: #fff; } .ax-glow-keyboard__floor [data-light] i:nth-child(2) { left: 52%; bottom: -54%; width: 44%; height: 64%; background: #fff; }
.ax-glow-keyboard__floor > span { position: absolute; left: calc(19cqw + var(--x) * .62cqw); bottom: -8cqw; width: 18cqw; height: 40cqw; margin-left: -9cqw; border-radius: 50%; background: radial-gradient(closest-side, #ff4d8a, rgba(255, 122, 40, .55) 55%, transparent); filter: blur(1.500cqw); transform-origin: 50% 100%; animation: ax-glow-keyboard-wave .95s cubic-bezier(.2, .7, .3, 1) both; }
.ax-glow-keyboard__field { position: relative; width: 50cqw; margin-top: 6.500cqw; } .ax-glow-keyboard__glow { position: absolute; inset: -.25cqw; border-radius: 3.500cqw; overflow: hidden; filter: blur(.5cqw); } .ax-glow-keyboard__glow i { position: absolute; left: calc(var(--x) * 1%); top: 0; width: 20cqw; height: 100%; margin-left: -10cqw; background: radial-gradient(closest-side, #ff3d7f, #ff9142 55%, transparent); animation: ax-glow-keyboard-flash .8s ease-out both; }
.ax-glow-keyboard__box { position: relative; display: flex; align-items: center; height: 6.400cqw; padding: 0 1.100cqw 0 2.400cqw; border-radius: 3.200cqw; background: var(--x-surface); box-shadow: 0 0 0 max(.5px, .06cqw) var(--x-border2), 0 1.200cqw 3cqw -1.200cqw rgba(20, 20, 50, .25); } .ax-glow-keyboard input, .ax-glow-keyboard__caret { font-family: inherit; font-size: 1.850cqw; line-height: 3cqw; letter-spacing: 0; } .ax-glow-keyboard input { flex: 1; min-width: 0; padding: 0; border: 0; outline: 0; background: none; color: var(--x-ink); user-select: text; } .ax-glow-keyboard input::placeholder { color: var(--x-faint); opacity: 1; } .ax-glow-keyboard__box:has(input:focus-visible) { box-shadow: 0 0 0 max(1.500px, .16cqw) var(--x-focus), 0 1.200cqw 3cqw -1.200cqw rgba(20, 20, 50, .25); }
.ax-glow-keyboard__caret { position: absolute; left: 2.400cqw; white-space: pre; pointer-events: none; } .ax-glow-keyboard__caret b { font-weight: inherit; visibility: hidden; } .ax-glow-keyboard__caret i { display: inline-block; width: max(1px, .16cqw); height: 2.200cqw; vertical-align: -.4cqw; background: #ff3d7f; }
.ax-glow-keyboard__send { display: grid; place-items: center; width: 4.200cqw; height: 4.200cqw; border-radius: 50%; background: var(--x-subtle); color: var(--x-faint); transition: background-color .2s, color .2s; } .ax-glow-keyboard__send[data-on] { background: var(--x-primary); color: var(--x-on-primary); } .ax-glow-keyboard__send svg { width: 2cqw; height: 2cqw; }
.ax-glow-keyboard__keys { display: grid; gap: .55cqw; width: 64cqw; margin-top: 5cqw; padding: 1cqw; border-radius: 2.200cqw; background: var(--panel); box-shadow: inset 0 0 0 max(.5px, .08cqw) var(--edge), 0 2.400cqw 5cqw -2cqw rgba(60, 10, 60, .3); -webkit-backdrop-filter: blur(1.600cqw); backdrop-filter: blur(1.600cqw); } .ax-glow-keyboard__keys > div { display: flex; gap: .55cqw; height: 5.400cqw; }
.ax-glow-keyboard__keys span { display: flex; align-items: center; justify-content: center; flex: 1 1 0; min-width: 0; border-radius: .95cqw; background: var(--key); box-shadow: inset 0 max(.5px, .1cqw) 0 var(--edge), 0 .25cqw .5cqw rgba(40, 10, 50, .12); font-size: 1.350cqw; line-height: 1; font-weight: 500; color: var(--legend); transition: transform .22s var(--x-ease), background-color .3s, color .3s, box-shadow .3s; } .ax-glow-keyboard__keys span[data-word] { align-items: flex-end; padding: .8cqw; font-size: 1.050cqw; } .ax-glow-keyboard__keys [data-word="left"] { justify-content: flex-start; } .ax-glow-keyboard__keys [data-word="right"] { justify-content: flex-end; }
.ax-glow-keyboard__keys span[data-down] { transform: translateY(.22cqw) scale(.955); background: rgba(255, 255, 255, .92); color: #d61f5f; box-shadow: 0 0 2cqw rgba(255, 90, 130, .65); transition-duration: .05s; }
@keyframes ax-glow-keyboard-wave { from { opacity: 0; transform: scale(.7, .25); } 28% { opacity: .85; transform: none; } to { opacity: 0; transform: scale(1.300, .75); } }
@keyframes ax-glow-keyboard-flash { from { opacity: 0; } 18% { opacity: 1; } to { opacity: 0; } }
@keyframes ax-glow-keyboard-drift { from { transform: translate(-7%, 4%) scale(1, .9); } to { transform: translate(9%, -5%) scale(1.080, 1.080); } }
`;
