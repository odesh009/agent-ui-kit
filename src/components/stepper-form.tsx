"use client";
import { cloneElement, createContext, isValidElement, use, useEffect, useId, useLayoutEffect, useRef, useState, type InputHTMLAttributes, type ReactElement, type ReactNode } from "react";
import { TagInput } from "./tag-input";
import { AxButton, Icon, Live, Styles, cx, moveIndex, prefersReduced, useControllable } from "../lib/core";

export type StepErrors = Record<string, string | undefined>;
export type StepContext<V> = { values: V; setValues: (change: Partial<V>) => void; errors: StepErrors; goTo: (step: string | number) => void; next: () => void };
export type Step<V = any> = {
  id: string;
  title: string;
  heading?: string;
  description?: string;
  render: (context: StepContext<V>) => ReactNode;
  /** Messages by field name */
  validate?: (values: V) => StepErrors | void;
};
export type StepperFormProps<V> = {
  steps: Step<V>[];
  initialValues: V;
  onComplete?: (values: V) => void | Promise<void>;
  initialStep?: number;
  step?: number;
  onStepChange?: (step: number) => void;
  continueLabel?: string;
  backLabel?: string;
  submitLabel?: string;
  submittingLabel?: string;
  success?: (values: V, reset: () => void) => ReactNode;
  className?: string;
};
const Errors = createContext<{ errors: StepErrors; attempt: number }>({ errors: {}, attempt: 0 });
const hasErrors = (e: StepErrors | void) => !!e && Object.values(e).some(Boolean);

