// Logical arrangement only. Locations do not imply electrical connections.
export const ZONES=[
  {id:'high',name:'01 高压配电区',category:'高压配电',x:-33,z:-11,w:20,d:34,color:'#dce8ee',voltage:'高压 / 3 个高压段'},
  {id:'crystal',name:'02 拉晶低压配电区',category:'拉晶配电',x:1.5,z:-5,w:43,d:46,color:'#e5ede8',voltage:'低压 / 12 个变压器分组'},
  {id:'power',name:'03 动力低压配电区',category:'动力配电',x:37,z:-5,w:24,d:46,color:'#e8e7ed',voltage:'低压 / 6 个变压器分组'},
  {id:'lower',name:'04 下级动力柜区',category:'下级动力柜',x:-33,z:14.5,w:20,d:11,color:'#e8eee9',voltage:'下级配电 / 4 面柜'},
  {id:'office',name:'05 运维值班室',category:null,x:-33,z:28.5,w:20,d:11,color:'#eee6d8',voltage:'四班三倒 / 4 人当班'}
];
export function buildLayout(inventory){
  const counts={};const groups=inventory.groups.map(g=>{
    const index=counts[g.category]||0;counts[g.category]=index+1;
    let x,z,w,d;
    if(g.category==='高压配电'){x=-33;z=-22+index*11;w=19;d=9.4;}
    else if(g.category==='拉晶配电'){x=-12.5+(index%3)*14;z=-22+Math.floor(index/3)*11;w=12.3;d=9.4;}
    else if(g.category==='动力配电'){x=31+(index%2)*12;z=-21+Math.floor(index/2)*14;w=10.8;d=12;}
    else{x=-33;z=14.5;w=19;d=9;}
    return {...g,x,z,w,d,zone:ZONES.find(z=>z.category===g.category).id};
  });
  const cabinets=inventory.cabinets.map(c=>{
    const g=groups.find(g=>g.id===c.group),siblings=inventory.cabinets.filter(x=>x.group===g.id),i=siblings.indexOf(c);
    let x,z;
    if(g.category==='高压配电'){x=g.x-7.4+i*1.95;z=g.z;}
    else if(g.category==='下级动力柜'){x=g.x-6+i*3.6;z=g.z-1;}
    else{x=g.x-g.w/2+3.65+(i%6)*1.08;z=g.z-1.5+Math.floor(i/6)*3.0;}
    return {...c,x,z,zone:g.zone};
  });
  const transformers=inventory.transformers.map(t=>{
    const g=groups.find(g=>g.id===t.id);
    return {...t,x:g.x-g.w/2+1.45,z:g.z-1.8,group:g.id,zone:g.zone};
  });
  return {zones:ZONES,groups,cabinets,transformers,bounds:{x:3,z:3,w:98,d:70},switchCount:cabinets.reduce((n,c)=>n+c.circuits.length,0)};
}
