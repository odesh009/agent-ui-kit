"use client";
import { useId, type CSSProperties, type ReactNode } from "react";
import { AxButton, Icon, Mark, Styles, cx, type IconName } from "../lib/core";
import { AgentStyles, Tag, clamp, formatDuration } from "../lib/agent";
import { Spinner } from "./spinner";

export type PullKind = "weights" | "tokenizer" | "template" | "license" | "config" | "other";
export type PullStatus = "queued" | "pulling" | "done" | "verifying" | "verified" | "failed";
export type PullLayer = {
  id: string;
  label: string;
  /** A tag like "1 of 3" */
  part?: string;
  kind?: PullKind;
  digest?: string;
  /** Bytes */
  size: number;
  /** Bytes that are in */
  done: number;
  /** Follows from done when left out */
  status?: PullStatus;
};
export type PullPhase = "pulling" | "verifying" | "loading" | "ready" | "failed";
export type ModelPullProps = {
  /** Name, an optional detail before the size and the maker's logo */
  model: { name: string; detail?: string; icon?: ReactNode };
  layers: PullLayer[];
  /** Where the pull stands */
  phase: PullPhase;
  /** Bytes per second, shown while pulling */
  speed?: number;
  /** Seconds left, shown while pulling */
  eta?: number;
  /** How much is loaded into memory, 0–1 */
  loaded?: number;
  /** What went wrong, shown when failed */
  error?: string;
  /** Shows a Run button once the model is ready */
  onRun?: () => void;
  /** Shows a Retry button when the pull failed */
  onRetry?: () => void;
  /** Read to screen readers as the section's name */
  title?: string;
  className?: string;
};

const BADGE: Record<PullPhase, { label: string; tone: string }> = {
  pulling: { label: "Pulling", tone: "blue" }, verifying: { label: "Verifying", tone: "blue" }, loading: { label: "Loading", tone: "blue" }, ready: { label: "Ready", tone: "green" }, failed: { label: "Failed", tone: "red" },
};
const STEPS = ["Pull", "Verify", "Load", "Ready"];
const ICONS: Record<PullKind, IconName> = { weights: "folder", tokenizer: "list", template: "file", license: "shield", config: "settings", other: "file" };
const STATUS: Record<PullStatus, string> = { queued: "Queued", pulling: "Downloading", done: "Downloaded", verifying: "Checking", verified: "Checked", failed: "Failed" };
/** Like ollama: 1 GB is a billion bytes */
const bytes = (n: number) => { const at = n < 1000 ? 0 : Math.min(4, Math.floor(Math.log10(n) / 3)); const v = n / 1000 ** at; return `${v >= 100 || !at ? Math.round(v) : +v.toFixed(1)} ${["B", "KB", "MB", "GB", "TB"][at]}`; };
const fine = (n: unknown): n is number => typeof n === "number" && Number.isFinite(n) && n >= 0;

