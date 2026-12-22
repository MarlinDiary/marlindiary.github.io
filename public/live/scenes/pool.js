/* Shallow-water refraction. Accumulate sun rays through time-varying surface slopes. */
ChenyeLoops.scene('pool',16,({opts,gpu,rig,c,n,S,img,TAU,surface,pixels,sample,step,clamp,data,mix,texture})=>{
  const {cos,sin,sqrt,exp}=Math;
  // chenyeni.com: the water's grid stops at 268 rather than 402. The field is
  // worked out on the CPU every frame, and at a phone's 960px the larger grid
  // kept the main thread busy all the time with the CPU slowed four times,
  // dropping to 25 fps; at 268 it is half busy and holds its pace. The two
  // differ by 44 dB, which the eye does not see.
  const w=Math.min(n,768),g=Math.min(268,Math.max(218,Math.round(n*.59))),hop=S/g;
  // chenyeni.com: a phone shows only a band of the painting (engine.js), so only
  // that band's rows of the grid are worked out, and 14 beyond it either way for
  // the light bent in from there. On a whole square, first is 0 and end is g.
  const [first,end]=opts.height?[Math.max(0,Math.floor(opts.top/n*g)-14),Math.min(g,Math.ceil((opts.top+opts.height)/n*g)+14)]:[0,g];
  const refl=[0,0,0],reflection=texture(img.sun);
  let layer,frame,rgba,bg,fade,sun;
  const field=()=>new Float32Array(g*g);
  const xs=field(),ys=field(),rays=field(),light=field(),coeff=new Map();
  // Collapse the 44 original waves that share a temporal frequency.
  // chenyeni.com: each wave's angle is a column's plus a row's, so its sine and
  // cosine come from those of the two, 268 of each, rather than being worked out
  // at every point: that took most of the time the pool needs to be made ready.
  const across=new Float64Array(g),along=new Float64Array(g);
  for(let m=0;m<data.water.length;m+=7){
    const [kx,ky,phase,amp,dx,dy,frequency]=data.water.slice(m,m+7);
    const speed=m>=27*7?-frequency:frequency;
    if(!coeff.has(speed))coeff.set(speed,[field(),field(),field(),field()]);
    const [a,b,d,e]=coeff.get(speed);
    for(let i=0;i<g;i++){across[i]=cos(hop*i*kx)*amp;along[i]=sin(hop*i*kx)*amp}
    for(let j=first,k=first*g;j<end;j++){
      const u=cos(phase+hop*j*ky),v=sin(phase+hop*j*ky);
      for(let i=0;i<g;i++,k++){
        const p=across[i]*u-along[i]*v,q=along[i]*u+across[i]*v;
        a[k]+=p*dx;b[k]+=q*dx;d[k]+=p*dy;e[k]+=q*dy;
      }
    }
  }
  function prepareCPU(){
    layer=surface(w);frame=layer.createImageData(w,w);rgba=frame.data;
    bg=pixels(img.tiles,w,w).data;fade=new Float32Array(w*w);sun=new Float32Array(w*w);
  for(let y=0,k=0;y<w;y++)for(let x=0;x<w;x++,k++){
    const i=S*x/w,j=S*y/w;
    fade[k]=step(35,130,Math.min(i,S-i))*step(34,141,Math.min(j,S-j));
    sun[k]=step(610,145,i)*step(500,163,j)*step(52,156,i)*step(70,165,j);
    rgba[4*k+3]=255;
  }
  }
  const packed=new Uint8ClampedArray(g*g*4),fine=new Uint8ClampedArray(g*g*4);
  const render=gpu(`// Sample the refracted floor and a light-density map computed from the surface waves.
void main(){
  vec2 p=coord(),uv=(p+.5)/1254.;
  float f=ease(35.,130.,min(p.x,1254.-p.x))*ease(34.,141.,min(p.y,1254.-p.y));
  float sun=ease(610.,145.,p.x)*ease(500.,163.,p.y)*ease(52.,156.,p.x)*ease(70.,165.,p.y);
  vec2 at=uv+vec2(.5/P[0].y);
  vec4 field=textureLod(tex1,at,0.);
  vec2 delta=(field.xy*255.-128.)/6.;
  float h=field.z*12.,focus=max(0.,h-1.06);
  float z=(focus/(focus+3.33)*.46+.018*clamp(h-1.,-.9,2.2))*f;
  float shine=textureLod(tex3,at,0.).r*f*(4.+91.*sun);
  float spec=sat((h-3.8)*.11)*f;
  float reflection=(field.a*255.-32.)*f;
  vec3 tiles=textureLod(tex0,uv+delta*(f/1254.),0.).rgb;
  vec3 col=tiles+(vec3(1.07,.89,1)*shine+vec3(155,61,55)*z+vec3(57,32,30)*spec+vec3(1,.623,.676)*reflection)/255.;
  if(sun>.004){
    vec2 samplePos=p+delta*vec2(3.8,4.1)+vec2(5.8*mix(sin((p.x-p.y)*.04+P[0].z),sin((p.x-p.y)*.04),P[0].w),0.);
    float glint=textureLod(tex2,(samplePos-vec2(23.5,37.5))/vec2(590.,490.),0.).r;
    col=mix(col,vec3(1.),glint*sat(sun*1.73)*.895);
  }
  pixel=vec4(col,1.);
}
`,[img.tiles,{w:g,h:g,bytes:packed,dynamic:true},img.sun,{w:g,h:g,bytes:fine,dynamic:true}]);
  const uniforms=new Float32Array([0,g,0,0]);
  const trail=new Float32Array(25);
  // chenyeni.com: in a phone's band of the painting the crab swims the same
  // round laid out to the band's shape, a fifth wider and a third flatter about
  // where it starts from. The square's own round took it partly out of the band
  // for a third of the time.
  const [startX,startY]=sample(0);
  const route=opts.height?(t,out)=>{
    const q=sample(t,out);
    q[0]=startX+(q[0]-startX)*1.2;q[1]=startY+(q[1]-startY)*.68;
    return q;
  }:sample;
  // Store the body oscillation itself. Its unwrapped phase rotates eighteen
  // times per loop and must never be interpolated as a linear position.
  rig.pose=(t,out)=>{
    const q=route(t,out);q[8]=sin(q[8]);return q;
  };
  rig.span=(q,rest,home,quiet)=>{
    const d=Math.hypot(rest[0]-q[0],rest[1]-q[1]);
    return home?.51+.59*Math.min(1,d/435):.32+.59*quiet;
  };
  rig.plan=leg=>{
    const {from,rate,rest}=leg;
    const dx=rest[0]-from[0],dy=rest[1]-from[1];
    leg.side=Math.sign(dx*rate[1]-dy*rate[0])||1;
    leg.distance=Math.hypot(dx,dy);
  };
  rig.adjust=(q,leg,goal,raw,u,quiet)=>{
    const {from,rate,side,span}=leg;
    const dx=goal[0]-from[0],dy=goal[1]-from[1];
    // Carry the incoming tangent through the turn. There is only one body,
    // with one shadow and one set of paddling limbs throughout the swim.
    const drift=span*u*(1-u)**3*Math.exp(-2.6*u);
    const arch=(leg.home?.125:.046)*side*(4*u*(1-u))**2;
    q[0]+=clamp(rate[0],-390,390)*drift-dy*arch;
    q[1]+=clamp(rate[1],-390,390)*drift+dx*arch;
    if(leg.home){
      const f=step(0,.25,u)*step(1,.63,u)*clamp(leg.distance/130);
      q[2]+=f*(.15*side+.16*Math.tanh(dx/192));
      q[6]=mix(q[6],Math.tanh(dx*.018),.76*f);
      q[7]=mix(q[7],Math.tanh(dy*.018),.69*f);
    }
    const paddle=1-step(.42,1,quiet);
    for(let i=8;i<25;i++)q[i]=mix(leg.rest[i],raw[i],paddle);
  };

  // A ring changes both the normal of the water and the light reflected towards us.
  // The short waves travel separately from the long swell.
  const sx=field(),sy=field(),mir=field(),height=field(),trailLight=field();
  const previous=new Float32Array(25),next=new Float32Array(25);
  function ring(cx,cy,radius,power,width,ratio,variation,age){
    if(power<.008)return;
    const limit=radius+5*width+12;
    for(let j=Math.max(first,Math.floor((cy-limit*ratio)/hop));j<Math.min(end,(cy+limit*ratio)/hop);j++){
      const dy=(j*hop-cy)/ratio,span=sqrt(Math.max(0,limit*limit-dy*dy));
      const lo=Math.max(0,Math.floor((cx-span)/hop)),hi=Math.min(g,(cx+span)/hop);
      for(let i=lo;i<hi;i++){
        const dx=i*hop-cx,dist=sqrt(dx*dx+dy*dy+.001),k=j*g+i;
        if(Math.abs(dist-radius)>width*4.8+10)continue;
        const u=dx/dist,v=dy/dist;
        const e=(dist-radius+.21*(u*xs[k]+v*ys[k])+.91*(u*sx[k]+v*sy[k]))/width;
        if(Math.abs(e)>4)continue;
        const curve=exp(-.5*e*e),f=power*(1+variation*sin(7.4*u+13.2*v)),h=f*curve,tilt=e*h;
        sx[k]+=u*tilt;sy[k]+=v*tilt;
        height[k]+=h;trailLight[k]+=Math.abs(tilt);
        const lit=(.71*u-.7*v)**2;
        const light=.34+.36*lit+.29*sin(u*9+v*11+age*4)+.22*sin(.1*xs[k]+.13*ys[k]);
        const crest=1/(1+(1.98*(e-.83))**2)+.49/(1+(2.59*(e+.51))**2);
        mir[k]+=step(.01,.82,light)*f*.1*(crest-.49*curve);
      }
    }
  }
  function wake(t,gain,resting){
    if(gain<.00001)return;
    const past=(age,out)=>resting?route(-age,out):rig.trail(age,out);
    const period=16/36,stroke=16/30,mod=(a,b)=>a-b*Math.floor(a/b);
    for(let j=0;j<4;j++){
      const age=mod(t-.208,period)+period*j;
      if(age>1.58)break;
      const q=past(age,trail);
      const fade=gain*step(0,.145,age)*exp(-1.83*age)*step(1.58,1.13,age);
      const a=past(age+.1,previous),b=past(age-.1,next);
      const drift=age*1.45;
      ring(q[0]+(b[0]-a[0])*drift,q[1]+(b[1]-a[1])*drift,62+196*age,(10+6*q[5])*fade,6.8+2.3*age,.88,.22,age);
    }
    for(const side of [-1,1])for(let j=0;j<3;j++){
      const age=mod(t+(side>0?.273:.03),stroke)+j*stroke;
      if(age>1.07)break;
      const q=past(age,trail);
      const fade=gain*step(0,.081,age)*exp(-age*2.82)*step(1.065,.86,age);
      const a=cos(q[2])*q[3],b=sin(q[2])*q[3];
      const dx=side>0?66.5:-67.5,dy=side>0?26.6:-9.4;
      const ux=side>0?75.5:-54.5,uy=side>0?-35.4:-59.4;
      ring(q[0]+a*dx-b*dy,q[1]+b*dx+a*dy,7+168*age,(6.6+6.9*q[5])*fade,4.4+.75*age,.93,.23,age);
      ring(q[0]+a*ux-b*uy,q[1]+b*ux+a*uy,16+153*age,6.7*fade,4.4+age,.94,.20,age);
    }
    const q=past(0,trail);
    ring(q[0],q[1],89+3.8*q[4],6.7*gain,6,.76,.18,0);
  }
  function water(t,quiet){
    for(const v of [xs,ys,sx,sy,mir,height,trailLight,rays])v.fill(0);
    for(const [key,[a,b,d,e]] of coeff){
      const u=mix(cos(key*t*TAU/16),1,quiet),v=sin(Math.abs(key)*t*TAU/16)*(1-quiet);
      const xx=key>0?xs:sx,yy=key>0?ys:sy;
      for(let k=first*g;k<end*g;k++){
        xx[k]+=u*a[k]+v*b[k];yy[k]+=u*d[k]+v*e[k];
      }
    }
    // All existing rings keep expanding. The resting wave field takes over
    // only as the last strokes lose energy, before refraction is evaluated.
    const calm=step(.36,1,quiet);
    wake(t,1-calm,false);wake(0,calm,true);
    // Project the two sets of slopes onto the tiles, then splat each ray bilinearly.
    for(let j=first,k=first*g;j<end;j++)for(let i=0;i<g;i++,k++){
      const x=i+(xs[k]*1.31+sx[k]*.53)/hop,y=j+(ys[k]*1.31+sy[k]*.53)/hop;
      if(x<0||y<first||x>=g-1||y>=end-1)continue;
      const dx=x-(x|0),dy=y-(y|0),l=(y|0)*g+(x|0);
      rays[l]+=(1-dx)*(1-dy);rays[l+1]+=dx*(1-dy);
      rays[l+g]+=(1-dx)*dy;rays[l+g+1]+=dx*dy;
    }
    for(let k=(first+1)*g+1;k<(end-1)*g-1;k++)
      light[k]=rays[k]*.39+.116*(rays[k-1]+rays[k+1]+rays[k-g]+rays[k+g])+.0365*(rays[k-1-g]+rays[k+1+g]+rays[k-g+1]+rays[k+g-1]);
    for(let j=first*g;j<end*g;j++){
      const dx=.137*xs[j]+.93*sx[j],dy=.137*ys[j]+.93*sy[j];
      const sheen=exp(-(((.13*xs[j]+sx[j]-2.6)/1.51)**2+((.125*ys[j]+sy[j]+1)/.7)**2));
      const gleam=step(1.15,5.4,trailLight[j])*(.25+.95*sheen),ripple=step(2,10,height[j])*(.31+.6*sheen);
      const flash=1.15*106*(.68*ripple+.60*gleam)+145*(.60*mir[j]+.46*step(.215,.69,mir[j]))-11*step(1.6,6,trailLight[j])-13*Math.min(1,.09*trailLight[j]);
      xs[j]=dx;ys[j]=dy;mir[j]=flash;sx[j]=sheen;
      packed[4*j]=128+dx*6;packed[4*j+1]=128+dy*6;packed[4*j+2]=light[j]*21.25;packed[4*j+3]=flash+32;
      fine[4*j]=sheen*255;
    }
    uniforms[2]=t*TAU*7/16;uniforms[3]=quiet;
    if(render&&render(uniforms))return;
    if(!frame)prepareCPU();
    for(let y=0,k=0;y<w;y++)for(let x=0;x<w;x++,k++){
      const ix=x*g/w,iy=y*g/w,i=ix|0,j=iy|0,u=ix-i,v=iy-j,f=fade[k];
      const a=Math.min(i,g-2)+g*Math.min(j,g-2);
      const s=(1-u)*(1-v),l=u*(1-v),p=(1-u)*v,r=u*v;
      const h=s*light[a]+l*light[a+1]+p*light[a+g]+r*light[a+g+1];
      const dx=s*xs[a]+l*xs[a+1]+p*xs[a+g]+r*xs[a+g+1];
      const dy=s*ys[a]+l*ys[a+1]+p*ys[a+g]+r*ys[a+g+1];
      const tx=clamp(x+dx*f*w/S,0,w-1.001),ty=clamp(y+dy*f*w/S,0,w-1.001);
      const b=((tx|0)+(ty|0)*w)*4,X=tx-(tx|0),Y=ty-(ty|0);
      const focus=Math.max(0,h-1.06),z=(focus/(focus+3.33)*.46+.018*clamp(h-1,-.9,2.2))*f;
      const shine=(s*sx[a]+l*sx[a+1]+p*sx[a+g]+r*sx[a+g+1])*f*(4+91*sun[k]);
      const spec=clamp((h-3.8)*.11)*f,foam=(s*mir[a]+l*mir[a+1]+p*mir[a+g]+r*mir[a+g+1])*f;
      let glass=0;
      if(sun[k]>.004){
        reflection(x*S/w+3.8*dx+5.8*mix(sin((x-y)*S/w*.04+uniforms[2]),sin((x-y)*S/w*.04),quiet),y*S/w+4.1*dy,refl);
        glass=refl[0]/255*clamp(sun[k]*1.73)*.895;
      }
      for(let m=0;m<3;m++){
        const b0=b+m,b1=b0+w*4;
        const base=(bg[b0]*(1-X)+bg[b0+4]*X)*(1-Y)+(bg[b1]*(1-X)+bg[b1+4]*X)*Y;
        rgba[k*4+m]=mix(base+shine+(m===0?155*z+57*spec+foam:61*z+32*spec+.64*foam),255,glass);
      }
    }
    layer.putImageData(frame,0,0);c.drawImage(layer.canvas,0,0,S,S);
  }
  const joints=[[613,638],[568.5,609.6],[669.7,631.5],[562,624],[562,641],[565,654],[664,649],[659,665],[648,673]];
  const tips=[[613,638],[560,579],[687,604],[532,628],[534,654],[549,674],[688,661],[676,680],[654,696]];
  function eye(c,x,y,q){
    const a=q[2],gx=3.64*q[6]+.29*q[5],gy=.44+2.22*q[7];
    c.save();c.translate(x,y);c.rotate(-a);
    const iris=c.createRadialGradient(-5,-6,1,0,0,15);
    iris.addColorStop(0,'#fffff8');iris.addColorStop(.68,'#fff6e6');iris.addColorStop(1,'#c3afa0');
    for(const [cx,cy,r,color] of [[0,0,14.6,iris],[gx,gy,6.7,'#33170f'],[gx,gy-.7,5.8,'#180d0c'],[gx-2.3,gy-2.2,1.95,'#fff']]){
      c.fillStyle=color;c.beginPath();c.arc(cx,cy,r,0,TAU);c.fill();
    }
    c.restore();
  }
  function crab(c,q){
    c.save();c.translate(144,144);c.rotate(q[2]);c.scale(q[3],q[3]/(1+.017*q[8]));c.translate(-613.5,-637.4);
    for(let i=8;i>=0;i--){
      c.save();
      if(i){
        const [x,y]=joints[i],dx=tips[i][0]-x,dy=tips[i][1]-y;
        const rot=q[7+i*2],z=q[8+i*2],dir=Math.atan2(dy,dx);
        c.lineCap='round';c.lineWidth=i<=2?18:11;c.strokeStyle=i<=2?'#e75013':'#c93407';
        c.beginPath();c.moveTo(...(i===1?[574,612]:i===2?[657,632]:[x-dx*.11,y-dy*.11]));
        const r=Math.hypot(dx,dy)*z*(i<=2?1:.32);
        c.lineTo(x+cos(rot+dir)*r,y+sin(rot+dir)*r);c.stroke();
        c.translate(x,y);c.rotate(rot+dir);c.scale(z,1);c.rotate(-dir);c.translate(-x,-y);
      }
      const p=img['p'+i];c.drawImage(p.im,490+p.x,510+p.y,p.w,p.h);c.restore();
    }
    eye(c,604.42,584.23,q);eye(c,643.74,593.14,q);
    c.restore();
  }
  const res=Math.min(336,Math.max(128,Math.round(n*1.25*288/S)));
  const sprite=surface(res,res,true);
  sprite.scale(res/288,res/288);
  // Render the shadow as its own translucent layer. A native canvas shadow
  // can disappear when a transformed canvas is used as a drawImage source.
  // The same silhouette is used for the cover and for every swimming pose.
  const dim=144,mask=surface(dim,dim,true);
  const row=new Float32Array(dim*dim),column=new Float32Array(dim*dim);
  function soften(src,dst,step,stride,r){
    const width=2*r+1;
    for(let j=0;j<dim;j++){
      const k=j*stride;
      let sum=0;
      for(let i=0;i<=r;i++)sum+=src[k+i*step];
      for(let i=0;i<dim;i++){
        dst[k+i*step]=sum/width;
        if(i>=r)sum-=src[k+(i-r)*step];
        if(i+r+1<dim)sum+=src[k+(i+r+1)*step];
      }
    }
  }
  function cast(q){
    mask.clearRect(0,0,dim,dim);
    mask.drawImage(sprite.canvas,0,0,dim,dim);
    const frame=mask.getImageData(0,0,dim,dim),b=frame.data;
    for(let i=0;i<row.length;i++)row[i]=b[4*i+3];
    // Three separable passes approximate the soft penumbra on the tiles.
    for(const radius of [4,4,5]){
      soften(row,column,1,dim,radius);soften(column,row,dim,1,radius);
    }
    for(let i=0,k=0;i<row.length;i++,k+=4){
      b[k]=2;b[k+1]=64;b[k+2]=69;b[k+3]=row[i]*.43;
    }
    mask.putImageData(frame,0,0);
    const dx=34+1.71*q[4],dy=45+2.26*q[4];
    c.drawImage(mask.canvas,q[0]-144+dx,q[1]-144+dy,288,288);
  }
  return (t,q,quiet)=>{
    water(t,quiet);
    sprite.clearRect(0,0,288,288);
    crab(sprite,q);
    cast(q);
    c.drawImage(sprite.canvas,q[0]-144,q[1]-144,288,288);
  };
});
