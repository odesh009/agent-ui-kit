"use client";
import { useEffect, useRef, useState, type CSSProperties, type KeyboardEvent } from "react";
import { SegmentedControl } from "../components/segmented-control";
import { AgentStyles, PixelMark, clamp } from "../lib/agent";
import { AxButton, Icon, Styles, cx } from "../lib/core";
import { uniqueItems } from "../lib/sidebar";

export type GalleryItem = {
  id: string;
  name: string;
  /** The line under the open panel */
  description: string;
  /** Strong and soft – the panel's artwork is drawn from these two */
  colors: [string, string];
  /** What starts it, e.g. "A refund request arrives" */
  trigger: string;
  steps: string[];
  skills: string[];
  /** What it may not do on its own */
  guardrail: string;
};
export type AgentGalleryProps = {
  /** Heading above the panels */
  title?: string;
  /** Line under the heading */
  subtitle?: string;
  /** Sample agents when left out */
  items?: GalleryItem[];
  /** Panel that starts open – the middle one by default */
  defaultIndex?: number;
  className?: string;
};

const SAMPLE: GalleryItem[] = [
  { id: "refund", name: "Refund desk", description: "Checks the order, applies your policy and pays out small refunds.", colors: ["#e0603a", "#ffd2a8"], trigger: "A refund request arrives", steps: ["Find the order", "Check the refund policy", "Refund the payment", "Reply to the customer"], skills: ["Orders", "Payments", "Email"], guardrail: "Asks a person above $200" },
  { id: "onboard", name: "Onboarding", description: "Sets up a new workspace while your customer is still reading the welcome email.", colors: ["#148f86", "#bfeedd"], trigger: "A contract is signed", steps: ["Create the workspace", "Import the team", "Connect their calendar", "Book the kickoff"], skills: ["CRM", "Calendar", "Directory"], guardrail: "Never invites people outside the company domain" },
  { id: "research", name: "Research", description: "Reads the sources you trust and hands you a brief with every claim cited.", colors: ["#4a4fd6", "#cfd4ff"], trigger: "You ask a question", steps: ["Split the question", "Read 24 sources", "Compare the claims", "Write the brief"], skills: ["Web search", "Library", "Writing"], guardrail: "Marks claims that rest on one source" },
  { id: "triage", name: "Issue triage", description: "Labels new issues, finds duplicates and wakes the right person.", colors: ["#9a3f9d", "#f6cdf0"], trigger: "An issue is opened", steps: ["Reproduce the bug", "Look for duplicates", "Set the priority", "Assign the owner"], skills: ["Repository", "Sandbox", "Chat"], guardrail: "Can't close an issue" },
  { id: "books", name: "Bookkeeping", description: "Matches payments to invoices and leaves only the odd ones for you.", colors: ["#2b6fb8", "#c4e4fb"], trigger: "The bank feed updates", steps: ["Match the payments", "Sort the expenses", "Flag what's missing", "Post to the ledger"], skills: ["Bank feed", "Ledger", "Receipts"], guardrail: "Posts only what matches to the cent" },
];

