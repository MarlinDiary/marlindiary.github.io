/* Garden. 27 hinged rigid parts, a moving shaft of light, fireflies and a shooting star. */
ChenyeLoops.scene('fly',12,({opts,gpu,rig,c,n,S,img,TAU,surface,pixels,sample,step,clamp,mix,data})=>{
  const {sin,cos,exp}=Math,bell=x=>exp(-x*x);
  const w=Math.min(n,800);let layer,back,dest;
  const order=[11,10,9,14,13,12,17,16,15,20,19,18,23,22,21,26,25,24,3,4,7,8,5,6,0,1,2];
  const stars=[],distant=[];
  // chenyeni.com: a phone's band leaves out the top of the painting, where the
  // crab flies up to meet a falling star: a third of the time it showed no
  // crab, or half of one, and never the star. There the crab rises a little
  // over half as high, and the star comes down to it. sink is how much lower
  // than in the painting it flies, and nothing on the ground, where its feet
  // stay as they were; low is that where the two meet.
  const ground=sample(0)[1];
  const sink=y=>{const h=ground-y;return opts.height&&h>0?.46*(h-60*(1-exp(-h/60))):0};
  const low=sink(sample(4.79)[1]);
  const rgb=values=>'rgb('+values.map(v=>Math.round(clamp(v,0,255))).join(',')+')';
  for(let i=0;i<data.stars.length;i+=9){
    const [x,y,r,R,G,B,cross,a,b]=data.stars.slice(i,i+9),mode=data.modes[i/9];
    const base=[R,G,B].map((v,j)=>!cross&&r<2.49?mix(v,[254,247,215][j],.51):v);
    const colors=Array.from({length:9},(_,l)=>rgb(base.map((v,j)=>mix(v,[255,248,213][j],(cross?.17:.076)*l/8))));
    stars.push({x,y,r,cross,a:a*TAU,b:b*TAU,mode,colors,front:mode===4&&r<3.55&&!cross});
  }
  // Keep the pin lights fixed on the dark brush strokes. Only their brightness changes.
  for(let i=0;i<data.distant.length;i+=7){
    const [x,y,R,G,B,seed,mode]=data.distant.slice(i,i+7);
    distant.push({x:x+.5,y:y+.5,seed,mode,energy:B/255});
  }
  function softSpot(color){
    const a=surface(64),g=a.createRadialGradient(32,32,0,32,32,32);
    for(let i=0;i<=10;i++)g.addColorStop(i/10,'rgba('+color+','+Math.max(0,exp(-.04*i*i)-.01832)+')');
    a.fillStyle=g;a.fillRect(0,0,64,64);return a.canvas;
  }
  const blue=softSpot('142,197,255'),shade=softSpot('4,15,40'),gold=softSpot('255,214,134');
  function twinkle(p,quiet){
    c.save();
    for(const s of distant){
      const pulse=.5+.5*mix(cos(p*(3+s.mode)+s.seed*TAU),cos(s.seed*TAU),quiet),peak=pulse**4;
      s.peak=peak;

      if(pulse<.6){
        c.globalAlpha=.58*(1-pulse/.6);
        c.drawImage(shade,s.x-9,s.y-9,18,18);
      }
    }
    c.globalCompositeOperation='screen';
    for(const s of distant){
      const a=s.peak;
      if(a<.007)continue;
      const r=10+6*s.energy;
      c.globalAlpha=(.17+.22*s.energy)*a;
      c.drawImage(blue,s.x-r,s.y-r,2*r,2*r);
      if(s.seed>.74)star(s.x,s.y,5.55*a,'#caebff',a*.9,true);
      else star(s.x,s.y,(1.22+.92*s.energy)*Math.sqrt(a),'#daeeff',a*.83,false);
    }
    c.restore();
  }
  function lightshow(q,p,t,front,quiet,still){
    const hit=bell((t-4.55)/1.04);
    for(const s of stars){
      if(s.front!==front)continue;
      const blink=.5+.5*sin((3+s.mode)*p+s.a+.38*sin(3*p+s.a));
      const phase=(1035-s.y)/1080+t/12*(s.mode>=3&&s.mode<=4?2:1)+.035*(sin(2*p+s.b)-sin(s.b))+.022*(sin(p+s.a)-sin(s.a));
      let y=1035-1080*(phase-Math.floor(phase));
      let x=s.x+16*sin(p*2+s.a+y*.002)+7.1*sin(3*p+s.b)+12*(1-y/990)*cos(p+s.b);
      const when=.23+.50*(.5+.5*sin(s.b+1.41));
      const energy=still?step(when,when+.26,quiet):step(when,when-.23,quiet);
      if(!energy)continue;
      let power=step(1010,860,y)*step(-34,16,y)*(.8+.25*blink);
      let r=s.r*(.91+.212*blink);
      if(s.cross){power=step(1031,890,y)*step(-39,35,y)*(.5+.5*blink);r=s.r*(.6+.54*blink)}
      else if(s.r<2.7){power*=1.05;r=Math.max(.96,s.r)*(.84+.56*blink)}
      power*=1-(front?.99:.71)*bell((x-q[0])/132)*bell((y-q[1])/112);
      power*=energy*(1-hit*bell((x-608)/70)*bell((y-160-low)/66));
      if(power<.015)continue;
      const color=s.colors[Math.round(8*blink)];
      if(s.cross||r>=2.5){
        const d=2*(r*(s.cross?.94:1.86)+2.3);
        c.globalAlpha=clamp((s.cross?.19:.095)*power*(1+.57*blink));
        c.drawImage(s.a>3.4?blue:gold,x-d,y-d,d*2,d*2);
      }
      if(s.cross){
        c.save();c.translate(x,y);c.rotate(.13*sin(3*p+s.b));
        star(0,0,r,color,power,true);c.restore();
      }else star(x,y,r,color,power,false);
    }
    c.globalAlpha=1;
  }
  // Shape-preserving Hermite interpolation for the original shooting star path.
  function curve(t,knots){
    const slope=i=>(knots[i+1][1]-knots[i][1])/(knots[i+1][0]-knots[i][0]);
    const limit=(p,q)=>p*q<=0?0:2*p*q/(p+q);
    if(t<=knots[0][0])return knots[0][1];
    for(let i=0;i<knots.length-1;i++){
      const a=knots[i],b=knots[i+1];if(t>b[0])continue;
      const d=b[0]-a[0],u=(t-a[0])/d,v=slope(i);
      const left=i?limit(slope(i-1),v):0,right=i+2<knots.length?limit(v,slope(i+1)):0;
      return mix(a[1],b[1],u*u*(3-2*u))+u*(1-u)*d*((1-u)*left-u*right);
    }
    return knots[knots.length-1][1];
  }
  const wind=new Float32Array(w),rays=new Float32Array(w),veil=new Float32Array(w);
  const render=gpu(`// The wind fields are continuous in world coordinates, independent of display density.
vec4 weather(vec2 v,float p,float t,out float bloom){
  float x=v.x,y=v.y;
  float sail=sin(3.*p+.013*x)+.39*sin(.077*x-6.*p);
  float wind=sin(4.*p-.018*x)+.53*sin(7.*p-.039*x)+.34*sin(5.*p+.09*x);
  float rays=.54*sin(.084*x+2.*p)+.33*sin(.033*x-2.*p)+.16*sin(.119*x+p)+.18*cos(.39*x+2.*p);
  float veil=.47*sin(.023*x-p)+.65*sin(.039*x+3.*p);
  float grass=ease(925.,995.,y)*ease(1256.,1105.,y),sky=ease(885.,699.,y);
  float shift=5.6*sin(2.*p+.010*y)+4.3*sin(3.*p-.004*y);
  float lift=10.*sin(2.*p+.0047*y)+4.3*cos(3.*p-.019*y);
  float air=.13*sin(4.*p)+.08*cos(5.*p)+.29*P[1].x+.17*P[1].y+.1*sin(3.*p+.019*y);

  float gust=sin(5.*p+.021*y),breeze=cos(4.*p+.032*y);
  float winds=1.+.29*sin(4.*p)+.58*P[1].x+.45*P[1].y;
  float flutter=mix(4.4*wind+2.15*gust+1.6*sail,3.5*wind+3.9*sail+2.7*breeze,ease(1009.,1196.,y))*winds;
  air+=.23*bell((t-4.9)/.4);
  float shade=bell((y-1032.)/31.)*.58*exp(-max(0.,982.-P[0].w)/180.);
  float u=(x-625.)/(222.+.000335*sq(y-491.));
  float power=ease(1.37,.64,abs(u)),a=sky*power;
  float dx=(shift+2.9*sail+.83*rays)*a+grass*(flutter+(P[1].x*8.+P[1].y*6.)*power*u);
  float dy=a*(lift+9.*veil+3.2*rays)*ease(0.,95.,y)+grass*(.78*wind+.44*breeze+.44*sail);
  float strength=power*(1.-grass*.87),light=(.33+air+.35*rays)*strength;
  float z=1.+strength*(.104*rays+.054*veil+.18*air)+.025*grass*wind-shade*bell((x-P[0].z)/123.);

  z-=strength*.26*bell((x-P[0].z)/165.)*bell((y-P[0].w)/153.);
  float radius=length(vec2((x-629.)/225.,(y-990.)/83.));
  float wave=bell((radius*195.-(t-10.43)*268.)/54.)*ease(10.43,10.71,t)*ease(11.81,10.76,t);
  wave+=bell((radius*195.-(t-.73)*333.)/62.)*P[1].x;
  bloom=bell((radius-1.)/.37)*(.65+.24*P[1].w+.08*sin(4.*p)+.08*wind+.23*rays+.73*wave)*ease(923.,958.,y);
  return vec4(dx,dy,z,light);
}
void main(){
  vec2 v=coord();
  float bloom,stillBloom=0.;
  vec4 field=weather(v,P[0].y,P[1].z,bloom);
  if(P[2].x>0.)field=mix(field,weather(v,0.,0.,stillBloom),P[2].x);
  vec3 col=textureLod(tex0,(v+.5+field.xy)/1254.,0.).rgb;
  pixel=vec4(col*field.z+(vec3(14,27,41)*field.w+vec3(39,38,7)*mix(bloom,stillBloom,P[2].x))*(1.-col)/255.,1.);
}
`,[img.garden]);
  const params=new Float32Array(12);
  function meadow(p,q,quiet){
    params.set([0,p,q[0],q[1],q[4],q[5],p*12/TAU,q[3],quiet]);
    if(render&&render(params))return;
    if(!layer){layer=surface(w);back=pixels(img.garden,w,w);dest=layer.createImageData(w,w)}
    const b=back.data,d=dest.data;
    const wave=(phase,offset)=>quiet?mix(sin(phase+offset),sin(offset),quiet):sin(phase+offset);
    for(let i=0;i<w;i++){
      const x=i*S/w;
      wind[i]=wave(4*p,-.018*x)+.53*wave(7*p,-.039*x)+.34*wave(5*p,+.09*x);
      rays[i]=.54*wave(2*p,.084*x)+.33*wave(-2*p,.033*x)+.16*wave(p,.119*x)+.18*wave(2*p,.39*x+Math.PI/2);
      veil[i]=.47*wave(-p,.023*x)+.65*wave(3*p,x*.039);
    }
    for(let j=0;j<w;j++){
      const y=j*S/w,grass=step(925,995,y)*step(1256,1105,y),sky=step(885,699,y);
      const shift=5.6*wave(2*p,+y*.010)+4.3*wave(3*p,-y*.004),lift=10*wave(p*2,+.0047*y)+4.3*wave(3*p,Math.PI/2-y*.019);
      const air=.13*wave(4*p,0)+.08*mix(cos(5*p),1,quiet)+.29*q[4]+.17*q[5]+.1*wave(3*p,+.019*y);
      const gust=2.2*wave(5*p,+.021*y),shade=bell((y-1032)/31)*.58*exp(-Math.max(0,982-q[1])/180);
      for(let i=0;i<w;i++){
        const x=i*S/w,k=(j*w+i)*4;
        const u=(x-625)/(222+.000335*(y-491)**2),power=step(1.37,.64,Math.abs(u));
        const a=sky*power,dx=(shift+3*veil[i])*a+grass*(4.2*wind[i]+gust+(q[4]*8+q[5]*6)*power*u);
        const dy=a*(lift+9*veil[i]+3.2*rays[i])*step(0,95,y)+grass*.9*wind[i];
        const tx=clamp(i+dx*w/S,0,w-1.001),ty=clamp(j+dy*w/S,0,w-1.001);
        const m=((ty|0)*w+(tx|0))*4,U=tx-(tx|0),V=ty-(ty|0);
        const strength=power*(1-grass*.87),light=(.33+air+.35*rays[i])*strength;
        const z=1+strength*(.104*rays[i]+.054*veil[i]+.18*air-.26*bell((x-q[0])/165)*bell((y-q[1])/153))+.025*grass*wind[i]-shade*bell((x-q[0])/123);
        for(let ch=0;ch<3;ch++){
          const l=m+ch,h=l+4*w;
          const v=mix(mix(b[l],b[l+4],U),mix(b[h],b[h+4],U),V);
          d[k+ch]=v*z+(ch===0?14:ch===1?27:41)*light*(1-v/255);
        }
        d[k+3]=255;
      }
    }
    layer.putImageData(dest,0,0);c.drawImage(layer.canvas,0,0,S,S);
  }
  function halo(x,y,r,color,power){
    const g=c.createRadialGradient(x,y,0,x,y,r);
    g.addColorStop(0,color);g.addColorStop(1,'rgba(0,0,0,0)');
    c.globalAlpha=clamp(power);c.fillStyle=g;c.fillRect(x-r,y-r,2*r,2*r);c.globalAlpha=1;
  }
  function star(x,y,r,color,power,cross){
    if(power<.015||r<.29)return;
    c.fillStyle=color;c.globalAlpha=clamp(power);c.beginPath();
    if(cross){
      c.moveTo(x,y-r*1.14);c.quadraticCurveTo(x+r*.07,y-r*.12,x+r,y);
      c.quadraticCurveTo(x+r*.07,y+r*.12,x,y+r*1.14);
      c.quadraticCurveTo(x-r*.07,y+r*.12,x-r,y);c.quadraticCurveTo(x-r*.07,y-r*.12,x,y-r*1.14);
    }else c.arc(x,y,Math.max(r,.63),0,TAU);
    c.fill();c.globalAlpha=1;
  }
  function puppet(q,t,p,quiet){
    c.save();c.globalCompositeOperation='screen';
    halo(q[0],q[1],174*q[2],'#81acff',.28);c.restore();
    for(let i=3;i<27;i++){
      const j=8+6*i;
      const r=(i>=9?[5.6,4.91,3.58][i%3]:7.6)*q[2];
      c.fillStyle=i===7||i===8?'#f9bc8a':'#a691e8';
      c.beginPath();c.arc(q[j],q[j+1],r,0,TAU);c.fill();
    }
    for(const i of order){
      const j=8+6*i,tex=img['p'+i];
      c.save();c.transform(q[j+2],q[j+3],q[j+4],q[j+5],q[j],q[j+1]);
      c.translate(-data.pivot[2*i],-data.pivot[2*i+1]);
      c.drawImage(tex.im,tex.x,tex.y,tex.w,tex.h);
      if(i===1||i===2){
        const blink=(bell((t-.75)/.067)+bell((t-5.07)/.075)+bell((t-10.58)/.07))*(1-quiet);
        if(blink>.022){
          c.translate(i===1?399:490,i===1?182:244);c.rotate(i===1?.48:.68);
          c.beginPath();c.ellipse(0,0,19,26,0,0,TAU);c.clip();c.fillStyle='#ffd6b0';
          const h=26*(1-blink);
          c.fillRect(-22,-27,44,27-h);c.fillRect(-22,h,44,27-h);
        }
      }else if(i===0){
        c.translate(361,326);c.rotate(.494);c.scale(.55,1);
        c.globalCompositeOperation='screen';halo((-32-q[6]*222-q[7]*92-24*sin(4*p)*(1-quiet))/.55,-36,85,'#ffe9be',.2);
      }
      c.restore();
    }
  }
  function wish(t,p,quiet){
    const power=step(2.23,3.11,t)*step(5.77,5.11,t)*(1-quiet);if(!power)return;
    const hit=bell((t-4.84)/.107);
    const x=curve(t,[[2.24,756],[2.9,702],[4.1,644],[4.81,619],[5.14,646],[5.85,723]]);
    const y=low+curve(t,[[2.24,26],[3.28,104],[4.14,136],[4.79,173],[5.15,107],[5.66,-49]]);
    const r=(17.3+3.1*cos(9*p+2)+8*bell((t-4.61)/.6))*(1+.7*hit);
    c.globalCompositeOperation='screen';
    halo(x,y,104+hit*75,'#f3a552',(.205+.41*hit)*power);
    halo(x,y,39+hit*14,'#ffde78',.41*power);
    c.globalCompositeOperation='source-over';
    star(x,y,r,hit>.69?'#fffff5':'#fff196',power,true);star(x,y,r*.63,'#fffff8',power,true);
  }
  // The last two channels are seconds since contact and impact strength.
  // They travel with the pose, so touching down during an early return does
  // not depend on the nominal 10.5 s landing frame of the twelve-second film.
  const touchdown=10.49,tail=.51;
  rig.pose=(t,out=new Float32Array(172))=>{
    sample(t,out);
    const d=sink(out[1]);
    if(d){out[1]+=d;for(let j=9;j<170;j+=6)out[j]+=d}
    out[170]=t-touchdown;out[171]=1;
    return out;
  };
  const fallTime=h=>.46+.72*Math.sqrt(clamp(h/670));
  rig.span=(q,rest,home,quiet)=>{
    if(!home)return .33+.59*quiet;
    const h=rest[1]-q[1],body=fallTime(h);
    if(h>36)return .79*body+tail;
    return Math.max(body,q[170]>=0?tail-q[170]:0);
  };
  rig.adjust=(q,leg,goal,raw,u,quiet)=>{
    const {from,rate,home}=leg;
    const elapsed=leg.span*u,h=leg.rest[1]-from[1];
    const span=home?fallTime(h):leg.span;
    if(home&&h>36){
      q[170]=elapsed-.79*span;
      q[171]=step(36,137,h)*(.58+.42*clamp(h/600));
    }else if(from[170]>=0&&from[170]<tail){
      q[170]=from[170]+elapsed;
      q[171]=from[171]*(home?1:step(1,.5,u));
    }else{
      q[170]=raw[170];q[171]=home?0:step(.1,1,u);
    }
    u=clamp(elapsed/span);
    const fall=clamp((goal[1]-from[1])/650);
    const arc=(4*u*(1-u))**2;
    const drift=u*span*(1-u)**3*exp(-3*u);
    const contact=home?step(.64,.84,u)*step(1,.84,u)*fall:0;
    const f=home?step(0,.85,u):step(0,1,u);
    const direction=from[0]<624?-1:1;
    q[0]=mix(from[0],goal[0],f)+clamp(rate[0],-160,160)*drift+direction*34*fall*arc;
    q[1]=mix(from[1],goal[1],f)+clamp(rate[1],-440,440)*drift+5.8*contact;
    q[5]=Math.max(q[5],.83*contact);
    q[8]=q[0];q[9]=q[1];
    // Interpolate the rotations and lengths of each basis vector separately.
    // Rebuild the chain from its parent so the knee stays pinned to the hip.
    for(let i=0;i<27;i++){
      const j=8+i*6,m=i>=9?step(0,.85,u):step(0,1,u);
      for(const k of [j+2,j+4]){
        const a=Math.atan2(from[k+1],from[k]),b=Math.atan2(goal[k+1],goal[k]);
        const angle=a+m*Math.atan2(sin(b-a),cos(b-a));
        const len=mix(Math.hypot(from[k],from[k+1]),Math.hypot(goal[k],goal[k+1]),m);
        q[k]=len*cos(angle);q[k+1]=len*sin(angle);
      }
      if(!i)continue;
      const parent=i<5?0:i<9?i-2:i%3?i-1:0,p=8+6*parent;
      const x=data.pivot[2*i]-data.pivot[2*parent],y=data.pivot[2*i+1]-data.pivot[2*parent+1];
      for(let v=0;v<2;v++){
        const k=p+v;
        const offset=r=>r[k]+x*r[k+2]+y*r[k+4];
        q[j+v]=offset(q)+mix(from[j+v]-offset(from),goal[j+v]-offset(goal),m);
      }
    }
  };
  const feet=[[472,1022],[499,1060],[554,1064],[775,1047],[742,1068],[694,1081]];
  const dustColors=['#ffeaa3','#fffad9','#ffca71','#b7f9dd','#ffec9d'];
  // Fixed seeds, shallow ballistic arcs and air drag. The taller blades of
  // grass in front receive a few flecks. The rest pass behind the legs.
  const dust=Array.from({length:36},(_,i)=>{
    const a=(i*.754877+.14)%1,b=(i*.56984+.19)%1,f=(i*.381966+.42)%1;
    const j=i%6,side=j<3?-1:1;
    return {x:feet[j][0]+20*(f-.5),y:feet[j][1]+(b-.45)*15,
      dx:side*(39+85*a),height:16+48*b,drop:6+14*f,
      delay:.045*f,life:.28+.17*b,r:i%9===0?7.2:1.8+2.2*f,
      front:j===2||j===5,cross:i%9===0,color:dustColors[i%5]};
  });
  function landing(q,front){
    const age=q[170],hit=q[171];
    if(age<0||age>tail||hit<=.001)return;
    c.save();c.globalCompositeOperation='screen';
    for(const p of dust){
      if(p.front!==front)continue;
      const u=(age-p.delay)/p.life;if(u<=0||u>=1)continue;
      const x=p.x+p.dx*(1-exp(-2.2*u))*(.5+.5*hit);
      const y=p.y-4*p.height*hit*u*(1-u)+p.drop*u;
      const power=hit*step(0,.105,u)*step(1,.37,u);
      const r=p.r*(1-.44*u);
      c.globalAlpha=.23*power;
      c.drawImage(gold,x-4*r,y-4*r,8*r,8*r);
      star(x,y,r,p.color,.94*power,p.cross);
    }
    c.restore();
  }
  function grounded(q){
    const near=step(844,980,q[1]);if(!near)return;
    c.save();c.globalAlpha=.24*near;
    c.drawImage(shade,q[0]-177,1008,354,78);
    c.globalAlpha=.31*near*near;
    for(const [x,y] of feet)c.drawImage(shade,x-25,y-7,50,15);
    c.restore();
  }
  return (t,q,quiet)=>{
    const p=t*TAU/12;
    meadow(p,q,quiet);
    twinkle(p,quiet);
    const sparkles=front=>{
      // Outgoing stars still rise. At their dimmest, replace them group by
      // group with the pin lights at rest, without dragging stars down.
      lightshow(q,p,t,front,quiet,false);
      if(quiet>0)lightshow(q,0,0,front,quiet,true);
    };
    sparkles(false);
    c.save();c.globalCompositeOperation='screen';
    halo(627,993,231,'#ffed6c',.085+.19*q[4]+.21*q[5]);
    c.restore();
    grounded(q);landing(q,false);puppet(q,t,p,quiet);landing(q,true);
    sparkles(true);
    c.save();c.globalCompositeOperation='screen';
    for(let event=0;event<2;event++){
      const air=event===1,elapsed=t-[1.1,4.775][event];
      if(elapsed<0||elapsed>1.97)continue;
      for(let i=0;i<64;i++){
        const f=i*2.39996,a=(i*.75487)%1,b=(i*.4417)%1,u=elapsed-a*.16;
        const life=event===0?.88+b:.53+.78*b;if(u<=0||u>life)continue;
        const rad=air?(156+198*b)*u/(1+1.67*u):83+58*a+(1-exp(-u*3))*89*b;
        const x=(air?614:627)+cos(f)*rad;
        const y=air?low+172+sin(f)*.87*rad+u*u*52-u*40:1028+37*sin(f)-248*(a+.28)*u+35*u*u;
        star(x,y,(i%8?2.6:10)*(.67+.4*a)*(1-.4*u/life),['#fff8b7','#b2ffeb','#ffb977','#ffd7f5'][i%4],step(0,.087,u)*step(life,life*.27,u)*(1-quiet),i%8===0);
      }
    }
    wish(t,p,quiet);c.restore();
  };
});
