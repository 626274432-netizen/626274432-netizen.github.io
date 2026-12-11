import {canAssign} from './domain.js';

// These wall footprints are shared by the renderer and the walking planner.
export const BUILDING_WALLS=[
  {x:3,z:-31.5,w:98,d:.3,h:3.2}, {x:-45.5,z:3,w:.3,d:69,h:3.2},
  {x:51.5,z:3,w:.3,d:69,h:.9}, {x:3,z:37.5,w:98,d:.3,h:.5},
  {x:-22.3,z:-11,w:.2,d:34,h:3.3}, {x:24,z:-5,w:.2,d:46,h:2.6},
  {x:-33,z:7.4,w:20,d:.2,h:2.2}, {x:-33,z:21,w:20,d:.2,h:2.2},
  {x:-22.5,z:25,w:.2,d:5,h:2.2}, {x:-22.5,z:34,w:.2,d:2,h:2.2}
];
export const HOME={leader:{x:-34.8,z:26.8},monitor:{x:-31,z:31.4},operator:{x:-28.5,z:27.3},inspector:{x:-24.3,z:31}};
const distance=(a,b)=>Math.hypot(a.x-b.x,a.z-b.z);

export function walkingObstacles(layout){
  return [...BUILDING_WALLS,
    ...layout.groups.flatMap(g=>[{x:g.x,z:g.z-g.d/2,w:g.w,d:.12},...(g.transformer?[{x:g.x-g.w/2,z:g.z,w:.1,d:g.d}]:[])]),
    ...layout.cabinets.map(c=>({x:c.x,z:c.z,w:.92,d:.98})),
    ...layout.transformers.map(t=>({x:t.x,z:t.z,w:2,d:2})),
    {x:-32,z:22.5,w:18,d:.15},
    ...[-34.8,-30.8].flatMap(x=>[{x,z:24.4,w:3.2,d:1.5},{x,z:25.85,w:.8,d:.9}]),
    {x:-37.6,z:31.3,w:3.7,d:2}, {x:-29.3,z:29.1,w:2.5,d:1.5},
    ...[-30,-28.7].map(x=>({x,z:30.4,w:.7,d:.8})),
    {x:-41,z:24,w:.85,d:1}, {x:-41,z:32.2,w:1.2,d:1.2}
  ];
}

