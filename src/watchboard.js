import {escapeHtml as esc,certStatus} from './domain.js';
import {fmt} from './charts.js';
import {DEMO_TEMPERATURE_LINE} from './telemetry.js';
import {loadLabel,shortNumber} from './switches.js';

export class Rotation {
  constructor(inventory){this.groups={transformers:inventory.transformers.map(t=>t.id),cabinets:inventory.cabinets.map(c=>c.id)};this.mode='transformers';this.index=0;this.playing=true;this.elapsed=0;this.period=2000;}
  get ids(){return this.groups[this.mode];}
  get current(){return this.ids[this.index];}
  setMode(mode){if(!this.groups[mode])return;this.mode=mode;this.index=0;this.elapsed=0;}
  step(direction,manual=true){this.index=(this.index+direction+this.ids.length)%this.ids.length;this.elapsed=0;if(manual)this.playing=false;}
  select(mode,id){this.setMode(mode);this.index=Math.max(0,this.ids.indexOf(id));this.playing=false;}
  tick(ms,held=false){if(!this.playing||held)return false;this.elapsed+=ms;if(this.elapsed>=this.period){this.step(1,false);return true;}return false;}
}
export function watchboardMarkup(){
  return '<section id="watchboard" class="watchboard"><article class="rotation-card"><div class="rotation-header"><div><b>设备运行轮播</b><small>总指标固定统计全室 · 轮播不移动沙盘</small></div><div class="rotation-modes"><button data-rotation-mode="transformers" class="active">变压器 18</button><button data-rotation-mode="cabinets">柜体 158</button></div></div><div id="rotation-body"></div><div class="rotation-controls"><span id="rotation-status"></span><div><button data-rotation="previous" aria-label="上一个轮播设备">←</button><button data-rotation="toggle">暂停轮播</button><button data-rotation="next" aria-label="下一个轮播设备">→</button><select id="rotation-select" aria-label="选择轮播设备"></select><span id="rotation-index"></span></div></div><div class="rotation-progress"><i id="rotation-progress"></i></div></article><aside id="exception-box" class="exception-box" aria-label="重点异常与待处理信息"><div class="exception-header"><div><span>!</span><b>重点异常 / 待处理</b></div><button id="demo-fault" title="模拟 D2TD 绕组升温，验证异常展示">演示温度异常</button></div><div class="alarm-coverage">实时告警未知 · 电表 / 温控器尚未接入</div><div id="exception-list" class="notice-viewport"></div><div id="exception-scroll-controls" class="exception-footer notice-scroll-controls"></div></aside></section>';
}
function miniCurve(points,keys,unit,colors){
  const vals=points.flatMap(p=>keys.map(k=>p[k])),lo=Math.min(...vals)*.9,hi=Math.max(...vals)*1.06,range=Math.max(1,hi-lo);
  const paths=keys.map((k,i)=>'<path d="'+points.map((p,j)=>(j?'L':'M')+(8+p.minute/1440*244).toFixed(1)+' '+(61-(p[k]-lo)/range*48).toFixed(1)).join(' ')+'" stroke="'+colors[i]+'" fill="none" stroke-width="2"/>').join('');
  return '<svg viewBox="0 0 265 86" role="img" aria-label="'+esc(unit+' 演示趋势')+'"><path d="M8 64H252" stroke="#dce7df"/><text x="8" y="10">'+unit+'</text>'+paths+'<text x="8" y="82">00:00</text><text x="226" y="82">24:00</text></svg>';
}
export function rotationBody(rotation,inventory,s,enabled){
  if(rotation.mode==='transformers'){
    const t=inventory.transformers.find(t=>t.id===rotation.current),m=s.meters[0];
    const metrics=[['今日电能',m.energyKwh/1000,'MWh'],['有功负荷',m.powerKw/1000,'MW'],['负载率',m.loadPercent,'%'],['最高绕温',Math.max(m.temperatureA,m.temperatureB,m.temperatureC),'°C']];
    return '<div class="rotating-transformer"><div class="rotation-summary"><div class="rotation-device-heading"><div><small>'+esc(m.category)+' / 变压器</small><h2>'+esc(t.id)+'</h2></div><button data-rotation-locate="'+esc(t.id)+'">三维定位 ↗</button></div><div class="rotating-metrics">'+metrics.map(([label,v,u])=>'<div><span>'+label+'</span><b>'+(enabled?fmt(v,u==='MW'||u==='MWh'?2:1):'—')+'<small>'+u+'</small></b></div>').join('')+'</div><p class="rotation-source">'+(enabled?'演示遥测':'未接入 · 测量值未知')+' · '+t.capacity+' kVA · '+s.time+'</p></div><div class="rotation-curves">'+(enabled?'<div><b>有功负荷</b>'+miniCurve(s.loadSeries,['value'],'MW',['#347e77'])+'</div><div><b>绕组温度 <small>A / B / C 相</small></b>'+miniCurve(s.temperatures,['a','b','c'],'°C',['#bc6b54','#ad9551','#548da4'])+'</div>':'<div class="rotation-offline">等待电表与温控器接入<br><small>不以 0 替代未知读数</small></div>')+'</div></div>';
  }
  const c=inventory.cabinets.find(c=>c.id===rotation.current);
  return '<div class="rotating-cabinet"><div class="rotation-device-heading"><div><small>'+esc(c.group+' / '+c.kind)+'</small><h2>'+esc(c.code)+'</h2></div><button data-inspect="'+esc(c.id)+'">展开柜内全部开关 ↗</button></div><p class="cabinet-rotation-note">'+c.circuits.length+' 个开关 · '+c.circuits.filter(r=>r.load&&!r.spare).length+' 条已录负载 · 合分位待确认 <span>点击编号查看原表记录</span></p><div class="rotation-switches">'+c.circuits.map(r=>'<button data-switch="'+esc(r.id)+'" data-owner="'+esc(c.id)+'" title="'+esc(r.number+' / '+loadLabel(r)+' / '+r.source)+'"><b>'+esc(shortNumber(r))+'</b><span>'+esc(loadLabel(r))+'</span></button>').join('')+'</div><p class="rotation-source">台账来源：'+esc(c.source)+' · 无独立计量时不推算柜内电耗</p></div>';
}
export function buildNotices(inventory,s,people,date,enabled){
  const notices=[];
  if(enabled)for(const m of s.meters){const temp=Math.max(m.temperatureA,m.temperatureB,m.temperatureC);if(temp>=DEMO_TEMPERATURE_LINE)notices.push({id:'temperature/'+m.id,priority:1,type:'演示温度异常',title:m.id+' 绕组温度 '+fmt(temp,1)+'°C',detail:'达到演示参考线 '+DEMO_TEMPERATURE_LINE+'°C · 非现场告警',group:m.id});}
  for(const p of people){const cert=certStatus(p,date);if(!cert.valid||cert.days<=30)notices.push({id:'cert/'+p.id,priority:cert.valid?3:2,type:'演示人员资格',title:p.name+' · '+cert.label,detail:p.roleName+' · '+p.expires+' 到期',person:p.id});}
  const missing=inventory.cabinets.flatMap(c=>c.circuits.filter(r=>!r.load&&!r.spare).map(r=>({c,r})));
  if(missing.length)notices.push({id:'empty-load',priority:4,type:'台账待完善',title:missing.length+' 条设备 / 负载记录为空',detail:'原表空值保留 · 不据此判定故障或备用',cabinet:missing[0].c.id});
  return notices.sort((a,b)=>a.priority-b.priority||a.id.localeCompare(b.id));
}
export function noticesMarkup(notices){
  return notices.map(n=>'<button class="exception-item priority-'+n.priority+'" '+(n.group?'data-alarm-group="'+esc(n.group)+'"':n.person?'data-person="'+esc(n.person)+'"':'data-inspect="'+esc(n.cabinet)+'"')+'><span>'+n.type+'</span><strong>'+esc(n.title)+' ↗</strong><small>'+esc(n.detail)+'</small></button>').join('')||'<p class="exception-empty">当前演示数据无越限项<br>实时告警仍需接入后确认</p>';
}
