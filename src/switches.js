import {escapeHtml as esc} from './domain.js';

export const loadLabel=r=>r.load||(r.spare?'备用':'设备 / 负载为空');
export const shortNumber=r=>/^\d+/.exec(r.number)?.[0]||r.number;
export function switchSlots(c){
  const h=c.zone==='high'||c.kind==='高压柜'?2.7:2.25;
  const cols=c.circuits.length>8?2:1,rows=Math.ceil(c.circuits.length/cols);
  const pitch=rows>1?Math.min(.25,1.25/(rows-1)):0;
  return c.circuits.map((r,i)=>({id:r.id,cabinetId:c.id,record:r,x:c.x+(cols===2?(i%2===0?-.2:.2):0),y:rows===1?1.4:h-.55-Math.floor(i/cols)*pitch,z:c.z+.51,w:cols===2?.32:.65,h:rows===1?.38:Math.min(.18,pitch*.75),d:.085}));
}
export function switchButtons(c,selected=null,compact=false){
  return c.circuits.map(r=>'<button class="switch-record '+(r.id===selected?'selected ':'')+(r.spare?'spare':'')+'" data-switch="'+esc(r.id)+'" data-owner="'+esc(c.id)+'" aria-label="'+esc(c.code+' / '+r.number+' / '+loadLabel(r))+'"><span class="breaker-shape"><i></i><b>'+esc(shortNumber(r))+'</b></span><span class="switch-caption"><strong>'+esc(compact?shortNumber(r):r.number)+'</strong><span>'+esc(loadLabel(r))+'</span>'+(!compact?'<small>'+esc(r.source)+'</small>':'')+'</span><span class="state-unknown" title="合分位未知">?</span></button>').join('');
}
export function cabinetDetail(c){
  return '<div class="detail-top"><span>柜内开关 · Excel 对应</span><button class="text-button" data-locate="'+esc(c.group)+'">返回分组</button></div><h2>'+esc(c.code)+'</h2><p class="muted small">'+esc(c.group+' / '+c.kind)+' · '+c.circuits.length+' 个开关记录</p><button class="open-cabinet" data-inspect="'+esc(c.id)+'">展开全部开关与负载 ↗</button><div class="cabinet-mini-panel">'+switchButtons(c,null,true)+'</div><p class="detail-tip">每个绿色开关可单独点击。编号及负载来自原表，? 表示合分位未知。</p><div class="source-note">柜体来源：'+esc(c.source)+'</div>';
}
const value=(v,unit='')=>v===null||v===undefined?'未录入':esc(String(v))+(unit?' '+unit:'');
export function inspectorMarkup(c,recordId){
  const r=c.circuits.find(r=>r.id===recordId)||c.circuits[0];
  const body=r?'<div class="switch-dossier"><p class="eyebrow">SELECTED SWITCH / SOURCE RECORD</p><h3>'+esc(r.number)+'</h3><h4>'+esc(loadLabel(r))+'</h4><span class="unknown-state">合分位未知 · 待现场确认</span><dl><div><dt>所属柜体</dt><dd>'+esc(c.group+' / '+c.code)+'</dd></div><div><dt>原表开关编号 / 标识</dt><dd>'+esc(r.number)+'</dd></div><div><dt>开关额定标识</dt><dd>'+value(r.rating)+'</dd></div><div><dt>设备功率</dt><dd>'+value(r.power,'kW')+'</dd></div><div><dt>额定电压</dt><dd>'+value(r.voltage,'V')+'</dd></div><div><dt>额定电流</dt><dd>'+value(r.current,'A')+'</dd></div><div><dt>关联柜</dt><dd>'+(r.linkedCabinet?'<button class="text-button" data-linked-cabinet="'+esc(r.linkedCabinet)+'">'+esc(r.linkedCabinet)+' ↗</button>':'未确认')+'</dd></div><div><dt>Excel 来源</dt><dd class="source-cell">'+esc(r.source)+'</dd></div></dl><p class="record-key">独立记录 ID<br>'+esc(r.id)+'</p><p class="detail-tip">只列出原表已有参数；空项保持为空。开关布置按台账顺序示意，不代表实物安装位置。</p></div>':'<p>此柜尚无开关明细。</p>';
  return '<div class="dialog-head"><div><p class="eyebrow">CABINET / SWITCH INVENTORY</p><h2>'+esc(c.code)+' <small>'+c.circuits.length+' 个开关</small></h2><p>'+esc(c.group+' · '+c.kind)+' · 点击绿色开关查看对应记录</p></div><button class="close-inspector" data-close aria-label="关闭开关面板">×</button></div><div class="inspector-layout"><div class="cabinet-front"><div class="cabinet-nameplate"><b>'+esc(c.code)+'</b><span>'+esc(c.kind)+' · 蓝色柜体 / 绿色开关</span></div><div class="cabinet-switch-grid '+(c.circuits.length>8?'two-columns':'')+'">'+switchButtons(c,r?.id)+'</div><div class="cabinet-vent"></div></div>'+body+'</div>';
}
