"use client";

import { useEffect, useRef, useState } from "react";
import { Button } from "../components/button";
import { cx, Icon, Styles, useReducedMotion } from "../lib/core";
import { onboardingBrand, OnboardingWebsiteFrame, type OnboardingLength, type OnboardingTone, type OnboardingWebsiteFrameProps } from "./onboarding-website";

/*
 * Onboarding / Ready – the last step: every answer once more, each with Edit. The dashboard glides into full view and
 * comes alive.
 */

export type OnboardingReadyScreenProps = OnboardingWebsiteFrameProps & {
  /** From the first step – the summary and the Knowledge count */
  domains?: string[];
  /** From the second step; made from the first domain when left out */
  brand?: string;
  aliases?: string[];
  /** The assistant's name from the third step – "<brand> Assistant" when left out */
  name?: string;
  tone?: OnboardingTone;
  length?: OnboardingLength;
  /** Who it hands over to; an empty string reads "Nobody – it answers itself" */
  handoverTo?: string;
  /** Open dashboard – the end of the flow */
  onFinish?: () => void;
  /** Shows Edit on every row; called with the step that row came from */
  onEdit?: (step: 1 | 2 | 3) => void;
};

const DOMAINS = ["northwind.com"], ALIASES: string[] = [];
const TONE: Record<OnboardingTone, string> = { friendly: "Friendly", neutral: "Neutral", formal: "Formal" };
const LENGTH: Record<OnboardingLength, string> = { short: "short replies", balanced: "balanced replies", detailed: "detailed replies" };

export function OnboardingReadyScreen({ domains = DOMAINS, brand, aliases = ALIASES, name, tone = "neutral", length = "balanced", handoverTo = "support@northwind.com", onFinish, onEdit, autoFocus, step = 4, steps = 4, className, ...frame }: OnboardingReadyScreenProps) {
  const still = useReducedMotion();
  const button = useRef<HTMLButtonElement>(null);
  const [glided, setGlided] = useState(false);
  // It goes live once the picture has come to rest
  useEffect(() => { const timer = setTimeout(() => setGlided(true), 1100); return () => clearTimeout(timer); }, []);
  useEffect(() => { if (autoFocus) button.current?.focus(); }, []); // eslint-disable-line react-hooks/exhaustive-deps
  const company = brand || onboardingBrand(domains[0]) || "Your", assistant = name || `${company} Assistant`;
  const rows: { label: string; value: string; edit: string; step: 1 | 2 | 3 }[] = [
    { label: "Learns from", value: domains.length ? domains.join(", ") : "Nothing yet", edit: "websites", step: 1 },
    { label: "Company", value: [company, ...aliases].join(", "), edit: "names", step: 2 },
    { label: "Assistant", value: assistant, edit: "assistant name", step: 3 },
    { label: "Voice", value: `${TONE[tone] ?? TONE.neutral}, ${LENGTH[length] ?? LENGTH.balanced}`, edit: "voice", step: 3 },
    { label: "Hands over to", value: handoverTo || "Nobody – it answers itself", edit: "handover", step: 3 },
  ];
  return (
    <OnboardingWebsiteFrame {...frame} step={step} steps={steps} className={cx("ax-onboarding-ready", className)} focus="all" title={`${assistant} is ready`} text="One last look. Everything can change later, too."
      picture={{ domains, brand: company, aliases, name: assistant, tone, length, handover: handoverTo, live: glided || still }}>
      <Styles id="onboarding-ready" css={css} />
      <dl className="ax-onboarding-ready-list">
        {rows.map((r) => <div key={r.label}><dt>{r.label}</dt><dd className="ax-cut" title={r.value}>{r.value}</dd>{onEdit && <dd><button type="button" className="ax-btn" aria-label={`Edit ${r.edit}`} onClick={() => onEdit(r.step)}>Edit</button></dd>}</div>)}
      </dl>
      <Button ref={button} size="lg" variant="primary" iconRight={<Icon name="right" size={14} />} onClick={() => onFinish?.()}>Open dashboard</Button>
    </OnboardingWebsiteFrame>
  );
}

const css = /* css */ `
.ax-onboarding-ready .ax-onboarding-ready-list { margin: 20px 0 22px; } .ax-onboarding-ready-list > div { display: flex; align-items: center; gap: 12px; min-height: 44px; border-top: .5px solid var(--x-border); } .ax-onboarding-ready-list > div:last-child { border-bottom: .5px solid var(--x-border); }
.ax-onboarding-ready-list dt { width: 100px; flex: none; color: var(--x-muted); } .ax-onboarding-ready-list dd:nth-child(2) { flex: 1; font-weight: 500; } .ax-onboarding-ready-list .ax-btn { margin-right: -8px; padding: 0 8px; }
.ax-onboarding-ready-list ~ button { width: 100%; }
@container ax-onboarding-website (max-width: 480px) { .ax-onboarding-ready-list dt { width: 88px; } }
`;
