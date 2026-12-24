import { useState } from "react";
import type { Demo } from "../demos";
import { VoiceOrb, type VoiceOrbState } from "../../src/illustrations/voice-orb";

const order: VoiceOrbState[] = ["idle", "listening", "thinking", "speaking"];

export default {
  component: VoiceOrb,
  props: { state: "idle" },
  render: (props) => <Cycle {...props} />,
} satisfies Demo;

function Cycle(props: Record<string, unknown>) {
  const [i, setI] = useState(0);
  return <VoiceOrb {...props} state={i ? order[i % 4] : ((props.state as VoiceOrbState) ?? "idle")} onPress={() => setI((n) => n + 1)} />;
}