export function StepperForm<V extends object>({ steps, initialValues, onComplete, initialStep = 0, step: stepProp, onStepChange, continueLabel = "Continue", backLabel = "Back", submitLabel = "Finish", submittingLabel = "Creating…", success, className }: StepperFormProps<V>) {
  const [current, setCurrent] = useControllable(stepProp, initialStep, onStepChange);
  const at = Math.min(steps.length - 1, Math.max(0, current));
  const [values, setAll] = useState(initialValues);
  const [attempt, setAttempt] = useState(0);
  const [tried, setTried] = useState(false);
  const [direction, setDirection] = useState(1);
  const [state, setState] = useState<"edit" | "busy" | "done">("edit");
  const [failure, setFailure] = useState("");
  const [note, setNote] = useState("");
  const body = useRef<HTMLDivElement>(null);
  const box = useRef<HTMLDivElement>(null);
  const height = useRef(0);
  const mounted = useRef(false);
  const step = steps[at];
  const errors = step.validate?.(values) ?? {};
  const last = at === steps.length - 1;

  const goTo = (target: string | number) => {
    const next = typeof target === "number" ? target : steps.findIndex((s) => s.id === target);
    if (!steps[next] || next === at || state === "busy") return;
    setDirection(next > at ? 1 : -1);
    setTried(false);
    setFailure("");
    setCurrent(next);
  };
  useEffect(() => {
    if (!mounted.current) { mounted.current = true; return; }
    setNote(state === "done" ? "Done" : `Step ${at + 1} of ${steps.length}: ${step.title}`);
    const el = body.current;
    (el?.querySelector<HTMLElement>('input:not([type="hidden"]), textarea, [role="radio"][tabindex="0"]') ?? el?.querySelector<HTMLElement>("[data-heading]"))?.focus({ preventScroll: true });
  }, [at, state === "done"]);
  // The box glides to the height of each step
  useLayoutEffect(() => {
    const el = box.current;
    if (!el) return;
    const next = el.offsetHeight;
    if (height.current && height.current !== next && !prefersReduced()) el.animate?.([{ height: `${height.current}px` }, { height: `${next}px` }], { duration: 320, easing: "cubic-bezier(.22,1,.36,1)" });
    height.current = next;
  }, [at, state]);

  const next = async () => {
    if (state === "busy") return;
    if (hasErrors(errors)) {
      setTried(true);
      setAttempt((n) => n + 1);
      setNote(Object.values(errors).filter(Boolean).join(". "));
      requestAnimationFrame(() => body.current?.querySelector<HTMLElement>('[aria-invalid="true"], [data-invalid] input, [data-invalid] [role="radio"]')?.focus());
      return;
    }
    if (!last) return goTo(at + 1);
    // Earlier steps can become invalid through later answers
    const bad = steps.findIndex((s) => hasErrors(s.validate?.(values)));
    if (bad >= 0) { goTo(bad); setTried(true); return; }
    setState("busy");
    setFailure("");
    try { await onComplete?.(values); setState("done"); } catch (e) { setState("edit"); const m = e instanceof Error && e.message ? e.message : "Something went wrong. Try again."; setFailure(m); setNote(m); }
  };
  const reset = () => { setAll(initialValues); setState("edit"); setTried(false); setCurrent(0); };

  if (state === "done") return <div className={cx("ax ax-card ax-step", className)}><Styles id="step" css={css} /><div ref={body}>{success?.(values, reset) ?? <StepperSuccess heading="All set" />}</div><Live>{note}</Live></div>;
  return (
    <form className={cx("ax ax-card ax-step", className)} noValidate aria-busy={state === "busy"} onSubmit={(e) => { e.preventDefault(); next(); }}>
      <Styles id="step" css={css} />
      <div className="ax-step__short" aria-hidden="true">Step {at + 1} of {steps.length} · <b>{step.title}</b></div>
      <ol>{steps.map((s, i) => {
        const inner = <><span className="ax-step__n ax-num">{i < at ? <Icon name="check" size={11} strokeWidth={3} /> : i + 1}</span>{s.title}</>;
        return <li key={s.id} aria-current={i === at ? "step" : undefined} data-reached={i <= at || undefined}><i />{i < at ? <button type="button" onClick={() => goTo(i)}>{inner}</button> : <span>{inner}</span>}</li>;
      })}</ol>
      <div ref={box} className="ax-step__box"><div ref={body} key={step.id} className="ax-step__body" style={{ ["--from" as string]: `${direction * 24}px` }}>
        <h3 tabIndex={-1} data-heading>{step.heading ?? step.title}</h3>{step.description && <p className="ax-muted">{step.description}</p>}
        <Errors value={{ errors: tried ? errors : {}, attempt }}><div className="ax-step__fields">{step.render({ values, setValues: (change) => setAll((v) => ({ ...v, ...change })), errors: tried ? errors : {}, goTo, next })}</div></Errors>
      </div></div>
      <footer>{failure ? <span className="ax-step__failure" role="alert">{failure}</span> : <span />}{at > 0 && <AxButton disabled={state === "busy"} onClick={() => goTo(at - 1)}>{backLabel}</AxButton>}<AxButton type="submit" tone="primary" disabled={state === "busy"} data-weak={hasErrors(errors) || undefined}>{state === "busy" ? submittingLabel : last ? submitLabel : continueLabel}</AxButton></footer>
      <Live>{note}</Live>
    </form>
  );
}

export function StepperField({ name, label, hint, optional, children }: { name: string; label: string; hint?: string; optional?: boolean; children: ReactNode }) {
  const { errors, attempt } = use(Errors);
  const id = useId();
  const error = errors[name];
  const message = error ?? hint;
  const control = isValidElement(children) ? cloneElement(children as ReactElement<any>, { id, "aria-invalid": error ? true : undefined, "aria-describedby": message ? `${id}-m` : undefined }) : children;
  return (
    <div className="ax-step__field" data-invalid={error ? "" : undefined}>
      <label htmlFor={id}>{label}{optional && <span className="ax-muted"> Optional</span>}</label>
      <div key={error ? attempt : "ok"} className="ax-step__control">{control}</div>
      {message && <span id={`${id}-m`} className="ax-step__msg ax-in" key={message}>{message}</span>}
    </div>
  );
}

export const StepperInput = ({ prefix, className, ...rest }: Omit<InputHTMLAttributes<HTMLInputElement>, "prefix"> & { prefix?: string }) => (
  <span className={cx("ax-step__input", className)} data-bad={rest["aria-invalid"] || undefined}>{prefix && <span aria-hidden="true">{prefix}</span>}<input {...rest} /></span>
);

