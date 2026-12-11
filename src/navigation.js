import {MOUSE,TOUCH} from 'three';

export function configureNavigation(controls,mode='pan'){
  controls.enablePan=true;controls.screenSpacePanning=true;controls.zoomToCursor=true;
  controls.enableDamping=false;
  controls.mouseButtons={LEFT:mode==='pan'?MOUSE.PAN:MOUSE.ROTATE,MIDDLE:MOUSE.DOLLY,RIGHT:mode==='pan'?MOUSE.ROTATE:MOUSE.PAN};
  controls.touches={ONE:mode==='pan'?TOUCH.PAN:TOUCH.ROTATE,TWO:TOUCH.DOLLY_PAN};
}

// Limits are expressed in visible world height, independent of the last fitted device.
export function updateZoomLimits(camera,controls){
  const height=camera.top-camera.bottom;
  controls.minZoom=height/240;controls.maxZoom=height/.9;
}
export function resizeProjection(camera,aspect){
  const center=(camera.left+camera.right)/2,half=(camera.top-camera.bottom)*aspect/2;
  camera.left=center-half;camera.right=center+half;camera.updateProjectionMatrix();
}
export function zoomView(camera,controls,factor){
  camera.zoom=Math.max(controls.minZoom,Math.min(controls.maxZoom,camera.zoom*factor));
  camera.updateProjectionMatrix();controls.update();
}

// Maximum travel distinguishes a tap from a drag that returns to its starting point.
export class PickGesture {
  constructor(){this.pointers=new Set();this.active=null;}
  start(e,label=null){
    this.pointers.add(e.pointerId);
    if(this.pointers.size===1)this.active={id:e.pointerId,x:e.clientX,y:e.clientY,distance:0,label,cancelled:e.button!==0&&e.pointerType!=='touch'};
    else if(this.active)this.active.cancelled=true;
  }
  move(e){const a=this.active;if(a&&a.id===e.pointerId)a.distance=Math.max(a.distance,Math.hypot(e.clientX-a.x,e.clientY-a.y));return Boolean(a&&a.distance>5);}
  end(e){
    this.move(e);this.pointers.delete(e.pointerId);const a=this.active;
    if(this.pointers.size){if(a)a.cancelled=true;return null;}
    this.active=null;
    return a&&a.id===e.pointerId&&!a.cancelled&&a.distance<=5?{x:e.clientX,y:e.clientY,label:a.label}:null;
  }
  cancel(){this.active=null;this.pointers.clear();}
}
