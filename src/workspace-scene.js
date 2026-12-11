import * as THREE from 'three';
import {PowerScene} from './plant-scene.js';
import {buildWorkspaceLayout} from './workspace-data.js';
export class WorkspaceScene extends PowerScene {
  fit(bounds){super.fit(bounds);this.controls.minZoom=Math.min(this.controls.minZoom,.25);this.camera.zoom=1;this.camera.updateProjectionMatrix();this.controls.update();}
  setInventory(inventory){
    this.inventory=inventory;this.layout=buildWorkspaceLayout(inventory);this.camera.far=2000;
    this.el.dataset.cabinets=inventory.cabinets.length;this.el.dataset.transformers=inventory.transformers.length;this.el.dataset.switches=inventory.switchCount;
    this.makeBuilding();this.makeCabinets();this.makeTransformers();this.makeOffice();this.focus('all');
  }
  makeBuilding(){
    const p=this.world,b=this.layout.bounds;this.box(p,b.x,-.5,b.z,b.w,1,b.d,'#c8d4ce');this.box(p,b.x,.02,b.z,b.w-.4,.1,b.d-.4,'#f2f1e8');
    for(const side of [-1,1])this.box(p,b.x+side*b.w/2,1.2,b.z,.2,2.4,b.d,'#d0dad3');
    this.box(p,b.x,1.2,b.z-b.d/2,b.w,2.4,.2,'#d0dad3');
    for(const z of this.layout.zones){this.box(p,z.x,.12,z.z,z.w,.12,z.d,z.color);this.box(p,z.x,1,z.z-z.d/2,z.w,2,.15,'#d1dcd4');const label=this.text(p,z.name+(z.level?' · '+z.level:''),z.x,3.8,z.z-z.d/2+1,'zone-label',()=>this.handlers.onZone(z.id));this.zoneLabels.push(label);}
    for(const g of this.layout.groups){this.box(p,g.x,.22,g.z,g.w,.1,g.d,'#f1f3ec');this.box(p,g.x,.8,g.z-g.d/2,g.w,1.2,.1,'#d4dfd8');const n=this.layout.cabinets.filter(c=>c.group===g.id).length;const label=this.text(p,g.title+' · '+n+' 面',g.x,3,g.z+g.d/2-.5,'group-label',()=>this.handlers.onGroup(g.id));label.userData.group=g.id;this.groupLabels.push(label);}
    this.text(p,'按台账自动布置 · 非现场测绘',b.x,.4,b.z+b.d/2-1,'floor-note');
  }
  makeOffice(){const z=this.layout.office,p=new THREE.Group();p.position.set(z.x+9,0,z.z-1);this.world.add(p);this.box(p,-9,1.6,-4.5,18,3,.15,'#e9e8db');for(const x of [-13,-8,-3]){this.box(p,x,.9,-2,3,.15,1.5,'#baa98a');this.box(p,x,1.4,-2.3,1.1,.7,.1,'#254751');this.cylinder(p,x,.6,-.7,.4,.12,'#40666b');}this.box(p,-9,.65,3,8,.6,1.5,'#76938e');}
  resetPeople(){const z=this.layout?.office;if(!z)return;this.people.forEach((a,i)=>{a.g.position.set(z.x-6+(i%6)*2.4,.3,z.z+Math.floor(i/6)*2);a.path=[];a.point=0;a.wait=0;});}
  dispose(){cancelAnimationFrame(this.frame);this.resizeObserver.disconnect();this.controls.dispose();this.renderer.dispose();this.scene.traverse(o=>{o.geometry?.dispose();if(Array.isArray(o.material))o.material.forEach(m=>m.dispose());else o.material?.dispose();o.element?.remove();});}
}
