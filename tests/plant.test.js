import test from 'node:test';
import assert from 'node:assert/strict';
import inventory from '../public/equipment.json' with {type:'json'};
import {buildLayout} from '../src/layout.js';
import {snapshot,energyFor,sampleAt,scopeTransformers} from '../src/telemetry.js';

const layout=buildLayout(inventory),close=(a,b)=>assert.ok(Math.abs(a-b)<1e-6,String(a)+' != '+String(b));
test('one building contains all source cabinets, transformers and every switch record',()=>{
  assert.equal(layout.cabinets.length,158);assert.equal(layout.transformers.length,18);assert.equal(layout.switchCount,544);
  assert.deepEqual(layout.cabinets.map(c=>c.id).sort(),inventory.cabinets.map(c=>c.id).sort());
  assert.deepEqual(layout.cabinets.flatMap(c=>c.circuits.map(r=>r.id)).sort(),inventory.cabinets.flatMap(c=>c.circuits.map(r=>r.id)).sort());
});
test('cabinets fit their group compartments and never occupy another cabinet footprint',()=>{
  for(const c of layout.cabinets){const g=layout.groups.find(g=>g.id===c.group);assert.ok(Math.abs(c.x-g.x)+.46<g.w/2,c.id);assert.ok(Math.abs(c.z-g.z)+.41<g.d/2,c.id);assert.equal(c.zone,g.zone);}
  for(let i=0;i<layout.cabinets.length;i++)for(let j=i+1;j<layout.cabinets.length;j++){const a=layout.cabinets[i],b=layout.cabinets[j];assert.ok(Math.abs(a.x-b.x)>=.92||Math.abs(a.z-b.z)>=.82,a.id+' overlaps '+b.id);}
});
test('transformers stay within their group and do not intersect cabinet footprints',()=>{
  for(const t of layout.transformers){const g=layout.groups.find(g=>g.id===t.id);assert.ok(Math.abs(t.x-g.x)+1<g.w/2);assert.ok(Math.abs(t.z-g.z)+1<g.d/2);for(const c of layout.cabinets)assert.ok(Math.abs(c.x-t.x)>1.46||Math.abs(c.z-t.z)>1.41,c.id+' overlaps transformer '+t.id);}
});
test('all simulated energy and power reconcile across areas without downstream duplication',()=>{
  const a=snapshot(inventory,'2026-10-22','16:37'),c=snapshot(inventory,'2026-10-22','16:37','crystal'),p=snapshot(inventory,'2026-10-22','16:37','power');
  assert.equal(a.meters.length,18);assert.equal(c.meters.length,12);assert.equal(p.meters.length,6);
  assert.ok(c.meters.some(m=>m.id===c.temperatureId));assert.ok(p.meters.some(m=>m.id===p.temperatureId));
  close(a.todayKwh,c.todayKwh+p.todayKwh);close(a.powerKw,c.powerKw+p.powerKw);close(a.todayKwh,a.shares.reduce((n,s)=>n+s.kwh,0));
  close(a.todayKwh,a.meters.reduce((n,m)=>n+m.energyKwh,0));close(a.pf,a.powerKw/a.meters.reduce((n,m)=>n+m.apparentKva,0));
  assert.equal(scopeTransformers(inventory,'E10').length,0);assert.equal(scopeTransformers(inventory,'LOWER').length,0);
});
test('today bar and curve share the same cutoff, with no fabricated future measurements',()=>{
  const s=snapshot(inventory,'2026-10-22','10:07','35TD','35TD');
  assert.equal(s.loadSeries.at(-1).minute,607);assert.ok(s.loadSeries.every(p=>p.minute<=607));assert.equal(s.temperatures.at(-1).minute,607);
  close(s.loadSeries.at(-1).value,s.powerKw/1000);close(s.energyDays.at(-1).kwh,s.todayKwh);assert.ok(s.energyDays.at(-1).partial);
  const t=inventory.transformers.find(t=>t.id==='35TD');close(s.energyDays[5].kwh,energyFor(t,'2026-10-21',1440));
  const midnight=snapshot(inventory,'2026-10-23','00:00');assert.equal(midnight.todayKwh,0);assert.equal(midnight.loadSeries.length,1);assert.equal(midnight.energyDays.at(-1).kwh,0);
});
test('demo electric units, capacity, phase temperature and quality remain consistent',()=>{
  for(const t of inventory.transformers){const s=sampleAt(t,'2026-10-22',987);assert.equal(s.quality,'simulated');assert.ok(s.powerKw<=s.apparentKva&&s.apparentKva<t.capacity);close(s.powerKw,s.apparentKva*s.pf);close(s.currentA,s.apparentKva*1000/(Math.sqrt(3)*s.voltageV));assert.ok([s.temperatureA,s.temperatureB,s.temperatureC].every(x=>Number.isFinite(x)&&x>0));}
  const before=JSON.stringify(inventory);snapshot(inventory,'2026-10-22','23:59');assert.equal(JSON.stringify(inventory),before);
  assert.ok(inventory.cabinets.flatMap(c=>c.circuits).every(c=>c.switchState==='unknown'));
});
