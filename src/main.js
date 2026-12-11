import './style.css';
import './dashboard.css';
import './operations.css';
import './navigation.css';
import './patrol.css';
import {cabinetDetail,inspectorMarkup} from './switches.js';
import {Rotation,watchboardMarkup,rotationBody,buildNotices,noticesMarkup} from './watchboard.js';
import {snapshot} from './telemetry.js';
import {dashboardHTML,metersTable} from './charts.js';
import {overviewMarkup,energyStats,overviewDetail} from './overview-ui.js';
import {PowerScene} from './plant-scene.js';
import {NoticeScroller} from './notice-scroll.js';
import {SITE_NAME,DEFAULT_PROJECT_NAME,editProjectName,setProjectTitle} from './project-identity.js';
import {TEAMS,STAFF,SHIFTS,certStatus,canAssign,eligiblePair,rosterContext,shanghaiParts,shiftFor,addDays,nextShift,escapeHtml as esc} from './domain.js';

const icons = {
  grid:'<rect x="3" y="3" width="7" height="7" rx="1.4"/><rect x="14" y="3" width="7" height="7" rx="1.4"/><rect x="3" y="14" width="7" height="7" rx="1.4"/><rect x="14" y="14" width="7" height="7" rx="1.4"/>',
  cube:'<path d="m12 2 9 5v10l-9 5-9-5V7Z"/><path d="m3 7 9 5 9-5M12 12v10"/>',
  calendar:'<rect x="3" y="5" width="18" height="16" rx="3"/><path d="M7 2v6m10-6v6M3 11h18m-13 4h2m4 0h2m-8 3h2"/>',
  users:'<circle cx="9" cy="8" r="3"/><path d="M3 21v-3a6 6 0 0 1 12 0v3m1-16a3 3 0 0 1 0 6m2 3a6 6 0 0 1 3 5v2"/>',
  arrow:'<path d="M4 12h16m-6-6 6 6-6 6"/>',
  clock:'<circle cx="12" cy="12" r="9"/><path d="M12 7v5l3 2"/>',
  check:'<path d="m5 12 4 4L19 6"/>',
  shield:'<path d="m12 3 8 3v6c0 5-8 9-8 9s-8-4-8-9V6Z"/><path d="m8 11 3 3 5-5"/>',
  close:'<path d="m6 6 12 12M6 18 18 6"/>',
  bolt:'<path d="m13 2-9 12h7l-1 8 10-12h-7z"/>',
  room:'<path d="M3 21h18M5 21V4h14v17M9 21v-7h6v7M9 8h1m4 0h1"/>',
  flag:'<path d="M5 21V3m0 1c6-4 8 5 14 1v9c-6 4-8-5-14-1"/>',
  refresh:'<path d="M20 7a9 9 0 0 0-16 2m0-5v5h5M4 17a9 9 0 0 0 16-2m0 5v-5h-5"/>'
};
const icon=(name)=>'<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">'+(icons[name]||icons.grid)+'</svg>';
const $=(s)=>document.querySelector(s);
const STORAGE='power-room-demo-staff-v1',PROJECT_NAME_KEY='power-room-demo-project-name-v1';
let projectName=DEFAULT_PROJECT_NAME;
try{const name=localStorage.getItem(PROJECT_NAME_KEY);if(name?.trim()&&name.length<=80)projectName=name.trim();}catch{ /* Use the default title when local preferences are unavailable. */ }
try {
  const saved=JSON.parse(localStorage.getItem(STORAGE)||'[]');
  if(Array.isArray(saved)) saved.forEach(v=>{
    const p=STAFF.find(x=>x.id===v.id);
    if(p && typeof v.name==='string' && v.name.trim() && /^\d{4}-\d{2}-\d{2}$/.test(v.expires) && /^\d{4}-\d{2}-\d{2}$/.test(v.issued) && v.issued<=v.expires) Object.assign(p,{name:v.name.trim().slice(0,12),expires:v.expires,issued:v.issued});
  });
} catch { /* Demo preferences are optional. */ }
let equipment,scene,customClock=null,context,selectedId,selectedCabinet=null,groupId='all',activePage='scene',taskActive=false,lastCrew='',lastDay='',certFilter='all',teamFilter='all';
let detailKind='overview',telemetryScope='all',temperatureId='D2TD',telemetryEnabled=true,telemetry,globalTelemetry,rotation,faultEnabled=false,rotationHover=false,noticeScroller;
const scenario=()=>({hotTransformer:faultEnabled?'D2TD':null});
const currentClock=()=>customClock||shanghaiParts();
const teamOf=(p)=>TEAMS.find(t=>t.id===p.team);
const shortDate=(d)=>d.slice(5).replace('-','/');
const toast=(message)=>{const el=$('#toast');el.textContent=message;el.classList.add('visible');clearTimeout(toast.timer);toast.timer=setTimeout(()=>el.classList.remove('visible'),4000);};
function avatar(p,large=false){return '<span class="avatar '+(large?'large':'')+'" style="--team:'+teamOf(p).color+'">'+esc(p.name.slice(-2))+'</span>';}
function badge(p){const s=certStatus(p,context.date);return '<span class="cert-badge '+s.level+'">'+esc(s.label)+'</span>';}
function navButton(id,name,glyph){return '<button class="nav-button '+(id==='scene'?'active':'')+'" data-page="'+id+'" title="'+name+'">'+icon(glyph)+'<span>'+name+'</span></button>';}

