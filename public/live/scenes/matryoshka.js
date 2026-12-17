/* Three solid lids in a fixed view. Only the visible inner rims change
   with height. The lacquer moves vertically, with no depth reprojection. */
ChenyeLoops.scene('matryoshka',7.2,({gpu,rig,c,n,img,data,pixels,texture,step,clamp,mix,S,surface})=>{
  const H=626.5,C=619,R=263.2,edge=data.controls;
  const w=n,scale=w/S,unit=1/scale,feather=.61*unit;
  let layer,frame,out,bg,shell,wood,child;
  const col=[0,0,0];
  const sq=x=>x*x, arc=u=>Math.sqrt(Math.max(0,1-u*u));
  const seam=x=>710.05+5.96*(1-sq((x-623)/264));
  // In the fixed view the original seam stays registered to the artwork.
  // x is relative to the common centre. s never changes on a given layer.
  const joint=(x,s)=>s*(seam(C+x/s)-708);
  const depthOf=(top,s)=>Math.max(0,H-top)*s*.149;
  // Only the cut plane exposes the inner wood as the rim passes eye level.
  // This visibility test never alters image sampling coordinates.
  const lipFront=(top,x,s,d)=>top+joint(x,s)-s*d*(6*step(708,H-34,top)+.064*Math.max(0,H-top));
  const floor=v=>clamp(Math.floor((v+.5)*scale-.5),0,w),ceil=v=>clamp(Math.ceil((v+.5)*scale-.5),0,w);

  // One continuous textile, even when the lid is completely closed. Two
  // sections of the old backing contain pieces of other dolls. Reuse the
  // weave from beside them, in fixed screen coordinates, once at startup.
  function loom(){
    const cloth=surface(S,S,true);
    cloth.drawImage(img.back.im,0,0);
    const block=cloth.getImageData(0,98,S,614),b=block.data;
    function thread(x,y,sourceX,amount){
      if(amount<=0)return;
      const k=((y-98)*S+x)*4,j=k+4*(sourceX-x);
      for(let ch=0;ch<3;ch++)b[k+ch]=mix(b[k+ch],b[j+ch],amount);
    }
    for(let y=99;y<245;y++)for(let x=425;x<=815;x++){
      const crown=185.6-Math.hypot((x-621.5)*.982,y-311.05);
      thread(x,y,x-411,step(-19,-6,crown)*step(244,223,y));
    }
    for(let y=671;y<706;y++)for(let x=367;x<=871;x++){
      const side=x<C?-1:1;
      const m=step(671,682,y)*step(706,695,y)*step(252,226,Math.abs(x-C));
      thread(x,y,x+side*298,m);
    }
    cloth.putImageData(block,0,98);
    return {...img.back,im:cloth.canvas};
  }
  const backdrop=loom();

  // Use a 4-point pixel footprint on small lacquer surfaces.
  const scratch=[0,0,0];
  function filtered(x,y,s){
    const inv=unit/s;
    if(inv<=1.15)return shell(x,y,col);
    const h=.264*Math.sqrt(inv*inv-1);
    col[0]=col[1]=col[2]=0;
    for(let i=0;i<4;i++){
      shell(x+(i&1?h:-h),y+(i&2?h:-h),scratch);
      col[0]+=.25*scratch[0];col[1]+=.25*scratch[1];col[2]+=.25*scratch[2];
    }
    return col;
  }
  function prepareCPU(){
    layer=surface(w);frame=layer.createImageData(w,w);out=frame.data;
    bg=pixels(backdrop,w,w).data;shell=texture(img.shell);wood=texture(img.wood);
    {
      // Build the stationary plate once. Never project the lacquer below the joint.
      child=pixels(img.child).data;
      for(let j=floor(343);j<ceil(897);j++){
        const x=(j+.5)*unit-.5;
        for(let i=floor(seam(x)+feather)+1;i<ceil(1175);i++){
          const y=(i+.5)*unit-.5,f=step(274,266,Math.abs(x-C))*step(1174,1140,y);
          const k=(i*w+j)*4;
          filtered(x,y,1);
          for(let v=0;v<3;v++)bg[k+v]=mix(bg[k+v],col[v],f);
        }
      }
    }
  }
  function over(k,r,g,b,a){
    out[k]+=a*(r-out[k]);out[k+1]+=a*(g-out[k+1]);out[k+2]+=a*(b-out[k+2]);
  }
  // In the publication thumbnail the original lower cup stays on the table.
  // The small doll rises with its cup while the three lids open in sequence.

  // Prepare the cutout once in object space. The original photograph contains
  // the carpet on both sides of the silhouette. Sample toward the lacquer
  // along the surface normal, including at the nearly horizontal crown.
  function makeLid(){
    const {x:x0,y:y0,w}=img.shell,h=612;
    const source=pixels(img.shell).data,bytes=new Uint8Array(w*h*4);
    const lacquer=[74,12,7];
    for(let y=121;y<y0+h;y++){
      const row=2*Math.min(y,715),dome=1-step(153,194,y);
      const mid=edge[row],radius=edge[row+1];
      const dm=(edge[row+6]-edge[row-6])/6,dr=(edge[row+7]-edge[row-5])/6;
      for(let x=x0;x<x0+w;x++){
        const sign=x<mid?-1:1,slope=dr+sign*dm;
        const inv=1/Math.sqrt(1+slope*slope);
        let dist=(radius-Math.abs(x-mid))*inv,nx=-sign*inv,ny=slope*inv;
        if(dome){
          const dx=621.45-x,dy=311.05-y,len=Math.sqrt(dx*dx+dy*dy);
          dist=mix(dist,185.6-len,dome);
          nx=mix(nx,dx/len,dome);ny=mix(ny,dy/len,dome);
        }
        if(dist<=-.8)continue;
        const k=4*((y-y0)*w+x-x0);
        if(dist>=7){
          bytes[k]=source[k];bytes[k+1]=source[k+1];bytes[k+2]=source[k+2];bytes[k+3]=255;
          continue;
        }
        const a=step(-1.04,1.72,dist),inset=Math.max(0,4.15-dist);
        const sx=x-x0+nx*inset,sy=y-y0+ny*inset,i=sx|0,j=sy|0,p=4*(j*w+i);
        const u=sx-i,v=sy-j,f=.62*step(mix(7,4.6,dome),.35,dist);
        // Store premultiplied RGBA so every filtering tap, even on a small
        // thumbnail, has zero contribution from the old background.
        bytes[k+3]=Math.round(255*a);
        for(let c=0;c<3;c++){
          const q=p+c,r=q+4*w;
          const pigment=mix(mix(source[q],source[q+4],u),mix(source[r],source[r+4],u),v);
          bytes[k+c]=Math.round(a*mix(pigment,lacquer[c],f));
        }
      }
    }
    // Low-pass only the antialiased boundary before it crosses the screen
    // pixel grid. The eyes and interior floral detail retain their resolution.
    if(unit>1.28){
      const radius=Math.min(4,Math.ceil(.8*unit)),sigma=.33*unit;
      const weight=Array.from({length:radius+1},(_,i)=>Math.exp(-.5*sq(i/sigma)));
      const sum=2*weight.reduce((a,b)=>a+b,0)-1;
      const copy=bytes.slice();
      for(let y=radius;y<h-radius;y++)for(let x=2;x<w-2;x++){
        const k=4*(y*w+x),left=copy[k+3-8],right=copy[k+3+8];
        if(left===right&&left===copy[k+3-4*radius*w]&&left===copy[k+3+4*radius*w]&&
           (left===0||left===255))continue;
        for(let c=0;c<4;c++){
          let v=copy[k+c];
          for(let i=1;i<=radius;i++)v+=weight[i]*(copy[k+c-4*i*w]+copy[k+c+4*i*w]);
          bytes[k+c]=Math.round(v/sum);
        }
      }
    }
    return {w,h,bytes};
  }
  const lid=makeLid();
  const rgba=new Float64Array(4);
  function sampleLid(x,y,s){
    const {w,bytes}=lid,inv=unit/s;
    x-=img.shell.x;y-=img.shell.y;
    const d=inv>1.15?.264*Math.sqrt(inv*inv-1):0;
    const count=d?4:1;
    rgba[0]=rgba[1]=rgba[2]=rgba[3]=0;
    if(y < -d)return;
    for(let t=0;t<count;t++){
      const sx=x+(t&1?d:-d),sy=y+(t&2?d:-d);
      if(sy<0||sx<0||sx>=w-1)continue;
      const i=sx|0,j=sy|0,k=4*(j*w+i),u=sx-i,v=sy-j;
      for(let c=0;c<4;c++){
        const p=k+c,q=p+4*w;
        rgba[c]+=mix(mix(bytes[p],bytes[p+4],u),mix(bytes[q],bytes[q+4],u),v)/count;
      }
    }
  }

  const render=gpu(`// A screen ray intersects the bowl rims first, then the lacquered surfaces.
const float H=626.5,C=619.,R=263.2;
float seam(float x){return 710.05+5.96*(1.-sq((x-623.)/264.));}
float joint(float x,float s){return s*(seam(C+x/s)-708.);}
float depthOf(float top,float s){return max(0.,H-top)*s*.149;}
float lipFront(float top,float x,float s,float d){
  return top+joint(x,s)-s*d*(6.*ease(708.,H-34.,top)+.064*max(0.,H-top));
}
vec3 wood(float x,float y){return textureLod(tex2,(vec2(x,y)-vec2(346.5,731.5))/vec2(546.,41.),0.).rgb*255.;}
vec4 lidAt(vec2 pos,float s){
  vec2 size=vec2(textureSize(tex3,0)),p=(pos-vec2(344.5,115.5))/size;
  float inv=1254./(P[0].x*s);
  if(inv<=1.15)return textureLod(tex3,p,0.);
  vec2 d=.264*sqrt(inv*inv-1.)/size;
  return .25*(textureLod(tex3,p+d,0.)+textureLod(tex3,p-d,0.)+
              textureLod(tex3,p+vec2(-d.x,d.y),0.)+textureLod(tex3,p+vec2(d.x,-d.y),0.));
}
vec3 paint(vec2 pos,float s){
  vec2 p=(pos-vec2(344.5,115.5))/vec2(550.,1060.);
  float inv=1254./(P[0].x*s);
  if(inv<1.15)return textureLod(tex1,p,0.).rgb*255.;
  vec2 d=.264*sqrt(inv*inv-1.)/vec2(550.,1060.);
  return (textureLod(tex1,p+d,0.)+textureLod(tex1,p-d,0.)+
          textureLod(tex1,p+vec2(-d.x,d.y),0.)+textureLod(tex1,p+vec2(d.x,-d.y),0.)).rgb*63.75;
}
void main(){
  vec2 pos=coord();
  float x=pos.x-C,y=pos.y,ax=abs(x),aa=max(.60,730./P[0].x);
  vec3 color=textureLod(tex0,(pos+.5)/1254.,0.).rgb*255.;
  int count=int(P[0].y);
  // The whole floor and lower cup come from a single, unprojected source.
  float cut=seam(pos.x),rise=708.-P[1].y;
  // A narrow joint is all that changes material on opening. Everything
  // above it uses the very same lid and backdrop at t=0 and t>0.
  float blend=ease(-aa,aa,cut-y)*max(ease(0.,1.2,rise),ease(-1.,-6.,y-cut));
  vec3 still=color;
  if(blend<1.){
    float tileWeight=ease(274.,266.,ax)*ease(1174.,1140.,y);
    if(tileWeight>0.)still=mix(color,paint(pos,1.),tileWeight);
    // The closed joint has a bright reflection baked into the original.
    // Let the exposed wooden lip cast a narrow shadow over it as it opens.
    float contact=ease(.4,12.,708.-P[1].y)*ease(263.,251.,ax)*
                  ease(-.6,.95,y-cut)*ease(4.5,1.7,y-cut)*ease(719.9,718.,y);
    still*=1.-contact*(.15+.34*ease(75.,180.,still.b));
    if(blend<=0.||ax>269.){pixel=vec4(still/255.,1.);return;}
  }
  if(ax>269.){pixel=vec4(color/255.,1.);return;}
  for(int i=1;i<=3;i++){
    if(i>count)break;
    vec4 m=P[i];
    float s=m.x,r=s*R,top=m.y,base=m.z;
    if(top< -520.&&y<H)continue;
    if(ax>r+aa)continue;
    float u=x/r,d=arc(u),a=ease(-aa,aa,r-ax);
    if(y<H&&top<H){
      float f=lipFront(top,x,s,d);
      float depth=depthOf(top,s)*d;
      float b=f+depth;
      if(y>=f-aa&&y<=b+aa){
        float norm=sq(u)+sq(d*(2.*sat((y-f)/max(.01,depth))-1.));
        float shade=(ease(.6,1.035,norm)+.96*ease(.89,1.,norm))*(.76+.3*u);
        color=mix(color,vec3(13.,4.9,2.2)+vec3(52,23,10)*shade,a*ease(-aa,aa,b-y));
      }
    }else if(y>=H&&base>H){
      float lip,lo,hi;
      {
        float ry=(base-620.)*.139*s+1.8*(1.-s);
        lip=10.6*pow(s,.66);
        lo=base-lip-ry*d;
        hi=base+joint(x,s)-lip;
      }
      if(y>lo-aa&&y<hi+2.*aa){
        float k=sat((y-lo)/max(1.,hi-lo));
        float grain=clamp(.53*(wood(619.+258.*u,737.+22.2*d).r-154.),-25.,25.)+2.5*sin((x*.395+y*3.6)/s);
        vec3 c=(vec3(164,96,54)+grain*vec3(1.,.68,.31))*mix(.88,(.52-.41*k)*(.91+.32*u),ease(.005,.08,k));
        color=mix(color,c,a*ease(-aa,aa,y-lo));
      }
    }
  }
  {
    // This portrait is the painted inner figure of the supplied second plate.
    float yy=y+40.-120.*(P[3].z-663.)/121.;
    vec2 uv=(vec2(pos.x+2.,yy)-vec2(491.5,527.5))/vec2(256.,232.);
    vec4 child=textureLod(tex4,uv,0.);
    float f=lipFront(P[3].y,x,P[3].x,arc(x/(R*P[3].x)));
    color=mix(color,child.rgb*255.*(.993-.56*exp(-max(0.,y-f)/48.)),child.a);
  }
  for(int i=3;i>=1;i--){
    if(i>count)continue;
    vec4 m=P[i];
    float s=m.x,r=s*R,top=m.y,base=m.z;
    if(ax>r+aa)continue;
    float u=x/r,d=arc(u),src=C+x/s,raised=ease(0.,14.*s,base-top);
    float front=lipFront(top,x,s,d),bottom=base+joint(x,s);
    float pt=-10000.,pb=10000.;
    if(i>1){
      vec4 parent=P[i-1];
      pt=lipFront(parent.y,x,parent.x,arc(x/(R*parent.x)));
      pb=parent.z+joint(x,parent.x);
    }
    if(y<pt-3.*aa||y>pb+3.*aa)continue;
    float side=ease(-aa,aa,r-ax);
    float h=front-y;
    float limit=front+22.*s;
    if(y>=top-619.*s&&y<limit+2.*aa){
      float th=clamp((4.8+.009*(H-y))*s,1.1,19.)*raised;
      float oc=exp(-max(0.,(y-pt)/s-9.)/52.);
      float light=i==1?1.:(.984-.952*oc)*(.84+.16*ease(0.,105.,cut-y))*(i==3?.967:1.);
      if(h<aa&&th>0.){
        float edge;
        {
          float bevel=th+.048*depthOf(top,s)*(1.-d);
          edge=front+bevel*(1.-ease(.948,1.,abs(u)));
        }
        float k=(y-front)/max(1.1,edge-front);
        float grain=clamp((wood(619.+258.*u,737.+22.2*d).r-141.)*.49,-25.,25.);
        float shade=(.99-.21*u-.29*u*u)*(.92+.14*ease(0.,.27,k)-.63*ease(.4,1.,k))*light;
        if(i==1)shade*=.87;
        color=mix(color,(vec3(162,94,47)+vec3(1,.74,.45)*grain)*shade,side*ease(-aa,aa,edge-y));
      }
      if(h> -aa){
        vec4 lid=lidAt(vec2(src,min(708.+(y-top)/s,seam(src)-3.1)),s);
        float a=ease(-aa,aa,h);
        float lit=light*(1.-.22*ease(3.*s,0.,h));
        color=color*(1.-lid.a*a)+lid.rgb*(255.*a*lit)*vec3(1,1.-.11*oc,1.-.19*oc);
      }
    }
    h=y-bottom;
    float lip=10.6*pow(s,.66)*ease(0.,10.6*pow(s,.66),base-top);
    if(h< -lip-aa)continue;
    if(h<aa&&lip>.001){
      vec3 bare=wood(619.+u*264.,742.+23.46*d+clamp(h/lip,-1.,0.)*8.4);
      vec3 gold=vec3(181,112,54)*(.88-.1*u-.14*u*u);
      float f=(.51+.49*ease(0.,79.*s,base-top))*(1.-.21*ease(-2.*s,0.,h)+.12*ease(-lip+1.9*s,-lip,h));
      color=mix(color,mix(bare,gold,.23+.77*ease(.924,1.,abs(u)))*f,side*ease(-aa,aa,h+lip));
    }
    if(h> -aa&&i!=1){
      float b=h/s,rad=263.25+1.6*ease(0.,30.,b)-.001*sq(max(0.,b-29.));
      float a=side*ease(-aa,aa,h)*ease(-aa,aa,(rad-abs(x/s))*s);
      float shade=(.923-.48*ease(1.,27.,h))*(1.-.28*u*u)*(1.-.27*ease(1.6,0.,h));
      if(a>0.)color=mix(color,paint(vec2(clamp(src,357.7,880.2),seam(src)+max(1.9,b)),s)*shade,a);
    }
  }
  color=mix(still,color,blend);
  pixel=vec4(color/255.,1.);
}
`,[backdrop,img.shell,img.wood,lid,img.child]);
  const state=new Float32Array(16);
  // Independent travels, measured from the closed pose. Closing the small
  // shell before its parent preserves the nested rims, even on a partial lift.
  rig.pose=(seconds,out=new Float32Array(8))=>{
    const t=.51+(seconds<=4.29?seconds:Math.max(0,3.54-1.25*(seconds-4.29)));
    const lift=(a,b)=>{
      const u=clamp((t-a)/(b-a));return u*u*u*(10+u*(-15+6*u));
    };
    out[0]=389*lift(.51,1.6);
    out[1]=89*lift(1.67,2.67);out[2]=75*lift(1.68,2.72);out[3]=262*lift(1.82,2.69);
    out[4]=52*lift(2.79,3.9);out[5]=84*lift(2.83,3.79);
    out[6]=121*lift(2.77,3.68);out[7]=186*lift(2.98,3.84);
    return out;
  };
  const stages=[0,1,1,1,2,2,2,2];
  function timing(q){
    const size=[q[0]/389,Math.max(q[1]/89,q[2]/75,q[3]/262),Math.max(q[4]/52,q[5]/84,q[6]/121,q[7]/186)];
    const span=size.map((v,i)=>v<.00001?0:.13+[.43,.34,.29][i]*Math.sqrt(v));
    const delay=[.72*span[2]+.72*span[1],.72*span[2],0];
    return {span,delay,total:span[0]+delay[0]};
  }
  rig.span=(q,rest,home,quiet)=>home?timing(q).total:.28+.48*quiet;
  rig.plan=leg=>{leg.timing=timing(leg.from)};
  rig.adjust=(q,leg,target,raw,u)=>{
    if(!leg.home)return;
    const {span,delay}=leg.timing;
    for(let i=0;i<8;i++){
      const j=stages[i],t=clamp((u*leg.span-delay[j])/(span[j]||1));
      // A single eased descent for each solid part. No rebound at contact.
      q[i]=leg.from[i]*(1-t*t*t*(10+t*(-15+6*t)));
    }
  };
  return (time,q)=>{
    const b=762-q[2],d=784-q[6];
    const layers=[
      [1,708-q[0]-q[1]-q[4],708],
      [.768,b-q[3]-q[5],b],
      [.592,d-q[7],d]
    ].map(([s,top,base])=>({s,r:R*s,top,base,open:step(0,14*s,base-top)}));
    if(render){
      state[1]=layers.length;
      for(let i=0;i<layers.length;i++){const m=layers[i];state.set([m.s,m.top,m.base,0],4*(i+1))}
      if(render(state))return;
    }
    if(!frame)prepareCPU();
    out.set(bg);
    // Draw the inner wood faces back to front, including both openings.
    for(const {s,r,top,base} of layers){
      if(base>746&&top>H)continue;
      for(let j=floor(C-r);j<ceil(C+r);j++){
        const x=(j+.5)*unit-.5-C,u=x/r,d=arc(u);
        const front=lipFront(top,x,s,d);
        const depth=depthOf(top,s)*d,back=front+depth;
        const alpha=step(-feather,feather,r-Math.abs(x));
        if(top<H&&back>0){
          for(let i=floor(front-feather);i<ceil(back+feather);i++){
            const y=(i+.5)*unit-.5;
            const g=u*u+sq(d*(2*clamp((y-front)/Math.max(.01,depth))-1));
            const a=(step(.6,1.035,g)+.96*step(.89,1,g))*(.76+.30*u);
            over((i*w+j)*4,13+52*a,5+23*a,2+10*a,alpha*step(-feather,feather,back-y));
          }
        }
        const ry=(base-620)*.139*s+1.8*(1-s),tenon=10.6*s**.66;
        const lo=base-tenon-ry*d;
        const hi=base+joint(x,s)-tenon;
        if(lo>S)continue;
        wood(619+258*u,737+22.2*d,col);
        const grain=clamp(.53*(col[0]-154),-25,25);
        const end=ceil(Math.min(hi,seam(x+C))+feather);
        for(let i=floor(lo-feather);i<end;i++){
          const y=(i+.5)*unit-.5,k=clamp((y-lo)/Math.max(1,hi-lo));
          const a=mix(.88,(.52-.41*k)*(.91+.32*u),step(.005,.08,k));
          over((i*w+j)*4,(164+grain)*a,(96+grain*.68)*a,(54+grain*.31)*a,alpha*step(-feather,feather,y-lo));
        }
      }
    }
    {
      const offset=40-120*(layers[2].base-663)/121;
      const {s,r,top}=layers[2];
      for(let j=floor(490);j<ceil(746);j++){
        const x=(j+.5)*unit-.5,Cx=x+2-492,ix=Math.floor(Cx),u=Cx-ix;
        if(ix<0||ix>=255)continue;
        const f=lipFront(top,x-C,s,arc((x-C)/r));
        for(let i=floor(528-offset);i<ceil(719);i++){
          const y=(i+.5)*unit-.5,b=y+offset-528,iy=Math.floor(b),v=b-iy;
          if(iy<0||iy>=231)continue;
          const k=(iy*256+ix)*4;
          const read=l=>mix(mix(child[l],child[l+4],u),mix(child[l+1024],child[l+1028],u),v);
          const a=read(k+3)/255;if(!a)continue;
          const m=.993-.56*Math.exp(-Math.max(0,y-f)/48);
          over(4*(i*w+j),m*read(k),m*read(k+1),m*read(k+2),a);
        }
      }
    }
    // The parent rim occludes its child. Clip each scanline to the visible span.
    for(let l=layers.length-1;l>=0;l--){
      const {s,r,top,base,open}=layers[l],parent=layers[l-1];
      if(top< -50&&base>S+650)continue;
      for(let j=floor(C-r-feather);j<ceil(C+r+feather);j++){
        const x=(j+.5)*unit-.5-C,u=x/r,d=arc(u),src=C+x/s;
        const alpha=step(-feather,feather,r-Math.abs(x));
        const dy=joint(x,s),front=lipFront(top,x,s,d);
        const bottom=base+dy,tenon=10.6*s**.66,lip=tenon*step(0,tenon,base-top);
        const pt=parent?lipFront(parent.top,x,parent.s,arc(x/parent.r)):-1e4;
        const pb=parent?parent.base+joint(x,parent.s):1e4;
        const thick=clamp((4.8+.009*(H-front))*s,1.1,19)*open;
        const inner=front+(thick+.048*depthOf(top,s)*(1-d))*(1-step(.948,1,Math.abs(u)));
        const yEnd=ceil(Math.min(720,Math.max(inner,front)+feather));
        for(let i=floor(Math.max(top-619*s,pt-2*unit));i<yEnd;i++){
          const y=(i+.5)*unit-.5,h=front-y,k=4*(i*w+j);
          const oc=Math.exp(-Math.max(0,(y-pt)/s-9)/52);
          const light=l===0?1:(.984-.952*oc)*(.84+.16*step(0,105,seam(x+C)-y))*(l===2?.967:1);
          if(h<feather&&thick>0){
            const a=(y-front)/Math.max(1.1,inner-front);
            const lit=(.99-.21*u-.29*u*u)*(.92+.14*step(0,.27,a)-.63*step(.4,1,a))*light*(l===0?.87:1);
            wood(619+258*u,737+22.2*d,col);
            const grain=clamp((col[0]-141)*.49,-25,25);
            over(k,(162+grain)*lit,(94+.74*grain)*lit,(47+.45*grain)*lit,alpha*step(-feather,feather,inner-y));
          }
          if(h< -feather)continue;
          const y0=708+(y-top)/s;
          sampleLid(src,Math.min(y0,seam(src)-3.1),s);
          if(!rgba[3])continue;
          const a=step(-feather,feather,h),keep=1-a*rgba[3]/255;
          const lit=light*(1-.22*step(3*s,0,h))*a;
          out[k]=out[k]*keep+rgba[0]*lit;
          out[k+1]=out[k+1]*keep+rgba[1]*lit*(1-.11*oc);
          out[k+2]=out[k+2]*keep+rgba[2]*lit*(1-.19*oc);
        }
        const maxY=ceil(Math.min(720,pb+unit*2,bottom+s*564));
        for(let i=floor(bottom-lip-feather);i<maxY;i++){
          const y=(i+.5)*unit-.5,h=y-bottom,k=(i*w+j)*4;
          if(h<feather&&lip>.001){
            wood(619+u*264,742+23.46*d+clamp(h/lip,-1,0)*8.4,col);
            const g=.88-.1*u-.14*u*u,a=.23+.77*step(.924,1,Math.abs(u));
            const f=(.51+.49*step(0,79*s,base-top))*(1-.21*step(-2*s,0,h)+.12*step(-lip+1.9*s,-lip,h));
            over(k,mix(col[0],181*g,a)*f,mix(col[1],112*g,a)*f,mix(col[2],54*g,a)*f,alpha*step(-feather,feather,h+lip));
          }
          if(h< -feather||(l===0))continue;
          const b=h/s,rad=263.25+1.6*step(0,30,b)-.001*sq(Math.max(0,b-29));
          if(rad<Math.abs(x/s)-feather/s)break;
          const lt=(.923-.48*step(1,27,h))*(1-.28*u*u)*(1-.27*step(1.6,0,h));
          filtered(clamp(src,357.7,880.2),seam(src)+Math.max(1.9,b),s);
          over(k,col[0]*lt,col[1]*lt,col[2]*lt,alpha*step(-feather,feather,h)*step(-feather,feather,s*rad-Math.abs(x)));
        }
      }
    }
    {
      for(let j=floor(331);j<ceil(909);j++){
        const x=(j+.5)*unit-.5;
        const lift=step(0,1.2,708-layers[0].top),stop=seam(x);
        for(let i=floor(stop-Math.max(6,feather));i<ceil(725);i++){
          const y=(i+.5)*unit-.5,k=(i*w+j)*4;
          const amt=1-Math.max(lift,step(-1,-6,y-stop))*step(-feather,feather,stop-y);
          if(!amt)continue;
          if(y>stop+feather){for(let v=0;v<3;v++)out[k+v]=bg[k+v];continue}
          filtered(x,y,1);
          over(k,col[0],col[1],col[2],amt*step(274,266,Math.abs(x-C))*step(116,122,y));
        }
        const shade=step(.4,12,708-layers[0].top)*step(263,251,Math.abs(x-C));
        if(shade>0)for(let i=floor(stop-.6);i<ceil(stop+4.5);i++){
          const y=(i+.5)*unit-.5,k=4*(i*w+j);
          const contact=shade*step(-.6,.95,y-stop)*step(4.5,1.7,y-stop)*step(719.9,718,y);
          const f=1-contact*(.15+.34*step(75,180,out[k+2]));
          out[k]*=f;out[k+1]*=f;out[k+2]*=f;
        }
      }
    }
    layer.putImageData(frame,0,0);c.drawImage(layer.canvas,0,0,S,S);
  };
});
