import { useEffect, useState } from "react";
import type { Demo } from "../demos";
import { AgentRunDetailScreen, type AgentRunDetailScreenProps } from "../../src/screens/agent-run-detail";

/** `live` plays the sample run from its first second */
function Demo({ live, ...props }: AgentRunDetailScreenProps & { live?: boolean }) {
  const [elapsed, setElapsed] = useState(31);
  useEffect(() => { if (!live) return; const timer = setInterval(() => setElapsed((s) => s + 1), 1000); return () => clearInterval(timer); }, [live]);
  return <AgentRunDetailScreen {...props} elapsed={live && elapsed < 74 ? elapsed : undefined} onRerun={() => setElapsed(0)} />;
}

export default { component: Demo, fill: true, props: { live: false, loading: false, empty: false } } satisfies Demo;