export function AgentGallery({ title, subtitle, items: given = SAMPLE, defaultIndex, className }: AgentGalleryProps) {
  const items = uniqueItems(given);
  const last = items.length - 1;
  const [picked, setPicked] = useState(defaultIndex ?? Math.floor(last / 2));
  const at = clamp(Number.isFinite(picked) ? Math.round(picked) : 0, 0, Math.max(0, last));
  const track = useRef<HTMLDivElement>(null);
  // After an arrow key the focus follows the open panel; a click keeps it where it is
  const follow = useRef(false);
  useEffect(() => {
    if (!follow.current) return;
    follow.current = false;
    track.current?.querySelector<HTMLElement>("[data-open]")?.focus({ preventScroll: true });
  }, [at]);
  const key = (event: KeyboardEvent) => {
    if (event.defaultPrevented || !/^Arrow(Left|Right)$/.test(event.key)) return;
    const next = clamp(at + (event.key === "ArrowRight" ? 1 : -1), 0, last);
    event.preventDefault();
    if (next !== at) { follow.current = true; setPicked(next); }
  };
  const open = items[at];
  return (
    <section className={cx("ax ax-agent-gallery", className)} aria-roledescription="carousel" aria-label={title ?? "Agents"}>
      <Styles id="agent-gallery" css={css} />
      <AgentStyles />
      {(title || subtitle) && <header>{title && <h2>{title}</h2>}{subtitle && <p>{subtitle}</p>}</header>}
      {!open ? <p className="ax-agent-gallery__none">No agents to show yet</p> : <>
        <div className="ax-agent-gallery__clip">
          <div ref={track} className="ax-agent-gallery__track" onKeyDown={key} style={{ "--n": items.length, "--slim": Math.min(2, last), "--at": clamp(at - 1, 0, Math.max(0, items.length - 3)) } as CSSProperties}>
            {items.map((item, i) => {
              const colors = { "--strong": item.colors?.[0] ?? "#4a4fd6", "--soft": item.colors?.[1] ?? "#cfd4ff" } as CSSProperties;
              return i === at ? (
                <div key={item.id} className="ax-agent-gallery__panel" data-open="" role="group" tabIndex={-1} aria-roledescription="slide" aria-label={`${item.name}, ${i + 1} of ${items.length}`} style={colors}><i className="ax-agent-gallery__art" aria-hidden="true" /><Screen item={item} /></div>
              ) : (
                <button key={item.id} type="button" className="ax-agent-gallery__panel" aria-label={`Show ${item.name}`} style={colors} onClick={() => { follow.current = true; setPicked(i); }}><i className="ax-agent-gallery__art" aria-hidden="true" /><span aria-hidden="true">{item.name}</span></button>
              );
            })}
          </div>
        </div>
        <footer>
          <div aria-live="polite"><p key={open.id} className="ax-in"><b>{open.name}</b> {open.description}</p></div>
          {last > 0 && <span className="ax-agent-gallery__arrows">
            <AxButton square tone="secondary" aria-label="Previous agent" aria-disabled={at === 0} onClick={() => setPicked(Math.max(0, at - 1))}><Icon name="left" /></AxButton>
            <AxButton square tone="secondary" aria-label="Next agent" aria-disabled={at === last} onClick={() => setPicked(Math.min(last, at + 1))}><Icon name="right" /></AxButton>
          </span>}
        </footer>
      </>}
    </section>
  );
}

function Screen({ item }: { item: GalleryItem }) {
  const [tab, setTab] = useState<"run" | "setup">("run");
  const steps = item.steps ?? [], skills = item.skills ?? [];
  return (
    <div className="ax-agent-gallery__screen">
      <div className="ax-agent-gallery__bar">
        <PixelMark id={item.id} color={item.colors?.[0]} size={18} /><b className="ax-cut">{item.name}</b>
        <SegmentedControl size="sm" variant="tray" options={[{ value: "run", label: "Run" }, { value: "setup", label: "Setup" }]} value={tab} onChange={setTab} aria-label={`${item.name} view`} />
      </div>
      {tab === "run" ? (
        <div className="ax-agent-gallery__body" key="run">
          <p className="ax-agent-gallery__trigger"><Icon name="bolt" size={14} /><span>{item.trigger}</span></p>
          <ol>{steps.map((step, i) => <li key={i} data-now={i === steps.length - 1 || undefined}><i aria-hidden="true">{i < steps.length - 1 ? <Icon name="check" size={11} strokeWidth={2.500} /> : <PixelMark id={item.id} color={item.colors?.[0]} size={12} active />}</i><span className="ax-cut" title={step}>{step}</span><span className="ax-muted">{i < steps.length - 1 ? "Done" : "Working"}</span></li>)}</ol>
        </div>
      ) : (
        <dl className="ax-agent-gallery__body" key="setup">
          <dt>Starts when</dt><dd>{item.trigger}</dd>
          <dt>Skills</dt><dd className="ax-agent-gallery__skills">{skills.length ? skills.map((skill) => <span key={skill}>{skill}</span>) : "None"}</dd>
          <dt>Guardrail</dt><dd className="ax-agent-gallery__guard"><Icon name="shield" size={14} />{item.guardrail}</dd>
        </dl>
      )}
    </div>
  );
}

