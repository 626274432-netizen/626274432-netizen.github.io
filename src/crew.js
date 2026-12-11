import * as THREE from 'three';
import {CSS2DObject} from 'three/addons/renderers/CSS2DRenderer.js';
import {TEAMS,certStatus,canAssign,escapeHtml} from './domain.js';
export class CrewRenderer {
  material(color,extra={}){return new THREE.MeshStandardMaterial({color,roughness:.7,metalness:.05,...extra});}
  box(parent,x,y,z,w,h,d,color,extra={}){const mesh=new THREE.Mesh(new THREE.BoxGeometry(w,h,d),this.material(color,extra));mesh.position.set(x,y,z);mesh.castShadow=true;mesh.receiveShadow=true;parent.add(mesh);return mesh;}
  cylinder(parent,x,y,z,r,h,color){const m=new THREE.Mesh(new THREE.CylinderGeometry(r,r,h,20),this.material(color));m.position.set(x,y,z);m.castShadow=true;parent.add(m);return m;}
  text(parent,text,x,y,z,cls='room-label',onClick){const d=document.createElement(onClick?'button':'div');d.className=cls;d.textContent=text;if(onClick){d.type='button';d.addEventListener('click',e=>{e.stopPropagation();onClick();});}const l=new CSS2DObject(d);l.position.set(x,y,z);parent.add(l);return l;}

  clearGroup(group){group.traverse(o=>{if(o.element)o.element.remove();if(o.geometry)o.geometry.dispose();if(o.material){if(Array.isArray(o.material))o.material.forEach(x=>x.dispose());else o.material.dispose();}});group.clear();}

  makePerson(p,date){
    const g=new THREE.Group();g.userData={type:'person',id:p.id};const team=TEAMS.find(t=>t.id===p.team);const color=canAssign(p,date)?team.color:'#7c8788';
    const hips=this.box(g,0,.53,0,.46,.26,.3,'#304f57');
    const body=this.box(g,0,.92,0,.53,.62,.32,color);this.box(g,0,1.02,.17,.54,.065,.02,'#e8d78f');this.box(g,-.13,1.14,.17,.045,.18,.02,'#e8d78f');this.box(g,.13,1.14,.17,.045,.18,.02,'#e8d78f');
    const legs=[];for(const x of [-.14,.14]){const leg=new THREE.Group();leg.position.set(x,.53,0);g.add(leg);this.box(leg,0,-.23,0,.17,.46,.18,'#304f57');this.box(leg,0,-.44,.065,.19,.14,.3,'#283f42');legs.push(leg);}
    const arms=[];for(const x of [-.35,.35]){const arm=new THREE.Group();arm.position.set(x,1.15,0);g.add(arm);this.box(arm,0,-.2,0,.15,.42,.17,color);this.box(arm,0,-.45,0,.13,.12,.13,'#d8ae8d');arms.push(arm);}
    const head=new THREE.Mesh(new THREE.SphereGeometry(.22,16,12),this.material('#d8ae8d'));head.position.set(0,1.45,0);g.add(head);
    const hat=new THREE.Mesh(new THREE.SphereGeometry(.25,16,10,0,Math.PI*2,0,Math.PI/2),this.material('#f1d180'));hat.position.set(0,1.54,0);g.add(hat);this.cylinder(g,0,1.54,.04,.29,.035,'#efc76f');
    for(const x of [-.075,.075])this.box(g,x,1.47,.2,.025,.03,.02,'#444039');
    const status=certStatus(p,date);const elem=document.createElement('button');elem.type='button';elem.className=`person-label ${status.level}`;elem.innerHTML=`<span><i style="background:${team.color}"></i>${escapeHtml(p.name)}<em>${escapeHtml(p.roleName)}</em></span><div class="expiry-line">有效期至 ${escapeHtml(p.expires)}</div><small>${escapeHtml(p.certificate)} · ${escapeHtml(status.label)}</small>`;elem.addEventListener('click',()=>this.handlers.onPerson(p.id));
    const label=new CSS2DObject(elem);label.position.set(0,2.2,0);g.add(label);
    return {p,g,legs,arms,label,valid:status.valid,point:0,wait:0,moving:false};
  }
  setPeople(people,date){this.crewDate=date;this.selectables=this.selectables.filter(x=>x.userData.type!=='person');this.clearGroup(this.peopleGroup);this.people=people.map(p=>this.makePerson(p,date));for(const p of this.people){this.peopleGroup.add(p.g);this.selectables.push(p.g);}this.resetPeople();}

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

}
