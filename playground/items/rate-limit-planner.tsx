import type { Demo } from "../demos";
import { RateLimitPlanner } from "../../src/components/rate-limit-planner";

const now = 10 * 60 + 20;
export default {
  component: RateLimitPlanner,
  
  props: {
    limit: 120_000, buffer: 0.8, startHour: 6, now, checkpoint: { at: 23 * 60, label: "Nightly batch" },
    actual: Array.from({ length: now - 360 + 1 }, (_, m) => { const t = m - 120; return t < 0 ? 800 : t < 45 ? 800 + 50_000 * (t / 45) ** 2 : 50_800 * 0.5 ** ((t - 45) / 75) + 900 * Math.sin(m / 9); }),
    defaultRuns: [
      { id: "triage", name: "Inbox triage", at: 8 * 60, peak: 46_000, rise: 45, halfLife: 70 },
      { id: "research", name: "Lead research", at: 13 * 60, peak: 82_000, rise: 60, halfLife: 90 },
      { id: "report", name: "Report writer", at: 14 * 60 + 30, peak: 74_000, rise: 55, halfLife: 100 },
      { id: "digest", name: "Evening digest", at: 21 * 60, peak: 38_000, rise: 30, halfLife: 60, days: "weekdays" },
    ],
  },
} satisfies Demo;
