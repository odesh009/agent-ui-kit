import { useState } from "react";
import type { Demo } from "../demos";
import { RunWindow, type RunWindowProps } from "../../src/components/run-window";

function Window({ start, end, onChange, ...rest }: RunWindowProps) {
  const [win, setWin] = useState([start, end]);
  return <RunWindow {...rest} start={win[0]} end={win[1]} onChange={(a, b) => { setWin([a, b]); onChange?.(a, b); }} />;
}
export default { component: RunWindow, props: { title: "Nightly reindex", range: [510, 690], start: 540, end: 615, now: 565, step: 5, agent: { id: "indexer", name: "Indexer" }, label: "Reindex search" }, render: (p) => <Window key={`${p.start}-${p.end}`} {...p} /> } satisfies Demo;
