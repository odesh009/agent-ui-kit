"use client";
import { useEffect, useRef, useState, type CSSProperties, type KeyboardEvent, type ReactNode } from "react";
import { AxButton, Fold, Icon, Live, Styles, copyText, cx, useControllable } from "../lib/core";
import { AgentStyles, PixelMark, Tag, roveKeys, useNow } from "../lib/agent";
import { DropdownMenu } from "./dropdown-menu";
import { Tooltip } from "./tooltip";

export type CommitTrailAuthor = { name: string; /** Gets a pixel mark */ agent?: boolean; color?: string; /** A person's own icon */ avatar?: ReactNode };
export type TrailCommit = {
  /** Its hash */
  id: string;
  /** One line; names in `backticks` show as chips */
  message: string;
  author: CommitTrailAuthor;
  coAuthor?: CommitTrailAuthor;
  /** ms, a Date or ISO text; other text shows as it is */
  time?: number | Date | string;
  /** feat, fix, refactor, perf, docs, test, chore, release, merge or your own */
  kind?: string;
  /** A release, as a quiet chip */
  tag?: string;
  files?: number;
  added?: number;
  removed?: number;
  /** The rest of the message */
  body?: string;
  /** On a merge: the commits it brought in */
  commits?: TrailCommit[];
  /** Still being written */
  pending?: boolean;
};
export type CommitTrailLabels = {
  title: string; empty: string; committing: string; untitled: string; copy: string; copied: string; with: string; now: string; switchBranch: string; file: string; branch: string;
  commits: (n: number) => string; files: (n: number) => string; landed: (who: string, message: string) => string;
};
export type CommitTrailProps = {
  /** Newest first */
  commits: TrailCommit[];
  /** More about the names in messages, shown when the pointer rests on one */
  refs?: Record<string, string>;
  /** Rename a kind, or add your own with its color */
  kinds?: Record<string, { label?: string; color?: string }>;
  /** Two or more open a menu to switch */
  branches?: string[];
  branch?: string;
  defaultBranch?: string;
  onBranchChange?: (branch: string) => void;
  /** Id of the open commit */
  open?: string | null;
  defaultOpen?: string | null;
  onOpenChange?: (id: string | null) => void;
  /** Ids of the merges that show their commits */
  expanded?: string[];
  defaultExpanded?: string[];
  onExpandedChange?: (ids: string[]) => void;
  /** Older commits exist: the trail runs on and fades */
  hasMore?: boolean;
  /** px; the list scrolls past it */
  maxHeight?: number;
  /** For the dates */
  locale?: string;
  /** Every word on it */
  labels?: Partial<CommitTrailLabels>;
  /** Extra class on the root */
  className?: string;
};

