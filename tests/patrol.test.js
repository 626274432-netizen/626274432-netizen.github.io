import test from 'node:test';
import assert from 'node:assert/strict';
import inventory from '../public/equipment.json' with {type:'json'};
import {buildLayout} from '../src/layout.js';
import {STAFF} from '../src/domain.js';
import {HOME,WalkingMap,PatrolSimulation,patrolStops} from '../src/patrol.js';

const layout=buildLayout(inventory),map=new WalkingMap(layout),crew=STAFF.slice(0,4),date='2026-10-23';
const create=people=>new PatrolSimulation(layout,people||crew,date,map);
const positions=s=>[...s.agents.values()].map(a=>({...a.position}));
function until(s,condition,limit=16000){for(let i=0;i<limit&&!condition();i++)s.tick(.1);assert.ok(condition(),'transition timed out: '+s.phase+' / '+s.error);}

test('patrol covers every source cabinet, every transformer and all four equipment zones',()=>{
  const stops=patrolStops(layout);
  assert.deepEqual(stops.filter(s=>s.kind==='cabinet').map(s=>s.id).sort(),inventory.cabinets.map(c=>c.id).sort());
  assert.deepEqual(stops.filter(s=>s.kind==='transformer').map(s=>s.id.slice(12)).sort(),inventory.transformers.map(t=>t.id).sort());
  assert.equal(new Set(stops.map(s=>s.group)).size,22);
  assert.deepEqual([...new Set(stops.map(s=>s.zone))].sort(),['crystal','high','lower','power']);
});

test('a complete two-person round walks clear aisles, stays together and returns to the duty room',()=>{
  const s=create(),covered=new Set();let version=-1,checks=0;
  until(s,()=>{
    if(s.version!==version){
      version=s.version;assert.notEqual(s.phase,'blocked',s.error);
      for(const a of s.agents.values())for(let i=1;i<a.path.length;i++)assert.ok(map.clear(a.path[i-1],a.path[i]),a.person.name+' walks through equipment/wall');
      if(s.phase==='patrol-check')covered.add(s.stops[s.index].id);
      if(s.phase==='patrol-rest'){
        for(const role of ['inspector','monitor'])assert.deepEqual(s.agents.get(role).position,HOME[role]);
      }
    }
    if(['patrol-travel','patrol-check'].includes(s.phase)){
      const a=s.agents.get('inspector').position,b=s.agents.get('monitor').position,d=Math.hypot(a.x-b.x,a.z-b.z);
      assert.ok(d>.55&&d<1.3,'patrol partners separated or overlapped: '+d);checks++;
    }
    assert.deepEqual(s.agents.get('leader').position,HOME.leader);
    assert.deepEqual(s.agents.get('operator').position,HOME.operator);
    return s.lap===2;
  });
  assert.equal(covered.size,176);assert.ok(checks>1000);assert.equal(s.visited.size,0);
});

test('switching recalls the patrol first, waits for assembly and resumes the unfinished route',()=>{
  const s=create();until(s,()=>s.visited.size>=12&&s.phase==='patrol-travel');
  const saved=s.index,visited=[...s.visited],before=positions(s);
  assert.ok(s.setTask(true));assert.deepEqual(positions(s),before,'request must not teleport staff');
  assert.equal(s.phase,'task-recall');
  until(s,()=>s.phase==='task-assemble');
  for(const role of ['inspector','monitor','operator'])assert.deepEqual(s.agents.get(role).position,HOME[role]);
  until(s,()=>s.phase==='task-onsite');
  assert.deepEqual(s.agents.get('inspector').position,HOME.inspector);
  assert.equal(s.index,saved);assert.deepEqual([...s.visited],visited);
  const onsite=positions(s);s.setTask(false);assert.deepEqual(positions(s),onsite);
  until(s,()=>s.phase==='patrol-travel');assert.equal(s.index,saved);
  assert.deepEqual(s.agents.get('operator').position,HOME.operator);
  until(s,()=>s.visited.size>visited.length);assert.ok(s.visited.has(s.stops[saved].id));
});

test('missing, expired or unauthorized partners cannot create a solo patrol',()=>{
  for(const people of [crew.filter(p=>p.role!=='monitor'),crew.map(p=>p.role==='monitor'?{...p,expires:'2026-10-22'}:p),crew.map(p=>p.role==='inspector'?{...p,authorized:['拉晶配电']}:p)]){
    const s=create(people),before=positions(s);for(let i=0;i<100;i++)s.tick(.1);
    assert.equal(s.phase,'blocked');assert.deepEqual(positions(s),before);assert.equal(s.visited.size,0);
  }
  const s=create(crew.map(p=>p.role==='operator'?{...p,expires:'2026-10-22'}:p));
  assert.equal(s.setTask(true),false);assert.ok(s.patrolEligible);
});

test('accelerated preview preserves coverage and cancelling a recall does not abandon the patrol',()=>{
  const s=create();s.speed=12;until(s,()=>s.visited.size>=5);
  s.setTask(true);s.tick(.1);const before=positions(s);s.setTask(false);assert.deepEqual(positions(s),before);
  until(s,()=>s.phase==='patrol-travel');const covered=new Set(s.visited);
  until(s,()=>{for(const id of s.visited)covered.add(id);return s.lap===2;},3000);
  assert.equal(covered.size,176);
});
