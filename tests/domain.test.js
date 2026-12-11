import test from 'node:test';
import assert from 'node:assert/strict';
import inventory from '../public/equipment.json' with {type:'json'};
import {TEAMS,STAFF,shiftFor,addDays,rosterContext,shiftWindow,nextShift,certStatus,daysUntil,eligiblePair,canAssign,shanghaiParts} from '../src/domain.js';

test('all four teams cover exactly one early, middle, night and rest slot for every date',()=>{
  for(let d=-16;d<365;d++){
    const date=addDays('2026-10-22',d);
    assert.deepEqual(TEAMS.map(t=>shiftFor(t,date)).sort(),['early','middle','night','rest']);
    for(const t of TEAMS) assert.equal(shiftFor(t,date),shiftFor(t,addDays(date,8)));
  }
});
test('each team has four unique people in four distinct duty roles',()=>{
  assert.equal(STAFF.length,16);assert.equal(new Set(STAFF.map(p=>p.id)).size,16);
  for(const t of TEAMS)assert.deepEqual(STAFF.filter(p=>p.team===t.id).map(p=>p.role).sort(),['inspector','leader','monitor','operator']);
});
test('midnight belongs to preceding roster day; shifts hand over at 00, 08 and 16',()=>{
  const cases=[['2026-10-22','23:59','B','middle','2026-10-22'],['2026-10-23','00:00','C','night','2026-10-22'],['2026-10-23','07:59','C','night','2026-10-22'],['2026-10-23','08:00','A','early','2026-10-23'],['2026-10-23','15:59','A','early','2026-10-23'],['2026-10-23','16:00','B','middle','2026-10-23']];
  for(const [date,time,team,slot,rd] of cases){const c=rosterContext(date,time);assert.equal(c.team.id,team);assert.equal(c.slot,slot);assert.equal(c.rosterDate,rd);const w=shiftWindow(c.rosterDate,c.slot),now=Date.parse(date+'T'+time+':00+08:00');assert.ok(now>=Date.parse(w.start)&&now<Date.parse(w.end));}
});
test('next-shift simulation progresses without skipped or duplicate hours',()=>{
  let c=rosterContext('2026-10-22','08:00');
  for(let i=0;i<90;i++){const w=shiftWindow(c.rosterDate,c.slot),next=nextShift(c);const nc=rosterContext(next.date,next.time),nw=shiftWindow(nc.rosterDate,nc.slot);assert.equal(nw.start,w.end);assert.notEqual(nc.team.id,c.team.id);c=nc;}
});
test('each scheduled duty lasts eight hours and a team has at least sixteen hours between duties',()=>{
  for(const t of TEAMS){let prev=null;for(let d=-8;d<32;d++){const date=addDays('2026-10-22',d),w=shiftWindow(date,shiftFor(t,date));if(!w)continue;const start=Date.parse(w.start),end=Date.parse(w.end);assert.equal(end-start,8*3600000);if(prev!==null)assert.ok(start-prev>=16*3600000);prev=end;}}
});
test('certificate days use calendar dates, are valid through expiry day and block the following day',()=>{
  const p=STAFF.find(p=>p.id==='B4');assert.equal(daysUntil(p.expires,'2026-10-22'),7);assert.equal(certStatus(p,'2026-10-29').label,'今日到期');assert.ok(canAssign(p,'2026-10-29'));assert.equal(certStatus(p,'2026-10-30').label,'已过期 1 天');assert.equal(canAssign(p,'2026-10-30'),false);assert.equal(canAssign({...p,issued:'2026-10-25'},'2026-10-22'),false);assert.equal(daysUntil('2028-03-01','2028-02-28'),2);
});
test('clock conversion uses Beijing date at UTC midnight boundary',()=>{
  assert.deepEqual(shanghaiParts(new Date('2026-10-22T16:00:00Z')),{date:'2026-10-23',time:'00:00',seconds:'00',hour:0});
});
test('switching demonstration requires distinct, currently qualified on-duty operator and monitor',()=>{
  const c=rosterContext('2026-10-22','09:00');assert.ok(eligiblePair(c));
  const stale={...c,date:'2026-11-10'};assert.equal(eligiblePair(stale),false);
  const missing={...c,people:c.people.filter(p=>p.role!=='monitor')};assert.equal(eligiblePair(missing),false);
  const duplicate={...c,people:c.people.map(p=>p.role==='monitor'?{...p,id:'A3'}:p)};assert.equal(eligiblePair(duplicate),false);
  const unapproved={...c,people:c.people.map(p=>p.role==='monitor'?{...p,authorized:[]}:p)};assert.equal(eligiblePair(unapproved),false);
});
test('source inventory preserves cabinet counts, unique IDs and blank loads',()=>{
  assert.equal(inventory.cabinets.length,158);assert.equal(inventory.transformers.length,18);assert.equal(new Set(inventory.cabinets.map(c=>c.id)).size,158);
  const expected={'高压配电':23,'拉晶配电':74,'动力配电':57,'下级动力柜':4};
  for(const [category,count] of Object.entries(expected)){const groups=inventory.groups.filter(g=>g.category===category).map(g=>g.id);assert.equal(inventory.cabinets.filter(c=>groups.includes(c.group)).length,count);}
  const crystal=inventory.cabinets.filter(c=>inventory.groups.find(g=>g.id===c.group).category==='拉晶配电'&&c.kind==='出线柜').flatMap(c=>c.circuits);assert.equal(crystal.length,250);assert.equal(crystal.filter(c=>c.load===null).length,200);assert.equal(crystal.filter(c=>c.spare).length,6);
  const switches=inventory.cabinets.flatMap(c=>c.circuits);assert.equal(new Set(switches.map(c=>c.id)).size,switches.length);assert.ok(switches.every(c=>c.switchState==='unknown'));
});
test('ambiguous cabinet references remain unlinked while duplicate source switch numbers survive',()=>{
  const hlap=inventory.cabinets.find(c=>c.code==='HLAP1');assert.equal(hlap.circuits.filter(c=>c.number.startsWith('08 ')).length,2);
  const links=inventory.cabinets.flatMap(c=>c.circuits).filter(c=>c.linkedCabinet);assert.equal(links.length,2);assert.deepEqual(links.map(c=>c.linkedCabinet).sort(),['LOWER/1AD2','LOWER/BAP4']);
});