const WORDS: CommitTrailLabels = {
  title: "Commits", empty: "No commits yet", committing: "Committing", untitled: "Untitled commit", copy: "Copy hash", copied: "Copied", with: "with", now: "now", switchBranch: "Switch branch", file: "File", branch: "Branch",
  commits: (n) => `${n} commit${n === 1 ? "" : "s"}`, files: (n) => `${n} file${n === 1 ? "" : "s"}`, landed: (who, message) => `${who} committed: ${message}`,
};
const KINDS: Record<string, { label: string; color: string }> = {
  feat: { label: "Feature", color: "green" }, fix: { label: "Fix", color: "orange" }, refactor: { label: "Refactor", color: "purple" }, perf: { label: "Perf", color: "teal" }, docs: { label: "Docs", color: "blue" },
  test: { label: "Tests", color: "amber" }, chore: { label: "Chore", color: "gray" }, release: { label: "Release", color: "pink" }, merge: { label: "Merge", color: "color-mix(in srgb, var(--x-blue) 50%, var(--x-purple))" },
};
const BRANCH = "M7 4v10M7 14a3 3 0 100 6 3 3 0 000-6zM17 4a3 3 0 100 6 3 3 0 000-6zM17 10c0 4-4 6-7.500 6.500";
const Fork = ({ size = 12 }: { size?: number }) => <svg viewBox="0 0 24 24" width={size} height={size} fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><path d={BRANCH} /></svg>;
const plain = (message: string) => message.replace(/`/g, "");
const isFile = (name: string) => /\.[a-z0-9]{1,8}$/i.test(name);
const ago = (time: number, now: number, word: string) => {
  const m = Math.floor((now - time) / 60_000);
  return m < 1 ? word : m < 60 ? `${m}m` : m < 1440 ? `${Math.floor(m / 60)}h` : m < 10_080 ? `${Math.floor(m / 1440)}d` : m < 43_200 ? `${Math.floor(m / 10_080)}w` : m < 525_600 ? `${Math.floor(m / 43_200)}mo` : `${Math.floor(m / 525_600)}y`;
};
const toTime = (t: TrailCommit["time"]) => (t === undefined ? NaN : new Date(t).getTime());

export function CommitTrail({ commits: given, refs, kinds, branches = [], branch: branchProp, defaultBranch, onBranchChange, open: openProp, defaultOpen = null, onOpenChange, expanded: expandedProp, defaultExpanded = [], onExpandedChange, hasMore, maxHeight, locale = "en-US", labels, className }: CommitTrailProps) {
  const say = { ...WORDS, ...labels };
  const [branch, setBranch] = useControllable(branchProp, defaultBranch ?? branches[0] ?? "", onBranchChange);
  const [open, setOpen] = useControllable<string | null>(openProp, defaultOpen, onOpenChange);
  const [expanded, setExpanded] = useControllable(expandedProp, defaultExpanded, onExpandedChange);
  const [at, setAt] = useState<string | null>(null);
  const [copied, setCopied] = useState<string | null>(null);
  const [news, setNews] = useState("");
  const root = useRef<HTMLElement>(null), list = useRef<HTMLOListElement>(null);
  const now = useNow(true, 30_000);
  const seen = new Set<string>();
  const once = (l: TrailCommit[]) => l.filter((c) => !seen.has(c.id) && seen.add(c.id));
  const commits = once(given).map((c) => ({ ...c, commits: c.commits && once(c.commits) }));
  const flat = commits.flatMap((c) => [c, ...(c.commits ?? [])]);

  const pending = useRef<string[]>([]);
  const waiting = flat.filter((c) => c.pending).map((c) => c.id).join("\n");
  const landed = useRef(new Set<string>());
  flat.forEach((c) => { if (!c.pending && pending.current.includes(c.id)) landed.current.add(c.id); });
  useEffect(() => {
    const done = flat.filter((c) => !c.pending && pending.current.includes(c.id));
    pending.current = waiting ? waiting.split("\n") : [];
    if (done.length) setNews(done.map((c) => say.landed(c.author.name, plain(c.message) || say.untitled)).join(". "));
  }, [waiting]); // eslint-disable-line react-hooks/exhaustive-deps
  useEffect(() => { if (!copied) return; const t = setTimeout(() => setCopied(null), 1600); return () => clearTimeout(t); }, [copied]);

  const unfolded = (c: TrailCommit) => !!c.commits?.length && expanded.includes(c.id);
  const stops = commits.flatMap((c) => [...(c.pending ? [] : [c.id]), ...(unfolded(c) ? c.commits!.filter((x) => !x.pending).map((x) => x.id) : [])]);
  const stop = at && stops.includes(at) ? at : stops[0];
  const toggle = (id: string) => setExpanded(expanded.includes(id) ? expanded.filter((x) => x !== id) : [...expanded, id]);
  const focus = (id: string) => root.current?.querySelector<HTMLElement>(`[data-row="${CSS.escape(id)}"]`)?.focus();
  const keys = (e: KeyboardEvent) => {
    if (e.key === "Escape") {
      const row = (e.target as HTMLElement).dataset.row, merge = commits.find((c) => unfolded(c) && (c.id === row || c.commits!.some((x) => x.id === row)));
      if (open && flat.some((c) => c.id === open)) { e.stopPropagation(); focus(open); setOpen(null); }
      else if (merge) { e.stopPropagation(); focus(merge.id); toggle(merge.id); }
    } else if ((e.target as HTMLElement).dataset.row) roveKeys(list, "y")(e);
  };

  const text = (message: string) => (!message.trim() ? say.untitled : message.split(/`([^`]+)`/).map((part, i) => {
    if (i % 2 === 0) return part && <span key={i} className="ax-commit-trail__text">{part}</span>;
    const file = isFile(part), glyph = file ? <Icon name="file" size={12} /> : <Fork />;
    return <Tooltip key={i} side="top" delay={400} content={<span className="ax-commit-trail__tip">{glyph}<b>{part}</b><span>{refs?.[part] ?? (file ? say.file : say.branch)}</span></span>}><span className="ax-commit-trail__chip">{glyph}<bdi className="ax-cut">{part}</bdi></span></Tooltip>;
  }));
  const time = (c: TrailCommit) => { const t = toTime(c.time); return Number.isNaN(t) ? { short: c.time instanceof Date ? "" : String(c.time ?? ""), full: c.time instanceof Date ? "" : String(c.time ?? "") } : { short: ago(t, now, say.now), full: new Intl.DateTimeFormat(locale, { dateStyle: "medium", timeStyle: "short" }).format(t) }; };
  const person = (a: CommitTrailAuthor) => <span className="ax-commit-trail__person">{a.agent ? <PixelMark id={a.name} color={a.color ?? "blue"} size={14} /> : a.avatar}<bdi>{a.name}</bdi></span>;
  const kindTag = (c: TrailCommit) => { const kind = c.kind ?? (c.commits ? "merge" : undefined); if (!kind) return null; const own = Object.hasOwn(kinds ?? {}, kind) ? kinds![kind] : undefined, base = Object.hasOwn(KINDS, kind) ? KINDS[kind] : undefined; return <Tag tone={own?.color ?? base?.color ?? "gray"} className="ax-commit-trail__kind">{own?.label ?? base?.label ?? kind}</Tag>; };

  const row = (c: TrailCommit, reach = true) => {
    const merge = !!c.commits?.length, shown = merge ? unfolded(c) : open === c.id, when = time(c), message = plain(c.message) || say.untitled;
    const who = `${c.author.name}${c.coAuthor ? ` ${say.with} ${c.coAuthor.name}` : ""}`;
    if (c.pending) return <div className="ax-commit-trail__row" data-pending=""><span className="ax-sr">{c.author.name}: {say.committing} - {message}</span><span className="ax-commit-trail__msg" aria-hidden="true">{text(c.message)}</span><span className="ax-commit-trail__end ax-shimmer" aria-hidden="true">{say.committing}</span></div>;
    return (
      <>
        <button type="button" className="ax-commit-trail__row" data-row={c.id} data-rove={reach ? "" : undefined} tabIndex={stop === c.id ? 0 : -1} aria-expanded={shown} aria-label={`${message}, ${who}${merge ? `, ${say.commits(c.commits!.length)}` : ""}${when.full ? `, ${when.full}` : ""}`} onFocus={() => setAt(c.id)} onClick={() => (merge ? toggle(c.id) : setOpen(open === c.id ? null : c.id))}>
          <span className="ax-commit-trail__msg">{text(c.message)}</span>
          {merge && <Icon name="chevron" size={13} className="ax-commit-trail__chevron" />}
          {c.tag && <span className="ax-commit-trail__tag ax-cut" title={c.tag}>{c.tag}</span>}
          {kindTag(c)}
          <span className="ax-commit-trail__end ax-num" suppressHydrationWarning>{when.short}</span>
        </button>
        {!merge && <Fold open={shown}>
          <div className="ax-commit-trail__open">
            <p>{person(c.author)}{c.coAuthor && <><span className="ax-muted">{say.with}</span>{person(c.coAuthor)}</>}{when.full && <span className="ax-muted ax-num" suppressHydrationWarning>{when.full}</span>}</p>
            {c.body && <p className="ax-commit-trail__body">{c.body}</p>}
            <p className="ax-num">{c.files !== undefined && <span className="ax-muted">{say.files(c.files)}</span>}{c.added !== undefined && <span data-add="">+{c.added}</span>}{c.removed !== undefined && <span data-cut="">−{c.removed}</span>}
              <AxButton tabIndex={shown ? 0 : -1} aria-label={copied === c.id ? say.copied : say.copy} onClick={async () => { if ((await copyText(c.id)) !== false) setCopied(c.id); }}><code>{c.id.slice(0, 7)}</code><Icon name={copied === c.id ? "check" : "copy"} size={12} />{copied === c.id && <span role="status">{say.copied}</span>}</AxButton></p>
          </div>
        </Fold>}
      </>
    );
  };
  const items = branches.map((b) => ({ label: b, checked: b === branch, onSelect: () => setBranch(b) }));
  const heading = <><Fork size={14} /><b className="ax-cut">{branch || say.title}</b></>;

  return (
    <section ref={root} className={cx("ax ax-commit-trail", className)} aria-label={branch || say.title} data-picked={(open && flat.some((c) => c.id === open)) || undefined}>
      <Styles id="commit-trail" css={css} /><AgentStyles />
      <div className="ax-commit-trail__head">{branches.length > 1 ? <DropdownMenu title={say.switchBranch} items={items} trigger={({ triggerProps }) => <button type="button" {...triggerProps} aria-label={`${say.switchBranch}: ${branch}`}>{heading}<Icon name="chevron" size={13} /></button>} /> : <span>{heading}</span>}</div>
      {!commits.length && <p className="ax-commit-trail__empty ax-muted">{say.empty}</p>}
      <div className="ax-commit-trail__scroll" style={{ maxHeight }} data-more={hasMore || undefined}>
        <ol ref={list} key={branch} aria-label={branch || say.title} onKeyDown={keys}>
          {commits.map((c, i) => {
            const more = i < commits.length - 1 || hasMore, wide = unfolded(c);
            return (
              <li key={c.id} data-pending={c.pending || undefined} data-dim={(open !== null && open !== c.id && !c.commits?.some((x) => x.id === open)) || undefined} data-wide={wide || undefined} style={{ "--i": Math.min(i, 12) } as CSSProperties}>
                {more && <i className="ax-commit-trail__line" data-full={!c.pending || undefined} />}
                <span key={c.pending ? "p" : "d"} className="ax-commit-trail__mark" data-landed={landed.current.has(c.id) || undefined} aria-hidden="true">{!c.pending && <svg viewBox="0 0 24 24" width="11" height="11"><path pathLength={1} d={c.commits?.length ? BRANCH : "M5 12.500l4.500 4.500L19 7.500"} /></svg>}</span>
                {row(c)}
                {!!c.commits?.length && <Fold open={wide} className="ax-commit-trail__fold"><div className="ax-commit-trail__branch">
                  <svg viewBox="0 0 20 14" width="20" height="14" aria-hidden="true"><path d="M.75 0C.75 9 19.250 4 19.250 14" /></svg>
                  <ol aria-label={message(c)}>{c.commits.map((x) => <li key={x.id} data-dim={(open !== null && open !== x.id) || undefined} data-pending={x.pending || undefined}>{row(x, wide)}</li>)}</ol>
                  {more && <svg viewBox="0 0 20 14" width="20" height="14" aria-hidden="true"><path d="M19.250 0C19.250 10 .75 5 .75 14" /></svg>}
                </div></Fold>}
              </li>
            );
          })}
          {hasMore && commits.length > 0 && <li className="ax-commit-trail__older" aria-hidden="true" />}
        </ol>
      </div>
      <Live>{news}</Live>
    </section>
  );
}
const message = (c: TrailCommit) => plain(c.message);