// Segment/expanded-rectangle intersection prevents diagonal corner cutting.
function intersects(a,b,r){
  let lo=0,hi=1;
  for(const axis of ['x','z']){
    const d=b[axis]-a[axis],min=r[axis+'0'],max=r[axis+'1'];
    if(Math.abs(d)<1e-10){if(a[axis]<min||a[axis]>max)return false;}
    else {let t0=(min-a[axis])/d,t1=(max-a[axis])/d;if(t0>t1)[t0,t1]=[t1,t0];lo=Math.max(lo,t0);hi=Math.min(hi,t1);if(lo>hi)return false;}
  }
  return true;
}
class MinHeap{
  data=[];
  push(item){const a=this.data;let i=a.length;a.push(item);while(i){const p=(i-1)>>1;if(a[p].score<=item.score)break;a[i]=a[p];i=p;}a[i]=item;}
  pop(){const a=this.data,top=a[0],end=a.pop();if(a.length){let i=0;while(i*2+1<a.length){let child=i*2+1;if(child+1<a.length&&a[child+1].score<a[child].score)child++;if(a[child].score>=end.score)break;a[i]=a[child];i=child;}a[i]=end;}return top;}
}
export class WalkingMap{
  constructor(layout){
    this.rects=walkingObstacles(layout).map(r=>({x0:r.x-r.w/2-.36,x1:r.x+r.w/2+.36,z0:r.z-r.d/2-.36,z1:r.z+r.d/2+.36}));
    this.step=.4;this.minX=-45;this.minZ=-31;this.cols=241;this.rows=171;
    this.free=new Uint8Array(this.cols*this.rows);
    for(let i=0;i<this.free.length;i++)this.free[i]=this.clear(this.position(i),this.position(i))?1:0;
  }
  position(i){return {x:this.minX+(i%this.cols)*this.step,z:this.minZ+Math.floor(i/this.cols)*this.step};}
  clear(a,b){return !this.rects.some(r=>intersects(a,b,r));}
  nearest(p){
    const col=Math.round((p.x-this.minX)/this.step),row=Math.round((p.z-this.minZ)/this.step);
    let best=-1,bestDistance=Infinity;
    for(let y=row-2;y<=row+2;y++)for(let x=col-2;x<=col+2;x++){
      if(x<0||y<0||x>=this.cols||y>=this.rows)continue;
      const i=y*this.cols+x,q=this.position(i),d=distance(p,q);
      if(this.free[i]&&d<bestDistance&&this.clear(p,q)){best=i;bestDistance=d;}
    }
    return best;
  }
  route(start,end){
    if(!this.clear(start,start)||!this.clear(end,end))throw new Error('巡视点位位于障碍物内');
    if(this.clear(start,end))return [{...start},{...end}];
    const from=this.nearest(start),to=this.nearest(end);
    if(from<0||to<0)throw new Error('巡视点位未连接通道');
    const cost=new Float64Array(this.free.length).fill(Infinity),parent=new Int32Array(this.free.length).fill(-1),closed=new Uint8Array(this.free.length),heap=new MinHeap();
    cost[from]=0;heap.push({id:from,score:distance(this.position(from),end)});
    while(heap.data.length){
      const {id}=heap.pop();if(closed[id])continue;closed[id]=1;if(id===to)break;
      const x=id%this.cols,y=Math.floor(id/this.cols),p=this.position(id);
      for(const [dx,dy] of [[1,0],[-1,0],[0,1],[0,-1]]){
        const nx=x+dx,ny=y+dy;if(nx<0||ny<0||nx>=this.cols||ny>=this.rows)continue;
        const next=ny*this.cols+nx;if(!this.free[next]||closed[next]||!this.clear(p,this.position(next)))continue;
        const g=cost[id]+this.step;if(g>=cost[next])continue;
        cost[next]=g;parent[next]=id;heap.push({id:next,score:g+distance(this.position(next),end)});
      }
    }
    if(!closed[to])throw new Error('巡视通道不连通');
    const raw=[{...end}];for(let i=to;i!==-1;i=parent[i])raw.push(this.position(i));raw.push({...start});raw.reverse();
    const path=[raw[0]];let at=0;
    while(at<raw.length-1){let next=raw.length-1;while(next>at+1&&!this.clear(raw[at],raw[next]))next--;path.push(raw[next]);at=next;}
    return path;
  }
}

export function patrolStops(layout){
  // Visit every cabinet face, then each transformer enclosure. Alternate the
  // direction of cabinet rows to avoid returning through the entire row.
  const order=['lower','high','crystal','power'];
  const groups=[...layout.groups].sort((a,b)=>order.indexOf(a.zone)-order.indexOf(b.zone)||b.z-a.z||a.x-b.x);
  return groups.flatMap(g=>{
    const cabinets=layout.cabinets.filter(c=>c.group===g.id),rows=[...new Set(cabinets.map(c=>c.z))].sort((a,b)=>b-a);
    const stops=rows.flatMap((z,i)=>cabinets.filter(c=>c.z===z).sort((a,b)=>i%2?b.x-a.x:a.x-b.x).map(c=>({id:c.id,label:c.code,group:g.id,zone:g.zone,category:g.category,x:c.x,z:c.z+1.05,kind:'cabinet'})));
    const transformer=layout.transformers.find(t=>t.group===g.id);
    if(transformer)stops.push({id:'transformer:'+transformer.id,label:transformer.id+' 变压器',group:g.id,zone:g.zone,category:g.category,x:transformer.x,z:transformer.z+1.6,kind:'transformer'});
    return stops;
  });
}

