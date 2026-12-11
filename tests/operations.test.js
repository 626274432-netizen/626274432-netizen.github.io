import test from 'node:test';
import assert from 'node:assert/strict';
import inventory from '../public/equipment.json' with {type:'json'};
import {buildLayout} from '../src/layout.js';
import {switchSlots,inspectorMarkup} from '../src/switches.js';
import {Rotation,buildNotices} from '../src/watchboard.js';
import {snapshot} from '../src/telemetry.js';

test('each physical switch has a unique source record and stays inside its own cabinet',()=>{
  const slots=buildLayout(inventory).cabinets.flatMap(c=>{
    const positions=switchSlots(c);assert.equal(positions.length,c.circuits.length);
    for(const p of positions){assert.ok(Math.abs(p.x-c.x)+p.w/2<.46);assert.ok(p.y-p.h/2>.3);assert.equal(p.cabinetId,c.id);assert.ok(c.circuits.some(r=>r.id===p.id));}
    for(let i=0;i<positions.length;i++)for(let j=i+1;j<positions.length;j++){const a=positions[i],b=positions[j];assert.ok(Math.abs(a.x-b.x)>=(a.w+b.w)/2||Math.abs(a.y-b.y)>=(a.h+b.h)/2,c.id+' overlapping switches');}
    return positions;
  });
  assert.equal(slots.length,544);assert.equal(new Set(slots.map(s=>s.id)).size,544);
});
test('duplicate switch numbers preserve independent sources and the correct load',()=>{
  const c=inventory.cabinets.find(c=>c.id==='LOWER/HLAP1');
  const first=inspectorMarkup(c,'LOWER/HLAP1/r9'),second=inspectorMarkup(c,'LOWER/HLAP1/r10');
  assert.match(first,/动力柜!L9/);assert.match(first,/#8空压机冷却塔水泵/);assert.match(first,/5.5 kW/);
  assert.match(second,/动力柜!L10/);assert.match(second,/#7备用/);
  assert.equal((first.match(/data-switch=/g)||[]).length,10);
});
test('rotation visits every transformer and cabinet exactly once before looping',()=>{
  const r=new Rotation(inventory);
  for(const mode of ['transformers','cabinets']){r.setMode(mode);const seen=[];for(let i=0;i<r.ids.length;i++){seen.push(r.current);r.step(1,false);}assert.equal(new Set(seen).size,r.ids.length);assert.equal(r.current,r.ids[0]);assert.deepEqual([...seen].sort(),[...r.ids].sort());}
});
test('rotation pauses for inspection and manual selection without jumping on resume',()=>{
  const r=new Rotation(inventory);assert.equal(r.tick(1000),false);assert.equal(r.tick(20000,true),false);assert.equal(r.current,'35TD');assert.equal(r.tick(1000),true);assert.equal(r.current,'36TD');
  r.step(1);const selected=r.current;assert.equal(r.playing,false);r.tick(60000);assert.equal(r.current,selected);
  r.playing=true;assert.equal(r.tick(1000),false);r.select('cabinets','LOWER/HLAP1');assert.equal(r.current,'LOWER/HLAP1');assert.equal(r.playing,false);
});
test('anomaly, total maximum, selected meter and temperature curve use the same simulated reading',()=>{
  const before=JSON.stringify(inventory),base=snapshot(inventory,'2026-10-22','22:00'),scenario={hotTransformer:'D2TD'};
  const all=snapshot(inventory,'2026-10-22','22:00','all','D2TD',scenario),one=snapshot(inventory,'2026-10-22','22:00','D2TD','D2TD',scenario);
  const m=one.meters[0];assert.equal(all.maxTemperature,m.temperatureA);assert.equal(one.temperatures.at(-1).a,m.temperatureA);
  assert.equal(all.todayKwh,base.todayKwh);assert.equal(all.powerKw,base.powerKw);
  assert.equal(all.meters.find(m=>m.id==='35TD').temperatureA,base.meters.find(m=>m.id==='35TD').temperatureA);
  const notice=buildNotices(inventory,all,[],'2026-10-22',true)[0];assert.equal(notice.group,'D2TD');assert.equal(notice.priority,1);assert.match(notice.type,/演示/);
  assert.equal(JSON.stringify(inventory),before);assert.equal(snapshot(inventory,'2026-10-22','22:00').maxTemperature,base.maxTemperature);
});
test('offline mode cannot report a simulated temperature alarm or treat missing loads as a fault',()=>{
  const s=snapshot(inventory,'2026-10-22','22:00','all','D2TD',{hotTransformer:'D2TD'}),n=buildNotices(inventory,s,[],'2026-10-22',false);
  assert.ok(n.every(n=>n.priority!==1));assert.equal(n.find(n=>n.id==='empty-load').type,'台账待完善');
});
