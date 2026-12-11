import {FORMAT,SCHEMA,emptyTables} from './platform-schema.js';
import {unzipSync,strFromU8} from 'fflate';
import {XMLParser} from 'fast-xml-parser';

export function preflightZip(bytes){
  if(bytes.length>5*1024*1024)throw Error('文件超过 5 MB，请拆分或移除图片后重试。');
  const v=new DataView(bytes.buffer,bytes.byteOffset,bytes.byteLength);let end=-1;
  for(let i=bytes.length-22;i>=Math.max(0,bytes.length-65557);i--)if(v.getUint32(i,true)===0x06054b50){end=i;break;}
  if(end<0)throw Error('不是有效的 .xlsx 文件。请使用标准模板另存为 Excel 工作簿。');
  const count=v.getUint16(end+10,true);let pos=v.getUint32(end+16,true),total=0;
  if(count>200)throw Error('工作簿内容过多，请移除嵌入对象。');
  for(let i=0;i<count;i++){
    if(pos+46>bytes.length||v.getUint32(pos,true)!==0x02014b50)throw Error('工作簿压缩目录损坏。');
    const size=v.getUint32(pos+24,true),n=v.getUint16(pos+28,true),extra=v.getUint16(pos+30,true),comment=v.getUint16(pos+32,true);
    total+=size;if(size>12*1024*1024||total>25*1024*1024)throw Error('工作簿展开后过大，请拆分导入。');
    const name=new TextDecoder().decode(bytes.subarray(pos+46,pos+46+n));
    if(/vbaProject|externalLinks|embeddings/i.test(name))throw Error('请移除宏、外部链接和嵌入对象后上传。');
    pos+=46+n+extra+comment;
  }
}
const arr=v=>v===undefined?[]:Array.isArray(v)?v:[v];
const textNode=v=>typeof v==='object'?v?.['#text']??'':String(v??'');
const richText=v=>v?.t!==undefined?textNode(v.t):arr(v?.r).map(r=>textNode(r.t)).join('');
// Read OOXML by namespace-independent local names: Excel may choose any namespace prefix.
function sheetsFromZip(buffer){
  const files=unzipSync(new Uint8Array(buffer),{filter:f=>/\.xml$|\.rels$/.test(f.name)});
  const parser=new XMLParser({ignoreAttributes:false,removeNSPrefix:true,parseTagValue:false,parseAttributeValue:false,trimValues:false});
  const xml=name=>{if(!files[name])return {};const source=strFromU8(files[name]);if(/<!DOCTYPE|<!ENTITY/i.test(source))throw Error('工作簿包含不支持的 XML 实体声明。');return parser.parse(source);};
  const book=xml('xl/workbook.xml').workbook;if(!book)throw Error('缺少 Excel 工作簿结构。');
  const rels=arr(xml('xl/_rels/workbook.xml.rels').Relationships?.Relationship);
  const strings=arr(xml('xl/sharedStrings.xml').sst?.si).map(richText),styles=xml('xl/styles.xml').styleSheet;
  const formats=new Map(arr(styles?.numFmts?.numFmt).map(f=>[f['@_numFmtId'],f['@_formatCode']]));
  const dateStyles=arr(styles?.cellXfs?.xf).map(x=>{const id=Number(x['@_numFmtId']),format=(formats.get(String(id))||'').replace(/"[^"]*"|\[[^\]]*\]/g,'');return (id>=14&&id<=22)||/[yd]/i.test(format);});
  const date1904=['1','true'].includes(book.workbookPr?.['@_date1904']),sheets=new Map();
  for(const sheet of arr(book.sheets?.sheet)){
    const rel=rels.find(r=>r['@_Id']===sheet['@_id']);if(!rel||rel['@_TargetMode']==='External')throw Error('工作表引用无效。');
    const target=rel['@_Target'],name=target.startsWith('/')?target.slice(1):'xl/'+target.replace(/^\.\//,'');
    if(name.includes('..'))throw Error('不支持跨目录的工作表引用。');
    const ws=xml(name).worksheet;if(!ws)throw Error('找不到工作表：'+sheet['@_name']);
    if(ws.mergeCells||ws.hyperlinks)throw Error(sheet['@_name']+'包含合并单元格或超链接，请转换为普通单元格。');
    const rows=[];
    for(const row of arr(ws.sheetData?.row)){
      const n=Number(row['@_r']);if(n>5001)throw Error('工作表超出 5000 行限制。');const cells=new Map();
      for(const cell of arr(row.c)){
        const match=/^([A-Z]+)(\d+)$/.exec(cell['@_r']);if(!match)throw Error('单元格地址无效。');const col=[...match[1]].reduce((v,c)=>v*26+c.charCodeAt(0)-64,0);if(col>30)throw Error('工作表超出 30 列限制。');
        const type=cell['@_t'],raw=textNode(cell.v);let value=null,error=null;
        if('f' in cell)error='数据单元格不能包含公式，请粘贴为值。';
        else if(type==='e')error='单元格含 Excel 错误：'+raw;
        else if(type==='s')value=strings[Number(raw)]??null;
        else if(type==='inlineStr')value=richText(cell.is);
        else if(type==='str')value=raw;
        else if(type==='d')value=raw.slice(0,10);
        else if(raw!==''){
          if(dateStyles[Number(cell['@_s']||0)]){const d=new Date((Number(raw)-(date1904?24107:25569))*86400000);value=Number.isFinite(d.getTime())?d.toISOString().slice(0,10):raw;}
          else value=Number(raw);
        }
        cells.set(col,{value:typeof value==='string'?value.trim():value,error});
      }
      rows.push({n,cells});
    }
    sheets.set(sheet['@_name'],rows);
  }
  return sheets;
}
export async function readWorkbook(buffer,filename='上传文件.xlsx'){
  preflightZip(new Uint8Array(buffer));
  const sheets=sheetsFromZip(buffer),guide=sheets.get('填写说明');
  if(!guide||guide.find(r=>r.n===1)?.cells.get(2)?.value!==FORMAT)throw Error('缺少模板版本 POWERROOM/1.0。请下载本平台模板填写；旧表需要先做字段映射。');
  const tables=emptyTables(),issues=[];let recognized=0;
  for(const name of sheets.keys())if(name!=='填写说明'&&!Object.values(SCHEMA).some(d=>d.name===name))issues.push({level:'error',sheet:name,row:1,field:'工作表名称',message:'无法识别的工作表，请使用模板中的名称'});
  for(const [key,def]of Object.entries(SCHEMA)){
    const ws=sheets.get(def.name);if(!ws)continue;recognized++;
    const header=Array.from({length:30},(_,i)=>String(ws.find(r=>r.n===1)?.cells.get(i+1)?.value??'').trim());
    const seen=new Set();for(const h of header)if(h){if(seen.has(h))issues.push({level:'error',sheet:def.name,row:1,field:h,message:'表头重复'});seen.add(h);}
    for(const c of def.columns)if(!header.includes(c.label)&&c.required)issues.push({level:'error',sheet:def.name,row:1,field:c.label,message:'缺少必填列'});
    for(const h of header)if(h&&!def.columns.some(c=>c.label===h))issues.push({level:'error',sheet:def.name,row:1,field:h,message:'无法识别的列名，请使用模板表头'});
    for(const {n,cells}of ws){
      if(n===1)continue;
      const data={_source:filename+' / '+def.name+'!'+n,_row:n};let nonempty=false;
      for(const c of def.columns){const index=header.indexOf(c.label);if(index<0){data[c.key]=null;continue;}
        const cell=cells.get(index+1);data[c.key]=cell?.value??null;
        if(cell?.error){nonempty=true;issues.push({level:'error',sheet:def.name,row:n,field:c.label,message:cell.error});}
        if(data[c.key]!==null&&data[c.key]!=='')nonempty=true;
      }
      if(nonempty)tables[key].push(data);
    }
  }
  if(!recognized)throw Error('未发现标准数据工作表。');
  return {tables,issues,filename,present:Object.keys(SCHEMA).filter(k=>sheets.has(SCHEMA[k].name))};
}
const validDate=v=>/^\d{4}-\d{2}-\d{2}$/.test(v)&&Number.isFinite(Date.parse(v+'T00:00:00Z'))&&new Date(v+'T00:00:00Z').toISOString().slice(0,10)===v;
export function validateTables(input,previousIssues=[]){
  const tables=structuredClone(input),issues=[...previousIssues];
  const issue=(key,r,field,message,level='error')=>issues.push({level,sheet:SCHEMA[key].name,row:r?._row||1,field,message});
  const maps={};
  for(const [key,def]of Object.entries(SCHEMA)){
    maps[key]=new Map();
    for(const r of tables[key]){
      for(const c of def.columns){let v=r[c.key];if(v===undefined||v===null||v===''){r[c.key]=null;if(c.required)issue(key,r,c.label,'必填项为空');continue;}
        if(['positive','nonnegative','ratio','number'].includes(c.type)){
          const num=typeof v==='number'?v:(/^-?\d+(\.\d+)?$/.test(v)?Number(v):NaN);
          if(!Number.isFinite(num)||(c.type==='positive'&&num<=0)||(c.type==='nonnegative'&&num<0)||(c.type==='ratio'&&(num<=0||num>1)))issue(key,r,c.label,'请输入有效数值，单位按表头；不得把单位写入数字格');
          r[c.key]=num;
        }else {v=String(v).trim();r[c.key]=v;if(v.length>200)issue(key,r,c.label,'内容超过 200 个字符');
          if(c.type==='id'&&!/^[A-Za-z0-9][A-Za-z0-9_.-]{0,63}$/.test(v))issue(key,r,c.label,'ID 使用 1–64 位英文字母、数字、下划线、短横线或点');
          if(c.type==='enum'&&!c.options.includes(v))issue(key,r,c.label,'请选择：'+c.options.join('、'));
          if(c.type==='date'&&!validDate(v))issue(key,r,c.label,'请输入有效日期 YYYY-MM-DD');
        }
      }
      if(r.id){if(maps[key].has(r.id))issue(key,r,'ID','编号重复：'+r.id);else maps[key].set(r.id,r);}
    }
  }
  if(!tables.zones.length)issue('zones',null,'分区ID','至少填写一个分区');
  if(!tables.cabinets.length)issue('cabinets',null,'柜体ID','至少填写一面柜体；未知负载可保持为空');
  for(const z of tables.zones)if(['all','room','equipment','office'].includes(z.id))issue('zones',z,'分区ID','该编号为系统保留，请换用其他编号');
  for(const t of tables.transformers)if(t.id?.startsWith('UNBOUND-'))issue('transformers',t,'变压器ID','UNBOUND- 前缀为系统保留');
  if(tables.cabinets.length>500||tables.zones.length>20||tables.transformers.length>60||tables.people.length>100)issue('cabinets',null,'数量','本地版限 500 面柜、20 个分区、60 台变压器、100 名人员');
  const ref=(key,r,field,target)=>{if(r[field]&&!maps[target].has(r[field]))issue(key,r,defLabel(key,field),'找不到引用的'+SCHEMA[target].name+'：'+r[field]);};
  for(const t of tables.transformers){ref('transformers',t,'zoneId','zones');ref('transformers',t,'upstreamId','switches');const s=maps.switches.get(t.upstreamId);if(s&&(s.spare==='是'||s.loadId))issue('transformers',t,'上级开关ID','该上级开关已标记备用或另有负载绑定，请核实');}
  for(const c of tables.cabinets){ref('cabinets',c,'zoneId','zones');ref('cabinets',c,'transformerId','transformers');if(c.transformerId&&maps.transformers.get(c.transformerId)?.zoneId!==c.zoneId)issue('cabinets',c,'所属变压器ID','与变压器所在分区不一致；请核对分区');}
  const supplied=new Map();for(const s of tables.switches){ref('switches',s,'cabinetId','cabinets');ref('switches',s,'loadId','loads');if(s.spare==='是'&&s.loadId)issue('switches',s,'负载ID','备用开关不能同时绑定负载');if(s.loadId){if(supplied.has(s.loadId))issue('switches',s,'负载ID','该负载已有开关关联；多电源需后续显式拓扑配置');supplied.set(s.loadId,s.id);}}
  for(const l of tables.loads)if(!supplied.has(l.id))issue('loads',l,'负载ID','尚未关联开关，仅保留在负载台账','warning');
  for(const c of tables.cabinets){const count=tables.switches.filter(s=>s.cabinetId===c.id).length;if(count>40)issue('cabinets',c,'柜体ID','单柜超过40条开关，请核实柜体划分');if(!count)issue('cabinets',c,'柜体ID','未填写开关明细，仍生成该柜体','warning');}
  for(const c of tables.certificates){ref('certificates',c,'personId','people');if(c.issued&&c.expires&&c.issued>c.expires)issue('certificates',c,'到期日','到期日不能早于生效日');if(c.review&&(c.review<c.issued||c.review>c.expires))issue('certificates',c,'复审到期日','复审日期应在生效日和到期日之间');}
  for(const p of tables.people)if(!tables.certificates.some(c=>c.personId===p.id))issue('people',p,'人员ID','未录入证件，资格待核实','warning');
  const dates=new Map();for(const r of tables.roster){if(!dates.has(r.date))dates.set(r.date,[]);dates.get(r.date).push(r);}
  for(const records of dates.values()){const teams=new Set(records.map(r=>r.team)),shifts=new Set(records.map(r=>r.shift));if(records.length!==4||teams.size!==4||shifts.size!==4)issue('roster',records[0],'班次','每个排班日须四班各一行，早、中、夜、休各一班');}
  if(tables.roster.length&&!tables.people.length)issue('roster',null,'班组','已导入班次，但尚未录入人员','warning');
  const units={'累计电能':'kWh','有功功率':'kW','线电压':'V','线电流':'A','功率因数':'1','A相温度':'°C','B相温度':'°C','C相温度':'°C','开关位置':'1'};
  const pointTargets={'变压器':'transformers','柜体':'cabinets','开关':'switches'},pointKeys=new Set();
  for(const p of tables.points){if(pointTargets[p.targetType])ref('points',p,'targetId',pointTargets[p.targetType]);if(units[p.metric]!==p.unit)issue('points',p,'原始单位','该测量项标准单位为 '+units[p.metric]);if(p.metric==='开关位置'&&p.targetType!=='开关')issue('points',p,'对象类型','开关位置只能映射到开关');const key=p.targetType+'/'+p.targetId+'/'+p.metric;if(pointKeys.has(key))issue('points',p,'测量项','同一对象同一测量项重复');pointKeys.add(key);}
  // Electrical edges are explicit. Do not infer connections from names or colours.
  const edges=new Map(),link=(a,b)=>{if(!edges.has(a))edges.set(a,[]);edges.get(a).push(b);};
  for(const c of tables.cabinets)if(c.transformerId)link('T:'+c.transformerId,'C:'+c.id);
  for(const s of tables.switches)link('C:'+s.cabinetId,'S:'+s.id);
  for(const t of tables.transformers)if(t.upstreamId)link('S:'+t.upstreamId,'T:'+t.id);
  const visited=new Set(),active=new Set();let cycle=false;const visit=n=>{if(active.has(n)){cycle=true;return;}if(visited.has(n))return;visited.add(n);active.add(n);for(const next of edges.get(n)||[])visit(next);active.delete(n);};for(const n of edges.keys())visit(n);
  if(cycle)issue('transformers',null,'上级开关ID','已填写的供电关联形成循环，请核实上下级关系');
  return {tables,issues,valid:!issues.some(i=>i.level==='error')};
}
const defLabel=(key,field)=>SCHEMA[key].columns.find(c=>c.key===field)?.label||field;
export function mergeWorkbook(base,parsed){const tables=structuredClone(base);for(const key of parsed.present)tables[key]=parsed.tables[key];return validateTables(tables,parsed.issues);}
