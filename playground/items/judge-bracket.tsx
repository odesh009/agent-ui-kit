import { JudgeBracket } from "../../src/components/judge-bracket";
import type { Demo } from "../demos";

const names = ["Sonnet · warm", "GPT-5 · formal", "Gemini · bullets", "Sonnet · short", "Opus · story", "Haiku · plain", "Llama · direct", "Opus · friendly"];
const lines = ["Subject: Your 14 days start now\n\nHi Maya, good to have you. Your trial runs until June 14, and one project is all it takes to see if we fit.", "Subject: Welcome to your trial\n\nDear customer, we are pleased to confirm the activation of your trial account.", "Subject: 3 steps to your first project\n\n• Create a project\n• Invite a teammate\n• Connect your calendar", "Subject: Start your first project\n\nTwo minutes, one button. Start here."];
export default { component: JudgeBracket, props: { task: "Welcome email for new trial users", judge: "Claude Opus", judging: "1:1",
  contenders: names.map((name, i) => ({ id: `c${i}`, name, meta: `${96 + i * 11} words · ${(1.4 + i * 0.2).toFixed(1)}s`, output: lines[i % 4] })),
  verdicts: { "0:0": { winner: "c0", scores: [8.1, 7.4], reason: "Warmer, and it names the trial length." }, "0:1": { winner: "c3", scores: [7.0, 7.8], reason: "Shorter, with one clear next step." }, "0:2": { winner: "c4", scores: [8.4, 6.9], reason: "The story makes the product concrete." }, "0:3": { winner: "c7", scores: [6.2, 7.7], reason: "Reads like a person wrote it." }, "1:0": { winner: "c0", scores: [8.3, 7.9], reason: "Both are clear, the first one is kinder." } } } } satisfies Demo;
