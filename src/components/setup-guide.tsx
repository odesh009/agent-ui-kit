"use client";
import { useId, useState } from "react";
import { AxButton, Fold, Icon, Live, Styles, cx } from "../lib/core";

export type SetupTask = { id: string; label: string; done?: boolean };
export type SetupGroup = { id: string; title: string; tasks: SetupTask[] };
export type SetupGuideProps = {
  groups: SetupGroup[];
  title?: string;
  /** Each task unlocks the next; false lets people tick in any order */
  sequential?: boolean;
  onEdit?: () => void;
  onClose?: () => void;
  /** Ids of all finished tasks */
  onChange?: (done: string[]) => void;
  className?: string;
};

export function SetupGuide({ groups, title = "Setup guide", sequential = true, onEdit, onClose, onChange, className }: SetupGuideProps) {
  const [done, setDone] = useState(() => new Set(groups.flatMap((g) => g.tasks.filter((t) => t.done).map((t) => t.id))));
  const finished = (g: SetupGroup) => g.tasks.every((t) => done.has(t.id));
  const [open, setOpen] = useState<string | null>(() => groups.find((g) => !finished(g))?.id ?? null);
  const id = useId();
  const all = groups.flatMap((g) => g.tasks);
  const count = all.filter((t) => done.has(t.id)).length;
  const percent = all.length ? Math.round((count / all.length) * 100) : 0;

  const toggle = (group: SetupGroup, index: number) => {
    const next = new Set(done);
    if (next.has(group.tasks[index].id)) {
      // Later steps build on this one, so they open up again too
      for (const t of sequential ? group.tasks.slice(index) : [group.tasks[index]]) next.delete(t.id);
    } else next.add(group.tasks[index].id);
    setDone(next);
    onChange?.(all.filter((t) => next.has(t.id)).map((t) => t.id));
    if (group.tasks.every((t) => next.has(t.id))) {
      const at = groups.indexOf(group);
      setOpen([...groups.slice(at + 1), ...groups.slice(0, at)].find((g) => !g.tasks.every((t) => next.has(t.id)))?.id ?? null);
    }
  };

  return (
    <section className={cx("ax ax-card ax-setup", className)} aria-label={title}>
      <Styles id="setup" css={css} />
      <header><h3>{title}</h3>{onEdit && <AxButton onClick={onEdit}>Edit</AxButton>}{onClose && <AxButton square aria-label="Close guide" onClick={onClose}><Icon name="close" /></AxButton>}</header>
      <div className="ax-setup__progress"><div role="progressbar" aria-label={title} aria-valuenow={percent} aria-valuemin={0} aria-valuemax={100}><i style={{ width: `${percent}%` }} /></div><span className="ax-num">{count}/{all.length}</span></div>
      {groups.map((g) => (
        <div key={g.id} className="ax-setup__group" data-done={finished(g) || undefined}>
          <button type="button" aria-expanded={open === g.id} aria-controls={`${id}-${g.id}`} onClick={() => setOpen(open === g.id ? null : g.id)}><span className="ax-setup__title">{g.title}</span><span className="ax-num ax-muted">{g.tasks.filter((t) => done.has(t.id)).length}/{g.tasks.length}</span><Icon name="chevron" size={14} /></button>
          <Fold open={open === g.id} id={`${id}-${g.id}`}>
            <ul>{g.tasks.map((t, i) => {
              const on = done.has(t.id);
              return <li key={t.id}><button type="button" aria-pressed={on} disabled={sequential && !on && g.tasks.slice(0, i).some((x) => !done.has(x.id))} onClick={() => toggle(g, i)}><span className="ax-setup__box"><Icon name="check" size={11} strokeWidth={3} /></span>{t.label}</button></li>;
            })}</ul>
          </Fold>
        </div>
      ))}
      <Live>{`${percent}% done`}</Live>
    </section>
  );
}

const css = /* css */ `
.ax-setup { position: relative; width: 100%; max-width: 340px; padding: 6px; }
.ax-setup header { display: flex; align-items: center; min-height: 36px; padding-left: 10px; } .ax-setup h3 { flex: 1; font-size: 14px; font-weight: 600; }
.ax-setup__progress { display: flex; align-items: center; gap: 10px; padding: 2px 10px 10px; font-size: 12px; color: var(--x-muted); } .ax-setup__progress > div { flex: 1; height: 5px; border-radius: 9px; background: var(--x-subtle); overflow: hidden; } .ax-setup__progress i { display: block; height: 100%; border-radius: inherit; background: var(--x-blue); transition: width .5s var(--x-ease); }
.ax-setup__group { border-top: 1px solid var(--x-border); } .ax-setup__group > button { display: flex; align-items: center; gap: 8px; width: 100%; min-height: 40px; padding: 0 10px; font-weight: 500; } .ax-setup__group > button > span:first-child { margin-right: auto; } .ax-setup__group > button .ax-num { font-size: 12px; font-weight: 400; }
.ax-setup__group > button svg { color: var(--x-faint); transition: transform .25s var(--x-ease); } .ax-setup__group > button[aria-expanded="true"] svg { transform: rotate(180deg); }
.ax-setup__title { background: linear-gradient(currentColor, currentColor) 0 55% / 0 1px no-repeat; transition: background-size .4s var(--x-ease), color .3s; } [data-done] > button > .ax-setup__title { color: var(--x-faint); background-size: 100% 1px; }
.ax-setup ul { padding: 0 0 8px; } .ax-setup li button { display: flex; align-items: center; gap: 9px; width: 100%; min-height: 32px; padding: 0 10px; border-radius: var(--x-r); } .ax-setup li button:hover:enabled { background: var(--x-subtle); } .ax-setup li button:disabled { color: var(--x-faint); cursor: default; } .ax-setup li button[aria-pressed="true"] { color: var(--x-faint); text-decoration: line-through; }
.ax-setup__box { display: grid; place-items: center; width: 16px; height: 16px; flex: none; border-radius: 50%; box-shadow: inset 0 0 0 1.5px var(--x-border2); color: transparent; transition: .2s; } [aria-pressed="true"] > .ax-setup__box { background: var(--x-blue); color: #fff; box-shadow: none; }
@media (pointer: coarse) { .ax-setup li button { min-height: 44px; } }
`;
