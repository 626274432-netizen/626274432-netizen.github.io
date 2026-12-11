"""Read the original workbook without changing it; emit the prototype inventory."""
import json, re, sys
import openpyxl
from pathlib import Path

source=Path(sys.argv[1])
w=openpyxl.load_workbook(source, data_only=True, keep_links=False)
groups=[]; cabinets=[]; transformers=[]
def val(s,r,c):
    v=s.cell(r,c).value
    return str(v).strip() if v is not None else ''
def cabinet(g,code,kind,circuits,ref):
    item={'id':g['id']+'/'+code,'code':code,'group':g['id'],'kind':kind,'circuits':circuits,'source':ref}
    cabinets.append(item);return item
def circuit(id,number,load,ref):
    return {'id':id,'number':number,'load':load or None,'spare':bool(re.fullmatch(r'#?\d*备用',load or '')),'linkedCabinet':None,'source':ref,'switchState':'unknown','voltage':None,'current':None,'power':None}
s=w['高压段']
for r,gid in [(1,'E10'),(5,'E1'),(9,'E2')]:
    g={'id':gid,'title':gid+' 高压段','category':'高压配电','transformer':None};groups.append(g)
    for c in range(1,9):
        code=val(s,r+1,c)
        if not code:continue
        load=val(s,r+2,c)
        cc=circuit(gid+'/'+code+'/main','主开关',load,f'高压段!{s.cell(r+2,c).coordinate}')
        cc['rating']=val(s,r+3,c)
        cabinet(g,code,'高压柜',[cc],f'高压段!{s.cell(r+1,c).coordinate}')
for sn,category in [('拉晶低压低总表','拉晶配电'),('动力低压低总表','动力配电')]:
    s=w[sn]; titles=[r for r in range(1,s.max_row+1) if '负荷分配' in val(s,r,1)]
    for i,r in enumerate(titles):
        gid=val(s,r,1).split('负荷分配')[0].strip();end=titles[i+1] if i+1<len(titles) else s.max_row+1
        g={'id':gid,'title':gid+' '+category,'category':category,'transformer':gid,'ats':any(val(s,rr,c)=='ATS' for rr in [r+1] for c in range(1,s.max_column+1))};groups.append(g)
        transformers.append({'id':gid,'capacity':3150,'unit':'kVA','upstream':{'35TD':'E10/AH6','D2TD':'E10/AH8'}.get(gid),'source':f'{sn}!A{r+1}'})
        for c in range(2,s.max_column+1):
            code=val(s,r+1,c)
            if not re.fullmatch(r'\d+A{1,2}\d+',code):continue
            content=val(s,r+2,c);kind='进线柜' if '进线' in content else 'APF柜' if 'APF' in content else '出线柜';circuits=[]
            if kind=='进线柜':circuits=[circuit(gid+'/'+code+'/incoming','进线开关',None,f'{sn}!{s.cell(r+2,c).coordinate}')]
            elif kind=='出线柜':
                for rr in range(r+2,end):
                    number=val(s,rr,c)
                    if not number.isdigit():continue
                    load=val(s,rr,c+1)
                    cc=circuit(gid+'/'+code+f'/r{rr}',number,load,f'{sn}!{s.cell(rr,c).coordinate}')
                    if gid=='D2TD' and code=='2AA6' and number=='4':cc['linkedCabinet']='LOWER/1AD2'
                    if gid=='D2TD' and code=='2AA12' and number=='4':cc['linkedCabinet']='LOWER/BAP4'
                    circuits.append(cc)
            cabinet(g,code,kind,circuits,f'{sn}!{s.cell(r+1,c).coordinate}')
s=w['动力柜']
g={'id':'LOWER','title':'下级动力柜','category':'下级动力柜','transformer':None};groups.append(g)
for start,col,count,code in [(2,1,16,'BAP3'),(2,6,16,'BAP4'),(2,11,10,'HLAP1'),(20,1,13,'1AD2')]:
    circuits=[]
    for r in range(start,start+count):
        cc=circuit('LOWER/'+code+f'/r{r}',val(s,r,col+1),val(s,r,col+3),f'动力柜!{s.cell(r,col+1).coordinate}')
        power=re.search(r'[\d.]+',val(s,r,col+4));cc['power']=float(power[0]) if power else None
        circuits.append(cc)
    cabinet(g,code,'动力柜',circuits,f'动力柜!{s.cell(start,col).coordinate}')
out={'sourceName':source.name,'groups':groups,'cabinets':cabinets,'transformers':transformers,'layout':'逻辑布局示意，非现场测绘','version':1}
assert len(cabinets)==158
assert len(transformers)==18
for category,expected in [('拉晶配电',250),('动力配电',198),('下级动力柜',55)]:
    ids={g['id'] for g in groups if g['category']==category}
    n=sum(len(c['circuits']) for c in cabinets if c['group'] in ids and c['kind'] not in ['进线柜'])
    assert n==expected,(category,n)
Path('public/equipment.json').write_text(json.dumps(out,ensure_ascii=False,indent=2))
print(json.dumps({'cabinets':len(cabinets),'transformers':len(transformers),'groups':len(groups)},ensure_ascii=False))
