import {addDays,dayNumber} from './domain.js';

export const DEMO_TEMPERATURE_LINE=85;
const hash=s=>[...s].reduce((h,c)=>(h*31+c.charCodeAt(0))>>>0,7);
const clamp=(v,a,b)=>Math.min(b,Math.max(a,v));
export function minuteOfDay(time){const [h,m]=time.split(':').map(Number);return h*60+m;}
// One deterministic simulated meter per transformer LV side. No downstream double counting.
export function sampleAt(transformer,date,minute,scenario={}){
  const seed=hash(transformer.id),phase=seed%53/8,day=dayNumber(date);
  const cycle=Math.sin((minute/1440)*Math.PI*2-1.3+phase*.08);
  const rhythm=Math.sin(minute/240+phase)*.025;
  const loadRatio=clamp(.46+(seed%18)*.012+cycle*.065+rhythm+Math.sin(day*.4+phase)*.018,.2,.9);
  const kva=transformer.capacity*loadRatio,pf=.94+.025*Math.sin(minute/410+phase);
  const powerKw=kva*pf;
  const voltageV=400+Math.sin(minute/190+phase)*3.4;
  const currentA=kva*1000/(Math.sqrt(3)*voltageV);
  const base=41+loadRatio*48+Math.sin(minute/270+phase)*2+(transformer.id==='D2TD'?12:0)+(scenario.hotTransformer===transformer.id?25:0);
  return {id:transformer.id,powerKw,apparentKva:kva,pf,loadPercent:loadRatio*100,voltageV,currentA,temperatureA:base+1.4,temperatureB:base-1.1,temperatureC:base+.5,quality:'simulated',source:'演示遥测'};
}
export function energyFor(transformer,date,untilMinute=1440){
  const end=clamp(untilMinute,0,1440);let kwh=0;
  for(let m=0;m<end;m+=15){const duration=Math.min(15,end-m);kwh+=sampleAt(transformer,date,m+duration/2).powerKw*duration/60;}
  return kwh;
}
export function scopeTransformers(inventory,scope='all'){
  if(scope==='all')return inventory.transformers;
  if(scope==='crystal'||scope==='power'){
    const category=scope==='crystal'?'拉晶配电':'动力配电';
    const ids=new Set(inventory.groups.filter(g=>g.category===category).map(g=>g.id));
    return inventory.transformers.filter(t=>ids.has(t.id));
  }
  return inventory.transformers.filter(t=>t.id===scope);
}
export function snapshot(inventory,date,time,scope='all',temperatureId='D2TD',scenario={}){
  const minute=minuteOfDay(time),transformers=scopeTransformers(inventory,scope);
  const meters=transformers.map(t=>({...sampleAt(t,date,minute,scenario),category:inventory.groups.find(g=>g.id===t.id).category,capacity:t.capacity,energyKwh:energyFor(t,date,minute)}));
  const powerKw=meters.reduce((n,m)=>n+m.powerKw,0),apparentKva=meters.reduce((n,m)=>n+m.apparentKva,0),capacity=transformers.reduce((n,t)=>n+t.capacity,0);
  const todayKwh=meters.reduce((n,m)=>n+m.energyKwh,0);
  const yesterdayKwh=transformers.reduce((n,t)=>n+energyFor(t,addDays(date,-1),minute),0);
  const intervals=Array.from({length:Math.floor(minute/15)+1},(_,i)=>i*15);if(intervals.at(-1)!==minute)intervals.push(minute);
  const loadSeries=intervals.map(m=>({minute:m,value:transformers.reduce((n,t)=>n+sampleAt(t,date,m).powerKw,0)/1000}));
  const temperatureTransformer=transformers.find(t=>t.id===temperatureId)||transformers[0]||inventory.transformers[0];
  const temperatures=temperatureTransformer?intervals.map(m=>{const s=sampleAt(temperatureTransformer,date,m,scenario);return {minute:m,a:s.temperatureA,b:s.temperatureB,c:s.temperatureC};}):[];
  const energyDays=Array.from({length:7},(_,i)=>{const d=addDays(date,i-6),isToday=i===6;return {date:d,partial:isToday,kwh:transformers.reduce((n,t)=>n+energyFor(t,d,isToday?minute:1440),0)};});
  const categories=inventory.format==='platform-v1'?[...new Set(meters.map(m=>m.category))]:['拉晶配电','动力配电'];
  const shares=categories.map(category=>({category,zone:inventory.zones?.find(z=>z.name===category)?.id,kwh:meters.filter(m=>m.category===category).reduce((n,m)=>n+m.energyKwh,0)}));
  const maxTemperature=meters.length?Math.max(...meters.flatMap(m=>[m.temperatureA,m.temperatureB,m.temperatureC])):null;
  return {date,time,minute,scope,meters,powerKw,todayKwh,yesterdayKwh,capacity,loadPercent:capacity?apparentKva/capacity*100:null,pf:apparentKva?powerKw/apparentKva:null,maxTemperature,loadSeries,temperatures,temperatureId:temperatureTransformer?.id||null,energyDays,shares,quality:'simulated'};
}
