import * as THREE from 'three';
import {OrbitControls} from 'three/addons/controls/OrbitControls.js';
import {CSS2DRenderer} from 'three/addons/renderers/CSS2DRenderer.js';
import {CrewRenderer} from './crew.js';
import {buildLayout} from './layout.js';
import {switchSlots,shortNumber,loadLabel} from './switches.js';
import {configureNavigation,updateZoomLimits,resizeProjection,zoomView,PickGesture} from './navigation.js';
import {BUILDING_WALLS,HOME,WalkingMap,PatrolSimulation} from './patrol.js';

export class PowerScene extends CrewRenderer {
  constructor(container,handlers){
    super();this.el=container;this.handlers=handlers;this.people=[];this.selectables=[];this.groupLabels=[];this.cabinetLabels=[];this.zoneLabels=[];this.transformerLabels=[];
    this.scene=new THREE.Scene();this.scene.background=new THREE.Color('#e8eeec');
    this.camera=new THREE.OrthographicCamera(-65,65,45,-45,.1,600);this.camera.position.set(70,100,120);
    this.renderer=new THREE.WebGLRenderer({antialias:true});this.renderer.setPixelRatio(Math.min(devicePixelRatio,1.6));this.renderer.shadowMap.enabled=true;this.renderer.shadowMap.type=THREE.PCFSoftShadowMap;this.renderer.outputColorSpace=THREE.SRGBColorSpace;container.appendChild(this.renderer.domElement);
    this.labels=new CSS2DRenderer();this.labels.domElement.className='scene-labels';container.appendChild(this.labels.domElement);
    this.leaders=document.createElementNS('http://www.w3.org/2000/svg','svg');this.leaders.setAttribute('class','label-leaders');container.appendChild(this.leaders);
    this.controls=new OrbitControls(this.camera,container);configureNavigation(this.controls);this.controls.maxPolarAngle=Math.PI/2.3;this.controls.minPolarAngle=.12;this.controls.target.set(3,0,3);
    this.scene.add(new THREE.HemisphereLight('#fffef8','#8b9c94',2.0));const sun=new THREE.DirectionalLight('#fff1d7',2.4);sun.position.set(-40,100,45);sun.castShadow=true;sun.shadow.mapSize.set(2048,2048);Object.assign(sun.shadow.camera,{left:-90,right:90,top:90,bottom:-90,near:1,far:220});sun.shadow.normalBias=.07;this.scene.add(sun);
    this.world=new THREE.Group();this.peopleGroup=new THREE.Group();this.scene.add(this.world,this.peopleGroup);this.switchLabels=new THREE.Group();this.world.add(this.switchLabels);this.switchPositions=new Map();
    this.highlight=new THREE.Mesh(new THREE.BoxGeometry(1.14,.07,1.1),new THREE.MeshBasicMaterial({color:'#d5ae63'}));this.highlight.visible=false;this.world.add(this.highlight);
    this.ray=new THREE.Raycaster();this.pointer=new THREE.Vector2();this.pickGesture=new PickGesture();this.navigationMode='pan';this.focusAnchor=null;
    this.setupNavigation();
    this.resizeObserver=new ResizeObserver(()=>this.resize());this.resizeObserver.observe(container);this.clock=new THREE.Clock();this.focusMode='all';this.animate();
  }
  setupNavigation(){
    const el=this.el,bar=el.querySelector('.scene-navigation');
    bar.addEventListener('pointerdown',e=>e.stopPropagation());bar.addEventListener('wheel',e=>e.stopPropagation());
    bar.addEventListener('click',e=>{
      const button=e.target.closest('[data-scene-nav]');if(!button)return;e.stopPropagation();
      const action=button.dataset.sceneNav;
      if(action==='home')this.handlers.onZone('all');
      else if(action==='locate')this.locateSelection();
      else if(action==='zoom-in'||action==='zoom-out')zoomView(this.camera,this.controls,action==='zoom-in'?1.3:1/1.3);
      else if(action==='pan'||action==='rotate'){this.navigationMode=action;configureNavigation(this.controls,action);}
      this.updateNavigation();
    });
    el.addEventListener('pointerdown',e=>{
      if(e.target.closest('.scene-navigation'))return;
      this.pickGesture.start(e,e.target.closest('.scene-labels button'));
    },true);
    el.addEventListener('pointermove',e=>{if(this.pickGesture.move(e))el.classList.add('is-dragging');},true);
    el.addEventListener('pointerup',e=>{
      const tap=this.pickGesture.end(e);el.classList.remove('is-dragging');
      if(tap)queueMicrotask(()=>{if(tap.label?.isConnected)tap.label.click();else if(!tap.label)this.pickAt(tap.x,tap.y);});
    },true);
    el.addEventListener('pointercancel',()=>{this.pickGesture.cancel();el.classList.remove('is-dragging');},true);
    // OrbitControls captures the pointer on the scene. Dispatch label taps once from
    // their original target; native mouse clicks after dragging must not open a panel.
    el.addEventListener('click',e=>{if(e.isTrusted&&e.detail>0&&!e.target.closest('.scene-navigation')){e.preventDefault();e.stopPropagation();}},true);
    this.updateNavigation();
  }
  pickAt(x,y){
    const b=this.el.getBoundingClientRect();this.pointer.set((x-b.left)/b.width*2-1,-(y-b.top)/b.height*2+1);this.ray.setFromCamera(this.pointer,this.camera);
    const hit=this.ray.intersectObjects(this.selectables,true)[0];if(!hit)return;
    if(hit.object.userData.circuitIds){const slot=this.switchPositions.get(hit.object.userData.circuitIds[hit.instanceId]);if(slot)this.handlers.onSwitch(slot.cabinetId,slot.id);return;}
    if(hit.object.userData.cabinetIds){const id=hit.object.userData.cabinetIds[hit.instanceId];if(id)this.handlers.onCabinet(id);return;}
    let object=hit.object;while(object&&!object.userData.type)object=object.parent;
    if(object?.userData.type==='person')this.handlers.onPerson(object.userData.id);
    if(object?.userData.type==='transformer')this.handlers.onGroup(object.userData.id);
  }
  locateSelection(){
    const a=this.focusAnchor;if(!a)return;
    if(a.type==='cabinet')this.handlers.onCabinet(a.id);
    else if(a.type==='group')this.handlers.onGroup(a.id);
    else if(a.type==='person')this.handlers.onPerson(a.id);
    else this.handlers.onZone(a.id);
  }
  updateNavigation(){
    this.el.dataset.navigationMode=this.navigationMode;
    this.el.querySelectorAll('[data-scene-nav="pan"],[data-scene-nav="rotate"]').forEach(b=>{const active=b.dataset.sceneNav===this.navigationMode;b.classList.toggle('active',active);b.setAttribute('aria-pressed',String(active));});
    const locate=this.el.querySelector('[data-scene-nav="locate"]');locate.disabled=!this.focusAnchor;
    locate.title=this.focusAnchor?'重新定位：'+this.focusAnchor.label:'先选择柜体、变压器、分区或人员';
    this.el.querySelector('.navigation-selection').textContent=this.focusAnchor?'已选：'+this.focusAnchor.label:'可拖动整个场景';
    this.el.querySelector('.scene-hint').textContent=this.navigationMode==='pan'?'左键拖动平移 · 右键拖动旋转 · 滚轮跟随鼠标缩放 · 短按选择设备':'左键拖动旋转 · 右键拖动平移 · 滚轮跟随鼠标缩放 · 短按选择设备';
  }
  rememberSelection(type,id,label=id){this.focusAnchor={type,id,label};this.updateNavigation();}
  instanced(name,color,items){
    const mesh=new THREE.InstancedMesh(new THREE.BoxGeometry(1,1,1),this.material(color),items.length);mesh.name=name;mesh.castShadow=true;mesh.receiveShadow=true;
    const obj=new THREE.Object3D();items.forEach((p,i)=>{obj.position.set(p.x,p.y,p.z);obj.scale.set(p.w,p.h,p.d);obj.updateMatrix();mesh.setMatrixAt(i,obj.matrix);});mesh.instanceMatrix.needsUpdate=true;mesh.computeBoundingSphere();this.world.add(mesh);return mesh;
  }
  setInventory(inventory){
    this.inventory=inventory;this.layout=buildLayout(inventory);this.el.dataset.cabinets=this.layout.cabinets.length;this.el.dataset.transformers=this.layout.transformers.length;this.el.dataset.switches=this.layout.switchCount;
    this.makeBuilding();this.makeCabinets();this.makeTransformers();this.makeOffice();this.walkingMap=new WalkingMap(this.layout);this.patrolRoute=new THREE.Group();this.world.add(this.patrolRoute);this.focus('all');this.resetPeople();
  }
  makeBuilding(){
    const p=this.world,b=this.layout.bounds;this.box(p,b.x,-.5,b.z,b.w,1,b.d,'#c8d4ce');
    this.box(p,b.x,.02,b.z,b.w-.5,.12,b.d-.5,'#f1f1e9');
    // Walls stop at circulation routes. The roof is omitted for a readable cutaway.
    for(const wall of BUILDING_WALLS)this.box(p,wall.x,wall.h/2,wall.z,wall.w,wall.h,wall.d,'#d2ded7');
    const corridor=this.box(p,13,.12,21.4,71,.025,3.5,'#dfe8df');
    for(let x=-17;x<49;x+=5)this.box(p,x,.15,21.4,1.3,.025,.07,'#9eb9a7');
    this.box(p,-21.4,.12,2,1.7,.025,62,'#dce7df');
    for(const zone of this.layout.zones){
      this.box(p,zone.x,.11,zone.z,zone.w,.1,zone.d,zone.color);
      const text=this.text(p,zone.name,zone.x,3.8,zone.z-zone.d/2+.5,'zone-label zone-'+zone.id,()=>this.handlers.onZone(zone.id));
      this.zoneLabels.push(text);
    }
    for(const g of this.layout.groups){
      this.box(p,g.x,.21,g.z,g.w,.12,g.d,'#f1f3ec');
      this.box(p,g.x,.7,g.z-g.d/2,g.w,1.2,.12,'#d4dfd8');
      if(g.transformer)this.box(p,g.x-g.w/2,.7,g.z,.1,1.2,g.d,'#d9e2da');
      const n=this.layout.cabinets.filter(c=>c.group===g.id).length;
      const label=this.text(p,g.id==='LOWER'?'动力柜 · '+n+' 面':g.id+' · '+n+' 面',g.x,3.1,g.z+g.d/2-.3,'group-label',()=>this.handlers.onGroup(g.id));label.userData.group=g.id;this.groupLabels.push(label);
    }
    this.text(p,'主巡视通道',12,.4,22,'floor-note');
    this.text(p,'全设备逻辑布局 · 非现场测绘',7,.4,34.5,'floor-note');
  }
  makeCabinets(){
    const bodies=[],doors=[],displays=[],louvers=[],switches=[],handles=[],cabIds=[],switchCabIds=[],circuitIds=[],levers=[],indicators=[];
    for(const c of this.layout.cabinets){
      const h=c.zone==='high'?2.7:2.25,w=.92,d=.82;
      bodies.push({x:c.x,y:h/2+.3,z:c.z,w,h,d});cabIds.push(c.id);
      doors.push({x:c.x,y:h/2+.3,z:c.z+.435,w:.81,h:h-.18,d:.045});
      displays.push({x:c.x,y:h-.1,z:c.z+.47,w:.48,h:.23,d:.03});
      handles.push({x:c.x+.32,y:1.3,z:c.z+.48,w:.035,h:.3,d:.05});
      for(let j=0;j<3;j++)louvers.push({x:c.x,y:.49+j*.07,z:c.z+.465,w:.58,h:.018,d:.015});
      for(const slot of switchSlots(c)){
        switches.push(slot);this.switchPositions.set(slot.id,slot);switchCabIds.push(c.id);circuitIds.push(slot.id);
        levers.push({...slot,x:slot.x-slot.w*.25,z:slot.z+.06,w:slot.w*.12,h:slot.h*.5,d:.04});
        indicators.push({...slot,x:slot.x+slot.w*.3,z:slot.z+.06,w:.045,h:.045,d:.03});
      }
      const label=this.text(this.world,c.code+' · '+c.circuits.length+' 开关',c.x,h+.75,c.z,'cab-label',()=>this.handlers.onCabinet(c.id));label.userData.group=c.group;this.cabinetLabels.push(label);
    }
    const body=this.instanced('all-cabinets','#367f9a',bodies);body.userData.cabinetIds=cabIds;this.selectables.push(body);
    const door=this.instanced('all-cabinet-doors','#78a9bc',doors);door.userData.cabinetIds=cabIds;this.selectables.push(door);
    this.instanced('meter-displays','#294c58',displays);this.instanced('cabinet-vents','#517d8a',louvers);this.instanced('cabinet-handles','#d5d8c9',handles);
    const sw=this.instanced('all-source-switches','#22916e',switches);sw.userData.cabinetIds=switchCabIds;sw.userData.circuitIds=circuitIds;this.instanced('switch-neutral-handles','#dceee0',levers);this.instanced('unknown-switch-indicators','#9ba8a5',indicators);this.selectables.push(sw);this.el.dataset.renderedSwitches=switches.length;
  }
  makeTransformers(){
    for(const t of this.layout.transformers){
      const g=new THREE.Group();g.position.set(t.x,.3,t.z);g.userData={type:'transformer',id:t.id};this.world.add(g);this.selectables.push(g);
      this.box(g,0,.12,0,2,.24,2,'#a9b5af');this.box(g,0,.85,0,1.35,1.5,1.2,'#8b81a1');
      for(let j=0;j<3;j++){this.cylinder(g,-.44+j*.44,.9,.55,.18,1.25,'#b88c6b');this.cylinder(g,-.44+j*.44,1.9,0,.07,.45,'#6f6979');}
      for(const x of [-1,1]){this.box(g,x,.8,0,.05,1.6,2,'#889b91');for(const z of [-1,1])this.box(g,x,.8,z,.05,1.6,.05,'#84978d');}
      this.box(g,0,1.55,-1,2,.05,.05,'#889b91');this.box(g,0,.8,-1,2,1.6,.035,'#b9c8bc');
      const label=this.text(g,t.id+' / '+t.capacity+' kVA',0,2.6,0,'transformer-label',()=>this.handlers.onGroup(t.id));this.transformerLabels.push(label);
    }
  }
  makeOffice(){
    const p=new THREE.Group();p.position.set(-23,0,27);this.world.add(p);
    this.box(p,-10,.25,1.5,17,.25,10,'#e4d9c4');this.box(p,-9,1.6,-4.5,18,3,.15,'#e9e8db');
    this.box(p,-9,2,-4.38,7,1.35,.06,'#2c5358');for(let j=0;j<3;j++)this.box(p,-11.3+j*2.2,2,-4.3,1.8,.85,.03,['#559089','#7094a4','#adab84'][j]);
    for(const x of [-11.8,-7.8]){
      this.box(p,x,.9,-2.6,3.2,.14,1.5,'#baa98a');for(const dx of [-1.25,1.25])this.box(p,x+dx,.55,-2.6,.1,.8,1.15,'#566a68');
      this.box(p,x,1.4,-2.9,1.1,.7,.1,'#254751');this.box(p,x,1.4,-2.83,.95,.55,.02,'#498c96');this.box(p,x,1.09,-2.9,.1,.28,.12,'#4a6063');
      this.cylinder(p,x,.6,-1.15,.4,.12,'#40666b');this.box(p,x,.95,-.82,.75,.65,.12,'#40666b');
    }
    this.box(p,-14.6,.6,4,3.7,.55,1.4,'#76938e');this.box(p,-14.6,1.1,4.6,3.7,.7,.2,'#64847e');
    this.box(p,-6.3,.8,2.1,2.5,.15,1.5,'#c8b799');this.box(p,-6.3,.45,2.1,.18,.7,.8,'#647874');
    for(const x of [-7,-5.7]){this.cylinder(p,x,.55,3.3,.35,.15,'#7c9892');this.box(p,x,.85,3.6,.6,.5,.1,'#7c9892');}
    this.box(p,-18,.95,-3,.85,1.9,1,'#95aaa5');this.cylinder(p,-18,.4,5.2,.35,.5,'#c4aa8c');
    const plant=new THREE.Mesh(new THREE.SphereGeometry(.6,9,7),this.material('#6d947b'));plant.scale.y=1.4;plant.position.set(-18,1.3,5.2);p.add(plant);
  }
  resetPeople(){
    if(!this.layout||!this.walkingMap||!this.people.length)return;
    const speed=this.patrol?.speed||1;
    this.patrol=new PatrolSimulation(this.layout,this.people.map(a=>a.p),this.crewDate,this.walkingMap);this.patrol.speed=speed;
    this.people.forEach(a=>{
      const pos=HOME[a.p.role];a.g.position.set(pos.x,.3,pos.z);a.path=[];
      const label=document.createElement('div');label.className='person-activity';a.label.element.appendChild(label);a.activityLabel=label;
      const ring=new THREE.Mesh(new THREE.RingGeometry(.48,.62,32),new THREE.MeshBasicMaterial({color:['inspector','monitor'].includes(a.p.role)?'#208972':'#c89b54',side:THREE.DoubleSide}));ring.rotation.x=-Math.PI/2;ring.position.y=.05;a.g.add(ring);a.ring=ring;
    });
    this.updatePatrol();
  }
  setTask(on){
    const accepted=this.patrol?.setTask(on);this.updatePatrol();return accepted;
  }
  setPatrolSpeed(speed){if(this.patrol&&[1,4,12].includes(speed)){this.patrol.speed=speed;this.updatePatrol();}}
  updatePatrol(){
    if(!this.patrol)return;
    this.patrolVersion=this.patrol.version;this.clearGroup(this.patrolRoute);
    for(const a of this.people){
      const activity=this.patrol.activity(a.p.role);a.activityLabel.textContent=activity;
      a.ring.visible=a.p.role!=='leader'&&(this.patrol.phase.startsWith('task-')?a.p.role!=='inspector':a.p.role!=='operator')&&this.patrol.phase!=='blocked';
      const agent=this.patrol.agents.get(a.p.role);
      if(agent.path.length){const points=agent.path.map(p=>new THREE.Vector3(p.x,.4,p.z));const line=new THREE.Line(new THREE.BufferGeometry().setFromPoints(points),new THREE.LineBasicMaterial({color:'#258c7e',transparent:true,opacity:.55}));this.patrolRoute.add(line);}
    }
    this.handlers.onPatrolChange?.(this.patrol.status());
  }
  fit(bounds){
    this.currentBounds=bounds;const aspect=Math.max(.35,this.el.clientWidth/Math.max(1,this.el.clientHeight));
    const center=new THREE.Vector3(bounds.x,bounds.face?1.5:0,bounds.z);this.controls.target.copy(center);this.camera.position.copy(center).add(bounds.face?new THREE.Vector3(.9,1.5,10):new THREE.Vector3(60,105,125));this.camera.lookAt(center);this.camera.updateMatrixWorld(true);
    const points=[];for(const x of [-1,1])for(const y of (bounds.face?[.2,3]:[0,4]))for(const z of [-1,1])points.push(new THREE.Vector3(bounds.x+x*bounds.w/2,y,bounds.z+z*bounds.d/2).applyMatrix4(this.camera.matrixWorldInverse));
    const maxX=Math.max(...points.map(p=>Math.abs(p.x))),maxY=Math.max(...points.map(p=>Math.abs(p.y)));
    const half=Math.max(maxY,maxX/aspect)*1.13;this.camera.top=half;this.camera.bottom=-half;this.camera.left=-half*aspect;this.camera.right=half*aspect;this.camera.zoom=1;updateZoomLimits(this.camera,this.controls);this.camera.updateProjectionMatrix();this.controls.update();
  }
  focus(mode='all'){
    if(mode!=='all')this.rememberSelection('zone',mode==='room'?'office':mode,this.layout.zones.find(z=>z.id===(mode==='room'?'office':mode))?.name||mode);
    this.focusMode=mode;this.activeCabinet=null;this.clearGroup(this.switchLabels);this.highlight.visible=false;
    if(mode==='all'){this.activeGroup=null;this.fit(this.layout.bounds);}
    else if(mode==='room'){this.activeGroup=null;this.fit(this.layout.zones.find(z=>z.id==='office'));}
    else if(mode==='equipment'){this.activeGroup=null;this.fit({x:3,z:-5,w:96,d:47});}
    else {const zone=this.layout.zones.find(z=>z.id===mode);if(zone){this.activeGroup=null;this.fit(zone);}}
  }
  focusGroup(id){this.rememberSelection('group',id);this.activeCabinet=null;this.clearGroup(this.switchLabels);this.highlight.visible=false;const g=this.layout.groups.find(g=>g.id===id);if(!g)return;this.focusMode='group';this.activeGroup=id;this.fit({...g,w:g.w+4,d:g.d+3});}
  focusCabinet(id){
    const c=this.layout.cabinets.find(c=>c.id===id);if(!c)return;
    this.rememberSelection('cabinet',id,c.code);this.activeGroup=c.group;this.activeCabinet=id;this.focusMode='cabinet';this.highlight.position.set(c.x,.29,c.z);this.highlight.visible=true;
    this.fit({x:c.x,z:c.z,w:4.3,d:1.5,face:true});this.makeSwitchLabels(c);
  }
  makeSwitchLabels(c,selected){
    this.clearGroup(this.switchLabels);const slots=switchSlots(c),two=c.circuits.length>8;
    slots.forEach((slot,i)=>{
      const label=this.text(this.switchLabels,two?shortNumber(slot.record):shortNumber(slot.record)+' · '+loadLabel(slot.record),slot.x,slot.y,slot.z+.08,'switch-3d-label'+(two?' dense':'')+(slot.id===selected?' selected':''),()=>this.handlers.onSwitch(c.id,slot.id));
      label.element.title=slot.record.number+' / '+loadLabel(slot.record)+' / '+slot.record.source;label.element.dataset.switchId=slot.id;

    });
  }
  focusSwitch(id,recordId){if(this.activeCabinet!==id)this.focusCabinet(id);const c=this.layout.cabinets.find(c=>c.id===id);if(c)this.makeSwitchLabels(c,recordId);}
  focusPerson(id){this.activeCabinet=null;this.clearGroup(this.switchLabels);const p=this.people.find(p=>p.p.id===id);if(!p)return;this.rememberSelection('person',id,p.p.name);this.focusMode='person';this.activeGroup=null;this.fit({x:p.g.position.x,z:p.g.position.z,w:19,d:13});}
  updateLabels(){
    const span=(this.camera.right-this.camera.left)/this.camera.zoom;
    this.cabinetLabels.forEach(l=>l.visible=span<55&&(this.focusMode!=='cabinet'||l.userData.group===this.activeGroup));
    this.switchLabels.visible=this.focusMode==='cabinet'&&span<20;
    this.transformerLabels.forEach(l=>l.visible=span<50);
    this.groupLabels.forEach(l=>{l.visible=span>23||l.userData.group!==this.activeGroup;l.element.classList.toggle('active',l.userData.group===this.activeGroup);});
    this.zoneLabels.forEach(l=>l.visible=span>40||this.focusMode==='room');
    this.people.forEach(p=>p.label.element.classList.toggle('micro',span>55));
  }
  resize(){const w=this.el.clientWidth,h=this.el.clientHeight;if(!w||!h)return;this.renderer.setSize(w,h);this.labels.setSize(w,h);resizeProjection(this.camera,w/h);}
  arrangeCabinetLabels(){
    const width=this.el.clientWidth,height=this.el.clientHeight,placed=[],lines=[];
    const items=this.cabinetLabels.filter(l=>l.visible).map(l=>{const v=l.position.clone().project(this.camera);return {l,x:(v.x+1)*width/2,y:(1-v.y)*height/2,z:v.z};}).sort((a,b)=>a.y-b.y||a.x-b.x);
    for(const {l,x,y,z} of items){
      const el=l.element,w=el.offsetWidth,h=el.offsetHeight;
      el.style.visibility='hidden';if(z< -1||z>1||x<0||x>width||y<0||y>height)continue;
      let box;
      for(let row=0;row<9;row++){
        const candidate={x:x-w/2,y:y-h/2-row*(h+5),w,h};
        if(candidate.y<8)break;
        if(!placed.some(p=>candidate.x<p.x+p.w+4&&candidate.x+w+4>p.x&&candidate.y<p.y+p.h+4&&candidate.y+h+4>p.y)){box=candidate;break;}
      }
      if(!box)continue;
      placed.push(box);el.style.visibility='visible';el.style.transform=`translate(${box.x}px,${box.y}px)`;
      if(Math.abs(box.y-(y-h/2))>1)lines.push(`<path d="M ${x} ${box.y+h} L ${x} ${y}"/>`);
    }
    if(lines.length)this.leaders.insertAdjacentHTML('beforeend',lines.join(''));
  }
  animate(){
    this.frame=requestAnimationFrame(()=>this.animate());const dt=Math.min(this.clock.getDelta(),.05);if(!this.el.offsetParent)return;this.elapsed=(this.elapsed||0)+dt;
    this.patrol?.tick(document.hidden?0:dt);
    if(this.patrol&&this.patrolVersion!==this.patrol.version)this.updatePatrol();
    for(const a of this.people){
      const agent=this.patrol?.agents.get(a.p.role);a.moving=agent?.moving||false;
      if(agent){a.g.position.set(agent.position.x,.3,agent.position.z);if(Number.isFinite(agent.heading))a.g.rotation.y=agent.heading;}
      a.legs.forEach((l,i)=>l.rotation.x=a.moving?Math.sin(this.elapsed*9+i*Math.PI)*.42:0);a.arms.forEach((l,i)=>l.rotation.x=a.moving?Math.sin(this.elapsed*9-i*Math.PI)*.3:0);
    }
    this.controls.update();this.updateLabels();this.renderer.render(this.scene,this.camera);this.labels.render(this.scene,this.camera);this.arrangeLabels();this.arrangeCabinetLabels();
  }
}
