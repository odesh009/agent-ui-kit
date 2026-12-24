"use client";

import { useEffect, useRef, useState } from "react";
import { Button } from "../components/button";
import { TagInput } from "../components/tag-input";
import { cx, Live, Styles } from "../lib/core";
import { onboardingBrand, onboardingEnter, OnboardingWebsiteFrame, useOnboardingAutoType, type OnboardingWebsiteFrameProps } from "./onboarding-website";

/*
 * Onboarding / Brand – the second step: every name the company goes by. The first is the one the assistant uses; its
 * card on the right fills in while you type.
 */

export type OnboardingBrandScreenProps = OnboardingWebsiteFrameProps & {
  /** The website from the step before – suggests the first name (northwind.com → Northwind) */
  domain?: string;
  /** Names already known; replaces the suggestion. The first one is the name the assistant uses */
  defaultNames?: string[];
  /** Called with the names, the one the assistant uses first, when Continue is pressed */
  onContinue?: (names: string[]) => void;
  /** Types this into the field once on load, for demos; stops when someone types */
  autoType?: string;
};

const clean = (text: string) => text.trim().replace(/\s+/g, " ").slice(0, 60);

export function OnboardingBrandScreen({ domain = "northwind.com", defaultNames, onContinue, autoType, autoFocus, step = 2, steps = 4, className, ...frame }: OnboardingBrandScreenProps) {
  const input = useRef<HTMLInputElement>(null), form = useRef<HTMLFormElement>(null);
  const [names, setNames] = useState(() => [...new Set((defaultNames ?? [onboardingBrand(domain)]).map(clean).filter(Boolean))]);
  const [draft, setDraft] = useState("");
  useOnboardingAutoType(input, autoType);
  useEffect(() => { if (autoFocus) input.current?.focus(); }, []); // eslint-disable-line react-hooks/exhaustive-deps
  // What is being typed shows up on the card before it is a chip
  const typed = clean(draft), all = typed && !names.includes(typed) ? [...names, typed] : names;
  const has = (text: string) => names.some((n) => n.toLowerCase() === text.toLowerCase());
  const line = !names.length ? "Press Enter after each name" : names.length === 1 ? `Your assistant says “${names[0]}”. Add short forms and old names too` : `Your assistant says “${names[0]}” and knows ${names.length - 1} more`;
  return (
    <OnboardingWebsiteFrame {...frame} step={step} steps={steps} className={cx("ax-onboarding-brand", className)} focus="card" title="What do people call you?" text="Your company's name, and the short forms customers use. The first one is what your assistant says."
      picture={{ domains: domain ? [domain] : [], brand: all[0], aliases: all.slice(1) }}>
      <Styles id="onboarding-brand" css={css} />
      <form ref={form} noValidate aria-label="Company names" onSubmit={(e) => { e.preventDefault(); if (names.length) onContinue?.(names); }} onKeyDown={onboardingEnter(form)} onInput={(e) => setDraft((e.target as HTMLInputElement).value ?? "")}>
        <TagInput ref={input} label="Names" value={names} onChange={(next) => { setNames(next); setDraft(""); }} max={12} placeholder={names.length ? "Add another name" : "Your company"} normalize={clean} validate={(t) => !has(t) || `“${t}” is already there`} hint={line} />
        <Button size="lg" variant="primary" type="submit" disabled={!names.length}>Continue</Button>
        <Live>{names.length === 1 ? "1 name" : `${names.length} names`}</Live>
      </form>
    </OnboardingWebsiteFrame>
  );
}

const css = /* css */ `
.ax-onboarding-brand [data-spot="card"] .ax-onboarding-website-who b { animation: ax-onboarding-brand-in .3s var(--x-ease); }
@keyframes ax-onboarding-brand-in { from { opacity: .3; } }
`;
