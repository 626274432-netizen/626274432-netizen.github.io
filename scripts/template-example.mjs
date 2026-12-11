import {emptyTables} from '../src/platform-schema.js';
import {TEAMS,CYCLE,addDays} from '../src/domain.js';
export function exampleTables(){
  const t=emptyTables();
  t.zones=[{id:'Z-HV',name:'高压配电区',level:'高压'},{id:'Z-LV',name:'生产低压区',level:'低压'}];
  t.transformers=[{id:'T-01',name:'1号变压器',zoneId:'Z-LV',capacity:1000,primaryKv:10,secondaryV:400,upstreamId:'S-HV-01'}];
  t.cabinets=[{id:'C-HV-01',code:'AH1',zoneId:'Z-HV',kind:'高压柜',voltage:10000,current:630},{id:'C-LV-01',code:'AA1',zoneId:'Z-LV',transformerId:'T-01',kind:'出线柜',voltage:400,current:1600},{id:'C-LV-02',code:'AA2',zoneId:'Z-LV',transformerId:'T-01',kind:'出线柜',voltage:400}];
  t.switches=[{id:'S-HV-01',cabinetId:'C-HV-01',number:'进线',spare:'否',voltage:10000,current:630},{id:'S-LV-01',cabinetId:'C-LV-01',number:'01',loadId:'L-01',spare:'否',voltage:400,current:100,breakingKa:50,poles:'3P'},{id:'S-LV-02',cabinetId:'C-LV-01',number:'02',spare:'是',voltage:400,current:63,poles:'3P'},{id:'S-LV-03',cabinetId:'C-LV-01',number:'03',spare:'否',voltage:400}];
  t.loads=[{id:'L-01',name:'示例循环水泵',type:'电动机',voltage:380,power:30,current:58,phase:'三相',pf:.86,start:'变频启动',note:'虚构示例；参数不构成选型建议'}];
  const roles=['值班长','操作监护人','停送电操作人','巡检员'];
  for(const team of TEAMS)for(let i=0;i<4;i++){const id='P-'+team.id+(i+1);t.people.push({id,name:'示例'+team.name+(i+1),team:team.name,roleName:roles[i]});t.certificates.push({id:'CERT-'+team.id+(i+1),personId:id,type:'高压电工作业',number:'DEMO-'+id,issued:'2025-01-01',expires:team.id==='B'&&i===3?'2026-10-29':'2027-10-22'});}
  const names={early:'早班',middle:'中班',night:'夜班',rest:'休息'};
  for(let d=0;d<8;d++)for(const team of TEAMS)t.roster.push({date:addDays('2026-10-22',d),team:team.name,shift:names[CYCLE[(d+team.offset)%8]]});
  t.points=[{id:'PT-01',targetType:'变压器',targetId:'T-01',metric:'有功功率',unit:'kW',protocol:'MQTT',gateway:'GW-01',address:'room/t01/power',scale:1,offset:0,interval:10},{id:'PT-02',targetType:'变压器',targetId:'T-01',metric:'A相温度',unit:'°C',protocol:'MQTT',gateway:'GW-01',address:'room/t01/temp_a',scale:1,offset:0,interval:10}];
  return t;
}
