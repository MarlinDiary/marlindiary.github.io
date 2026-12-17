/* Yawn. Reproject two painted jaw profiles around a hinge. The pupil,
   scarf and one weighted earring move independently. */
ChenyeLoops.scene('pearl',8,({gpu,rig,c,n,S,img,data,TAU,surface,texture,sample,draw,step,mix,clamp})=>{
  const {sin,cos,atan2,sqrt}=Math;
  const hx=491.25,hy=620.3,axis=.112,lower=-.403,upper=.519;
  const params=new Float32Array(24),radii=new Uint8Array(4*513);
  for(let j=0;j<data.radii.length;j++){
    const r=Math.round(128*data.radii[j]);radii[2*j]=r&255;radii[2*j+1]=r>>>8;
  }
  const render=gpu(`// Local coordinates are in the two 1254 px source paintings.
const vec2 hinge=vec2(491.25,620.3);
const float lower=-.403,axis=.112,upper=.519;
vec2 uv(vec2 p,vec2 start,vec2 size){return (p-start+.5)/size;}
vec3 source(vec2 p){return textureLod(tex4,uv(p,vec2(474,403),vec2(380,360)),0.).rgb*255.;}
vec3 closedAt(vec2 p){return textureLod(tex5,uv(p,vec2(219,314),vec2(346,560)),0.).rgb*255.;}
vec3 openAt(vec2 p){return textureLod(tex6,uv(p,vec2(219,314),vec2(346,560)),0.).rgb*255.;}
vec2 radius(float a){
  vec4 v=textureLod(tex7,vec2(((a+2.)*128.+.5)/513.,.5),0.);
  return (v.xz+v.yw*256.)*(255./128.);
}
float relief(vec2 p){
  vec2 v=(p-vec2(611.,510.))/vec2(321.,340.);
  return 254.*sq(sat(1.-.96*dot(v,v)));
}
vec3 aperture(vec2 p,float f,vec3 base){
  vec2 v=hinge-p;
  float d=length(v),theta=atan(v.y,v.x);
  if(abs(theta)>1.64||d<1.)return mix(base,openAt(p),ease(0.,.41,f)*ease(19.,5.,d));
  float bound=theta<axis?lower:upper,end=theta<axis?-1.59:1.49;
  float a=mix(axis,bound,f),u=(theta-a)/(end-a);
  vec3 color;
  if(u<0.){
    float alpha=axis+(theta-axis)/f;
    float ratio=mix(radius(lower).y,radius(upper).y,ease(lower,upper,alpha))/radius(axis).x;
    float r=d/(f+(1.-f)/ratio);
    color=openAt(hinge-vec2(cos(alpha),sin(alpha))*r);
    color*=1.-.14*(1.-f)*ease(263.,142.,r)*ease(0.,.48,f);
    color=mix(base,color,ease(.002,.041,f));
  }else{
    float a0=mix(axis,end,u),a1=mix(bound,end,u);
    float r0=radius(a0).x,r1=radius(a1).y,r=mix(r0,r1,f);
    vec3 first=closedAt(hinge-vec2(cos(a0),sin(a0))*(d*r0/r));
    vec3 last=openAt(hinge-vec2(cos(a1),sin(a1))*(d*r1/r));
    color=mix(first,last,mix(f,ease(0.,.12,f),ease(.091,.002,u)));
    float z=max(ease(.32,0.,u),ease(1.,.42,u)*mix(.66,1.,ease(r*.66,r*.97,d)));
    color=mix(base,color,z);
  }
  if(d<8.)color=mix(mix(base,openAt(p),ease(0.,.47,f)),color,ease(3.,7.9,d));
  return mix(base,color,ease(260.,280.,p.x)*ease(800.,754.,p.y)*ease(369.,452.,p.y));
}
vec3 jaw(vec2 p,float f,vec3 base){
  if(f<.00006||p.x>509.||p.x<260.||p.y<373.||p.y>801.)return base;
  vec3 col=aperture(p,f,base);
  float edge=abs(hinge.y-p.y-.112*(hinge.x-p.x));
  if(edge<11.+(hinge.x-p.x)*.62*f&&f<.87){
    float a=ease(.87,.16,f),spread=.62+.77*a;
    vec3 avg=col;
    for(int i=-2;i<=2;i++){
      if(i==0)continue;
      vec2 v=p+vec2(.255,.50*spread)*float(i);
      avg+=aperture(v,f,closedAt(v));
    }
    col=mix(col,avg*.2,a);
  }
  return col;
}
vec3 eye(vec2 p,vec3 gold){
  vec2 v=rot(p-P[3].yz,-.138);
  if(abs(v.x)>63.||abs(v.y)>74.)return gold;
  float f=P[1].y,z=sat(P[1].z),turn=P[1].w,gaze=P[2].x;
  float w=41.+.98*f,r=length(v/vec2(w,50.5));
  float dim=bell(max(0.,r-.88)/.165);
  vec2 ray=vec2(-3.1*gaze-2.4*turn+1.6*f,-3.8*f+1.8*gaze);
  vec3 enamel=source(vec2(555.43,482.9)+rot(v-ray*ease(.97,.68,r),.138));
  enamel+=vec3(29,27,20)*(ease(125.,200.,enamel.r)*(.22+.60*P[2].z+.50*f));
  enamel=mix(enamel,vec3(36,30,17),.62*ease(.966,1.064,r));
  float span=ease(w+3.,w-3.,abs(v.x)),bend=8.9*(1.-sq(v.x/w));
  float line=mix(-bend,bend,.047*f)+3.,ring=arc(v.x/(w+.94));
  float h=(51.3*(1.-z)+2.3*z)*ring;
  float top=line*z-h,bot=line*z+h;
  float gap=ease(top-2.3,top+2.3,v.y)*ease(bot+2.2,bot-2.2,v.y)*ease(1.,.941,z);
  float lid=ease(.01,.38,z);
  vec3 col=gold*(1.-.104*dim*(1.-z)-.069*lid*bell((v.y-top)/3.07)*span);
  col+=vec3(12,8,3)*(lid*bell((v.y-top+5.)/4.)*span);
  col=mix(col,enamel,ease(1.061,.943,r)*mix(1.,gap,ease(0.,.101,z)));
  float thick=.28+ring*(1.03+1.63*z)+sq(ring)*1.68;
  float cover=ease(thick+1.24,thick-1.,abs(v.y-top))*ease(w+.3,w-3.,abs(v.x));
  cover*=mix(ease(1.09,.83,r),1.,ease(.75,1.,z));
  col*=1.-.102*bell((v.y-top)/7.)*span*lid;
  return mix(col,vec3(61,34,8)+(gold-vec3(226,146,6))*.21,cover*ease(.12,.61,z));
}
vec3 earring(vec2 p,vec3 col){
  float angle=P[5].x,f=P[1].y,flare=P[2].z;
  vec2 pin=P[5].yz,wire=vec2(sin(angle),cos(angle));
  vec2 b=p-pin-wire*28.,u=p-pin-wire*74.92;
  float sh=sin(P[2].w+angle)*8.2+1.4*P[2].x;
  float d=length(p-pin-wire*clamp(dot(p-pin,wire),0.,74.92));
  col*=1.-(.198*bell(length(u-vec2(10,8))/33.)+.147*bell(length(b-vec2(4,2))/12.))*ease(35.,65.,col.r);
  float fx=bell((p.y-pin.y-8.)/3.1)+bell((p.y-pin.y-39.)/2.25);
  col=mix(col,vec3(114,71,14)+vec3(121,100,49)*fx,ease(1.9,.16,d)*ease(-3.,5.,p.y-pin.y));
  float r=length(b);
  if(r<12.){
    vec3 tint=source(vec2(800.36,652.67)+b-vec2(.29*sh*ease(9.,4.,r),0.));
    col=mix(col,tint+vec3(40,24,11)*(flare*bell(length(b+vec2(3,4))/4.1)),ease(11.,9.2,r));
  }
  float m=length(u/vec2(34.85,35.8));
  if(m<1.14){
    sh*=1.23;
    vec2 offset=vec2(sh,-.39*sh-1.4*f);
    vec3 pigment=source(vec2(800.5,699.52)+rot(u,.35*angle)-offset*ease(.95,.62,m));
    float spec=bell(length(u+vec2(10.2,9.5)-offset)/6.8);
    float rim=.103*bell((m-.86)/.074)*ease(5.,24.,u.y);
    pigment=pigment*(1.+rim+.087*(f*.38+flare*.82))+vec3(38,36,36)*spec*(.42+.58*flare);
    col=mix(col,pigment,ease(1.05,.912,m));
  }
  return col;
}
void main(){
  vec2 p=coord();
  vec3 color=textureLod(tex0,(p+.5)/1254.,0.).rgb*255.;
  float turn=P[1].w,f=P[1].y,breath=P[1].x,roll=P[2].w;
  vec2 center=vec2(P[3].w,P[4].x);
  vec2 a=rot((p-center)/P[4].y,-roll)+vec2(609,532);
  vec2 tilt=vec2(.063*turn,.024*f-.01*turn);
  vec2 v=a-tilt*relief(a-tilt*relief(a));
  if(v.y<832.&&v.x>237.&&v.x<1110.&&v.y>65.){
    vec4 face=textureLod(tex1,uv(v,vec2(239,67),vec2(869,764)),0.);
    if(face.a>.001){
      vec3 col=eye(v,jaw(v,f,face.rgb*255.));
      float highlight=bell((v.x-427.+37.*turn)/132.)*bell((v.y-439.+14.*f)/164.);
      float aura=ease(660.,389.,v.y)*bell((v.x-633.)/272.);
      float light=.971+.029*P[3].x-.052*turn*(v.x-570.)/350.+.052*f*highlight+.014*breath*aura;
      col=col*mix(1.,light,ease(36.,80.,col.r))+vec3(8,7,3)*f*highlight;
      color=mix(color,col,face.a);
    }
  }
  if(p.y>695.&&p.x>222.&&p.x<1128.){
    vec2 st=p+vec2((breath*1.9-turn*4.7)*ease(1253.,873.,p.y),(P[2].y*10.1+breath*4.4)*ease(1244.,781.,p.y));
    vec4 coat=textureLod(tex2,uv(st,vec2(239,750),vec2(877,504)),0.);
    float deep=ease(905.,755.,p.y)*ease(464.,611.,p.x)*ease(958.,781.,p.x);
    color=mix(color,coat.rgb*255.*(1.+.016*breath+deep*(.042*P[2].y-.028*P[2].x)),coat.a);
  }
  if(v.x>765.&&v.y<1040.&&v.y>105.){
    float depth=ease(315.,949.,v.y);
    float diff=(mix(P[4].z,P[4].w,depth)+.009*mix(sin(P[0].y*3.-depth*4.3),sin(-depth*4.3),P[0].z))*depth;
    float dy=v.y-330.;
    vec2 st=v+vec2(-dy*diff+.045*dy*depth*sin(roll),diff*(v.x-960.)-.6*dy*diff*diff);
    vec4 cloth=textureLod(tex3,uv(st,vec2(861,177),vec2(338,801)),0.);
    float lift=.036*turn+.049*depth*mix(sin(P[0].y*3.+v.x*.022+depth*3.),sin(v.x*.022+depth*3.),P[0].z);
    color=mix(color,cloth.rgb*255.*(1.+lift*ease(35.,85.,cloth.r*255.)),cloth.a);
  }
  vec2 nearPin=p-P[5].yz;
  if(abs(nearPin.x)<116.&&nearPin.y> -9.&&nearPin.y<178.)color=earring(p,color);
  pixel=vec4(color/255.,1.);
}
`,[img.back,img.face,img.coat,img.cloth,img.art,img.rest,img.open,{w:513,h:1,bytes:radii}]);
  // The fallback keeps the same angles and pivots, with a smaller shading budget.
  let rest,open;
  const rate=Math.min(1,Math.max(.32,n/S*1.23));
  const w=Math.ceil(250*rate),h=Math.ceil(438*rate),patch=surface(w,h);
  const mouth=patch.createImageData(w,h),base=patch.createImageData(w,h);
  const A=[0,0,0],B=[0,0,0],F=[0,0,0];
  const curve=data.radii;
  function radius(id,a){
    const s=clamp((a+2)*128,0,511.99),k=2*(s|0)+id;
    return mix(curve[k],curve[k+2],s-(s|0));
  }
  const ratio0=radius(1,lower),ratio1=radius(1,upper),rMid=radius(0,axis);
  const geom=new Float32Array(w*h*5);
  function prepare(){
  rest=texture(img.rest);open=texture(img.open);
  for(let j=0,k=0;j<h;j++)for(let i=0;i<w;i++,k++){
    const x=259+250*(i+.5)/w,y=369+438*(j+.5)/h;
    const theta=atan2(hy-y,hx-x),dist=Math.hypot(hx-x,hy-y);
    geom.set([x,y,theta,dist,step(260,280,x)*step(800,754,y)*step(369,452,y)],5*k);
    rest(x,y,F);base.data.set([F[0],F[1],F[2],255],k*4);
  }
  }
  function jaw(f){
    const rgba=mouth.data;
    for(let k=0;k<w*h;k++){
      const m=5*k,x=geom[m],y=geom[m+1],theta=geom[m+2],d=geom[m+3],fade=geom[m+4],idx=k*4;
      if(!fade||Math.abs(theta)>1.64&&d>=19){rgba[idx+3]=0;continue}
      const boundary=theta<axis?lower:upper,end=theta<axis?-1.59:1.49;
      const angle=mix(axis,boundary,f),amount=(theta-angle)/(end-angle);
      let alpha=1,power=1,blend=1;
      if(Math.abs(theta)>1.64||d<1){
        open(x,y,B);alpha=step(0,.41,f)*step(19,5,d);
      }else if(amount<0){
        const a=axis+(theta-axis)/f;
        const r=d/(f+(1-f)*rMid/mix(ratio0,ratio1,step(lower,upper,a)));
        open(hx-cos(a)*r,hy-sin(a)*r,B);
        power=1-.14*(1-f)*step(263,142,r)*step(0,.48,f);
        alpha=step(.002,.041,f);
      }else{
        const a=mix(axis,end,amount),b=mix(boundary,end,amount);
        const r0=radius(0,a),r1=radius(1,b),r=mix(r0,r1,f);
        rest(hx-cos(a)*d*r0/r,hy-sin(a)*d*r0/r,A);
        open(hx-cos(b)*d*r1/r,hy-sin(b)*d*r1/r,B);
        blend=mix(f,step(0,.12,f),step(.091,.002,amount));
        alpha=Math.max(step(.32,0,amount),step(1,.42,amount)*mix(.66,1,step(r*.66,r*.97,d)));
      }
      const tip=step(3,7.9,d);
      if(tip<1)open(x,y,F);
      for(let i=0;i<3;i++){
        const gold=base.data[idx+i],shade=mix(gold,mix(A[i],B[i],blend)*power,alpha);
        rgba[idx+i]=tip<1?mix(mix(gold,F[i],step(0,.47,f)),shade,tip):shade;
      }
      rgba[idx+3]=255*fade*step(509,492,x);
    }
    patch.putImageData(mouth,0,0);c.drawImage(patch.canvas,259,369,250,438);
  }
  function eye(q){
    const z=clamp(q[2]),width=41+.98*q[1],h=51.3*(1-z)+2.3*z;
    function curve(sign){
      for(let i=0;i<=36;i++){
        const u=sign*(i/18-1),s=1-u*u;
        c.lineTo(u*width,z*(3-8.9*s*(1-.094*q[1]))+sign*h*sqrt(Math.max(0,s)));
      }
    }
    c.save();c.translate(q[9],q[10]);c.rotate(.138);
    c.save();c.beginPath();curve(-1);curve(1);c.closePath();c.clip();
    c.rotate(-.138);c.globalAlpha=step(1,.94,z);
    c.drawImage(img.art.im,555.43-474-53,482.9-403-57,106,114,-53,-57,106,114);
    c.restore();
    if(z>.12){
      c.beginPath();
      for(const side of [-1,1])for(let i=0;i<=45;i++){
        const u=side*(i/22.5-1),s=1-u*u,r=sqrt(Math.max(0,s));
        const top=z*(3-8.9*s*(1-.094*q[1]))-h*r;
        c.lineTo(u*width,top+side*(.28+r*(1.03+1.63*z)+s*1.68));
      }
      c.fillStyle='#432109';c.globalAlpha=step(.12,.61,z);c.closePath();c.fill();
    }
    c.restore();
  }
  function jewel(q){
    const a=q[16],midX=q[17]+sin(a)*74.92,midY=q[18]+cos(a)*74.92;
    const sh=sin(q[7]+a)*8.2+1.4*q[4];
    c.save();
    c.beginPath();c.moveTo(q[17],q[18]);c.lineTo(midX,midY);c.strokeStyle='#966416';c.lineWidth=2.45;c.stroke();
    c.save();c.beginPath();c.arc(q[17]+sin(a)*28,q[18]+cos(a)*28,9,0,TAU);
    c.clip();
    c.drawImage(img.art.im,800.36-474-12,652.67-403-12,24,24,q[17]+sin(a)*28-12,q[18]+cos(a)*28-12,24,24);
    c.restore();
    c.translate(midX,midY);c.rotate(-.35*a);
    c.beginPath();c.ellipse(0,0,34.3,35.3,0,0,TAU);
    c.shadowColor='rgba(15,8,0,.35)';c.shadowBlur=9*n/S;c.shadowOffsetX=7*n/S;c.shadowOffsetY=8*n/S;
    c.fillStyle='#63421e';c.fill();c.shadowColor='transparent';c.clip();
    c.drawImage(img.art.im,800.5-474-38,699.52-403-38,76,76,-38,-38,76,76);
    const lum=c.createRadialGradient(-10+sh,-10-sh*.39,0,-10+sh,-10-sh*.39,13);
    lum.addColorStop(0,'rgba(255,255,240,'+(.17+.4*q[6]+.13*q[1])+')');lum.addColorStop(1,'rgba(255,240,215,0)');
    c.fillStyle=lum;c.fillRect(-36,-36,72,72);c.restore();
  }
  rig.span=(q,rest,home,quiet)=>home?.50+.28*clamp(q[1])+.07*Math.abs(q[3]):.29+.25*quiet;
  rig.adjust=(q,leg,goal,raw,u)=>{
    if(!leg.home)return;
    const {from,rate,span}=leg;
    // Finish a blink, then settle the jaw and head. The pendulum at the
    // ear is last to lose its energy. The hinge and pin share the head pose.
    for(const i of [1,2,4,9,10]){
      const end=i===2?.42:i===1?.8:.64;
      q[i]=mix(from[i],goal[i],step(0,end,u));
    }
    const angle=from[16]-goal[16],speed=clamp(rate[16],-1.5,1.5);
    const kick=clamp((from[11]-goal[11])*.0014,-.025,.025);
    const envelope=(1-u)**2*Math.exp(-1.4*u);
    q[16]=goal[16]+envelope*(angle*Math.cos(8.3*u)+
      ((speed*span+3.4*angle)/8.3+kick)*Math.sin(8.3*u));
  };
  return (t,q,quiet)=>{
    const f=clamp(q[1]),phase=t*TAU/8;
    if(render){
      params[1]=phase;params[2]=quiet;params.set(q,4);
      if(render(params))return;
    }
    if(!rest)prepare();
    const sx=-q[0]*1.9+q[3]*4.7,sy=q[5]*10.1+q[0]*4.4;
    draw(c,img.back);
    function head(){
      c.translate(q[11],q[12]);c.rotate(q[7]);c.scale(q[13],q[13]);c.translate(-609,-532);
    }
    c.save();head();draw(c,img.face);if(f>.00006)jaw(f);
    c.save();c.translate(q[3]*13,f*4-1.7*q[3]);eye(q);c.restore();c.restore();
    c.save();c.translate(0,S);c.transform(1,0,-sx/470,1+sy/470,0,0);c.translate(0,-S);draw(c,img.coat);c.restore();
    c.save();head();c.translate(960,330);c.rotate(-(.68*q[15]+.32*q[14]+.006*mix(sin(3*phase-4.3),sin(-4.3),quiet)));c.translate(-960,-330);draw(c,img.cloth);c.restore();
    jewel(q);
  };
});
