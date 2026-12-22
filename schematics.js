/* Animated schematics, one for each stop on the journey.
   Every drawing uses the same code: green = energy on its way, blue = electrical loss, orange = frictional loss.

   Where a stage has a curve against wind speed (D.cond.eta), the wind speed, the loss and its split into a part that is
   always there and a part that grows with load come from the model. The other stages are yearly or test-cycle averages
   in the model, so their drawings show the mechanism only and say so.

   Use: const s=Schematics.mount(host, key, {data, state}); s.refresh(); s.destroy();
   state() returns {cond:boolean, wind:m/s, temp:°C}. key is a stage key, or "start" / "end". */
window.Schematics=(function(){
"use strict";
const NS="http://www.w3.org/2000/svg", TAU=Math.PI*2, sin=Math.sin, cos=Math.cos, R2D=180/Math.PI;
const FLOW="var(--flow)", ELEC="var(--elec)", MECH="var(--mech)", INK="var(--ink)", INK2="var(--ink2)", BAND="var(--band)", SURF="var(--surface)", RULE="var(--rule)";
const clamp=(x,a,b)=>Math.min(b,Math.max(a,x)), mod=(x,m)=>((x%m)+m)%m;
const reduced=()=>matchMedia("(prefers-reduced-motion: reduce)").matches;

/* ---------- numbers from the model ---------- */
const RATED=3600;   // kW, one turbine
// Loss that does not change with load, kW per turbine (component reference, components/COMPONENTS.md):
// gearbox 0.5% of rated power; generator, converter and transformer no-load losses; pitch and yaw 0.25% of rated power;
// substations (1-peak efficiency) x 0.35 x 720 MVA / 2, over 175 turbines; export cable charging current and insulation loss.
const FIXED={gearbox:18,generator:15.7,converter:2.5,pitch_yaw:9,wt_transformer:7.7,offshore_substation:2.16,export_cable:6.6,onshore_substation:1.87};
const LEGEND={main_bearing:"set by shaft speed and thrust",tower_cable:"grows with current squared",array_cable:"grows with current squared",pitch_yaw:"the same at every wind speed"};
function lookup(xs,ys,x){x=clamp(x,xs[0],xs[xs.length-1]);let i=0;while(i<xs.length-2&&xs[i+1]<x)i++;return ys[i]+(ys[i+1]-ys[i])*(x-xs[i])/(xs[i+1]-xs[i])}
// loss of one stage at a wind speed: per cent of the energy arriving, and the part of it that is always there
function lossAt(D,key,w){
  let P=lookup(D.cond.v,D.cond.rotor_kW,w);
  for(const s of D.stages){const c=D.cond.eta[s.key];if(!c)continue;const e=lookup(D.cond.v,c,w);
    if(s.key===key){const kW=P*(1-e);return{pct:100*(1-e),fixed:100*Math.min(kW,FIXED[key]||0)/P,kW}}
    P*=e}
  return null;
}
const rotorRpm=w=>Math.min(13,Math.max(5,13*w/11));

/* ---------- an illustrative drive: pull away, cruise, brake, crawl ---------- */
const DRIVE=16;
const speedAt=t=>{t=mod(t,DRIVE);const S=x=>{x=clamp(x,0,1);return x*x*(3-2*x)};return .12+.88*(S(t/4.5)-S((t-9.5)/3.5))};
const powerAt=t=>{const v=speedAt(t),a=(speedAt(t+.05)-speedAt(t-.05))/.1;return clamp(2.6*a*Math.sqrt(v)+.32*v*v,-1,1)};

/* ---------- drawing kit ---------- */
const N=(p,n,a,t)=>{const e=document.createElementNS(NS,n);for(const k in a)e.setAttribute(k,a[k]);if(t!=null)e.textContent=t;p.appendChild(e);return e};
const G=(p,a)=>N(p,"g",a||{});
const line=(p,x1,y1,x2,y2,c,w,a)=>N(p,"line",Object.assign({x1,y1,x2,y2,stroke:c||INK2,"stroke-width":w||1.5,"stroke-linecap":"round"},a));
const rect=(p,x,y,width,height,a)=>N(p,"rect",Object.assign({x,y,width,height,rx:3,fill:SURF,stroke:INK2,"stroke-width":1.5},a));
const circ=(p,cx,cy,r,a)=>N(p,"circle",Object.assign({cx,cy,r,fill:SURF,stroke:INK2,"stroke-width":1.5},a));
const path=(p,d,a)=>N(p,"path",Object.assign({d,fill:"none",stroke:INK2,"stroke-width":1.5,"stroke-linejoin":"round","stroke-linecap":"round"},a));
const text=(p,x,y,t,a)=>N(p,"text",Object.assign({x,y,"font-size":12,"text-anchor":"middle",class:"dimtxt"},a),t);
const spin=(e,rad,x,y)=>e.setAttribute("transform",`translate(${x},${y}) rotate(${(rad*R2D).toFixed(2)})`);
const pathOf=pts=>"M"+pts.map(q=>q[0].toFixed(1)+","+q[1].toFixed(1)).join("L");

// dots that travel along a set of points; step(px) moves them on, signed
function dots(p,pts,o){
  o=Object.assign({gap:16,r:2.6,c:FLOW,loop:false},o);
  const L=[0];for(let i=1;i<pts.length;i++)L.push(L[i-1]+Math.hypot(pts[i][0]-pts[i-1][0],pts[i][1]-pts[i-1][1]));
  const len=L[L.length-1], n=Math.max(1,Math.round(len/o.gap)), gap=len/n, els=[];let off=(o.from||0)*gap;
  for(let i=0;i<n;i++)els.push(N(p,"circle",{r:o.r,fill:o.c}));
  function put(k){els.forEach((e,i)=>{const s=mod(off+i*gap,len);let j=1;while(j<L.length-1&&L[j]<s)j++;const u=(s-L[j-1])/((L[j]-L[j-1])||1);
    e.setAttribute("cx",(pts[j-1][0]+(pts[j][0]-pts[j-1][0])*u).toFixed(1));e.setAttribute("cy",(pts[j-1][1]+(pts[j][1]-pts[j-1][1])*u).toFixed(1));
    const edge=o.loop?1:Math.min(1,s/8,(len-s)/8);e.setAttribute("opacity",Math.max(0,edge*k).toFixed(2))})}
  put(1);return{step(px,k){off=mod(off+px,len);put(k==null?1:k)}};
}
// heat leaving a part: wavy lines that rise and fade; strength 0 to 1
function heat(p,x,y,o){
  o=Object.assign({c:ELEC,n:3,gap:9,h:17,dir:-1},o);const g=G(p),els=[];
  for(let i=0;i<o.n;i++)els.push(path(g,"M0,0q3.4,-2.6 0,-5.2t0,-5.2",{stroke:o.c,"stroke-width":2}));
  return{at(nx,ny){x=nx;y=ny},step(t,k){k=clamp(k,0,1);els.forEach((e,i)=>{const u=mod(t*.55+i*.37,1);
    e.setAttribute("transform",`translate(${(x+(i-(o.n-1)/2)*o.gap).toFixed(1)},${(y+(o.dir<0?0:10)+o.dir*u*o.h).toFixed(1)}) scale(${(.7+.5*k).toFixed(2)})`);
    e.setAttribute("opacity",(k<=.01?0:sin(Math.PI*u)*(.25+.75*k)).toFixed(2))})}};
}
// alternating current drawn as a moving sine wave
function wave(p,x,y,w,o){
  o=Object.assign({c:FLOW,sw:2,len:30},o);const e=path(p,"",{stroke:o.c,"stroke-width":o.sw});
  return{step(ph,amp,len){len=len||o.len;const q=[];for(let i=0;i<=w;i+=2)q.push([x+i,y-amp*sin(i/len*TAU-ph)]);e.setAttribute("d",pathOf(q))}};
}
// tooth outline about the origin; a tooth is centred on angle 0. inner:true gives a ring with inward teeth
function gear(p,z,r,m,a,inner,rim){
  const q=[],d=TAU/z,o=r+m*(inner?1.05:.9),i=r-m*(inner?.9:1.05);
  for(let k=0;k<z;k++){const c=k*d;(inner?[[-.36,o],[-.16,i],[.16,i],[.36,o]]:[[-.34,i],[-.15,o],[.15,o],[.34,i]]).forEach(s=>q.push([s[1]*cos(c+s[0]*d),s[1]*sin(c+s[0]*d)]))}
  let D=pathOf(q)+"Z";if(inner)D+=`M${rim},0A${rim},${rim} 0 1 0 ${-rim},0A${rim},${rim} 0 1 0 ${rim},0Z`;
  return path(p,D,Object.assign({fill:BAND,"fill-rule":"evenodd","stroke-width":1.2},a));
}
const glow=(p,x,y,r,c)=>N(p,"circle",{cx:x,cy:y,r,fill:c||MECH,opacity:0});
const lit=(e,k)=>e.setAttribute("opacity",clamp(k,0,1).toFixed(2));
const arrow=(p,c)=>{const e=path(p,"",{stroke:c||INK2,"stroke-width":2.2});return(x,y,dx,dy)=>{const L=Math.hypot(dx,dy)||1,u=dx/L,v=dy/L,a=5;
  e.setAttribute("d",`M${x},${y}L${x+dx},${y+dy}M${x+dx-a*(u-v*.7)},${y+dy-a*(v+u*.7)}L${x+dx},${y+dy}L${x+dx-a*(u+v*.7)},${y+dy-a*(v-u*.7)}`)}};
const house=(p,x,y,s)=>path(p,`M${x-s},${y}v${-s}l${s},${-s*.8}l${s},${s*.8}v${s}Z`,{fill:SURF});
function turbine(p,x,y,h,r){ // small turbine icon; returns its rotor
  path(p,`M${x-1.6},${y}L${x-.8},${y-h}h1.6L${x+1.6},${y}Z`,{fill:INK2,stroke:"none"});
  const g=G(p);for(let i=0;i<3;i++)path(g,`M0,0L${(r*.12)},${-r*.3}L0,${-r}L${-r*.05},${-r*.3}Z`,{fill:INK2,stroke:"none",transform:`rotate(${i*120})`});
  return a=>spin(g,a,x,y-h);
}
function sea(p,y,x0,x1){let d=`M${x0},${y}`;for(let x=x0;x<x1;x+=16)d+="q4,-3.5 8,0t8,0";return path(p,d,{stroke:INK2,opacity:.55,"stroke-width":1.2})}
function carBody(p,x,y,s){ // side view, about 150 x 44 at s=1, y is the road
  const g=G(p,{transform:`translate(${x},${y}) scale(${s})`});
  path(g,"M4,-12C4,-22 12,-26 30,-28C46,-42 58,-46 80,-46C102,-46 112,-38 124,-29C138,-27 148,-24 148,-12Z",{fill:SURF,"stroke-width":1.6/s});
  path(g,"M40,-29C52,-39 60,-41 76,-41V-29ZM81,-41C98,-41 106,-36 116,-29H81Z",{fill:BAND,"stroke-width":1.1/s});
  return[[x+31*s,y-10*s,10.5*s],[x+121*s,y-10*s,10.5*s]].map(q=>{const w=G(p);circ(w,0,0,q[2],{fill:SURF,"stroke-width":2.4});for(let i=0;i<5;i++)line(w,0,0,q[2]*.72*cos(i*TAU/5),q[2]*.72*sin(i*TAU/5),INK2,1.3);return a=>spin(w,a,q[0],q[1])});
}
function road(p,y,x0,x1){line(p,x0,y,x1,y,INK2,1.5);const g=path(p,"",{stroke:INK2,opacity:.6});return s=>{let d="";for(let x=x0-mod(s,26);x<x1-4;x+=26){const a=Math.max(x,x0),b=Math.min(x+12,x1);if(b>a)d+=`M${a.toFixed(1)},${y+7}H${b.toFixed(1)}`}g.setAttribute("d",d||"M0,0")}}

/* ---------- strip under each drawing ---------- */
function windFoot(p,key,D,cls){
  const s=D.stages.find(q=>q.key===key), X=112,W=178, col=cls==="mechanical"?MECH:ELEC, split=FIXED[key]&&key!=="pitch_yaw";
  let top=0;for(let w=4.5;w<=14;w+=.25)top=Math.max(top,lossAt(D,key,w).pct);top*=1.04;
  const wt=text(p,4,177,"",{"text-anchor":"start",fill:INK,class:"","font-weight":600}), lt=text(p,396,177,"",{"text-anchor":"end",fill:INK,class:"","font-weight":600});
  rect(p,X,167,W,11,{fill:BAND,stroke:"none"});
  const a=rect(p,X,167,0,11,{fill:col,stroke:"none",opacity:.45,rx:0}), b=rect(p,X,167,0,11,{fill:col,stroke:"none",rx:0});
  if(split){rect(p,X,187,8,8,{fill:col,stroke:"none",opacity:.45,rx:2});text(p,X+12,195,"always there",{"text-anchor":"start",class:"dimtxt"});rect(p,X+96,187,8,8,{fill:col,stroke:"none",rx:2});text(p,X+108,195,"grows with load",{"text-anchor":"start"})}
  else text(p,X,195,LEGEND[key],{"text-anchor":"start"});
  return q=>{const l=q.loss,f=key==="pitch_yaw"?0:l.fixed;wt.textContent="Wind "+q.w.toFixed(1)+" m/s";lt.textContent=(l.pct<.1?l.pct.toFixed(2):l.pct.toFixed(1))+"% lost here";
    const fx=Math.min(1,f/top)*W,lx=Math.min(1,(l.pct-f)/top)*W;a.setAttribute("width",fx.toFixed(1));b.setAttribute("x",(X+fx).toFixed(1));b.setAttribute("width",Math.max(0,lx).toFixed(1))};
}
const noteFoot=(p,s)=>{text(p,200,188,s);return()=>{}};
function driveFoot(p){
  const X=78,W=316,y=v=>194-v*24;text(p,4,186,"Car speed",{"text-anchor":"start"});const q=[];for(let i=0;i<=80;i++)q.push([X+W*i/80,y(speedAt(i/80*DRIVE))]);
  path(p,pathOf(q),{opacity:.7});const d=circ(p,0,0,4,{fill:FLOW,stroke:"none"});
  return s=>{const u=mod(s.t,DRIVE);d.setAttribute("cx",(X+W*u/DRIVE).toFixed(1));d.setAttribute("cy",y(speedAt(u)).toFixed(1))};
}
const driveWord=s=>s.pw<-.04?"Braking":s.pw>.42?"Pulling away":s.v<.2?"Crawling":"Cruising";

/* ---------- the drawings ---------- */
// wind speed drives: q.w, q.load (0 to 1 of rated power), q.rot (rotor angle), q.loss
function bladeRotor(p,r){const g=G(p);for(let i=0;i<3;i++)path(g,`M-2,-4C${r*.13},${-r*.22} ${r*.07},${-r*.5} 0,${-r}C${-r*.03},${-r*.6} ${-r*.05},${-r*.3} -2,-4Z`,{fill:SURF,transform:`rotate(${i*120})`,"stroke-width":1.4});circ(g,0,0,5,{fill:BAND});return g}

const SC={};
SC.start={say:"Wind turns the rotor. The power in the shaft follows the turbine's power curve: it climbs steeply with wind speed, then stays level at full power.",
 draw(p,D){
  const streaks=[24,48,72,96,118].map((y,i)=>dots(p,[[4,y],[168,y]],{gap:41,r:1.7,c:INK2,from:i*.31}));
  path(p,"M85,160L88,76h6L97,160Z",{fill:SURF});const r=bladeRotor(p,66);
  const C=D.cond,X=v=>236+v/16*152,Y=k=>136-k/4200*106;
  line(p,236,136,390,136,RULE,1.5);line(p,236,136,236,24,RULE,1.5);
  const pts=C.v.map((v,i)=>[X(v),Y(C.rotor_kW[i])]);pts.push([X(16),Y(C.rotor_kW[C.rotor_kW.length-1])]);path(p,pathOf([[X(C.v[0]),Y(0)]].concat(pts)),{stroke:FLOW,"stroke-width":2.4});
  text(p,236,14,"Power in the shaft",{"text-anchor":"start"});text(p,390,151,"Wind speed",{"text-anchor":"end"});
  const d=circ(p,0,0,5,{fill:FLOW,stroke:SURF,"stroke-width":2}),wt=text(p,4,188,"",{"text-anchor":"start",class:"",fill:INK,"font-weight":600}),pt=text(p,396,188,"",{"text-anchor":"end",class:"",fill:INK,"font-weight":600});
  return q=>{streaks.forEach(s=>s.step(q.dt*q.w*9,.55));spin(r,q.rot,91,76);const k=lookup(C.v,C.rotor_kW,q.w);d.setAttribute("cx",X(Math.min(q.w,16)));d.setAttribute("cy",Y(k));
    wt.textContent="Wind "+q.w.toFixed(1)+" m/s, "+rotorRpm(q.w).toFixed(0)+" turns a minute";pt.textContent=(k/1000).toFixed(1)+" MW"}}};

SC.main_bearing={foot:"wind",say:"Rollers carry the turning shaft on a thin film of grease. The rotor's weight and the push of the wind press on the film, and rolling, sliding and drag turn a little of the motion into heat.",
 draw(p){
  // side view: shaft on two bearings
  rect(p,34,66,148,24,{fill:BAND});const mark=[0,1,2].map(()=>line(p,0,0,0,0,INK2,1.2,{opacity:.7}));
  [76,146].forEach(x=>{rect(p,x-13,42,26,20,{});rect(p,x-13,94,26,20,{});[52,104].forEach(y=>N(p,"ellipse",{cx:x,cy:y,rx:8,ry:6,fill:BAND,stroke:INK2,"stroke-width":1.4}))});
  path(p,"M34,54C18,58 18,98 34,102Z",{fill:SURF});path(p,"M27,56C22,34 25,14 28,6C32,20 32,42 31,56M27,100C22,122 25,140 28,150C32,136 32,114 31,100",{fill:SURF});
  const push=arrow(p,INK),wgt=arrow(p,INK);text(p,40,30,"Wind thrust",{"text-anchor":"start"});text(p,52,146,"Weight",{"text-anchor":"start"});
  const h=heat(p,111,56,{c:MECH});
  dots(p,[[34,78],[182,78]],{});
  // section through one bearing
  const cx=296,cy=80;circ(p,cx,cy,70,{});circ(p,cx,cy,59,{fill:BAND});const inner=G(p);circ(inner,0,0,38,{});circ(inner,0,0,29,{fill:BAND});line(inner,0,-27,0,-16,INK2,2.5);
  const n=13,ro=[];for(let i=0;i<n;i++){const g=G(p);circ(g,0,0,9.4,{fill:SURF});line(g,0,0,6.5,0,INK2,1.2);ro.push(g)}
  const gl=[0,1,2,3,4].map(()=>glow(p,0,0,5.5));text(p,cx,cy+4,"Shaft");
  return q=>{const a=q.rot;mark.forEach((m,i)=>{const y=78+11*sin(a+i*TAU/3),v=cos(a+i*TAU/3)>0;m.setAttribute("x1",96);m.setAttribute("x2",126);m.setAttribute("y1",y);m.setAttribute("y2",y);m.setAttribute("opacity",v?.8:0)});
    push(4,78,8+q.thrust*20,0);wgt(44,112,0,20);h.step(q.t,.25+.35*q.rpm/13);spin(inner,a,cx,cy);
    const cage=a*38/(38+59),R=48.5;ro.forEach((g,i)=>{const b=cage+i*TAU/n;g.setAttribute("transform",`translate(${(cx+R*cos(b)).toFixed(1)},${(cy+R*sin(b)).toFixed(1)}) rotate(${((-a*38/21)*R2D).toFixed(1)})`)});
    // the loaded rollers at the bottom of the bearing glow
    const idx=ro.map((g,i)=>mod(cage+i*TAU/n,TAU)).filter(b=>Math.abs(b-TAU/4)<1.15);gl.forEach((e,i)=>{const b=idx[i];if(b==null){lit(e,0);return}e.setAttribute("cx",cx+59*cos(b));e.setAttribute("cy",cy+59*sin(b));lit(e,.8*cos((b-TAU/4)*1.3))})}}};

function planetSet(p,cx,cy,m,oil){
  const zs=12,zp=18,zr=48,rs=zs*m/2,rp=zp*m/2,rr=zr*m/2,rim=rr+m*2.8;
  circ(p,cx,cy,rim,{fill:SURF,stroke:"none"});
  if(oil){const y=rr*.62,x=Math.sqrt(rr*rr-y*y);path(p,`M${cx-x},${cy+y}A${rr},${rr} 0 0 0 ${cx+x},${cy+y}Z`,{fill:MECH,opacity:.22,stroke:"none"})}
  const ring=gear(p,zr,rr,m,{},true,rim);ring.setAttribute("transform",`translate(${cx},${cy})`);
  const arm=G(p);for(let i=0;i<3;i++)line(arm,0,0,(rs+rp)*cos(i*TAU/3),(rs+rp)*sin(i*TAU/3),RULE,m*2.6);
  const pl=[0,1,2].map(()=>{const g=G(p);gear(g,zp,rp,m,{});circ(g,0,0,m*1.7,{"stroke-width":1.2});return g}),sun=G(p);gear(sun,zs,rs,m,{fill:SURF});line(sun,0,0,rs*.6,0,INK2,1.6);
  const gl=[0,1,2,3,4,5].map(()=>glow(p,0,0,m*1.5));
  return(c,k)=>{spin(arm,c,cx,cy);pl.forEach((g,i)=>{const a=c+i*TAU/3,x=cx+(rs+rp)*cos(a),y=cy+(rs+rp)*sin(a);spin(g,a-a*zr/zp-Math.PI/zp,x,y);
      gl[i].setAttribute("cx",cx+rs*cos(a));gl[i].setAttribute("cy",cy+rs*sin(a));gl[i+3].setAttribute("cx",cx+rr*cos(a));gl[i+3].setAttribute("cy",cy+rr*sin(a))});
    gl.forEach(e=>lit(e,k));spin(sun,c*(1+zr/zs),cx,cy)};
}
SC.gearbox={foot:"wind",say:"Two planetary stages and one parallel stage raise the shaft speed about 119 times. Teeth slide as they mesh, which costs more under load. Oil churning and bearing drag are there at every load, so they matter most in light wind. Speeds are slowed down here, and the gears have fewer teeth than the real ones.",
 draw(p){
  const s1=planetSet(p,68,78,2.35,true),s2=planetSet(p,190,78,1.75,true);
  const zw=34,zq=10,m=2.5,wx=292,rw=zw*m/2,rq=zq*m/2,px=wx+rw+rq;
  const wheel=G(p);gear(wheel,zw,rw,m,{});circ(wheel,0,0,rw*.68,{"stroke-width":1.1});circ(wheel,0,0,6,{});for(let i=0;i<4;i++)line(wheel,8*cos(i*TAU/4),8*sin(i*TAU/4),rw*.66*cos(i*TAU/4),rw*.66*sin(i*TAU/4),INK2,1.2);
  const pin=G(p);gear(pin,zq,rq,m,{fill:SURF});circ(pin,0,0,3,{"stroke-width":1.1});
  const g=glow(p,wx+rw,78,5),h=[heat(p,68,18,{c:MECH}),heat(p,190,28,{c:MECH}),heat(p,wx+rw,60,{c:MECH})];
  const a=arrow(p,FLOW);a(127,78,14,0);const b=arrow(p,FLOW);b(233,78,12,0);const c=arrow(p,FLOW);c(px+17,78,14,0);
  text(p,68,157,"Planetary");text(p,190,157,"Planetary");text(p,wx+8,157,"Parallel");
  return q=>{const k=.12+.75*q.load,r=q.rot/9;s1(r,k);s2(r*5,k);const w=r*25*.45;spin(wheel,w,wx,78);spin(pin,Math.PI-Math.PI/zq-w*zw/zq,px,78);lit(g,k);h.forEach((e,i)=>e.step(q.t+i*.3,.2+.6*q.load))}}};

function machine(p,cx,cy,R,o){ // cross-section: slots in the outer ring, a rotor inside
  circ(p,cx,cy,R,{fill:SURF});circ(p,cx,cy,R*.63,{fill:SURF});const n=o.slots,coil=[];
  for(let i=0;i<n;i++){const a=(i+.5)*TAU/n;coil.push(circ(p,cx+R*.815*cos(a),cy+R*.815*sin(a),R*.105,{fill:FLOW,stroke:INK2,"stroke-width":1}))}
  const ro=G(p);circ(ro,0,0,R*.585,{fill:BAND});
  if(o.magnets)for(let i=0;i<o.poles;i++){const g=G(ro,{transform:`rotate(${i*360/o.poles})`});path(g,`M${R*.31},${-R*.04}L${R*.48},${-R*.15}M${R*.31},${R*.04}L${R*.48},${R*.15}`,{stroke:i%2?INK:INK2,"stroke-width":R*.075})}
  else for(let i=0;i<18;i++)circ(ro,R*.5*cos(i*TAU/18),R*.5*sin(i*TAU/18),R*.042,{fill:INK2,stroke:"none"});
  circ(ro,0,0,R*.15,{});line(ro,0,0,R*.13,0,INK2,1.6);
  return(rot,field,k)=>{spin(ro,rot,cx,cy);coil.forEach((c,i)=>c.setAttribute("fill-opacity",(k*Math.pow(cos(o.poles/2*((i+.5)*TAU/n-field)),2)).toFixed(2)))};
}
SC.generator={foot:"wind",say:"The rotor turns a little faster than the magnetic field in the windings around it, and pushes current out of them. The no-load loss is always there. The load loss grows with the square of power. Drawn slowed down.",
 draw(p){
  rect(p,14,79,104,18,{fill:BAND});const d=dots(p,[[14,88],[114,88]],{});text(p,52,70,"Fast shaft");
  const m=machine(p,184,88,66,{slots:12,poles:4}),h=heat(p,184,18,{h:12,n:4}),b=heat(p,102,75,{c:MECH,n:2});
  const w=[0,1,2].map(i=>wave(p,272,48+i*31,116,{len:38,sw:2.2}));text(p,330,20,"Alternating current");
  return q=>{const f=q.rot*1.1;m(f*1.06,f,.15+.85*Math.sqrt(q.load));d.step(q.dt*(14+30*q.load));h.step(q.t,.18+.8*q.load*q.load);b.step(q.t,.14);w.forEach((e,i)=>e.step(f*2+i*TAU/3,3+8*q.load))}}};

SC.tower_cable={foot:"wind",say:"Cables carry the power down the tower at 690 V. A low voltage means a high current, and the heat in the metal grows with the square of the current.",
 draw(p){
  path(p,"M62,158L70,46h20L98,158Z",{fill:SURF});rect(p,58,26,62,21,{});const r=G(p);path(r,"M0,0L-3,-20L0,-26L3,-20ZM0,0L-3,20L0,26L3,20Z",{fill:SURF});circ(p,54,36,5,{fill:BAND});
  const c=[[104,37],[80,37],[80,154]];path(p,pathOf(c),{"stroke-width":7,stroke:RULE});const d=dots(p,c,{gap:13});
  text(p,126,40,"Generator",{"text-anchor":"start"});text(p,106,152,"Converter",{"text-anchor":"start"});
  line(p,88,88,196,42,RULE,1.3);line(p,88,98,196,128,RULE,1.3);
  rect(p,196,42,184,86,{rx:8,fill:SURF});rect(p,196,58,184,54,{fill:BAND,stroke:"none",rx:0});
  const at=[];for(let i=0;i<7;i++)for(let j=0;j<2;j++)at.push([211+i*26,74+j*22,circ(p,0,0,4.2,{fill:SURF,"stroke-width":1.2})]);
  const e=[66,85,104].map((y,i)=>dots(p,[[198,y],[378,y]],{gap:20,from:i*.33})),h=[230,288,346].map(x=>heat(p,x,40,{h:15}));
  text(p,288,146,"Current against resistance");
  return q=>{const v=q.dt*(8+58*q.load);d.step(v);e.forEach(k=>k.step(v));spin(r,sin(q.rot)*.02,54,36);r.setAttribute("transform",`translate(54,36) scale(1,${cos(q.rot).toFixed(3)})`);
    const j=.4+2.2*q.load*q.load;at.forEach((a,i)=>{a[2].setAttribute("cx",(a[0]+j*sin(q.t*17+i*2.1)).toFixed(1));a[2].setAttribute("cy",(a[1]+j*cos(q.t*19+i*1.3)).toFixed(1))});h.forEach((k,i)=>k.step(q.t+i*.21,q.load*q.load))}}};

function bridge(p,x,y){rect(p,x,y,66,74,{});return[0,1,2].map(i=>[0,1].map(j=>rect(p,x+9+i*18,y+13+j*28,12,20,{rx:2,"stroke-width":1.1,fill:FLOW,"fill-opacity":0})))}
SC.converter={foot:"wind",say:"The generator's frequency changes with the wind. One set of fast switches turns its current into direct current, and a second set rebuilds it at the grid's steady 50 Hz. Each switch loses a little energy as heat, nearly in proportion to the power.",
 draw(p){
  const a=wave(p,4,80,82,{sw:2.4}),A=bridge(p,90,43),B=bridge(p,244,43),b=wave(p,314,80,82,{sw:2.4,len:27});
  line(p,156,62,244,62,INK2,1.5);line(p,156,98,244,98,INK2,1.5);const d=[dots(p,[[156,62],[244,62]],{}),dots(p,[[244,98],[156,98]],{})];
  line(p,200,62,200,75,INK2,1.4);line(p,188,75,212,75,INK2,2.4);line(p,188,84,212,84,INK2,2.4);line(p,200,84,200,98,INK2,1.4);
  text(p,44,140,"Varies with wind");text(p,200,140,"Direct current");text(p,356,140,"Steady 50 Hz");
  const h=[heat(p,123,38,{h:18}),heat(p,277,38,{h:18})];let ph=0;
  return q=>{ph+=q.dt*(2+6*q.rpm/13);const am=5+17*Math.sqrt(q.load),ln=62-3.1*q.rpm;a.step(ph,am,ln);b.step(q.t*6.5,am);d.forEach(e=>e.step(q.dt*(8+45*q.load)));
    const sw=(M,f)=>M.forEach((c,i)=>{const on=sin(f+i*TAU/3)>0;c[0].setAttribute("fill-opacity",on?.75:0);c[1].setAttribute("fill-opacity",on?0:.75)});sw(A,ph);sw(B,q.t*6.5);h.forEach(e=>e.step(q.t,.12+.8*q.load))}}};

SC.pitch_yaw={foot:"wind",say:"Motors turn each blade on its axis and turn the nacelle into the wind. They work in short bursts, and the energy ends as heat in the bearings, gears and brakes. The model uses a constant average power.",
 draw(p){
  // pitch: blade section seen from its tip
  const cx=94,cy=80,ring=G(p);gear(ring,40,46,2.3,{});circ(ring,0,0,38,{});const bl=G(p);path(bl,"M-62,4C-58,-12 -26,-15 6,-9C32,-4 54,1 64,5C40,8 -30,14 -48,12C-57,11 -62,8 -62,4Z",{fill:SURF});circ(bl,-8,0,3,{fill:INK2});
  const pin=G(p);gear(pin,8,9.2,2.3,{fill:SURF});const h=heat(p,cx+58,40,{c:MECH,n:2}),g=glow(p,cx,cy-46,5);text(p,cx,152,"Pitch: turns each blade");
  // yaw: nacelle seen from above
  const nx=300,ny=84,yr=G(p);gear(yr,44,30,1.5,{});yr.setAttribute("transform",`translate(${nx},${ny})`);const nac=G(p);rect(nac,-24,-13,62,26,{rx:6});line(nac,-29,-46,-29,46,INK2,4);circ(nac,-28,0,6,{fill:BAND});
  const wd=G(p);[-26,0,26].forEach(y=>arrow(wd,INK)(-92,y,22,0));const h2=heat(p,nx+6,ny-38,{c:MECH,n:2});text(p,nx,152,"Yaw: faces the wind");
  let y=0,b=0,yb=0,pb=0;
  return q=>{const wdir=.3*sin(q.t*.35),tb=q.w>11?.12+.09*(q.w-11):.05+.03*sin(q.t*.7);
    // move only when the error is large, as the real drives do
    if(q.dt===0){y=wdir;b=tb}
    if(Math.abs(wdir-y)>.1)yb=1;if(Math.abs(wdir-y)<.012)yb=0;if(yb)y+=Math.sign(wdir-y)*q.dt*.2;
    if(Math.abs(tb-b)>.035)pb=1;if(Math.abs(tb-b)<.006)pb=0;if(pb)b+=Math.sign(tb-b)*q.dt*.12;
    const a=-1.25+b*2.2;spin(bl,a,cx,cy);spin(ring,a,cx,cy);const dir=-Math.PI/2;spin(pin,dir+Math.PI-Math.PI/8-(a-dir)*40/8,cx,cy-46-9.2);
    lit(g,pb?.8:.1);h.at(cx+30,cy-52);h.step(q.t,pb?.8:.06);spin(nac,y,nx,ny);spin(wd,wdir,nx,ny);h2.step(q.t,yb?.8:.06)}}};

function transformer(o){return function(p){
  const x=132,y=26,w=136,h=o.legs?92:104;rect(p,x,y,w,h,{fill:BAND,rx:4});rect(p,x+28,y+22,w-56,h-44,{rx:2});
  const flux=dots(p,[[x+14,y+11],[x+w-14,y+11],[x+w-14,y+h-11],[x+14,y+h-11],[x+14,y+11]],{gap:19,r:2,c:INK2,loop:true});
  const coil=(cx,n,sw)=>{const e=[];const y0=y+26,y1=y+h-26;for(let i=0;i<n;i++){const yy=y0+(y1-y0)*(i+.5)/n;e.push(path(p,`M${cx-19},${yy+2}Q${cx},${yy-5} ${cx+19},${yy+2}`,{stroke:FLOW,"stroke-width":sw}))}return e};
  const c1=coil(x+14,o.up?4:9,o.up?5:2.2),c2=coil(x+w-14,o.up?9:4,o.up?2.2:5),cy=y+h/2;
  const a=wave(p,6,cy,102,{len:26,sw:o.up?4:2}),b=wave(p,292,cy,102,{len:26,sw:o.up?2:4});
  text(p,56,cy-32,o.lo,{fill:INK,class:"","font-weight":600,"font-size":13});text(p,344,cy-32,o.hi,{fill:INK,class:"","font-weight":600,"font-size":13});
  text(p,56,cy+38,o.up?"High current":"Low current");text(p,344,cy+38,o.up?"Low current":"High current");
  const core=heat(p,200,y-3,{n:4,h:14}),h1=heat(p,x-16,y+16,{n:2}),h2=heat(p,x+w+16,y+16,{n:2});
  if(o.legs){[150,200,250].forEach(q=>line(p,q,y+h,q,158,INK2,2.5));sea(p,146,8,392)}
  else if(o.street){[30,66].forEach(q=>house(p,q+292,160,9));house(p,394-10,160,9);text(p,200,148,"Street transformer")}
  else text(p,200,148,"Shared iron core");
  return q=>{const L=q.loss?q.load:.55,s=sin(q.t*3.2);flux.step(q.dt*62*cos(q.t*3.2),.9);a.step(q.t*3.2,o.up?6+7*L:12+3*L);b.step(q.t*3.2,o.up?12+3*L:6+7*L);
    c1.concat(c2).forEach(e=>e.setAttribute("opacity",(.45+.5*Math.sqrt(L)*Math.abs(s)).toFixed(2)));core.step(q.t,.4);h1.step(q.t,L*L);h2.step(q.t+.4,L*L)}}}
const TX="Alternating current in one coil magnetises the iron core, and the core drives current in the other coil. Magnetising the core costs the same at every load. Heat in the coils grows with the square of the load.";
const NET=" Here the loss is a share of Britain's measured losses, not a model of one site.";
SC.wt_transformer={foot:"wind",say:TX,draw:transformer({up:true,lo:"690 V",hi:"33 kV"})};
SC.offshore_substation={foot:"wind",say:TX,draw:transformer({up:true,lo:"33 kV",hi:"150 kV",legs:true})};
SC.onshore_substation={foot:"wind",say:TX,draw:transformer({up:true,lo:"150 kV",hi:"400 kV"})};
const AVG="A share of Britain's measured network losses";
SC.tx_275_33={foot:AVG,say:TX+NET+" The figure also covers the regional 132 kV lines.",draw:transformer({up:false,lo:"132 kV",hi:"33 kV"})};
SC.tx_33_11={foot:AVG,say:TX+NET,draw:transformer({up:false,lo:"33 kV",hi:"11 kV"})};
SC.tx_11_0415={foot:AVG,say:TX+NET,draw:transformer({up:false,lo:"11 kV",hi:"415 V",street:true})};

SC.array_cable={foot:"wind",say:"Turbines are joined in strings. Each one adds its current to the cable, so the section nearest the substation carries the most. The heat in each section grows with the square of its current.",
 draw(p){
  sea(p,92,4,396);const n=5,X=i=>34+i*62,yb=134,tr=[],sec=[],h=[];
  for(let i=0;i<n;i++){tr.push(turbine(p,X(i),92,46,25));line(p,X(i),92,X(i),yb,INK2,1.6)}
  rect(p,338,56,50,24,{});[346,380].forEach(x=>line(p,x,80,x,yb-2,INK2,2));text(p,363,48,"Substation");
  for(let i=0;i<n;i++){const a=X(i),b=i<n-1?X(i+1):363;line(p,a,yb,b,yb,RULE,4+i*2.1);sec.push(dots(p,i<n-1?[[a,yb],[b,yb]]:[[a,yb],[363,yb],[363,82]],{gap:Math.max(8,27-i*4.8),r:2+.28*i}));h.push(heat(p,(a+b)/2,yb-7,{n:2,h:13}))}
  text(p,34,154,"Current adds up along the string",{"text-anchor":"start"});
  return q=>{tr.forEach((r,i)=>r(q.rot+i*.8));sec.forEach(d=>d.step(q.dt*(10+42*q.load)));h.forEach((e,i)=>e.step(q.t+i*.17,q.load*q.load*Math.pow((i+1)/n,2)))}}};

SC.export_cable={foot:"wind",say:"Four cables run 54 km to Kent. The conductor heats up with the load, and the currents set up in the sheath and armour add to that. The cable must also be charged and discharged on every cycle, so part of the loss is there whenever it is live.",
 draw(p){
  sea(p,48,4,206);rect(p,10,14,38,20,{});[17,41].forEach(x=>line(p,x,34,x,96,INK2,2));path(p,"M206,160V52C192,54 186,66 176,82C160,108 130,122 100,124C70,126 30,122 4,126V160Z",{fill:BAND,stroke:"none"});
  const c=[[29,34],[29,104],[36,116],[60,122],[100,122],[134,112],[160,92],[176,68],[190,46],[206,42]];path(p,pathOf(c),{stroke:RULE,"stroke-width":6});const d=dots(p,c,{gap:13});
  const ch=dots(p,c,{gap:26,r:1.8,c:ELEC});text(p,68,28,"Platform",{"text-anchor":"start"});text(p,196,30,"Shore");text(p,92,146,"54 km under the sea");
  const cx=300,cy=90;const arm=circ(p,cx,cy,66,{stroke:ELEC,"stroke-width":5});circ(p,cx,cy,62,{fill:BAND});
  const co=[0,1,2].map(i=>{const a=-Math.PI/2+i*TAU/3,x=cx+33*cos(a),y=cy+33*sin(a),sh=circ(p,x,y,26,{stroke:ELEC,"stroke-width":3}),ins=circ(p,x,y,22,{fill:ELEC,stroke:"none"}),k=circ(p,x,y,11,{fill:FLOW});return[sh,ins,k]});
  text(p,398,158,"Armour",{"text-anchor":"end"});line(p,368,146,349,138,INK2,1);
  const h=heat(p,cx,19,{n:3,h:12});
  return q=>{const s=q.load*q.load;d.step(q.dt*(8+44*q.load));ch.step(q.dt*60*cos(q.t*4),.85);arm.setAttribute("stroke-opacity",(.15+.8*s).toFixed(2));
    co.forEach((e,i)=>{const v=sin(q.t*4+i*TAU/3);e[0].setAttribute("stroke-opacity",(.2+.75*s).toFixed(2));e[1].setAttribute("fill-opacity",(.1+.28*v*v).toFixed(2));e[2].setAttribute("fill-opacity",(.3+.65*Math.sqrt(q.load)*Math.abs(v)).toFixed(2))});h.step(q.t,.25+.7*s)}}};

SC.ohl_400kV={foot:"The measured average for the whole British system",say:"Raising the voltage cuts the current, so the lines lose little for the distance they cover. The model does not follow one line. It uses the measured average loss of the whole British transmission system.",
 draw(p){
  path(p,"M4,150C80,138 130,150 200,146S330,138 396,148",{opacity:.6});const P=[52,200,348],top=26,arm=[-26,26];
  P.forEach(x=>{path(p,`M${x-15},148L${x-4},58L${x},${top-8}L${x+4},58L${x+15},148M${x-12},124L${x+9},98M${x+12},124L${x-9},98M${x-9},98L${x+6},74M${x+9},98L${x-6},74M${x-28},50H${x+28}L${x+4},40M${x-28},50L${x-4},40`,{"stroke-width":1.4});arm.forEach(a=>line(p,x+a,50,x+a,58,INK2,2.6))});
  const wires=arm.map((a,j)=>{const q=[];for(let x=4;x<=396;x+=6){let i=0;while(i<P.length&&P[i]+a<x)i++;const x0=i?P[i-1]+a:P[0]+a-148,u=(x-x0)/148;q.push([x,58+(j?20:27)*4*u*(1-u)])}path(p,pathOf(q),{stroke:RULE,"stroke-width":3});return dots(p,q,{gap:22,from:j*.5})});
  const h=[126,274].map(x=>heat(p,x,66,{h:16}));text(p,126,11,"High voltage, low current");
  return q=>{wires.forEach(w=>w.step(q.dt*48));h.forEach((e,i)=>e.step(q.t+i*.3,.4))}}};

function feeder(o){return function(p){ // an underground cable that hands on part of its current at each tap
  line(p,4,92,396,92,INK2,1.5);rect(p,4,93,392,66,{fill:BAND,stroke:"none",rx:0});
  const n=o.n,X=i=>92+i*(282/(n-1||1)),yb=128,h=[],sec=[],tap=[];o.src(p,30,92);line(p,30,92,30,yb,RULE,8);
  let x0=30;for(let i=0;i<n;i++){const share=(n-i)/n;line(p,x0,yb,X(i),yb,RULE,4+6*share);sec.push(dots(p,x0===30?[[30,94],[30,yb],[X(i),yb]]:[[x0,yb],[X(i),yb]],{gap:9+13*(1-share)}));h.push([heat(p,(x0+X(i))/2+(i?0:8),yb-7,{n:2,h:13}),share]);
    line(p,X(i),yb,X(i),92,RULE,3.5);tap.push(dots(p,[[X(i),yb],[X(i),94]],{gap:14,r:2.2}));o.icon(p,X(i),92);x0=X(i)}
  text(p,30,40,o.from);text(p,233,o.ly||30,o.to);text(p,233,153,o.cable);
  return q=>{sec.forEach(s=>s.step(q.dt*34));tap.forEach(s=>s.step(q.dt*20));h.forEach((e,i)=>e[0].step(q.t+i*.23,.25+.6*e[1]*e[1]))}}}
const box=(p,x,y,s)=>{rect(p,x-s,y-s*1.25,s*2,s*1.25,{});path(p,`M${x+1},${y-s*1.1}l${-s*.35},${s*.5}h${s*.6}l${-s*.35},${s*.45}`,{"stroke-width":1.3})};
const station=(p,x,y)=>{box(p,x,y,15);line(p,x-9,y-19,x-9,y-29,INK2,1.5);line(p,x,y-19,x,y-29,INK2,1.5);line(p,x+9,y-19,x+9,y-29,INK2,1.5)};
const CAB="A cable feeds several places in turn, so the first section carries the most current and loses the most heat.";
SC.cable_33kV={foot:AVG,say:CAB+NET,draw:feeder({n:3,src:station,icon:station,from:"Regional",to:"Local substations",cable:"33 kV cable"})};
SC.cable_11kV={foot:AVG,say:CAB+NET,draw:feeder({n:4,src:station,icon:(p,x,y)=>box(p,x,y,11),from:"Local",to:"Street transformers",cable:"11 kV cable",ly:62})};
SC.cable_415V={foot:AVG,say:CAB+" At this low voltage the current is high, which makes this the largest loss in the local network."+NET,draw:feeder({n:7,src:(p,x,y)=>box(p,x,y,14),icon:(p,x,y)=>house(p,x,y,15),from:"Street",to:"Homes along the street",cable:"415 V cable",ly:50})};
SC.service_cable={foot:AVG,say:"One cable branches from the street into the house. It carries the current for that house alone, over a few metres."+NET,
 draw(p){
  line(p,4,108,396,108,INK2,1.5);rect(p,4,109,392,50,{fill:BAND,stroke:"none",rx:0});path(p,"M206,108V52L282,14L358,52V108",{fill:SURF});rect(p,272,66,26,24,{fill:BAND});rect(p,316,72,26,36,{fill:BAND});
  circ(p,64,134,13,{"stroke-width":4,stroke:RULE});const m=dots(p,[[4,134],[126,134]],{gap:11,r:3.2});text(p,66,157,"Street cable");
  const c=[[64,134],[64,122],[196,122],[218,122],[218,92]];path(p,pathOf(c),{stroke:RULE,"stroke-width":5});const d=dots(p,c,{gap:14});rect(p,210,76,16,17,{fill:SURF});text(p,230,89,"Meter",{"text-anchor":"start"});
  const h=heat(p,140,115,{h:15});text(p,140,86,"Into the house");
  return q=>{m.step(q.dt*36);d.step(q.dt*36);h.step(q.t,.5)}}};
SC.in_home_cable={foot:"32 A through 14 m of cable, an assumed length",say:"The charger draws a steady 32 A. The heat depends on that current and on the length and thickness of the cable from the meter.",
 draw(p){
  path(p,"M22,150V56L128,10L234,56V150Z",{fill:SURF});line(p,4,150,396,150,INK2,1.5);rect(p,38,76,24,34,{fill:BAND});circ(p,50,87,6,{"stroke-width":1.2});text(p,50,126,"Meter");
  rect(p,240,82,18,32,{});text(p,250,72,"Charger",{"text-anchor":"start"});const c=[[50,76],[50,60],[218,60],[218,98],[240,98]];path(p,pathOf(c),{stroke:RULE,"stroke-width":5});const d=dots(p,c,{gap:13});
  const w=carBody(p,278,150,.76);const k=[[249,114],[249,128],[268,136],[284,128]];path(p,pathOf(k),{stroke:RULE,"stroke-width":3.5});const e=dots(p,k,{gap:13,r:2.2});
  const h=[92,140,188].map(x=>heat(p,x,54,{h:12,n:2}));w.forEach(f=>f(0));
  return q=>{d.step(q.dt*40);e.step(q.dt*30);h.forEach((s,i)=>s.step(q.t+i*.3,.55))}}};

SC.charging={foot:"Per cent of the energy arriving; the split is an estimate",say:"The car's on-board charger turns alternating current into the direct current that the battery needs, and loses heat in proportion to the power. The car's computers and pumps stay awake the whole time, which costs the same however slow the charge. The cells warm a little as they fill.",
 draw(p,D){
  const st=D.stages.find(q=>q.key==="charging"),sub=n=>st.subs[n]?100*(1-st.eta)*st.subs[n].loss/st.loss:0;
  rect(p,6,60,28,48,{});text(p,20,50,"Mains");const a=wave(p,38,84,66,{len:22,sw:2.4});
  rect(p,108,56,72,56,{});line(p,112,108,176,60,RULE,1.5);text(p,128,76,"~",{"font-size":20});line(p,150,96,170,96,INK2,2);line(p,150,101,170,101,INK2,1.5,{"stroke-dasharray":"4 4"});text(p,144,128,"On-board charger");
  line(p,180,84,268,84,RULE,5);const d=dots(p,[[180,84],[268,84]],{gap:13});
  rect(p,268,46,112,76,{rx:7});rect(p,380,72,7,24,{rx:2,fill:INK2});const cells=[];for(let i=0;i<8;i++)cells.push(rect(p,276+i*12.6,54,9,60,{rx:1.5,stroke:"none",fill:FLOW,opacity:.1}));text(p,324,138,"Battery");
  rect(p,202,118,42,26,{});text(p,223,135,"car",{"font-size":11});line(p,223,84,223,118,RULE,4);const e=dots(p,[[223,86],[223,118]],{gap:11,r:2.1});text(p,223,157,"Kept awake");
  const h=[heat(p,144,51,{n:4,h:16}),heat(p,324,42,{n:2,h:14}),heat(p,256,124,{n:2,h:14})];
  const val=(x,y,v)=>text(p,x,y,v.toFixed(1)+"%",{fill:INK,class:"","font-weight":600,"font-size":13});val(144,18,sub(1));val(324,14,sub(2));val(266,157,sub(0)).setAttribute("text-anchor","start");
  return q=>{a.step(q.t*4,12);d.step(q.dt*36);e.step(q.dt*16);const f=mod(q.t/14,1)*8;cells.forEach((c,i)=>c.setAttribute("opacity",(.12+.8*clamp(f-i,0,1)).toFixed(2)));h[0].step(q.t,.85);h[1].step(q.t,.18);h[2].step(q.t,.6)}}};

SC.battery_discharge={foot:"drive",say:"Ions cross each cell while the current flows round the outside to the motor. The cell resists that flow, so it warms: the loss is current squared times resistance. Braking sends energy back, and that loses heat too. The drive shown is an illustration.",
 draw(p,D){
  rect(p,24,58,190,92,{rx:8});rect(p,32,66,40,76,{fill:BAND});rect(p,166,66,40,76,{fill:BAND});for(let i=0;i<4;i++){line(p,38,76+i*18,66,76+i*18,INK2,1.2,{opacity:.6});line(p,172,76+i*18,200,76+i*18,INK2,1.2,{opacity:.6})}line(p,119,64,119,144,INK2,1.5,{"stroke-dasharray":"3 5"});
  const ions=[78,95,113,130].map((y,i)=>dots(p,[[58,y],[180,y]],{gap:30,from:i*.4,r:3}));
  const c=[[52,64],[52,34],[290,34],[290,70]],c2=[[290,122],[290,154],[232,154],[232,48],[186,48],[186,64]];path(p,pathOf(c),{stroke:RULE,"stroke-width":4});path(p,pathOf(c2),{stroke:RULE,"stroke-width":4});const e=dots(p,c,{gap:16,r:2.2}),e2=dots(p,c2,{gap:16,r:2.2});
  circ(p,290,96,27,{});text(p,290,100,"Motor");const h=heat(p,119,54,{n:4,h:15,gap:12});const w=text(p,362,20,"",{"text-anchor":"end",fill:INK,class:"","font-weight":600});const tt=text(p,24,165,"",{"text-anchor":"start"});
  return q=>{const v=q.dt*70*q.pw;ions.forEach(d=>d.step(v));e.step(v);e2.step(v);const r=q.cond?lookup(D.cond.temp.T,D.cond.temp.R_rel20,q.temp)/lookup(D.cond.temp.T,D.cond.temp.R_rel20,23):1;h.step(q.t,q.pw*q.pw*1.1*r);w.textContent=driveWord(q);tt.textContent=q.cond&&r>1.15?"Cold: "+r.toFixed(1)+" times the resistance":""}}};

SC.auxiliaries={foot:"drive",say:"Computers, pumps and lights draw nearly the same power however fast the car goes. In slow driving that steady draw takes a larger share of the energy. The drive shown is an illustration.",
 draw(p){
  const rd=road(p,146,4,250),w=carBody(p,18,146,1.38);rect(p,72,121,92,13,{fill:BAND,rx:2});const c=[[118,121],[118,104],[178,104]];path(p,pathOf(c),{stroke:RULE,"stroke-width":3.5});const d=dots(p,c,{gap:11,r:2.1});
  rect(p,176,94,24,19,{"stroke-width":1.4});const h=heat(p,188,90,{n:2,h:13});text(p,126,26,"The car's electronics");line(p,150,32,184,72,INK2,1);
  text(p,322,30,"Power used");[["Moving",FLOW,284],["Electronics",ELEC,356]].forEach(q=>text(p,q[2],152,q[0]));line(p,256,138,392,138,INK2,1.5);
  const b=rect(p,270,138,28,0,{fill:FLOW,stroke:"none",rx:2});rect(p,342,130,28,8,{fill:ELEC,stroke:"none",rx:2});
  return q=>{rd(q.dist*46);w.forEach(f=>f(q.dist*46/14.5));d.step(q.dt*22);h.step(q.t,.5);const k=Math.max(2,Math.max(0,q.pw)*96);b.setAttribute("y",(138-k).toFixed(1));b.setAttribute("height",k.toFixed(1))}}};

SC.cabin_heating={foot:"temp",say:"A resistance heater keeps the cabin at 22 °C. Heat leaks out through the glass and body, faster when it is colder outside, and all of it must come from the battery.",
 draw(p,D){
  line(p,4,150,316,150,INK2,1.5);const w=carBody(p,24,150,1.72);w.forEach(f=>f(0));rect(p,96,121,112,13,{fill:BAND,rx:2});const c=[[196,121],[212,121],[212,108]];path(p,pathOf(c),{stroke:RULE,"stroke-width":3.5});const d=dots(p,c,{gap:10,r:2.2});
  const coil=path(p,"M200,104h4l3,-6l5,12l5,-12l5,12l3,-6h4",{stroke:ELEC,"stroke-width":2.4});const air=dots(p,[[204,96],[176,86],[140,84],[112,92],[120,106],[160,108],[198,103],[204,96]],{gap:15,r:2.3,c:ELEC,loop:true});
  const h=[118,158,198].map(x=>heat(p,x,64,{h:24}));rect(p,350,18,14,104,{rx:7});const bulb=circ(p,357,128,12,{fill:ELEC});const col=rect(p,354,30,6,92,{fill:ELEC,stroke:"none",rx:3});text(p,357,154,"Outside");
  return q=>{const k=lookup(D.cond.temp.T,D.cond.temp.heater_kW,q.temp)/D.cond.temp.heater_kW[0];d.step(q.dt*34*k,k>.02?1:0);air.step(q.dt*30,k<.02?0:.3+.7*k);coil.setAttribute("stroke-opacity",(.2+.8*k).toFixed(2));h.forEach((e,i)=>e.step(q.t+i*.2,k));
    const y=112-(q.temp+10)/35*84;col.setAttribute("y",y.toFixed(1));col.setAttribute("height",(124-y).toFixed(1))}}};

SC.power_unit={foot:"drive",say:"The inverter switches the battery's direct current into three alternating currents, faster as the car speeds up. They make a rotating field that pulls the magnets in the rotor round with it. In braking the motor works as a generator. The drive shown is an illustration.",
 draw(p){
  line(p,4,66,62,66,INK2,1.4);line(p,4,102,62,102,INK2,1.4);const d=[dots(p,[[4,66],[62,66]],{gap:13}),dots(p,[[62,102],[4,102]],{gap:13})];const B=bridge(p,62,47);text(p,95,140,"Inverter");text(p,28,90,"DC");
  const w=[0,1,2].map(i=>wave(p,130,62+i*22,66,{sw:2}));const m=machine(p,264,84,62,{slots:12,poles:6,magnets:true});text(p,264,160,"Motor");rect(p,328,76,62,16,{fill:BAND});const s=dots(p,[[328,84],[390,84]],{gap:13});
  const h=[heat(p,95,42,{n:3}),heat(p,232,24,{n:2,h:14}),heat(p,342,72,{n:2,c:MECH,h:14})];const wd=text(p,362,18,"",{"text-anchor":"end",fill:INK,class:"","font-weight":600});
  return q=>{const a=q.dist*3.2,f=a*3,k=Math.abs(q.pw);m(a,a+.18*Math.sign(q.pw),.12+.85*Math.sqrt(k));w.forEach((e,i)=>e.step(f+i*TAU/3,2+7*Math.sqrt(k),44-20*q.v));d.forEach(e=>e.step(q.dt*70*q.pw));s.step(q.dt*70*q.pw);
    B.forEach((c,i)=>{const on=sin(f+i*TAU/3)>0;c[0].setAttribute("fill-opacity",on?.75:0);c[1].setAttribute("fill-opacity",on?0:.75)});h[0].step(q.t,.12+.6*k);h[1].step(q.t,.15+k);h[2].step(q.t,.1+.5*q.v);wd.textContent=driveWord(q)}}};

SC.ev_transmission={foot:"drive",say:"Two pairs of gears slow the motor's rotation about nine times and raise the torque. The last gear holds the differential, which drives the two wheels through half-shafts. Teeth, bearings, seals and oil each take a share as friction. The gears have fewer teeth than the real ones.",
 draw(p){
  const m=2.7,z=[10,26,9,31],r=z.map(q=>q*m/2),y=78,x1=62,x2=x1+r[0]+r[1],x3=x2+r[2]+r[3];
  path(p,`M${x1-24},${y-26}Q${x1-24},${y-52} ${x2},${y-50}Q${x3+50},${y-62} ${x3+50},${y}Q${x3+50},${y+56} ${x3},${y+56}H${x1}Q${x1-24},${y+56} ${x1-24},${y+30}Z`,{fill:SURF,opacity:.9});
  path(p,`M${x1-18},${y+36}H${x3+31}Q${x3+16},${y+52} ${x3},${y+52}H${x1}Q${x1-14},${y+50} ${x1-18},${y+36}Z`,{fill:MECH,opacity:.22,stroke:"none"});
  const g=z.map((q,i)=>null);const mk=(q,rr,f)=>{const e=G(p);gear(e,q,rr,m,{fill:f});return e};
  g[3]=mk(z[3],r[3],BAND);circ(g[3],0,0,17,{});rect(g[3],-6,-11,12,8,{rx:1.5,"stroke-width":1.2});rect(g[3],-6,3,12,8,{rx:1.5,"stroke-width":1.2});g[1]=mk(z[1],r[1],BAND);g[2]=mk(z[2],r[2],SURF);g[0]=mk(z[0],r[0],SURF);[g[0],g[2]].forEach(e=>{circ(e,0,0,3.5,{"stroke-width":1.2});line(e,5,0,8,0,INK2,1.4)});
  const c=[glow(p,x1+r[0],y,5.5),glow(p,x2+r[2],y,5.5)],b=[glow(p,x1,y,4),glow(p,x2,y,4),glow(p,x3,y,4)],h=[heat(p,x1+r[0],y-22,{c:MECH,n:2}),heat(p,x2+r[2]+4,y-32,{c:MECH,n:2})];
  text(p,x1,150,"Motor");text(p,x3,150,"Differential");const wx=336,wh=G(p);line(p,x3+18,y,wx,y,INK2,5);circ(p,x3+66,y,6,{});circ(p,wx-52,y,6,{});circ(wh,0,0,46,{"stroke-width":7});circ(wh,0,0,34,{fill:BAND});for(let i=0;i<5;i++)line(wh,7*cos(i*TAU/5),7*sin(i*TAU/5),32*cos(i*TAU/5),32*sin(i*TAU/5),INK2,4);circ(wh,0,0,7,{});text(p,wx,150,"Wheel");
  return q=>{const a=q.dist*2.6,k=Math.abs(q.pw);let w=a;spin(g[0],a,x1,y);const w2=Math.PI-Math.PI/z[1]-a*z[0]/z[1];spin(g[1],w2,x2,y);spin(g[2],w2,x2,y);spin(g[3],Math.PI-Math.PI/z[3]-w2*z[2]/z[3],x3,y);
    spin(wh,-(w2*z[2]/z[3]),wx,y);c.forEach(e=>lit(e,.15+.8*k));b.forEach(e=>lit(e,.2+.4*q.v));h.forEach((e,i)=>e.step(q.t+i*.3,.12+.7*k))}}};

SC.end={say:"What is left turns the wheels. The account stops here: air drag and the tyres are what the energy is then used for.",
 draw(p,D,o){
  const tr=turbine(p,46,104,62,30),t2=turbine(p,84,104,44,21);path(p,"M4,112C60,98 120,106 180,110S330,96 396,108",{opacity:.5});const rd=road(p,152,4,396),w=carBody(p,122,152,1.45);
  const a=dots(p,[[122,140],[60,140]],{gap:16,r:1.7,c:INK2});const f=arrow(p,FLOW);
  text(p,200,190,"Motion at the road");
  return q=>{tr(q.t*1.1);t2(q.t*1.25+1);const s=q.t*62;rd(s);w.forEach(e=>e(s/15.2));a.step(q.dt*60,.6);f(346,118,34,0)}}};

/* ---------- running one drawing ---------- */
let paused=null;const live=new Set();
function mount(host,key,o){
  const sc=SC[key];if(!sc){host.hidden=true;return{refresh(){},destroy(){}}}
  if(paused===null)paused=reduced();
  const D=o.data, st=D.stages.find(s=>s.key===key), wind=sc.foot==="wind", needTemp=sc.foot==="temp";
  host.hidden=false;host.textContent="";
  const svg=document.createElementNS(NS,"svg");svg.setAttribute("viewBox","0 0 400 200");svg.setAttribute("role","img");svg.setAttribute("aria-label",sc.say);host.appendChild(svg);
  const body=G(svg),strip=G(svg),tick=sc.draw(body,D);let tn;
  const foot=wind?windFoot(strip,key,D,st.cls):sc.foot==="drive"?driveFoot(strip):needTemp?(tn=text(strip,200,188,"",{class:"",fill:INK,"font-weight":600}),q=>{tn.textContent="Heater "+lookup(D.cond.temp.T,D.cond.temp.heater_kW,q.temp).toFixed(1)+" kW at "+(q.temp<0?"−":"")+Math.abs(q.temp)+" °C outside"}):sc.foot?noteFoot(strip,sc.foot):()=>{};
  const btn=document.createElement("button");btn.type="button";btn.className="schem-btn";host.appendChild(btn);
  let t=3.2,rot=.4,dist=1,raf=0,last=0,seen=true,dead=false;
  const windNow=s=>s.cond?s.wind:9.25-4.75*cos((t-3.2)/18*TAU+1.6);   // yearly view: sweeps 4.5 to 14 m/s and back
  function frame(dt){
    const s=o.state();t+=dt;const w=windNow(s),rpm=rotorRpm(w),v=speedAt(t);rot+=dt*rpm*TAU/60;dist+=dt*v;
    const q={t,dt,cond:s.cond,w,temp:s.cond?s.temp:D.cond.temp.ref_C,rpm,rot,dist,v,pw:powerAt(t),load:clamp(lookup(D.cond.v,D.cond.out_kW,w)/RATED,0,1)};
    q.thrust=w<11?Math.pow(w/11,2):Math.pow(11/w,1.2);q.loss=wind?lossAt(D,key,w):null;tick(q);foot(q);
  }
  function loop(now){raf=0;if(dead)return;const dt=last?Math.min(.05,(now-last)/1000):0;last=now;frame(dt);run()}
  function run(){if(!dead&&!paused&&seen&&!raf)raf=requestAnimationFrame(loop)}
  function sync(){btn.setAttribute("aria-label",paused?"Play the animation":"Pause the animation");btn.innerHTML=paused?'<svg viewBox="0 0 12 12" aria-hidden="true"><path d="M3 1.5v9l7.5-4.5z"/></svg>':'<svg viewBox="0 0 12 12" aria-hidden="true"><path d="M2.5 1.5h2.6v9H2.5zM6.9 1.5h2.6v9H6.9z"/></svg>';last=0;if(paused){cancelAnimationFrame(raf);raf=0}else run()}
  btn.addEventListener("click",()=>{paused=!paused;live.forEach(f=>f())});
  const io=new IntersectionObserver(e=>{seen=e[e.length-1].isIntersecting;last=0;run()});io.observe(host);
  live.add(sync);frame(0);sync();
  return{refresh(){if(!raf)frame(0)},destroy(){dead=true;cancelAnimationFrame(raf);io.disconnect();live.delete(sync);host.textContent=""}};
}
return{mount,has:k=>!!SC[k],say:k=>SC[k]?SC[k].say:"",keys:()=>Object.keys(SC)};
})();
