import { useEffect, useState } from "react";
import { AgentCursors, acceptSuggestion, type AgentCursor, type DocBlock, type DocComment, type DocSuggestion } from "../../src/components/agent-cursors";
import type { Demo } from "../demos";

const agents = [{ id: "research", name: "Researcher", color: "blue", cost: 0.42 }, { id: "writer", name: "Writer", color: "purple", cost: 0.18 }, { id: "design", name: "Designer", color: "orange", cost: 0.09 }];
const photo = `data:image/svg+xml,${encodeURIComponent('<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 160 100"><defs><linearGradient id="g" x2="1" y2="1"><stop stop-color="#8fb8ff"/><stop offset="1" stop-color="#e9a5d0"/></linearGradient></defs><rect width="160" height="100" fill="url(#g)"/><circle cx="112" cy="38" r="16" fill="#fff" opacity=".7"/><path d="M0 82l40-28 30 20 34-30 56 40v16H0z" fill="#fff" opacity=".5"/></svg>')}`;
const blocks: DocBlock[] = [
  { id: "t", kind: "title", text: "Launch brief" },
  { id: "img", kind: "image", src: photo, alt: "The new dashboard", text: "The new dashboard", width: 0.34, ratio: 1.6, float: "right" },
  { id: "why", text: "Teams lose about 41% of their week to status updates. The new inbox collects what agents did and only asks when a person has to decide." },
  { id: "h", kind: "heading", text: "What ships" },
  { id: "i1", kind: "item", text: "One inbox for every agent" },
  { id: "i2", kind: "item", text: "Sign-offs from the phone" },
  { id: "code", kind: "code", text: "npm install @acme/inbox" },
  { id: "tab", kind: "table", rows: [[{ id: "a0", text: "Milestone" }, { id: "a1", text: "Owner" }, { id: "a2", text: "Status" }], [{ id: "b0", text: "Beta" }, { id: "b1", text: "Maya" }, { id: "b2", text: "Done", tone: "green" }], [{ id: "c0", text: "Launch" }, { id: "c1", text: "Jonas" }, { id: "c2", text: "At risk", tone: "amber" }]] },
];
const first: DocSuggestion[] = [{ id: "s1", agent: "research", block: "why", at: 17, remove: "41%", insert: "38%", note: "The 2026 survey says 38%, 41% was last year." }, { id: "s2", agent: "writer", block: "i2", at: 24, insert: "" }];
const typed = " and the watch";
function Live({ onAccept, onReject, onResolveComment, ...rest }: any) {
  const [doc, setDoc] = useState({ blocks, suggestions: first });
  const [comments, setComments] = useState<DocComment[]>([{ id: "c1", agent: "design", block: "h", x: 0.3, text: "Should the phone picture go first?" }]);
  const [n, setN] = useState(0);
  useEffect(() => { const t = setTimeout(() => setN((x) => x + 1), n < typed.length ? 130 : 1800); return () => clearTimeout(t); }, [n]);
  const suggestions = doc.suggestions.map((s) => (s.id === "s2" ? { ...s, insert: typed.slice(0, n) } : s));
  const late = Math.floor((n - typed.length) / 1) % 4;
  const cursors: Record<string, AgentCursor | null> = {
    research: n < typed.length ? { block: "why", at: 24, select: 12, doing: "Checking the numbers" } : { block: late > 1 ? "c1" : "why", at: 70, doing: "Reading" },
    writer: { block: "i2", at: Math.min(n, typed.length), in: "s2", doing: n < typed.length ? "Adding detail" : undefined, typing: n < typed.length },
    design: n > typed.length + 2 ? null : { block: "img", select: 1, point: "bl", doing: "Resizing" },
  };
  return <AgentCursors {...rest} blocks={doc.blocks} suggestions={suggestions} cursors={cursors} comments={comments}
    onAccept={(s) => { setDoc((d) => acceptSuggestion(d.blocks, d.suggestions.map((x) => (x.id === s.id ? s : x)), s.id)); onAccept?.(s); }}
    onReject={(s) => { setDoc((d) => ({ ...d, suggestions: d.suggestions.filter((x) => x.id !== s.id) })); onReject?.(s); }}
    onAcceptAll={() => setDoc((d) => suggestions.reduce((r, s) => acceptSuggestion(r.blocks, r.suggestions, s.id), { ...d, suggestions }))}
    onResolveComment={(c) => { setComments((l) => l.filter((x) => x.id !== c.id)); onResolveComment?.(c); }} />;
}
export default { component: Live, props: { title: "Launch brief", agents, tabs: [{ id: "brief", label: "Brief" }, { id: "notes", label: "Notes" }] }, bind: { onTabChange: "tab" } } satisfies Demo;
