/* Hold to play. No cursor coordinates, dragging, scrubbing or reverse clips. */
(function(){
  'use strict';
  if(window.__chenyeHover){window.__chenyeHover.mount();return}
  const mounted=new Map(),reduced=matchMedia('(prefers-reduced-motion: reduce)');
  const io=typeof IntersectionObserver==='function'?new IntersectionObserver(entries=>{
    for(const entry of entries)mounted.get(entry.target)?.visible(entry.isIntersecting);
  }):null;
  // chenyeni.com: watches for a painting coming within a screen's height of
  // view, to move its cover into the canvas while nobody can see it (below).
  const near=typeof IntersectionObserver==='function'?new IntersectionObserver(entries=>{
    for(const entry of entries)mounted.get(entry.target)?.near(entry.isIntersecting);
  },{rootMargin:'100% 0px'}):null;
  // chenyeni.com: on a computer, each painting is made ready ahead, once the
  // page has loaded and the browser is idle, one painting at a time as each
  // comes within a screen of view: its art fetched and decoded, then its loop
  // built (for the pool and the doll, a fifth of a second of setting up that
  // no download saves). The first hover then starts it at once, as every
  // later one does. A painting made ready shows its first frame, which is its
  // cover.
  //
  // Only where it costs nothing a visitor would feel: not on a touch screen
  // (a finger that lands on a picture is mostly starting a scroll), with
  // Save-Data, with less motion asked for, or on a line slower than 5 Mbit/s,
  // judged by how fast this page's own larger files arrived (below). Over slow 4G the doll, hovered first while three
  // other paintings came ahead, took 4.2 s instead of 2.3. And it stands
  // aside: for a moment after the pointer reaches any painting, nothing new
  // is started, so the one pointed at has the line; nor while the page is
  // being scrolled. Building a loop holds the main thread: 20–28 ms for the
  // three light paintings on an ordinary laptop and about 65 for the doll and
  // the pool, but 50–80 and 170–200 on one four times slower, where they
  // broke up a scroll. So the light ones are built first, and a machine that
  // takes over 60 ms for one of them (or over 100 for any) gets no more built
  // ahead: their art is still fetched, and they are built when the pointer
  // arrives, as before.
  const computer=matchMedia('(any-hover: hover) and (pointer: fine)');
  const connection=navigator.connection;
  // Mbit/s, the larger of the fastest single file of 20 KB or more and the
  // whole load (its bytes over the time from first byte to last). A file
  // shares the line with the others arriving beside it, so alone it read
  // 4.4 on a 10 Mbit/s line and 3.9 on 9; the whole load read 8.1 and 6.6,
  // and 1.2 on slow 4G (1.6). Files from the cache count for neither.
  function mbps(){
    let best=0,bytes=0,first=Infinity,last=0;
    for(const e of performance.getEntriesByType('resource')){
      if(!(e.transferSize>0))continue;
      const ms=e.responseEnd-e.responseStart;
      if(e.transferSize>20480&&ms>0)best=Math.max(best,e.transferSize*8/ms/1000);
      bytes+=e.transferSize;first=Math.min(first,e.responseStart);last=Math.max(last,e.responseEnd);
    }
    return last>first?Math.max(best,bytes*8/(last-first)/1000):best;
  }
  // How fast this page's own files came decides first; the browser's estimate
  // only stands in without them, as early in a session it can be far off
  // (1.45 Mbit/s reported where files were arriving at gigabits).
  function frugal(){
    if(reduced.matches||!computer.matches||connection?.saveData||!readable())return true;
    if(/2g|3g/.test(connection?.effectiveType||''))return true;
    const seen=mbps();
    if(seen>0)return seen<5;
    return connection?.downlink>0&&connection.downlink<5;
  }
  // Tor Browser, and Firefox set to resist fingerprinting, answer a page that
  // reads a canvas back with noise. The paintings are built from what is read
  // back and came out marred, so there the covers stay still. A few levels off
  // would not show, so they pass.
  let honest;
  function readable(){
    if(honest===undefined){
      const c=document.createElement('canvas').getContext('2d',{willReadFrequently:true}),mark=[51,102,153,255];
      c.fillStyle='#336699';c.fillRect(0,0,8,1);
      honest=c.getImageData(0,0,8,1).data.every((v,i)=>Math.abs(v-mark[i%4])<=16);
    }
    return honest;
  }
  const idle=fn=>'requestIdleCallback' in window?requestIdleCallback(fn,{timeout:2000}):setTimeout(fn,200);
  const queue=[];let fetching=false,loaded=document.readyState==='complete',pointed=-1e9,scrolled=-1e9,slow=false;
  addEventListener('scroll',()=>{scrolled=performance.now()},{passive:true,capture:true});
  const HEAVY=['matryoshka','pool'];
  // The time a program took to compile to one side is left out (waited,
  // engine.js): the page is free meanwhile. Counted in, every computer looked
  // slow on a first visit, and only one of the five paintings was made ready
  // ahead.
  function built(host){
    const t=performance.now();
    return Promise.resolve(mounted.get(host)?.prepare()).then(loop=>{
      if(loop&&performance.now()-t-loop.waited>(HEAVY.includes(host.dataset.chenye)?100:60))slow=true;
    });
  }
  function pump(){
    if(fetching||!loaded||frugal())return;
    const wait=Math.max(pointed+1500,scrolled+1000)-performance.now();
    if(wait>0){setTimeout(()=>idle(pump),wait);return}
    // The light paintings first, to learn what building costs here.
    const at=queue.findIndex(h=>!HEAVY.includes(h.dataset.chenye));
    const host=queue.splice(at<0?0:at,1)[0];if(!host)return;
    fetching=true;
    const next=()=>{fetching=false;idle(pump)};
    const calm=()=>performance.now()-Math.max(pointed+500,scrolled)>1000;
    ChenyeLoops.load(host.dataset.chenye)
      .then(()=>new Promise(done=>idle(done)))
      .then(()=>slow||!calm()||frugal()?null:built(host))
      .then(next,next);
  }
  function ahead(host){if(!queue.includes(host))queue.push(host);idle(pump)}
  if(!loaded)addEventListener('load',()=>{loaded=true;idle(pump)},{once:true});
  function bind(host){
    const canvas=host.querySelector('canvas');
    if(!canvas||mounted.has(host))return;
    // Finish the poster handoff while the eased lift is still sub-pixel.
    // A longer crossfade leaves a second stationary outline on the textile.
    if(host.dataset.chenye==='matryoshka')canvas.style.transitionDuration='65ms';
    let loop=null,loading=false,mouse=false,touch=null,focus=false,inside=true,dead=false,timer;
    let held=false,nearby=false,over=false,soon,still=false,downX=0,downY=0;
    const ctrl=new AbortController(),opt={signal:ctrl.signal};
    const active=()=>!dead&&inside&&!document.hidden&&!reduced.matches&&(mouse||touch!==null||focus);
    const fade=canvas.style.transitionDuration;
    function hide(){if(held)hold();else canvas.style.opacity='0'}
    function show(){
      if(held)return;
      canvas.style.transition='';canvas.style.transitionDuration=fade;canvas.style.opacity='1';
    }
    function reset(){
      clearTimeout(timer);clearTimeout(soon);
      if(loop?.playing){loop.pause();loop.seek(0)}
      hide();
    }
    // chenyeni.com: the canvas is drawn the way the cover the browser picked
    // was drawn (the site's scripts/render-covers.mjs), so it fades in over
    // the very image it starts from: at that cover's size, and for a phone's
    // 16:9 cover as just that band of the frame (data-bands lists each band as
    // size:first row:height), shaped like the cover so both sit on the screen
    // alike. A cover is named <paper>-<size>[-band].<hash>.avif or .webp.
    // Without one, a square at the size the thumbnail needs, as before.
    function shape(){
      const m=/-(\d+)(-band)?\.[\w-]+\.(?:avif|webp)$/.exec(host.querySelector('.pub__frame img')?.currentSrc||'');
      if(!m){
        const bounds=host.getBoundingClientRect(),dpr=window.devicePixelRatio||1;
        return {size:Math.min(960,Math.max(384,Math.round(Math.max(bounds.width,bounds.height||0)*Math.min(dpr,3))))};
      }
      const size=+m[1];
      const band=m[2]&&(host.dataset.bands||'').split(',').map(b=>b.split(':').map(Number)).find(b=>b[0]===size);
      return band?{size,top:band[1],height:band[2],cover:true}:{size,cover:true};
    }
    // chenyeni.com: the cover itself is shown in the canvas, drawn into it at
    // its own size, pixel for pixel, while the painting is still out of sight.
    // A browser puts a picture and a canvas onto the screen's pixels in its own
    // ways, which part where a thumbnail falls between pixels (a 1.5x screen,
    // most phones): a canvas fading in over the picture moved fine texture by
    // up to half a pixel. In one canvas the painting takes over from its first
    // frame, which is the cover, so nothing fades and nothing moves. Without a
    // cover (or asking for less motion), the picture stays and the canvas
    // fades in over it, as before.
    function hold(){
      if(dead||reduced.matches||loading||loop?.playing)return;
      const img=host.querySelector('.pub__frame img'),want=shape();
      if(!want.cover||!img?.complete||!img.naturalWidth)return;
      img.decode().then(()=>{
        if(dead||reduced.matches||loading||loop?.playing)return;
        const now=shape();
        if(now.size!==want.size||now.height!==want.height)return;
        const w=want.size,h=want.height||want.size;
        if(loop&&(canvas.width!==w||canvas.height!==h)){loop.destroy();loop=null}
        canvas.width=w;canvas.height=h;
        const c=canvas.getContext('2d',{alpha:false});
        c.setTransform(1,0,0,1,0,0);c.drawImage(img,0,0,w,h);
        canvas.style.transition='none';canvas.style.opacity='1';held=true;
      },()=>{});
    }
    // chenyeni.com: the loop is made in prepare(), which a mouse's arrival
    // calls at once, so a painting not made ready ahead plays as soon as it
    // is built (its art fetched and decoded if that has not been done ahead,
    // its shaders compiled). A painting made ready and then left shows its
    // first frame, which is its cover.
    let building=null;
    function prepare(){
      if(dead||reduced.matches||!readable())return Promise.resolve(null);
      const want=shape();
      // The browser has picked another cover since (the window was resized or
      // turned): start again from that one.
      if(loop&&!loop.playing&&(canvas.width!==want.size||canvas.height!==(want.height||want.size))){loop.destroy();loop=null}
      if(loop)return Promise.resolve(loop);
      if(building)return building;
      loading=true;
      const dpr=window.devicePixelRatio||1;
      building=ChenyeLoops.create(canvas,host.dataset.chenye,{...want,fps:dpr>2?30:60,onrest:hide})
        .then(made=>{if(dead){made.destroy();return null}loop=made;return made})
        .catch(e=>{console.warn('Keeping the original picture.',e);held=false;hide();return null})
        .finally(()=>{
          loading=false;building=null;
          // The browser may have picked another cover meanwhile.
          if(nearby)hold();
        });
      return building;
    }
    async function start(){
      if(!active())return;
      const ready=await prepare();
      if(!ready||dead)return;
      if(active()){show();ready.play()}
    }
    function sync(){
      clearTimeout(timer);clearTimeout(soon);
      if(!inside||document.hidden||reduced.matches){reset();return}
      if(active()){
        // chenyeni.com: a mouse starts it at once. It waited a tenth of a
        // second for intent, so that a pointer only sweeping over would not
        // stir it; a painting that stirs is better than one that waits. The
        // exception is a picture the page is scrolling under a pointer at
        // rest and that is still to be built: building it held up the scroll
        // (up to 0.17 s on a slow machine), so that one is built once the
        // page has been still for 0.3 s.
        if(loop?.playing||focus||mouse&&touch===null&&(loop||building||performance.now()-scrolled>300))start();
        else if(touch===null)timer=setTimeout(sync,100);
        else{
          timer=setTimeout(start,200);
          // chenyeni.com: a finger held still on a painting for a tenth of a
          // second is holding it, not starting a scroll (by then a scroll has
          // moved it, if only a few pixels), so the painting is made ready
          // then, during the hold rather than after it: the first hold of each
          // starts a tenth of a second sooner, and a scroll downloads nothing.
          if(!loop&&!building)soon=setTimeout(()=>{if(touch!==null&&still&&active())prepare()},100);
        }
      }else if(loop?.playing&&!loop.returning)loop.home();
    }
    function release(e){
      if(e.pointerId===touch){touch=null;sync()}
    }
    function cancel(){
      mouse=focus=false;touch=null;sync();
    }
    // chenyeni.com: a mouse that arrives has the painting made ready at once
    // (prepare, above). Not a finger: one that lands on a picture is mostly
    // starting a scroll. It does once it has been held still (sync, above).
    host.addEventListener('pointerenter',e=>{
      pointed=performance.now();
      if(e.pointerType!=='touch'){
        mouse=over=true;
        // Not when the page has just scrolled under a pointer at rest: that
        // is the picture arriving, not the pointer, and building it then
        // broke up the scroll. A pointer that stays starts it as before.
        if(!loop&&!building&&!reduced.matches&&pointed-scrolled>300)prepare();
        sync();
      }
    },opt);
    host.addEventListener('pointerleave',e=>{
      if(e.pointerType!=='touch'){mouse=over=false;sync()}else release(e)
    },opt);
    host.addEventListener('pointerdown',e=>{
      if(e.pointerType==='touch'&&e.isPrimary!==false){touch=e.pointerId;still=true;downX=e.clientX;downY=e.clientY;sync()}
    },opt);
    host.addEventListener('pointermove',e=>{
      if(e.pointerId===touch&&Math.hypot(e.clientX-downX,e.clientY-downY)>6)still=false;
    },opt);
    // chenyeni.com: a finger held on a painting is how it is played, so the hold
    // must not also open the browser's menu for the picture, which on Android
    // came up after half a second and ended it. iOS has it switched off for
    // every picture in global.css.
    host.addEventListener('contextmenu',e=>{if(touch!==null)e.preventDefault()},opt);
    // chenyeni.com: when the browser's graphics process stops (a driver reset, a
    // crash, or the system reclaiming it from a tab in the background), what the
    // canvas held is gone: an opaque one turns black, and it covers its picture.
    // So the picture shows until the browser hands the canvas back. The cover
    // is then drawn again, and the loop made anew when it is next played.
    canvas.addEventListener('contextlost',()=>{held=false;reset();canvas.style.transition='none'},opt);
    canvas.addEventListener('contextrestored',()=>{loop?.destroy();loop=null;if(nearby)hold();sync()},opt);
    for(const type of ['pointerup','pointercancel'])window.addEventListener(type,release,opt);
    window.addEventListener('blur',cancel,opt);
    // chenyeni.com: back in the window or the tab, a pointer still resting on a
    // painting plays it again. No pointerenter says so, since it never left.
    window.addEventListener('focus',()=>{if(over){mouse=true;sync()}},opt);
    host.addEventListener('focus',()=>{focus=host.matches(':focus-visible');sync()},opt);
    host.addEventListener('blur',()=>{focus=false;sync()},opt);
    host.addEventListener('keydown',e=>{if(e.key==='Escape')cancel()},opt);
    document.addEventListener('visibilitychange',()=>{
      if(document.hidden){mouse=focus=false;touch=null;reset()}else{mouse=over;sync()}
    },opt);
    host.querySelector('.pub__frame img')?.addEventListener('load',()=>{if(nearby||held)hold()},opt);
    reduced.addEventListener('change',()=>{
      if(reduced.matches){held=false;canvas.style.opacity='0'}else if(nearby)hold();
      sync();
    },opt);
    mounted.set(host,{
      visible(v){inside=v;if(!v)touch=null;sync()},
      near(v){nearby=v;if(v){hold();ahead(host)}},
      prepare,
      destroy(){dead=true;held=false;clearTimeout(timer);clearTimeout(soon);ctrl.abort();io?.unobserve(host);near?.unobserve(host);loop?.destroy();canvas.style.opacity='0'}
    });
    io?.observe(host);
    near?.observe(host);
  }
  function mount(){document.querySelectorAll('[data-chenye]').forEach(bind)}
  // chenyeni.com: the queue is emptied too. Where nothing is made ready ahead
  // (a phone), nothing is ever taken off it, and it kept every home page left
  // behind in memory, pictures and all.
  function cleanup(){for(const item of mounted.values())item.destroy();mounted.clear();queue.length=0}
  document.addEventListener('astro:before-swap',cleanup);
  document.addEventListener('astro:page-load',mount);
  if(document.readyState==='loading')document.addEventListener('DOMContentLoaded',mount,{once:true});else mount();
  window.__chenyeHover={mount,cleanup};
})();
