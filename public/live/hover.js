/* Hold to play. No cursor coordinates, dragging, scrubbing or reverse clips. */
(function(){
  'use strict';
  if(window.__chenyeHover){window.__chenyeHover.mount();return}
  const mounted=new Map(),reduced=matchMedia('(prefers-reduced-motion: reduce)');
  const io=typeof IntersectionObserver==='function'?new IntersectionObserver(entries=>{
    for(const entry of entries)mounted.get(entry.target)?.visible(entry.isIntersecting);
  }):null;
  function bind(host){
    const canvas=host.querySelector('canvas');
    if(!canvas||mounted.has(host))return;
    // Finish the poster handoff while the eased lift is still sub-pixel.
    // A longer crossfade leaves a second stationary outline on the textile.
    if(host.dataset.chenye==='matryoshka')canvas.style.transitionDuration='65ms';
    let loop=null,loading=false,mouse=false,touch=null,focus=false,inside=true,dead=false,timer;
    const ctrl=new AbortController(),opt={signal:ctrl.signal};
    const active=()=>!dead&&inside&&!document.hidden&&!reduced.matches&&(mouse||touch!==null||focus);
    function hide(){canvas.style.opacity='0'}
    function reset(){
      clearTimeout(timer);
      if(loop?.playing){loop.pause();loop.seek(0)}
      hide();
    }
    async function start(){
      if(!active()||loading)return;
      if(!loop){
        loading=true;
        try{
          const bounds=host.getBoundingClientRect(),dpr=window.devicePixelRatio||1;
          const size=Math.min(960,Math.max(384,Math.round(Math.max(bounds.width,bounds.height||0)*Math.min(dpr,3))));
          loop=await ChenyeLoops.create(canvas,host.dataset.chenye,{
            size,fps:dpr>2?30:60,onrest:hide
          });
        }catch(e){console.warn('Keeping the original picture.',e);hide();return}
        finally{loading=false}
      }
      if(dead){loop.destroy();return}
      if(active()){canvas.style.opacity='1';loop.play()}
    }
    function sync(){
      clearTimeout(timer);
      if(!inside||document.hidden||reduced.matches){reset();return}
      if(active()){
        if(loop?.playing||focus)start();
        else timer=setTimeout(start,touch!==null?200:100);
      }else if(loop?.playing&&!loop.returning)loop.home();
    }
    function release(e){
      if(e.pointerId===touch){touch=null;sync()}
    }
    function cancel(){
      mouse=focus=false;touch=null;sync();
    }
    // chenyeni.com: a mouse that arrives starts the painting's download at
    // once, so the tenth of a second spent waiting for intent overlaps it. Not
    // a finger: one that lands on a picture is mostly starting a scroll.
    host.addEventListener('pointerenter',e=>{
      if(e.pointerType!=='touch'){
        mouse=true;
        if(!loop&&!reduced.matches)ChenyeLoops.load(host.dataset.chenye).catch(()=>{});
        sync();
      }
    },opt);
    host.addEventListener('pointerleave',e=>{
      if(e.pointerType!=='touch'){mouse=false;sync()}else release(e)
    },opt);
    host.addEventListener('pointerdown',e=>{
      if(e.pointerType==='touch'&&e.isPrimary!==false){touch=e.pointerId;sync()}
    },opt);
    for(const type of ['pointerup','pointercancel'])window.addEventListener(type,release,opt);
    window.addEventListener('blur',cancel,opt);
    host.addEventListener('focus',()=>{focus=host.matches(':focus-visible');sync()},opt);
    host.addEventListener('blur',()=>{focus=false;sync()},opt);
    host.addEventListener('keydown',e=>{if(e.key==='Escape')cancel()},opt);
    document.addEventListener('visibilitychange',()=>{
      if(document.hidden){mouse=focus=false;touch=null;reset()}else sync()
    },opt);
    reduced.addEventListener('change',sync,opt);
    mounted.set(host,{
      visible(v){inside=v;if(!v)touch=null;sync()},
      destroy(){dead=true;clearTimeout(timer);ctrl.abort();io?.unobserve(host);loop?.destroy();hide()}
    });
    io?.observe(host);
  }
  function mount(){document.querySelectorAll('[data-chenye]').forEach(bind)}
  function cleanup(){for(const item of mounted.values())item.destroy();mounted.clear()}
  document.addEventListener('astro:before-swap',cleanup);
  document.addEventListener('astro:page-load',mount);
  if(document.readyState==='loading')document.addEventListener('DOMContentLoaded',mount,{once:true});else mount();
  window.__chenyeHover={mount,cleanup};
})();
