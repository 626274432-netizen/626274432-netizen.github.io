import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs/promises';
import {readWorkbook,validateTables,mergeWorkbook,preflightZip} from '../src/platform-import.js';
import {exampleTables} from '../scripts/template-example.mjs';
import {toInventory,buildWorkspaceLayout,workspaceRoster,certificateNotice} from '../src/workspace-data.js';
import {snapshot} from '../src/telemetry.js';
import {SCHEMA,emptyTables} from '../src/platform-schema.js';

test('downloadable example round-trips through the actual XLSX reader, preserving text identifiers and dates',async()=>{
  const parsed=await readWorkbook(await fs.readFile(new URL('../public/templates/example.xlsx',import.meta.url)),'example.xlsx');
  const result=validateTables(parsed.tables,parsed.issues);assert.equal(result.valid,true,JSON.stringify(result.issues));
  assert.equal(result.tables.cabinets.length,3);assert.equal(result.tables.switches.length,4);assert.equal(result.tables.people.length,16);assert.equal(result.tables.roster.length,32);
  assert.equal(result.tables.switches[1].number,'01');assert.equal(result.tables.certificates[0].issued,'2025-01-01');assert.equal(result.tables.switches[3].loadId,null);
  assert.equal(toInventory(result.tables).cabinets[0].circuits[0].load,'1号变压器');
});
test('each downloadable blank template exposes exactly its supported sheets without importing example rows',async()=>{
  for(const kind of ['equipment','people','roster','certificates','points']){
    const parsed=await readWorkbook(await fs.readFile(new URL('../public/templates/'+kind+'.xlsx',import.meta.url)));
    assert.deepEqual(parsed.present,Object.keys(SCHEMA).filter(k=>SCHEMA[k].kind===kind));assert.deepEqual(parsed.issues,[]);assert.ok(parsed.present.every(k=>!parsed.tables[k].length));
  }
});
test('duplicate IDs, missing parents, a spare bound to a load and malformed numeric units cannot apply',()=>{
  const t=exampleTables();t.switches.push({...t.switches[1]});t.switches[1].cabinetId='missing';t.switches[1].spare='是';t.loads[0].power='30kW';
  const r=validateTables(t);assert.equal(r.valid,false);for(const text of ['编号重复','找不到引用','备用开关','有效数值'])assert.ok(r.issues.some(i=>i.message.includes(text)));
});
test('cycles in explicit supply references are rejected; unknown supply remains blank',()=>{
  const t=exampleTables();t.transformers[0].upstreamId='S-LV-01';assert.ok(validateTables(t).issues.some(i=>i.message.includes('循环')));
  t.transformers[0].upstreamId=null;const r=validateTables(t);assert.equal(r.valid,true);assert.equal(r.tables.transformers[0].upstreamId,null);
});
test('invalid dates and duplicate shifts block application; certificate expiry and review are distinct',()=>{
  const t=exampleTables();t.certificates[0].expires='2026-02-30';t.roster[0].shift='中班';assert.equal(validateTables(t).valid,false);
  assert.equal(certificateNotice({issued:'2025-01-01',expires:'2026-10-22'},'2026-10-22').days,0);
  assert.equal(certificateNotice({issued:'2025-01-01',expires:'2027-01-01',review:'2026-10-21'},'2026-10-22').valid,false);
});
test('optional sheet replacement preserves other sheets and dangling personnel references are rejected',()=>{
  const t=validateTables(exampleTables()).tables,r=mergeWorkbook(t,{present:['points'],tables:{points:[]},issues:[]});assert.equal(r.valid,true);assert.equal(r.tables.cabinets.length,3);assert.equal(r.tables.points.length,0);assert.equal(t.points.length,2);
  assert.equal(mergeWorkbook(t,{present:['people'],tables:{people:[]},issues:[]}).valid,false);
});
test('one cabinet with no transformer, switches, people or telemetry still produces a valid scene inventory',()=>{
  const t=emptyTables();t.zones=[{id:'Z',name:'测试区',level:'低压'}];t.cabinets=[{id:'C',code:'空柜',zoneId:'Z',kind:'其他柜'}];const r=validateTables(t);assert.equal(r.valid,true);
  const inv=toInventory(r.tables),layout=buildWorkspaceLayout(inv);assert.equal(layout.cabinets.length,1);assert.equal(layout.switchCount,0);assert.equal(layout.transformers.length,0);assert.equal(layout.cabinets[0].circuits.length,0);
  const s=snapshot(inv,'2026-10-22','12:00');assert.equal(s.temperatureId,null);assert.deepEqual(s.temperatures,[]);assert.equal(s.maxTemperature,null);
});
test('generic layouts expand without dropping cabinets or overlapping footprints',()=>{
  const t=exampleTables();for(let i=0;i<90;i++)t.cabinets.push({id:'CX-'+i,code:'AA-'+i,zoneId:'Z-LV',transformerId:'T-01',kind:'出线柜'});
  const layout=buildWorkspaceLayout(toInventory(validateTables(t).tables));assert.equal(layout.cabinets.length,93);
  for(let i=0;i<layout.cabinets.length;i++){const c=layout.cabinets[i],g=layout.groups.find(g=>g.id===c.group);assert.ok(Math.abs(c.x-g.x)+.46<=g.w/2);assert.ok(Math.abs(c.z-g.z)+.41<=g.d/2);for(const d of layout.cabinets.slice(i+1))assert.ok(Math.abs(c.x-d.x)>.92||Math.abs(c.z-d.z)>.82);}
});
test('roster uses the prior roster day at midnight; unspecified dates never fabricate an on-duty team',()=>{
  const t=validateTables(exampleTables()).tables;const c=workspaceRoster(t,'2026-10-23','01:00');assert.equal(c.rosterDate,'2026-10-22');assert.equal(c.team,'丙班');assert.equal(c.people.length,4);
  assert.equal(workspaceRoster(t,'2026-11-10','10:00').team,'未排班');assert.equal(workspaceRoster(t,'2026-11-10','10:00').people.length,0);
});
test('point units, targets and duplicate measurements are validated before mapping',()=>{
  const t=exampleTables();t.points[0].unit='V';t.points[1].targetId='missing';t.points.push({...t.points[0],id:'PT-03'});const r=validateTables(t);assert.equal(r.valid,false);assert.ok(r.issues.some(i=>i.message.includes('标准单位')));assert.ok(r.issues.some(i=>i.message.includes('测量项重复')));
});
test('malformed and oversized workbooks fail before XML processing',()=>{
  assert.throws(()=>preflightZip(new Uint8Array(100)),/有效/);assert.throws(()=>preflightZip(new Uint8Array(6*1024*1024)),/5 MB/);
});
