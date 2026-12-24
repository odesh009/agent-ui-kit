# AgentUI

React components for AI products: chat, agents, data display, inputs, blocks, motion, illustrations and whole screens. React 19, TypeScript, no Tailwind. The only runtime dependency is an icon set.

## See everything

```bash
npm install
npm run dev
```

The playground at http://localhost:5199 lists every component with live controls for its props, a theme panel, an event log, the code to copy and its docs.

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
