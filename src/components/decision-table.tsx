"use client";
import { useEffect, useRef, useState, type CSSProperties, type ReactNode } from "react";
import { Icon, Live, Mark, Styles, cx, useLatest, useReducedMotion } from "../lib/core";
import { AgentStyles, PixelMark, Tag, roveKeys } from "../lib/agent";
import { Popover } from "./popover";

export type DecisionInput = {
  id: string;
  label: string;
  type?: "number" | "string" | "boolean";
  /** Turns a request's value into its chip text */
  format?: (value: unknown) => string;
  /** The column's weight against the others */
  width?: number;
};
export type DecisionOutput = { id: string; label: string; width?: number };
export type DecisionRuleResult = string | { text: string; tone?: "ok" | "warn" | "bad" | "info"; logo?: ReactNode };
export type DecisionRule = {
  id: string;
  /** Input id → DMN condition: "> 500", "[1..5]", '"Gold", "Platinum"', not(…); a missing one is "-", anything */
  when: Record<string, string>;
  /** Output id → text, or a badge with a tone */
  then: Record<string, DecisionRuleResult>;
  note?: string;
};
export type DecisionRequest = { id: string; name: string; photo?: string; source?: string; detail?: string; values: Record<string, unknown> };
export type DecisionTableProps = {
  name: string;
  inputs: DecisionInput[];
  outputs: DecisionOutput[];
  rules: DecisionRule[];
  /** Unique, First, Priority, Any or Collect. F stops at the first match; the others check every rule */
  hitPolicy?: "U" | "F" | "P" | "A" | "C";
  /** The request being decided; a new id starts the check */
  request?: DecisionRequest;
  /** Who decides – its pixel mark twinkles while it checks */
  agent?: { id: string; name: string };
  /** A small tag beside the name */
  version?: string;
  /** Earlier requests as faces in the foot */
  history?: DecisionRequest[];
  /** A face in the foot was clicked */
  onPick?: (requestId: string) => void;
  /** A check is finished, with the rules that matched */
  onDecide?: (ruleIds: string[]) => void;
  /** Milliseconds per rule while checking */
  pace?: number;
  className?: string;
};

/** Checks one DMN condition; null when the request has no such value */
function test(condition: string | undefined, value: unknown): boolean | null {
  const c = (condition ?? "-").trim();
  if (!c || c === "-") return true;
  if (value === undefined || value === null || value === "") return null;
  const not = /^not\s*\((.*)\)$/s.exec(c);
  if (not) return !test(not[1], value);
  // Commas mean "or" – those in quotes belong to the text
  const parts = c.match(/(?:"[^"]*"|[^,"])+/g)?.map((p) => p.trim()).filter(Boolean) ?? [];
  if (parts.length > 1) return parts.some((p) => test(p, value));
  const literal = (s: string) => s.trim().replace(/^"(.*)"$/s, "$1");
  const range = /^([[(\]])\s*(.+?)\s*\.\.\s*(.+?)\s*([\])[])$/.exec(c);
  const compare = (a: unknown, b: string) => { const x = Number(a), y = Number(b); return b !== "" && !Number.isNaN(x) && !Number.isNaN(y) ? x - y : String(a).localeCompare(b); };
  if (range) { const low = compare(value, literal(range[2])), high = compare(value, literal(range[3])); return (range[1] === "[" ? low >= 0 : low > 0) && (range[4] === "]" ? high <= 0 : high < 0); }
  const op = /^(<=|>=|!=|=|<|>)\s*(.+)$/s.exec(c);
  if (!op) return String(value) === literal(c);
  const d = compare(value, literal(op[2]));
  return { "<": d < 0, ">": d > 0, "<=": d <= 0, ">=": d >= 0, "=": d === 0, "!=": d !== 0 }[op[1]]!;
}

const POLICY = { U: "Unique: one rule matches", F: "First: the first match wins", P: "Priority: the strongest match wins", A: "Any: matches agree", C: "Collect: every match counts" };
const TONE = { ok: "green", warn: "amber", bad: "red", info: "blue" };
const SAY = { true: "true", false: "false", null: "unknown" };

