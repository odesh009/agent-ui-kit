"use client";

import { useEffect, useId, useRef, useState, type CSSProperties, type ReactNode } from "react";
import { Button } from "../components/button";
import { TagInput } from "../components/tag-input";
import { AgentStyles, Dot, hash, PixelMark } from "../lib/agent";
import { cx, Icon, Mark, prefersReduced, Styles } from "../lib/core";
import { ShellIcon, type ShellIconName } from "../lib/shell";

/*
 * Onboarding / Website – the first of four steps that set up an AI assistant. This file also holds the frame all four
 * share: the step on the left, and on the right the dashboard people are about to use, which glides to the place where
 * each answer lands.
 */

export type OnboardingTone = "friendly" | "neutral" | "formal";
export type OnboardingLength = "short" | "balanced" | "detailed";
/** What the four steps have in common */
export type OnboardingWebsiteFrameProps = {
  /** Shows Back in the top bar – leave it out on the first step */
  onBack?: () => void;
  /** Called by Log out */
  onLogout?: () => void;
  /** The signed-in account, top right */
  email?: string;
  /** Your product's name, for the logo label and the footer */
  product?: string;
  /** Your logo, top left */
  logo?: ReactNode;
  /** The dashboard picture like the App Shell: page as a rounded panel, or edge to edge. Left out, it follows data-shell="flat" on an ancestor */
  layout?: "inset" | "flat";
  /** Focus the first field when the step opens */
  autoFocus?: boolean;
  /** Where this step sits in the flow – one dash per step under the top */
  step?: number;
  steps?: number;
  /** Extra class on the root */
  className?: string;
};
export type OnboardingWebsiteScreenProps = OnboardingWebsiteFrameProps & {
  /** Domains already known, e.g. from the sign-up email; the first one is the company's own */
  defaultDomains?: string[];
  /** Called with the clean domains (no https://, www. or paths) when Continue is pressed */
  onContinue?: (domains: string[]) => void;
  /** Types this into the field once on load, for demos; stops when someone types */
  autoType?: string;
};

const NO_DOMAINS: string[] = [];
export const onboardingDomain = (text: string) => text.trim().toLowerCase().replace(/^[a-z]+:\/\//, "").replace(/^www\./, "").replace(/[/?#:].*$/, "").replace(/\.$/, "");
const isDomain = (text: string) => /^([a-z0-9]([a-z0-9-]{0,61}[a-z0-9])?\.)+[a-z][a-z0-9-]*[a-z0-9]$/.test(text);
/** northwind.com → Northwind, blue-river.co.uk → Blue River */
export const onboardingBrand = (domain = "") => (onboardingDomain(domain).split(".").filter((p, i, all) => all.length < 2 || i < all.length - 1).filter((p) => !/^(docs|help|support|app|co|com)$/.test(p)).at(-1) ?? "").split("-").filter(Boolean).map((w) => w[0].toUpperCase() + w.slice(1)).join(" ");

/** Types a text into a field like a person would, then presses Enter. A real key press stops it */
export function useOnboardingAutoType(ref: { current: HTMLInputElement | null }, text?: string) {
  useEffect(() => {
    const input = ref.current;
    if (!text || !input) return;
    let at = 0, timer: ReturnType<typeof setTimeout>;
    const stop = (e: Event) => { if (e.isTrusted) clearTimeout(timer); };
    const put = (value: string) => { Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, "value")!.set!.call(input, value); input.dispatchEvent(new Event("input", { bubbles: true })); };
    const next = () => {
      if (at >= text.length) { input.dispatchEvent(new KeyboardEvent("keydown", { key: "Enter", bubbles: true })); return; }
      at = prefersReduced() ? text.length : at + 1;
      put(text.slice(0, at));
      timer = setTimeout(next, at === text.length ? 600 : 55 + (hash(`${text}${at}`) % 60));
    };
    timer = setTimeout(next, 900);
    input.addEventListener("keydown", stop); input.addEventListener("pointerdown", stop);
    return () => { clearTimeout(timer); input.removeEventListener("keydown", stop); input.removeEventListener("pointerdown", stop); };
  }, [ref, text]);
}

