import * as THREE from 'three';
import {OrbitControls} from 'three/addons/controls/OrbitControls.js';
import {CSS2DRenderer,CSS2DObject} from 'three/addons/renderers/CSS2DRenderer.js';
import {TEAMS,certStatus,canAssign,escapeHtml} from './domain.js';

export class PowerScene {
  constructor(container,handlers){
    this.el=container;this.handlers=handlers;this.people=[];this.selectables=[];this.task=false;this.focusMode='all';
    this.scene=new THREE.Scene();this.scene.background=new THREE.Color('#e8eeed');
    this.camera=new THREE.PerspectiveCamera(38,1,.1,180);this.camera.position.set(13,22,29);
    this.renderer=new THREE.WebGLRenderer({antialias:true,alpha:false});this.renderer.setPixelRatio(Math.min(window.devicePixelRatio,1.7));this.renderer.shadowMap.enabled=true;this.renderer.shadowMap.type=THREE.PCFSoftShadowMap;this.renderer.outputColorSpace=THREE.SRGBColorSpace;this.renderer.setClearColor('#e8eeed');container.appendChild(this.renderer.domElement);
    this.labels=new CSS2DRenderer();this.labels.domElement.className='scene-labels';container.appendChild(this.labels.domElement);
    this.leaders=document.createElementNS('http://www.w3.org/2000/svg','svg');this.leaders.setAttribute('class','label-leaders');container.appendChild(this.leaders);
    this.controls=new OrbitControls(this.camera,this.renderer.domElement);this.controls.target.set(0,0,0);this.controls.enableDamping=true;this.controls.minDistance=8;this.controls.maxDistance=65;this.controls.maxPolarAngle=Math.PI/2.15;this.controls.minPolarAngle=.18;
    this.scene.add(new THREE.HemisphereLight('#ffffff','#91a19a',2.3));const light=new THREE.DirectionalLight('#fff4dc',3.2);light.position.set(-10,25,15);light.castShadow=true;light.shadow.mapSize.set(2048,2048);Object.assign(light.shadow.camera,{left:-28,right:28,top:25,bottom:-25,near:1,far:70});light.shadow.normalBias=.04;this.scene.add(light);
    this.world=new THREE.Group();this.scene.add(this.world);this.makeRoom();this.equipmentGroup=new THREE.Group();this.world.add(this.equipmentGroup);this.peopleGroup=new THREE.Group();this.world.add(this.peopleGroup);
    this.ray=new THREE.Raycaster();this.pointer=new THREE.Vector2();let down=null;
    this.renderer.domElement.addEventListener('pointerdown',e=>{down=[e.clientX,e.clientY];});
    this.renderer.domElement.addEventListener('pointerup',e=>{if(!down||Math.hypot(e.clientX-down[0],e.clientY-down[1])>5)return;const b=this.renderer.domElement.getBoundingClientRect();this.pointer.set((e.clientX-b.left)/b.width*2-1,-(e.clientY-b.top)/b.height*2+1);this.ray.setFromCamera(this.pointer,this.camera);const hit=this.ray.intersectObjects(this.selectables,true)[0];if(hit){let o=hit.object;while(o&&!o.userData.type)o=o.parent;if(o?.userData.type==='person')this.handlers.onPerson(o.userData.id);if(o?.userData.type==='cabinet')this.handlers.onCabinet(o.userData.id);}});
    this.resizeObserver=new ResizeObserver(()=>this.resize());this.resizeObserver.observe(container);this.clock=new THREE.Clock();this.animate();
  }
  material(color,extra={}){return new THREE.MeshStandardMaterial({color,roughness:.7,metalness:.05,...extra});}
  box(parent,x,y,z,w,h,d,color,extra={}){const mesh=new THREE.Mesh(new THREE.BoxGeometry(w,h,d),this.material(color,extra));mesh.position.set(x,y,z);mesh.castShadow=true;mesh.receiveShadow=true;parent.add(mesh);return mesh;}
  cylinder(parent,x,y,z,r,h,color){const m=new THREE.Mesh(new THREE.CylinderGeometry(r,r,h,20),this.material(color));m.position.set(x,y,z);m.castShadow=true;parent.add(m);return m;}
  text(parent,text,x,y,z,cls='room-label',onClick){const d=document.createElement(onClick?'button':'div');d.className=cls;d.textContent=text;if(onClick){d.type='button';d.addEventListener('click',e=>{e.stopPropagation();onClick();});}const l=new CSS2DObject(d);l.position.set(x,y,z);parent.add(l);return l;}
  makeRoom(){
    const p=this.world;
    this.box(p,0,-.35,0,34,.6,18,'#c7d4d0');this.box(p,-9,0,0,11,.15,13,'#e5ded0');this.box(p,7.2,0,0,20,.15,13,'#e0e8e5');
    this.box(p,-9,1.5,-6.5,11,3,.15,'#e9e9df');this.box(p,-14.5,.65,0,.16,1.3,13,'#d7e0dc');this.box(p,-3.5,.65,-4,.16,1.3,5,'#d7e0dc');
    this.box(p,7,1.1,-6.5,20,2.2,.12,'#d5dfdc');this.box(p,16.9,.5,0,.12,1,13,'#ccd9d5');
    for(let x=-16;x<=16;x+=2)this.box(p,x,.08,7.1,.025,.008,1.2,'#a8bab2');
    this.box(p,-9,2,-6.38,7,1.35,.06,'#2c5358');
    for(let j=0;j<3;j++)this.box(p,-11.5+j*2.1,2,-6.32,1.7,.85,.03,j===0?'#559089':j===1?'#7094a4':'#adab84');
    this.text(p,'运维值班室',-9,3.9,-6.3);this.text(p,'交接 / 值守 / 待命',-9,3.25,-6.3,'room-sub');
    for(const x of [-11.8,-7.8]){
      this.box(p,x,.8,-3.7,3.2,.14,1.5,'#b1a68e');for(const dx of [-1.25,1.25])this.box(p,x+dx,.4,-3.7,.1,.8,1.15,'#566a68');
      this.box(p,x,1.3,-4.0,1.25,.75,.1,'#254751');this.box(p,x,1.31,-3.93,1.1,.6,.02,'#498c96');this.box(p,x,1.01,-4,.12,.25,.15,'#4a6063');this.box(p,x,1,-3.3,.8,.035,.25,'#485f60');
      this.cylinder(p,x,.5,-2.25,.42,.12,'#40666b');this.box(p,x,.85,-1.92,.75,.65,.12,'#40666b');this.cylinder(p,x,.25,-2.25,.07,.4,'#677c7b');
    }
    this.box(p,-11.8,.42,3,3.7,.55,1.4,'#76938e');this.box(p,-11.8,.93,3.6,3.7,.7,.2,'#64847e');this.box(p,-11.8,.2,3,3.5,.2,1.25,'#495f5d');
    this.box(p,-6.3,.65,2.1,2.5,.15,1.5,'#c8b799');this.box(p,-6.3,.32,2.1,.18,.64,.8,'#647874');
    for(const x of [-7,-5.7]){this.cylinder(p,x,.4,3.3,.35,.15,'#7c9892');this.box(p,x,.7,3.6,.6,.5,.1,'#7c9892');}
    this.box(p,-13.8,.95,-5.3,.85,1.9,1,'#95aaa5');this.box(p,-13.8,1.1,-4.78,.66,.9,.02,'#b9c9c0');
    this.box(p,-4.2,.6,4.8,.65,1.2,.65,'#e5e9e4');this.cylinder(p,-4.2,1.5,4.8,.23,.6,'#75b1bd');
    this.cylinder(p,-13.6,.25,5.4,.35,.5,'#c4aa8c');const plant=new THREE.Mesh(new THREE.SphereGeometry(.6,9,7),this.material('#6d947b'));plant.scale.y=1.4;plant.position.set(-13.6,1.1,5.4);p.add(plant);
    this.box(p,-3.4,.11,3.4,.9,.03,3,'#7fa59c');
    this.text(p,'值班室与设备区均为逻辑布局示意',0,.2,8.1,'floor-note');
  }
  clearGroup(group){group.traverse(o=>{if(o.element)o.element.remove();if(o.geometry)o.geometry.dispose();if(o.material){if(Array.isArray(o.material))o.material.forEach(x=>x.dispose());else o.material.dispose();}});group.clear();}
  setEquipment(group,cabinets){
    this.selectables=this.selectables.filter(x=>x.userData.type!=='cabinet');this.clearGroup(this.equipmentGroup);this.cabinetObjects=new Map();
    this.text(this.equipmentGroup,group.title,7.5,3.2,-6.3);this.text(this.equipmentGroup,`${cabinets.length} 面柜 · 蓝色柜体 / 绿色开关`,7.5,2.7,-6.3,'room-sub');
    cabinets.forEach((cab,i)=>{
      const cols=cabinets.length>12?8:6;const x=3+(i%cols)*1.55;const z=-4+Math.floor(i/cols)*3.2;
      const cg=new THREE.Group();cg.position.set(x,0,z);cg.userData={type:'cabinet',id:cab.id};this.equipmentGroup.add(cg);this.cabinetObjects.set(cab.id,cg);this.selectables.push(cg);
      this.box(cg,0,1.3,0,1.23,2.6,.95,'#468b9e');this.box(cg,0,1.3,.49,1.08,2.35,.05,'#78a6b0');this.box(cg,0,2.12,.53,.67,.32,.02,'#274e59');this.box(cg,0,2.13,.55,.5,.18,.02,'#8dc4c3');
      const n=Math.min(cab.circuits.length,8);for(let j=0;j<n;j++){const y=1.75-j*.19;this.box(cg,-.05,y,.54,.66,.14,.04,'#32947c');this.box(cg,.32,y,.58,.07,.08,.02,'#bbd3cb');}
      this.box(cg,.44,1.25,.55,.035,.32,.045,'#e3dfcc');
      for(let j=0;j<3;j++)this.box(cg,0,.27+j*.09,.53,.72,.025,.01,'#4c7b85');
      this.text(cg,cab.code,0,2.98,0,'cab-label',()=>this.handlers.onCabinet(cab.id));
    });
    if(group.transformer){this.box(this.equipmentGroup,.2,.9,-3,1.7,1.8,1.6,'#9a8bad');for(let j=0;j<3;j++){this.cylinder(this.equipmentGroup,-.3+j*.5,1.2,-2.1,.19,1,'#bd9374');}this.text(this.equipmentGroup,group.transformer+' · 3150 kVA',.2,2.3,-3,'transformer-label');}
    if(group.ats)this.text(this.equipmentGroup,'ATS 装置 · 切换关系待核实',1.2,.3,6,'floor-note');
    this.inspectionPoints=cabinets.slice(0,Math.min(5,cabinets.length)).map((c,i)=>{const v=this.cabinetObjects.get(c.id).position;return {x:v.x,z:v.z+1.45,code:c.code};});
    this.setTask(false);this.resetPeople();
  }
  makePerson(p,date){
    const g=new THREE.Group();g.userData={type:'person',id:p.id};const team=TEAMS.find(t=>t.id===p.team);const color=canAssign(p,date)?team.color:'#7c8788';
    const hips=this.box(g,0,.53,0,.46,.26,.3,'#304f57');
    const body=this.box(g,0,.92,0,.53,.62,.32,color);this.box(g,0,1.02,.17,.54,.065,.02,'#e8d78f');this.box(g,-.13,1.14,.17,.045,.18,.02,'#e8d78f');this.box(g,.13,1.14,.17,.045,.18,.02,'#e8d78f');
    const legs=[];for(const x of [-.14,.14]){const leg=new THREE.Group();leg.position.set(x,.53,0);g.add(leg);this.box(leg,0,-.23,0,.17,.46,.18,'#304f57');this.box(leg,0,-.44,.065,.19,.14,.3,'#283f42');legs.push(leg);}
    const arms=[];for(const x of [-.35,.35]){const arm=new THREE.Group();arm.position.set(x,1.15,0);g.add(arm);this.box(arm,0,-.2,0,.15,.42,.17,color);this.box(arm,0,-.45,0,.13,.12,.13,'#d8ae8d');arms.push(arm);}
    const head=new THREE.Mesh(new THREE.SphereGeometry(.22,16,12),this.material('#d8ae8d'));head.position.set(0,1.45,0);g.add(head);
    const hat=new THREE.Mesh(new THREE.SphereGeometry(.25,16,10,0,Math.PI*2,0,Math.PI/2),this.material('#f1d180'));hat.position.set(0,1.54,0);g.add(hat);this.cylinder(g,0,1.54,.04,.29,.035,'#efc76f');
    for(const x of [-.075,.075])this.box(g,x,1.47,.2,.025,.03,.02,'#444039');
    const status=certStatus(p,date);const elem=document.createElement('button');elem.type='button';elem.className=`person-label ${status.level}`;elem.innerHTML=`<span><i style="background:${team.color}"></i>${escapeHtml(p.name)}<em>${escapeHtml(p.roleName)}</em></span><div class="expiry-line">有效期至 ${escapeHtml(p.expires)}</div><small>高压证 · ${escapeHtml(status.label)}</small>`;elem.addEventListener('click',()=>this.handlers.onPerson(p.id));
    const label=new CSS2DObject(elem);label.position.set(0,2.2,0);g.add(label);
    return {p,g,legs,arms,label,valid:status.valid,point:0,wait:0,moving:false};
  }
  setPeople(people,date){this.selectables=this.selectables.filter(x=>x.userData.type!=='person');this.clearGroup(this.peopleGroup);this.people=people.map(p=>this.makePerson(p,date));for(const p of this.people){this.peopleGroup.add(p.g);this.selectables.push(p.g);}this.resetPeople();}
  resetPeople(){const poses={leader:[-10.5,-1],monitor:[-8,4.1],operator:[-5.5,.3],inspector:[-2,4.2]};const points=this.inspectionPoints||[];this.people.forEach(a=>{const xy=poses[a.p.role];a.g.position.set(xy[0],.15,xy[1]);a.point=0;a.wait=0;a.path=a.p.role==='inspector'?[{x:-2,z:4.2},{x:1.7,z:4.2},...(points.length?[{x:1.7,z:points[0].z},...points,{x:1.7,z:points[points.length-1].z}]:[]),{x:1.7,z:4.2},{x:-2,z:4.2}]:[];});}
  setTask(on){this.task=on;this.people.filter(a=>['operator','monitor'].includes(a.p.role)).forEach(a=>{a.point=0;a.wait=0;a.path=on?[{x:-3,z:4.3},{x:1,z:4.3},{x:3+(a.p.role==='monitor'?1.2:0),z:1.1}]:[{x:1,z:4.3},{x:-3,z:4.3},{x:a.p.role==='monitor'?-8:-5.5,z:a.p.role==='monitor'?4.1:.3}];});}
  focus(mode='all'){this.focusMode=mode;if(mode==='room'){this.camera.position.set(-3,12,14);this.controls.target.set(-9,0,0);}else if(mode==='equipment'){this.camera.position.set(19,15,18);this.controls.target.set(8,0,0);}else{this.camera.position.set(13,22,29);this.controls.target.set(0,0,0);}this.controls.update();}
  arrangeLabels(){
    const width=this.el.clientWidth,height=this.el.clientHeight,placed=[],lines=[];
    const items=this.people.map(a=>{const v=new THREE.Vector3();a.label.getWorldPosition(v);v.project(this.camera);return {a,x:(v.x+1)*width/2,y:(1-v.y)*height/2,z:v.z};}).sort((a,b)=>a.y-b.y);
    for(const item of items){const elem=item.a.label.element;const visible=item.z<=1&&item.z>=-1&&item.x>=-20&&item.x<=width+20&&item.y>=0&&item.y<=height;elem.style.visibility=visible?'visible':'hidden';if(!visible)continue;const w=elem.offsetWidth,h=elem.offsetHeight;let best=null;
      for(const dy of [0,-58,-116,-174,58])for(const dx of [0,-126,126,-252,252]){
        const x=Math.max(8,Math.min(width-w-8,item.x-w/2+dx)),y=Math.max(57,Math.min(height-h-30,item.y-h+dy));
        const overlap=placed.reduce((sum,r)=>sum+Math.max(0,Math.min(x+w+5,r.x+r.w)-Math.max(x-5,r.x))*Math.max(0,Math.min(y+h+5,r.y+r.h)-Math.max(y-5,r.y)),0);
        const score=overlap*100+Math.abs(dx)+Math.abs(dy)*1.15;if(!best||score<best.score)best={x,y,w,h,score};
      }
      placed.push(best);elem.style.transform=`translate(${best.x}px,${best.y}px)`;
      const foot=item.a.g.position.clone();foot.y+=1.65;foot.project(this.camera);const fx=(foot.x+1)*width/2,fy=(1-foot.y)*height/2;
      if(fx>=0&&fx<=width&&fy>=0&&fy<=height)lines.push(`<path d="M ${best.x+best.w/2} ${best.y+best.h} L ${fx} ${fy}"/><circle cx="${fx}" cy="${fy}" r="2"/>`);
    }
    this.leaders.innerHTML=lines.join('');
  }
  select(id){this.people.forEach(p=>p.label.element.classList.toggle('selected',p.p.id===id));}
  resize(){const w=this.el.clientWidth,h=this.el.clientHeight;if(!w||!h)return;this.renderer.setSize(w,h);this.labels.setSize(w,h);this.camera.aspect=w/h;this.camera.updateProjectionMatrix();}
  animate(){this.frame=requestAnimationFrame(()=>this.animate());const dt=Math.min(this.clock.getDelta(),.05);if(!this.el.offsetParent)return;this.elapsed=(this.elapsed||0)+dt;
    for(const a of this.people){a.moving=false;if(a.valid&&a.path?.length){if(a.wait>0)a.wait-=dt;else{const t=a.path[a.point];const dx=t.x-a.g.position.x,dz=t.z-a.g.position.z;const dist=Math.hypot(dx,dz);if(dist>.09){const step=Math.min(dist,dt*1.4);a.g.position.x+=dx/dist*step;a.g.position.z+=dz/dist*step;a.g.rotation.y=Math.atan2(dx,dz);a.moving=true;}else if(a.p.role==='inspector'){a.point=(a.point+1)%a.path.length;a.wait=a.point>1&&a.point<a.path.length-1?4:1;}else if(a.point<a.path.length-1)a.point++;else a.path=[];}}
      a.legs.forEach((l,i)=>l.rotation.x=a.moving?Math.sin(this.elapsed*9+i*Math.PI)*.42:0);a.arms.forEach((l,i)=>l.rotation.x=a.moving?Math.sin(this.elapsed*9-i*Math.PI)*.3:0);
    }
    this.controls.update();this.renderer.render(this.scene,this.camera);this.labels.render(this.scene,this.camera);this.arrangeLabels();
  }
}