export function DecisionTable({ name, inputs, outputs, rules, hitPolicy = "F", request, agent, version, history, onPick, onDecide, pace = 420, className }: DecisionTableProps) {
  const still = useReducedMotion();
  const [at, setAt] = useState(0);
  const [row, setRow] = useState(0);
  const [card, setCard] = useState<number | null>(null);
  const body = useRef<HTMLTableSectionElement>(null);
  const anchor = useRef<HTMLElement | null>(null);
  const decided = useLatest(onDecide);

  const cells = rules.map((r) => inputs.map((i) => (request ? test(r.when[i.id], request.values[i.id]) : null)));
  const matches = cells.map((c) => !!request && c.every((ok) => ok === true));
  const first = matches.indexOf(true);
  const last = hitPolicy === "F" && first >= 0 ? first + 1 : rules.length;
  const now = still ? last : at;
  const done = !!request && now >= last;
  const hit = matches.flatMap((ok, i) => (ok && i < last ? [rules[i].id] : []));

  const [shown, setShown] = useState(request?.id);
  if (shown !== request?.id) { setShown(request?.id); setAt(0); setCard(null); }
  useEffect(() => {
    if (!request || still || at >= last) return;
    const timer = setTimeout(() => setAt(at + 1), Math.max(30, pace));
    return () => clearTimeout(timer);
  }, [request?.id, at, last, pace, still]); // eslint-disable-line react-hooks/exhaustive-deps
  useEffect(() => { if (done) decided.current?.(hit); }, [done, request?.id]); // eslint-disable-line react-hooks/exhaustive-deps

  const show = (input: DecisionInput, value: unknown) => (value === undefined || value === null || value === "" ? "–" : input.format ? input.format(value) : typeof value === "boolean" ? (value ? "Yes" : "No") : String(value));
  // The first cell that fails ends a rule, the ones after it stay unread
  const reads = (r: number, c: number) => !!request && (r < now || r === now) && !cells[r].slice(0, c).some((ok) => ok !== true);
  const output = (value: DecisionRuleResult | undefined) => {
    if (value === undefined) return <span className="ax-muted">–</span>;
    const v = typeof value === "string" ? { text: value } : value;
    return v.tone ? <Tag tone={TONE[v.tone]}>{v.logo}{v.text}</Tag> : <span className="ax-decision-table__plain">{v.logo}{v.text}</span>;
  };
  const weight = [...inputs, ...outputs].reduce((sum, c) => sum + (c.width ?? 1), 0) || 1;
  const col = (c: { width?: number }) => ({ "--share": (c.width ?? 1) / weight }) as CSSProperties;
  const said = !request ? "" : done ? (hit.length ? `${hit.length > 1 ? "Rules" : "Rule"} ${matches.flatMap((ok, i) => (ok && i < last ? [i + 1] : [])).join(", ")} matched: ${outputs.map((o) => { const v = rules[first]?.then[o.id]; return typeof v === "string" ? v : v?.text; }).filter(Boolean).join(", ")}` : "No rule matched") : `Checking rule ${now + 1}`;
  const face = (r: DecisionRequest, size: number) => (r.photo ? <img className="ax-decision-table__face" src={r.photo} alt="" width={size} height={size} /> : <Mark name={r.name} size={size} />);
  const shut = () => setCard(null);

  return (
    <div className={cx("ax ax-decision-table", className)}>
      <Styles id="decision-table" css={css} /><AgentStyles />
      <Live>{said}</Live>
      <div className="ax-card ax-decision-table__frame">
        <div className="ax-decision-table__top">
          {agent && <PixelMark id={agent.id} size={16} active={!!request && !done} />}
          <h3 className="ax-cut" title={name}>{name}</h3>{version && <Tag>{version}</Tag>}
          <span className="ax-decision-table__status">{request ? (done ? (hit.length ? `${hit.length} rule${hit.length > 1 ? "s" : ""} matched` : "No match") : `${agent?.name ?? "Checking"} · rule ${now + 1} of ${rules.length}`) : "No request"}</span>
        </div>
        {request && (
          <div className="ax-decision-table__request">
            <span className="ax-decision-table__who">{face(request, 28)}<span><b className="ax-cut">{request.name}</b>{(request.source || request.detail) && <small className="ax-cut">{[request.source, request.detail].filter(Boolean).join(" · ")}</small>}</span></span>
            <span className="ax-decision-table__chips">{inputs.map((i, c) => <span key={i.id} data-lit={(!done && now < rules.length && reads(now, c) && (rules[now].when[i.id] ?? "-") !== "-") || undefined}>{i.label} <b className="ax-num">{show(i, request.values[i.id])}</b></span>)}</span>
          </div>
        )}
        <div className="ax-decision-table__scroll">
          <table>
            <thead><tr><th scope="col" className="ax-decision-table__policy" title={POLICY[hitPolicy]}><abbr title={POLICY[hitPolicy]}>{hitPolicy}</abbr></th>{inputs.map((i) => <th key={i.id} scope="col" style={col(i)}>{i.label}</th>)}{outputs.map((o, i) => <th key={o.id} scope="col" data-out={!i || undefined} style={col(o)}>{o.label}</th>)}<th scope="col" className="ax-decision-table__note">Notes</th></tr></thead>
            <tbody ref={body} onKeyDown={roveKeys(body, "y")}>
              {rules.map((r, i) => {
                const checked = i < now && i < last, match = checked && matches[i], state = !request ? undefined : match ? "match" : checked ? "miss" : i === now && !done ? "now" : done ? "skip" : "wait";
                return (
                  <tr key={`${r.id}-${i}`} data-rove data-state={state} tabIndex={i === Math.min(row, rules.length - 1) ? 0 : -1} aria-haspopup="dialog" aria-expanded={card === i}
                    onFocus={() => setRow(i)}
                    onClick={(e) => { anchor.current = e.currentTarget; setCard(card === i ? null : i); }}
                    onKeyDown={(e) => { if (e.key === "Enter" || e.key === " ") { e.preventDefault(); anchor.current = e.currentTarget; setCard(card === i ? null : i); } }}>
                    <th scope="row" className="ax-num"><span className="ax-sr">Rule </span>{i + 1}<span className="ax-sr">{match ? ", matched" : checked ? ", no match" : ", not checked"}</span></th>
                    {inputs.map((input, c) => {
                      const text = r.when[input.id]?.trim() || "-", ok = cells[i][c], read = text !== "-" && !done ? reads(i, c) : text !== "-" && i < last && reads(i, c);
                      return (
                        <td key={input.id}><span className="ax-decision-table__cell" style={{ "--d": `${(c / Math.max(1, inputs.length)) * pace * 0.8}ms` } as CSSProperties}>
                          <code className="ax-cut" title={text}>{text}</code>
                          {read && <span className="ax-decision-table__sign" data-ok={`${ok}`}>{ok === null ? "?" : <Icon name={ok ? "check" : "close"} size={12} strokeWidth={2.4} />}<span className="ax-sr">{SAY[`${ok}`]}</span></span>}
                        </span></td>
                      );
                    })}
                    {outputs.map((o, k) => <td key={o.id} data-out={!k || undefined}><span className="ax-decision-table__out">{output(r.then[o.id])}</span></td>)}
                    <td className="ax-decision-table__note"><span className="ax-cut" title={r.note}>{r.note}</span></td>
                  </tr>
                );
              })}
            </tbody>
          </table>
          {!rules.length && <p className="ax-decision-table__empty">No rules yet.</p>}
        </div>
        {!!history?.length && (
          <div className="ax-decision-table__foot"><span>Earlier</span>{history.map((h, i) => onPick
            ? <button key={`${h.id}-${i}`} type="button" aria-label={`Check ${h.name} again`} title={h.name} aria-pressed={h.id === request?.id} onClick={() => onPick(h.id)}>{face(h, 22)}</button>
            : <span key={`${h.id}-${i}`} title={h.name}>{face(h, 22)}<span className="ax-sr">{h.name}</span></span>)}</div>
        )}
      </div>
      <Popover open={card !== null && !!rules[card]} onClose={shut} anchor={anchor} align="start" width={280} title={card !== null ? `Rule ${card + 1}` : undefined}>
        {card !== null && rules[card] && (
          <div className="ax-decision-table__card">
            <ul>{inputs.map((i, c) => { const ok = cells[card][c], text = rules[card].when[i.id]?.trim() || "-"; return (
              <li key={i.id}><span className="ax-decision-table__sign" data-ok={request ? `${ok}` : "null"}>{!request || ok === null ? "?" : <Icon name={ok ? "check" : "close"} size={12} strokeWidth={2.4} />}</span><span>{i.label} <code>{text === "-" ? "anything" : text}</code>{request && <small>{show(i, request.values[i.id])}: {SAY[`${ok}`]}</small>}</span></li>
            ); })}</ul>
            <p>{outputs.map((o) => <span key={o.id}>{o.label}: {output(rules[card].then[o.id])}</span>)}</p>
            {rules[card].note && <p>{rules[card].note}</p>}
          </div>
        )}
      </Popover>
    </div>
  );
}

