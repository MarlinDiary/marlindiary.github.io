/* Headphone groove. Reproject the face in its upright UV plane, keep the
   teeth separate from the lips, and connect the moving wire endpoints. */
ChenyeLoops.scene('cj',10,({gpu,rig,c,n,S,img,TAU,step,texture,surface,pixels,mix,clamp,draw,sample,data})=>{
  const {sin,cos,exp,sqrt,tanh}=Math,ca=cos(.479),sa=sin(.479),sq=x=>x*x;
  let mask,src,rest,smile;
  const w=Math.ceil(Math.min(1,n/S*1.32)*390),h=Math.ceil(w*342/390);
  const layer=surface(w,h),face=layer.createImageData(w,h);
  const A=[0,0,0],B=[0,0,0],C=[0,0,0],P=[0,0,0];
  function map(fn,x,y,out){
    x=(x-439.5)*.3125;y=(y-431.5)*.3125;
    fn(365.5+ca*x+sa*y,281.5-sa*x+ca*y,out);
  }
  function color(rx,ry,q,t){
    src(rx,ry,C);
    const x=((rx-365.5)*ca-(ry-281.5)*sa)*3.2+439.5,y=((rx-365.5)*sa+(ry-281.5)*ca)*3.2+431.5;
    const mask=step(74,195,x)*step(694,608,x)*step(85,208,y)*step(856,749,y);
    if(!mask)return;
    const a=clamp(q[0]+.07*q[0]*(1-q[0])*cos(t*TAU*.3)*tanh((x-466)*.027)),j=clamp(q[1]);
    const u=(x-mix(352,330,a))/mix(270,293,a);
    const index=clamp(u*128,0,127.999),k=3*(index|0),r=index-(index|0),l=data.lip;
    const start=mix(l[k],l[k+3],r),top=mix(l[k+1],l[k+4],r),bottom=mix(l[k+2],l[k+5],r);
    const skin=step(-.38,-.018,u)*step(1.22,1.002,u);
    const high=start+skin*(top-start)*(.72*a+.28*j),low=high+(bottom-top)*j*skin;
    const shift=(13.1*step(86,289,x)*step(632,339,x)+5.1*step(509,598,x))*step(88,220,y)*step(522,340,y);
    const area=step(308,492,y)*step(842,735,y);
    const px=x+skin*(352+270*u-x)*area-a*shift,py=x+skin*(330+293*u-x)*area+(1-a)*shift;
    const side=step((high+low)*.5-3,(high+low)*.5+3,y),edge=mix(high,low,side);
    const fade=skin*mix(step(353,519,y),step(851,736,y),side);
    const dy=(9.48*step(94,209,y)*step(316,216,y)-18.2*step(288,430,y)*step(640,465,y))*step(669,541,x);
    const brow=step(95,190,y)*step(285,214,y)*q[3]*10.3;
    const dx=(x-(x>445?583:279))/(x>445?54:67),shut=step(1.15,.72,Math.abs(dx))*step(273,298,y)*step(350,316,y);
    const lid=shut*q[2]*11*step(132,258,y)*step(361,322,y),center=(x>445?308:299)+12*dx*dx;
    const yy=y+brow+tanh((y-center-4)/5)*.86*lid-lid*.12;
    map(rest,px,yy-a*dy*(1-fade)+(start-edge)*fade,A);
    map(smile,py,yy+(1-a)*dy*(1-fade)+(mix(top,bottom,side)-edge)*fade,B);
    const opening=low-high;
    let aa=0,light=1;
    if(opening>.1&&y>=high-5&&y<=low+5&&u>0&&u<1){
      const z=top+y-high+(1-j)*Math.min(38,bottom-top)*.37;
      const v=step(.54,.82,(y-high)/Math.max(1,opening))*step(.2,.85,j);
      map(smile,330+293*u,clamp(mix(z,Math.max(z,bottom+y-low),v),top,bottom),P);
      light=(.38+.62*step(1,39,opening))*(.93+.07*j);
      aa=step(-3.6,6.3,y-high)*step(-4.4,6.2,low-y)*step(0,9,opening);
    }
    const illumination=1-.38*(x-418)*.0021*q[8]+.18*q[7]*(y-450)*.002;
    for(let i=0;i<3;i++)C[i]=mix(C[i],mix(mix(A[i],B[i],a),P[i]*light,aa)*illumination,mask);
  }
  function relief(x,y){
    const a=((x-365.5)*ca-(y-281.5)*sa)*3.2+439.5,b=((x-365.5)*sa+(y-281.5)*ca)*3.2+431.5;
    return 113*sqrt(clamp(1-.934*(sq((a-372)/358)+sq((b-390)/481))))+26*exp(-sq((a-485)/75)-sq((b-406)/92))+13*exp(-sq((a-475)/136)-sq((b-680)/179))+17*exp(-sq((b-457)/250));
  }
  function head(q,t){
    const dest=face.data,alpha=mask.data,mw=mask.width;
    const div=1/(q[21]*q[24]-q[22]*q[23]);
    for(let j=0,k=0;j<h;j++)for(let i=0;i<w;i++,k+=4){
      const x=138+(i+.5)*390/w-q[19],y=124+(j+.5)*342/h-q[20];
      const sx=q[17]+(x*q[24]-y*q[23])*div,sy=q[18]+(y*q[21]-x*q[22])*div;
      const z=relief(sx,sy);
      const u=sx-z*(q[25]*q[24]-q[26]*q[23])*div,v=sy-z*(q[26]*q[21]-q[25]*q[22])*div;
      const a=u-img.head.x,b=v-img.head.y;
      if(a<0||b<0||a>=mw-1||b>=mask.height-1){dest[k+3]=0;continue}
      const l=((a|0)+(b|0)*mw)*4+3,r=l+mw*4,f=a-(a|0);
      const m=mix(mix(alpha[l],alpha[l+4],f),mix(alpha[r],alpha[r+4],f),b-(b|0));
      dest[k+3]=m;if(!dest[k+3])continue;
      color(u,v,q,t);dest[k]=C[0];dest[k+1]=C[1];dest[k+2]=C[2];
    }
    layer.putImageData(face,0,0);c.drawImage(layer.canvas,138,124,390,342);
  }
  const cables=[
    [[282,418],[344,477],[360,484],[394,495],[470,518],[510,529],[562,540],[586,548]],
    [[486,317],[523,361],[544,409],[577,462],[586,548]],
    [[586,548],[621,589],[660,624],[692,646],[731,667]],
    [[844,705],[875,720],[929,804]],
    [[814,625],[816,613],[822,602],[834,594],[842,598],[848,608],[857,633],[865,661],[875,720]]
  ];
  function wires(q,phase,quiet){
    function offset(k,[x,y],z=0){
      return [q[k+2]-x+q[k+4]*(x-q[k])+q[k+6]*(y-q[k+1])+q[k+8]*z,
              q[k+3]-y+q[k+5]*(x-q[k])+q[k+7]*(y-q[k+1])+q[k+9]*z];
    }
    const joint=[q[10]*.76,q[11]*.76-3*q[4]],center=[(q[29]-678)*.46,(q[30]-852)*.46-3*q[4]];
    const tail=[-.72*q[4],-2.28*q[4]-1.64*q[6]+.61*q[5]];
    const begin=[offset(17,cables[0][0],relief(282,418)),offset(17,cables[1][0],relief(486,317)),joint,offset(27,[844,705]),offset(27,[814,625])];
    const end=[joint,joint,offset(27,[731,667]),tail,center];
    c.save();c.lineCap='round';c.lineJoin='round';
    for(let i=0;i<cables.length;i++){
      const pts=cables[i];c.beginPath();
      pts.forEach(([x,y],j)=>{
        const u=j/(pts.length-1),s=sin(Math.PI*u),a=begin[i],b=end[i];
        const dx=i===3&&j===1?center[0]:mix(a[0],b[0],u)+s*(1.44*mix(sin(5*phase+.07*y),sin(.07*y),quiet)+.61*q[5]);
        const dy=i===3&&j===1?center[1]:mix(a[1],b[1],u)+s*(1.63*mix(sin(3*phase+.03*x),sin(.03*x),quiet)+.84*q[4]);
        c.lineTo(x+dx,y+dy);
      });
      c.strokeStyle='#302b2d';c.lineWidth=4.8;c.stroke();c.strokeStyle='#464143';c.lineWidth=1.8;c.stroke();
    }
    c.restore();
  }
  const lip=new Uint8Array(4*129);
  for(let i=0;i<129;i++)for(let j=0;j<3;j++)lip[4*i+j]=Math.round(data.lip[i*3+j]-500);
  const state=new Float32Array(27*4);
  const render=gpu(`// Rigid poses in camera coordinates. Depth only affects the face and neck.
vec2 forward(int i,vec2 p,float z){
  int k=6+3*i;vec4 r=P[k];return r.zw+mat2(P[k+1].xy,P[k+1].zw)*(p-r.xy)+P[k+2].xy*z;
}
vec2 back(int i,vec2 p,float z){
  int k=6+3*i;vec4 r=P[k];return r.xy+inverse(mat2(P[k+1].xy,P[k+1].zw))*(p-r.zw-P[k+2].xy*z);
}
vec2 faceUV(vec2 p){return rot(p-vec2(365.5,281.5),.479)*3.2+vec2(439.5,431.5);}
vec2 raw(vec2 uv){return rot(uv-vec2(439.5,431.5),-.479)*.3125+vec2(365.5,281.5);}
float relief(vec2 p){
  vec2 u=faceUV(p);
  vec2 m=(u-vec2(372,390))/vec2(358,481);
  return 113.*sqrt(sat(1.-.934*dot(m,m)))+26.*bell((u.x-485.)/75.)*bell((u.y-406.)/92.)+
    13.*bell((u.x-475.)/136.)*bell((u.y-680.)/179.)+17.*bell((u.y-457.)/250.);
}
vec2 mapTo(vec2 p,vec2 origin,vec2 dims){return (p-origin+.5)/dims;}
vec4 portrait(vec2 p){return textureLod(tex2,mapTo(p,vec2(171,151),vec2(327,289)),0.);}
vec4 phone(vec2 p){return textureLod(tex3,mapTo(p,vec2(189,618),vec2(688,536)),0.);}
vec3 expression(sampler2D image,vec2 uv){return textureLod(image,mapTo(raw(uv),vec2(135,112),vec2(417,396)),0.).rgb;}
vec3 face(vec2 p,vec3 color){
  vec2 v=faceUV(p);float x=v.x,y=v.y;
  float infl=ease(74.,195.,x)*ease(694.,608.,x)*ease(85.,208.,y)*ease(856.,749.,y);
  if(infl<.0001)return color;
  float a=P[1].x,j=P[1].y;
  a=sat(a+.07*a*(1.-a)*cos(P[0].y*1.8849556)*tanh((x-466.)*.027));
  float u=(x-mix(352.,330.,a))/mix(270.,293.,a);
  vec3 lip=textureLod(tex11,vec2((sat(u)*128.+.5)/129.,.5),0.).rgb*255.+500.;
  float skin=ease(-.38,-.018,u)*ease(1.22,1.002,u);
  float hi=lip.x+skin*(lip.y-lip.x)*(.72*a+.28*j),lo=hi+(lip.z-lip.y)*j*skin;
  float area=ease(308.,492.,y)*ease(842.,735.,y);
  float shift=(13.1*ease(86.,289.,x)*ease(632.,339.,x)+5.1*ease(509.,598.,x))*ease(88.,220.,y)*ease(522.,340.,y);
  float px=x+skin*(352.+270.*u-x)*area-a*shift;
  float py=x+skin*(330.+293.*u-x)*area+(1.-a)*shift;
  float side=ease((hi+lo)*.5-3.,(hi+lo)*.5+3.,y),edge=mix(hi,lo,side);
  float fade=skin*mix(ease(353.,519.,y),ease(851.,736.,y),side);
  float dy=(9.48*ease(94.,209.,y)*ease(316.,216.,y)-18.2*ease(288.,430.,y)*ease(640.,465.,y))*ease(669.,541.,x);
  float brow=ease(95.,190.,y)*ease(285.,214.,y)*P[1].w*10.3;
  float dx=(x-(x>445.?583.:279.))/(x>445.?54.:67.);
  float shut=ease(1.15,.72,abs(dx))*ease(273.,298.,y)*ease(350.,316.,y);
  float lid=shut*P[1].z*11.*ease(132.,258.,y)*ease(361.,322.,y);
  float center=(x>445.?308.:299.)+12.*dx*dx;
  float yy=y+brow+(tanh((y-center-4.)/5.)*.86-.12)*lid;
  vec3 c=mix(expression(tex4,vec2(px,yy-a*dy*(1.-fade)+(lip.x-edge)*fade)),
             expression(tex5,vec2(py,yy+(1.-a)*dy*(1.-fade)+(mix(lip.y,lip.z,side)-edge)*fade)),a);
  if(lo-hi>.1&&y>=hi-5.&&y<=lo+5.&&u>0.&&u<1.){
    float z=lip.y+y-hi+(1.-j)*min(38.,lip.z-lip.y)*.37;
    float w=ease(.54,.82,(y-hi)/max(1.,lo-hi))*ease(.2,.85,j);
    float h=clamp(mix(z,max(z,lip.z+y-lo),w),lip.y,lip.z);
    float light=(.38+.62*ease(1.,39.,lo-hi))*(.93+.07*j);
    c=mix(c,expression(tex5,vec2(330.+293.*u,h))*light,ease(-3.6,6.3,y-hi)*ease(-4.4,6.2,lo-y)*ease(0.,9.,lo-hi));
  }
  return mix(color,c*(1.+.036*a*bell((x-262.)/117.)*bell((y-413.)/79.)-.028*P[1].z*shut),infl);
}
vec2 torso(vec2 p,float mask){
  vec2 u=rot(p-vec2(579,620),-.822);
  float a=P[2].x,b=P[2].y,l=P[2].z;
  float h=bell(u.x/293.)*bell(u.y/364.)*ease(408.,551.,p.y)*ease(1054.,778.,p.y);
  float z=ease(1256.,961.,p.y)*ease(197.,393.,p.y);
  vec2 drift=P[3].zw*(.76*ease(371.,491.,p.y)*ease(925.,746.,p.y))+
    vec2(.01585*u.y,-3.85-.015*u.y)*(a*h);
  drift+=(forward(0,vec2(375,394),38.)-vec2(375,394))*(.64*ease(511.,374.,p.y));
  return mix(drift*mask,vec2(-.72*a,-2.28*a-1.64*l+.61*b)*z,ease(746.,910.,p.x)*ease(640.,841.,p.y));
}
vec3 finger(vec3 c,vec2 h,int i,sampler2D image,vec2 o,vec2 dim,float tap){
  float f=ease(-8.,34.,h.y-P[6+3*(i+2)].y);
  vec2 p=mix(h,back(i+2,h,0.),f);
  vec4 col=textureLod(image,mapTo(p,o,dim),0.);
  vec2 shadow=p-vec2(3.1*tap,4.3*tap+1.3);
  float shade=textureLod(image,mapTo(shadow,o,dim),0.).a*ease(861.,932.,h.y-.58*(h.x-923.));
  return mix(c*(1.-.19*shade*(1.-.25*tap)),col.rgb*(1.+.071*tap*f),col.a);
}
void main(){
  vec2 p=coord();
  float x=p.x,y=p.y;
  float weight=ease(.048,.71,textureLod(tex1,mapTo(p,vec2(143,320),vec2(961,881)),0.).a);
  vec2 delta=vec2(0.);
  if(y>287.&&x>117.&&x<1117.&&y<1055.)delta=torso(p,weight);
  vec3 c=textureLod(tex0,(p-delta+.5)/1254.,0.).rgb;
  c*=1.+weight*bell((x-590.)/253.)*bell((y-618.)/201.)*(.016*P[2].x+.011*P[2].z);
  if(x>123.&&x<544.&&y>114.&&y<486.){
    float shade=portrait(back(0,p-vec2(1.,6.4),39.)).a;
    c*=1.-.171*shade*ease(290.,352.,x)*ease(470.,441.,y);
    vec2 v=back(0,p,0.);
    for(int j=0;j<3;j++)v=back(0,p,relief(v));
    vec4 tex=portrait(v);
    if(tex.a>0.){
      vec2 uv=faceUV(v);
      vec3 tint=face(v,tex.rgb);
      if(uv.x>170.&&uv.x<652.&&uv.y>262.&&uv.y<749.&&(abs(uv.y-302.)<62.||uv.y>499.)){
        vec3 avg=vec3(0.);
        for(int i=0;i<4;i++){
          vec2 pt=v+vec2(i<2?-.524:.524,(i%2)==0?-.524:.524);
          avg+=face(pt,portrait(pt).rgb);
        }
        tint=mix(tint,avg*.25,.79);
      }
      tint*=1.-.38*(uv.x-418.)*.0021*P[3].x+.18*P[2].w*(uv.y-450.)*.002;
      c=mix(c,tint,tex.a);
    }
  }
  // The painted elbow remains registered with the upper arm at all times.
  if(x>150.&&x<930.&&y>565.&&y<1190.){
    vec2 uv=mix(p,back(1,p,0.),ease(261.,657.,x));
    vec4 hand=phone(uv);
    if(x>412.&&y<1030.)c*=1.-.072*phone(uv-vec2(3,5)).a-.094*phone(uv-vec2(1,3)).a;
    c=mix(c,hand.rgb*(1.+.014*P[2].x*ease(405.,608.,x)),hand.a);
  }
  if(x>798.&&x<1056.&&y>812.&&y<1094.){
    vec2 h=p-torso(p,1.);
    c=finger(c,h,0,tex6,vec2(830,830),vec2(90,117),P[4].x);
    c=finger(c,h,4,tex10,vec2(918,880),vec2(117,167),P[5].x);
    c=finger(c,h,3,tex9,vec2(876,874),vec2(133,184),P[4].w);
    c=finger(c,h,2,tex8,vec2(846,862),vec2(130,185),P[4].z);
    c=finger(c,h,1,tex7,vec2(829,846),vec2(113,168),P[4].y);
  }
  pixel=vec4(c,1.);
}
`,
    [img.room,img.torso,img.head,img.phone,img.rest,img.grin,img.f0,img.f1,img.f2,img.f3,img.f4,{w:129,h:1,bytes:lip}]);
  // CPU equivalent of the inverse skinning step for the grounded arm and fingertips.
  function skinned(a,axis){
    const {x,y,w,h}=a,m=pixels(a).data,scale=Math.min(1,n*1.16/S),pad=32;
    const ww=Math.ceil((w+2*pad)*scale),hh=Math.ceil((h+2*pad)*scale);
    const buf=surface(ww,hh),out=buf.createImageData(ww,hh),d=out.data;
    return (q,k,dx=0,dy=0)=>{
      const div=1/(q[k+4]*q[k+7]-q[k+5]*q[k+6]);
      for(let j=0,v=0;j<hh;j++){
        const py=(j+.5)/scale+y-pad-.5;
        const f=step(-8,34,py-q[k+1]);
        for(let i=0;i<ww;i++,v+=4){
          const px=(i+.5)/scale+x-pad-.5;
          const u=px-q[k+2],r=py-q[k+3],weight=axis?step(261,657,px):f;
          const a=mix(px,q[k]+(q[k+7]*u-q[k+6]*r)*div,weight)-x;
          const b=mix(py,q[k+1]+(q[k+4]*r-q[k+5]*u)*div,weight)-y;
          if(a<0||b<0||a>=w-1||b>=h-1){d[v+3]=0;continue}
          const z=((b|0)*w+(a|0))*4,l=z+4*w,A=a-(a|0),B=b-(b|0);
          if(!(m[z+3]|m[z+7]|m[l+3]|m[l+7])){d[v+3]=0;continue}
          for(let b=0;b<4;b++)d[v+b]=mix(mix(m[z+b],m[z+b+4],A),mix(m[l+b],m[l+b+4],A),B);
        }
      }
      buf.putImageData(out,0,0);c.drawImage(buf.canvas,x-pad+dx,y-pad+dy,ww/scale,hh/scale);
    };
  }
  let arm,hands,torso;
  rig.span=(q,rest,home,quiet)=>home?.46+.26*clamp(q[0])+.07*Math.abs(q[4]):.26+.18*quiet;
  rig.adjust=(q,leg,goal,raw,u)=>{
    if(!leg.home)return;
    // Release the fingertips before the phone and forearms come to rest.
    // Preserve independent head, torso and cable anchors, including on re-entry.
    const {from}=leg;
    for(let i=0;i<q.length;i++){
      const end=i===2?.43:i>=12&&i<17?.36:i>=37?.66:i>=27?.74:i>=17?.94:i<4?.82:1;
      q[i]=mix(from[i],goal[i],step(0,end,u));
    }
  };
  return (t,q,quiet)=>{
    // Constrain the two corners of the little finger against the moving thumb.
    // A smooth minimum keeps the wrist moving continuously near contact.
    const driftX=-.72*q[4],driftY=-2.28*q[4]-1.64*q[6]+.61*q[5];
    let clearance=100;
    for(const [x,y] of [[853,851],[858,858],[844,887]]){
      const px=q[29]+(x-q[27])*q[31]+(y-q[28])*q[33]-driftX;
      const py=q[30]+(x-q[27])*q[32]+(y-q[28])*q[34]-driftY;
      const gap=869-.54*(py-848)-px;
      clearance=.5*(clearance+gap-Math.hypot(clearance-gap,1.7));
    }
    const push=2.2*Math.log1p(Math.exp((7.8-clearance)/2.2));
    q[29]-=.82*push;q[30]-=.365*push;
    if(render){
      state[1]=t;state.set(q.subarray(0,17),4);
      for(let i=0;i<7;i++)state.set(q.subarray(17+i*10,27+i*10),24+i*12);
      if(render(state)){wires(q,t*TAU/10,quiet);return}
    }
    if(!arm){
      const m=img.torso,canvas=surface(m.w,m.h);
      canvas.drawImage(img.room.im,-m.x,-m.y,S,S);
      canvas.globalCompositeOperation='destination-in';
      canvas.drawImage(m.im,0,0,m.w,m.h);
      torso={...m,im:canvas.canvas};
      mask=pixels(img.head);src=texture(img.head);rest=texture(img.rest);smile=texture(img.grin);arm=skinned(img.phone,true);hands=[0,1,2,3,4].map(i=>skinned(img['f'+i],false))}
    draw(c,img.room);
    c.save();c.translate(0,1010);c.transform(1,0,-q[10]/630,1-(q[11]-3*q[4])/630,0,0);
    c.translate(0,-1010);draw(c,torso);c.restore();
    head(q,t);wires(q,t*TAU/10,quiet);
    c.save();c.shadowColor='rgba(38,16,9,.21)';c.shadowBlur=3*n/S;c.shadowOffsetY=4*n/S;
    arm(q,27);
    for(const i of [0,4,3,2,1]){
      c.shadowOffsetY=(1.3+4.3*q[12+i])*n/S;
      hands[i](q,37+i*10,-.72*q[4],-2.28*q[4]-1.64*q[6]+.61*q[5]);
    }
    c.restore();
  };
});