export function ModelPull({ model, layers, phase, speed, eta, loaded, error = "Download stopped", onRun, onRetry, title = "Model pull", className }: ModelPullProps) {
  const id = useId();
  const seen = new Set<string>();
  const list = layers.filter((l) => !seen.has(l.id) && seen.add(l.id)).map((l) => {
    const size = fine(l.size) ? l.size : 0, done = clamp(fine(l.done) ? l.done : 0, 0, size), full = done >= size;
    const status: PullStatus = l.status ?? (phase === "loading" || phase === "ready" ? "verified" : phase === "verifying" ? "verifying" : full ? "done" : done > 0 ? (phase === "failed" ? "failed" : "pulling") : "queued");
    return { ...l, size, done, status, part: l.part, share: size ? done / size : 1 };
  });
  const size = list.reduce((n, l) => n + l.size, 0), done = list.reduce((n, l) => n + l.done, 0);
  const checked = list.filter((l) => l.status === "verified").length, stopped = list.some((l) => l.done < l.size) || !list.length;
  const at = phase === "failed" ? (stopped ? 0 : 1) : ["pulling", "verifying", "loading", "ready"].indexOf(phase);
  const badge = BADGE[phase] ?? BADGE.pulling;
  const memory = fine(loaded) ? clamp(loaded, 0, 1) : null;
  const side = phase === "pulling" ? [fine(speed) && `${bytes(speed)}/s`, fine(eta) && `${formatDuration(Math.max(1, Math.round(eta)) * 1000).replace(".0s", "s")} left`].filter(Boolean).join(" · ") : phase === "verifying" ? `${checked} of ${list.length} checked` : phase === "loading" ? `Into memory${memory === null ? "" : ` ${Math.round(memory * 100)}%`}` : phase === "failed" ? error : "";

  return (
    <section className={cx("ax ax-model-pull", className)} aria-labelledby={id}>
      <Styles id="model-pull" css={css} />
      <AgentStyles />
      <h3 id={id} className="ax-sr">{title}</h3>
      <div className="ax-card ax-model-pull__card">
        <header>
          <Mark name={model.name} size={28}>{model.icon}</Mark>
          <div className="ax-model-pull__model"><strong className="ax-cut" title={model.name}>{model.name}</strong><span className="ax-num ax-cut">{model.detail && `${model.detail} · `}{phase === "pulling" || (phase === "failed" && stopped) ? `${bytes(done)} of ${bytes(size)}` : bytes(size)}</span></div>
          <Tag tone={badge.tone} key={badge.tone} className="ax-model-pull__badge">{phase === "ready" ? <Icon name="check" size={12} strokeWidth={2.5} /> : phase === "failed" ? <Icon name="alert" size={12} strokeWidth={2} /> : <Spinner size={11} />}<span role="status">{badge.label}</span>{phase === "pulling" && <span className="ax-num" aria-hidden="true">{size ? Math.floor((done / size) * 100) : 0}%</span>}</Tag>
        </header>
        {!list.length ? <p className="ax-model-pull__empty">{phase === "pulling" ? "Reading the manifest…" : "No layers"}</p> : <ul>{list.map((l, i) => (
          <li key={l.id} data-status={l.status} style={{ "--tint": l.status === "failed" ? "var(--x-red)" : (l.kind ?? "weights") === "weights" ? "var(--x-blue)" : "var(--x-green)", animationDelay: `${i * 45}ms` } as CSSProperties}>
            <span className="ax-model-pull__icon" aria-hidden="true"><Icon name={ICONS[l.kind ?? "weights"] ?? "file"} size={15} /></span>
            <span className="ax-model-pull__name"><span className="ax-cut" title={l.label}>{l.label}</span>{l.part && <span className="ax-model-pull__part ax-num">{l.part}</span>}{l.digest && <code className="ax-cut" title={l.digest}>{l.digest}</code>}</span>
            <span className="ax-model-pull__bar" aria-hidden="true"><i style={{ width: `${l.share * 100}%` }} /></span>
            <span className="ax-model-pull__size ax-num" aria-hidden="true">{l.status === "queued" ? "Queued" : l.status === "failed" ? "Failed" : l.share < 1 ? `${bytes(l.done)} of ${bytes(l.size)}` : bytes(l.size)}</span>
            <span className="ax-model-pull__state" aria-hidden="true">{l.status === "verified" ? <Icon name="check" size={14} strokeWidth={2.25} /> : l.status === "failed" ? <Icon name="close" size={14} strokeWidth={2.25} /> : (l.status === "pulling" || l.status === "verifying") && <Spinner size={12} />}</span>
            <span className="ax-sr">{Math.floor(l.share * 100)}% of {bytes(l.size)}, {STATUS[l.status]}</span>
          </li>
        ))}</ul>}
        <footer>
          <ol aria-label="Progress">{STEPS.map((s, i) => { const past = i < at || phase === "ready"; return <li key={s} aria-current={i === at ? "step" : undefined} data-past={past || undefined} data-failed={(phase === "failed" && i === at) || undefined}><span aria-hidden="true">{past ? <Icon name="check" size={10} strokeWidth={3} /> : phase === "failed" && i === at ? <Icon name="close" size={10} strokeWidth={3} /> : null}</span><em>{s}</em></li>; })}</ol>
          <div className="ax-model-pull__side">
            {side && <span className="ax-num" data-failed={phase === "failed" || undefined} title={side}>{side}</span>}
            {phase === "loading" && memory !== null && <span className="ax-model-pull__memory" aria-hidden="true"><i style={{ width: `${memory * 100}%` }} /></span>}
            {phase === "ready" && onRun && <AxButton tone="primary" onClick={onRun}>Run</AxButton>}
            {phase === "failed" && onRetry && <AxButton tone="secondary" onClick={onRetry}><Icon name="refresh" size={14} />Retry</AxButton>}
          </div>
        </footer>
      </div>
    </section>
  );
}

