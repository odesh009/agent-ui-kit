# AgentUI

React components for AI products: chat, agents, data display, inputs, blocks, motion, illustrations and whole screens. React 19, TypeScript, no Tailwind. The only runtime dependency is an icon set.

## See everything

```bash
npm install
npm run dev
```

The playground at http://localhost:5199 lists every component with live controls for its props, a theme panel, an event log, the code to copy and its docs.

## Agent components

Visual agent components: teams, graphs, timelines and run views. Each name links to its page in [docs/items](docs/items/) with the props and keyboard notes. These are a sample; the library has more.

<table>
  <tr>
    <td align="center" valign="top" width="25%"><a href="docs/items/agent-consensus.md"><img src="docs/screenshots/agent-consensus.webp" alt="Agent Consensus" width="240"></a><br><sub><a href="docs/items/agent-consensus.md"><b>Agent Consensus</b></a></sub><br><code>agent-consensus</code></td>
    <td align="center" valign="top" width="25%"><a href="docs/items/agent-crew.md"><img src="docs/screenshots/agent-crew.webp" alt="Agent Crew" width="240"></a><br><sub><a href="docs/items/agent-crew.md"><b>Agent Crew</b></a></sub><br><code>agent-crew</code></td>
    <td align="center" valign="top" width="25%"><a href="docs/items/agent-flame-graph.md"><img src="docs/screenshots/agent-flame-graph.webp" alt="Agent Flame Graph" width="240"></a><br><sub><a href="docs/items/agent-flame-graph.md"><b>Agent Flame Graph</b></a></sub><br><code>agent-flame-graph</code></td>
    <td align="center" valign="top" width="25%"><a href="docs/items/agent-fleet.md"><img src="docs/screenshots/agent-fleet.webp" alt="Agent Fleet" width="240"></a><br><sub><a href="docs/items/agent-fleet.md"><b>Agent Fleet</b></a></sub><br><code>agent-fleet</code></td>
  </tr>
  <tr>
    <td align="center" valign="top" width="25%"><a href="docs/items/agent-graph.md"><img src="docs/screenshots/agent-graph.webp" alt="Agent Graph" width="240"></a><br><sub><a href="docs/items/agent-graph.md"><b>Agent Graph</b></a></sub><br><code>agent-graph</code></td>
    <td align="center" valign="top" width="25%"><a href="docs/items/agent-island.md"><img src="docs/screenshots/agent-island.webp" alt="Agent Island" width="240"></a><br><sub><a href="docs/items/agent-island.md"><b>Agent Island</b></a></sub><br><code>agent-island</code></td>
    <td align="center" valign="top" width="25%"><a href="docs/items/agent-lanes.md"><img src="docs/screenshots/agent-lanes.webp" alt="Agent Lanes" width="240"></a><br><sub><a href="docs/items/agent-lanes.md"><b>Agent Lanes</b></a></sub><br><code>agent-lanes</code></td>
    <td align="center" valign="top" width="25%"><a href="docs/items/agent-loop.md"><img src="docs/screenshots/agent-loop.webp" alt="Agent Loop" width="240"></a><br><sub><a href="docs/items/agent-loop.md"><b>Agent Loop</b></a></sub><br><code>agent-loop</code></td>
  </tr>
  <tr>
    <td align="center" valign="top" width="25%"><a href="docs/items/agent-metro-map.md"><img src="docs/screenshots/agent-metro-map.webp" alt="Agent Metro Map" width="240"></a><br><sub><a href="docs/items/agent-metro-map.md"><b>Agent Metro Map</b></a></sub><br><code>agent-metro-map</code></td>
    <td align="center" valign="top" width="25%"><a href="docs/items/agent-org-chart.md"><img src="docs/screenshots/agent-org-chart.webp" alt="Agent Org Chart" width="240"></a><br><sub><a href="docs/items/agent-org-chart.md"><b>Agent Org Chart</b></a></sub><br><code>agent-org-chart</code></td>
    <td align="center" valign="top" width="25%"><a href="docs/items/agent-overlap-map.md"><img src="docs/screenshots/agent-overlap-map.webp" alt="Agent Overlap Map" width="240"></a><br><sub><a href="docs/items/agent-overlap-map.md"><b>Agent Overlap Map</b></a></sub><br><code>agent-overlap-map</code></td>
    <td align="center" valign="top" width="25%"><a href="docs/items/agent-sequence.md"><img src="docs/screenshots/agent-sequence.webp" alt="Agent Sequence" width="240"></a><br><sub><a href="docs/items/agent-sequence.md"><b>Agent Sequence</b></a></sub><br><code>agent-sequence</code></td>
  </tr>
  <tr>
    <td align="center" valign="top" width="25%"><a href="docs/items/agent-state-machine.md"><img src="docs/screenshots/agent-state-machine.webp" alt="Agent State Machine" width="240"></a><br><sub><a href="docs/items/agent-state-machine.md"><b>Agent State Machine</b></a></sub><br><code>agent-state-machine</code></td>
    <td align="center" valign="top" width="25%"><a href="docs/items/agent-trail.md"><img src="docs/screenshots/agent-trail.webp" alt="Agent Trail" width="240"></a><br><sub><a href="docs/items/agent-trail.md"><b>Agent Trail</b></a></sub><br><code>agent-trail</code></td>
    <td align="center" valign="top" width="25%"><a href="docs/items/agent-tree.md"><img src="docs/screenshots/agent-tree.webp" alt="Agent Tree" width="240"></a><br><sub><a href="docs/items/agent-tree.md"><b>Agent Tree</b></a></sub><br><code>agent-tree</code></td>
    <td align="center" valign="top" width="25%"><a href="docs/items/confidence-gate.md"><img src="docs/screenshots/confidence-gate.webp" alt="Confidence Gate" width="240"></a><br><sub><a href="docs/items/confidence-gate.md"><b>Confidence Gate</b></a></sub><br><code>confidence-gate</code></td>
  </tr>
  <tr>
    <td align="center" valign="top" width="25%"><a href="docs/items/critical-path.md"><img src="docs/screenshots/critical-path.webp" alt="Critical Path" width="240"></a><br><sub><a href="docs/items/critical-path.md"><b>Critical Path</b></a></sub><br><code>critical-path</code></td>
    <td align="center" valign="top" width="25%"><a href="docs/items/flow-builder.md"><img src="docs/screenshots/flow-builder.webp" alt="Flow Builder" width="240"></a><br><sub><a href="docs/items/flow-builder.md"><b>Flow Builder</b></a></sub><br><code>flow-builder</code></td>
    <td align="center" valign="top" width="25%"><a href="docs/items/handoff-swimlanes.md"><img src="docs/screenshots/handoff-swimlanes.webp" alt="Handoff Swimlanes" width="240"></a><br><sub><a href="docs/items/handoff-swimlanes.md"><b>Handoff Swimlanes</b></a></sub><br><code>handoff-swimlanes</code></td>
    <td align="center" valign="top" width="25%"><a href="docs/items/memory-graph.md"><img src="docs/screenshots/memory-graph.webp" alt="Memory Graph" width="240"></a><br><sub><a href="docs/items/memory-graph.md"><b>Memory Graph</b></a></sub><br><code>memory-graph</code></td>
  </tr>
  <tr>
    <td align="center" valign="top" width="25%"><a href="docs/items/model-router.md"><img src="docs/screenshots/model-router.webp" alt="Model Router" width="240"></a><br><sub><a href="docs/items/model-router.md"><b>Model Router</b></a></sub><br><code>model-router</code></td>
    <td align="center" valign="top" width="25%"><a href="docs/items/multi-agent-run.md"><img src="docs/screenshots/multi-agent-run.webp" alt="Multi-Agent Run" width="240"></a><br><sub><a href="docs/items/multi-agent-run.md"><b>Multi-Agent Run</b></a></sub><br><code>multi-agent-run</code></td>
    <td align="center" valign="top" width="25%"><a href="docs/items/root-cause-tree.md"><img src="docs/screenshots/root-cause-tree.webp" alt="Root Cause Tree" width="240"></a><br><sub><a href="docs/items/root-cause-tree.md"><b>Root Cause Tree</b></a></sub><br><code>root-cause-tree</code></td>
    <td align="center" valign="top" width="25%"><a href="docs/items/tool-calls-network.md"><img src="docs/screenshots/tool-calls-network.webp" alt="Tool Calls Network" width="240"></a><br><sub><a href="docs/items/tool-calls-network.md"><b>Tool Calls Network</b></a></sub><br><code>tool-calls-network</code></td>
  </tr>