function shell(){
  $('#app').innerHTML='<aside class="rail"><div class="brand" title="牛牛电气工作站">'+icon('bolt')+'</div><div class="brand-word">NIUNIU<br>ELECTRICAL</div><nav>'+navButton('scene','全室总览','cube')+navButton('monitor','数据看板','grid')+navButton('roster','排班计划','calendar')+navButton('staff','人员证件','users')+'<a class="nav-button" href="/platform.html" title="模板与导入">'+icon('grid')+'<span>模板导入</span></a></nav><div class="rail-bottom"><span class="status-dot"></span><small>本地演示</small></div></aside>'+
  '<div class="workspace"><header class="topbar"><div class="product-name">'+SITE_NAME+'<span>V0.3</span></div><div class="top-right"><span class="demo-tag">演示遥测 · 尚未接入采集</span><button id="clock-button" class="clock-button"></button><span class="admin-avatar">运</span></div></header>'+
  '<main><div class="page-heading project-heading"><div class="project-heading-copy"><p class="eyebrow" id="project-page-label">当前项目 / 全室总览</p><h1 id="page-title" class="project-title">'+esc(projectName)+'</h1><p id="page-subtitle">158 面柜、18 台变压器与运行数据，汇入同一座配电室。</p></div><div class="heading-actions"><button id="rename-project" class="project-rename">✎ 修改项目名称</button><button id="live-button" class="button quiet">'+icon('refresh')+'跟随实时时间</button><button id="next-shift" class="button primary">演示下一班'+icon('arrow')+'</button></div></div>'+
  '<div id="scope-summary" class="scope-summary"></div><div id="stats" class="stats"></div>'+
  watchboardMarkup()+overviewMarkup(icon,equipment)+
  '<section id="roster-page" class="page" hidden><article class="card"><div class="section-head"><div><h2>连续 16 天班次计划</h2><p class="muted small">点选班次，查看该班值守现场。夜班属于排班日的次日凌晨。</p></div><span class="subtle-tag">4 个班组 / 每班 4 人</span></div><div id="full-roster" class="table-scroll"></div><div class="shift-legend">'+Object.entries(SHIFTS).map(([k,s])=>'<span class="shift-key '+k+'">'+s.name+' <small>'+s.time+'</small></span>').join('')+'</div></article><div id="team-cards" class="team-cards"></div><div class="notice">此为演示轮班模板；正式岗位人数、资格授权与工时安排由现场管理制度确定。</div></section>'+
  '<section id="staff-page" class="page" hidden><article class="card"><div class="section-head"><div><h2>人员与资格台账</h2><p class="muted small">按查看日期计算证件剩余天数。可修改虚构姓名、发证日和有效期。</p></div><div class="filters"><select id="team-filter" aria-label="按班组筛选"><option value="all">全部班组</option>'+TEAMS.map(t=>'<option value="'+t.id+'">'+t.name+'</option>').join('')+'</select><select id="cert-filter" aria-label="按证件状态筛选"><option value="all">全部证件</option><option value="urgent">30 天内到期</option><option value="expired">已过期</option></select></div></div><div id="staff-table" class="table-scroll"></div></article></section>'+
  '<footer><span>牛牛电气工作站 <b>/</b> 人员与设备协同看板</span><span>柜记录 158 · 变压器分组 18 · 数据源：送电设备汇总</span></footer></main></div>'+
  '<dialog id="cabinet-inspector"></dialog><dialog id="edit-dialog"></dialog><dialog id="time-dialog"></dialog><div id="toast" role="status"></div>';
  $('#equipment-group').innerHTML='<option value="all">定位到分组…</option>'+equipment.groups.map(g=>'<option value="'+esc(g.id)+'">'+esc(g.title)+'</option>').join('');
  $('#equipment-group').value=groupId;
  noticeScroller=new NoticeScroller($('#exception-list'),$('#exception-scroll-controls'));
  setProjectTitle(projectName);
  $('#rename-project').onclick=()=>editProjectName(projectName,name=>{
    localStorage.setItem(PROJECT_NAME_KEY,name);projectName=name;$('#page-title').textContent=name;setProjectTitle(name);toast('项目名称已保存');
  });
  document.addEventListener('click',e=>{
    const switchButton=e.target.closest('[data-switch]');if(switchButton)openCabinet(switchButton.dataset.owner,switchButton.dataset.switch);
    const inspect=e.target.closest('[data-inspect]');if(inspect)openCabinet(inspect.dataset.inspect);
    const linked=e.target.closest('[data-linked-cabinet]');if(linked){$('#cabinet-inspector').close();selectCabinet(linked.dataset.linkedCabinet);openCabinet(linked.dataset.linkedCabinet);}
    const move=e.target.closest('[data-rotation]');if(move){if(move.dataset.rotation==='toggle')rotation.playing=!rotation.playing;else rotation.step(move.dataset.rotation==='next'?1:-1);renderRotation();}
    const mode=e.target.closest('[data-rotation-mode]');if(mode){rotation.setMode(mode.dataset.rotationMode);renderRotation();}
    const rotationLocate=e.target.closest('[data-rotation-locate]');if(rotationLocate){rotation.playing=false;locateGroup(rotationLocate.dataset.rotationLocate);$('.scene-grid').scrollIntoView({block:'start',behavior:'smooth'});}
    const alarm=e.target.closest('[data-alarm-group]');if(alarm){rotation.select('transformers',alarm.dataset.alarmGroup);locateGroup(alarm.dataset.alarmGroup);renderRotation();}
    const page=e.target.closest('[data-page]');if(page){showPage(page.dataset.page);if(page.dataset.page==='scene')locateZone('all');}
    const zone=e.target.closest('[data-zone]');if(zone)locateZone(zone.dataset.zone);
    const group=e.target.closest('[data-locate]');if(group)locateGroup(group.dataset.locate);
    const cabinet=e.target.closest('[data-cabinet]');if(cabinet){selectCabinet(cabinet.dataset.cabinet);$('#search-results').hidden=true;}
    if(e.target.closest('[data-expand]')){const expanded=$('.scene-grid').classList.toggle('expanded');e.target.closest('[data-expand]').textContent=expanded?'收起沙盘 ↙':'放大沙盘 ↗';scene.resize();}
    const person=e.target.closest('[data-person]');if(person)selectPerson(person.dataset.person);
    const edit=e.target.closest('[data-edit]');if(edit)editPerson(edit.dataset.edit);
    const shift=e.target.closest('[data-shift]');if(shift)jumpShift(shift.dataset.date,shift.dataset.shift);
    if(e.target.closest('[data-close]')) e.target.closest('dialog').close();
    if(e.target.closest('[data-demo-task]'))toggleTask();
  });
  $('.rotation-card').onmouseenter=()=>{rotationHover=true;};
  $('.rotation-card').onmouseleave=()=>{rotationHover=false;};
  $('#rotation-select').onchange=e=>{rotation.select(rotation.mode,e.target.value);renderRotation();};
  $('#demo-fault').onclick=()=>{faultEnabled=!faultEnabled;refresh();};
  $('#equipment-group').onchange=e=>locateGroup(e.target.value);
  document.addEventListener('change',e=>{if(e.target.matches('[data-scope-select]')){telemetryScope=e.target.value;if(equipment.transformers.some(t=>t.id===telemetryScope))temperatureId=telemetryScope;updateTelemetry();}if(e.target.matches('[data-temperature-select]')){temperatureId=e.target.value;updateTelemetry();}if(e.target.matches('[data-source-select]')){telemetryEnabled=e.target.value==='demo';updateTelemetry();}});
  $('#equipment-search').oninput=renderSearch;
  $('#equipment-search').onkeydown=e=>{if(e.key==='Escape')$('#search-results').hidden=true;if(e.key==='Enter')$('#search-results button')?.click();};
  $('#patrol-speed').onchange=e=>scene.setPatrolSpeed(Number(e.target.value));
  $('#locate-patrol').onclick=()=>{const id=context.people.find(p=>p.role==='inspector')?.id;if(id)selectPerson(id);};
  $('#next-shift').onclick=()=>{customClock=nextShift(context);refresh(true);toast('已切换至下一班：'+context.team.name+' · '+SHIFTS[context.slot].name);};
  $('#live-button').onclick=()=>{customClock=null;refresh(true);toast('已恢复北京时间');};
  $('#clock-button').onclick=openClock;
  $('#team-filter').onchange=e=>{teamFilter=e.target.value;renderStaff();};
  $('#cert-filter').onchange=e=>{certFilter=e.target.value;renderStaff();};
}