const css = /* css */ `
.ax-model-pull { width: 100%; container-type: inline-size; } .ax-model-pull__card { padding: 14px 16px 12px; }
.ax-model-pull header { display: flex; align-items: center; gap: 10px; margin-bottom: 10px; } .ax-model-pull__model { display: grid; flex: 1; min-width: 0; } .ax-model-pull__model strong { font-weight: 600; line-height: 18px; } .ax-model-pull__model span { font-size: 12px; line-height: 16px; color: var(--x-muted); } .ax-model-pull__badge { animation: ax-pop .24s var(--x-ease); }
.ax-model-pull ul { margin-bottom: 10px; } .ax-model-pull ul li { display: grid; grid-template-columns: 16px minmax(0, 1fr) minmax(80px, 30%) 118px 14px; align-items: center; gap: 0 10px; min-height: 34px; animation: ax-in .36s var(--x-ease) backwards; }
.ax-model-pull__icon { display: grid; color: var(--x-faint); } .ax-model-pull__name { display: flex; align-items: center; gap: 7px; min-width: 0; } .ax-model-pull__name > :first-child { flex: 0 1 auto; } .ax-model-pull__part { flex: none; padding: 0 5px; border-radius: 4px; font-size: 11px; line-height: 16px; background: var(--x-subtle); color: var(--x-muted); } .ax-model-pull code { flex: 0 50 100px; font: 11px/16px var(--x-mono); color: var(--x-faint); }
.ax-model-pull__bar, .ax-model-pull__memory { height: 5px; border-radius: 3px; overflow: hidden; background: color-mix(in srgb, var(--tint) 14%, var(--x-surface)); } .ax-model-pull__bar { position: relative; } .ax-model-pull__bar i, .ax-model-pull__memory i { position: relative; overflow: hidden; display: block; height: 100%; border-radius: 3px; background: var(--tint); transition: width .5s linear, background-color .2s; }
.ax-model-pull [data-status="pulling"] .ax-model-pull__bar i::after, .ax-model-pull [data-status="verifying"] .ax-model-pull__bar::after { content: ""; position: absolute; inset: 0; background: linear-gradient(90deg, transparent, color-mix(in srgb, var(--x-surface) 60%, transparent), transparent); animation: ax-model-pull-sheen 1.5s linear infinite; }
.ax-model-pull__size { font-size: 12px; text-align: right; white-space: nowrap; color: var(--x-muted); } .ax-model-pull [data-status="queued"] :is(.ax-model-pull__size, .ax-model-pull__name) { color: var(--x-faint); } .ax-model-pull [data-status="failed"] .ax-model-pull__size, .ax-model-pull__side > [data-failed] { color: var(--x-danger); }
.ax-model-pull__state { display: grid; place-items: center; color: var(--x-faint); } .ax-model-pull [data-status="verified"] .ax-model-pull__state { color: var(--x-green); animation: ax-pop .26s var(--x-ease); } .ax-model-pull [data-status="failed"] .ax-model-pull__state { color: var(--x-red); }
.ax-model-pull footer { display: flex; align-items: center; justify-content: space-between; gap: 12px; min-height: 40px; padding-top: 11px; border-top: 1px solid var(--x-border); font-size: 12px; } .ax-model-pull ol { display: flex; gap: 14px; color: var(--x-faint); } .ax-model-pull ol li { display: flex; align-items: center; gap: 6px; } .ax-model-pull ol em { font-style: normal; } .ax-model-pull ol li > span { display: grid; place-items: center; width: 14px; height: 14px; border-radius: 50%; box-shadow: inset 0 0 0 1.500px var(--x-border2); }
.ax-model-pull ol [data-past] { color: var(--x-muted); } .ax-model-pull ol [data-past] > span { color: var(--x-surface); background: var(--x-green); box-shadow: none; } .ax-model-pull ol [aria-current] { color: var(--x-ink); font-weight: 500; } .ax-model-pull ol [aria-current]:not([data-past]) > span { box-shadow: inset 0 0 0 4px var(--x-blue); } .ax-model-pull ol [data-failed] > span { color: var(--x-surface); background: var(--x-red); box-shadow: none !important; }
.ax-model-pull__side { display: flex; align-items: center; gap: 10px; min-width: 0; color: var(--x-muted); } .ax-model-pull__side > span { min-width: 0; } .ax-model-pull__side .ax-btn { animation: ax-pop .24s var(--x-ease); } .ax-model-pull__memory { --tint: var(--x-blue); width: 56px; flex: none; }
.ax-model-pull__empty { padding: 22px 0; text-align: center; font-size: 12px; color: var(--x-faint); }
@container (max-width: 599px) { .ax-model-pull code { display: none; } }
@container (max-width: 459px) { .ax-model-pull ul li { grid-template-columns: 16px minmax(0, 1fr) auto 14px; align-content: center; gap: 4px 10px; min-height: 46px; } .ax-model-pull__bar { grid-row: 2; grid-column: 2 / -1; } }
@container (max-width: 379px) { .ax-model-pull ol { gap: 6px; } .ax-model-pull ol li:not([aria-current]) em { position: absolute; width: 1px; height: 1px; overflow: hidden; clip-path: inset(50%); } }
@keyframes ax-model-pull-sheen { from { transform: translateX(-100%); } to { transform: translateX(100%); } }
@media (prefers-reduced-motion: reduce) { .ax-model-pull__bar i::after, .ax-model-pull__bar::after { display: none; } }
`;