const isEmail = (v: string): true | string => /^\S+@\S+\.\S{2,}$/.test(v) || "Enter an email like name@example.com";
export type StepperTagsProps = { value: string[]; onChange: (value: string[]) => void; validate?: (value: string) => true | string; max?: number; placeholder?: string; id?: string };
export const StepperTags = ({ validate = isEmail, placeholder = "name@example.com", value, onChange, max, id }: StepperTagsProps) => <TagInput {...{ validate, placeholder, value, onChange, max, id }} />;

export type StepperChoice = { value: string; title: string; aside?: string; description?: string; badge?: string };
export function StepperChoices({ value, onChange, options, label }: { value: string; onChange: (value: string) => void; options: StepperChoice[]; label: string }) {
  const at = options.findIndex((o) => o.value === value);
  return (
    <div role="radiogroup" aria-label={label} className="ax-step__choices" onKeyDown={(e) => {
      const next = moveIndex(e.key, Math.max(0, at), options.length, true);
      if (next !== null) { e.preventDefault(); onChange(options[next].value); (e.currentTarget.children[next] as HTMLElement).focus(); }
      else if (e.key === "Enter") { e.preventDefault(); e.currentTarget.closest("form")?.requestSubmit(); }
    }}>
      {options.map((o, i) => <button type="button" role="radio" key={o.value} aria-checked={o.value === value} tabIndex={i === Math.max(0, at) ? 0 : -1} onClick={() => onChange(o.value)}><span><b>{o.title}</b>{o.badge && <em>{o.badge}</em>}{o.aside && <span className="ax-muted">{o.aside}</span>}</span>{o.description && <small>{o.description}</small>}</button>)}
    </div>
  );
}

export const StepperReview = ({ rows, onEdit }: { rows: { label: string; value: ReactNode; step?: string }[]; onEdit?: (step: string) => void }) => (
  <dl className="ax-step__review">{rows.map((r) => <div key={r.label}><dt>{r.label}</dt><dd>{r.value || "–"}</dd>{r.step && onEdit && <button type="button" aria-label={`Edit ${r.label}`} onClick={() => onEdit(r.step!)}>Edit</button>}</div>)}</dl>
);

export const StepperSuccess = ({ heading, children }: { heading: string; children?: ReactNode }) => (
  <div className="ax-step__done"><span><Icon name="check" size={22} strokeWidth={2.5} /></span><h3 tabIndex={-1} data-heading>{heading}</h3>{children && <div className="ax-muted">{children}</div>}</div>
);

