import './style.css';
import './dashboard.css';
import './operations.css';
import './navigation.css';
import './platform.css';
import {SCHEMA,KINDS,emptyTables} from './platform-schema.js';
import {validateTables} from './platform-import.js';
import {toInventory,workspaceRoster,certificateNotice} from './workspace-data.js';
import {WorkspaceScene} from './workspace-scene.js';
import {NoticeScroller} from './notice-scroll.js';
import {shanghaiParts,escapeHtml as esc} from './domain.js';
import {cabinetDetail,inspectorMarkup} from './switches.js';
import {energyStats} from './overview-ui.js';
import {snapshot} from './telemetry.js';
import {dashboardHTML} from './charts.js';
import {SITE_NAME,DEFAULT_PROJECT_NAME,editProjectName,setProjectTitle} from './project-identity.js';

const $=s=>document.querySelector(s),KEY='power-room-platform-workspace-v1';
let saved=null,pending=null,parseIssues=[],scene=null,inventory=null,roster=null,rotationIndex=0,rotationPlaying=true,demo=false,temperatureId=null,reading=false,readFailure=false,personnelLive=true,noticeScroller=null;
try{const value=JSON.parse(localStorage.getItem(KEY)||'null');if(value?.version===1&&validateTables(value.tables).valid)saved=value;}catch{ /* A broken local draft must not hide the download centre. */ }
const descriptions={equipment:'5 张关联表：分区、变压器、柜体、开关、负载。蓝色柜体，绿色开关。',people:'姓名、班组与岗位。通过人员 ID 关联排班和多张证件。',roster:'四班三倒，按排班日填写。每个日期早、中、夜、休各一班。',certificates:'证件编号、生效、到期及复审日期。同一人员可持多张证件。',points:'设备与采集点的映射。包含测量项、单位、网关和点位地址。'};
$('#platform-app').innerHTML=`<header class="platform-header"><div class="platform-brand"><i>ϟ</i><div>${SITE_NAME}<small>NIUNIU ELECTRICAL WORKSTATION</small></div></div><a href="/">返回现有配电室 ↗</a></header><main>
<div class="platform-hero"><div><span class="platform-eyebrow">从一份台账，开始管理一座配电室</span><h1>填好 Excel，生成你的配电室。</h1><p>设备、开关与负载逐条对应。人员、排班、证件和采集点位，按需接入同一个工作台。</p></div><span class="platform-status">本地试用版 · 文件在浏览器内解析</span></div>
<div class="platform-flow"><span><b>1</b>下载模板</span><em>→</em><span><b>2</b>填写并上传</span><em>→</em><span><b>3</b>核对校验结果</span><em>→</em><span><b>4</b>生成三维场景</span></div>
<div class="platform-section-head"><div><h2>01 / 标准模板</h2><p>设备台账必填，其余按需补充。请保留工作表名称、第一行表头和模板版本。</p></div><div class="upload-actions"><a class="action" href="/templates/power-room-templates.zip" download>全部模板打包 ↧</a><a class="action" href="/templates/example.xlsx" download="配电室完整填写示例.xlsx">下载完整填写示例 ↧</a></div></div>
<div class="template-grid">${Object.entries(KINDS).filter(([k])=>k!=='example').map(([k,label],i)=>`<article class="template-card"><span class="template-number">0${i+1} / ${k==='equipment'?'必填':'可选'}</span><h3>${label}</h3><p>${descriptions[k]}</p><a href="/templates/${k}.xlsx" download="${label}模板.xlsx">下载 Excel 模板 ↧</a></article>`).join('')}</div>
<div class="import-panel"><article class="upload-card"><h3>02 / 填表上传</h3><label for="project-name">项目名称</label><input id="project-name" type="text" maxlength="80" value="${esc(saved?.name||DEFAULT_PROJECT_NAME)}" placeholder="例如：某某某企业配电站智慧管理系统"><p class="project-name-help">例如：某某某企业配电站智慧管理系统</p><div class="upload-drop"><strong>上传填写好的 Excel</strong><p>.xlsx · 单文件不超过 5 MB<br>可依次补充不同类型的表</p><button class="action primary" id="choose-file">选择文件并校验</button><input type="file" id="workbook-file" accept=".xlsx" hidden></div><div class="upload-actions"><button class="action" id="load-example">加载完整示例表</button><button class="action" id="reset-pending">取消本次待导入</button></div><p>同名工作表整表替换，未上传的工作表保留。先校验再应用，不会直接覆盖当前工作区。</p><div id="import-status" class="import-status" role="status">${saved?'已恢复本机工作区，可继续补充表格。':'未上传文件。可先加载虚构示例体验完整流程。'}</div></article>
<article class="validation-card"><h3>03 / 导入预览与校验</h3><div id="validation-preview"><p class="issue-empty">选择填写好的模板后，这里会显示设备数量、关联校验，以及具体到工作表和行号的问题。<br>未知负载保持为空；不通过名称、颜色推断供电关系。</p></div><div class="validation-footer"><p>错误需修正后重新上传；提醒可核对后继续。<br>应用后保存在当前浏览器，不回写原 Excel。</p><button class="action primary" id="apply-import" disabled>应用并生成配电室 →</button></div></article></div>
<section id="workspace-root" hidden></section>
<div class="platform-section-head"><div><h2>接口与模型</h2><p>管理台账、采集数据和模型辅助分别接入，标准 Excel 识别无需模型。</p></div></div>
<section class="platform-section"><div class="connections-grid"><article class="connection-item"><span class="pill">采集接口 · 待部署服务端</span><h3>电表、温控器与开关遥信</h3><p>下载点位模板填写网关、对象 ID 和测量项。接入服务须记录采集时间与质量，离线和超时显示未知。当前模板只建立映射，不发起设备连接。</p><code>POST /api/v1/projects/{projectId}/telemetry<br>{ pointId, value, timestamp, quality }</code><a class="action" href="/templates/integration-contract.json" download>下载接口契约草案 ↧</a></article><article class="connection-item"><span class="pill">模型入口 · 可选增强</span><h3>API 地址 / 模型名 / 服务端 Key</h3><p>用于旧表字段映射、错误解释和台账问答。模型输出必须经过相同的规则校验与人工预览，不自动补全未知负载、运行状态或供电关系。</p><code>MODEL_BASE_URL / MODEL_NAME<br>MODEL_API_KEY → 服务端密钥存储</code><p>本地版不收集或保存 API Key。公开版由后台代理调用、隔离企业凭据，并设置用量上限。当前未连接模型服务。</p></article></div><div class="warning-box">公开上线仍需账号与企业隔离、权限、服务器数据存储、审计和备份。本页是导入流程与三维生成的本地验证版；Excel 台账不能生成真实遥测，也不能证明设备已停电。</div></section>
<div class="platform-footer">蓝色表示柜体，绿色表示开关。模型布局按台账自动生成，实际尺寸、安装位置和电气适配需现场资料确认。</div></main><dialog id="cabinet-inspector"></dialog>`;
function status(message,error=false){$('#import-status').textContent=message;$('#import-status').classList.toggle('error',error);}
function preview(){
  if(!pending)return;
  const {tables:t,issues,valid}=pending;
  $('#validation-preview').innerHTML=`<div class="preview-counts">${[['柜体',t.cabinets.length],['变压器',t.transformers.length],['开关',t.switches.length],['人员',t.people.length],['证件',t.certificates.length]].map(([label,n])=>`<span><b>${n}</b>${label}</span>`).join('')}</div><p class="section-note">${issues.filter(i=>i.level==='error').length} 项错误 / ${issues.filter(i=>i.level==='warning').length} 项提醒 · ${valid?'可应用':'请修正后重新上传'}</p><div class="issue-list">${issues.length?issues.map(i=>`<div class="issue ${i.level}">${esc(i.message)}<small>${esc(i.sheet)} · 第 ${i.row} 行 · ${esc(i.field)}</small></div>`).join(''):'<p class="section-note">必填项、编号及跨表引用通过校验。</p>'}</div><details class="field-preview"><summary>查看待导入台账与供电关联</summary><div class="table-scroll"><table><thead><tr><th>柜体ID</th><th>柜号</th><th>分区</th><th>所属变压器</th><th>开关数</th></tr></thead><tbody>${t.cabinets.map(c=>`<tr><td>${esc(c.id)}</td><td>${esc(c.code)}</td><td>${esc(c.zoneId)}</td><td>${esc(c.transformerId||'未确认')}</td><td>${t.switches.filter(s=>s.cabinetId===c.id).length}</td></tr>`).join('')}</tbody></table></div></details>`;
  $('#apply-import').disabled=!valid||reading||readFailure;
}
function workerRead(buffer,filename){return new Promise((resolve,reject)=>{const worker=new Worker(new URL('./import-worker.js',import.meta.url),{type:'module'});const timer=setTimeout(()=>{worker.terminate();reject(Error('解析超过 30 秒，请简化工作簿后重试。'));},30000);worker.onmessage=e=>{clearTimeout(timer);worker.terminate();e.data.error?reject(Error(e.data.error)):resolve(e.data.result);};worker.onerror=()=>{clearTimeout(timer);worker.terminate();reject(Error('Excel 解析失败，请检查格式。'));};worker.postMessage({buffer,filename},[buffer]);});}
async function importBuffer(buffer,filename,replace=false){
  reading=true;readFailure=false;$('#choose-file').disabled=true;$('#load-example').disabled=true;$('#apply-import').disabled=true;status('正在读取 '+filename+'，并检查编号和关联…');
  try{const parsed=await workerRead(buffer,filename),base=structuredClone(replace?emptyTables():pending?.tables||saved?.tables||emptyTables());
    const changed=new Set(parsed.present.map(k=>SCHEMA[k].name));parseIssues=(replace?[]:parseIssues).filter(i=>!changed.has(i.sheet)).concat(parsed.issues);
    for(const key of parsed.present)base[key]=parsed.tables[key];pending=validateTables(base,parseIssues);status(filename+' 已读取。'+(pending.valid?'请核对提醒后应用。':'存在错误，当前工作区尚未修改。'),!pending.valid);
  }catch(e){readFailure=true;status(e.message+' 当前工作区未修改，请重新上传。',true);}finally{reading=false;$('#choose-file').disabled=false;$('#load-example').disabled=false;if(pending)preview();}
}
$('#choose-file').onclick=()=>$('#workbook-file').click();
$('#workbook-file').onchange=async e=>{const file=e.target.files[0];if(!file)return;if(!/\.xlsx$/i.test(file.name)||file.size>5*1024*1024){status('请上传不超过 5 MB 的 .xlsx 文件。',true);return;}await importBuffer(await file.arrayBuffer(),file.name);e.target.value='';};
$('#load-example').onclick=async()=>{try{const res=await fetch('/templates/example.xlsx');if(!res.ok)throw Error('示例表下载失败');await importBuffer(await res.arrayBuffer(),'完整填写示例.xlsx',true);}catch(e){status(e.message,true);}};
$('#reset-pending').onclick=()=>{pending=null;parseIssues=[];$('#validation-preview').innerHTML='<p class="issue-empty">已取消本次待导入，当前工作区保持原状。</p>';$('#apply-import').disabled=true;status('可重新选择文件。');};
$('#apply-import').onclick=()=>{if(!pending?.valid||reading||readFailure)return;const name=$('#project-name').value.trim();if(!name||name.length>80){status('请填写 1–80 字的项目名称。',true);return;}
  const candidate={version:1,name,tables:pending.tables,updatedAt:new Date().toISOString()};try{localStorage.setItem(KEY,JSON.stringify(candidate));saved=candidate;pending=null;parseIssues=[];demo=false;renderWorkspace();$('#apply-import').disabled=true;status('已生成 '+name+'，保存在当前浏览器。');$('#workspace-root').scrollIntoView({behavior:'smooth'});}catch(e){status('本机存储或场景生成失败：'+e.message,true);}
};
function setLocation(text){$('#scene-location').textContent=text;}
function group(id){$('#workspace-group').value=id;scene.focusGroup(id);const g=inventory.groups.find(g=>g.id===id);setLocation(g?.title||id);$('#detail-panel').innerHTML=`<h2>${esc(g?.title||id)}</h2><p class="section-note">明确关联的柜体如下；未绑定的设备单独保留。</p><div class="group-chips">${inventory.cabinets.filter(c=>c.group===id).map(c=>`<button data-cabinet="${esc(c.id)}">${esc(c.code)} · ${c.circuits.length} 开关</button>`).join('')}</div>`;}
function cabinet(id){const c=inventory.cabinets.find(c=>c.id===id);if(!c)return;$('#workspace-group').value=c.group;scene.focusCabinet(id);setLocation(c.code);$('#detail-panel').innerHTML=cabinetDetail(c);}
function inspect(id,recordId){const c=inventory.cabinets.find(c=>c.id===id);if(!c)return;cabinet(id);scene.focusSwitch(id,recordId);const d=$('#cabinet-inspector');d.innerHTML=inspectorMarkup(c,recordId);if(!d.open)d.showModal();}
function person(id){const p=saved.tables.people.find(p=>p.id===id);if(!p)return;scene.focusPerson(id);$('#detail-panel').innerHTML=`<h2>${esc(p.name)}</h2><p>${esc(p.team+' / '+p.roleName)}</p><p class="section-note">岗位为台账登记，现场授权需另行核实。</p>`+saved.tables.certificates.filter(c=>c.personId===id).map(c=>`<dl><div><dt>${esc(c.type)}</dt><dd>${esc(c.number)}</dd></div><div><dt>有效期</dt><dd>${esc(c.issued)} 至 ${esc(c.expires)}</dd></div><div><dt>到期提醒</dt><dd>${esc(certificateNotice(c,roster.date).label)}</dd></div></dl>`).join('');}
function zone(id){$('#workspace-group').value='';scene.focus(id==='office'?'room':id);setLocation(id==='all'?'全室总览':scene.layout.zones.find(z=>z.id===id)?.name||id);$('#detail-panel').innerHTML=`<h2 data-project-name>${esc(saved.name)}</h2><p class="section-note">${inventory.cabinets.length} 面柜 · ${inventory.transformers.length} 台变压器 · ${inventory.switchCount} 条开关</p><p>运行状态未知，等待采集或现场确认。</p><div class="group-chips">${scene.layout.zones.map(z=>`<button data-zone="${esc(z.id)}">${esc(z.name)}</button>`).join('')}</div><p class="section-note">点击柜体查看所有开关及其 Excel 来源。空负载仍保留对应开关。</p>`;}
function renderWorkspace(){
  setProjectTitle(saved.name);
  personnelLive=true;noticeScroller?.dispose();scene?.dispose();inventory=toInventory(saved.tables);rotationIndex=0;const now=shanghaiParts();roster=workspaceRoster(saved.tables,now.date,now.time);
  $('#workspace-root').hidden=false;$('#workspace-root').innerHTML=`<div class="project-heading"><div class="project-heading-copy"><p class="eyebrow">当前项目 / 配电站智慧管理</p><h2 id="workspace-title" class="project-title">${esc(saved.name)}</h2><p>根据已校验的台账生成 · 当前浏览器保存 · ${new Date(saved.updatedAt).toLocaleString('zh-CN')}</p></div><div class="project-heading-actions"><button class="project-rename" id="rename-project">✎ 修改项目名称</button><a class="action" href="#platform-app">返回导入工作台 ↑</a></div></div><div class="summary-strip"><span><b>${inventory.zones.length}</b> 个分区</span><span><b>${inventory.cabinets.length}</b> 面柜</span><span><b>${inventory.transformers.length}</b> 台变压器</span><span><b>${inventory.switchCount}</b> 条开关</span><span><b>${saved.tables.points.length}</b> 个待接入点位</span></div><div id="workspace-stats" class="stats"></div>
  <div class="scene-grid"><article class="scene-card"><div class="card-top"><b>按台账生成的三维配电室</b><button class="text-button" data-expand>放大沙盘 ↗</button></div><div class="plant-toolbar"><button class="action" data-zone="all">全室总览</button><select id="workspace-group" aria-label="定位设备分组"><option value="">定位到分组…</option>${inventory.groups.map(g=>`<option value="${esc(g.id)}">${esc(g.title)}</option>`).join('')}</select></div><div id="scene"><div class="scene-overlay"><span id="scene-location" class="scene-chip">全室总览</span><span id="crew-chip" class="scene-chip light"></span></div><div class="scene-navigation" role="toolbar" aria-label="三维场景导航"><button data-scene-nav="home"><span>⌂</span>全室总览</button><button data-scene-nav="locate" disabled><span>◎</span>定位选中</button><div class="navigation-divider"></div><button data-scene-nav="pan" class="active" aria-pressed="true"><span>✥</span>平移</button><button data-scene-nav="rotate" aria-pressed="false"><span>↻</span>旋转</button><div class="navigation-zoom"><button data-scene-nav="zoom-in" aria-label="放大三维场景">＋</button><button data-scene-nav="zoom-out" aria-label="缩小三维场景">−</button></div><small class="navigation-selection"></small></div><div class="scene-hint"></div><div class="compass">N<span>↗</span></div></div><div class="scene-foot">蓝色柜体 / 绿色开关 · 逻辑布局，不代表实物安装位置 · ${inventory.cabinets.length} 面柜完整保留</div></article><aside id="detail-panel" class="detail-panel"></aside></div>
  <div class="platform-panels"><article><div class="platform-subhead"><h3>设备轮播</h3><button class="action" id="workspace-play">暂停</button></div><div id="workspace-rotation"></div><div class="upload-actions"><button class="action" data-cycle="-1">上一面柜</button><button class="action" data-cycle="1">下一面柜</button></div></article><article><h3>重点异常 / 待处理</h3><p class="section-note">窗口固定，信息上下循环滚动。</p><div id="workspace-alerts" class="notice-viewport"></div><div id="workspace-alert-controls" class="notice-scroll-controls"></div></article></div>
  <div class="platform-subhead"><div><h2>电能、负荷与温度</h2><p class="section-note">真实遥测尚未接入；如选择演示数据，将明确标注。</p></div><label>数据来源 <select id="workspace-source"><option value="offline">未接入</option><option value="demo">演示遥测</option></select></label></div><div id="workspace-charts"></div>
  <div class="platform-subhead"><h2>排班与人员证件</h2><div><label>查看日期 <input type="date" id="workspace-date" value="${now.date}"></label> <label>时间 <input type="time" id="workspace-time" value="${now.time}"></label> <button class="action" id="workspace-live">跟随北京时间</button></div></div><div class="platform-section"><div id="workspace-crew"></div><details><summary>排班表与证件台账</summary><div id="workspace-roster" class="table-scroll"></div><div id="workspace-certificates" class="table-scroll"></div></details></div>`;
  noticeScroller=new NoticeScroller($('#workspace-alerts'),$('#workspace-alert-controls'));
  scene=new WorkspaceScene($('#scene'),{onZone:zone,onGroup:group,onCabinet:cabinet,onSwitch:inspect,onPerson:person});scene.setInventory(inventory);zone('all');refreshPersonnel();renderMetrics();renderCycle();
  $('#rename-project').onclick=()=>editProjectName(saved.name,name=>{
    const candidate={...saved,name};localStorage.setItem(KEY,JSON.stringify(candidate));saved=candidate;
    $('#workspace-title').textContent=name;$('#project-name').value=name;setProjectTitle(name);
    document.querySelectorAll('[data-project-name]').forEach(el=>el.textContent=name);
    status('项目名称已保存：'+name);
  });
  $('#workspace-group').onchange=e=>{if(e.target.value)group(e.target.value);};
  $('#workspace-source').onchange=e=>{demo=e.target.value==='demo';renderMetrics();};
  $('#workspace-date').onchange=()=>{personnelLive=false;refreshPersonnel();};$('#workspace-time').onchange=()=>{personnelLive=false;refreshPersonnel();};$('#workspace-live').onclick=()=>{personnelLive=true;syncPersonnelClock();};
  $('#workspace-play').onclick=()=>{rotationPlaying=!rotationPlaying;$('#workspace-play').textContent=rotationPlaying?'暂停':'继续';renderCycle();};
}
function syncPersonnelClock(){if(!scene||!personnelLive)return;const now=shanghaiParts();$('#workspace-date').value=now.date;$('#workspace-time').value=now.time;refreshPersonnel();}
function refreshPersonnel(){
  const date=$('#workspace-date').value,time=$('#workspace-time').value;if(!date||!time)return;roster=workspaceRoster(saved.tables,date,time);scene.setPeople(roster.people,date);$('#crew-chip').textContent=roster.team+' · '+roster.people.length+' 人当班';
  $('#workspace-crew').innerHTML=`<h3>${esc(roster.rosterDate)} 排班日 · ${esc(roster.team)}</h3><p class="section-note">未填写的日期显示未排班，不自动延用历史班表。人物仅示意当班名单，不代表现场到岗。</p><div class="group-chips">${roster.people.map(p=>`<button data-person="${esc(p.id)}">${esc(p.name+' / '+p.roleName)}</button>`).join('')||'<span>该时段无已录入当班人员。</span>'}</div>`;
  $('#workspace-roster').innerHTML='<table><thead><tr><th>排班日</th><th>班组</th><th>班次</th></tr></thead><tbody>'+saved.tables.roster.map(r=>`<tr><td>${esc(r.date)}</td><td>${esc(r.team)}</td><td>${esc(r.shift)}</td></tr>`).join('')+'</tbody></table>';
  $('#workspace-certificates').innerHTML='<table><thead><tr><th>人员</th><th>证件</th><th>编号</th><th>到期日</th><th>剩余时间 / 复审</th></tr></thead><tbody>'+saved.tables.certificates.map(c=>{const s=certificateNotice(c,date);return `<tr><td>${esc(saved.tables.people.find(p=>p.id===c.personId)?.name)}</td><td>${esc(c.type)}</td><td>${esc(c.number)}</td><td>${esc(c.expires)}</td><td class="cert-${s.level}">${esc(s.label)}</td></tr>`;}).join('')+'</tbody></table>';
  const notices=[];for(const c of saved.tables.certificates){const s=certificateNotice(c,date);if(!s.valid||s.days<=30)notices.push(esc(saved.tables.people.find(p=>p.id===c.personId)?.name)+'：'+esc(s.label));}
  const empty=inventory.cabinets.flatMap(c=>c.circuits).filter(s=>!s.load&&!s.spare).length;if(empty)notices.push(empty+' 条开关负载未录入');notices.unshift('实时告警未知：采集服务尚未接入');
  noticeScroller.update(notices.map(t=>`<p class="warning-box">${t}</p>`).join(''));
}
function renderMetrics(){
  const now=shanghaiParts(),known={...inventory,transformers:inventory.transformers.filter(t=>t.capacity>0)};const data=snapshot(known,now.date,now.time,'all',temperatureId);temperatureId=data.temperatureId;
  // Never invent capacity for an imported transformer. Demo is only offered when all are known.
  const ready=known.transformers.length>0&&known.transformers.length===inventory.transformers.length;$('#workspace-source option[value="demo"]').disabled=!ready;
  if(!ready)demo=false;$('#workspace-source').value=demo?'demo':'offline';$('#workspace-stats').innerHTML=energyStats(data,demo);
  $('#workspace-charts').innerHTML=dashboardHTML(data,known,'workspace',demo)+(ready?'':'<p class="section-note">填入所有变压器额定容量后才可查看演示遥测。没有容量时不生成模拟电耗。</p>');
}
function renderCycle(){if(!inventory)return;const c=inventory.cabinets[rotationIndex%inventory.cabinets.length];$('#workspace-rotation').innerHTML=`<div class="current-item"><div><b>${esc(c.code)}</b><small>${esc(c.category)} / ${c.circuits.length} 个开关</small></div><button data-cabinet="${esc(c.id)}">三维定位 ↗</button></div><p class="section-note">${rotationIndex+1} / ${inventory.cabinets.length} 面柜 · ${rotationPlaying?'2 秒轮播':'已暂停'} · 轮播不改变全室统计与三维视角</p>`;}
document.addEventListener('click',e=>{
  const target=e.target.closest('button');if(!target||!scene)return;
  if(target.hasAttribute('data-zone'))zone(target.dataset.zone);if(target.hasAttribute('data-cabinet'))cabinet(target.dataset.cabinet);if(target.hasAttribute('data-locate'))group(target.dataset.locate);if(target.hasAttribute('data-person'))person(target.dataset.person);
  if(target.hasAttribute('data-switch'))inspect(target.dataset.owner,target.dataset.switch);if(target.hasAttribute('data-inspect'))inspect(target.dataset.inspect);if(target.hasAttribute('data-close'))target.closest('dialog').close();
  if(target.hasAttribute('data-cycle')){rotationIndex=(rotationIndex+Number(target.dataset.cycle)+inventory.cabinets.length)%inventory.cabinets.length;rotationPlaying=false;$('#workspace-play').textContent='继续';renderCycle();}
  if(target.hasAttribute('data-expand')){const expanded=$('#workspace-root .scene-grid').classList.toggle('expanded');target.textContent=expanded?'收起沙盘 ↙':'放大沙盘 ↗';}
});
document.addEventListener('change',e=>{if(e.target.matches('[data-temperature-select]')){temperatureId=e.target.value;renderMetrics();}});
setInterval(()=>{if(scene&&rotationPlaying&&!document.hidden&&!document.querySelector('dialog[open]')&&!$('#workspace-rotation').matches(':hover')){rotationIndex=(rotationIndex+1)%inventory.cabinets.length;renderCycle();}},2000);
setInterval(syncPersonnelClock,60000);
if(saved)renderWorkspace();