function refresh(force=false){
  const now=currentClock();context=rosterContext(now.date,now.time);
  const crewChanged=lastCrew!==context.team.id;const dayChanged=lastDay!==context.date;
  if(force||crewChanged||dayChanged){
    taskActive=false;
    if(crewChanged||!selectedId)selectedId=context.people.find(p=>p.role==='inspector').id;
    scene?.setPeople(context.people,context.date);scene?.select(selectedId);
    lastCrew=context.team.id;lastDay=context.date;
  }
  $('#clock-button').innerHTML=icon('clock')+'<span>'+context.date.replaceAll('-','.')+' <b>'+context.time+'</b></span><small>'+(customClock?'演示时钟':'北京时间')+'</small>';
  $('#live-button').classList.toggle('is-live',!customClock);
  $('#live-button').style.display=customClock?'inline-flex':'';
  $('#crew-chip').textContent=context.team.name+' · '+SHIFTS[context.slot].name+' · '+context.people.length+' 人当班';
  globalTelemetry=snapshot(equipment,context.date,context.time,'all',temperatureId,scenario());telemetry=snapshot(equipment,context.date,context.time,telemetryScope,temperatureId,scenario());temperatureId=telemetry.temperatureId;
  renderStats();renderDetail();renderRoster();renderTasks();renderStaff();renderDashboard();renderWatchboard();
}
function renderStaffStats(){
  const eligible=context.people.filter(p=>canAssign(p,context.date)).length;
  const urgent=STAFF.filter(p=>{const d=certStatus(p,context.date).days;return d>=0&&d<=30;}).length;
  const expired=STAFF.filter(p=>!canAssign(p,context.date)).length;
  $('#stats').innerHTML=[
    '<div class="stat"><span class="stat-icon green">'+icon('clock')+'</span><div><p>当前值班</p><strong>'+context.team.name+'<small>'+SHIFTS[context.slot].name+'</small></strong><em>'+SHIFTS[context.slot].time+'</em></div></div>',
    '<div class="stat"><span class="stat-icon blue">'+icon('users')+'</span><div><p>当班编制 / 可派岗</p><strong>04<small>人 / '+eligible+' 人</small></strong><em>值守 · 监护 · 操作 · 巡检</em></div></div>',
    '<div class="stat"><span class="stat-icon amber">'+icon('shield')+'</span><div><p>证件临期 · 30 天内</p><strong>'+String(urgent).padStart(2,'0')+'<small>人</small></strong><em class="'+(expired?'danger':'')+'">'+(expired?expired+' 人资格不可用，相关岗位需补岗':'临期提醒与派岗资格联动')+'</em></div></div>',
    '<div class="stat"><span class="stat-icon purple">'+icon('calendar')+'</span><div><p>轮班模式</p><strong>4<small>班</small> 3<small>倒</small></strong><em>16 名虚构人员 · 8 天循环</em></div></div>'
  ].join('');
}
function renderStats(){
  const operational=activePage==='scene'||activePage==='monitor';
  $('#scope-summary').textContent=operational?'全室固定总指标 · 18 台变压器 · '+(telemetryEnabled?'演示遥测，非现场读数':'采集未接入')+' · 不随设备轮播和局部筛选切换':'运维人员与资格台账 · 虚构演示';
  $('#stats').classList.toggle('fixed-summary',operational);$('#watchboard').hidden=!operational;
  if(operational)$('#stats').innerHTML=energyStats(globalTelemetry,telemetryEnabled);else renderStaffStats();
}
function renderWatchboard(){
  renderRotation();
  noticeScroller.update(noticesMarkup(buildNotices(equipment,globalTelemetry,context.people,context.date,telemetryEnabled)));
  $('#demo-fault').textContent=faultEnabled?'结束异常演示':'演示温度异常';$('#demo-fault').disabled=!telemetryEnabled;
}
function renderRotation(){
  const selected=rotation.mode==='transformers'?rotation.current:'all';
  const data=snapshot(equipment,context.date,context.time,selected,selected,scenario());
  $('#rotation-body').innerHTML=rotationBody(rotation,equipment,data,telemetryEnabled);
  document.querySelectorAll('[data-rotation-mode]').forEach(b=>b.classList.toggle('active',b.dataset.rotationMode===rotation.mode));
  $('#rotation-select').innerHTML=rotation.ids.map(id=>'<option value="'+esc(id)+'">'+esc(id)+'</option>').join('');$('#rotation-select').value=rotation.current;
  $('#rotation-index').textContent=(rotation.index+1)+' / '+rotation.ids.length;
  $('[data-rotation="toggle"]').textContent=rotation.playing?'暂停轮播':'继续轮播';
  renderRotationProgress();
}
function renderRotationProgress(){
  const held=rotationHover||Boolean(document.querySelector('dialog[open]'));
  $('#rotation-status').textContent=!rotation.playing?'已暂停 · 手动查看':held?'暂驻查看 · 离开后继续':'自动轮播 · 2 秒 / 台';
  $('#rotation-progress').style.width=(rotation.elapsed/rotation.period*100)+'%';
}
function tickRotation(){
  const held=document.hidden||!['scene','monitor'].includes(activePage)||rotationHover||Boolean(document.querySelector('dialog[open]'));
  if(rotation.tick(1000,held))renderRotation();else renderRotationProgress();
}
function openCabinet(id,recordId){
  const c=equipment.cabinets.find(c=>c.id===id);if(!c)return;
  rotation.playing=false;if(activePage==='scene'&&selectedCabinet!==id)selectCabinet(id);renderRotation();scene.focusSwitch(id,recordId||c.circuits[0]?.id);
  const dialog=$('#cabinet-inspector');dialog.innerHTML=inspectorMarkup(c,recordId);if(!dialog.open)dialog.showModal();
}
function renderDashboard(){
  $('.demo-tag').textContent=telemetryEnabled?'演示遥测 · 尚未接入采集':'未接入采集 · 暂无实时数据';
  $('#dashboard').innerHTML=dashboardHTML(telemetry,equipment,'home',telemetryEnabled);
  $('#monitor-dashboard').innerHTML=dashboardHTML(telemetry,equipment,'monitor',telemetryEnabled);
  $('#meter-table').innerHTML=metersTable(telemetry,telemetryEnabled);
  const scope=telemetryScope==='all'?'全室 18 台变压器':telemetryScope==='crystal'?'拉晶低压区 12 台变压器':telemetryScope==='power'?'动力低压区 6 台变压器':telemetryScope;
  document.querySelectorAll('[data-provenance]').forEach(el=>el.textContent=(telemetryEnabled?'演示遥测，非现场读数':'采集未接入，测量值未知')+' · '+scope+' · '+context.date+' '+context.time+' · 仅计变压器低压侧，不重复累计上下级设备');
  document.querySelectorAll('[data-scope-select]').forEach(el=>el.value=telemetryScope);
  document.querySelectorAll('[data-source-select]').forEach(el=>el.value=telemetryEnabled?'demo':'offline');
}
function updateTelemetry(){globalTelemetry=snapshot(equipment,context.date,context.time,'all',temperatureId,scenario());telemetry=snapshot(equipment,context.date,context.time,telemetryScope,temperatureId,scenario());temperatureId=telemetry.temperatureId;renderStats();renderDashboard();renderDetail();renderWatchboard();}
function loadEquipment(){scene.setInventory(equipment);$('#equipment-count').textContent='全场 158 面柜 / 18 台变压器 / 544 条开关记录';}
function locateGroup(id){
  groupId=id;selectedCabinet=null;detailKind='overview';$('#equipment-group').value=id;
  document.querySelectorAll('.plant-toolbar [data-zone]').forEach(b=>b.classList.toggle('active',id==='all'&&b.dataset.zone==='all'));
  if(id==='all')scene.focus('all');else scene.focusGroup(id);
  const hasTransformer=equipment.transformers.some(t=>t.id===id);telemetryScope=hasTransformer?id:'all';if(hasTransformer)temperatureId=id;
  $('#scene-location').textContent=id==='all'?'全室总览 · 5 个分区':equipment.groups.find(g=>g.id===id)?.title||id;
  if(activePage!=='scene')showPage('scene');updateTelemetry();
}
function locateZone(id){
  groupId='all';selectedCabinet=null;detailKind='overview';$('#equipment-group').value='all';telemetryScope=['crystal','power'].includes(id)?id:'all';scene.focus(id==='office'?'room':id);
  $('#scene-location').textContent=id==='all'?'全室总览 · 5 个分区':scene.layout.zones.find(z=>z.id===id)?.name||id;
  document.querySelectorAll('.plant-toolbar [data-zone]').forEach(b=>b.classList.toggle('active',b.dataset.zone===id));
  if(activePage!=='scene')showPage('scene');updateTelemetry();
}
function renderSearch(){
  const q=$('#equipment-search').value.trim().toLowerCase();const target=$('#search-results');if(!q){target.hidden=true;return;}
  const matches=equipment.cabinets.filter(c=>(c.id+' '+c.circuits.map(r=>r.load||'').join(' ')).toLowerCase().includes(q));
  target.hidden=false;target.innerHTML='<p>找到 '+matches.length+' 面柜'+(matches.length>12?'，请细化关键词':'')+'</p>'+matches.slice(0,12).map(c=>'<button data-cabinet="'+esc(c.id)+'"><b>'+esc(c.code)+'</b><small>'+esc(c.group)+' / '+esc(c.kind)+'</small></button>').join('');
}
function selectPerson(id){selectedId=id;selectedCabinet=null;detailKind='person';scene?.select(id);scene?.focusPerson(id);if(activePage!=='scene')showPage('scene');$('#detail-panel').classList.add('open');renderDetail();}
function selectCabinet(id){
  const c=equipment.cabinets.find(c=>c.id===id);if(!c)return;selectedCabinet=id;groupId=c.group;detailKind='cabinet';$('#equipment-group').value=c.group;scene.focusCabinet(id);
  document.querySelectorAll('.plant-toolbar [data-zone]').forEach(b=>b.classList.remove('active'));
  if(equipment.transformers.some(t=>t.id===c.group)){telemetryScope=c.group;temperatureId=c.group;}else telemetryScope='all';
  $('#scene-location').textContent=c.group+' / '+c.code;if(activePage!=='scene')showPage('scene');$('#detail-panel').classList.add('open');updateTelemetry();
}
function renderDetail(){
  const panel=$('#detail-panel');
  if(detailKind==='overview'){panel.innerHTML=overviewDetail(equipment,context,telemetry,groupId,telemetryEnabled,icon);return;}
  if(selectedCabinet){
    const c=equipment.cabinets.find(x=>x.id===selectedCabinet);if(!c)return;
    panel.innerHTML=cabinetDetail(c);
    return;
  }
  const p=STAFF.find(x=>x.id===selectedId)||context.people[0];const s=certStatus(p,context.date);const team=teamOf(p);const onDuty=p.team===context.team.id;
  const activity=esc(!canAssign(p,context.date)?'资格需补充 · 暂停派岗':!onDuty?'当前非当班':scene?.patrol?.activity(p.role)||p.task);
  panel.innerHTML='<div class="detail-top"><span>人员档案</span><button class="text-button" data-zone="all">返回总览</button></div><div class="profile-head">'+avatar(p,true)+'<div><h2>'+esc(p.name)+'</h2><p>'+team.name+' · '+p.roleName+'</p></div></div><div class="activity '+(s.valid?'':'blocked')+'"><span class="live-dot"></span>'+activity+'</div><div class="certificate '+s.level+'"><div>'+icon('shield')+'<b>'+p.certificate+'</b><span>演示证件</span></div><p><strong>'+(s.days<0?-s.days:s.days)+'</strong><span>'+(s.level==='pending'?'天 · 尚未生效':s.days<0?'天 · 已过期':s.days===0?'天 · 今日到期':'天后到期')+'</span></p><label>有效期至 <b>'+p.expires.replaceAll('-','.')+'</b></label></div><dl class="profile-fields"><div><dt>证件编号</dt><dd>'+p.certificateNumber+'</dd></div><div><dt>发证日期</dt><dd>'+p.issued.replaceAll('-','.')+'</dd></div><div><dt>所属班组</dt><dd>'+team.name+' / 4 人编制</dd></div><div><dt>当班时段</dt><dd>'+(onDuty?SHIFTS[context.slot].name+' '+SHIFTS[context.slot].time:'当前非当班')+'</dd></div></dl><div class="detail-caption">演示授权范围</div><div class="auth-tags">'+p.authorized.map(x=>'<span>'+x+'</span>').join('')+'</div><button class="button edit-button" data-edit="'+p.id+'">维护人员与证件'+icon('arrow')+'</button><p class="detail-tip">剩余天数按'+(customClock?'演示日期':'北京时间')+' '+context.date+' 计算。证件信息为虚构台账。</p>';
}
function rosterTable(days){
  const start=context.rosterDate;
  return '<table class="roster-table"><thead><tr><th>班组</th>'+Array.from({length:days},(_,i)=>{const d=addDays(start,i);return '<th class="'+(i===0?'today':'')+'">'+shortDate(d)+'<small>'+(i===0?'当前排班日':'周'+'日一二三四五六'[new Date(d+'T00:00:00Z').getUTCDay()])+'</small></th>';}).join('')+'</tr></thead><tbody>'+TEAMS.map(t=>'<tr><th><i style="background:'+t.color+'"></i>'+t.name+'<small>4 人</small></th>'+Array.from({length:days},(_,i)=>{const d=addDays(start,i);const slot=shiftFor(t,d);return '<td><button class="shift-cell '+slot+(i===0&&t.id===context.team.id?' current':'')+'" data-date="'+d+'" data-shift="'+slot+'" aria-label="'+d+' '+t.name+' '+SHIFTS[slot].name+'">'+SHIFTS[slot].short+'</button></td>';}).join('')+'</tr>').join('')+'</tbody></table>';
}
function renderRoster(){
  $('#mini-roster').innerHTML=rosterTable(8);$('#full-roster').innerHTML=rosterTable(16);
  $('#team-cards').innerHTML=TEAMS.map(t=>'<article class="card team-card"><div class="section-head"><h2><i style="background:'+t.color+'"></i>'+t.name+'</h2><span class="subtle-tag">'+SHIFTS[shiftFor(t,context.rosterDate)].name+'</span></div>'+STAFF.filter(p=>p.team===t.id).map(p=>'<button class="team-person" data-person="'+p.id+'">'+avatar(p)+'<span><b>'+esc(p.name)+'</b><small>'+p.roleName+'</small></span>'+badge(p)+'</button>').join('')+'</article>').join('');
}
function jumpShift(date,slot){
  if(slot==='rest'){toast('该班组处于轮休；休息班不派现场任务。');return;}
  customClock={date:slot==='night'?addDays(date,1):date,time:slot==='early'?'08:00':slot==='middle'?'16:00':'00:00'};
  refresh(true);showPage('scene');
}
function renderTasks(){
  const inspector=context.people.find(p=>p.role==='inspector'),op=context.people.find(p=>p.role==='operator'),monitor=context.people.find(p=>p.role==='monitor');
  const s=scene?.patrol?.status(),transition=s?.phase==='task-return';
  $('#tasks').innerHTML='<div class="task-row"><span class="task-icon">'+icon('flag')+'</span><div><b>双人日常巡视</b><p>'+esc(inspector.name)+' 巡检 / '+esc(monitor.name)+' 陪同</p><p>'+esc(s?.label||'巡视准备中')+' · 全部 22 个柜组</p></div><span class="status-pill '+(s?.error?'blocked':'')+'">'+(s?.error?'待补岗':s?.phase.startsWith('task-')?'已暂停':'动画示意')+'</span></div><div class="task-row"><span class="task-icon sand">'+icon('shield')+'</span><div><b>停送电岗位协作</b><p>'+esc(op.name)+' 操作 / '+esc(monitor.name)+' 监护</p></div><button class="small-button" data-demo-task '+(!eligiblePair(context)||transition?'disabled':'')+'>'+(transition?'返回中…':taskActive?'返回待命':'协同示意')+'</button></div><p class="task-disclaimer">协同示意先召回巡视组，再安排操作与监护。动画不生成巡检完成记录，也不改变设备状态。</p>';
}
function renderPatrol(s){
  $('#patrol-people').textContent=s.people.map(p=>p.name).join(' + ')+' · 巡检 / 陪同';
  $('#patrol-speed').value=String(s.speed);
  const underway=['patrol-travel','patrol-check'].includes(s.phase);
  $('#patrol-status').innerHTML='<strong>'+esc(s.label)+'</strong> '+(s.error?esc(s.error):underway&&s.current?esc(s.current.group+' / '+s.current.label):'')+'<span>第 '+s.lap+' 轮示意 · 已经过 '+s.visited+' / '+s.total+' 点'+(underway?' · 下一柜组 '+esc(s.next?.group||'返回值班室'):'')+'</span>';
  $('#patrol-zones').innerHTML=s.zones.map(z=>'<button data-zone="'+z.id+'" class="'+(underway&&s.current?.zone===z.id?'active':z.visited===z.total?'complete':'')+'">'+esc(z.name)+'<b>'+z.visited+' / '+z.total+' 点</b></button>').join('');
  if(context){renderTasks();if(globalTelemetry&&detailKind==='person')renderDetail();}
}
function toggleTask(){if(!eligiblePair(context)){toast('操作人和监护人必须资格有效，且为两名不同当班人员。');return;}const next=!taskActive;if(!scene.setTask(next)){toast('任务未启动，请检查人员区域授权与巡视通道。');return;}taskActive=next;renderTasks();renderDetail();toast(taskActive?'巡视暂停，两人先返回值班室集合，再进行停送电协同示意。':'沿通道返回值班室，随后恢复未完成的巡视示意。');}
function renderStaff(){
  const list=STAFF.filter(p=>(teamFilter==='all'||p.team===teamFilter)&&(certFilter==='all'||(certFilter==='expired'?certStatus(p,context.date).days<0:certStatus(p,context.date).days>=0&&certStatus(p,context.date).days<=30))).sort((a,b)=>a.expires.localeCompare(b.expires));
  $('#staff-table').innerHTML='<table class="staff-table"><thead><tr><th>人员</th><th>班组 / 岗位</th><th>证件类型</th><th>有效期至</th><th>剩余天数</th><th>资格状态</th><th></th></tr></thead><tbody>'+list.map(p=>'<tr><td><button class="staff-name" data-person="'+p.id+'">'+avatar(p)+'<b>'+esc(p.name)+'</b><small>虚构</small></button></td><td>'+teamOf(p).name+' / '+p.roleName+'</td><td>'+p.certificate+'<small>'+p.certificateNumber+'</small></td><td>'+p.expires+'</td><td>'+badge(p)+'</td><td><span class="'+(canAssign(p,context.date)?'text-green':'danger')+'">'+(canAssign(p,context.date)?'演示资格有效':'资格不可用 · 暂停派岗')+'</span></td><td><button class="text-button" data-edit="'+p.id+'">维护</button></td></tr>').join('')+(list.length?'':'<tr><td colspan="7" class="empty">暂无符合条件的人员</td></tr>')+'</tbody></table>';
}
function showPage(page){
  activePage=page;window.scrollTo({top:0,behavior:'instant'});
  document.querySelectorAll('.page').forEach(el=>el.hidden=el.id!==page+'-page');
  document.querySelectorAll('.nav-button').forEach(el=>el.classList.toggle('active',el.dataset.page===page));
  $('#project-page-label').textContent='当前项目 / '+({scene:'全室总览',monitor:'数据看板',roster:'排班计划',staff:'人员证件'}[page]||'运维值班');
  $('#page-subtitle').textContent={scene:'158 面柜、18 台变压器与运行数据，汇入同一座配电室。',monitor:'查看负荷曲线、电能统计、温度趋势与变压器运行明细。',roster:'早班、中班、夜班与轮休，按 8 天周期自动轮转。',staff:'16 名虚构运维人员，证件有效期与派岗资格同步展示。'}[page];
  renderStats();
  if(page==='scene')requestAnimationFrame(()=>scene.resize());
}
function editPerson(id){
  const p=STAFF.find(x=>x.id===id);const dialog=$('#edit-dialog');
  dialog.innerHTML='<form id="person-form"><div class="dialog-head"><div><p class="eyebrow">DEMO PERSONNEL</p><h2>维护人员与证件</h2></div><button type="button" class="icon-button" data-close aria-label="关闭">'+icon('close')+'</button></div><p class="muted small">修改只保存在当前浏览器。人员和证件均为虚构。</p><label>姓名<input name="personName" value="'+esc(p.name)+'" maxlength="12" required autocomplete="off"></label><div class="form-grid"><label>发证日期<input type="date" name="issued" value="'+p.issued+'" required></label><label>有效期至<input type="date" name="expires" value="'+p.expires+'" required></label></div><div class="form-readonly">'+teamOf(p).name+' · '+p.roleName+'<br>'+p.certificate+' / '+p.certificateNumber+'</div><p id="form-error" class="danger small" aria-live="polite"></p><div class="dialog-actions"><button type="button" class="button quiet" data-close>取消</button><button class="button primary" type="submit">保存演示台账</button></div></form>';
  $('#person-form').onsubmit=e=>{e.preventDefault();const data=new FormData(e.target);const name=data.get('personName').trim(),issued=data.get('issued'),expires=data.get('expires');if(!name||issued>expires){$('#form-error').textContent='请填写姓名，并确保有效期不早于发证日期。';return;}Object.assign(p,{name,issued,expires});try{localStorage.setItem(STORAGE,JSON.stringify(STAFF.map(({id,name,issued,expires})=>({id,name,issued,expires}))));}catch{toast('浏览器存储不可用，本次修改仅在当前页面保留。');}dialog.close();refresh(true);toast('已保存 '+name+' 的演示信息，证件倒计时已更新。');};
  dialog.showModal();
}
function openClock(){
  const dialog=$('#time-dialog');
  dialog.innerHTML='<form id="clock-form"><div class="dialog-head"><div><p class="eyebrow">TIME SIMULATION</p><h2>查看指定时刻</h2></div><button type="button" class="icon-button" data-close aria-label="关闭">'+icon('close')+'</button></div><p class="muted small">按北京时间切换值班人员、排班与证件倒计时。</p><div class="form-grid"><label>日期<input type="date" name="date" value="'+context.date+'" required min="2020-01-01" max="2100-12-31"></label><label>时间<input type="time" name="time" value="'+context.time+'" required></label></div><div class="form-readonly">08:00 早班 / 16:00 中班 / 00:00 夜班<br>可随时点击“跟随实时时间”恢复。</div><div class="dialog-actions"><button type="button" class="button quiet" data-close>取消</button><button type="submit" class="button primary">进入演示时刻</button></div></form>';
  $('#clock-form').onsubmit=e=>{e.preventDefault();const d=new FormData(e.target);customClock={date:d.get('date'),time:d.get('time')};dialog.close();refresh(true);toast('已进入演示时刻。');};dialog.showModal();
}
async function init(){
  const response=await fetch('./equipment.json');if(!response.ok)throw new Error('设备台账读取失败');
  equipment=await response.json();rotation=new Rotation(equipment);shell();scene=new PowerScene($('#scene'),{onPerson:selectPerson,onCabinet:selectCabinet,onSwitch:openCabinet,onGroup:locateGroup,onZone:locateZone,onPatrolChange:renderPatrol});loadEquipment();refresh(true);
  setInterval(()=>{if(!customClock)refresh();},30000);setInterval(tickRotation,1000);
}
init().catch(error=>{console.error(error);$('#app').innerHTML='<div class="startup-error"><h1>演示场景暂时无法加载</h1><p>'+esc(error.message)+'</p><p>请检查浏览器是否支持 WebGL，并通过本地开发服务打开页面。</p><button onclick="location.reload()">重新加载</button></div>';});
