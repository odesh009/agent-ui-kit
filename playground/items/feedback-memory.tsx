import { FeedbackMemory } from "../../src/components/feedback-memory";
import type { Demo } from "../demos";

export default { component: FeedbackMemory, skip: ["onKeep", "onForget"], props: { agent: { id: "support-writer", name: "Writer" }, limit: 5,
  feedback: [
    { id: "f0", text: "Say hi first", author: "Maya Chen", at: "Sep 2", rule: "r1" },
    { id: "f1", text: "Use her name, not 'Dear customer'", author: "Maya Chen", source: { label: "Intercom" }, at: "Mon", rule: "r1" },
    { id: "f2", text: "Way too long, nobody reads this", author: "Jonas Weber", source: { label: "#support" }, at: "1d", rule: "r2" },
    { id: "f3", text: "Cut the second paragraph, it repeats the first one", author: "Lena Hart", source: { label: "Gmail" }, at: "5h", rule: "r2" },
    { id: "f4", text: "Never promise a date for a fix", author: "Sara Okafor", source: { label: "#support" }, at: "2h", rule: "r3" },
    { id: "f5", text: "Replies should fit on a phone screen", author: "Priya Raman", at: "now" } ],
  rules: [{ id: "r1", text: "Greet customers by first name", topic: "Tone", color: "purple", used: 1041, state: "kept" }, { id: "r2", text: "Keep replies under 120 words", topic: "Length", color: "blue", state: "new" }, { id: "r3", text: "Don't promise dates for fixes", topic: "Promises", color: "amber", state: "new" }] } } satisfies Demo;