</table>


## Use it in another project

Build it once, then install it from the folder:

```bash
npm run build
npm install ../AgentUI
```

```tsx
import { AIAnswer, ChatComposer } from "agent-ui";
// or only one file
import { AIAnswer } from "agent-ui/components/ai-answer";
```

Each component brings its own styles and React puts them into the page once. There is no stylesheet to import and no setup. Folders: `components`, `blocks`, `motion`, `illustrations`, `screens`.

A few types share a name between components. From the index, the newer one carries its component's name in front (`DecisionCardDecision`); `scripts/renames.json` lists them. Imported from its own file, each keeps its short name.

You can also copy a single file from `src/` into a project. Components written for this library need `src/lib/` next to them as well; the affectUI originals stand on their own.

It needs React 19. React 18 cannot place the styles.

## Theme

Every color, radius, shadow and font reads an `--aui-*` variable and has a default. Set only what you want to change:

```css
:root { --aui-primary: #1a6dff; --aui-on-primary: #fff; --aui-radius: 8px; }
.dark { --aui-primary: #5b9bff; }
```

`src/theme.css` (`agent-ui/theme.css`) lists all of them. Dark mode follows a `dark` class or `data-theme="dark"` on any parent. Reduced motion is respected.

## Docs

`docs/items/<name>.md` describes each component: when to use it, props, keyboard, accessibility. `docs/CONTRIBUTING.md` explains how to add one, `docs/SHELL.md` how to build a screen on the app shell.

```bash
npm run check
```

runs the type check, all tests and the build. `npm run barrel` rewrites `src/index.ts` after you add a file.

## License

MIT © 2026 Om Deshmukh, see `LICENSE`. Notices for bundled third-party code are in `third_party/`.
