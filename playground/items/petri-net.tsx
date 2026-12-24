import { PetriNet } from "../../src/components/petri-net";
import type { Demo } from "../demos";

export default { component: PetriNet, props: { name: "Ship v2.4", run: [["api", "ui"], "integrate", "approve"],
  places: [{ id: "api-todo", label: "API to build", col: 0, row: 0, tokens: 1 }, { id: "ui-todo", label: "UI to build", col: 0, row: 1, tokens: 1 }, { id: "api-ready", label: "API ready", col: 2, row: 0 }, { id: "ui-ready", label: "UI ready", col: 2, row: 1 }, { id: "tested", label: "Tests pass", col: 4, row: 0.5 }, { id: "live", label: "Live", col: 6, row: 0.5, kind: "end" }],
  transitions: [{ id: "api", label: "Build API", col: 1, row: 0, inputs: ["api-todo"], outputs: ["api-ready"], agent: { id: "backend", name: "Backend agent" } }, { id: "ui", label: "Build UI", col: 1, row: 1, inputs: ["ui-todo"], outputs: ["ui-ready"], agent: { id: "frontend", name: "Frontend agent" } }, { id: "integrate", label: "Integrate", col: 3, row: 0.5, inputs: ["api-ready", "ui-ready"], outputs: ["tested"], agent: { id: "qa", name: "QA agent" } }, { id: "approve", label: "Approve", col: 5, row: 0.5, inputs: ["tested"], outputs: ["live"], person: { name: "Lena" } }] } } satisfies Demo;
