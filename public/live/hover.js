/* Hold to play; on a phone a painting plays by itself while it is in view.
   No cursor coordinates, dragging, scrubbing or reverse clips. */
(function(){
  'use strict';
  if(window.__chenyeHover){window.__chenyeHover.mount();return}
  const mounted=new Map(),reduced=matchMedia('(prefers-reduced-motion: reduce)');
  const io=typeof IntersectionObserver==='function'?new IntersectionObserver(entries=>{
    for(const entry of entries)mounted.get(entry.target)?.visible(entry.isIntersecting,entry.intersectionRatio>=.5);
  },{threshold:[0,.5]}):null;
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
  // chenyeni.com: in the phone layout (the width is Publication.astro's) a
  // screen shows one cover, two at most, so there a painting plays by itself
  // from when half of it is in view until all of it is out. It waits a fifth
  // of a second, and for the page to glide no more than a quarter of a screen
  // in that time, so one flicked past neither stirs nor downloads anything.
  // A tap brings it to rest, and another sets it going. Wider touch screens
  // show three at once and keep to holding, as does a phone that saves data,
  // is on a 2G or 3G line, or cannot keep up (lagging, below).
  const phone=matchMedia('screen and (max-width: 767px)');
  const handheld=()=>phone.matches&&!computer.matches;
  const sparing=()=>connection?.saveData||/2g|3g/.test(connection?.effectiveType||'');
  let lagging=false;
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
    if(reduced.matches||!computer.matches&&!phone.matches||sparing())return true;
    const seen=mbps();
    if(seen>0)return seen<5;
    return connection?.downlink>0&&connection.downlink<5;
  }
  const idle=fn=>'requestIdleCallback' in window?requestIdleCallback(fn,{timeout:2000}):setTimeout(fn,200);
  const queue=[];let fetching=false,loaded=document.readyState==='complete',pointed=-1e9,scrolled=-1e9,slow=false;
  addEventListener('scroll',()=>{
    if(scrolled<0&&handheld())idle(pump);
    scrolled=performance.now();
  },{passive:true,capture:true});
  const HEAVY=['matryoshka','pool'];
  function built(host){
    const t=performance.now();
    return Promise.resolve(mounted.get(host)?.prepare()).then(()=>{
      if(performance.now()-t>(HEAVY.includes(host.dataset.chenye)?100:60))slow=true;
    });
  }
  // chenyeni.com: a phone fetches ahead too, but only once the page has been
  // scrolled (many visits never reach the papers) and has come to rest, in the
  // page's order, and never one that was flicked past. It does not build
  // ahead: that would halt the painting playing above for a moment.
  function pump(){
    const hand=handheld();
    if(fetching||!loaded||frugal()||hand&&scrolled<0)return;
    const wait=(hand?scrolled+300:Math.max(pointed+1500,scrolled+1000))-performance.now();
    if(wait>0){setTimeout(()=>idle(pump),wait);return}
    // The light paintings first, to learn what building costs here.
    const at=hand?0:queue.findIndex(h=>!HEAVY.includes(h.dataset.chenye));
    const host=queue.splice(at<0?0:at,1)[0];if(!host)return;
    fetching=true;
    const next=()=>{fetching=false;idle(pump)};
    const calm=()=>performance.now()-Math.max(pointed+500,scrolled)>1000;
    ChenyeLoops.load(host.dataset.chenye)
      .then(()=>new Promise(done=>idle(done)))
      .then(()=>hand||slow||!calm()||frugal()?null:built(host))
      .then(next,next);
  }
  function ahead(host){if(!queue.includes(host))queue.push(host);idle(pump)}
  function passed(host){const at=queue.indexOf(host);if(at>=0)queue.splice(at,1)}
  if(!loaded)addEventListener('load',()=>{loaded=true;idle(pump);syncAll()},{once:true});
  function syncAll(){for(const item of mounted.values())item.sync()}
  function bind(host){
    const canvas=host.querySelector('canvas');
    if(!canvas||mounted.has(host))return;
    // Finish the poster handoff while the eased lift is still sub-pixel.
    // A longer crossfade leaves a second stationary outline on the textile.
    if(host.dataset.chenye==='matryoshka')canvas.style.transitionDuration='65ms';
    let loop=null,loading=false,mouse=false,touch=null,focus=false,inside=true,dead=false,timer;
    let held=false,nearby=false,soon,still=false,downX=0,downY=0,downAt=0;
    // seen: half of it has been in view; resting: tapped to a stop; parked:
    // where it was when the page was hidden.
    let seen=false,resting=false,parked=0,last=0,spent=0,frames=0;
    const cover=host.querySelector('.pub__frame img');
    const ctrl=new AbortController(),opt={signal:ctrl.signal};
    // By itself only from its cover (held), so the cover always comes first.
    const auto=()=>seen&&held&&!resting&&loaded&&phone.matches&&!lagging&&!sparing();
    const active=()=>!dead&&inside&&!document.hidden&&!reduced.matches&&(mouse||touch!==null||focus||auto());
    const fade=canvas.style.transitionDuration;
    function hide(){if(held)hold();else canvas.style.opacity='0'}
    function show(){
      if(held)return;
      canvas.style.transition='';canvas.style.transitionDuration=fade;canvas.style.opacity='1';
    }
    function reset(){
      clearTimeout(timer);clearTimeout(soon);
      if(loop?.playing){loop.pause();loop.seek(0)}
      parked=0;hide();
    }
    // chenyeni.com: a painting playing by itself when the page is hidden goes
    // on from the same frame when it is shown again. In between it is let go
    // of, as a phone may take the graphics chip away from a page out of sight,
    // and the engine would then draw on the processor. The frame stays.
    function park(){
      if(!loop?.playing||loop.returning||!auto())return false;
      parked=loop.time;loop.destroy();loop=null;
      return true;
    }
    // chenyeni.com: under 20 frames a second over two seconds is a phone that
    // cannot keep up, and none plays by itself there again. A gap counts for
    // a quarter of a second at most: the phone was elsewhere for a moment.
    function pace(){
      const now=performance.now();
      spent+=Math.min(now-last,250);last=now;frames++;
      if(spent<2000)return;
      if(frames<spent/50&&auto()){lagging=true;setTimeout(syncAll)}
      spent=frames=0;
    }
    // chenyeni.com: the canvas is drawn the way the cover the browser picked
    // was drawn (the site's scripts/render-covers.mjs), so it fades in over
    // the very image it starts from: at that cover's size, and for a phone's
    // 16:9 cover as just that band of the frame (data-bands lists each band as
    // size:first row:height), shaped like the cover so both sit on the screen
    // alike. A cover is named <paper>-<size>[-band].<hash>.avif or .webp.
    // Without one, a square at the size the thumbnail needs, as before.
    function shape(){
      const m=/-(\d+)(-band)?\.[\w-]+\.(?:avif|webp)$/.exec(cover?.currentSrc||'');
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
      const img=cover,want=shape();
      if(!want.cover||!img?.complete||!img.naturalWidth)return;
      img.decode().then(()=>{
        if(dead||reduced.matches||loading||loop?.playing)return;
        const now=shape();
        if(now.size!==want.size||now.height!==want.height)return;
        const w=want.size,h=want.height||want.size;
        parked=0;
        if(loop&&(canvas.width!==w||canvas.height!==h)){loop.destroy();loop=null}
        canvas.width=w;canvas.height=h;
        const c=canvas.getContext('2d',{alpha:false});
        c.setTransform(1,0,0,1,0,0);c.drawImage(img,0,0,w,h);
        canvas.style.transition='none';canvas.style.opacity='1';held=true;
        if(auto())sync();
      },()=>{});
    }
    // chenyeni.com: the loop is made in prepare(), which a mouse's arrival
    // calls at once, so a painting not made ready ahead plays as soon as it
    // is built (its art fetched and decoded if that has not been done ahead,
    // its shaders compiled). A painting made ready and then left shows its
    // first frame, which is its cover.
    let building=null;
    function prepare(){
      if(dead||reduced.matches)return Promise.resolve(null);
      const want=shape();
      // The browser has picked another cover since (the window was resized or
      // turned): start again from that one.
      if(loop&&!loop.playing&&(canvas.width!==want.size||canvas.height!==(want.height||want.size))){loop.destroy();loop=null}
      if(loop)return Promise.resolve(loop);
      if(building)return building;
      loading=true;
      const dpr=window.devicePixelRatio||1;
      building=ChenyeLoops.create(canvas,host.dataset.chenye,{...want,fps:dpr>2||handheld()?30:60,start:parked,onrest:hide,onframe:pace})
        .then(made=>{if(dead){made.destroy();return null}loop=made;return made})
        .catch(e=>{console.warn('Keeping the original picture.',e);held=false;hide();return null})
        .finally(()=>{loading=false;building=null});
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
      if(document.hidden&&(parked||park()))return;
      if(!inside||document.hidden||reduced.matches){reset();return}
      if(active()){
        if(auto()&&!mouse&&!focus&&!loop?.playing){
          const y=scrollY;
          timer=setTimeout(()=>Math.abs(scrollY-y)>innerHeight/4?sync():start(),200);
          return;
        }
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
      else if(parked)reset();
    }
    function release(e){
      if(e.pointerId!==touch)return;
      // A tap, unless it was the touch that stops a page still gliding.
      if(e.type==='pointerup'&&still&&downAt-scrolled>150&&performance.now()-downAt<300)
        resting=!resting&&auto()&&!!loop?.playing;
      touch=null;sync();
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
        mouse=true;
        // Not when the page has just scrolled under a pointer at rest: that
        // is the picture arriving, not the pointer, and building it then
        // broke up the scroll. A pointer that stays starts it as before.
        if(!loop&&!building&&!reduced.matches&&pointed-scrolled>300)prepare();
        sync();
      }
    },opt);
    host.addEventListener('pointerleave',e=>{
      if(e.pointerType!=='touch'){mouse=false;sync()}else release(e)
    },opt);
    host.addEventListener('pointerdown',e=>{
      if(e.pointerType==='touch'&&e.isPrimary!==false){touch=e.pointerId;still=true;downAt=performance.now();downX=e.clientX;downY=e.clientY;sync()}
    },opt);
    host.addEventListener('pointermove',e=>{
      if(e.pointerId===touch&&Math.hypot(e.clientX-downX,e.clientY-downY)>6)still=false;
    },opt);
    for(const type of ['pointerup','pointercancel'])window.addEventListener(type,release,opt);
    window.addEventListener('blur',cancel,opt);
    host.addEventListener('focus',()=>{focus=host.matches(':focus-visible');sync()},opt);
    host.addEventListener('blur',()=>{focus=false;sync()},opt);
    host.addEventListener('keydown',e=>{if(e.key==='Escape')cancel()},opt);
    document.addEventListener('visibilitychange',()=>{
      if(document.hidden){mouse=focus=false;touch=null}
      sync();
    },opt);
    // The browser has picked another cover. A painting playing by itself then
    // (the phone was turned or unfolded) begins again, at that one's size.
    cover?.addEventListener('load',()=>{
      if(loop?.playing&&auto()&&!mouse&&canvas.width!==shape().size)reset();
      else if(nearby||held)hold();
    },opt);
    phone.addEventListener('change',()=>{reset();sync()},opt);
    window.addEventListener('pageshow',sync,opt);
    reduced.addEventListener('change',()=>{
      if(reduced.matches){held=false;canvas.style.opacity='0'}else if(nearby)hold();
      sync();
    },opt);
    mounted.set(host,{
      visible(v,half){
        inside=v;
        if(!v){touch=null;seen=resting=false}else if(half)seen=true;
        sync();
      },
      // chenyeni.com: a phone lets go of a painting a screen away, to keep
      // the memory for the ones in view.
      near(v){
        nearby=v;
        if(v){hold();ahead(host)}
        else if(handheld()){
          passed(host);
          if(loop&&!loop.playing){loop.destroy();loop=null}
        }
      },
      prepare,sync,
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