export function OnboardingWebsiteScreen({ defaultDomains = NO_DOMAINS, onContinue, autoType, autoFocus, step = 1, steps = 4, className, ...frame }: OnboardingWebsiteScreenProps) {
  const id = useId();
  const input = useRef<HTMLInputElement>(null), form = useRef<HTMLFormElement>(null);
  const [domains, setDomains] = useState(() => [...new Set(defaultDomains.map(onboardingDomain).filter(isDomain))]);
  useOnboardingAutoType(input, autoType);
  useEffect(() => { if (autoFocus) input.current?.focus(); }, []); // eslint-disable-line react-hooks/exhaustive-deps
  return (
    <OnboardingWebsiteFrame {...frame} step={step} steps={steps} className={cx("ax-onboarding-website", className)} focus="knowledge" title="What should your assistant learn from?" text="Add your website, docs and help center. It reads the public pages and nothing else."
      picture={{ domains, name: domains.length ? `${onboardingBrand(domains[0])} Assistant` : undefined }}>
      <form ref={form} noValidate aria-label="Websites" onSubmit={(e) => { e.preventDefault(); if (domains.length) onContinue?.(domains); }} onKeyDown={onboardingEnter(form)}>
        <TagInput ref={input} id={`${id}-field`} label="Websites" value={domains} onChange={setDomains} splitOnSpace avatar max={20} placeholder={domains.length ? "Add another" : "yourcompany.com"} normalize={onboardingDomain}
          validate={(t) => isDomain(t) || `“${t}” is not a web address. Write it like example.com`} hint={domains.length ? `${domains[0]} is your main website` : "Press Enter after each one"} />
        <Button size="lg" variant="primary" type="submit" disabled={!domains.length}>Continue</Button>
      </form>
    </OnboardingWebsiteFrame>
  );
}
/** Enter on an empty field goes on; with text in it the field takes the Enter for itself */
export const onboardingEnter = (form: { current: HTMLFormElement | null }) => (e: React.KeyboardEvent) => {
  const target = e.target as HTMLInputElement;
  if (e.key === "Enter" && target.tagName === "INPUT" && !target.value.trim() && !e.nativeEvent.isComposing && e.nativeEvent.isTrusted !== false) { e.preventDefault(); form.current?.requestSubmit(); }
};

/* ---------- The frame of all four steps ---------- */

export type OnboardingWebsitePicture = { domains?: string[]; brand?: string; aliases?: string[]; name?: string; tone?: OnboardingTone; length?: OnboardingLength; /** Who takes over; empty: nobody */ handover?: string; /** The assistant is on */ live?: boolean };
type Focus = "knowledge" | "card" | "chat" | "all";
/** Where the step before left the picture, so it glides on from there */
const BEFORE: Record<Focus, Focus> = { knowledge: "all", card: "knowledge", chat: "card", all: "chat" };

