import type { Demo } from "../demos";
import { WorldMap } from "../../src/illustrations/world-map";

export default {
  component: WorldMap,
  props: {},
  skip: ["continent"],
} satisfies Demo;