const css = /* css */ `
.ax-decision-table { --ui-dmnc-blue: var(--x-blue); width: 100%; container-type: inline-size; }
.ax-decision-table__frame { overflow: hidden; }
.ax-decision-table__top { display: flex; align-items: center; gap: 8px; padding: 10px 14px; }
.ax-decision-table__top h3 { font-size: 13px; font-weight: 600; }
.ax-decision-table__status { margin-left: auto; font-size: 12px; color: var(--x-muted); white-space: nowrap; font-variant-numeric: tabular-nums; }
.ax-decision-table__request { display: flex; flex-wrap: wrap; align-items: center; gap: 8px 20px; padding: 2px 14px 12px; }
.ax-decision-table__who { display: flex; align-items: center; gap: 9px; min-width: 0; }
.ax-decision-table__who > span:last-child { display: grid; min-width: 0; line-height: 17px; }
.ax-decision-table__who b { font-weight: 500; } .ax-decision-table__who small { font-size: 12px; color: var(--x-muted); }
.ax-decision-table__face { border-radius: 50%; object-fit: cover; display: block; flex: none; }
.ax-decision-table__chips { display: flex; flex-wrap: wrap; gap: 6px; font-size: 12px; margin-left: auto; }
.ax-decision-table__chips > span { padding: 1px 8px; border-radius: var(--x-rs); background: var(--x-subtle); color: var(--x-muted); transition: background-color .25s, color .25s; }
.ax-decision-table__chips b { font-weight: 500; color: var(--x-ink); }
.ax-decision-table__chips [data-lit] { background: color-mix(in srgb, var(--ui-dmnc-blue) 16%, transparent); color: var(--ui-dmnc-blue); }
.ax-decision-table__scroll { overflow-x: auto; scrollbar-width: thin; scrollbar-color: var(--x-border2) transparent; }
.ax-decision-table__frame table { width: 100%; min-width: 480px; table-layout: fixed; border-collapse: collapse; font-size: 13px; }
.ax-decision-table__frame :is(th, td) { padding: 0 12px; height: 36px; text-align: left; border-top: 1px solid var(--x-border); font-weight: 400; }
.ax-decision-table__frame thead th[style] { width: calc(var(--share) * 90%); }
.ax-decision-table__frame thead th { height: 30px; font-size: 12px; color: var(--x-muted); overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
.ax-decision-table__frame tr > :first-child { width: 40px; color: var(--x-muted); font-size: 12px; text-align: center; }
.ax-decision-table__policy abbr { text-decoration: none; font-weight: 600; color: var(--x-ink); cursor: help; }
.ax-decision-table__frame [data-out] { border-left: 1px solid var(--x-border2); }
.ax-decision-table__frame .ax-decision-table__note { display: none; width: 20%; font-size: 12px; color: var(--x-muted); }
.ax-decision-table__note span { display: block; }
.ax-decision-table__frame tbody tr { cursor: pointer; transition: background-color .2s; }
.ax-decision-table__frame tbody tr:hover { background: var(--x-subtle); }
.ax .ax-decision-table__frame tbody tr:focus-visible { outline-offset: -2px; }
.ax-decision-table__frame tr > * > * { transition: opacity .3s; }
.ax-decision-table__frame tr:is([data-state="miss"], [data-state="skip"]) > * > * { opacity: .5; }
.ax-decision-table__frame tr[data-state="now"] { background: color-mix(in srgb, var(--ui-dmnc-blue) 6%, transparent); }
.ax-decision-table__frame tr[data-state="match"] { background: linear-gradient(90deg, transparent, color-mix(in srgb, var(--ui-dmnc-blue) 22%, transparent), transparent) 200% 0 / 60% 100% no-repeat, color-mix(in srgb, var(--ui-dmnc-blue) 9%, transparent); animation: ax-decision-table-sweep .9s ease-out; }
@keyframes ax-decision-table-sweep { from { background-position: -160% 0, 0 0; } }
[data-state="match"] .ax-decision-table__out { display: inline-block; animation: ax-decision-table-pop .4s .15s var(--x-ease) backwards; }
@keyframes ax-decision-table-pop { from { opacity: 0; transform: scale(.8); } }
.ax-decision-table__cell { display: flex; align-items: center; gap: 6px; min-width: 0; }
.ax-decision-table__cell code, .ax-decision-table__card code { font: 12px/18px var(--x-mono); }
.ax-decision-table__sign { display: inline-grid; place-items: center; flex: none; width: 14px; height: 14px; font-size: 11px; font-weight: 600; color: var(--x-amber); }
.ax-decision-table__cell .ax-decision-table__sign { animation: ax-decision-table-pop .25s var(--d) var(--x-ease) backwards; }
.ax-decision-table__sign[data-ok="true"] { color: var(--x-green); } .ax-decision-table__sign[data-ok="false"] { color: var(--x-red); }
.ax-decision-table__plain { display: inline-flex; align-items: center; gap: 6px; }
.ax-decision-table__empty { padding: 24px; text-align: center; color: var(--x-muted); }
.ax-decision-table__foot { display: flex; flex-wrap: wrap; align-items: center; gap: 6px; padding: 8px 14px; border-top: 1px solid var(--x-border); font-size: 12px; color: var(--x-muted); }
.ax-decision-table__foot button { border-radius: 50%; opacity: .75; transition: opacity .15s; } .ax-decision-table__foot button:is(:hover, [aria-pressed="true"]) { opacity: 1; }
.ax-decision-table__foot button[aria-pressed="true"] { outline: 1.5px solid var(--x-border2); outline-offset: 1.5px; }
.ax-decision-table__foot .ax-mark { border-radius: 50%; }
.ax-decision-table__card { font-size: 12px; line-height: 18px; } .ax-decision-table__card ul { display: grid; gap: 6px; }
.ax-decision-table__card li { display: flex; gap: 7px; } .ax-decision-table__card li .ax-decision-table__sign { margin-top: 2px; } .ax-decision-table__card small { display: block; font-size: 12px; opacity: .65; }
.ax-decision-table__card p { display: flex; flex-wrap: wrap; align-items: center; gap: 4px 12px; margin-top: 8px; padding-top: 8px; border-top: 1px solid var(--x-border); }
@container (min-width: 800px) { .ax-decision-table__frame thead th[style] { width: calc(var(--share) * 74%); } .ax-decision-table__frame .ax-decision-table__note { display: table-cell; } }
@media (pointer: coarse) { .ax-decision-table__frame td { height: 44px; } }
`;