const css = /* css */ `
.ax-step { position: relative; container-type: inline-size; width: 100%; max-width: 520px; } .ax-step__short { display: none; padding: 14px 18px 0; font-size: 12px; color: var(--x-muted); } .ax-step__short b { font-weight: 500; color: var(--x-ink); }
.ax-step ol { display: flex; gap: 8px; padding: 14px 18px 0; } .ax-step li { flex: 1; min-width: 0; font-size: 12px; color: var(--x-faint); } .ax-step li[aria-current] { color: var(--x-ink); font-weight: 500; } .ax-step li > i { display: block; height: 3px; margin-bottom: 8px; border-radius: 3px; background: linear-gradient(var(--x-blue), var(--x-blue)) 0 0 / 0 100% no-repeat var(--x-border); transition: background-size .4s var(--x-ease); } .ax-step li[data-reached] > i { background-size: 100% 100%; } .ax-step li > :is(span, button) { display: flex; align-items: center; gap: 6px; }
.ax-step li > button:hover { color: var(--x-ink); } .ax-step__n { display: grid; place-items: center; width: 17px; height: 17px; flex: none; border-radius: 50%; background: var(--x-subtle); font-size: 10px; } .ax-step li > button .ax-step__n { background: var(--x-blue); color: #fff; }
.ax-step__box { overflow: clip; overflow-clip-margin: 4px; } .ax-step__body { padding: 20px 18px; animation: ax-slide .32s var(--x-ease); } @keyframes ax-slide { from { opacity: 0; transform: translateX(var(--from)); } } .ax-step h3 { font-size: 17px; line-height: 24px; font-weight: 600; outline: 0; } .ax-step__fields { display: grid; gap: 16px; margin-top: 16px; }
.ax-step__field > label { display: block; margin-bottom: 6px; font-weight: 500; } .ax-step__field > label span { font-weight: 400; font-size: 12px; } .ax-step__input { display: flex; align-items: center; height: 34px; padding: 0 10px; border-radius: var(--x-r); background: var(--x-surface); box-shadow: var(--x-shadow); } .ax-step__input > span { color: var(--x-faint); } .ax-step__input input { flex: 1; height: 100%; } .ax-step__input:focus-within { box-shadow: 0 0 0 2px var(--x-focus); } .ax-step__input[data-bad] { box-shadow: 0 0 0 1.5px var(--x-red); } .ax-step__msg { display: block; margin-top: 5px; font-size: 12px; color: var(--x-muted); } [data-invalid] > .ax-step__msg { color: var(--x-danger); } [data-invalid] > .ax-step__control { animation: ax-shake .35s ease; } @keyframes ax-shake { 25% { transform: translateX(-4px); } 75% { transform: translateX(4px); } }
.ax-step__choices { display: grid; grid-template-columns: repeat(auto-fit, minmax(140px, 1fr)); gap: 8px; } .ax-step__choices button { display: grid; align-content: start; gap: 4px; padding: 12px; border-radius: calc(var(--x-rl) - 4px); box-shadow: var(--x-shadow); transition: .18s; } .ax-step__choices button > span { display: flex; flex-wrap: wrap; align-items: center; gap: 6px; } .ax-step__choices b { font-weight: 600; } .ax-step__choices button > span > .ax-muted { margin-left: auto; font-size: 12px; } .ax-step__choices em { padding: 0 6px; border-radius: 99px; font: 500 11px/18px inherit; font-style: normal; color: var(--x-blue); background: color-mix(in srgb, var(--x-blue) 12%, transparent); } .ax-step__choices small { font-size: 12px; line-height: 17px; color: var(--x-muted); } .ax-step__choices [aria-checked="true"] { background: color-mix(in srgb, var(--x-blue) 6%, transparent); box-shadow: 0 0 0 1.5px var(--x-blue); }
.ax-step__review > div { display: flex; gap: 12px; padding: 9px 0; border-top: 1px solid var(--x-border); } .ax-step__review > div:first-child { border: 0; } .ax-step__review dt { width: 110px; flex: none; color: var(--x-muted); } .ax-step__review dd { flex: 1; overflow-wrap: anywhere; } .ax-step__review button { color: var(--x-blue); font-weight: 500; }
.ax-step footer { display: flex; align-items: center; gap: 6px; padding: 12px 18px; border-top: 1px solid var(--x-border); } .ax-step footer > :first-child { flex: 1; } .ax-step__failure { font-size: 12px; color: var(--x-danger); } .ax .ax-btn[data-weak] { opacity: .55; }
.ax-step__done { display: grid; justify-items: center; gap: 6px; padding: 40px 24px; text-align: center; } .ax-step__done > span { display: grid; place-items: center; width: 44px; height: 44px; margin-bottom: 6px; border-radius: 50%; color: #fff; background: var(--x-green); animation: ax-pop .4s var(--x-ease); }
@container (max-width: 420px) { .ax-step__short { display: block; } .ax-step li > :is(span, button) { position: absolute; width: 1px; height: 1px; overflow: hidden; clip-path: inset(50%); } .ax-step li > i { margin: 0; } .ax-step ol { padding-top: 8px; } .ax-step__choices { grid-template-columns: 1fr; } .ax-step__review > div { flex-wrap: wrap; } }
@media (pointer: coarse) { .ax-step__input { height: 40px; } .ax-step footer { position: sticky; bottom: 0; background: var(--x-surface); border-radius: 0 0 var(--x-rl) var(--x-rl); } }
`;
