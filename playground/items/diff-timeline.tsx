import { DiffTimeline } from "../../src/components/diff-timeline";
import type { Demo } from "../demos";

export default { component: DiffTimeline, props: { agent: { id: "frontend", name: "Frontend agent" }, context: "PR #214", live: true, elapsed: 262, duration: 300, maxRows: 5, edits: [
  { at: 18, file: "components/hero.tsx", added: 44, removed: 0, diff: ["+ export function Hero() {", "+   return <section className=\"hero\">", "+ }"] },
  { at: 52, file: "components/hero.tsx", added: 12, removed: 6, diff: ["- <h1>Welcome</h1>", "+ <h1>{title}</h1>"] },
  { at: 96, file: "styles/hero.css", added: 61, removed: 0, diff: ["+ .hero { display: grid; }"] },
  { at: 131, file: "components/legacy/banner.tsx", added: 0, removed: 88, diff: ["- export class Banner extends Component {"] },
  { at: 174, file: "app/page.tsx", added: 9, removed: 14, diff: ["- import { Banner } from './legacy/banner'", "+ import { Hero } from './hero'"] },
  { at: 221, file: "tests/hero.test.tsx", added: 38, removed: 0 },
  { at: 255, file: "components/hero.tsx", added: 7, removed: 3 },
  { at: 290, file: "README.md", added: 4, removed: 1 } ] } } satisfies Demo;
