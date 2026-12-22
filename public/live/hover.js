/* Hold to play; on a phone the paintings are always playing.
   No cursor coordinates, dragging, scrubbing or reverse clips. */
(function(){
  'use strict';
  if(window.__chenyeHover){window.__chenyeHover.mount();return}
  const mounted=new Map(),reduced=matchMedia('(prefers-reduced-motion: reduce)');
  const io=typeof IntersectionObserver==='function'?new IntersectionObserver(entries=>{
    for(const entry of entries)mounted.get(entry.target)?.visible(entry.isIntersecting,entry.intersectionRatio>=.5);
  },{threshold:[0,.5]}):null;
  // chenyeni.com: watches for a painting about to come into view, so that a
  // phone is drawing it by then (below).
  const stage=typeof IntersectionObserver==='function'?new IntersectionObserver(entries=>{
    for(const entry of entries)mounted.get(entry.target)?.stage(entry.isIntersecting);
  },{rootMargin:'120px 0px'}):null;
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
  // screen shows one cover, two at most, so there the paintings are always
  // playing. The time of each runs on from when it is made ready, seen or not,
  // so it is moving already when it comes into view, and has moved on when it
  // comes back. Only those in view or about to be are drawn, as the rest would
  // use the battery and show nothing. A tap brings one to rest, and another
  // sets it going. Nothing else stops one. A rule that brought them all to rest
  // under 20 frames a second did so on any phone after a few quick flicks up
  // and down the page, and for good. Wider touch screens show three at once and
  // keep to holding, as does a phone that saves data or is on a 2G or 3G line.
  const phone=matchMedia('screen and (max-width: 767px)');
  const handheld=()=>phone.matches&&!computer.matches;
  // The browser's estimate of a line comes and goes. Once good it counts as good
  // for the whole visit, or a painting already here would stop for it.
  let good=false;
  const sparing=()=>{
    if(!good)good=!connection?.saveData&&!/2g|3g/.test(connection?.effectiveType||'');
    return !good;
  };
  // That time, in seconds. It stands still while the page is hidden, so that
  // each goes on from the frame it was left at.
  let gone=0,left=document.hidden?performance.now():null;
  const clock=()=>((left??performance.now())-gone)/1000;
  document.addEventListener('visibilitychange',()=>{
    if(document.hidden)left=left??performance.now();
    else if(left!==null){gone+=performance.now()-left;left=null}
  });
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
    // A phone's come one at a time and in the order they are read, so there is
    // none that another would hold up.
    if(handheld())return false;
    const seen=mbps();
    if(seen>0)return seen<5;
    return connection?.downlink>0&&connection.downlink<5;
  }
  // A phone scrolls apart from its scripts, and the next painting may be in view
  // in half a second, so there nothing waits for the page to be idle.
  const idle=fn=>handheld()?setTimeout(fn):'requestIdleCallback' in window?requestIdleCallback(fn,{timeout:2000}):setTimeout(fn,200);
  const queue=[];let fetching=false,loaded=document.readyState==='complete',pointed=-1e9,scrolled=-1e9,slow=false;
  addEventListener('scroll',()=>{
    if(scrolled<0&&handheld())idle(pump);
    scrolled=performance.now();
  },{passive:true,capture:true});
  const HEAVY=['matryoshka','pool'];
  function built(host){
    const t=performance.now();
    return Promise.resolve(mounted.get(host)?.prepare()).then(()=>{
      if(performance.now()-t>(HEAVY.includes(host.dataset.chenye)?100:60)*(handheld()?2.5:1))slow=true;
    });
  }
  // chenyeni.com: a phone makes them ready ahead too, from the first scroll (many
  // visits never reach the papers), whichever is in view first and then in the
  // page's order, and leaves out any that has gone a screen past. Building one
  // costs the painting playing above a few frames. A phone so slow that it would
  // cost many builds each when it is in view.
  function pump(){
    const hand=handheld();
    if(fetching||!loaded||frugal()||hand&&scrolled<0)return;
    const wait=hand?0:Math.max(pointed+1500,scrolled+1000)-performance.now();
    if(wait>0){setTimeout(()=>idle(pump),wait);return}
    // On a computer the light paintings first, to learn what building costs
    // there; on a phone one in view.
    const at=queue.findIndex(h=>hand?mounted.get(h)?.staged:!HEAVY.includes(h.dataset.chenye));
    const host=queue.splice(at<0?0:at,1)[0];if(!host)return;
    fetching=true;
    const next=()=>{fetching=false;idle(pump)};
    const calm=()=>performance.now()-Math.max(pointed+500,scrolled)>1000;
    ChenyeLoops.load(host.dataset.chenye)
      .then(()=>new Promise(done=>idle(done)))
      .then(()=>slow||!(hand?mounted.get(host)?.nearby:calm())||frugal()?null:built(host))
      .catch(e=>{if(hand)mounted.get(host)?.fail(e)})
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
    let held=false,nearby=!near,soon,still=false,downX=0,downY=0,downAt=0;
    // For a phone. staged: in view, or about to be; seen: half of it has been
    // in view; resting: tapped to a stop; since: when its loop began, by the
    // clock above, had it been drawn all along.
    let staged=false,seen=false,resting=false,since=null,losses=0,lostAt=-1e9;
    const cover=host.querySelector('.pub__frame img');
    const ctrl=new AbortController(),opt={signal:ctrl.signal};
    // By itself only from its cover (held), so the cover always comes first.
    const auto=()=>held&&!resting&&loaded&&phone.matches&&!reduced.matches&&!sparing();
    const active=()=>!dead&&!document.hidden&&!reduced.matches&&(auto()?staged:inside&&(mouse||touch!==null||focus));
    const fade=canvas.style.transitionDuration;
    function hide(){if(held)hold();else canvas.style.opacity='0'}
    function show(){
      if(held)return;
      canvas.style.transition='';canvas.style.transitionDuration=fade;canvas.style.opacity='1';
    }
    function reset(){
      clearTimeout(timer);clearTimeout(soon);
      if(loop&&(loop.playing||loop.time)){loop.pause();loop.seek(0)}
      if(document.hidden&&handheld())letgo();
      since=null;hide();
    }
    // chenyeni.com: a phone stops drawing one that is out of view, or whose page
    // is hidden, and keeps count of its time. A hidden page also lets go of it,
    // as a phone may take the graphics chip away from a page out of sight, and
    // the engine would then draw on the processor. The frame stays.
    function halt(){
      if(loop?.playing){since=clock()-loop.time;loop.pause()}
      if(document.hidden)letgo();
    }
    function letgo(){if(loop){loop.destroy();loop=null}}
    // chenyeni.com: a phone short of memory may take the graphics chip away from
    // a page in view too. The painting is then made again, from the frame it had
    // come to. Taken away four times in quick succession, it stays the picture.
    function lost(){
      if(!phone.matches)return;
      halt();letgo();
      losses=clock()-lostAt<5?losses+1:1;lostAt=clock();
      if(losses<4)sync();else fail(Error('The graphics chip keeps being taken away.'));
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
        if(canvas.width!==w||canvas.height!==h)letgo();
        if(!loop)since=null;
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
    function fail(e){console.warn('Keeping the original picture.',e);held=false;hide();return null}
    function prepare(){
      if(dead||reduced.matches)return Promise.resolve(null);
      const want=shape();
      // The browser has picked another cover since (the window was resized or
      // turned): start again from that one.
      if(!loop?.playing&&(canvas.width!==want.size||canvas.height!==(want.height||want.size)))letgo();
      if(loop)return Promise.resolve(loop);
      if(building)return building;
      loading=true;
      const dpr=window.devicePixelRatio||1;
      building=ChenyeLoops.create(canvas,host.dataset.chenye,{...want,fps:dpr>2||handheld()?30:60,start:since===null?0:clock()-since,gpu:phone.matches||undefined,onrest(){since=null;hide()},onlost:lost})
        .then(made=>{
          // Left, or a screen behind by now.
          if(dead||handheld()&&!nearby){made.destroy();return null}
          loop=made;since=null;
          if(auto()){since=clock()-made.time;sync()}
          return made;
        })
        .catch(fail)
        .finally(()=>{loading=false;building=null});
      return building;
    }
    async function start(){
      if(!active())return;
      const ready=await prepare();
      if(!ready||dead)return;
      if(!active())return;
      if(auto()&&!ready.playing){
        if(since===null)since=clock()-ready.time;
        else if(clock()-since-ready.time>.05)ready.seek(clock()-since);
      }
      show();ready.play();
    }
    function sync(){
      clearTimeout(timer);clearTimeout(soon);
      if(auto()){
        if(document.hidden||!staged)halt();
        if(document.hidden)return;
        if(!loop&&nearby)ahead(host);
        if(!staged)return;
        if(loop||since!==null){start();return}
        // In view before it has been made ready. It is made at once, out of
        // turn, unless it is being flicked past: the page glides more than a
        // quarter of a screen in a fifth of a second.
        const y=scrollY;
        if(scrolled>=0||seen)timer=setTimeout(()=>Math.abs(scrollY-y)>innerHeight/4?sync():start(),200);
        return;
      }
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
      else if(loop&&!loop.playing&&loop.time)reset();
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
    // The browser has picked another cover. A phone's painting on show then
    // (it was turned or unfolded) begins again, at that one's size.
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
      stage(v){staged=v;if(phone.matches)sync()},
      // chenyeni.com: a phone lets go of a painting a screen away, to keep
      // the memory for the ones near. It begins again when it comes back.
      near(v){
        nearby=v;
        if(v){hold();ahead(host)}
        else if(handheld()){
          passed(host);since=null;letgo();
        }
      },
      get staged(){return staged},get nearby(){return nearby},
      prepare,sync,fail,
      destroy(){dead=true;held=false;clearTimeout(timer);clearTimeout(soon);ctrl.abort();for(const seer of [io,stage,near])seer?.unobserve(host);loop?.destroy();canvas.style.opacity='0'}
    });
    for(const seer of [io,stage,near])seer?.observe(host);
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
