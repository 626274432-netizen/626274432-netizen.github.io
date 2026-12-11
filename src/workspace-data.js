import {TEAM_IDS,ROLE_IDS,SHIFT_IDS} from './platform-schema.js';
import {addDays,certStatus} from './domain.js';
export function toInventory(tables){
  const zones=tables.zones.map(z=>({...z,category:z.name}));
  const groups=tables.transformers.map(t=>({id:t.id,title:t.name,zoneId:t.zoneId,category:zones.find(z=>z.id===t.zoneId)?.name,transformer:true}));
  for(const z of zones)if(tables.cabinets.some(c=>c.zoneId===z.id&&!c.transformerId))groups.push({id:'UNBOUND-'+z.id,title:z.name+(z.level==='高压'?' / 高压柜组':' / 未绑定变压器'),zoneId:z.id,category:z.name,transformer:false});
  const loads=new Map(tables.loads.map(l=>[l.id,l]));
  const cabinets=tables.cabinets.map(c=>({...c,group:c.transformerId||'UNBOUND-'+c.zoneId,category:zones.find(z=>z.id===c.zoneId)?.name,source:c._source,circuits:tables.switches.filter(s=>s.cabinetId===c.id).map(s=>{const load=loads.get(s.loadId),downstream=tables.transformers.filter(t=>t.upstreamId===s.id);return {...s,load:load?.name||downstream.map(t=>t.name).join(' / ')||null,downstreamTransformers:downstream.map(t=>t.id),spare:s.spare==='是',power:load?.power??null,voltage:load?.voltage??s.voltage,current:load?.current??null,rating:s.current===null?null:s.current+' A',switchRatedCurrent:s.current,source:s._source,state:null,linkedCabinet:null};})}));
  return {format:'platform-v1',zones,groups,cabinets,transformers:tables.transformers.map(t=>({...t,source:t._source})),switchCount:tables.switches.length};
}
export function buildWorkspaceLayout(inventory){
  const zones=[],groups=[],cabinets=[],transformers=[];let nextZ=-28,maxWidth=24;
  for(const zone of inventory.zones){
    const list=inventory.groups.filter(g=>g.zoneId===zone.id);let groupX=0,rowZ=0,rowDepth=0;const local=[];
    for(const group of list){const cs=inventory.cabinets.filter(c=>c.group===group.id),w=13,d=Math.max(8,Math.ceil(cs.length/8)*3+4);
      if(groupX+13>55&&groupX){groupX=0;rowZ+=rowDepth+3;rowDepth=0;}
      local.push({...group,x:groupX+w/2,z:rowZ+d/2,w,d});groupX+=w+3;rowDepth=Math.max(rowDepth,d);
    }
    const w=Math.max(22,...local.map(g=>g.x+g.w/2+2)),d=Math.max(10,rowZ+rowDepth+4);maxWidth=Math.max(maxWidth,w);
    zones.push({...zone,x:w/2,z:nextZ+d/2,w,d,color:zone.level==='高压'?'#dce8ee':zone.level==='低压'?'#e5ede8':'#e8e7ed'});
    for(const g of local){g.z+=nextZ+2;groups.push({...g,zone:zone.id});const cs=inventory.cabinets.filter(c=>c.group===g.id);
      cs.forEach((c,i)=>cabinets.push({...c,x:g.x-g.w/2+3.5+(i%8)*1.08,z:g.z-g.d/2+2+Math.floor(i/8)*3,zone:zone.level==='高压'?'high':zone.id}));
      const t=inventory.transformers.find(t=>t.id===g.id);if(t)transformers.push({...t,x:g.x-g.w/2+1.4,z:g.z-g.d/2+2,zone:zone.id,group:g.id});
    }
    nextZ+=d+5;
  }
  const office={id:'office',name:'运维值班室',x:10,z:nextZ+6,w:20,d:12,color:'#eee6d8'};zones.push(office);
  return {zones,groups,cabinets,transformers,office,bounds:{x:maxWidth/2,z:(-31+nextZ+15)/2,w:maxWidth+8,d:nextZ+46},switchCount:inventory.switchCount};
}
export function workspaceRoster(tables,date,time){
  const hour=Number(time.slice(0,2)),rosterDate=hour<8?addDays(date,-1):date,slot=hour<8?'night':hour<16?'early':'middle';
  const assignment=tables.roster.find(r=>r.date===rosterDate&&SHIFT_IDS[r.shift]===slot);
  const people=assignment?tables.people.filter(p=>p.team===assignment.team).map(p=>{
    const certificates=tables.certificates.filter(c=>c.personId===p.id),ordered=[...certificates].sort((a,b)=>a.expires.localeCompare(b.expires));
    const certificate=ordered[0];return {...p,team:TEAM_IDS[p.team],teamName:p.team,role:ROLE_IDS[p.roleName],certificate:certificate?.type||'证件待录入',certificateNumber:certificate?.number||'',issued:certificate?.issued||'',expires:certificate?.expires||'',certificates,authorized:[],fictional:false};
  }):[];
  return {date,time,rosterDate,slot,team:assignment?.team||'未排班',people};
}
export function certificateNotice(c,date){
  const status=certStatus(c,date);
  if(c.review&&c.review<date)return {...status,valid:false,label:'复审日期已过，待核实',level:'expired'};
  return status;
}