const css = /* css */ `
.ax-commit-trail { width: 100%; max-width: 560px; container-type: inline-size; --row: 32px; --sub: 24px; --wash: color-mix(in srgb, var(--x-blue) 14%, var(--x-surface)); --fill: color-mix(in srgb, var(--x-blue) 45%, var(--x-surface)); }
.ax-commit-trail__head { display: flex; height: 30px; margin-bottom: 6px; }
.ax-commit-trail__head :is(button, span) { display: flex; align-items: center; gap: 7px; min-width: 0; height: 28px; }
.ax-commit-trail__head button { padding: 0 7px; margin-inline-start: -7px; border-radius: 7px; }
.ax-commit-trail__head button:is(:hover, [aria-expanded="true"]) { background: var(--x-subtle); }
.ax-commit-trail__head b { font-weight: 600; }
.ax-commit-trail__head svg { flex: none; color: var(--x-muted); }
.ax-commit-trail__empty { line-height: var(--row); }
.ax-commit-trail__scroll { overflow: hidden auto; scrollbar-width: thin; padding: 1px 2px; margin: 0 -2px; }
.ax-commit-trail__scroll > ol > li { position: relative; padding-inline-start: 28px; animation: ax-in .4s calc(var(--i) * 35ms) var(--x-ease) backwards; transition: opacity .25s; }
.ax-commit-trail li[data-dim] > :is(.ax-commit-trail__row, .ax-commit-trail__mark) { opacity: .5; }
.ax-commit-trail__row { display: flex; align-items: center; gap: 8px; width: 100%; height: var(--row); text-align: start; border-radius: 6px; outline-offset: -1px; transition: opacity .25s; }
.ax-commit-trail__msg { display: flex; align-items: center; flex: 1; min-width: 0; gap: 1px; }
.ax-commit-trail__text { white-space: pre; overflow: hidden; text-overflow: ellipsis; flex: 0 1 auto; min-width: 24px; }
.ax-commit-trail__chip { display: inline-flex; align-items: center; gap: 4px; flex: 0 1.5 auto; min-width: 40px; height: 20px; padding: 0 6px; border-radius: 5px; background: var(--x-subtle); font-size: 12px; font-weight: 500; }
.ax-commit-trail__chip svg { flex: none; color: var(--x-muted); }
.ax-commit-trail__tip { display: inline-flex; align-items: center; gap: 5px; }
.ax-commit-trail__tip b { font-weight: 500; overflow-wrap: anywhere; }
.ax-commit-trail__tip > :last-child { opacity: .65; }
.ax-commit-trail__chevron { flex: none; opacity: 0; color: var(--x-muted); transition: transform .25s var(--x-ease), opacity .15s; }
.ax-commit-trail__row:is(:hover, :focus-visible, [aria-expanded="true"]) > .ax-commit-trail__chevron { opacity: 1; }
.ax-commit-trail__row[aria-expanded="true"] > .ax-commit-trail__chevron { transform: rotate(180deg); }
.ax-commit-trail__row[aria-expanded="true"] > .ax-commit-trail__msg { font-weight: 500; }
.ax-commit-trail__tag { max-width: 84px; padding: 0 6px; border-radius: 5px; box-shadow: inset 0 0 0 1px var(--x-border2); font-size: 11.5px; line-height: 18px; color: var(--x-muted); flex: none; }
.ax-commit-trail .ax-commit-trail__kind { height: 18px; line-height: 18px; padding: 0 6px; font-size: 11.5px; }
.ax-commit-trail__end { flex: none; min-width: 28px; text-align: end; font-size: 12px; color: var(--x-muted); }
.ax-commit-trail__mark { position: absolute; z-index: 1; inset-inline-start: 0; top: calc(var(--row) / 2 - 9px); display: grid; place-items: center; width: 18px; height: 18px; border-radius: 50%; background: var(--wash); color: var(--x-blue); animation: ax-commit-trail-pop .35s var(--x-ease); transition: opacity .25s; }
.ax-commit-trail__mark path { fill: none; stroke: currentColor; stroke-width: 2.6; stroke-linecap: round; stroke-linejoin: round; stroke-dasharray: 1; animation: ax-commit-trail-draw .45s .1s ease-out both; }
[data-pending] > .ax-commit-trail__mark { background: none; border: 2px solid color-mix(in srgb, var(--x-blue) 20%, transparent); border-top-color: var(--x-blue); animation: ax-spin 1s linear infinite; }
[data-pending] > .ax-commit-trail__mark ~ .ax-commit-trail__row .ax-commit-trail__msg { font-weight: 500; }
.ax-commit-trail__mark[data-landed] { animation: ax-commit-trail-pop .35s var(--x-ease), ax-commit-trail-ring .8s .1s ease-out; }
.ax-commit-trail__line { position: absolute; inset-inline-start: 8.250px; top: calc(var(--row) / 2 + 11px); bottom: calc(var(--row) / -2 + 11px); width: 1.5px; overflow: hidden; border-radius: 1px; background: var(--x-border2); transition: opacity .25s; }
.ax-commit-trail__line::before { content: ""; position: absolute; inset: 0; background: var(--fill); transform: scaleY(0); transform-origin: bottom; transition: transform .5s var(--x-ease); }
.ax-commit-trail__line[data-full]::before { transform: none; }
.ax-commit-trail__line:not([data-full])::after { content: ""; position: absolute; inset-inline: 0; height: 24px; background: linear-gradient(var(--x-blue), transparent); animation: ax-commit-trail-run 1.6s ease-in infinite; }
[data-wide] > .ax-commit-trail__line { opacity: 0; }
.ax-commit-trail__fold { margin-inline-start: -28px; transition: grid-template-rows .32s var(--x-ease), opacity .2s, margin .32s var(--x-ease); }
[data-wide] > .ax-commit-trail__fold { margin-block: -6px; }
.ax-commit-trail__branch { position: relative; }
.ax-commit-trail__branch > svg { display: block; margin-inline-start: 8.250px; overflow: visible; }
.ax-commit-trail__branch > svg path { fill: none; stroke: var(--fill); stroke-width: 1.5; }
.ax-commit-trail__branch:dir(rtl) > svg { transform: scaleX(-1); }
.ax-commit-trail__branch > ol { margin-inline-start: 27px; border-inline-start: 1.5px solid var(--fill); }
.ax-commit-trail__branch li { position: relative; padding-inline-start: 16px; --row: var(--sub); }
.ax-commit-trail__branch li::before { content: ""; position: absolute; inset-inline-start: -4.250px; top: calc(var(--sub) / 2 - 3.500px); width: 7px; height: 7px; border-radius: 50%; background: var(--x-blue); box-shadow: 0 0 0 2px var(--x-surface); }
.ax-commit-trail__branch li[data-pending]::before { background: var(--x-surface); border: 1.5px solid var(--x-blue); box-sizing: border-box; }
.ax-commit-trail__branch .ax-commit-trail__row { font-size: 12px; }
.ax-commit-trail__branch .ax-commit-trail__chip { height: 18px; font-size: 11.5px; }
.ax-commit-trail__open { display: grid; gap: 6px; padding: 3px 0 11px; font-size: 12px; }
.ax-commit-trail__open p { display: flex; flex-wrap: wrap; align-items: center; gap: 2px 7px; }
.ax-commit-trail__open .ax-commit-trail__body { display: block; color: var(--x-muted); white-space: pre-wrap; overflow-wrap: anywhere; }
.ax-commit-trail__person { display: inline-flex; align-items: center; gap: 5px; font-weight: 500; }
.ax-commit-trail__person > :not(bdi) { width: 14px; height: 14px; flex: none; }
.ax-commit-trail__open [data-add] { color: color-mix(in srgb, var(--x-green) 80%, var(--x-ink)); }
.ax-commit-trail__open [data-cut] { color: var(--x-danger); }
.ax-commit-trail__open .ax-btn { height: 22px; padding: 0 6px; font-size: 12px; }
.ax-commit-trail__open code { font-family: var(--x-mono); font-size: 11.5px; }
.ax-commit-trail__older { height: 20px; }
.ax-commit-trail__scroll[data-more] > ol > li:nth-last-child(2) > .ax-commit-trail__line { bottom: -20px; mask-image: linear-gradient(#000 30%, transparent); }
@keyframes ax-commit-trail-pop { from { transform: scale(.4); } }
@keyframes ax-commit-trail-draw { from { stroke-dashoffset: 1; } to { stroke-dashoffset: 0; } }
@keyframes ax-commit-trail-ring { from { box-shadow: 0 0 0 0 color-mix(in srgb, var(--x-blue) 50%, transparent); } to { box-shadow: 0 0 0 8px transparent; } }
@keyframes ax-commit-trail-run { from { top: 100%; } 70%, to { top: -24px; } }
@container (max-width: 400px) { .ax-commit-trail__chevron ~ .ax-commit-trail__kind { display: none; } }
@media (pointer: coarse) { .ax-commit-trail { --row: 40px; --sub: 28px; } .ax-commit-trail__chevron { opacity: 1; } }
@media (prefers-reduced-motion: reduce) { .ax-commit-trail__line::after { display: none; } }
`;
