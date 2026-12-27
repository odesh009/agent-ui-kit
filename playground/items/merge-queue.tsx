import { MergeQueue } from "../../src/components/merge-queue";
import type { Demo } from "../demos";
export default {component:MergeQueue,props:{branches:[{id:"voice",name:"feat/voice-notes",commits:4,added:412,removed:38},{id:"session",name:"fix/session-timeout",commits:2,added:36,removed:19},{id:"usage",name:"feat/usage-export",commits:3,added:167,removed:12}]},skip:["branches"]} satisfies Demo;
