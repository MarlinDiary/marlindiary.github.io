/* Chenye Ni · Five live paintings. Classic JS with WebGL 2 and a Canvas 2D fallback. */
(function (root) {
  'use strict';
  const TAU=Math.PI*2, S=1254;
  const sources=new Map(), scenes=new Map(), pending=new Map(), decoded=new Map();
  const base=document.currentScript?.src;
  // chenyeni.com: the version to ask for each scene and art file by, the start
  // of a hash of what it holds, which the page puts on this script's element
  // (data-versions; see the site's Publication.astro). Without one, as before.
  const versions=(()=>{try{return JSON.parse(document.currentScript?.dataset.versions||'{}')}catch{return {}}})();
  const clamp=(v,lo=0,hi=1)=>Math.max(lo,Math.min(hi,v));
  const mix=(a,b,t)=>a+(b-a)*t;
  function step(a,b,x){const u=clamp((x-a)/(b-a));return u*u*(3-2*u)}
  function wrap(t,d){return t-Math.floor(t/d)*d}
  function surface(w,h=w,read=false){
    const el=document.createElement('canvas');
    el.width=w;el.height=h;
    return el.getContext('2d',{willReadFrequently:read});
  }
  function draw(c,a,x=0,y=0){c.drawImage(a.im,a.x+x,a.y+y,a.w,a.h)}
  function pixels(a,w=a.w,h=a.h){
    const c=surface(w,h,true);
    c.drawImage(a.im,0,0,w,h);
    return c.getImageData(0,0,w,h);
  }
  function texture(a){
    const p=pixels(a), w=p.width,h=p.height,b=p.data;
    // Bilinear sample in the coordinate system of the original artwork.
    return function sample(x,y,out){
      x=clamp(x-a.x,0,w-1.001);y=clamp(y-a.y,0,h-1.001);
      const i=x|0,j=y|0,k=4*(i+j*w),l=k+4*w;
      x-=i;y-=j;
      for(let m=0;m<3;m++)
        out[m]=mix(mix(b[k+m],b[k+m+4],x),mix(b[l+m],b[l+m+4],x),y);
      return out;
    }
  }
  function loadImage(uri){
    return new Promise((resolve,reject)=>{
      const i=new Image();
      i.onload=()=>resolve(i);i.onerror=()=>reject(Error('Cannot decode a painting layer.'));
      i.src=uri;
    });
  }
  function script(rel){
    if(!base)throw Error('Missing inline scene '+rel);
    if(!pending.has(rel))pending.set(rel,new Promise((yes,no)=>{
      const s=document.createElement('script');s.src=new URL(rel,base).href+(versions[rel]?'?v='+versions[rel]:'');
      s.onload=yes;s.onerror=()=>{pending.delete(rel);no(Error('Cannot load '+rel))};
      document.head.append(s);
    }));
    return pending.get(rel);
  }
  function controls({min,span,data,packed,count},duration){
    // Each channel is a position, angle or other scalar from the original motion rig.
    const bytes=atob(data),n=min.length,L=count||bytes.length/(2*n),values=new Float32Array(L*n);
    if(packed){
      let pos=0;
      for(let j=0;j<n;j++){
        let value=0;
        for(let k=0;k<L;k++){
          if(!packed[j]){values[k*n+j]=min[j];continue}
          let u=0,b,s=0;
          do{b=bytes.charCodeAt(pos++);u|=(b&127)<<s;s+=7}while(b&128);
          value+=(u>>>1)^-(u&1);
          values[k*n+j]=min[j]+span[j]*value/packed[j];
        }
      }
    }else for(let i=0;i<values.length;i++){
      const k=i%n;
      values[i]=min[k]+span[k]*(bytes.charCodeAt(i*2)+256*bytes.charCodeAt(i*2+1))/65535;
    }
    const pose=new Float32Array(n);
    return (t,out=pose)=>{
      const f=wrap(t,duration)*L/duration,j=Math.floor(f),u=f-j;
      const a=((j+L-1)%L)*n,b=j%L*n,c=(j+1)%L*n,d=(j+2)%L*n;
      const w0=-.5*u*(1-u)*(1-u),w1=1-u*u*(2.5-1.5*u),w2=.5*u*(1+u*(4-3*u)),w3=-.5*u*u*(1-u);
      for(let i=0;i<n;i++)out[i]=values[a+i]*w0+values[b+i]*w1+values[c+i]*w2+values[d+i]*w3;
      return out;
    }
  }
  async function load(id){
    if(!['pool','fly','pearl','cj','matryoshka'].includes(id))throw Error('Unknown work '+id);
    await Promise.all([scenes.has(id)||script('scenes/'+id+'.js'),sources.has(id)||script('art/'+id+'.js')]);
    const data=sources.get(id);
    if(!decoded.has(id)){
      const p=Promise.all(Object.entries(data.imgs).map(async ([k,[x,y,w,h,url]])=>
        [k,{x,y,w,h,im:await loadImage(url)}])).then(Object.fromEntries);
      decoded.set(id,p);p.catch(()=>decoded.delete(id));
    }
    return {data,img:await decoded.get(id),...scenes.get(id)};
  }
  // One reusable WebGL surface per player. Presentation stays on a 2D canvas,
  // so the same control surface can switch scenes or recover from context loss.
  function makePass(c,n,code,images,opts,release){
    if(opts.gpu===false)return null;
    const el=document.createElement('canvas');el.width=el.height=n;
    const vertex=`#version 300 es
      void main(){
        vec2 p=vec2((gl_VertexID<<1)&2,gl_VertexID&2);
        gl_Position=vec4(p*2.-1.,0.,1.);
      }`;
    const fragment=`#version 300 es
precision highp float;
precision highp int;
precision highp sampler2D;
uniform vec4 P[64];
`+images.map((a,i)=>'uniform sampler2D tex'+i+';').join('\n')+`
out vec4 pixel;
float sat(float v){return clamp(v,0.,1.);}
float sq(float x){return x*x;}
float ease(float a,float b,float x){float u=sat((x-a)/(b-a));return u*u*(3.-2.*u);}
float bell(float x){return exp(-x*x);}
float arc(float u){return sqrt(max(0.,1.-u*u));}
vec2 rot(vec2 p,float a){float s=sin(a),c=cos(a);return vec2(c*p.x-s*p.y,s*p.x+c*p.y);}
vec2 coord(){return vec2(gl_FragCoord.x,P[0].x-gl_FragCoord.y)*(1254./P[0].x)-.5;}
`+code;
    let gl,program,loc,textures=[],lost=false,ready=false;
    // chenyeni.com: a program a browser has not met before takes it a tenth of
    // a second or more to compile, and asking at once whether it worked held
    // the whole page for that long, once for each painting. So the browser is
    // left to compile it to one side (opts.compiling, which create waits for),
    // and what needs the finished program (finish, below) is done at the first
    // frame. Without the extension it is all done at the first frame, and holds
    // the page as before.
    try{
      gl=el.getContext('webgl2',{alpha:false,depth:false,stencil:false,antialias:false,preserveDrawingBuffer:false});
      if(!gl)return null;
      gl.disable(gl.DITHER);
      const parallel=gl.getExtension('KHR_parallel_shader_compile');
      program=gl.createProgram();
      for(const [kind,source] of [[gl.VERTEX_SHADER,vertex],[gl.FRAGMENT_SHADER,fragment]]){
        const shader=gl.createShader(kind);
        gl.shaderSource(shader,source);gl.compileShader(shader);
        gl.attachShader(program,shader);gl.deleteShader(shader);
      }
      gl.linkProgram(program);
      if(parallel)opts.compiling.push(new Promise(done=>{(function look(){
        if(lost||gl.isContextLost()||gl.getProgramParameter(program,parallel.COMPLETION_STATUS_KHR))done();
        else setTimeout(look,4);
      })()}));
    }catch(error){
      if(gl)console.warn('Falling back to the CPU renderer.',error);
      return null;
    }
    function finish(){
      if(!gl.getProgramParameter(program,gl.LINK_STATUS))throw Error(gl.getProgramInfoLog(program));
      gl.useProgram(program);
      loc=gl.getUniformLocation(program,'P[0]');
      gl.viewport(0,0,n,n);
      // chenyeni.com: of a band (create, below) only its own rows are drawn, and
      // one more either way, rather than the whole square it is cut from.
      if(opts.height<n){gl.enable(gl.SCISSOR_TEST);gl.scissor(0,n-opts.top-opts.height-1,n,opts.height+2)}
      gl.pixelStorei(gl.UNPACK_COLORSPACE_CONVERSION_WEBGL,gl.NONE);
      images.forEach((a,i)=>{
        const tex=gl.createTexture();textures.push(tex);
        gl.activeTexture(gl.TEXTURE0+i);gl.bindTexture(gl.TEXTURE_2D,tex);
        gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_WRAP_S,gl.CLAMP_TO_EDGE);
        gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_WRAP_T,gl.CLAMP_TO_EDGE);
        gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_MIN_FILTER,gl.LINEAR);
        gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_MAG_FILTER,gl.LINEAR);
        if(a.bytes)gl.texImage2D(gl.TEXTURE_2D,0,gl.RGBA,a.w,a.h,0,gl.RGBA,gl.UNSIGNED_BYTE,a.bytes);
        else gl.texImage2D(gl.TEXTURE_2D,0,gl.RGBA,gl.RGBA,gl.UNSIGNED_BYTE,a.im);
        gl.uniform1i(gl.getUniformLocation(program,'tex'+i),i);
      });
      if(gl.getError()!==gl.NO_ERROR)throw Error('Texture upload failed');
      ready=true;
    }
    el.addEventListener('webglcontextlost',()=>{lost=true});
    release.push(()=>{lost=true;for(const tex of textures)gl.deleteTexture(tex);gl.deleteProgram(program);gl.getExtension('WEBGL_lose_context')?.loseContext()});
    return params=>{
      if(lost||gl.isContextLost())return false;
      if(!ready)try{finish()}catch(error){console.warn('Falling back to the CPU renderer.',error);lost=true;return false}
      for(let i=0;i<images.length;i++){
        const a=images[i];
        if(a.dynamic){
          gl.activeTexture(gl.TEXTURE0+i);gl.bindTexture(gl.TEXTURE_2D,textures[i]);
          gl.texSubImage2D(gl.TEXTURE_2D,0,0,0,a.w,a.h,gl.RGBA,gl.UNSIGNED_BYTE,a.bytes);
        }
      }
      params[0]=n;
      gl.uniform4fv(loc,params);
      gl.drawArrays(gl.TRIANGLES,0,3);
      c.drawImage(el,0,0,S,S);
      return true;
    };
  }

  async function create(canvas,id,opts={}){
    const {data,img,duration:period,build}=await load(id);
    const duration=period;
    const n=Math.round(clamp(opts.size||canvas.width||480,120,1254));
    // chenyeni.com: a canvas may hold just a band of the n × n frame, rows
    // `top` to `top + height` (a phone's 16:9 thumbnail). The frame is drawn
    // moved up by whole rows, so the band's pixels are the frame's own.
    const top=Math.round(clamp(opts.top||0,0,n-1)),high=Math.round(clamp(opts.height||n,1,n-top));
    const c=canvas.getContext('2d',{alpha:false});
    if(!c)throw Error('Canvas 2D unavailable');
    const sample=data.controls.data?controls(data.controls,duration):null;
    const release=[],compiling=[];
    const gpu=(code,images)=>makePass(c,n,code,images,{...opts,top,height:high,compiling},release);
    // Each scene owns a small vector of pose parameters. The clock always
    // advances, including during an exit. Only the pose moves towards rest.
    const rig={pose:sample};
    const paint=build({opts,c,n,gpu,rig,img,data,sample,S,TAU,clamp,mix,wrap,step,surface,pixels,texture,draw});
    // chenyeni.com: the program compiles meanwhile (makePass, above), with the
    // page free. `waited` is how long that took, for hover.js, which judges the
    // machine by the time building costs the page. The canvas is given its size
    // only afterwards: that empties it, and it is showing the cover.
    const since=performance.now();
    if(compiling.length)await Promise.all(compiling);
    const waited=performance.now()-since;
    canvas.width=n;canvas.height=high;
    const rest=new Float32Array(rig.pose(0)),copy=()=>new Float32Array(rest.length);
    const pose=copy(),work=copy(),velocity=copy(),previous=copy(),drawing=copy();
    const fps=clamp(opts.fps||60,1,60);
    let clock=0,last=null,before=0,beat=1000/60,job=null,playing=false,dead=false,leg=null,quiet=0;
    const history=[];
    // A short list of recent turns lets wakes follow the route actually swum.
    function sampleAt(time,segment,out){
      const raw=rig.pose(wrap(time,duration),work);
      if(!segment||time<segment.start||time>=segment.end&&!segment.home){
        out.set(raw);return 0;
      }
      const u=clamp((time-segment.start)/segment.span);
      const goal=segment.home?rest:raw;
      const weight=step(0,1,u),{from}=segment;
      for(let i=0;i<out.length;i++)out[i]=mix(from[i],goal[i],weight);
      const fade=mix(segment.quiet,segment.home?1:0,weight);
      rig.adjust(out,segment,goal,raw,u,fade);
      return fade;
    }
    rig.trail=(delay,out)=>{
      const time=clock-delay;
      let segment=null;
      for(let j=history.length-1;j>=0;j--){
        if(history[j].start<=time){segment=history[j];break}
      }
      sampleAt(time,segment,out);return out;
    };
    function frame(dt=0){
      previous.set(pose);
      quiet=sampleAt(clock,leg,pose);
      if(dt>0){
        for(let i=0;i<pose.length;i++)velocity[i]=(pose[i]-previous[i])/dt;
      }else{
        const older=rig.pose(wrap(clock-.01,duration),work);
        for(let i=0;i<pose.length;i++)velocity[i]=(pose[i]-older[i])*100;
      }
      const time=wrap(clock,duration);
      drawing.set(pose);
      c.setTransform(n/S,0,0,n/S,0,-top);
      c.save();try{paint(time,drawing,quiet)}finally{c.restore()}
      opts.onframe?.(time,duration);
    }
    function seek(seconds){
      if(dead)return;
      clock=wrap(seconds,duration);leg=null;history.length=0;frame();
    }
    function restNow(){
      if(dead)return;
      pause();seek(0);opts.onrest?.();
    }
    function turn(home){
      const from=pose.slice(),rate=velocity.slice();
      const span=rig.span(from,rest,home,quiet);
      if(home&&span<=0){restNow();return}
      leg={from,rate,home,quiet,start:clock,span,end:clock+span,rest};
      rig.plan?.(leg);
      if(id==='pool')history.push(leg);
    }
    function tick(ms){
      job=null;
      if(!playing||dead||document.hidden)return;
      // chenyeni.com: the first frame after starting is drawn at once, as
      // one frame on, where it was drawn on the next animation frame: the same
      // frame, a sixtieth of a second sooner (a thirtieth at 30 fps, a phone's).
      if(last===null)last=ms-1000/fps;
      else beat+=(Math.min(ms-before,50)-beat)/8;
      before=ms;
      // chenyeni.com: a frame is drawn if it comes nearer its time than the
      // next one would (beat: how far apart they come), and those times are
      // drawn towards the display's own. One over 0.8 ms early was turned away
      // before, so on a display that gives no more frames than are drawn (an
      // iPhone saving power gives a page 30 a second, never quite on time) up
      // to a third of them were missed.
      const dt=ms-last,early=beat/2;
      if(dt>=1000/fps-early){
        const elapsed=Math.max(1,Math.floor((dt+early)*fps/1000))*1000/fps;
        last+=elapsed;last+=(ms-last)/8;
        const delta=Math.min(.12,elapsed/1000);
        clock+=delta;
        if(leg&&clock>=leg.end-1e-7){
          if(leg.home){restNow();return}
          leg=null;
        }
        while(history.length&&history[0].end<clock-2)history.shift();
        frame(delta);
      }
      if(playing&&job===null)job=requestAnimationFrame(tick);
    }
    function schedule(){
      if(job!==null)cancelAnimationFrame(job);
      last=job=null;
      if(!document.hidden&&playing&&!dead)job=requestAnimationFrame(tick);
    }
    function pause(){playing=false;schedule()}
    function start(){if(!playing){playing=true;schedule()}}
    function play(){
      if(dead)return;
      if(leg?.home)turn(false);
      start();
    }
    function home(){
      if(dead)return;
      if(!leg&&clock===0){restNow();return}
      if(!leg?.home)turn(true);
      if(leg)start();
    }
    function destroy(){if(dead)return;dead=true;pause();release.forEach(fn=>fn());document.removeEventListener('visibilitychange',schedule)}
    seek(opts.start||0);
    document.addEventListener('visibilitychange',schedule);
    return {id,duration,waited,seek,play,pause,home,destroy,get time(){return wrap(clock,duration)},
      get playing(){return playing},get returning(){return !!leg?.home}};
  }
  root.ChenyeLoops={create,load,art:(k,v)=>sources.set(k,v),scene:(k,d,fn)=>scenes.set(k,{duration:d,build:fn})};
})(globalThis);
