import {escapeHtml as esc} from './domain.js';
import {DEMO_TEMPERATURE_LINE} from './telemetry.js';
export const fmt=(value,digits=1)=>Number(value).toLocaleString('zh-CN',{minimumFractionDigits:digits,maximumFractionDigits:digits});
const timeLabel=m=>String(Math.floor(m/60)).padStart(2,'0')+':'+String(m%60).padStart(2,'0');
const header=(title,sub,extra='')=>'<div class="chart-head"><div><h3>'+title+'</h3><p>'+sub+'</p></div>'+extra+'</div>';

function lineChart(data,series,unit,maxY,minY=0,threshold=null,id='line'){
  const W=600,H=210,left=46,right=16,top=20,bottom=31,pw=W-left-right,ph=H-top-bottom;
  const x=m=>left+m/1440*pw,y=v=>top+(maxY-v)/(maxY-minY)*ph;
  let s='<svg class="chart-svg" viewBox="0 0 '+W+' '+H+'" role="img" aria-label="'+esc(unit+' 时间趋势，数据截至 '+timeLabel(data.at(-1)?.minute||0))+'"><defs><linearGradient id="'+id+'" x1="0" x2="0" y1="0" y2="1"><stop offset="0" stop-color="'+series[0].color+'" stop-opacity=".17"/><stop offset="1" stop-color="'+series[0].color+'" stop-opacity=".015"/></linearGradient></defs>';
  for(let i=0;i<5;i++){const v=minY+(maxY-minY)*i/4,yy=y(v);s+='<line class="chart-grid" x1="'+left+'" y1="'+yy+'" x2="'+(W-right)+'" y2="'+yy+'"/><text class="chart-axis" x="'+(left-9)+'" y="'+(yy+3)+'" text-anchor="end">'+fmt(v,maxY>100?0:1)+'</text>';}
  for(const m of [0,360,720,1080,1440])s+='<text class="chart-axis" x="'+x(m)+'" y="'+(H-7)+'" text-anchor="middle">'+timeLabel(m)+'</text>';
  const end=data.at(-1)?.minute||0;
  if(end<1400)s+='<rect x="'+x(end)+'" y="'+top+'" width="'+(x(1440)-x(end))+'" height="'+ph+'" fill="#889a9a" opacity=".035"/>';
  if(threshold!==null){s+='<line x1="'+left+'" x2="'+(W-right)+'" y1="'+y(threshold)+'" y2="'+y(threshold)+'" stroke="#c8a06c" stroke-dasharray="5 4"/><text x="'+(W-right-2)+'" y="'+(y(threshold)-6)+'" class="chart-threshold" text-anchor="end">演示参考线 '+threshold+'°C</text>';}
  for(const line of series){
    const path=data.map((d,i)=>(i?'L':'M')+x(d.minute).toFixed(2)+' '+y(d[line.key]).toFixed(2)).join(' ');
    if(series.length===1&&data.length>1)s+='<path d="'+path+' L '+x(end)+' '+y(minY)+' L '+left+' '+y(minY)+' Z" fill="url(#'+id+')"/>';
    s+='<path d="'+path+'" fill="none" stroke="'+line.color+'" stroke-width="2.3" stroke-linecap="round" stroke-linejoin="round"/>';
    data.filter((d,i)=>d.minute%60===0||i===data.length-1).forEach(d=>{s+='<circle tabindex="0" class="chart-point" cx="'+x(d.minute)+'" cy="'+y(d[line.key])+'" r="4" fill="'+line.color+'" fill-opacity=".04" stroke="'+line.color+'" stroke-opacity=".12"><title>'+timeLabel(d.minute)+' · '+line.name+' '+fmt(d[line.key],2)+' '+unit+'</title></circle>';});
  }
  return s+'</svg>';
}
function energyBars(days,id){
  const max=Math.ceil(Math.max(...days.map(d=>d.kwh/1000),1)/50)*50,W=600,H=210,left=46,top=20,ph=159,step=77;
  let s='<svg class="chart-svg" viewBox="0 0 '+W+' '+H+'" role="img" aria-label="近七天电能柱状图，单位 MWh，今日为累计值">';
  for(let i=0;i<=4;i++){const v=max*i/4,y=top+ph-ph*i/4;s+='<line class="chart-grid" x1="'+left+'" x2="584" y1="'+y+'" y2="'+y+'"/><text class="chart-axis" x="35" y="'+(y+3)+'" text-anchor="end">'+fmt(v,0)+'</text>';}
  days.forEach((d,i)=>{const value=d.kwh/1000,h=value/max*ph,x=left+i*step+19; s+='<rect tabindex="0" class="bar-column" x="'+x+'" y="'+(top+ph-h)+'" width="35" height="'+Math.max(0,h)+'" rx="3" fill="'+(d.partial?'#b5cfc5':'#7aa69b')+'" '+(d.partial?'stroke="#468578" stroke-dasharray="3 3"':'')+'><title>'+d.date+' '+(d.partial?'今日累计':'完整自然日')+' '+fmt(value,2)+' MWh</title></rect><text class="chart-axis" x="'+(x+17)+'" y="203" text-anchor="middle">'+(d.partial?'今日':d.date.slice(5).replace('-','/'))+'</text>';});
  return s+'</svg>';
}
function donut(shares,total){
  const colors=['#4c8b91','#b5a077','#8d7fa8','#7a9c64','#ad776c'],r=65,circ=2*Math.PI*r;let offset=0;
  let svg='<svg class="donut-svg" viewBox="0 0 200 200" role="img" aria-label="今日区域电耗占比"><circle cx="100" cy="100" r="'+r+'" fill="none" stroke="#edf1ee" stroke-width="20"/>';
  shares.forEach((s,i)=>{const part=total?s.kwh/total:0;svg+='<circle tabindex="0" cx="100" cy="100" r="'+r+'" fill="none" stroke="'+colors[i%colors.length]+'" stroke-width="20" stroke-dasharray="'+part*circ+' '+circ+'" stroke-dashoffset="'+(-offset*circ)+'" transform="rotate(-90 100 100)"><title>'+esc(s.category)+' '+fmt(s.kwh/1000,2)+' MWh / '+fmt(part*100,1)+'%</title></circle>';offset+=part;});
  svg+='<text class="donut-label" x="100" y="91" text-anchor="middle">今日累计 / MWh</text><text class="donut-value" x="100" y="120" text-anchor="middle">'+fmt(total/1000,1)+'</text></svg>';
  return '<div class="donut-layout">'+svg+'<div class="donut-legend">'+shares.map((s,i)=>'<button data-zone="'+esc(s.zone||(i?'power':'crystal'))+'" title="定位到'+esc(s.category)+'"><i style="background:'+colors[i%colors.length]+'"></i><span>'+esc(s.category)+'<b>'+fmt(s.kwh/1000,2)+' <small>MWh</small></b></span><strong>'+(total?fmt(s.kwh/total*100,1)+'%':'—')+'</strong></button>').join('')+'</div></div>';
}
export function gauge(value,label,unit,max=100){
  const v=Math.max(0,Math.min(max,value)),r=38,circ=2*Math.PI*r,arc=circ*.75;
  return '<div class="gauge"><svg viewBox="0 0 110 105" role="img" aria-label="'+esc(label+' '+fmt(value,unit==='%'?1:3)+unit)+'"><circle cx="55" cy="51" r="'+r+'" fill="none" stroke="#e9eeea" stroke-width="7" stroke-dasharray="'+arc+' '+circ+'" transform="rotate(135 55 51)" stroke-linecap="round"/><circle cx="55" cy="51" r="'+r+'" fill="none" stroke="#548d80" stroke-width="7" stroke-dasharray="'+arc*v/max+' '+circ+'" transform="rotate(135 55 51)" stroke-linecap="round"/><text x="55" y="53" text-anchor="middle" class="gauge-value">'+fmt(value,unit==='%'?1:3)+'</text><text x="55" y="70" text-anchor="middle" class="gauge-unit">'+unit+'</text><text x="55" y="100" text-anchor="middle" class="gauge-caption">'+label+'</text></svg></div>';
}
export function dashboardHTML(s,inventory,prefix='main',enabled=true){
  if(!enabled)return '<div class="telemetry-empty"><span>采集尚未接入</span><h3>等待电表与温控器数据</h3><p>电能、功率、负载率和温度均显示为未知，不用 0 替代缺失值。</p></div>';
  const powerMax=Math.max(5,Math.ceil(Math.max(...s.loadSeries.map(d=>d.value))/5)*5);
  return '<div class="charts-grid">'+
    '<article class="card chart-card">'+header('24 小时有功负荷','MW · '+s.date+' · 截至 '+s.time,'<span class="chart-tag">折线 / 演示</span>')+lineChart(s.loadSeries,[{key:'value',name:'有功负荷',color:'#3c8b81'}],'MW',powerMax,0,null,prefix+'-load')+'<p class="chart-foot">未来时段留空。悬停数据点可查看数值。</p></article>'+
    '<article class="card chart-card">'+header('变压器绕组温度','°C · 三相温度 / 演示','<select data-temperature-select aria-label="选择温度曲线变压器">'+inventory.transformers.filter(t=>s.meters.some(m=>m.id===t.id)).map(t=>'<option value="'+esc(t.id)+'" '+(t.id===s.temperatureId?'selected':'')+'>'+esc(t.id)+'</option>').join('')+'</select>')+'<div class="series-legend"><span><i style="background:#bd795f"></i>A 相</span><span><i style="background:#b5a16a"></i>B 相</span><span><i style="background:#6f91ac"></i>C 相</span></div>'+lineChart(s.temperatures,[{key:'a',name:'A 相绕组',color:'#bd795f'},{key:'b',name:'B 相绕组',color:'#b5a16a'},{key:'c',name:'C 相绕组',color:'#6f91ac'}],'°C',Math.max(110,Math.ceil(Math.max(...s.temperatures.flatMap(p=>[p.a,p.b,p.c]))/10)*10+10),20,DEMO_TEMPERATURE_LINE,prefix+'-temperature')+'<p class="chart-foot">参考线仅用于演示，现场阈值须依据设备铭牌与保护整定。</p></article>'+
    '<article class="card chart-card">'+header('近 7 天用电量','MWh · 以自然日累计','<span class="chart-tag">柱状 / 演示</span>')+energyBars(s.energyDays,prefix)+'<p class="chart-foot">今日柱为截至 '+s.time+' 的累计值，其余为完整自然日。</p></article>'+
    '<article class="card chart-card">'+header('今日区域电耗占比','变压器低压侧统计 · 排除上下级重复计量','<span class="chart-tag">环形 / 演示</span>')+donut(s.shares,s.todayKwh)+'<p class="chart-foot">点击区域图例可定位三维分区。缺失的负载名称不参与臆测分类。</p></article>'+
  '</div>';
}
export function metersTable(s,enabled=true){
  return '<table class="meter-table"><thead><tr><th>变压器</th><th>区域</th><th>额定容量</th><th>有功负荷</th><th>负载率</th><th>今日电能</th><th>最高绕温</th><th>数据来源</th></tr></thead><tbody>'+s.meters.map(m=>'<tr><td><button data-locate="'+esc(m.id)+'">'+esc(m.id)+' ↗</button></td><td>'+esc(m.category)+'</td><td>'+fmt(m.capacity,0)+' kVA</td><td>'+(enabled?fmt(m.powerKw/1000,2)+' MW':'—')+'</td><td>'+(enabled?fmt(m.loadPercent,1)+'%':'—')+'</td><td>'+(enabled?fmt(m.energyKwh/1000,2)+' MWh':'—')+'</td><td class="'+(enabled&&Math.max(m.temperatureA,m.temperatureB,m.temperatureC)>DEMO_TEMPERATURE_LINE?'warm':'')+'">'+(enabled?fmt(Math.max(m.temperatureA,m.temperatureB,m.temperatureC),1)+' °C':'—')+'</td><td><span class="source-badge">'+(enabled?'演示遥测':'未接入')+'</span></td></tr>').join('')+'</tbody></table>';
}
