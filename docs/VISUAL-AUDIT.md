# Visual audit

## Reference access

The user explicitly authorized opening the official gallery. It is accessible in the in-app browser, and its live catalogue currently lists 338 entries. The previous access blocker no longer applies. Five entries were added after the local checkout was made, and are being audited against the live pages.

## Source parity

All 75 MIT components present in the official local checkout were compared byte for byte with the matching local source files. All 75 are identical. This establishes source parity for those items, subject to any differences in host fonts, theme tokens, and sample data.

## Render pass

The initial local playground rendered all 333 catalogue items in light mode at 460 px and dark mode at 320 px. The browser console showed no errors during the sampled graph, inbox, context, trace, tool, and loader previews. The initial narrow-width scan reported temporary overflow in Agent Inbox and Agent Group while cards entered. Both settled to zero overflow. Card, Cover Flow, and Tilt Card still have small narrow-width overflow and need a closer visual review.

The official checkout provides animated light and dark recordings for eight items. Agent Tree and Agent Handoff have been compared frame by frame and their connector layout was adjusted. Agent Inbox, Context Map, Decision Inbox, Thinking Loader, Tool Call Card, and Trace Waterfall were checked against representative frames. Their playground samples and states differ from the recordings, so matching screenshots alone cannot establish exact geometry or motion timing. The live official gallery is accessible and now lists 338 items. Five newly listed items have been added locally. A full frame-by-frame comparison of the remaining live examples is still pending.

The five new entries are Agent Health Card, Agent Incident Card, Agent Observability Stack, Merge Queue, and the Decisions screen. Their initial implementations follow the live API tables and have been checked in the local playground. They still require detailed interaction and animation comparison. Agent Crew's wide layout was adjusted after a same-width visual comparison. The full catalogue now has matching slugs, but catalogue parity alone does not establish visual parity.

Agent Board and Agent Metro Map were compared directly with the live clean-style previews at comparable widths in dark mode. Agent Board's local example had two extra rows, different agents and projects, and a different card structure. Its example data now follows the live three-row layout, and the agent cards and activity bars have been adjusted. Metro Map's example had four lines and eight stations while the live example had six lines and a larger route. Its example now includes the additional routes, the legend sits above the map, and the map has more vertical space. These are visible improvements, not a claim of exact animation or pixel parity.

Agent State Machine was compared in dark mode after that pass. The local example showed five states and seven transitions; the live preview showed ten states and sixteen transitions. The local example now uses the full graph. Its connectors use right-angle paths and the drawing scales to fit the card without horizontal scrolling. The header now includes the transition count and current state, and unreached states say so on their cards. Motion timing and individual path routing still need frame-by-frame comparison.

This audit establishes that the catalogue renders and identifies visible gaps. It does not certify pixel-perfect or animation-perfect parity for all items. A full parity review needs the official interactive examples at matching viewport, theme, props, data, and animation time.
