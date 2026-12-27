import { useEffect, useState } from "react";
import { AgentBoard, type BoardUpdate } from "../../src/components/agent-board";
import type { Demo } from "../demos";
import { Mark } from "../../src/lib/core";
const agents=[{id:"claude",name:"Claude Code",logo:<Mark name="Claude" size={18}/>,tone:"orange",status:"working"},{id:"kenny",name:"Kenny",logo:<span style={{color:"#a267e8"}}>●</span>,tone:"purple",status:"idle"},{id:"codex",name:"Codex",logo:<Mark name="OpenAI" size={18}/>,tone:"blue",status:"working"},{id:"keith",name:"Keith",logo:<span style={{color:"#e44672"}}>●</span>,tone:"pink",status:"idle"}];
const projects=[{id:"support",name:"Support inbox",source:{name:"Intercom",logo:<Mark name="Intercom" size={18}/>}},{id:"billing",name:"billing-api",source:{name:"GitHub",logo:<Mark name="GitHub" size={18}/>},needs:{agent:"claude",text:"Sign off the Stripe v2 migration"}},{id:"onboarding",name:"Onboarding",source:{name:"Linear",logo:<Mark name="Linear" size={18}/>}},{id:"design",name:"Design system",source:{name:"Figma",logo:<Mark name="Figma" size={18}/>}}];
const outputs=[{id:"replies",name:"Replies"},{id:"prs",name:"Pull requests"},{id:"tickets",name:"Tickets"},{id:"docs",name:"Docs"}];
const updates:BoardUpdate[]=[
{id:"a",agent:"claude",project:"support",text:"Answered 6 refund questions",output:"replies",ref:"#4830"},
{id:"b",agent:"claude",project:"billing",text:"Backfilled 2,184 invoices",output:"prs",ref:"#601"},
{id:"c",agent:"kenny",project:"onboarding",text:"Split ENG-212 into 3 sub-tasks",output:"tickets",ref:"ENG-215"},
{id:"d",agent:"keith",project:"design",text:"Documented the new Button tokens",output:"docs",ref:"Welcome"},
{id:"e",agent:"codex",project:"billing",text:"Opened PR #603",output:"prs",ref:"#603"},
{id:"f",agent:"kenny",project:"onboarding",text:"Updated onboarding plan",output:"tickets",ref:"ENG-215"},
{id:"g",agent:"claude",project:"support",text:"Answered another refund question",output:"replies",ref:"#4830"},
{id:"h",agent:"keith",project:"design",text:"Published Button usage notes",output:"docs",ref:"Welcome"},
];
function Live({updates:initial,onHighlight,...rest}:any){const [list,setList]=useState<BoardUpdate[]>(initial),[hot,setHot]=useState<string|null>(null);useEffect(()=>{const t=setInterval(()=>setList(l=>l.length>30?l:[...l,{...l[l.length%l.length],id:`n${l.length}`}]),3700);return()=>clearInterval(t)},[]);return <AgentBoard {...rest} updates={list} highlight={hot} onHighlight={id=>{setHot(id);onHighlight?.(id)}}/>}
export default {component:Live,props:{agents,projects,outputs,updates}} satisfies Demo;
