import type { Demo } from "../demos";
import { AgentHealthCard, type HealthAgent } from "../../src/components/agent-health-card";
const now=Date.now(), agents:HealthAgent[]=["Support","Research","Billing","Coding"].map((name,i)=>({id:name,name:`${name} agent`,slots:Array.from({length:40},(_,j)=>({time:now-(39-j)*1800000,runs:8+i*2,failed:i===2&&j>21&&j<26?2:j===31?1:0,ms:[1200,3500,916,5200][i],note:i===2&&j===24?"Refund errors":""}))}));
export default { component:AgentHealthCard, props:{agents,defaultOpen:true},skip:["agents"],render:p=><AgentHealthCard {...p}/> } satisfies Demo;
