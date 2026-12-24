"use client";
import { useEffect, useRef, useState } from "react";
import { Avatar } from "./avatar";
import { DropdownMenu } from "./dropdown-menu";
import { Spinner } from "./spinner";
import { AxButton, Icon, Live, Styles, cx, moveIndex } from "../lib/core";

export type CommentAuthor = { name: string; avatar?: string };
export type PanelComment = {
  id: string;
  author: CommentAuthor;
  createdAt: Date | string | number;
  /** Text starting with /edit becomes a runnable edit */
  text: string;
  resolved?: boolean;
  /** The edit has already been applied */
  applied?: boolean;
};
export type CommentsPanelProps = {
  comments: PanelComment[];
  currentUser: CommentAuthor;
  onRunEdit?: (comment: PanelComment) => Promise<void> | void;
  onAdd?: (comment: PanelComment) => void;
  onResolve?: (comment: PanelComment, resolved: boolean) => void;
  onClose?: () => void;
  title?: string;
  placeholder?: string;
  className?: string;
};

const TABS = [["all", "All"], ["edits", "Edits"], ["resolved", "Resolved"]] as const;
type Tab = (typeof TABS)[number][0];
const isEdit = (c: PanelComment) => /^\/edit\b/.test(c.text);

export function ago(value: Date | string | number, now = Date.now()) {
  const seconds = Math.max(0, (now - new Date(value).getTime()) / 1000);
  if (seconds < 60) return "now";
  if (seconds < 3600) return `${Math.floor(seconds / 60)}m`;
  if (seconds < 86400) return `${Math.floor(seconds / 3600)}h`;
  if (seconds < 604800) return `${Math.floor(seconds / 86400)}d`;
  return new Date(value).toLocaleDateString("en-US", { month: "short", day: "numeric" });
}

export function CommentsPanel({ comments, currentUser, onRunEdit, onAdd, onResolve, onClose, title = "Comments", placeholder = "Comment, or /edit to suggest a change", className }: CommentsPanelProps) {
  const [added, setAdded] = useState<PanelComment[]>([]);
  const [resolved, setResolved] = useState<Record<string, boolean>>({});
  const [runs, setRuns] = useState<Record<string, "running" | "done" | "failed">>({});
  const [tab, setTab] = useState<Tab>("all");
  const [order, setOrder] = useState<"newest" | "oldest">("newest");
  const [draft, setDraft] = useState("");
  const [note, setNote] = useState("");
  const [, tick] = useState(0);
  const list = useRef<HTMLUListElement>(null);
  useEffect(() => { const t = setInterval(() => tick((n) => n + 1), 30_000); return () => clearInterval(t); }, []);

  // Once the parent passes a new comment back, its own copy is dropped
  const known = new Set(comments.map((c) => c.id));
  const everything = [...comments, ...added.filter((c) => !known.has(c.id))];
  const isDone = (c: PanelComment) => resolved[c.id] ?? c.resolved ?? false;
  const inTab = (t: Tab) => everything.filter((c) => (t === "resolved" ? isDone(c) : !isDone(c) && (t === "all" || isEdit(c))));
  const time = (c: PanelComment) => new Date(c.createdAt).getTime();
  const rows = inTab(tab).sort((a, b) => (order === "newest" ? time(b) - time(a) : time(a) - time(b)));

  const send = () => {
    const text = draft.trim();
    if (!text) return;
    const comment = { id: crypto.randomUUID(), author: currentUser, createdAt: new Date(), text };
    setAdded((a) => [...a, comment]);
    setDraft("");
    if (tab === "resolved" || (tab === "edits" && !isEdit(comment))) setTab("all");
    setNote("Comment added");
    onAdd?.(comment);
    requestAnimationFrame(() => list.current?.scrollTo?.({ top: order === "newest" ? 0 : list.current.scrollHeight, behavior: "smooth" }));
  };
  const run = async (c: PanelComment) => {
    setRuns((r) => ({ ...r, [c.id]: "running" }));
    try { await onRunEdit?.(c); setRuns((r) => ({ ...r, [c.id]: "done" })); setNote("Edit applied"); }
    catch { setRuns((r) => ({ ...r, [c.id]: "failed" })); setNote("The edit failed"); }
  };

  return (
    <section className={cx("ax ax-card ax-comments", className)} aria-label={title}>
      <Styles id="comments" css={css} />
      <header>
        <h3>{title}</h3>
        <DropdownMenu align="end" aria-label="Sort comments" items={(["newest", "oldest"] as const).map((o) => ({ label: o === "newest" ? "Newest first" : "Oldest first", checked: order === o, onSelect: () => setOrder(o) }))}
          trigger={({ triggerProps }) => <button type="button" className="ax-btn" {...triggerProps}>{order === "newest" ? "Newest" : "Oldest"} <Icon name="chevron" size={14} /></button>} />
        {onClose && <AxButton square aria-label="Close comments" onClick={onClose}><Icon name="close" /></AxButton>}
      </header>
      <div role="tablist" aria-label="Filter comments" className="ax-comments__tabs" onKeyDown={(e) => {
        const next = moveIndex(e.key, TABS.findIndex(([id]) => id === tab), TABS.length, true);
        if (next !== null) { e.preventDefault(); setTab(TABS[next][0]); (e.currentTarget.children[next] as HTMLElement).focus(); }
      }}>
        {TABS.map(([id, label]) => <button type="button" role="tab" key={id} aria-selected={tab === id} tabIndex={tab === id ? 0 : -1} onClick={() => setTab(id)}>{label} <span className="ax-num">{inTab(id).length}</span></button>)}
      </div>
      <ul ref={list} role="tabpanel" aria-label={TABS.find(([id]) => id === tab)![1]}>
        {rows.map((c) => {
          const state = runs[c.id] ?? (c.applied ? "done" : undefined);
          return (
            <li key={c.id} className="ax-in">
              <Avatar name={c.author.name} src={c.author.avatar} size={24} aria-hidden="true" />
              <div className="ax-comments__body">
                <div className="ax-comments__meta"><b className="ax-cut">{c.author.name}</b><time dateTime={new Date(c.createdAt).toISOString()} title={new Date(c.createdAt).toLocaleString()}>{ago(c.createdAt)}</time></div>
                <p>{isEdit(c) ? <><code>/edit</code>{c.text.slice(5)}</> : c.text}</p>
                {isEdit(c) && (state === "done" ? <span className="ax-comments__applied"><Icon name="check" size={14} /> Applied</span> :
                  <AxButton tone="secondary" disabled={state === "running"} onClick={() => run(c)}>{state === "running" ? <><Spinner size={12} /> Running…</> : <><Icon name="bolt" size={14} /> {state === "failed" ? "Failed – try again" : "Run edit"}</>}</AxButton>)}
              </div>
              <AxButton square className="ax-comments__resolve" aria-pressed={isDone(c)} aria-label={isDone(c) ? "Reopen comment" : "Resolve comment"} onClick={() => { const next = !isDone(c); setResolved((r) => ({ ...r, [c.id]: next })); setNote(next ? "Resolved" : "Reopened"); onResolve?.(c, next); }}><Icon name={isDone(c) ? "refresh" : "check"} /></AxButton>
            </li>
          );
        })}
        {!rows.length && <li className="ax-comments__empty">{tab === "resolved" ? "Nothing resolved yet" : tab === "edits" ? "No open edits" : "No open comments"}</li>}
      </ul>
      <form onSubmit={(e) => { e.preventDefault(); send(); }}>
        <Avatar name={currentUser.name} src={currentUser.avatar} size={24} aria-hidden="true" />
        <input value={draft} onChange={(e) => setDraft(e.target.value)} placeholder={placeholder} aria-label="New comment" />
        <AxButton type="submit" square tone="primary" aria-label="Send comment" disabled={!draft.trim()}><Icon name="up" /></AxButton>
      </form>
      <Live>{note}</Live>
    </section>
  );
}