export function OnboardingWebsiteFrame({ onBack, onLogout, email = "alex@northwind.com", product = "Lumen", logo, layout, step = 1, steps = 4, className, focus, title, text, picture, children }: Omit<OnboardingWebsiteFrameProps, "autoFocus"> & { focus: Focus; title: string; text: string; picture: OnboardingWebsitePicture; children?: ReactNode }) {
  const count = Math.max(1, Math.min(12, Math.round(steps) || 1)), at = Math.min(count, Math.max(1, Math.round(step) || 1));
  return (
    <div className={cx("ax ax-onboarding-website-frame", className)} data-layout={layout}>
      <Styles id="onboarding-website" css={css} /><AgentStyles />
      <div className="ax-onboarding-website-stage" aria-hidden="true" inert><Dashboard {...picture} focus={focus} /></div>
      <header className="ax-onboarding-website-top">
        <span className="ax-onboarding-website-logo" role="img" aria-label={product}>{logo ?? <PixelMark id={product} size={22} />}</span>
        {onBack && <Button size="sm" variant="ghost" icon={<Icon name="left" size={14} />} onClick={onBack}>Back</Button>}
        <span />
        <span className="ax-cut ax-muted" title={email}>{email}</span>
        <Button size="sm" variant="ghost" onClick={() => onLogout?.()}>Log out</Button>
      </header>
      <main className="ax-onboarding-website-step">
        <div>
          <div className="ax-onboarding-website-dashes" role="img" aria-label={`Step ${at} of ${count}`}>{Array.from({ length: count }, (_, i) => <i key={i} data-on={i < at || undefined} />)}</div>
          <h1>{title}</h1><p>{text}</p>
          {children}
        </div>
      </main>
      <footer className="ax-onboarding-website-foot">{product} · You can change all of this later</footer>
    </div>
  );
}

const REPLIES: Record<OnboardingTone, Record<OnboardingLength, string>> = {
  friendly: { short: "Sure thing! You have 30 days to send it back, and it's free.", balanced: "Sure thing! You have 30 days to send it back, and it's free. Just grab a label from your order page and drop the parcel off.", detailed: "Sure thing! You have 30 days to send it back, and it's free. Open your order page, choose “Return” and print the label. Drop the parcel off anywhere, and your money is back within 5 days of us getting it." },
  neutral: { short: "You can return it within 30 days, free of charge.", balanced: "You can return it within 30 days, free of charge. Print a label from your order page and drop the parcel off.", detailed: "You can return it within 30 days, free of charge. Open your order page, choose “Return” and print the label. Drop the parcel off at any post office. The refund arrives within 5 days of delivery." },
  formal: { short: "Returns are accepted within 30 days at no cost.", balanced: "Returns are accepted within 30 days at no cost. Please print a label from your order page and hand in the parcel.", detailed: "Returns are accepted within 30 days at no cost. Please open your order page, select “Return” and print the label. Once the parcel has reached us, your refund will be issued within 5 working days." },
};
const NAV: [ShellIconName, string][] = [["home", "Overview"], ["chat", "Chats"], ["skills", "Knowledge"], ["users", "People"], ["chart", "Reports"], ["settings", "Settings"]];
const word = (text: string) => text[0].toUpperCase() + text.slice(1);

