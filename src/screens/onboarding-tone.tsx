"use client";

import { useEffect, useId, useRef, useState } from "react";
import { Button } from "../components/button";
import { SegmentedControl } from "../components/segmented-control";
import { Switch } from "../components/switch";
import { TextField } from "../components/text-field";
import { cx, Live, Styles } from "../lib/core";
import { onboardingBrand, onboardingDomain, OnboardingWebsiteFrame, type OnboardingLength, type OnboardingTone, type OnboardingWebsiteFrameProps } from "./onboarding-website";

/*
 * Onboarding / Tone – the third step: what the assistant is called, how it talks, and who takes over when it isn't
 * sure. The test chat on the right answers in the voice that is picked.
 */

export type OnboardingToneValues = { name: string; tone: OnboardingTone; length: OnboardingLength; handover: boolean; email: string };
export type OnboardingToneScreenProps = Omit<OnboardingWebsiteFrameProps, "email"> & {
  /** The signed-in account, top right */
  email?: string;
  /** The website from the first step – the Knowledge table and the suggested handover address (support@…) */
  domain?: string;
  /** The name from the step before; made from the domain when left out */
  brand?: string;
  /** Short forms from the step before – tags on the assistant's card */
  aliases?: string[];
  /** The assistant's name – "<brand> Assistant" when left out */
  defaultName?: string;
  /** The tone selected first */
  defaultTone?: OnboardingTone;
  /** How long its replies are */
  defaultLength?: OnboardingLength;
  /** Hand over to a person when unsure */
  defaultHandover?: boolean;
  /** Where it hands over to – support@ the domain when left out */
  defaultEmail?: string;
  /** Called when Continue is pressed; needs a name, and a valid address while handover is on */
  onContinue?: (values: OnboardingToneValues) => void;
};

const TONES = [{ value: "friendly", label: "Friendly" }, { value: "neutral", label: "Neutral" }, { value: "formal", label: "Formal" }] as const;
const LENGTHS = [{ value: "short", label: "Short" }, { value: "balanced", label: "Balanced" }, { value: "detailed", label: "Detailed" }] as const;
const ALIASES = ["Northwind Co."];
const isEmail = (text: string) => /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(text);

export function OnboardingToneScreen({ domain = "northwind.com", brand, aliases = ALIASES, defaultName, defaultTone = "neutral", defaultLength = "balanced", defaultHandover = true, defaultEmail, onContinue, autoFocus, step = 3, steps = 4, className, ...frame }: OnboardingToneScreenProps) {
  const id = useId();
  const first = useRef<HTMLInputElement>(null);
  const site = onboardingDomain(domain), company = brand || onboardingBrand(domain) || "Your";
  const [v, setV] = useState<OnboardingToneValues>(() => ({ name: defaultName ?? `${company} Assistant`, tone: defaultTone, length: defaultLength, handover: defaultHandover, email: defaultEmail ?? (site ? `support@${site}` : "") }));
  const [left, setLeft] = useState(false);
  useEffect(() => { if (autoFocus) first.current?.focus(); }, []); // eslint-disable-line react-hooks/exhaustive-deps
  const set = (patch: Partial<OnboardingToneValues>) => setV((old) => ({ ...old, ...patch }));
  const name = v.name.trim(), email = v.email.trim(), wrong = v.handover && !isEmail(email), ok = !!name && !wrong;
  return (
    <OnboardingWebsiteFrame {...frame} step={step} steps={steps} className={cx("ax-onboarding-tone", className)} focus="chat" title="How should it talk?" text="Pick a voice. The test chat answers in it right away."
      picture={{ domains: site ? [site] : [], brand: company, aliases, name, tone: v.tone, length: v.length, handover: v.handover ? email : "" }}>
      <Styles id="onboarding-tone" css={css} />
      <form noValidate aria-label="Voice" onSubmit={(e) => { e.preventDefault(); if (ok) onContinue?.({ ...v, name, email }); }}>
        <TextField ref={first} label="Name" value={v.name} maxLength={60} autoComplete="off" onChange={(e) => set({ name: e.target.value })} />
        <div><span id={`${id}-tone`} className="ax-onboarding-tone-label">Tone</span><SegmentedControl<OnboardingTone> fullWidth variant="tray" aria-labelledby={`${id}-tone`} value={v.tone} onChange={(tone) => set({ tone })} options={[...TONES]} /></div>
        <div><span id={`${id}-length`} className="ax-onboarding-tone-label">Reply length</span><SegmentedControl<OnboardingLength> fullWidth variant="tray" aria-labelledby={`${id}-length`} value={v.length} onChange={(length) => set({ length })} options={[...LENGTHS]} /></div>
        <div className="ax-onboarding-tone-hand">
          <Switch placement="end" label="Hand over when unsure" description="A person answers instead, by email." checked={v.handover} onChange={(e) => set({ handover: e.target.checked })} />
          <TextField aria-label="Hand over to" type="email" value={v.email} disabled={!v.handover} autoComplete="off" spellCheck={false} placeholder="support@example.com" error={left && wrong ? "Add an email address, or turn this off" : undefined} aria-invalid={wrong || undefined} onChange={(e) => set({ email: e.target.value })} onBlur={() => setLeft(true)} />
        </div>
        <Button size="lg" variant="primary" type="submit" disabled={!ok}>Continue</Button>
        <Live>{`${v.tone} and ${v.length} replies`}</Live>
      </form>
    </OnboardingWebsiteFrame>
  );
}

const css = /* css */ `
.ax-onboarding-tone-label { display: block; margin-bottom: 6px; font-weight: 500; }
.ax-onboarding-tone-hand { display: grid; gap: 10px; }
.ax-onboarding-tone form { gap: 16px; }
`;
