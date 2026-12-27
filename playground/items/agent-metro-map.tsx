import { useEffect, useState } from "react";
import { AgentMetroMap, type MetroLine, type MetroStation } from "../../src/components/agent-metro-map";
import type { Demo } from "../demos";
import { Mark } from "../../src/lib/core";
const stations:MetroStation[]=[
{id:"question",label:"Question",col:0,row:0,labelSide:"above"},{id:"search",label:"Search",col:1,row:0,labelSide:"above"},{id:"read",label:"Read docs",col:2,row:0,labelSide:"above"},
{id:"brief",label:"Brief",col:0,row:2},{id:"split",label:"Split work",col:1,row:2},
{id:"branch",label:"Branch",col:2,row:1},{id:"fix",label:"Write fix",col:3,row:1},{id:"tests",label:"Tests",col:4,row:1},
{id:"track",label:"Track",col:3,row:2},{id:"review",label:"Review",col:5,row:2},{id:"staging",label:"Staging",col:6,row:2},{id:"signoff",label:"Sign-off",col:7,row:2},{id:"prod",label:"Production",col:8,row:1},
{id:"draft",label:"Draft notes",col:2,row:3},{id:"shots",label:"Screenshots",col:3,row:3},{id:"proof",label:"Proofread",col:4,row:3},{id:"help",label:"Help article",col:5,row:3},{id:"translate",label:"Translate",col:6,row:3},{id:"publish",label:"Publish docs",col:7,row:3},
{id:"e2e",label:"E2E tests",col:6,row:3},{id:"load",label:"Load test",col:7,row:3},
];
const lines:MetroLine[]=[
{id:"planner",name:"Planner",logo:<Mark name="Claude" size={13}/>,stations:["brief","split","track","review","staging","signoff","prod"],at:"track",status:"running"},
{id:"coder",name:"Coder",logo:<Mark name="OpenAI" size={13}/>,stations:["split","branch","fix","tests","review"],at:"fix",status:"running"},
{id:"writer",name:"Writer",logo:<Mark name="Google" size={13}/>,stations:["split","draft","shots","proof","help","translate","publish"],at:"shots",status:"running"},
{id:"researcher",name:"Researcher",logo:<Mark name="Claude" size={13}/>,stations:["question","search","read","fix"],at:"read",status:"running"},
{id:"qa",name:"QA",logo:<Mark name="OpenAI" size={13}/>,stations:["review","e2e","load","signoff"],status:"idle"},
{id:"support",name:"Support",stations:["track","review","staging","signoff","prod"],status:"idle"},
];
function Live(p:any){const [at,setAt]=useState("shots");useEffect(()=>{const t=setTimeout(()=>setAt("proof"),3300);return()=>clearTimeout(t)},[]);return <AgentMetroMap {...p} lines={p.lines.map((l:MetroLine)=>l.id==="writer"?{...l,at}:l)}/>}
export default {component:Live,props:{title:"Ship v2.4",stations,lines}} satisfies Demo;
