import test from 'node:test';
import assert from 'node:assert/strict';
import {OrthographicCamera,MOUSE,TOUCH} from 'three';
import {configureNavigation,resizeProjection,updateZoomLimits,zoomView,PickGesture} from '../src/navigation.js';

const pointer=(x,y,extra={})=>({pointerId:1,clientX:x,clientY:y,button:0,pointerType:'mouse',...extra});
test('default mouse and single-touch dragging pan; rotation remains independently available',()=>{
  const controls={};configureNavigation(controls);
  assert.equal(controls.mouseButtons.LEFT,MOUSE.PAN);assert.equal(controls.mouseButtons.RIGHT,MOUSE.ROTATE);
  assert.equal(controls.touches.ONE,TOUCH.PAN);assert.equal(controls.touches.TWO,TOUCH.DOLLY_PAN);assert.equal(controls.zoomToCursor,true);
  configureNavigation(controls,'rotate');assert.equal(controls.mouseButtons.LEFT,MOUSE.ROTATE);assert.equal(controls.mouseButtons.RIGHT,MOUSE.PAN);
});
test('resizing the viewport preserves the user camera pose and zoom instead of refocusing selection',()=>{
  const camera=new OrthographicCamera(-10,10,8,-8,.1,600);camera.position.set(14,16,23);camera.lookAt(4,3,9);camera.zoom=2.4;
  const position=camera.position.clone(),rotation=camera.quaternion.clone(),visibleHeight=(camera.top-camera.bottom)/camera.zoom;
  resizeProjection(camera,2.5);
  assert.ok(camera.position.equals(position));assert.ok(camera.quaternion.equals(rotation));assert.equal(camera.zoom,2.4);
  assert.equal((camera.top-camera.bottom)/camera.zoom,visibleHeight);assert.equal((camera.right-camera.left)/(camera.top-camera.bottom),2.5);
});
test('a close-up cabinet can zoom back out to the entire plant with the same navigation controls',()=>{
  const camera=new OrthographicCamera(-3,3,1.6,-1.6,.1,600),controls={update(){}};updateZoomLimits(camera,controls);
  zoomView(camera,controls,.00001);assert.ok((camera.top-camera.bottom)/camera.zoom>=200);
  zoomView(camera,controls,1e9);assert.ok(Math.abs((camera.top-camera.bottom)/camera.zoom-.9)<1e-10);
});
test('dragging from a label and returning to the same point never selects or opens a switch',()=>{
  const g=new PickGesture(),label={id:'35AA2'};g.start(pointer(10,10),label);g.move(pointer(110,60));g.move(pointer(10,10));assert.equal(g.end(pointer(10,10)),null);
  g.start(pointer(10,10),label);assert.equal(g.end(pointer(12,11)).label,label);
  g.start(pointer(10,10,{button:2}),label);assert.equal(g.end(pointer(10,10,{button:2})),null);
});
test('pinch and cancelled gestures do not generate a selection on release',()=>{
  const g=new PickGesture();g.start(pointer(10,10,{pointerType:'touch'}));g.start(pointer(20,10,{pointerId:2,pointerType:'touch'}));
  assert.equal(g.end(pointer(10,10,{pointerType:'touch'})),null);assert.equal(g.end(pointer(20,10,{pointerId:2,pointerType:'touch'})),null);
  g.start(pointer(10,10));g.cancel();assert.equal(g.end(pointer(10,10)),null);
});
