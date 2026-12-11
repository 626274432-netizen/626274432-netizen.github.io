// Keep the alert panel in place while its entries move vertically.
export class NoticeScroller {
  constructor(viewport, controls) {
    this.viewport=viewport;this.controls=controls;this.playing=true;this.markup='';this.animation=null;this.copy=null;
    this.track=document.createElement('div');this.track.className='notice-track';viewport.replaceChildren(this.track);
    controls.innerHTML='<span>上下滚动 · 悬停暂停</span><div><button data-notice="previous" aria-label="上一条重点信息">↑</button><button data-notice="toggle" aria-label="暂停信息滚动">暂停</button><button data-notice="next" aria-label="下一条重点信息">↓</button></div>';
    this.toggle=controls.querySelector('[data-notice="toggle"]');
    this.abort=new AbortController();const options={signal:this.abort.signal};
    controls.addEventListener('click',event=>{
      const button=event.target.closest('[data-notice]');if(!button)return;
      if(button.dataset.notice==='toggle'){this.playing=!this.playing;this.sync();}
      else {this.playing=false;this.finish(false);this.move(button.dataset.notice==='previous'?-1:1,false);this.sync();}
    },options);
    this.hold=()=>this.sync();
    for(const event of ['mouseenter','mouseleave','focusin','focusout','pointerdown','pointerup','pointercancel'])viewport.addEventListener(event,this.hold,options);
    document.addEventListener('visibilitychange',this.hold,options);
    this.timer=setInterval(()=>{this.sync();if(!this.held())this.move(1,true);},2000);
    this.sync();
  }
  held() {
    const rect=this.viewport.getBoundingClientRect();
    return !this.playing||document.hidden||this.viewport.matches(':hover,:focus-within,:active')||Boolean(document.querySelector('dialog[open]'))||!rect.height||rect.bottom<=0||rect.top>=innerHeight||matchMedia('(prefers-reduced-motion: reduce)').matches;
  }
  sync() {
    this.toggle.textContent=this.playing?'暂停':'继续';
    this.toggle.setAttribute('aria-label',this.playing?'暂停信息滚动':'继续信息滚动');
    if(this.animation){if(this.held())this.animation.pause();else this.animation.play();}
  }
  update(markup) {
    if(this.markup===markup)return;
    this.finish();this.markup=markup;this.track.innerHTML=markup;
    const single=this.track.children.length<2;
    this.controls.querySelectorAll('[data-notice]').forEach(button=>button.disabled=single);
    this.controls.querySelector('span').textContent=single?'当前信息':'上下滚动 · 悬停暂停';
  }
  move(direction, animated) {
    if(this.animation||this.track.children.length<2)return;
    if(direction<0){this.track.prepend(this.track.lastElementChild);return;}
    const first=this.track.firstElementChild;
    if(!animated){this.track.append(first);return;}
    // The temporary visual copy keeps the bottom filled. Clicks retain the same action.
    this.copy=first.cloneNode(true);this.copy.setAttribute('aria-hidden','true');this.copy.setAttribute('tabindex','-1');
    this.copy.querySelectorAll('button,a,input,select').forEach(el=>el.setAttribute('tabindex','-1'));
    this.track.append(this.copy);
    const distance=this.track.children[1].offsetTop-first.offsetTop;
    this.animation=this.track.animate([{transform:'translateY(0)'},{transform:`translateY(-${distance}px)`}],{duration:450,easing:'ease-in-out',fill:'forwards'});
    this.animation.onfinish=()=>this.finish();
  }
  finish(advance=true) {
    if(!this.animation)return;
    this.animation.onfinish=null;this.animation.cancel();this.animation=null;
    this.copy?.remove();this.copy=null;
    if(advance)this.track.append(this.track.firstElementChild);
  }
  dispose(){clearInterval(this.timer);this.finish();this.abort.abort();}
}
