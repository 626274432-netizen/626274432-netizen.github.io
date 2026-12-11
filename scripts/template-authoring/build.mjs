import fs from 'node:fs/promises';
import path from 'node:path';
import {fileURLToPath} from 'node:url';
import {Workbook,SpreadsheetFile} from '@oai/artifact-tool';
import {SCHEMA,KINDS,FORMAT} from '../../src/platform-schema.js';
import {exampleTables} from '../template-example.mjs';
const root=path.resolve(path.dirname(fileURLToPath(import.meta.url)),'../..'),out=path.join(root,'outputs/platform-v1');
const example=exampleTables(),letter=n=>{let s='';for(n++;n;n=Math.floor((n-1)/26))s=String.fromCharCode(65+(n-1)%26)+s;return s;};
await fs.mkdir(out,{recursive:true});
for(const kind of Object.keys(KINDS)){
  const wb=Workbook.create(),guide=wb.worksheets.add('填写说明');guide.showGridLines=false;guide.tabColor='#8B9994';
  const definitions=Object.entries(SCHEMA).filter(([,d])=>kind==='example'||d.kind===kind);
  guide.getRange('A1:B4').values=[['模板版本',FORMAT],['模板类别',KINDS[kind]],['填写方式','第1行为表头，第2行起填写；不要合并单元格或修改工作表名。'],['数据范围',kind==='example'?'全部数据为虚构示例；请勿当作现场台账。':'空白数据格保持为空；颜色仅表示类别，不表示带电状态。']];
  guide.getRange('A6:E6').values=[['工作表','字段名称','是否必填','填写示例','填写要求']];
  const dictionary=definitions.flatMap(([,d])=>d.columns.map(c=>[d.name,c.label,c.required?'是':'否',String(c.example),c.note||(c.options?'请选择：'+c.options.join('、'):'按现场台账填写')]));
  guide.getRange(`A7:E${dictionary.length+6}`).values=dictionary;
  guide.getRange(`A1:E${dictionary.length+6}`).format.font={name:'Arial',size:10,color:'#263C38'};
  guide.getRange(`A1:E${dictionary.length+6}`).format.rowHeight=29;
  guide.getRange(`A1:E${dictionary.length+6}`).format.verticalAlignment='center';
  guide.getRange('A1:A4').format.font.bold=true;guide.getRange('A6:E6').format={fill:'#284E48',font:{color:'#FFFFFF',bold:true},rowHeight:30};
  for(const [col,width]of [['A',16],['B',76],['C',12],['D',25],['E',66]])guide.getRange(`${col}1:${col}${dictionary.length+6}`).format.columnWidth=width;
  guide.getRange(`E7:E${dictionary.length+6}`).format.wrapText=true;guide.freezePanes.freezeRows(6);
  for(const [key,def]of definitions){
    const sheet=wb.worksheets.add(def.name),end=letter(def.columns.length-1);sheet.showGridLines=false;sheet.tabColor=def.color;
    sheet.getRange(`A1:${end}1`).values=[def.columns.map(c=>c.label)];
    sheet.getRange(`A1:${end}201`).format.font={name:'Arial',size:10,color:'#263C38'};
    sheet.getRange(`A1:${end}201`).format.rowHeight=27;
    sheet.getRange(`A1:${end}201`).format.verticalAlignment='center';
    sheet.getRange(`A1:${end}1`).format={fill:def.color,font:{bold:true,color:'#FFFFFF'},rowHeight:39,wrapText:true};
    def.columns.forEach((c,i)=>{const a=letter(i),range=sheet.getRange(`${a}2:${a}201`);sheet.getRange(`${a}1:${a}201`).format.columnWidth=c.key==='note'||c.key==='address'?42:c.key==='name'||c.key==='model'?26:22;
      if(c.required)range.format.fill='#FFF9EB';
      if(c.type==='date')range.setNumberFormat('yyyy-mm-dd');else if(['positive','nonnegative','ratio','number'].includes(c.type))range.setNumberFormat('0.00');else range.setNumberFormat('@');
      if(c.options)range.dataValidation={rule:{type:'list',values:c.options}};
    });
    sheet.freezePanes.freezeRows(1);sheet.freezePanes.freezeColumns(1);
    if(kind==='example')sheet.getRange(`A2:${end}${example[key].length+1}`).values=example[key].map(r=>def.columns.map(c=>r[c.key]===undefined?null:c.type==='date'?new Date(r[c.key]+'T00:00:00Z'):r[c.key]));
  }
  wb.recalculate();
  const errors=await wb.inspect({kind:'match',searchTerm:'#REF!|#DIV/0!|#VALUE!|#NAME\\?|#NUM!|#N/A',options:{useRegex:true,maxResults:20},summary:'模板公式错误检查'});
  console.log(kind,errors.ndjson);
  for(const sheet of [guide,...definitions.map(([,d])=>wb.worksheets.getItem(d.name))]){
    const end=sheet.name==='填写说明'?'E':letter(definitions.find(([,d])=>d.name===sheet.name)[1].columns.length-1);
    const preview=await wb.render({sheetName:sheet.name,range:`A1:${end}${sheet.name==='填写说明'?10:6}`,scale:1,format:'png'});
    await fs.writeFile(path.join(out,`${kind}-${sheet.name}.png`),new Uint8Array(await preview.arrayBuffer()));
  }
  const file=path.join(out,`${kind}.xlsx`);await (await SpreadsheetFile.exportXlsx(wb)).save(file);
  await fs.copyFile(file,path.join(root,'public/templates',`${kind}.xlsx`));
  console.log('SAVED',file);
}