const css = /* css */ `
.ax-agent-gallery { container-type: inline-size; width: 100%; }
.ax-agent-gallery header { text-align: center; margin-bottom: 24px; }
.ax-agent-gallery h2 { font-size: 26px; line-height: 32px; font-weight: 600; letter-spacing: -.02em; text-wrap: balance; }
.ax-agent-gallery header p { margin-top: 6px; font-size: 14px; color: var(--x-muted); }
.ax-agent-gallery__none { padding: 40px; text-align: center; color: var(--x-muted); }
.ax-agent-gallery__clip { overflow: hidden; margin: -3px; padding: 3px; }
.ax-agent-gallery__track { --s: 64px; --g: 8px; display: flex; gap: var(--g); height: 400px; }
.ax-agent-gallery__panel { position: relative; flex: none; width: var(--s); height: 100%; border-radius: 16px; overflow: hidden; transition: width .4s var(--x-ease); }
.ax-agent-gallery__panel[data-open] { width: calc(100% - (var(--n) - 1) * (var(--s) + var(--g))); display: grid; place-items: center; }
.ax-agent-gallery__panel:focus-visible { outline: 2px solid var(--x-blue); outline-offset: 1px; }
.ax-agent-gallery__art { position: absolute; inset: 0; border-radius: inherit; background: radial-gradient(120% 90% at 15% 0%, color-mix(in srgb, var(--soft) 92%, #fff) 0, transparent 60%), radial-gradient(110% 80% at 100% 100%, var(--strong) 0, transparent 70%), linear-gradient(160deg, var(--soft), color-mix(in srgb, var(--strong) 78%, var(--soft))); transition: filter .3s, opacity .3s; }
button.ax-agent-gallery__panel .ax-agent-gallery__art { filter: saturate(.45); opacity: .72; }
button.ax-agent-gallery__panel:is(:hover, :focus-visible) .ax-agent-gallery__art { filter: none; opacity: 1; }
.ax-agent-gallery__panel > span { position: absolute; bottom: 18px; left: 50%; writing-mode: vertical-rl; transform: translateX(-50%) rotate(180deg); max-height: calc(100% - 36px); overflow: hidden; text-overflow: ellipsis; white-space: nowrap; font-weight: 500; color: #fff; text-shadow: 0 1px 3px rgba(0,0,0,.35); }
.ax-agent-gallery__screen { position: relative; width: min(340px, calc(100% - 32px)); padding: 12px; border-radius: 14px; background: var(--x-surface); box-shadow: 0 0 0 .5px var(--x-border), 0 18px 40px -16px rgba(0,0,0,.35); animation: ax-agent-gallery-screen .4s var(--x-ease) .2s both; }
.ax-agent-gallery__bar { display: flex; align-items: center; gap: 8px; }
.ax-agent-gallery__bar b { flex: 1; font-weight: 600; }
.ax-agent-gallery__body { height: 196px; margin-top: 12px; animation: ax-in .25s var(--x-ease) both; overflow: auto; scrollbar-width: none; }
.ax-agent-gallery__trigger { display: flex; align-items: center; gap: 8px; padding: 8px 10px; border-radius: 8px; background: var(--x-subtle); color: var(--x-muted); }
.ax-agent-gallery__trigger svg, .ax-agent-gallery__guard svg { flex: none; }
.ax-agent-gallery__body ol { padding-top: 6px; }
.ax-agent-gallery__body li { display: flex; align-items: center; gap: 8px; min-height: 36px; border-bottom: 1px solid var(--x-border); }
.ax-agent-gallery__body li:last-child { border: 0; }
.ax-agent-gallery__body li > .ax-cut { flex: 1; }
.ax-agent-gallery__body li > .ax-muted { font-size: 12px; }
.ax-agent-gallery__body li i { display: grid; place-items: center; width: 18px; height: 18px; border-radius: 50%; background: var(--x-subtle); color: var(--x-muted); }
.ax-agent-gallery__body dt { font-size: 12px; color: var(--x-muted); }
.ax-agent-gallery__body dd { margin: 2px 0 14px; }
.ax-agent-gallery__skills { display: flex; flex-wrap: wrap; gap: 4px; }
.ax-agent-gallery__skills span { padding: 1px 8px; border-radius: 6px; background: var(--x-subtle); font-size: 12px; }
.ax-agent-gallery__guard { display: flex; align-items: flex-start; gap: 6px; }
.ax-agent-gallery__guard svg { margin-top: 3px; }
.ax-agent-gallery footer { display: flex; align-items: flex-start; justify-content: space-between; gap: 16px; min-height: 40px; margin-top: 14px; }
.ax-agent-gallery footer p { max-width: 520px; color: var(--x-muted); text-wrap: pretty; }
.ax-agent-gallery footer b { font-weight: 600; color: var(--x-ink); margin-inline-end: 4px; }
.ax-agent-gallery__arrows { display: flex; gap: 6px; }
@container (max-width: 760px) {
  .ax-agent-gallery__track { --s: 30px; transform: translateX(calc(var(--at) * -1 * (var(--s) + var(--g)))); transition: transform .4s var(--x-ease); height: 340px; }
  .ax-agent-gallery__panel[data-open] { width: calc(100% - var(--slim) * (var(--s) + var(--g))); }
  .ax-agent-gallery__panel { border-radius: 12px; }
  .ax-agent-gallery__panel > span { font-size: 12px; }
}
@keyframes ax-agent-gallery-screen { from { opacity: 0; transform: translateY(18px); } }
`;