export class PatrolSimulation{
  constructor(layout,people,date,map=new WalkingMap(layout)){
    this.map=map;this.layout=layout;this.stops=patrolStops(layout);this.index=0;this.lap=1;this.visited=new Set();this.speed=1;this.version=0;this.wait=0;this.taskRequested=false;
    this.agents=new Map(people.map(p=>[p.role,{person:p,position:{...HOME[p.role]},path:[],point:0,moving:false,activity:p.task}]));
    this.date=date;this.phase='idle';
    this.patrolEligible=this.eligible(['inspector','monitor'],[...new Set(this.stops.map(s=>s.category))]);
    this.gatherPatrol();
  }
  eligible(roles,categories){const people=roles.map(r=>this.agents.get(r)?.person);return people.every(p=>p&&canAssign(p,this.date)&&categories.every(c=>p.authorized.includes(c)))&&new Set(people.map(p=>p?.id)).size===roles.length;}
  dispatch(targets,phase){
    // Compute all paths first: a blocked route cannot dispatch half a pair.
    try{
      const routes=Object.entries(targets).map(([role,target])=>[this.agents.get(role),this.map.route(this.agents.get(role).position,target)]);
      for(const a of this.agents.values()){a.path=[];a.moving=false;}
      for(const [a,path] of routes){a.path=path;a.point=1;}
      this.phase=phase;this.error='';
    }catch(error){this.phase='blocked';this.error=error.message;for(const a of this.agents.values()){a.path=[];a.moving=false;}}
    this.version++;
  }
  startPatrol(){
    if(!this.patrolEligible){this.phase='blocked';this.error='巡检员与陪同人员的证件或区域授权不全，需补岗';this.version++;return;}
    const s=this.stops[this.index];if(!s){this.phase='idle';return;}
    this.dispatchPair(['inspector','monitor'],s,'patrol-travel');
  }
  gatherPatrol(){
    if(!this.patrolEligible){this.startPatrol();return;}
    this.dispatch({inspector:HOME.inspector,monitor:{x:-25.5,z:31}},'patrol-gather');
  }
  dispatchPair(roles,target,phase){
    try{
      const length=path=>path.slice(1).reduce((n,p,i)=>n+distance(p,path[i]),0);
      const routes=roles.map(r=>({agent:this.agents.get(r),path:this.map.route(this.agents.get(r).position,target)})).sort((a,b)=>length(a.path)-length(b.path));
      const [lead,follow]=routes;
      // Both walk the same aisle, about one metre apart. On a return leg the
      // nearer person leads, so partners do not walk through one another.
      let trail=[...this.map.route(follow.agent.position,lead.agent.position),...lead.path.slice(1)],trim=1.1;
      while(trail.length>1&&trim>0){const end=trail.at(-1),prev=trail.at(-2),d=distance(prev,end);if(d<=trim){trim-=d;trail.pop();}else{trail[trail.length-1]={x:end.x+(prev.x-end.x)*trim/d,z:end.z+(prev.z-end.z)*trim/d};trim=0;}}
      for(const a of this.agents.values()){a.path=[];a.moving=false;}
      lead.agent.path=lead.path;lead.agent.point=1;follow.agent.path=trail.length>1?trail:[];follow.agent.point=1;
      this.phase=phase;this.error='';this.version++;
    }catch(error){this.phase='blocked';this.error=error.message;for(const a of this.agents.values()){a.path=[];a.moving=false;}this.version++;}
  }
  setTask(on){
    if(on&&!this.eligible(['operator','monitor'],['下级动力柜']))return false;
    this.taskRequested=on;
    // Finish neither task by teleporting: everyone returns via actual aisles;
    // the operator waits until the monitor has returned before both set out.
    const targets=Object.fromEntries(['inspector','monitor','operator'].filter(r=>this.agents.has(r)).map(r=>[r,HOME[r]]));
    this.dispatch(targets,on?'task-recall':'task-return');return this.phase!=='blocked';
  }
  tick(seconds){
    const dt=Math.max(0,Math.min(seconds,.1))*this.speed;
    for(const a of this.agents.values()){
      a.moving=false;let remaining=dt*2.1;
      while(a.path.length&&remaining>0){
        const p=a.path[a.point],dx=p.x-a.position.x,dz=p.z-a.position.z,d=Math.hypot(dx,dz),step=Math.min(d,remaining);
        if(d>.0001){a.position.x+=dx/d*step;a.position.z+=dz/d*step;a.heading=Math.atan2(dx,dz);a.moving=true;}
        remaining-=step;if(d<=step+.0001){a.point++;if(a.point>=a.path.length)a.path=[];}else break;
      }
    }
    if([...this.agents.values()].some(a=>a.path.length))return;
    if(this.phase==='patrol-gather')this.startPatrol();
    else if(this.phase==='patrol-travel'){this.phase='patrol-check';this.wait=1.2;this.version++;}
    else if(this.phase==='patrol-check'){
      this.wait-=dt;if(this.wait>0)return;
      this.visited.add(this.stops[this.index].id);this.index++;
      if(this.index===this.stops.length)this.dispatch({inspector:HOME.inspector,monitor:HOME.monitor},'patrol-return');else this.startPatrol();
    }else if(this.phase==='patrol-return'){this.phase='patrol-rest';this.wait=5;this.version++;}
    else if(this.phase==='patrol-rest'){this.wait-=dt;if(this.wait<=0){this.lap++;this.visited.clear();this.index=0;this.gatherPatrol();}}
    else if(this.phase==='task-recall')this.dispatch({operator:{x:-24.3,z:28.7},monitor:{x:-25.5,z:28.7}},'task-assemble');
    else if(this.phase==='task-assemble')this.dispatchPair(['operator','monitor'],{x:-29.4,z:17},'task-travel');
    else if(this.phase==='task-travel'){this.phase='task-onsite';this.version++;}
    else if(this.phase==='task-return'){if(this.index>=this.stops.length){this.index=0;this.lap++;this.visited.clear();}this.gatherPatrol();}
  }
  activity(role){
    if(role==='leader')return '值班室值守';
    if(this.phase==='blocked')return role==='operator'?'值班室待命':'暂停派岗 · '+this.error;
    if(this.phase.startsWith('task-')){
      if(this.phase==='task-recall'||this.phase==='task-return')return role==='operator'&&this.phase==='task-recall'?'值班室等待监护人':'沿通道返回值班室';
      if(this.phase==='task-assemble')return role==='inspector'?'巡视暂停 · 值班室待命':'值班室门口集合';
      if(role==='inspector')return '巡视暂停 · 值班室待命';
      return this.phase==='task-onsite'?(role==='monitor'?'停送电监护示意':'停送电操作示意'):'结伴前往停送电演示点';
    }
    if(role==='operator')return '值班室待命';
    if(this.phase==='patrol-gather')return '值班室门口集合 · 双人巡视';
    if(this.phase==='patrol-return')return '本轮示意结束 · 返回值班室';
    if(this.phase==='patrol-rest')return '值班室休整 · 等待下一轮示意';
    const s=this.stops[this.index];return (this.phase==='patrol-check'?'巡视驻留 · ':'结伴前往 · ')+(s?`${s.group} / ${s.label}`:'值班室');
  }
  status(){
    const current=this.stops[this.index],next=this.stops.slice(this.index+1).find(s=>s.group!==current?.group);
    const labels={'patrol-gather':'巡视人员集合','patrol-travel':'结伴巡视','patrol-check':'设备前驻留','patrol-return':'返回值班室','patrol-rest':'值班室休整','task-recall':'巡视暂停 · 召回集合','task-assemble':'停送电人员集合','task-travel':'停送电协同 · 前往现场','task-onsite':'停送电协同 · 现场示意','task-return':'返回值班室 · 待恢复巡视',blocked:'巡视待补岗',idle:'暂无巡视点'};
    return {phase:this.phase,label:labels[this.phase],current,next,lap:this.lap,visited:this.visited.size,total:this.stops.length,speed:this.speed,error:this.error,
      people:['inspector','monitor'].map(r=>this.agents.get(r)?.person).filter(Boolean),
      zones:this.layout.zones.filter(z=>z.id!=='office').map(z=>({id:z.id,name:z.name.replace(/^\d+\s*/,''),total:this.stops.filter(s=>s.zone===z.id).length,visited:this.stops.filter(s=>s.zone===z.id&&this.visited.has(s.id)).length}))};
  }
}