/** The product in small. Only a picture: hidden from assistive tech and out of the tab order */
function Dashboard({ focus, domains = NO_DOMAINS, brand, aliases = NO_DOMAINS, name, tone = "neutral", length = "balanced", handover, live }: OnboardingWebsitePicture & { focus: Focus }) {
  const company = brand || onboardingBrand(domains[0]), title = name || (company ? `${company} Assistant` : "");
  const blank = (width: number) => <i className="ax-onboarding-website-blank" style={{ width }} />;
  return (
    <div className="ax-onboarding-website-dash" data-focus={focus} data-from={BEFORE[focus]} data-live={live || undefined}>
      <div className="ax-onboarding-website-side">
        <p>{company ? <><Mark name={company} size={20} /><b className="ax-cut">{company}</b></> : <><i className="ax-onboarding-website-blank" style={{ width: 20, height: 20 }} />{blank(70)}</>}</p>
        {NAV.map(([icon, label], i) => <span key={label} data-on={i === 0 || undefined}><ShellIcon name={icon} size={14} />{label}{live && label === "Chats" && <em>3</em>}</span>)}
      </div>
      <div className="ax-onboarding-website-main">
        <div className="ax-onboarding-website-head"><b>Overview</b><span className="ax-tag" data-gray={!live || undefined} style={{ "--tone": "var(--x-green)" } as CSSProperties}><Dot tone={live ? "green" : "gray"} pulse={live} />{live ? "Live" : "Draft"}</span></div>
        <section data-spot="card">
          <h4>Assistant</h4>
          <div className="ax-onboarding-website-who"><PixelMark id="assistant" color="blue" size={36} active={live} /><div>{title ? <b className="ax-cut">{title}</b> : blank(120)}<small>{title ? `Answers for ${company || "you"}` : blank(80)}</small></div></div>
          <div className="ax-onboarding-website-tags">{aliases.length ? aliases.slice(0, 5).map((a) => <span key={a} className="ax-tag ax-in" data-gray>{a}</span>) : <>{blank(64)}{blank(48)}</>}</div>
          <dl><div><dt>Voice</dt><dd>{word(tone)}</dd></div><div><dt>Replies</dt><dd>{word(length)}</dd></div><div><dt>Hands over to</dt><dd className="ax-cut">{handover === undefined ? blank(90) : handover || "Nobody"}</dd></div></dl>
        </section>
        <section data-spot="chat">
          <h4>{live ? "Chat, just now" : "Test chat"}</h4>
          <p data-me>Can I still return my order?</p>
          <div><PixelMark id="assistant" color="blue" size={18} active={live} /><div><small className="ax-cut">{title || "Assistant"}</small><p key={`${tone}${length}`} className="ax-in">{REPLIES[tone]?.[length] ?? REPLIES.neutral.balanced}</p>{domains[0] && <span className="ax-tag" data-gray><Icon name="link" size={11} />{domains[0]}</span>}</div></div>
          <p data-me>And without a receipt?</p>
          <div><PixelMark id="assistant" color="blue" size={18} /><div><small className="ax-cut">{title || "Assistant"}</small><p key={handover ? "yes" : "no"} className="ax-in">{handover === "" ? "I could not find that on our pages. The return policy has all the details." : "I am not sure about that one, so I am bringing in a colleague."}</p>{handover && <span className="ax-tag ax-in" data-gray><Icon name="user" size={11} />{handover}</span>}</div></div>
        </section>
        <section data-spot="knowledge">
          <h4>Knowledge<small className="ax-num">{domains.length ? `${domains.length} ${domains.length === 1 ? "source" : "sources"}` : ""}</small></h4>
          <ul>
            {domains.slice(0, 5).map((d, i) => <li key={d} className="ax-onboarding-website-land"><Mark name={d} size={20} /><span className="ax-cut">{d}</span><small className="ax-num">{12 + (hash(d) % 180)} pages</small><small>{live ? "Read" : i ? "Queued" : "Reading"}</small></li>)}
            {Array.from({ length: Math.max(0, 7 - Math.min(5, domains.length)) }, (_, i) => <li key={i}><i className="ax-onboarding-website-blank" style={{ width: 20, height: 20 }} />{blank(118 - i * 11)}</li>)}
          </ul>
        </section>
      </div>
    </div>
  );
}