const css = /* css */ `
.ax-comments { position: relative; display: flex; flex-direction: column; width: 100%; max-width: 380px; max-height: 560px; }
.ax-comments header { display: flex; align-items: center; gap: 4px; padding: 10px 10px 4px 16px; }
.ax-comments h3 { flex: 1; font-size: 14px; font-weight: 600; }
.ax-comments__tabs { display: flex; gap: 4px; padding: 0 12px 8px; border-bottom: 1px solid var(--x-border); }
.ax-comments__tabs button { padding: 3px 8px; border-radius: var(--x-r); color: var(--x-muted); font-weight: 500; }
.ax-comments__tabs button span { color: var(--x-faint); font-size: 11px; }
.ax-comments__tabs button[aria-selected="true"] { background: var(--x-subtle); color: var(--x-ink); }
.ax-comments > ul { flex: 1; min-height: 80px; overflow-y: auto; padding: 4px 8px; }
.ax-comments li { display: flex; gap: 10px; padding: 10px 8px; border-radius: var(--x-r); }
.ax-comments__body { flex: 1; min-width: 0; }
.ax-comments__body p { overflow-wrap: anywhere; margin: 2px 0; }
.ax-comments__body .ax-btn { margin-top: 6px; }
.ax-comments__meta { display: flex; gap: 6px; align-items: baseline; }
.ax-comments__meta b { font-weight: 600; }
.ax-comments__meta time { font-size: 12px; color: var(--x-faint); }
.ax-comments code { font-family: var(--x-mono); font-size: 12px; color: var(--x-blue); background: color-mix(in srgb, var(--x-blue) 10%, transparent); padding: 1px 4px; border-radius: 4px; }
.ax-comments__applied { display: inline-flex; align-items: center; gap: 4px; color: var(--x-green); font-size: 12px; margin-top: 4px; }
.ax-comments__resolve { opacity: 0; }
.ax-comments li:hover .ax-comments__resolve, .ax-comments__resolve:focus-visible, .ax-comments__resolve[aria-pressed="true"] { opacity: 1; }
.ax-comments__empty { justify-content: center; padding: 32px 8px; color: var(--x-faint); }
.ax-comments form { display: flex; align-items: center; gap: 10px; padding: 10px 12px 10px 16px; border-top: 1px solid var(--x-border); }
.ax-comments form input { flex: 1; }
@media (pointer: coarse) { .ax-comments__resolve { opacity: 1; } }
`;