const css = /* css */ `
.ax-onboarding-website-frame { container: ax-onboarding-website / size; position: relative; display: flex; flex-direction: column; width: 100%; height: 100%; min-height: 0; overflow: hidden; background: var(--x-surface); }
.ax-onboarding-website-top { position: relative; z-index: 2; display: flex; align-items: center; gap: 8px; height: 56px; flex: none; padding: 0 16px 0 20px; } .ax-onboarding-website-top > span:nth-last-child(3) { flex: 1; } .ax-onboarding-website-top > button { flex: none; } .ax-onboarding-website-logo { display: grid; flex: none; margin-right: 4px; }
.ax-onboarding-website-step { position: relative; z-index: 1; flex: 1; min-height: 0; width: 50%; padding: clamp(16px, 13cqh, 140px) 32px 24px; overflow: hidden auto; } .ax-onboarding-website-step > div { max-width: 380px; margin: 0 auto; animation: ax-in .4s var(--x-ease) backwards; }
.ax-onboarding-website-step h1 { margin: 0; font-size: 24px; line-height: 30px; font-weight: 600; letter-spacing: -.02em; text-wrap: balance; } .ax-onboarding-website-step h1 + p { margin-top: 8px; color: var(--x-muted); text-wrap: pretty; }
.ax-onboarding-website-step form { display: grid; gap: 18px; margin-top: 24px; } .ax-onboarding-website-step form > button[type="submit"] { width: 100%; }
.ax-onboarding-website-dashes { display: flex; gap: 5px; margin-bottom: 20px; } .ax-onboarding-website-dashes i { width: 22px; height: 3px; border-radius: 2px; background: var(--x-border2); } .ax-onboarding-website-dashes [data-on] { background: var(--x-ink); }
.ax-onboarding-website-foot { position: relative; z-index: 1; flex: none; width: 50%; padding: 12px 32px 18px; text-align: center; font-size: 12px; color: var(--x-muted); }
.ax-onboarding-website-stage { position: absolute; inset: 56px 0 0 50%; overflow: hidden; pointer-events: none; user-select: none; mask-image: linear-gradient(90deg, transparent, #000 48px), linear-gradient(transparent, #000 40px calc(100% - 90px), transparent); mask-composite: intersect; transition: opacity .3s; }
.ax-onboarding-website-dash { --m: 8px; --mr: 12px; position: absolute; left: 0; top: 0; display: flex; width: 960px; height: 720px; border-radius: 14px; background: var(--x-subtle); box-shadow: 0 0 0 1px var(--x-border), 0 24px 60px -30px rgba(0,0,0,.35); font-size: 12px; line-height: 18px; transform: translate(var(--tx), var(--ty)); animation: ax-onboarding-website-glide .9s .1s var(--x-ease) backwards; }
@keyframes ax-onboarding-website-glide { from { transform: translate(var(--fx), var(--fy)); } }
.ax-onboarding-website-dash[data-focus="all"] { --tx: 56px; --ty: 48px; } .ax-onboarding-website-dash[data-focus="knowledge"] { --tx: -110px; --ty: -90px; } .ax-onboarding-website-dash[data-focus="card"] { --tx: -110px; --ty: 90px; } .ax-onboarding-website-dash[data-focus="chat"] { --tx: -470px; --ty: 60px; }
.ax-onboarding-website-dash[data-from="all"] { --fx: 56px; --fy: 48px; } .ax-onboarding-website-dash[data-from="knowledge"] { --fx: -110px; --fy: -90px; } .ax-onboarding-website-dash[data-from="card"] { --fx: -110px; --fy: 90px; } .ax-onboarding-website-dash[data-from="chat"] { --fx: -470px; --fy: 60px; }
:where([data-shell="flat"]) .ax-onboarding-website-frame:not([data-layout]) .ax-onboarding-website-dash, .ax-onboarding-website-frame[data-layout="flat"] .ax-onboarding-website-dash { --m: 0px; --mr: 0px 14px 14px 0px; }
.ax-onboarding-website-side { width: 176px; flex: none; padding: 14px 10px; } .ax-onboarding-website-side p { display: flex; align-items: center; gap: 8px; height: 24px; margin: 0 4px 14px; font-size: 13px; } .ax-onboarding-website-side p b { font-weight: 600; } .ax-onboarding-website-side > span { display: flex; align-items: center; gap: 8px; height: 28px; padding: 0 8px; border-radius: 6px; color: var(--x-muted); } .ax-onboarding-website-side > [data-on] { background: color-mix(in srgb, var(--x-ink) 7%, transparent); color: var(--x-ink); } .ax-onboarding-website-side em { margin-left: auto; font-style: normal; color: var(--x-blue); }
.ax-onboarding-website-main { flex: 1; display: grid; grid-template: 24px 222px minmax(0, 1fr) / 1fr 1fr; gap: 16px; margin: var(--m) var(--m) var(--m) 0; padding: 16px 20px 20px; border-radius: var(--mr); background: var(--x-surface); box-shadow: 0 0 0 1px var(--x-border); }
.ax-onboarding-website-head { grid-column: 1 / -1; display: flex; align-items: center; gap: 10px; font-size: 14px; } .ax-onboarding-website-head b { font-weight: 600; }
.ax-onboarding-website-main section { min-width: 0; padding: 14px 16px; border-radius: 12px; box-shadow: 0 0 0 1px var(--x-border); transition: box-shadow .4s .5s; } .ax-onboarding-website-main [data-spot="chat"] { grid-row: 2 / 4; grid-column: 2; display: flex; flex-direction: column; gap: 12px; } .ax-onboarding-website-main [data-spot="knowledge"] { grid-row: 3; grid-column: 1; }
.ax-onboarding-website-dash[data-focus="card"] [data-spot="card"], .ax-onboarding-website-dash[data-focus="chat"] [data-spot="chat"], .ax-onboarding-website-dash[data-focus="knowledge"] [data-spot="knowledge"] { box-shadow: 0 0 0 1px var(--x-border2), 0 12px 30px -18px rgba(0,0,0,.4); }
.ax-onboarding-website-main h4 { display: flex; justify-content: space-between; font-size: 12px; font-weight: 500; color: var(--x-muted); } .ax-onboarding-website-main small { font-size: 12px; font-weight: 400; color: var(--x-muted); }
.ax-onboarding-website-who { display: flex; align-items: center; gap: 12px; margin-top: 12px; } .ax-onboarding-website-who > div { display: grid; gap: 2px; min-width: 0; } .ax-onboarding-website-who b { font-size: 15px; line-height: 20px; font-weight: 600; }
.ax-onboarding-website-tags { display: flex; flex-wrap: wrap; align-items: center; gap: 5px; height: 20px; margin: 12px 0; overflow: hidden; }
.ax-onboarding-website-main dl > div { display: flex; justify-content: space-between; gap: 12px; padding: 5px 0; border-top: .5px solid var(--x-border); } .ax-onboarding-website-main dt { flex: none; color: var(--x-muted); } .ax-onboarding-website-main dd { display: flex; align-items: center; }
.ax-onboarding-website-main [data-spot="chat"] p { font-size: 13px; line-height: 19px; } .ax-onboarding-website-main [data-me] { align-self: flex-end; padding: 7px 11px; border-radius: 12px; background: var(--x-subtle); } .ax-onboarding-website-main [data-spot="chat"] > div { display: flex; gap: 10px; } .ax-onboarding-website-main [data-spot="chat"] > div > div { display: grid; justify-items: start; gap: 4px; min-width: 0; }
.ax-onboarding-website-main li { display: flex; align-items: center; gap: 10px; height: 42px; border-top: .5px solid var(--x-border); } .ax-onboarding-website-main li:first-child { border: 0; } .ax-onboarding-website-main li > span:nth-child(2) { flex: 1; font-weight: 500; font-size: 13px; } .ax-onboarding-website-main li small:last-child { width: 50px; text-align: right; }
.ax-onboarding-website-land { animation: ax-onboarding-website-land .6s var(--x-ease) backwards; } @keyframes ax-onboarding-website-land { from { opacity: 0; transform: translateX(-24px); background: color-mix(in srgb, var(--x-blue) 14%, transparent); } }
.ax-onboarding-website-blank { display: inline-block; height: 8px; flex: none; border-radius: 4px; background: var(--x-subtle); }
@container ax-onboarding-website (max-width: 899.9px) { .ax-onboarding-website-step, .ax-onboarding-website-foot { width: 100%; } .ax-onboarding-website-stage { left: 20%; opacity: .06; } }
@container ax-onboarding-website (max-width: 480px) { .ax-onboarding-website-step { padding-inline: 16px; } .ax-onboarding-website-top { padding: 0 8px 0 16px; } }
`;
