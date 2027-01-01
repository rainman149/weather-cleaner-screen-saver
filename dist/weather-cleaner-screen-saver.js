/* Weather Cleaner Screen Saver for Home Assistant
   Live rain, snow and wind over a sky that follows the sun, and a little person who tidies it all up.
   Plain JavaScript with no build step: this file is both the source and what Home Assistant loads. */
(() => {
const VERSION='0.10.0';
if(!CanvasRenderingContext2D.prototype.roundRect)CanvasRenderingContext2D.prototype.roundRect=function(x,y,w,h,r){r=Math.min(r,w/2,h/2);this.moveTo(x+r,y);this.arcTo(x+w,y,x+w,y+h,r);this.arcTo(x+w,y+h,x,y+h,r);this.arcTo(x,y+h,x,y,r);this.arcTo(x,y,x+w,y,r);this.closePath()};
const H=800,F=790,TAU=Math.PI*2,rnd=(a,b)=>a+Math.random()*(b-a),lerp=(a,b,t)=>a+(b-a)*Math.min(1,t),clamp=(v,a,b)=>Math.max(a,Math.min(b,v));
/* Home Assistant weather conditions that bring a scene. Windy ones are handled in set(). */
const SCENES={fog:'fog',rainy:'rain',hail:'rain',lightning:'rain',pouring:'pour','lightning-rainy':'pour',snowy:'snow','snowy-rainy':'sleet'};
/* Quality steps as [sharpness, amount]; the scene drops a step when frames arrive too slowly. */
const LEVELS=[[1,1],[.8,.75],[.62,.55],[.5,.4]];
const CYCLE=['snow','thaw','fireworks','rain','rainbow','sun','fog','polish','storm','wind','stars','blizzard','pour','sleet'];
/* What there is to do when it is dry: sunbathe, polish the screen, or look at the stars. */
const DRY=['sun','polish','stars'];
/* When rain was last seen, and how long the rainbow after it lasts. Shared, because each opening makes a new scene. */
const RAIN={seen:0,until:0};
/* Whether the snowman is standing, and when it last snowed. Shared for the same reason. */
const MAN={up:false,at:0};
/* Evenings with fireworks. Other dates can be given as 'MM-DD'. */
const PARTIES={new_year:'New Year',bonfire_night:'Bonfire Night',fourth_of_july:'4 July'};
/* 1 on a firework evening, 2 for the first ten minutes of the new year, otherwise 0. */
function party(d,list){
  const h=d.getHours(),day=String(d.getMonth()+1).padStart(2,'0')+'-'+String(d.getDate()).padStart(2,'0'),on=k=>list.includes(k);
  if(on('new_year')){if(day==='12-31'&&h>=18)return 1;if(day==='01-01'&&h<1)return d.getMinutes()<10?2:1}
  return h>=17&&(on('bonfire_night')&&day==='11-05'||on('fourth_of_july')&&day==='07-04'||on(day))?1:0;
}

/* ---------- sprites ---------- */
const cv=(w,h)=>{const c=document.createElement('canvas');c.width=w;c.height=h;return c};
const dropS=cv(64,64);{const g=dropS.getContext('2d');let r=g.createRadialGradient(32,38,4,32,32,30);r.addColorStop(0,'rgba(255,255,255,.12)');r.addColorStop(.65,'rgba(190,215,240,.22)');r.addColorStop(.88,'rgba(25,45,75,.42)');r.addColorStop(1,'rgba(25,45,75,0)');g.fillStyle=r;g.beginPath();g.arc(32,32,30,0,TAU);g.fill();g.strokeStyle='rgba(255,255,255,.6)';g.lineWidth=4;g.lineCap='round';g.beginPath();g.arc(32,32,21,.5,2.4);g.stroke();g.fillStyle='rgba(255,255,255,.95)';g.beginPath();g.ellipse(23,20,6,4,-.6,0,TAU);g.fill()}
const leafS=['#d9541e','#e8932a','#b8321f','#f0b93a','#8a5a2b'].map((c,i)=>{const s=cv(64,64),g=s.getContext('2d');g.translate(32,32);g.fillStyle=c;g.beginPath();
  if(i%2){for(let k=0;k<10;k++){const a=k/10*TAU-Math.PI/2,r=k%2?13:27;g.lineTo(Math.cos(a)*r,Math.sin(a)*r)}g.closePath();g.lineJoin='round';g.lineWidth=5;g.strokeStyle=c;g.stroke()}
  else{g.moveTo(0,-28);g.bezierCurveTo(22,-14,18,16,0,26);g.bezierCurveTo(-18,16,-22,-14,0,-28)}
  g.fill();g.strokeStyle='rgba(60,25,0,.45)';g.lineWidth=2.2;g.beginPath();g.moveTo(0,-18);g.lineTo(0,31);g.moveTo(0,2);g.lineTo(9,-7);g.moveTo(0,2);g.lineTo(-9,-7);g.moveTo(0,13);g.lineTo(9,5);g.moveTo(0,13);g.lineTo(-9,5);g.stroke();return s});

const flakeS=cv(16,16);{const g=flakeS.getContext('2d');g.fillStyle='#fff';g.beginPath();g.arc(8,8,7.5,0,TAU);g.fill()}
const puffS=cv(64,64);{const g=puffS.getContext('2d'),q=g.createRadialGradient(32,32,2,32,32,31);q.addColorStop(0,'rgba(255,255,255,.75)');q.addColorStop(.5,'rgba(255,255,255,.3)');q.addColorStop(1,'rgba(255,255,255,0)');g.fillStyle=q;g.fillRect(0,0,64,64)}
/* ================= the cleaners =================
   Each one is drawn in code around the same skeleton, so they all do the same three jobs with the same tools. */
const NAMES={person:'Little person',robot:'Robot',penguin:'Penguin',fox:'Fox',bear:'Bear',cat:'Cat',dog:'Dog',dragon:'Dragon',santa:'Santa',bunny:'Easter Bunny',ghost:'Ghost'};
const EVERYDAY=['person','robot','penguin','fox','bear','cat','dog','dragon'];
/* Colours as #rrggbb or [r,g,b], which is what Home Assistant's colour picker gives. */
const colour=(c,other)=>Array.isArray(c)&&c.length===3?'#'+c.map(n=>clamp(Math.round(n),0,255).toString(16).padStart(2,'0')).join(''):/^#[0-9a-f]{6}$/i.test(c||'')?c:other;
const shade=(c,f)=>'#'+[1,3,5].map(i=>clamp(Math.round(parseInt(c.substr(i,2),16)*f),0,255).toString(16).padStart(2,'0')).join('');
const COATS={ /* raincoat, winter coat, jumper */
  person:{wet:'#ffc61a',snow:'#d63d3d',wind:'#2c8f94'},fox:{wet:'#ffc61a',snow:'#2f7fb8',wind:'#3f8f5a'},bear:{wet:'#ffc61a',snow:'#3f8f5a',wind:'#c8453d'},
  penguin:{wet:'#ffc61a',snow:'#d63d3d',wind:'#ef8f3a'},bunny:{wet:'#ff9ec4',snow:'#8fb8f0',wind:'#b79cf0'},santa:{wet:'#d42a2a',snow:'#d42a2a',wind:'#d42a2a'},
  cat:{wet:'#ffc61a',snow:'#7a5cc4',wind:'#3a7fc2'},dog:{wet:'#ffc61a',snow:'#2f7fb8',wind:'#d6503f'},
  dragon:{wet:'#ffc61a',snow:'#e0743c',wind:'#7a55b8'},
  robot:{wet:'#9fb2c4',snow:'#9fb2c4',wind:'#9fb2c4'},ghost:{wet:'#f6f8ff',snow:'#f6f8ff',wind:'#f6f8ff'}};
const FUR={fox:'#e8742a',bear:'#8a5a34',penguin:'#27303f',bunny:'#fbf7f2',cat:'#8d95a6',dog:'#dfae6c',dragon:'#5bb573'};

/* Which seasonal guest is about on a given day, if any. */
function guest(day){
  const y=day.getFullYear(),m=day.getMonth()+1,d=day.getDate();
  if(m===12&&d<=26)return'santa';if(m===10&&d>=24)return'ghost';
  const a=y%19,b=y/100|0,c=y%100,h=(19*a+b-(b>>2)-((b-((b+8)/25|0)+1)/3|0)+15)%30,l=(32+2*(b%4)+2*(c>>2)-h-c%4)%7,k=(a+11*h+22*l)/451|0,n=h+l-7*k+114;
  const left=Math.round((new Date(y,(n/31|0)-1,n%31+1)-new Date(y,m-1,d))/864e5);return left<=7&&left>=-1?'bunny':null;
}

/* Draws one cleaner. P is the pose, T the time in seconds, o the colour options. */
function cleaner(g,P,T,o){
  const who=NAMES[P.who]?P.who:'person',S=1.25,w=P.k==='wet'||P.wear==='wet',sn=P.k==='snow'||P.wear==='snow',wd=!w&&!sn,is=n=>who===n,sit=P.sit||0,mv=P.moving?1:0,p=P.ph;
  const skin=is('person')?colour(o.skin,'#f7c9a0'):'#f7c9a0',hair=colour(o.hair,'#b5531f');
  const coat=is('person')?colour(w?o.raincoat:sn?o.winter_coat:o.jumper,COATS.person[w?'wet':sn?'snow':'wind']):COATS[who][w?'wet':sn?'snow':'wind'],dark=shade(coat,.78),fur=FUR[who];
  const hand=is('robot')?'#5d6f82':is('ghost')?coat:is('penguin')?fur:sn||is('santa')?(is('santa')?'#2f7d4f':'#2fa3a0'):fur||skin;
  const leg=is('robot')?'#6d7f92':is('santa')?'#b32222':is('penguin')?'#f08a24':w?'#34507e':sn?'#33415c':'#3f5f95',boot=is('robot')?'#46566a':is('santa')?'#24262c':is('penguin')?'#f08a24':w?'#d8352a':sn?'#5b3a26':'#7a4a28';
  const float=is('ghost'),bob=float?9+Math.sin(T*2.4)*5:Math.abs(Math.sin(p))*4*mv+(mv?0:Math.sin(T*3)),hy=-137;
  const line=(c,lw,...q)=>{g.strokeStyle=c;g.lineWidth=lw;g.beginPath();g.moveTo(q[0],q[1]);for(let i=2;i<q.length;i+=2)g.lineTo(q[i],q[i+1]);g.stroke()};
  const dot=(c,x,y,r,ry,a)=>{g.fillStyle=c;g.beginPath();g.ellipse(x,y,r,ry||r,a||0,0,TAU);g.fill()};
  const box=(c,x,y,bw,bh,r)=>{g.fillStyle=c;g.beginPath();g.roundRect(x,y,bw,bh,r);g.fill()};
  const shape=(c,...q)=>{g.fillStyle=g.strokeStyle=c;g.lineWidth=5;g.beginPath();g.moveTo(q[0],q[1]);for(let i=2;i<q.length;i+=2)g.lineTo(q[i],q[i+1]);g.closePath();g.fill();g.stroke()};
  const curve=(c,lw,x,y,r,a,b)=>{g.strokeStyle=c;g.lineWidth=lw;g.beginPath();g.arc(x,y,r,a,b);g.stroke()};
  const limb=(c,lw,ax,ay,bx,by,L,bend)=>{const dx=bx-ax,dy=by-ay,d=Math.max(1,Math.min(Math.hypot(dx,dy),L*2-.5)),h=Math.sqrt(L*L-d*d/4)*bend,q=Math.hypot(dx,dy)||1;line(c,lw,ax,ay,ax+dx/2-dy/q*h,ay+dy/2+dx/q*h,bx,by)};
  let look=[5,19,hy-1];const shut=(T%3.7)<.13,eyes=(a=5,b=19,y=hy-1,s=1)=>{look=[a,b,y];for(const x of[a,b]){dot('#2a1c14',x,y,3.3*s,shut?.6:4.6*s);if(!shut)dot('#fff',x+1.2,y-2,1.2*s)}};
  const smile=(x=11,y=hy+10,c='#7a2e22')=>curve(c,2.6,x,y,8,.35,2.6),blush=c=>{dot(c,-5,hy+10,5.5,4);dot(c,24,hy+10,4.5,4)};

  const J=P.hop||0;g.save();g.translate(P.x,F-J);g.scale(S,S);g.lineCap=g.lineJoin='round';
  dot('rgba(10,20,40,.22)',0,2+J/S,float?30:42,6);
  if(!float){const step=(a,far)=>{const s=lerp(Math.sin(p+a)*(is('penguin')?13:22)*mv+(mv?0:far?-9:9),far?48:55,sit),up=Math.max(0,Math.cos(p+a))*11*mv;limb(far?shade(leg,.78):leg,15,far?-5:5,-52-bob+sit*20,s,-13-up-sit*12,22,-1);
      if(is('penguin'))dot(boot,s+5,-4-up,16,5);else{box(boot,s-10,-19-up,18,16,4);box(boot,s-10,-10-up,29,11,5);if(is('santa'))box('#fff',s-12,-23-up,22,7,3)}};
    step(Math.PI,1);step(0,0)}
  g.translate(0,-bob);g.rotate(P.lean*.8+(is('penguin')?Math.sin(p)*.05*mv:0));
  if(sit){g.translate(0,-52+sit*20);g.rotate(-.62*sit);g.translate(0,52)}

  const folded=(x,y,a)=>{g.save();g.translate(x,y);g.rotate(a);line('#a8713f',4,-4,5,72,5);line('#a8713f',4,-4,-6,72,-6);for(let i=0;i<7;i++)box(i%2?'#fff':'#e8453d',2+i*9,-6,9,11,0);g.restore()};
  /* A dragon's breath, from its mouth to a point. */
  const breath=(x,y,w,a=1)=>{const mx=47,my=hy+13,f=Math.sin(T*23)*.06+Math.sin(T*37)*.05,dx=x-mx,dy=y-my,L=Math.hypot(dx,dy)||1,nx=-dy/L,ny=dx/L;
    for(const[k,l,c0,c1]of[[1,1,'255,138,46','255,96,32'],[.62,.8,'255,196,70','255,150,40'],[.3,.55,'255,250,205','255,214,90']]){const e=l*(1+f),q=w*k*(1+f),ex=mx+dx*e,ey=my+dy*e,t=g.createLinearGradient(mx,my,ex+dx*.12,ey+dy*.12);t.addColorStop(0,`rgba(${c0},${.95*a})`);t.addColorStop(.55,`rgba(${c1},${.6*a})`);t.addColorStop(1,`rgba(${c1},0)`);
      g.fillStyle=t;g.beginPath();g.moveTo(mx,my);g.quadraticCurveTo(mx+dx*.5+nx*q*.75,my+dy*.5+ny*q*.75,ex+nx*q,ey+ny*q);g.quadraticCurveTo(ex+dx*.2,ey+dy*.2,ex-nx*q,ey-ny*q);g.quadraticCurveTo(mx+dx*.5-nx*q*.75,my+dy*.5-ny*q*.75,mx,my);g.fill()}};
  const steam=(x,y)=>{for(let i=0;i<6;i++){const t=(T*.8+i/6)%1,q=22+t*26;g.globalAlpha=.75*Math.sin(t*Math.PI);g.drawImage(puffS,x+Math.sin(i*2.4+t*3)*20-q,y-t*95-q,q*2,q*2)}g.globalAlpha=1};
  /* hands and tool */
  let h1,h2,tool;
  if(is('dragon')&&/^(wet|snow|wind|stars)$/.test(P.k)){
    const a=Math.sin(p)*14*mv;h1=[-14-a,-60];h2=[19+a,-61];tool=()=>{};
    if(P.k==='wet'){const bx=(P.bx-P.x)/S,by=(P.by-F+J)/S+bob;tool=()=>{if(P.mode==='job'){breath(bx,by,56);steam(bx,by)}}}
    else if(P.k==='snow')tool=()=>{if(P.mode!=='wave'){breath(150,-14+bob,46);steam(150,-20+bob)}};
    else if(P.k==='stars'){const u=P.op,hot=P.mode==='rest'||P.mode==='rise'?Math.min(1,P.mode==='rise'?1:P.t/5):P.mode==='job'||P.mode==='open'?0:1,mix=(a,b)=>Math.round(a+(b-a)*hot);h2=[lerp(20,36,u),lerp(-62,-92,u)];
      tool=()=>{const x=lerp(40,98,u),y=lerp(-28,-124,u);if(P.mode==='rest'&&P.t%1.7<1.15)breath(x-4,y,13,.9);line('#8a5a34',4,h2[0]-8,h2[1]+6,x,y);g.save();g.translate(x,y);g.rotate(-.5);box(`rgb(${mix(255,176)},${mix(253,110)},${mix(246,58)})`,-9,-9,20,17,6);box('rgba(255,255,255,.35)',-6,-7,12,4,2);g.restore();if(P.mode==='rest')steam(x+6,y-12)}}
  }
  else if(P.k==='wet'){const bx=(P.bx-P.x)/S,by=(P.by-F+J)/S+bob,ax=24,ay=-78,q=Math.hypot(bx-ax,by-ay)||1,ux=(bx-ax)/q,uy=(by-ay)/q;h1=[ax-ux*3,ay-uy*3];h2=[ax+ux*20,ay+uy*20];
    tool=()=>{line('#8b97a6',6,ax-ux*24,ay-uy*24,bx,by);line('#dfe6ee',3,ax-ux*24,ay-uy*24,bx,by);box('#e8eef4',bx-96,by-7,192,10,4);g.fillStyle='#1d2733';g.fillRect(bx-96,by+3,192,5);dot('#d8352a',bx,by-3,9)}}
  else if(is('dog')&&(P.k==='snow'||P.k==='wind')){const a=T*(P.k==='snow'?17:13),on=mv;h1=[lerp(-8,28+Math.cos(a)*16,on),lerp(-60,-58+Math.sin(a)*12,on)];h2=[lerp(20,34-Math.cos(a)*16,on),lerp(-60,-58-Math.sin(a)*12,on)];tool=()=>{}}
  else if(P.k==='nap'){const a=Math.sin(p)*16*mv;h1=[-12-a,-60];h2=[16+a,-60];tool=()=>{}}
  else if(ACT[P.k]){[h1,h2,tool]=carry(g,P,T,{line,dot,box,shape,curve})}
  else if(P.k==='snow'){const ax=16,ay=-84,ux=Math.cos(P.a),uy=Math.sin(P.a);h1=[ax,ay];h2=[ax+ux*36,ay+uy*36];
    tool=()=>{line('#b07a45',6,ax,ay,ax+ux*66,ay+uy*66);line('#3d4654',7,ax-uy*8,ay+ux*8,ax+uy*8,ay-ux*8);g.save();g.translate(ax+ux*66,ay+uy*66);g.rotate(P.a);box('#3b82c4',-2,-17,32,34,6);g.fillStyle='#2f6ca6';g.fillRect(4,-10,20,3);g.fillRect(4,7,20,3);if(P.load>.2)dot('#fff',14,-8,20*P.load,15*P.load);g.restore()}}
  else if(P.k==='fog'){const u=P.op||0,sw=Math.sin(T*2.2)*.09;h1=[-6,-62];h2=[lerp(37,42,u),lerp(-88,-122,u)];
    tool=()=>{g.save();g.translate(h2[0],h2[1]);g.rotate(sw);curve('#4a3b2a',3,0,9,8,Math.PI,0);box('#4a3b2a',-10,8,20,6,3);box('#ffe08a',-9,14,18,22,3);dot('#fff6d2',0,26,5,7);line('#4a3b2a',2.5,-9,14,-9,36);line('#4a3b2a',2.5,9,14,9,36);line('#4a3b2a',2,0,14,0,36);box('#4a3b2a',-12,35,24,6,3);g.restore()}}
  else if(P.k==='sun'){const c=Math.sin(T*.9)>.55?1:0,sip=P.sip=lerp(P.sip||0,sit>.9?c:0,.08);h1=[lerp(8,-20,sit),lerp(-66,-128,sit)];h2=[lerp(22,40-sip*12,sit),lerp(-70,-92-sip*30,sit)];
    tool=()=>{if(P.op<.5)folded(-34,-66,.12);if(sit>.6){g.save();g.translate(h2[0]+2,h2[1]-6);g.rotate(.62-sip*.5);box('rgba(255,255,255,.55)',-7,-17,14,20,3);box('#ff9a3c',-6,-11,12,13,2);line('#e8453d',2,2,-10,8,-25);dot('#ffd23f',-7,-16,4.5);g.restore()}}}
  else if(P.k==='polish'){const a=T*7,on=P.rub||0;h1=[24,-70];h2=[lerp(26,46+Math.cos(a)*13,on),lerp(-78,-116+Math.sin(a)*13,on)];
    tool=()=>{box('#4aa8e0',17,-72,13,21,4);box('#e8eef4',20,-79,7,8,2);box('#d8352a',20,-83,14,6,2);g.save();g.translate(h2[0]+5,h2[1]-2);g.rotate(Math.sin(a)*.3*on);box('#ffe27a',-10,-12,22,23,5);line('#e0b93a',2,-6,-4,8,-4);line('#e0b93a',2,-6,4,8,4);g.restore()}}
  else if(P.k==='stars'){const u=P.op;h1=[lerp(6,34,u),lerp(-66,-122,u)];h2=[lerp(24,46,u),lerp(-70,-132,u)];
    tool=()=>{if(u<.5){g.save();g.translate(12,-68);g.rotate(.1);box('#3a4a78',-34,-7,66,14,4);box('#f0c23a',-30,-7,6,14,1);box('#f0c23a',22,-7,6,14,1);g.restore();return}
      for(const x of[34,58,84])line('#8a5a34',4.5,58,-142,x,-1);dot('#5d3c22',58,-142,6);g.save();g.translate(58,-146);g.rotate(-.66);box('#2c3a63',-32,-7,30,14,3);box('#3a4a78',-6,-10,54,20,4);box('#f0c23a',-8,-10,6,20,1);box('#f0c23a',40,-12,9,24,3);box('#1d2538',-38,-5,8,10,2);g.restore()}}
  else{const ax=30,ay=-74;h1=[ax-4,ay-13];h2=[ax+18,ay-2];
    tool=()=>{g.save();g.translate(ax,ay);g.rotate(P.a*.6);curve('#2b2f36',5,-2,-8,9,Math.PI,0);g.fillStyle='#2b2f36';g.beginPath();g.moveTo(14,-7);g.lineTo(62,-4);g.lineTo(62,7);g.lineTo(14,9);g.fill();box('#ef6c1a',-18,-10,36,25,9);dot('#2b2f36',-3,3,7);g.restore()}}
  if(P.wave>.05){h1=[lerp(h1[0],-45,P.wave),lerp(h1[1],-151,P.wave)];h1[0]+=Math.sin(T*11)*9*P.wave}

  /* tails go behind everything */
  if(is('fox')){const s=Math.sin(T*3.2)*7;g.fillStyle=fur;g.beginPath();g.moveTo(-14,-56);g.bezierCurveTo(-46,-44,-74,-66+s,-60,-104+s);g.bezierCurveTo(-50,-84+s,-34,-80,-14,-72);g.fill();g.fillStyle='#fff';g.beginPath();g.moveTo(-67,-80+s);g.quadraticCurveTo(-68,-94+s,-60,-104+s);g.quadraticCurveTo(-55,-93+s,-49,-87+s);g.closePath();g.fill()}
  if(is('cat')){const s=Math.sin(T*2.1)*8;g.strokeStyle=fur;g.lineWidth=11;g.beginPath();g.moveTo(-18,-56);g.bezierCurveTo(-58,-46,-66,-86,-46+s*.5,-104+s*.3);g.quadraticCurveTo(-36+s,-118,-50+s,-128);g.stroke();line('#6d7486',11,-49+s*.9,-126,-50+s,-128)}
  if(is('dog')){const a=Math.sin(T*(P.wave>.3||mv?14:7))*.35;g.save();g.translate(-22,-62);g.rotate(a);g.fillStyle=fur;g.beginPath();g.moveTo(2,8);g.quadraticCurveTo(-30,2,-34,-32);g.quadraticCurveTo(-14,-22,4,-8);g.fill();dot('#fff',-30,-26,5,8,-.3);g.restore()}
  if(is('dragon')){
    const s=Math.sin(T*2.6)*7,d=shade(fur,.78),fl=Math.sin(T*(P.k==='wind'&&P.mode==='job'?17:3))*(P.k==='wind'&&P.mode==='job'?.5:.1);
    g.fillStyle=fur;g.beginPath();g.moveTo(-10,-46);g.bezierCurveTo(-44,-30,-78,-40+s,-84,-74+s);g.bezierCurveTo(-66,-58+s,-40,-62,-12,-72);g.fill();shape('#f2b544',-84,-70+s,-98,-84+s,-78,-94+s);
    for(const[x,y]of[[-36,-56],[-54,-57],[-69,-64]])shape('#f2b544',x-5,y+s*(-x/90)+2,x-3,y-13+s*(-x/90),x+6,y+s*(-x/90));
    g.save();g.translate(-16,-96);g.rotate(-.25+fl);g.fillStyle=d;g.beginPath();g.moveTo(0,0);g.quadraticCurveTo(-22,-44,-62,-52);g.quadraticCurveTo(-58,-34,-64,-20);g.quadraticCurveTo(-46,-20,-44,-4);g.quadraticCurveTo(-28,-10,-2,16);g.fill();line(shade(fur,.62),3,-2,2,-60,-50);line(shade(fur,.62),2.4,-4,4,-62,-21);g.restore()}
  if(is('bunny'))dot('#fff',-26,-58,10);if(is('bear'))dot(fur,-25,-58,7);
  const arm=is('robot')?'#7f93a8':is('penguin')&&wd?fur:coat;
  limb(shade(arm,.78),13,-9,-98,h1[0],h1[1],P.wave>.3?31:26,1);dot(hand,h1[0],h1[1],8);

  /* body */
  if(float){g.fillStyle=coat;g.beginPath();g.moveTo(-30,-12);g.bezierCurveTo(-36,-80,-40,-168,3,-168);g.bezierCurveTo(44,-168,36,-80,32,-12);
    for(let i=0;i<4;i++){const x=32-i*15.5;g.quadraticCurveTo(x-4,-24+Math.sin(T*5+i)*4,x-7.7,-14);g.quadraticCurveTo(x-11,-3+Math.sin(T*5+i)*4,x-15.5,-12)}g.fill();
    g.fillStyle='rgba(120,140,200,.16)';g.beginPath();g.moveTo(-30,-12);g.bezierCurveTo(-36,-80,-40,-168,3,-168);g.bezierCurveTo(-26,-150,-20,-60,-16,-14);g.fill()}
  else if(is('robot')){box('#7f93a8',-7,-114,16,12,3);box(coat,-26,-108,52,62,10);box(shade(coat,.82),-26,-108,12,62,8);box('#24384d',-8,-98,28,22,5);
    for(let i=0;i<4;i++){const h=4+8*Math.abs(Math.sin(T*3+i*1.3));box(['#ff6b5e','#ffc61a','#4ade80','#38bdf8'][i],-4+i*6,-79-h,4,h,1)}dot('#ff6b5e',-1,-62,3.6);dot('#ffc61a',9,-62,3.6)}
  else if(w&&!is('santa')){const f=is('penguin')||is('bear')?5:0;if(is('penguin'))box(fur,-25,-60,52,46,20);g.fillStyle=coat;g.beginPath();g.moveTo(-16-f,-110);g.quadraticCurveTo(0,-116,17+f,-110);g.quadraticCurveTo(27+f,-70,30+f,-40);g.quadraticCurveTo(0,-31,-29-f,-40);g.quadraticCurveTo(-26-f,-72,-16-f,-110);g.fill();line(dark,2.5,5,-106,8,-37);[-90,-72,-54].forEach(y=>dot('#fff6d8',12,y,2.8));line(dark,3,-20,-62,-7,-60)}
  else if(is('penguin')){dot(fur,0,-64,31,50);dot('#fff',9,-60,21,43);if(sn){box(coat,-29,-100,58,44,16);[-88,-74].forEach(y=>line(dark,3,-25,y,25,y))}}
  else{const f=is('bear')||is('santa')?5:0;box(coat,-23-f,-112,45+f*2,66,17);
    if(is('santa')){box('#fff',-29,-53,56,10,5);box('#fff',3,-108,9,58,4);box('#24262c',-28,-74,55,10,2);box('#f0c23a',0,-77,16,16,3);box(shade('#f0c23a',.7),4,-73,8,8,1)}
    else if(sn){[-94,-78,-62].forEach(y=>line(dark,3,-20-f,y,19+f,y));line('#ffe9c9',2.5,6,-108,6,-49)}
    else if(is('bunny')){['#ffd86b','#8fe0b0','#ff9ec4'].forEach((c,i)=>{for(let x=-14;x<20;x+=11)dot(c,x+(i%2)*5,-94+i*16,3.6,4.8)})}
    else{line('#f4e3b8',6,-20-f,-88,19+f,-88);line('#ef8f3a',6,-21-f,-75,20+f,-75);line(dark,6,-17-f,-49,16+f,-49)}}

  /* hats and scarves for the job */
  const sou=(y=0,rx=36)=>{const c=is('bunny')?coat:'#ffc61a';g.fillStyle=c;g.beginPath();g.ellipse(1,hy-15+y,rx-9,21,0,Math.PI,0);g.fill();dot(shade(c,.86),0,hy-14+y,rx,7,-.06);dot(c,0,hy-16+y,rx-3,5.5,-.06)};
  const bobble=(y=0,ball=true)=>{const c=is('person')?'#2fa3a0':is('penguin')?'#3b82c4':is('robot')?'#ef6c1a':is('fox')?'#f0b232':is('ghost')?'#8a5cc4':'#c8453d',d=shade(c,.76);g.fillStyle=c;g.beginPath();g.arc(1,hy-7+y,29,Math.PI,0);g.fill();line(d,3,-12,hy-18+y,-7,hy-32+y);line(d,3,2,hy-18+y,2,hy-34+y);line(d,3,16,hy-18+y,11,hy-32+y);box('#f4ead2',-31,hy-15+y,64,13,6);if(ball)dot('#f4ead2',1,hy-40+y,10)};
  const scarf=()=>{const c=is('fox')?'#d63d3d':'#f0b232',f=Math.sin(T*5)*5;box(c,-22,-117,46,13,6);line(c,10,-16,-110,-30,-102+f*.4,-42,-98+f);line(shade(c,.84),2,-37,-103+f,-39,-94+f)};
  const hat=(y,rx)=>{if(w)sou(y,rx);if(sn){bobble(y);scarf()}};

  /* heads */
  if(is('person')){
    if(w){dot(dark,-3,hy,35,34);dot(coat,-1,hy-1,34,33)}
    if(wd){g.fillStyle=hair;for(let i=0;i<7;i++){g.beginPath();const a=2.7+i*.36,f=Math.sin(T*9+i)*3;g.ellipse(Math.cos(a)*27,hy+Math.sin(a)*25-2,15,9,a+f*.05,0,TAU);g.fill()}}
    dot(skin,3,hy,28,27);if(!w)dot(shade(skin,.93),-24,hy+3,6,7);
    blush('rgba(228,96,84,.5)');eyes();dot(shade(skin,.9),13,hy+6,4,3.2);smile();
    const brow=shade(hair,.7);line(brow,2.6,1,hy-11,8,hy-12.5);line(brow,2.6,16,hy-12.5,22,hy-11.5);
    if(w){g.strokeStyle=dark;g.lineWidth=4;g.beginPath();g.ellipse(3,hy,28,27,0,2.2,5.6);g.stroke();dot(shade(hair,.85),8,hy-21,14,6,.2);dot(coat,6,hy-27,25,7,.1)}
    if(sn){bobble(-4);scarf()}
    if(wd)[[-14,-22,-.5],[-1,-27,-.2],[12,-25,.2]].forEach(([x,y,a],i)=>dot(shade(hair,1.12),x,hy+y,14,8,a+Math.sin(T*10+i)*.12));
  }else if(is('fox')){
    const f=wd?Math.sin(T*9)*2:0;for(const[x,t]of[[-16,-8],[16,7]]){shape(fur,x-11,hy-12,x+t+f,hy-40,x+11,hy-15);shape('#4a2a1c',x+t*.85+f-2.6,hy-36,x+t+f,hy-41,x+t*.85+f+2.6,hy-36)}
    dot(fur,1,hy,30,26);g.fillStyle='#fff';g.beginPath();g.moveTo(-22,hy+8);g.quadraticCurveTo(2,hy-2,40,hy+7);g.quadraticCurveTo(22,hy+27,2,hy+26);g.quadraticCurveTo(-16,hy+24,-22,hy+8);g.fill();
    g.fillStyle=fur;g.beginPath();g.moveTo(4,hy-8);g.quadraticCurveTo(24,hy-8,40,hy+6);g.quadraticCurveTo(22,hy+7,6,hy+6);g.fill();
    dot('#2a1c14',39,hy+6,4.6,3.8);eyes(3,18,hy-3);curve('#4a2a1c',2.4,24,hy+9,8,.4,2);if(w||sn){hat(-5,33);for(const[x,t]of[[-17,-5],[17,4]])shape(fur,x-6,hy-32,x+t,hy-50,x+6,hy-33)}
  }else if(is('bear')){
    for(const x of[-21,23]){dot(fur,x,hy-22,11);dot('#c99a6c',x,hy-21,6)}
    dot(fur,1,hy,31,28);dot('#d9b184',13,hy+10,16,12);dot('#2a1c14',16,hy+4,6,4.4);eyes(1,20,hy-5);curve('#4a2a1c',2.4,14,hy+9,6.5,.35,2.7);hat(-7,35);
    if(w||sn)for(const x of[-27,29])dot(fur,x,hy-20,8);
  }else if(is('cat')){
    const st='#6d7486',ears=(y,k)=>{for(const[x,t]of[[-17,-6],[17,5]]){shape(fur,x-10,hy-13+y,x+t,hy-36*k+y,x+10,hy-17+y);shape('#f2a7b5',x-4,hy-19+y,x+t*.8,hy-31*k+y,x+4,hy-20+y)}};if(!w&&!sn)ears(0,1);
    dot(fur,1,hy,30,26);for(const x of[-5,3,11])line(st,3.4,x,hy-25,x+1,hy-16);line(st,3,-29,hy-2,-20,hy);line(st,3,-27,hy+7,-19,hy+6);
    dot('#eef0f5',13,hy+11,14,9.5);for(const x of[2,20]){dot('#c9e86a',x,hy-3,6,shut?.8:6.4);if(!shut){dot('#1d2318',x+.6,hy-3,2.5,5.4);dot('#fff',x+1.8,hy-5.4,1.4)}}look=[2,20,hy-3];
    shape('#ee8aa0',11,hy+5.5,17,hy+5.5,14,hy+8.5);curve('#5a4a50',2.2,10,hy+10,4.6,.2,2.7);curve('#5a4a50',2.2,18.5,hy+10,4.6,.4,2.9);
    for(const y of[7,12]){line('#dfe3ec',1.6,27,hy+y,45,hy+y*1.6-9);line('#dfe3ec',1.6,-2,hy+y,-20,hy+y*1.5-6)}
    hat(-6,34);if(w||sn)ears(-16,1);
  }else if(is('dragon')){
    const horn='#f7e7bf',sp='#f2b544',f=shade(fur,.86);
    if(!w&&!sn)for(const[x,y]of[[-28,-4],[-25,-18],[-14,-28]])shape(sp,x+4,hy+y-6,x-11,hy+y-9,x+2,hy+y+7);
    if(!w&&!sn)for(const[x,t]of[[-4,-9],[14,-4]]){g.fillStyle=horn;g.beginPath();g.moveTo(x-6,hy-20);g.quadraticCurveTo(x-6,hy-38,x+t-4,hy-46);g.quadraticCurveTo(x+7,hy-38,x+7,hy-21);g.fill()}
    dot(fur,0,hy,29,27);g.fillStyle=fur;g.beginPath();g.roundRect(4,hy-3,46,26,13);g.fill();g.fillStyle='#e9f3c6';g.beginPath();g.roundRect(8,hy+11,40,13,7);g.fill();
    dot(f,42,hy+2,7,5);dot('#22372a',43,hy+2,2.4,1.9);line('#2c4a35',2.4,16,hy+13,30,hy+15,44,hy+12);blush('rgba(255,150,120,.4)');
    for(const x of[1,19]){dot('#fff',x,hy-9,8,shut?1:8.6);if(!shut){dot('#22301f',x+2,hy-8,4,5.2);dot('#fff',x+3.4,hy-10.4,1.5)}else line('#2c4a35',2.4,x-7,hy-8,x+7,hy-8)}look=[1,19,hy-8];
    hat(-9,35);
    if(w||sn)for(const[x,t]of[[-12,-6],[15,5]]){g.fillStyle=horn;g.beginPath();g.moveTo(x-5,hy-33);g.quadraticCurveTo(x+t-4,hy-46,x+t,hy-52);g.quadraticCurveTo(x+8,hy-44,x+6,hy-34);g.fill()}
  }else if(is('dog')){
    const ed='#8a5230',sw=Math.sin(T*(mv?8:2.5))*(mv?.16:.05);
    dot(fur,1,hy,30,27);dot(ed,20,hy-5,10,11,.1);dot('#fff8ea',15,hy+10,19,13);dot('#2a1c14',24,hy+3,6.6,5);dot('#6d5a50',25,hy+1.5,2,1.2);eyes(2,20,hy-6);
    g.fillStyle='#ee7f8c';g.beginPath();g.roundRect(12,hy+14,10,13+Math.sin(T*6)*1.5,5);g.fill();curve('#4a2a1c',2.4,17,hy+8,9,.3,2.8);hat(-6,35);
    for(const[x,d]of[[-24,1],[27,-1]]){g.save();g.translate(x,hy-(w||sn?10:19));g.rotate(d*(.16+sw));dot(ed,0,18,9.5,21);g.restore()}
  }else if(is('penguin')){
    dot(fur,0,hy,30,29);dot('#fff',-1,hy+3,14,17);dot('#fff',19,hy+3,11,16);eyes(3,19,hy-2);
    g.fillStyle='#f5a22b';g.beginPath();g.moveTo(8,hy+4);g.quadraticCurveTo(26,hy,37,hy+9);g.quadraticCurveTo(22,hy+17,8,hy+12);g.fill();line('#c9741a',2,11,hy+9,32,hy+9);blush('rgba(255,140,120,.45)');
    if(wd)for(let i=0;i<3;i++)line(fur,4,-4+i*4,hy-27,-12+i*4+Math.sin(T*9+i)*3,hy-38+i*2);hat(-5,35);
  }else if(is('bunny')){
    const ear=(x,t,y)=>{g.save();g.translate(x,y);g.rotate(t+Math.sin(T*(wd?7:2.2)+x)*.09);dot(fur,0,-24,9.5,28);dot('#ffb3c9',1,-23,4.8,20);g.restore()};
    if(!w&&!sn){ear(-10,-.2,hy-16);ear(12,.14,hy-18)}
    dot(fur,2,hy,29,26);blush('rgba(255,150,175,.6)');eyes(4,20,hy-3);dot('#ff8fb0',14,hy+5,4,3);box('#fff',10,hy+13,8,8,2);line('#d9d2cc',1.2,14,hy+14,14,hy+20);curve('#9a6a70',2.2,9,hy+9,5,.2,2.4);curve('#9a6a70',2.2,19,hy+9,5,.7,2.9);
    for(const y of[4,9])line('#c9beb6',1.3,28,hy+y,40,hy+y-3+(y-4));
    if(w)sou(-3,35);if(sn){bobble(-6,false);scarf()}if(w||sn){ear(-10,-.2,hy-32);ear(12,.14,hy-33)}
  }else if(is('santa')){
    dot(skin,3,hy,27,26);eyes(5,19,hy-4);dot('#e8604f',13,hy+4,5.2,4.6);blush('rgba(228,96,84,.55)');
    g.fillStyle='#fff';g.beginPath();g.moveTo(-26,hy-2);g.quadraticCurveTo(-30,hy+34,6,hy+42+Math.sin(T*4)*1.5);g.quadraticCurveTo(38,hy+32,30,hy);g.quadraticCurveTo(24,hy+15,12,hy+13);g.quadraticCurveTo(-8,hy+16,-14,hy+2);g.closePath();g.fill();
    dot('#fff',5,hy+11,11,5,-.25);dot('#fff',21,hy+11,10,5,.25);curve('#b2473c',2.4,13,hy+14,6,.5,2.6);dot('#fff',2,hy-13,5,2.4,-.2);dot('#fff',19,hy-13,5,2.4,.2);
    const f=Math.sin(T*(wd?7:3))*(wd?6:2);g.fillStyle=coat;g.beginPath();g.moveTo(-28,hy-14);g.quadraticCurveTo(-16,hy-52,8,hy-48);g.quadraticCurveTo(28,hy-44,31,hy-14);g.fill();line(coat,13,2,hy-41,-18,hy-38,-36,hy-22+f);dot('#fff',-40,hy-18+f,8.5);box('#fff',-31,hy-21,65,13,6);
  }else if(is('robot')){
    const on=.5+.5*Math.sin(T*4),sway=Math.sin(T*(wd?9:2))*(wd?5:1.5),aerial=y=>{line('#7f93a8',4,1,y,1+sway,y-22);dot(`rgba(255,107,94,${.25+on*.3})`,1+sway,y-25,11);dot('#ff6b5e',1+sway,y-25,6)};
    if(!w&&!sn)aerial(hy-24);box('#7f93a8',-33,hy-9,8,20,3);box('#7f93a8',29,hy-9,8,20,3);box(coat,-28,hy-27,60,52,13);box('#1b2c3f',-17,hy-17,46,33,9);
    look=[-4,16,hy-4];for(const x of[-4,16]){dot('rgba(84,230,255,.25)',x,hy-4,8.5);if(shut)line('#54e6ff',3,x-5,hy-4,x+5,hy-4);else dot('#54e6ff',x,hy-4,4.8,5.6)}curve('#54e6ff',2.6,6,hy+3,8,.4,2.74);
    if(w){sou(-10,38);aerial(hy-42)}if(sn){bobble(-9,false);scarf();aerial(hy-44)}
  }else{
    look=[2,19,hy-3];for(const x of[2,19]){dot('#2b2f45',x,hy-3,4.8,shut?1:7);if(!shut)dot('#fff',x+1.4,hy-6,1.6)}dot('rgba(255,140,165,.55)',-7,hy+8,5.5,3.8);dot('rgba(255,140,165,.55)',28,hy+8,4,3.8);dot('#2b2f45',11,hy+11,4.2,wd?6:4.6);
    if(w)sou(-9,37);if(sn){bobble(-9);scarf()}
  }
  if(P.k==='sun'){const[a,b,y]=look;line('#15171c',3,a-6,y-2,a-24,y-4);for(const x of[a,b]){box('#15171c',x-8,y-6,15,12,5);line('rgba(255,255,255,.75)',1.8,x-4,y-1,x,y-4)}line('#15171c',3,a+4,y-3,b-4,y-3)}
  tool();
  limb(arm,14,8,-97,h2[0],h2[1],26,1);limb('rgba(0,0,0,.08)',14,8,-97,h2[0],h2[1],26,1);dot(hand,h2[0],h2[1],8.5);
  g.restore();
}
/* ---------- reacting to the home ----------
   Jobs started by something in Home Assistant. `to` is how far across they stop, `show` how long they stay. */
const ACT={bins:{to:.5,show:3.4},laundry:{to:.42,show:4},parcel:{to:.42,show:4},welcome:{to:.42},dance:{to:.45,show:7},sign:{to:.42,show:5},sparkler:{to:.4,show:9}};
const BIN={green:'#3f8f4a',brown:'#7a4e2c',blue:'#2f6db5',black:'#3a404b',grey:'#7b8490',red:'#c23b35',purple:'#7a4fb0',yellow:'#e0b32c'};
/* Hands and whatever is in them. */
function carry(g,P,T,d){
  const{line,dot,box,shape}=d,u=P.op||0;
  if(P.k==='bins')return[[lerp(14,-8,u),lerp(-86,-62,u)],[lerp(21,24,u),lerp(-90,-64,u)],()=>{}];
  if(P.k==='laundry')return[[18,-58],[60,-60],()=>{
    [['#e8453d',20,-82,13,9],['#ffd35a',38,-86,14,11],['#5aa9e6',56,-82,13,9],['#fff',30,-78,12,8],['#8fd19e',50,-77,13,8]].forEach(([c,x,y,a,b])=>dot(c,x,y,a,b,.2));line('#5aa9e6',8,66,-78,73,-66+Math.sin(P.ph*2)*3);
    g.fillStyle='#f3f6fa';g.beginPath();g.moveTo(6,-77);g.lineTo(72,-77);g.lineTo(65,-43);g.lineTo(13,-43);g.closePath();g.fill();for(const y of[-67,-56])for(let x=17;x<62;x+=11)box('#b9c6d6',x,y,6,5,2);box('#dce4ee',3,-80,72,7,3)}];
  if(P.k==='parcel')return[[20,-46],[58,-48],()=>{box('#c8955a',14,-98,56,54,3);g.fillStyle='#b17f46';g.fillRect(14,-98,56,6);box('#ead9b0',36,-98,12,54,0);box('#fff',52,-64,14,12,1);line('#8d8d8d',1.6,54,-60,63,-60);line('#8d8d8d',1.6,54,-56,60,-56)}];
  if(P.k==='sparkler'){const on=P.mode==='show'||P.mode==='wave'?1:0,x=lerp(44,52+Math.cos(T*4)*22,on),y=lerp(-110,-142+Math.sin(T*8)*13,on);return[[-16,-62],[x-14,y+22],()=>{line('#8d8d99',3,x-16,y+26,x,y);sparkle(g,x,y,T)}]}
  if(P.k==='dance'){const on=P.mode==='show'?1:0,a=T*8;return[[lerp(-14,-34+Math.cos(a)*8,on),lerp(-62,-122+Math.sin(a)*22,on)],[lerp(24,46-Math.cos(a)*8,on),lerp(-64,-122-Math.sin(a)*22,on)],()=>{}]}
  return[[32,-74],[37,-96],()=>{line('#9a6a3c',7,35,-58,35,-212);board(g,P.act&&P.act.text||'',35,-206)}];
}
/* The fizzing end of a sparkler. */
function sparkle(g,x,y,T){
  const q=g.createRadialGradient(x,y,0,x,y,46);q.addColorStop(0,'rgba(255,240,190,.75)');q.addColorStop(1,'rgba(255,200,90,0)');g.fillStyle=q;g.beginPath();g.arc(x,y,46,0,TAU);g.fill();g.lineWidth=2;g.lineCap='round';
  for(let i=0;i<16;i++){const k=Math.sin(i*91.7+Math.floor(T*14+i*.37)*37.1)*.5+.5,a=i/16*TAU+k,l=12+k*25;g.strokeStyle=i%3?'#ffe9a8':'#fff';g.beginPath();g.moveTo(x+Math.cos(a)*5,y+Math.sin(a)*5);g.lineTo(x+Math.cos(a)*l,y+Math.sin(a)*l);g.stroke()}
}
/* The snowman. m goes from 0, standing, to 1, a puddle with his hat on top. */
function snowman(g,m,T,a){
  const el=(c,x,y,q,z,t)=>{g.fillStyle=c;g.beginPath();g.ellipse(x,y,q,z,t||0,0,TAU);g.fill()},ln=(c,w,...q)=>{g.strokeStyle=c;g.lineWidth=w;g.beginPath();g.moveTo(q[0],q[1]);for(let i=2;i<q.length;i+=2)g.lineTo(q[i],q[i+1]);g.stroke()};
  const e=m*m*(3-2*m),k=1-e*.97,wide=1+e*.55,drip=m>0&&m<.95,ball=(y,q)=>{const z=q*k,c=-y*k;el('#dfeaf6',0,c,q*wide*(1-e*.25),z);el('#fff',-q*.07,c-z*.06,q*wide*.93*(1-e*.25),z*.92)};
  g.save();g.lineCap=g.lineJoin='round';if(m>0)el(`rgba(190,222,248,${.75*Math.min(1,m*2)})`,0,2,62+e*78,6+e*9);
  const arm=(x,y,t)=>{g.save();g.translate(x,-y*k);g.rotate(t*(1-e)+(x<0?-.5:.5)*e);g.globalAlpha*=1-Math.max(0,e-.7)*3.3;const d=x<0?-1:1;ln('#6b4a2c',5,0,0,d*52,-8);ln('#6b4a2c',3.5,d*36,-5,d*48,-24);ln('#6b4a2c',3.5,d*40,-6,d*54,6);g.restore()};
  ball(52,56);arm(-34,112,.35+Math.sin(T*1.6)*.05);arm(34,112,-.35-(a||0)*(.65+Math.sin(T*9)*.25));ball(122,41);
  for(const y of[106,122,138])el('#2b2f3a',6,-y*k+e*3,3.8,3.8*Math.max(.4,k));
  ball(178,31);
  if(e<.9){const y=-178*k;for(const x of[-5,15])el('#1f2430',x,y-7*k,3.7,Math.max(1.4,4.3*k));for(let i=0;i<5;i++)el('#1f2430',-5+i*5.2,y+(13-Math.abs(i-2)*1.7)*k,1.7,1.7)}
  g.save();g.translate(lerp(6,58,e),lerp(-177,-7,e));g.rotate(e*.2);g.fillStyle='#f08a2c';g.beginPath();g.moveTo(0,-5.5);g.lineTo(33,2);g.lineTo(0,5.5);g.fill();g.restore();
  const sy=lerp(-152,-9,e);g.save();g.translate(0,sy);g.fillStyle='#d8453a';g.beginPath();g.roundRect(-29-e*16,-6*Math.max(.5,k),58+e*32,13*Math.max(.55,k),6);g.fill();ln('#d8453a',11,-18,4,-28-e*18,lerp(32,6,e)+Math.sin(T*3)*2);g.restore();
  g.save();g.translate(lerp(3,-8,e),lerp(-203,-6,e));g.rotate(lerp(-.08,-.2,e));g.fillStyle='#262b38';g.beginPath();g.roundRect(-34,-5,68,9,4);g.fill();g.beginPath();g.roundRect(-22,-44,44,42,5);g.fill();g.fillStyle='#d8453a';g.fillRect(-22,-15,44,9);g.restore();
  if(drip)for(let i=0;i<4;i++){const t=(T*.8+i*.27)%1;el(`rgba(150,200,240,${.8*(1-t)})`,[-34,-12,20,38][i]*wide*.8,lerp(-110*k,0,t*t),3,4.6)}
  g.restore();
}
/* Splits words over at most three lines. */
function lines(text,most=20){const n=String(text).trim().length;if(n>most)most=Math.max(10,Math.min(most,Math.ceil(n/Math.ceil(n/most)*1.2)));const out=[''];for(const w of String(text).trim().split(/\s+/)){const l=out[out.length-1];if(l&&(l+' '+w).length>most&&out.length<3)out.push(w);else out[out.length-1]=l?l+' '+w:w}return out.map(l=>l.length>most+8?l.slice(0,most+6)+'…':l)}
/* A wooden sign, standing on y. */
function board(g,text,x,y){
  const ls=lines(text,18),f=26;g.save();g.font=`600 ${f}px system-ui,sans-serif`;const w=Math.max(110,...ls.map(l=>g.measureText(l).width))+40,h=ls.length*f*1.22+26;
  g.fillStyle='#8f5f34';g.beginPath();g.roundRect(x-w/2-4,y-h-4,w+8,h+8,12);g.fill();g.fillStyle='#fff4dc';g.beginPath();g.roundRect(x-w/2+3,y-h+3,w-6,h-6,8);g.fill();
  g.fillStyle='#3d2a1a';g.textAlign='center';g.textBaseline='middle';ls.forEach((l,i)=>g.fillText(l,x,y-h/2+(i-(ls.length-1)/2)*f*1.22+1));g.restore();
}
/* A speech bubble with its tail at (x,y), growing with k. */
function bubble(g,text,x,y,k,W){
  if(k<.03||!text)return;const ls=lines(text,22),f=32;g.save();g.font=`600 ${f}px system-ui,sans-serif`;const w=Math.max(...ls.map(l=>g.measureText(l).width))+52,h=ls.length*f*1.22+30,cx=clamp(x,w/2+16,Math.max(w/2+16,W-w/2-16));
  g.globalAlpha=Math.min(1,k*1.4);g.translate(x,y);g.scale(.6+.4*k,.6+.4*k);g.translate(-x,-y);
  g.fillStyle='#fff';g.shadowColor='rgba(10,20,40,.3)';g.shadowBlur=14;g.beginPath();g.roundRect(cx-w/2,y-h-20,w,h,24);g.moveTo(x+18,y-24);g.lineTo(x+2,y);g.lineTo(x-14,y-24);g.fill();g.shadowBlur=0;
  g.fillStyle='#22283a';g.textAlign='center';g.textBaseline='middle';ls.forEach((l,i)=>g.fillText(l,cx,y-20-h/2+(i-(ls.length-1)/2)*f*1.22+2));g.restore();
}
/* A wheelie bin standing on its wheel at x, leaning back by `tilt`. */
function wheelie(g,x,tilt,c,a){
  if(a<=0)return;g.save();g.globalAlpha=a;g.translate(x,F);g.scale(1.25,1.25);g.fillStyle='rgba(10,20,40,.2)';g.beginPath();g.ellipse(-20,1,34,5,0,0,TAU);g.fill();g.translate(0,-8);g.rotate(-.32*tilt);
  g.fillStyle=c;g.beginPath();g.moveTo(-50,-88);g.lineTo(8,-88);g.lineTo(3,4);g.lineTo(-43,4);g.closePath();g.fill();g.fillStyle=shade(c,.84);g.beginPath();g.moveTo(-50,-88);g.lineTo(-32,-88);g.lineTo(-29,4);g.lineTo(-43,4);g.fill();
  g.fillStyle=shade(c,.72);g.beginPath();g.roundRect(-58,-98,72,12,5);g.fill();g.beginPath();g.roundRect(-64,-94,12,7,3);g.fill();
  g.fillStyle='rgba(255,255,255,.85)';g.beginPath();g.roundRect(-22,-62,20,20,4);g.fill();g.fillStyle='#23272f';g.beginPath();g.arc(-34,-1,10,0,TAU);g.fill();g.fillStyle='#8c95a3';g.beginPath();g.arc(-34,-1,4,0,TAU);g.fill();g.restore();
}
/* Notes floating up around a dancer. Drawn rather than typed, as some tablets turn note characters into black pictures. */
function notes(g,x,T,a){
  g.save();g.lineCap=g.lineJoin='round';
  for(let i=0;i<5;i++){const t=(T*.42+i/5)%1,two=i%2;g.save();g.translate(x+(two?1:-1)*(62+i*13)+Math.sin(t*7+i)*14,F-100-t*230);g.rotate(Math.sin(t*6+i)*.18);g.globalAlpha=a*Math.sin(t*Math.PI);
    g.fillStyle=g.strokeStyle=['#ffd35a','#ff8fa3','#8fe3ff','#b6f09c','#fff'][i];g.lineWidth=4.5;for(const q of two?[-13,11]:[-4]){g.beginPath();g.ellipse(q,0,8.5,6.5,-.35,0,TAU);g.fill();g.beginPath();g.moveTo(q+7,-1);g.lineTo(q+7,-34);g.stroke()}
    g.beginPath();if(two){g.lineWidth=8;g.moveTo(-6,-33);g.lineTo(18,-33)}else{g.moveTo(3,-34);g.quadraticCurveTo(8,-22,15,-18)}g.stroke();g.restore()}
  g.restore();
}
/* The cat, curled up asleep with its back at y. */
function nap(g,x,y,T){
  const c=FUR.cat,d='#6d7486',b=Math.sin(T*1.7)*1.6,el=(f,a,e,q,z,t)=>{g.fillStyle=f;g.beginPath();g.ellipse(a,e,q,z,t||0,0,TAU);g.fill()},ln=(f,w,...q)=>{g.strokeStyle=f;g.lineWidth=w;g.beginPath();g.moveTo(q[0],q[1]);g.quadraticCurveTo(q[2],q[3],q[4],q[5]);g.stroke()};
  g.save();g.translate(x,y);g.scale(1.25,1.25);g.lineCap=g.lineJoin='round';el('rgba(10,20,40,.22)',0,1,60,5);
  el(c,-6,-25-b/2,52,26+b);for(const q of[-30,-16,-2])ln(d,4.5,q,-49-b,q-5,-40,q-3,-32);
  for(const q of[22,46]){g.fillStyle=c;g.beginPath();g.moveTo(q-9,-32);g.lineTo(q+(q<30?-5:5),-54);g.lineTo(q+9,-34);g.fill();g.fillStyle='#f2a7b5';g.beginPath();g.moveTo(q-4,-36);g.lineTo(q+(q<30?-4:4),-48);g.lineTo(q+4,-37);g.fill()}
  el(c,35,-20,25,20);el('#eef0f5',39,-11,12,7);for(const q of[25,44])ln('#3b3f4a',2.4,q-5,-21,q,-16,q+5,-21);el('#ee8aa0',38,-14,3,2.2);for(const q of[30,36,42])ln(d,3,q,-39,q+1,-36,q+1,-33);
  ln(c,12,-52,-16,-50,2,8,-6);ln(d,12,2,-6,5,-6,9,-6);g.fillStyle='#fff';
  for(let i=0;i<3;i++){const t=(T*.28+i/3)%1;g.globalAlpha=Math.sin(t*Math.PI)*.9;g.font=`700 ${15+t*16}px sans-serif`;g.fillText('z',58+t*30+Math.sin(t*6)*5,-38-t*62)}g.restore();
}
/* Deckchair and parasol, opening as `open` goes from 0 to 1. */
function beach(g,x,open){
  if(open<=.02)return;const line=(c,w,...q)=>{g.strokeStyle=c;g.lineWidth=w;g.beginPath();g.moveTo(q[0],q[1]);for(let i=2;i<q.length;i+=2)g.lineTo(q[i],q[i+1]);g.stroke()};
  g.save();g.translate(x,F);g.scale(1.25,1.25);g.lineCap='round';g.fillStyle='rgba(10,20,40,.2)';g.beginPath();g.ellipse(-4,2,66*open,6,0,0,TAU);g.fill();
  line('#e9e2d2',5,-92,0,-82,-214*open);g.save();g.translate(-82,-208*open);g.rotate(.13);g.scale(Math.max(.08,open),1);
  for(let i=0;i<6;i++){g.fillStyle=i%2?'#fff':'#e8453d';g.beginPath();g.moveTo(0,-30);g.quadraticCurveTo(-86+i*28.6,-26,-86+i*28.6,8);g.quadraticCurveTo(-72+i*28.6,-1,-57.4+i*28.6,8);g.quadraticCurveTo(-57.4+i*28.6,-26,0,-30);g.fill()}g.restore();
  g.scale(open,1);line('#a8713f',6,-78,-112,40,0);line('#a8713f',6,74,-34,-46,0);line('#8a5a30',6,-46,-62,-10,-62);
  g.lineCap='butt';for(const[c,d]of[['#fff',0],['#e8453d',9]]){g.strokeStyle=c;g.lineWidth=13;g.setLineDash(d?[10,10]:[]);g.beginPath();g.moveTo(-76,-110);g.quadraticCurveTo(-30,-10,8,-12);g.quadraticCurveTo(40,-14,72,-34);g.stroke()}g.restore();
}
/* One cleaner standing still, for pickers and pictures. The context needs room for about 260 x 260. */
const portrait=(g,who,job,o,T=1)=>cleaner(g,{who,k:job||'wind',x:80,ph:.6,moving:false,bx:210,by:F-235,a:job==='snow'?.95:.1,lean:0,wave:0,load:0,sit:job==='sun'?1:0,op:1,rub:1},T,o||{});

/* A small flock, each bird flapping for a while and then gliding. */
function flock(g,f){
  g.strokeStyle='rgba(24,32,54,.82)';g.lineCap=g.lineJoin='round';
  for(const b of f.birds){const c=(f.t+b.o)%3.4,up=c<2.3?Math.sin(c*b.v):.25,x=f.x-f.dir*b.x,y=f.y+b.y+Math.sin(f.t*.9+b.o)*9-up*3,w=b.s;
    g.lineWidth=w*.17;g.beginPath();g.moveTo(x-w,y-up*w*.62);g.quadraticCurveTo(x-w*.45,y-w*.34-up*w*.3,x,y);g.quadraticCurveTo(x+w*.45,y-w*.34-up*w*.3,x+w,y-up*w*.62);g.stroke();
    g.lineWidth=w*.24;g.beginPath();g.moveTo(x-f.dir*w*.2,y+1);g.lineTo(x+f.dir*w*.3,y);g.stroke()}
}
/* An aeroplane with a vapour trail by day, or just its lights at night. */
function plane(g,f,night){
  g.save();g.translate(f.x,f.y);g.scale(f.dir,1);g.rotate(-.05);g.lineCap=g.lineJoin='round';
  if(!night)for(const y of[-1,7]){const t=g.createLinearGradient(-70,0,-620,0);t.addColorStop(0,'rgba(255,255,255,0)');t.addColorStop(.06,'rgba(255,255,255,.6)');t.addColorStop(1,'rgba(255,255,255,0)');g.strokeStyle=t;g.lineWidth=5;g.beginPath();g.moveTo(-70,y);g.lineTo(-620,y);g.stroke()}
  const body=night?'#28304f':'#fbfcfe',under=night?'#1c2340':'#c3cfdd',trim=night?'#28304f':'#e8453d';
  const poly=(c,...q)=>{g.fillStyle=c;g.beginPath();g.moveTo(q[0],q[1]);for(let i=2;i<q.length;i+=2)g.lineTo(q[i],q[i+1]);g.closePath();g.fill()};
  poly(under,6,-4,-20,-26,-30,-26,-12,-4);poly(trim,-46,-6,-66,-34,-52,-34,-32,-7);
  g.fillStyle=body;g.beginPath();g.moveTo(-62,-7);g.lineTo(38,-10);g.quadraticCurveTo(62,-8,64,1);g.quadraticCurveTo(56,9,36,9);g.lineTo(-28,9);g.quadraticCurveTo(-52,5,-62,-7);g.fill();
  g.fillStyle=under;g.beginPath();g.moveTo(-40,3);g.lineTo(63,3);g.quadraticCurveTo(54,9,36,9);g.lineTo(-28,9);g.closePath();g.fill();
  g.fillStyle=night?'#ffe9a8':'#5a7ba5';for(let i=0;i<9;i++){g.beginPath();g.roundRect(-30+i*8,-4,4,4.5,1.5);g.fill()}g.beginPath();g.roundRect(48,-5,8,5,2);g.fill();
  poly(body,12,3,-26,32,-38,32,-14,3);poly(trim,-46,-2,-62,8,-70,8,-58,-3);
  if(night){const light=(c,x,y,a)=>{const l=g.createRadialGradient(x,y,0,x,y,15);l.addColorStop(0,c);l.addColorStop(1,'rgba(0,0,0,0)');g.globalAlpha=a;g.fillStyle=l;g.fillRect(x-15,y-15,30,30);g.globalAlpha=1};
    light('#ff5a4d',-32,32,.25+.75*Math.max(0,Math.sin(f.t*4)));light('#fff',-62,-34,.25+.75*Math.max(0,Math.sin(f.t*4+2)));light('#7dffa0',62,0,.8)}
  g.restore();
}
/* A striped hot air balloon with two passengers. */
function balloon(g,f){
  g.save();g.translate(f.x,f.y+Math.sin(f.t*.7)*11);g.rotate(Math.sin(f.t*.5)*.035);g.scale(1.2,1.2);g.lineCap=g.lineJoin='round';
  const skin=(c,k)=>{g.fillStyle=c;g.beginPath();g.moveTo(-62*k,-14);g.bezierCurveTo(-62*k,-96,62*k,-96,62*k,-14);g.bezierCurveTo(62*k,24,24*k,44,15*k,66);g.lineTo(-15*k,66);g.bezierCurveTo(-24*k,44,-62*k,24,-62*k,-14);g.fill()};
  g.strokeStyle='#6b4a2c';g.lineWidth=1.8;for(const x of[-12,-5,5,12]){g.beginPath();g.moveTo(x,64);g.lineTo(x*.95,92);g.stroke()}
  g.fillStyle='#ffb52e';g.beginPath();g.ellipse(0,74,3.4,6+Math.sin(f.t*5)*1.5,0,0,TAU);g.fill();
  skin('#e8453d',1);skin('#ffd35a',.8);skin('#2fa3a0',.56);skin('#fff3dc',.28);
  g.fillStyle='rgba(20,20,60,.12)';g.beginPath();g.moveTo(62,-14);g.bezierCurveTo(62,24,24,44,15,66);g.lineTo(2,66);g.bezierCurveTo(30,30,42,-40,22,-70);g.bezierCurveTo(48,-62,62,-42,62,-14);g.fill();
  for(const[x,c]of[[-5,'#5a3a22'],[6,'#d98032']]){g.fillStyle='#f7c9a0';g.beginPath();g.arc(x,88,4.6,0,TAU);g.fill();g.fillStyle=c;g.beginPath();g.arc(x,87,4.8,Math.PI,0);g.fill()}
  g.fillStyle='#a8713f';g.beginPath();g.roundRect(-14,92,28,20,4);g.fill();g.fillStyle='#8a5a30';g.fillRect(-14,98,28,2.5);g.fillRect(-14,104,28,2.5);g.fillStyle='#c98d55';g.beginPath();g.roundRect(-16,90,32,5,2.5);g.fill();
  g.restore();
}
/* An owl: a few slow beats, then a long glide. */
function owl(g,f){
  const c=f.t%4.2,up=c<1.9?Math.sin(c*TAU/.95):.12+Math.sin(f.t*2)*.05;
  g.save();g.translate(f.x,f.y+Math.sin(f.t*.8)*16-up*4);g.scale(f.dir*1.45,1.45);g.lineCap=g.lineJoin='round';
  const wing=(c1,c2,x,k)=>{g.save();g.translate(x,-3);g.scale(1,k);g.fillStyle=c1;g.beginPath();g.moveTo(9,0);g.quadraticCurveTo(4,-34,-14,-56);g.quadraticCurveTo(-24,-50,-23,-42);g.quadraticCurveTo(-31,-38,-27,-30);g.quadraticCurveTo(-33,-24,-26,-17);g.quadraticCurveTo(-26,-5,-14,1);g.closePath();g.fill();g.strokeStyle=c2;g.lineWidth=2.4;for(const[a,b]of[[-20,-41],[-23,-29],[-22,-17]]){g.beginPath();g.moveTo(-5,b*.32);g.lineTo(a,b);g.stroke()}g.restore()};
  const k=Math.abs(up)<.14?.14*(up<0?-1:1):up;
  wing('#6f5138','#5a402b',5,k);
  g.fillStyle='#8a6848';g.beginPath();g.moveTo(-18,-4);g.lineTo(-40,-1);g.lineTo(-38,7);g.lineTo(-16,8);g.fill();
  g.fillStyle='#a37d58';g.beginPath();g.ellipse(-2,1,23,11.5,-.05,0,TAU);g.fill();g.fillStyle='#d9bd95';g.beginPath();g.ellipse(2,5,16,7,-.05,0,TAU);g.fill();
  g.fillStyle='#a37d58';g.beginPath();g.arc(23,-4,12.5,0,TAU);g.fill();g.beginPath();g.moveTo(14,-12);g.lineTo(15,-22);g.lineTo(22,-15);g.lineTo(29,-21);g.lineTo(32,-11);g.fill();
  for(const x of[19.5,30]){g.fillStyle='#f1dfc0';g.beginPath();g.arc(x,-4,5.8,0,TAU);g.fill();g.fillStyle='#ffc93c';g.beginPath();g.arc(x+.4,-4,4,0,TAU);g.fill();g.fillStyle='#1c1420';g.beginPath();g.arc(x+.9,-4,2.2,0,TAU);g.fill()}
  g.fillStyle='#e8a23a';g.beginPath();g.moveTo(23.5,-2);g.lineTo(27.5,-2);g.lineTo(25.8,4);g.fill();
  wing('#8a6848','#6f5138',-3,k);g.restore();
}
/* Bats on quick, wandering wings. */
function bats(g,f){
  for(const b of f.birds){const u=Math.sin((f.t+b.o)*b.v*1.5),x=f.x-f.dir*b.x+Math.sin(f.t*1.9+b.o*3)*22,y=f.y+b.y+Math.sin(f.t*2.7+b.o*5)*26,w=b.s*2.1;
    g.save();g.translate(x,y);g.rotate(Math.sin(f.t*2+b.o)*.16);g.fillStyle='#8079bd';
    for(const d of[-1,1]){g.beginPath();g.moveTo(0,-w*.12);g.quadraticCurveTo(d*w*.5,-w*(.3+.55*u),d*w,-w*.5*u);g.quadraticCurveTo(d*w*.82,w*(.12-.3*u),d*w*.66,w*(.2-.24*u));g.quadraticCurveTo(d*w*.5,w*(.05-.16*u),d*w*.34,w*(.27-.1*u));g.quadraticCurveTo(d*w*.2,w*.14,0,w*.3);g.fill()}
    g.fillStyle='#5f588f';g.beginPath();g.ellipse(0,0,w*.15,w*.27,0,0,TAU);g.fill();g.beginPath();g.moveTo(-w*.14,-w*.15);g.lineTo(-w*.12,-w*.42);g.lineTo(0,-w*.25);g.lineTo(w*.12,-w*.42);g.lineTo(w*.14,-w*.15);g.fill();g.restore()}
}
/* A sleigh and three reindeer, leaving a trail of sparkles. */
function sleigh(g,f){
  g.save();g.translate(f.x,f.y+Math.sin(f.t*.9)*22);g.scale(f.dir*1.12,1.12);g.rotate(-.06+Math.cos(f.t*.9)*-.05);g.lineCap=g.lineJoin='round';
  for(let i=0;i<26;i++){const a=(f.t*.7+i*.381)%1,x=-268-a*300,y=16+Math.sin(i*2.4)*22+a*34,k=(1-a)*(3+i%3*1.6);g.fillStyle=`rgba(255,${220+i%2*24},${i%3?150:230},${(1-a)*.95})`;g.beginPath();for(let j=0;j<8;j++){const t=j*Math.PI/4,q=j%2?k*.32:k*1.5;g.lineTo(x+Math.sin(t)*q,y-Math.cos(t)*q)}g.fill()}
  const ln=(c,w,...q)=>{g.strokeStyle=c;g.lineWidth=w;g.beginPath();g.moveTo(q[0],q[1]);for(let i=2;i<q.length;i+=2)g.lineTo(q[i],q[i+1]);g.stroke()};
  const el=(c,x,y,a,b,t)=>{g.fillStyle=c;g.beginPath();g.ellipse(x,y,a,b,t||0,0,TAU);g.fill()};
  ln('#e8c060',1.8,-14,-9,-206,-6);
  for(let i=0;i<3;i++){const x=-i*64,p=f.t*9+i*1.3,h=Math.sin(p)*3;g.save();g.translate(x,h);
    for(const[a,q,c]of[[-17,.5,'#8d6843'],[11,2.1,'#8d6843'],[-14,0,'#b98a5e'],[14,1.6,'#b98a5e']]){const w=Math.sin(p+q)*11;ln(c,4,a,5,a+w*.55,15,a+w,24)}
    el('#c89a6c',0,0,21,9.5,-.05);el('#fff1dc',-21,-4,4,3);ln('#c89a6c',9,15,-3,25,-18);el('#c89a6c',31,-21,9,5.6,.28);el('#4a3322',39,-18.5,2.4,2.2);el('#24180f',31.5,-23,1.4,1.7);ln('#c89a6c',3.5,23,-24,18,-27);
    ln('#ead2ac',2.4,26,-25,20,-37,23,-45);ln('#ead2ac',2.2,21.5,-34,13,-39);ln('#ead2ac',2.4,28,-26,30,-38,36,-44);ln('#ead2ac',2.2,30,-36,38,-36);ln('#d8352a',4,17,-9,22,-6);el('#ffd23f',20.5,-4,2.4,2.4);g.restore()}
  el('#8a5a34',-248,-24,21,20);ln('#6f4527',3,-256,-42,-242,-42);
  g.fillStyle='#d8352a';g.beginPath();g.moveTo(-272,-26);g.quadraticCurveTo(-276,12,-250,12);g.lineTo(-206,12);g.quadraticCurveTo(-186,10,-184,-14);g.quadraticCurveTo(-196,-2,-210,-6);g.lineTo(-250,-6);g.quadraticCurveTo(-264,-10,-272,-26);g.fill();ln('#ffd98a',3,-271,-25,-263,-10,-250,-6,-210,-6);
  ln('#ffd98a',3.6,-272,26,-196,26);g.beginPath();g.arc(-196,14,12,Math.PI/2,-.5,true);g.stroke();for(const x of[-256,-214])ln('#ffd98a',3,x,12,x,26);
  el('#c62d28',-218,-16,14,15);el('#fff',-215,-29,9.5,9);el('#f7c9a0',-213,-35,7,6.5);g.fillStyle='#d8352a';g.beginPath();g.moveTo(-222,-39);g.quadraticCurveTo(-219,-53,-232,-50);g.quadraticCurveTo(-213,-60,-205,-39);g.fill();ln('#fff',4.5,-222,-39,-205,-39);el('#fff',-233,-49,3.6,3.6);ln('#c62d28',6,-214,-19,-202,-12);el('#2f7d4f',-200,-11,3.8,3.8);
  g.restore();
}
/* The jagged line of one bolt, with a few forks: a list of paths. */
function jag(x,y,to){
  const main=[[x,y]],all=[main];while(y<to){y+=rnd(26,52);x+=rnd(-38,38);main.push([x,y]);
    if(Math.random()<.24&&y<to-90){let a=x,b=y;const d=Math.random()<.5?-1:1,fork=[[a,b]];for(let i=rnd(2,5)|0;i>0;i--){a+=d*rnd(14,44);b+=rnd(18,40);fork.push([a,b])}all.push(fork)}}
  return all;
}
/* One running scene. Options:
     cleaner   show someone to tidy up (true)
     character who comes: a name from NAMES, or 'random' ('person')
     random_from  names 'random' picks from (the everyday ones)
     seasonal  let Santa, the Easter Bunny and the ghost take turns in season (true)
     skin, hair, raincoat, winter_coat, jumper   colours for the little person
     visits    [min, max] minutes between visits ([5, 10])
     intensity amount of weather, 0.3 to 2 (1)
     wind      wind speed that brings leaves, in the weather entity's own unit (20 mph)
     dry       let someone drop by when there is nothing to clean (true)
     flyovers  birds, aeroplanes, rainbows and other things in the sky (true)
     lightning bolts and a soft glow in thunderstorms (true)
     snowman   let him stand about while it snows, and melt afterwards (true)
     fireworks evenings to have them: names from PARTIES or dates as 'MM-DD'
     demo      false, 'cycle', or a fixed 'rain' | 'pour' | 'storm' | 'snow' | 'blizzard' | 'sleet' | 'fog' | 'wind' | 'rainbow' | 'sun' | 'polish' | 'stars' | 'thaw' | 'fireworks'
     reactions the news to bring from home, as in the card's settings. Needs home() called as things change
     onshow    called with the name of each demo scene as it starts
     fps       show the measured speed (false) */
function create(options){
const o=Object.assign({cleaner:true,dry:true,character:'person',random_from:EVERYDAY,seasonal:true,visits:[5,10],intensity:1,wind:null,flyovers:true,lightning:true,snowman:true,fireworks:['new_year','bonfire_night'],demo:false,fps:false,reactions:[]},options),DEMO=!!o.demo;
/* Someone turns up soon after the scene opens, because it may not stay open for long. */
const soon=()=>DEMO?o.snowman&&/^(snow|blizzard|thaw)$/.test(o.demo)?11:6:Math.min(rnd(15,30),o.visits[0]*60);
const later=()=>DEMO?14:rnd(o.visits[0],o.visits[1])*60;
const still=!!(window.matchMedia&&matchMedia('(prefers-reduced-motion:reduce)').matches);
let W=1280,scene='none',gust=false,mph=0,T=0,since=0,calm=0,next=soon(),due=0,turn=Math.random()*2|0,level=0,host=null,raf=0,last=0,slow=0,fps=0,demoI=-1,demoT=99,seen=true,sky='',night=false,task='',wait=0,shine=[],meteor=null,storm=false,bolt=null,nextBolt=3,fly=null,flown=Math.random()*20|0,shown='',bowTimer=0,dueFly=0,nextFly=DEMO?1.5:rnd(4,10),dusky=false,acts=[],rota=2*(Math.random()*3|0),house=null,before=null,began,man=null,manT=DEMO?2.5:rnd(8,14),rockets=[],bursts=[],showT=0,dueShow=0,nextRocket=0;
const back=cv(8,8),front=cv(8,8),B=back.getContext('2d'),C=front.getContext('2d'),mist=cv(320,200),M=mist.getContext('2d');
back.style.cssText=front.style.cssText='position:absolute;inset:0;width:100%;height:100%;pointer-events:none';
const bow=cv(8,8);bow.style.cssText='position:absolute;inset:0;width:100%;height:100%;pointer-events:none;opacity:0;transition:opacity 5s';
/* Fireworks need a dark, dry evening. */
const party_=()=>still||!o.fireworks.length||!night||scene!=='none'||gust?0:DEMO?+(shown==='fireworks'):sky?party(new Date(),o.fireworks):0;
const wet=()=>scene==='rain'||scene==='pour',sleet=()=>scene==='sleet',snowy=()=>scene==='snow'||sleet(),windy=()=>gust&&!snowy(),blizzard=()=>scene==='snow'&&gust,
  /* Birds keep to calm daylight; aeroplanes go up in any dry weather they can be seen in. */
  open=()=>o.flyovers&&!still&&scene==='none'&&!party_()&&(DEMO?!!task:!!sky&&!/exceptional/.test(sky)),amount=()=>LEVELS[level][1]*o.intensity;

/* ---------- weather state ---------- */
let streaks=[],drops=[],flakes=[],snowH=[],snowT=[],air=[],ground=[],bits=[],puffs=[],N=129;
const DX=10;
const newDrop=()=>({x:rnd(0,W),y:rnd(-10,H),r:Math.random()<.2?rnd(8,12):rnd(3.5,6.6),v:0,go:rnd(.2,3),l:0,w:rnd(0,9)});
const newStreak=()=>({x:rnd(-50,W+80),y:rnd(-100,H),v:rnd(900,1300)*(scene==='pour'?1.25:1),l:rnd(30,60)});
const newFlake=()=>({x:rnd(-60,W),y:rnd(-20,H),r:rnd(1.6,5),v:rnd(60,150),w:rnd(0,9)});
const newLeaf=x=>({x:x??rnd(-500,-30),y:rnd(-80,560),v:rnd(150,300),f:rnd(22,70),a:rnd(0,TAU),s:rnd(-2.5,2.5),w:rnd(0,9),z:rnd(.55,1.05),k:Math.random()*5|0});
const top=(a,n,f)=>{n=Math.round(n);while(a.length<n)a.push(f());a.length=Math.min(a.length,n)};
function counts(){top(streaks,(scene==='pour'?140:wet()?70:sleet()?35:0)*amount(),newStreak);top(flakes,(blizzard()?420:scene==='snow'?150:sleet()?70:0)*amount(),newFlake)}
function reset(){
  if(P.on&&P.act&&P.mode!=='exit')acts.unshift(P.act); /* the weather changed halfway: start again after */
  drops=[];streaks=[];flakes=[];air=[];ground=[];bits=[];puffs=[];shine=[];meteor=fly=bolt=null;nextBolt=rnd(2,4);P.on=false;P.stop=0;calm=0;since=0;
  const deep=sleet()?.5:1;
  snowT=Array.from({length:N},(_,i)=>deep*(78+26*Math.sin(i*.075+1)+12*Math.sin(i*.19)+5*Math.sin(i*.43)));snowH=snowT.map(t=>t*(DEMO?.8:.2));
  M.globalCompositeOperation='source-over';M.clearRect(0,0,mist.width,mist.height);
  if(wet()){M.fillStyle='#e1ebf5';M.fillRect(0,0,mist.width,mist.height);for(let i=0;i<60*amount();i++)drops.push(newDrop())}
  if(windy()){for(let i=0;i<12;i++)air.push(newLeaf(rnd(-300,W)));for(let i=0;i<(DEMO?50:15);i++)ground.push({x:rnd(10,W-10),y:F-rnd(-4,26)*Math.random(),a:rnd(0,TAU),z:rnd(.6,1),k:Math.random()*5|0})}
  counts();
}

/* ---------- the cleaner ---------- */
const P={on:false,who:'person',k:'',x:0,ph:0,t:0,mode:'',bx:0,by:0,py:0,a:1,lean:0,wave:0,load:0,sit:0,op:0,rub:0,hop:0,jump:0,hail:0,up:0,say:0,act:null,wear:''};
/* The job for a dry spell. */
const spare=()=>task||(night?party_()?'sparkler':(/clear|partly/.test(sky)?'stars':'polish'):sky==='sunny'?(turn%3===2?'polish':'sun'):sky==='partlycloudy'&&turn%2?'sun':'polish');
let was='';
function pick(jobs){
  const g=o.seasonal&&!DEMO&&guest(new Date()),n=jobs>1?turn+(turn>>1):turn;if(g&&n%2===0)return g; /* with two jobs on, the guest gets a go at both */
  if(o.character!=='random')return o.character;
  const all=(o.random_from&&o.random_from.length?o.random_from:EVERYDAY).filter(n=>NAMES[n]),fresh=all.filter(n=>n!==was);return(fresh.length?fresh:all)[Math.random()*(fresh.length||all.length)|0]||'person';
}
const fresh=(who,k,more)=>Object.assign(P,{on:true,who:was=who,k,x:-150,t:0,mode:'job',bx:0,by:300,py:300,a:.95,lean:0,wave:0,load:0,sit:0,op:0,rub:0,hop:0,jump:0,hail:0,stop:0,up:0,say:0,act:null,wear:''},more);
function send(){due=0;if(!o.cleaner||P.on)return;
  let a=still?null:acts.shift();if(!a&&!still){const c=chores(o.reactions,house);if(party_()===2)c.push({do:'sign',text:'Happy New Year!'});if(c.length&&rota++%2===0)a=c[(rota>>1)%c.length]}
  if(a){fresh(pick(1),a.do,{act:a,wear:wet()?'wet':snowy()?'snow':''});return}
  const jobs=[wet()&&'wet',snowy()&&'snow',scene==='fog'&&'fog',windy()&&'wind'].filter(Boolean);let choices=jobs.length;if(!jobs.length&&o.dry&&(sky||task)){jobs.push(spare());choices=2}if(!jobs.length)return;const who=pick(choices),k=jobs[turn%jobs.length];fresh(who,who==='cat'&&k==='polish'?'nap':k,k==='sparkler'?{act:{do:k,text:''}}:null)}
function stepP(dt){
  if(!P.on)return;P.t+=dt;let sp=0;const job=P.mode==='job';
  if(ACT[P.k])sp=react(dt);
  else if(DRY.includes(P.k)||P.k==='fog'||P.k==='nap')sp=relax(dt);
  else if(job){
    if(P.k==='wet'){sp=92;P.py=P.by;const c=(P.t%3.2)/3.2,e=(1-Math.cos(c*TAU))/2;P.by=lerp(30,785,e);P.bx=P.x+150;wipe()}
    if(P.k==='snow'&&P.who==='dog'){sp=150;P.lean=lerp(P.lean,.36,dt*6);if(Math.random()<dt*34)bits.push({x:P.x+20,y:F-34,vx:-rnd(140,430),vy:-rnd(260,560),r:rnd(4,11),l:3});dig()}
    else if(P.k==='snow'&&P.who==='dragon'){sp=108;P.lean=lerp(P.lean,.06,dt*6);dig()}
    else if(P.k==='snow'){const c=(P.t%1.25)/1.25,into=blizzard()?.17:0;
      if(c<.5){sp=into?160:190;P.a=lerp(P.a,.95,dt*12);P.lean=lerp(P.lean,.16+into,dt*8);P.load=Math.min(1,P.load+dt*2.5)}
      else if(c<.75){P.a=lerp(P.a,-.95,dt*13);P.lean=lerp(P.lean,-.12+into,dt*9);if(P.load&&P.a<-.35){P.load=0;for(let i=0;i<30;i++)bits.push({x:P.x+115,y:F-210+rnd(-18,18),vx:rnd(120,520),vy:rnd(-520,-190),r:rnd(4,12),l:3})}}
      else P.a=lerp(P.a,.95,dt*10);
      dig()}
    if(P.k==='wind'&&P.who==='dog'){sp=215;P.lean=lerp(P.lean,.2,dt*5);blow(dt)}
    else if(P.k==='wind'){sp=88;P.a=.18+.2*Math.sin(P.t*3);blow(dt)}
    if(P.x>W-170){P.mode='wave';P.t=0}
  }else if(P.mode==='wave'){
    P.lean=lerp(P.lean,0,dt*6);P.wave=lerp(P.wave,1,dt*7);P.by=lerp(P.by,F-300,dt*4);P.bx=P.x+80;P.a=lerp(P.a,P.k==='snow'?1.25:.7,dt*6);
    if(P.t>2.4)P.mode='exit';
  }else{P.wave=lerp(P.wave,0,dt*6);sp=135;P.bx=P.x+80;if(P.k==='snow'){P.a=lerp(P.a,.95,dt*8);dig()}if(P.k==='wind')blow(dt);
    if(P.x>W+150){P.on=false;calm=2.5;next=later();turn++}}
  /* Thunder makes them jump, and they stop to wave at a passing plane, balloon or sleigh. */
  if(P.jump>0){P.jump=Math.max(0,P.jump-dt);P.hop=Math.sin(Math.PI*P.jump/.5)*46}else P.hop=0;
  if(P.mode!=='wave'&&P.mode!=='exit'&&!P.sit&&!wet()&&!snowy()){if(P.hail>0){P.hail-=dt;P.wave=lerp(P.wave,1,dt*8);sp=0}else P.wave=lerp(P.wave,0,dt*7)}
  P.moving=sp>0;P.x+=sp*dt;P.ph+=sp*dt/21;
}
/* Something at home: walk on with it, show it, wave, walk off. */
function react(dt){
  const a=ACT[P.k],go=m=>{P.mode=m;P.t=0},to=(k,v,f)=>{P[k]=lerp(P[k],v,dt*f)};
  if(P.mode==='job'){if(P.x>=W*a.to){go(a.show?'show':'wave');P.bx=P.x+92}return P.k==='bins'?96:118}
  if(P.mode==='show'){to('op',1,7);to('say',1,8);if(P.k==='dance'){P.hop=0;P.lean=Math.sin(P.t*8)*.13;P.ph+=dt*8}if(P.t>a.show)go('wave');return 0}
  if(P.mode==='wave'){to('wave',1,7);to('lean',0,6);if(P.k!=='dance')to('say',1,8);if(P.t>(a.show?2:5.5))go('exit');return 0}
  to('wave',0,6);to('say',0,7);if(P.x>W+190){P.on=false;P.act=null;calm=0;next=later();turn++}return 138;
}
/* Where a cat can lie: the top of a panel, or the floor. */
function perch(){
  const a=host&&host.querySelectorAll('.cards:not([hidden])>*,[data-perch]');if(!a||!a.length)return{x:W*.5,up:0};
  const h=host.getBoundingClientRect(),q=H/h.height,c=a[a.length>>1].getBoundingClientRect();return c.height?{x:(c.left+c.width/2-h.left)*q,up:Math.max(0,F-(c.top-h.top)*q)}:{x:W*.5,up:0};
}
/* Dry days: walk on, do the job, wave, walk off. Gives the walking speed. */
function relax(dt){
  const go=m=>{P.mode=m;P.t=0},to=(k,v,f)=>{P[k]=lerp(P[k],v,dt*f)};let sp=0;
  if(P.k==='fog'){
    if(P.mode==='job'){sp=74;if(P.x>=W*[.3,.66][P.stop||0])go('peer')}
    else if(P.mode==='peer'){to('op',1,4);if(P.t>3.6){P.stop=(P.stop||0)+1;go(P.stop>1?'wave':'job')}}
    else if(P.mode==='wave'){to('wave',1,7);to('op',.4,4);if(P.t>2)go('exit')}
    else{to('wave',0,6);sp=100;if(P.x>W+190){P.on=false;P.stop=0;next=later();turn++}}
    if(P.mode==='job'||P.mode==='exit')to('op',0,4);return sp}
  if(P.k==='nap'){const q=P.spot=P.mode==='job'?perch():P.spot,j=Math.min(1,P.t/.6);
    if(P.mode==='job'){sp=112;if(P.x>=q.x-10)go(q.up?'leap':'curl')}
    else if(P.mode==='leap'){P.up=q.up*j+Math.sin(j*Math.PI)*70;if(j>=1)go('curl')}
    else if(P.mode==='curl'){P.up=q.up;if(P.t>11)go(q.up?'down':'wave')}
    else if(P.mode==='down'){P.up=q.up*(1-j)+Math.sin(j*Math.PI)*50;if(j>=1){P.up=0;go('wave')}}
    else if(P.mode==='wave'){to('wave',1,7);if(P.t>2)go('exit')}
    else{to('wave',0,6);sp=140;if(P.x>W+150){P.on=false;next=later();turn++}}
    return sp}
  if(P.mode==='job'){sp=120;
    if(P.k==='polish'){const next=[.2,.5,.78][P.stop||0]*W;if(P.x>=next)go('rub')}
    else if(P.x>=W*(P.k==='sun'?.5:.34))go('open')}
  else if(P.mode==='rub'){to('rub',1,8);if(Math.random()<dt*7)shine.push({x:P.x+66+rnd(-34,40),y:F-150+rnd(-34,34),l:1.1,s:rnd(7,17)});
    if(P.t>3){P.stop=(P.stop||0)+1;go(P.stop>2?'wave':'job')}}
  else if(P.mode==='open'){P.op=Math.min(1,P.op+dt*1.4);if(P.t>1)go('rest')}
  else if(P.mode==='rest'){if(P.k==='sun')to('sit',1,5);else if(P.t>2.6&&!meteor&&P.t<2.8)meteor={x:W*.42,y:H*.1,l:1.2};if(P.t>(P.k==='sun'?9:6.5))go('rise')}
  else if(P.mode==='rise'){to('sit',0,7);if(P.t>.7){P.sit=0;go('fold')}}
  else if(P.mode==='fold'){P.op=Math.max(0,P.op-dt*1.6);if(P.t>.8){P.op=0;go('wave')}}
  else if(P.mode==='wave'){to('wave',1,7);to('rub',0,8);if(P.t>2)go('exit')}
  else{to('wave',0,6);to('rub',0,8);sp=140;if(P.x>W+150){P.on=false;P.stop=0;next=later();turn++}}
  if(P.mode==='job')to('rub',0,8);return sp;
}
function wipe(){
  const a=Math.min(P.py,P.by)-22,b=Math.max(P.py,P.by)+22;
  drops=drops.filter(d=>!(Math.abs(d.x-P.bx)<122&&d.y>a&&d.y<b));
  M.globalCompositeOperation='destination-out';M.fillStyle='#000';M.fillRect((P.bx-120)/4,a/4,60,(b-a)/4);M.globalCompositeOperation='source-over';
  if(P.by>P.py&&Math.random()<.5)bits.push({x:P.bx+rnd(-115,115),y:P.by+10,vx:0,vy:60,r:rnd(2,4),l:.7,water:1});
}
function dig(){const e=P.x+(P.who==='dragon'?190:105);for(let i=0;i<N;i++)if(i*DX<e)snowH[i]=Math.min(snowH[i],2+Math.sin(i)*1)}
function blow(dt){
  const nx=P.x+110,ny=F-85;
  if(P.who!=='dog'&&Math.random()<dt*26)puffs.push({x:nx,y:ny+rnd(-8,8),vx:rnd(650,950),vy:rnd(-90,60),l:.45});
  const kick=l=>{l.b=1;l.vx=rnd(520,950);l.vy=rnd(-420,-60);l.s=rnd(-12,12);l.f=0;l.w=0};
  ground=ground.filter(l=>{if(l.x>P.x-60&&l.x<nx+190&&Math.random()<dt*9||l.x<P.x-60){kick(l);air.push(l);return false}return true});
  air.forEach(l=>{if(!l.b&&l.x<nx+330&&l.x>-20&&Math.random()<dt*4)kick(l)});
}

/* ---------- the snowman ----------
   He hops in once it has snowed for a few seconds, adds to the drifts and then stays until it stops. */
const melting=()=>!DEMO&&o.snowman&&!still&&MAN.up&&!snowy()&&!!sky;
function stepMan(dt){
  if(!o.snowman||still)return;const thaw=DEMO&&shown==='thaw',go=m=>{man.mode=m;man.t=0};
  if(!man){
    if(thaw){manT-=dt;if(manT<=0)man={mode:'stay',t:0,m:0}}
    else if(melting())man={mode:'melt',t:0,m:0};
    else if(scene==='snow'){manT-=dt;if(MAN.up&&!DEMO||manT<=0)man={mode:MAN.up&&!DEMO?'stay':'in',t:0,m:0}}
    if(!man)return;
  }
  man.t+=dt;man.wave=lerp(man.wave||0,man.mode==='snow'||P.on&&Math.abs(P.x-W*.83)<300?1:0,dt*5);if(snowy()&&!DEMO&&man.mode!=='melt'){MAN.up=true;MAN.at=Date.now()}
  if(man.mode==='in'){if(man.t>3)go('snow')}
  else if(man.mode==='snow'){const x=W*.83;if(Math.random()<dt*30)bits.push({x:x+rnd(-70,70),y:F-rnd(150,210),vx:rnd(-330,330),vy:rnd(-560,-260),r:rnd(4,10),l:3});
    for(let i=0;i<N;i++){const d=Math.abs(i*DX-x);if(d<430&&snowH[i]<snowT[i]*1.25)snowH[i]+=dt*16*(1-d/430)}if(man.t>6)go('stay')}
  else if(man.mode==='stay'){if(thaw?man.t>2:!snowy())go('melt')}
  else{man.m=Math.min(1,man.t/12);if(man.t>20){man=null;manT=DEMO?3:rnd(8,14);if(!DEMO)MAN.up=false}}
}
function drawMan(){
  const c=man.mode==='in'?Math.min(1,man.t/3):1,hop=man.mode==='in'?Math.abs(Math.sin(c*Math.PI*4))*46*(1-c*.3):0,sq=man.mode==='in'?1-Math.max(0,.12-hop/300):1;
  C.save();C.globalAlpha=man.mode==='melt'?clamp((20-man.t)/2,0,1):1;C.translate(W*.83+(1-c)*(W*.17+130),F-hop);C.scale(1.12/sq,1.12*sq);snowman(C,man.m,T,man.wave);C.restore();
}

/* ---------- fireworks ----------
   Short displays with a rest between, so a tablet can sleep. Bursts are at least most of a second apart, with no full-screen flashes. */
const INKS=[['#ff6b6b','#ffd35a'],['#6bd5ff','#fff'],['#b6f09c','#ffe27a'],['#ff9ad5','#c79bff'],['#ffd35a','#ff9a4d'],['#8fa8ff','#8ff0e0']];
const display=()=>{showT=22;dueShow=Date.now()+rnd(70,130)*1000};
function stepParty(dt){
  const on=party_();if(on){if(on===2||DEMO)showT=1;else{dueShow=dueShow||Date.now()+rnd(3,8)*1000;if(Date.now()>=dueShow)display()}}else showT=0;
  if(showT>0){showT-=dt;nextRocket-=dt;if(nextRocket<=0){nextRocket=rnd(.9,on===2?1.7:2.5);const x=rnd(W*.14,W*.86);rockets.push({x,y:F,vx:rnd(-26,26),vy:-rnd(640,800),t:0,to:rnd(110,330)})}}
  for(const q of rockets){q.t+=dt;q.x+=q.vx*dt;q.y+=q.vy*dt;q.vy+=dt*210;if(q.y<q.to||q.vy>-60){q.gone=1;const k=Math.random(),kind=k<.5?'ball':k<.75?'ring':'willow',n=Math.round((kind==='ring'?44:kind==='willow'?64:96)*Math.max(.5,amount())),tilt=rnd(-.5,.5),z=rnd(190,300)*(kind==='willow'?.85:1);
    bursts.push({x:q.x,y:q.y,t:0,l:kind==='willow'?2.7:1.9,g:kind==='willow'?62:30,tail:kind==='willow'?.5:.3,c:kind==='willow'?['#ffd98a','#fff1c4']:INKS[Math.random()*INKS.length|0],p:Array.from({length:n},(_,i)=>{const a=i/n*TAU+rnd(-.05,.05),v=z*(kind==='ring'?1:i%3?rnd(.86,1):rnd(.25,.7)),x=Math.cos(a)*v,y=Math.sin(a)*v*(kind==='ring'?.42:1);return kind==='ring'?[x*Math.cos(tilt)-y*Math.sin(tilt),x*Math.sin(tilt)+y*Math.cos(tilt)]:[x,y]})})}}
  rockets=rockets.filter(q=>!q.gone);for(const b of bursts)b.t+=dt;bursts=bursts.filter(b=>b.t<b.l);
}
function drawParty(){
  B.lineCap='round';for(const q of rockets){const g=B.createLinearGradient(q.x,q.y,q.x-q.vx*.12,q.y+70);g.addColorStop(0,'rgba(255,240,200,.95)');g.addColorStop(1,'rgba(255,180,80,0)');B.strokeStyle=g;B.lineWidth=4;B.beginPath();B.moveTo(q.x,q.y);B.lineTo(q.x-q.vx*.12,q.y+70);B.stroke()}
  /* Each spark is a soft wide streak, a bright thin one and a hot point at its head. */
  for(const b of bursts){const u=b.t/b.l,at=t=>1-Math.exp(-1.6*t),back=Math.max(0,b.t-b.tail*(.6+.6*u)),f=at(b.t),e=at(back),d=b.g*b.t*b.t,h=b.g*back*back,fade=Math.min(1,(1-u)*1.8);
    if(b.t<.5){const g=B.createRadialGradient(b.x,b.y,0,b.x,b.y,210);g.addColorStop(0,`rgba(255,245,215,${.34*(1-b.t/.5)})`);g.addColorStop(1,'rgba(255,245,215,0)');B.fillStyle=g;B.fillRect(b.x-210,b.y-210,420,420)}
    const lit=i=>u<.6||Math.sin(i*12.9+Math.floor(b.t*12)*4.1)>(u-.6)*3.4-1;
    for(const j of[0,1]){B.strokeStyle=b.c[j];B.beginPath();for(let i=j;i<b.p.length;i+=2){if(!lit(i))continue;const[x,y]=b.p[i];B.moveTo(b.x+x*e,b.y+y*e+h);B.lineTo(b.x+x*f,b.y+y*f+d)}B.globalAlpha=fade*.28;B.lineWidth=11;B.stroke();B.globalAlpha=fade;B.lineWidth=3.6;B.stroke()}
    B.fillStyle='#fffdf2';B.globalAlpha=fade*.95;B.beginPath();for(let i=0;i<b.p.length;i++){if(!lit(i))continue;const[x,y]=b.p[i],X=b.x+x*f,Y=b.y+y*f+d;B.moveTo(X+3,Y);B.arc(X,Y,3,0,TAU)}B.fill();B.globalAlpha=1}
}

/* ---------- things in the sky ---------- */
const festive=()=>{const d=new Date();return d.getMonth()===11&&d.getDate()<27};
function launch(){
  dueFly=0;if(!open())return;
  /* Mostly birds and aeroplanes. Every fifth thing is a surprise. */
  const fine=DEMO?task==='sun':/sunny|partlycloudy/.test(sky),
    day=DEMO?['birds','plane',fine?'balloon':'birds']:['birds','plane','birds','plane',fine?'balloon':'birds'],
    dark=DEMO?['sleigh','owl','plane','bats']:['plane','owl','plane','bats',festive()?'sleigh':'plane'],
    list=gust?['plane']:night?dark:day,k=list[flown++%list.length],dir=Math.random()<.5?1:-1,few=k==='birds'||k==='bats';
  const[y0,y1,v0,v1,edge]={birds:[120,330,105,140,90],plane:[130,250,88,110,90],balloon:[150,270,30,38,110],owl:[180,360,95,120,90],bats:[150,340,120,150,90],sleigh:[150,280,118,135,90]}[k];
  fly={k,dir,t:0,y:rnd(y0,y1),v:rnd(v0,v1),x:dir>0?-edge:W+edge,
    birds:few?Array.from({length:k==='bats'?rnd(4,7)|0:rnd(5,10)|0},(_,i)=>({x:Math.ceil(i/2)*rnd(44,58)*(k==='bats'?1.5:1),y:Math.ceil(i/2)*(i%2?-1:1)*rnd(20,32)*(k==='bats'?1.6:1),s:rnd(17,25),v:rnd(8,10.5),o:rnd(0,3.4)})):null};
}
function stepSky(dt){
  if(fly){fly.t+=dt;fly.x+=fly.dir*fly.v*dt;fly.y-=fly.k==='plane'?dt*2.5:0;
    if(P.on&&!fly.birds&&fly.k!=='owl'&&!fly.met&&Math.abs(fly.x-P.x)<330&&P.x>110&&P.x<W-110&&!P.sit&&P.mode!=='wave'&&P.mode!=='exit'){fly.met=1;P.hail=2.3}
    const tail={plane:night?90:640,sleigh:660,balloon:110,owl:90}[fly.k]||380;if(fly.dir>0?fly.x>W+tail:fly.x<-tail){fly=null;nextFly=DEMO?rnd(3,6):rnd(40,90)}}
  else if(open()){dueFly=dueFly||Date.now()+nextFly*1000;if(Date.now()>=dueFly)launch()}
  /* One strike at a time, never less than five seconds apart and each a single slow fade: no strobing. */
  if(storm&&o.lightning&&!still){if(bolt){bolt.t+=dt;if(bolt.t>.9)bolt=null}
    nextBolt-=dt;if(nextBolt<=0){nextBolt=DEMO?rnd(5,7):rnd(7,20);const x=rnd(W*.12,W*.88);bolt={t:0,x,y:rnd(60,130),paths:Math.random()<.68?jag(x,rnd(40,90),rnd(430,660)):[]};if(P.on&&P.mode!=='exit')P.jump=.5}}
  else bolt=null;
}
const glow=()=>bolt?bolt.t<.09?bolt.t/.09:Math.pow(1-(bolt.t-.09)/.81,2):0;
function drawSky(){
  if(fly)({birds:flock,plane,balloon,owl,bats,sleigh})[fly.k](B,fly,night);
  const a=glow();if(a>.01){
    const g=B.createRadialGradient(bolt.x,bolt.y,20,bolt.x,bolt.y,760);g.addColorStop(0,`rgba(214,224,255,${.5*a})`);g.addColorStop(.45,`rgba(176,192,245,${.2*a})`);g.addColorStop(1,'rgba(160,176,235,0)');B.fillStyle=g;B.fillRect(0,0,W,H);
    B.lineCap=B.lineJoin='round';for(const[c,w]of[[`rgba(170,188,255,${.35*a})`,17],[`rgba(255,255,255,${Math.min(1,a*1.3)})`,4.5]]){B.strokeStyle=c;bolt.paths.forEach((q,i)=>{B.lineWidth=i?w*.55:w;B.beginPath();q.forEach(([x,y],k)=>k?B.lineTo(x,y):B.moveTo(x,y));B.stroke()})}}
}
/* Driving snow: flakes as short streaks in three sizes, and banks of white blowing past. */
const bankS=cv(256,128);{const g=bankS.getContext('2d');g.scale(1,.5);const q=g.createRadialGradient(128,128,8,128,128,126);q.addColorStop(0,'rgba(236,243,251,.5)');q.addColorStop(.6,'rgba(236,243,251,.2)');q.addColorStop(1,'rgba(236,243,251,0)');g.fillStyle=q;g.fillRect(0,0,256,256)}
const streakS=cv(48,20);{const g=streakS.getContext('2d');g.strokeStyle='#fff';g.lineCap='round';g.lineWidth=4.5;g.beginPath();g.moveTo(3,16);g.lineTo(45,4);g.stroke()}
const banks=(g,n,a)=>{g.globalAlpha=a;for(let i=0;i<n;i++){const w=760+i*130,x=W+w-(T*(330+i*70)+i*517)%(W+w*2);g.drawImage(bankS,x,60+(i*233)%520+Math.sin(T*.7+i)*30,w,330)}g.globalAlpha=1};
function drawBlizzard(){
  B.fillStyle='rgba(226,236,247,.16)';B.fillRect(0,0,W,H);banks(B,3,.95);
  /* Mostly fine powder and longer streaks, with a few big soft flakes close by. */
  for(const f of flakes){const l=9+f.r*4.5;B.globalAlpha=.42+f.r*.09;B.drawImage(streakS,f.x,f.y-l*.32,l,l*.42)}
  B.globalAlpha=.9;for(let i=0;i<flakes.length;i+=9){const f=flakes[i],q=f.r*1.5+2;B.drawImage(flakeS,f.x-q,f.y+9,q*2,q*2)}
  B.globalAlpha=1;
}

/* Fog is three wide pictures that the browser slides along, like the clouds, so it needs no drawing at all:
   one behind the text, one in front of it, and a little around everyone's feet. */
let fogTile='';const fogs=[];
function fog(){
  const on=!!host&&scene==='fog';
  if(on&&!fogs.length){
    if(!fogTile){const c=cv(512,128),g=c.getContext('2d');for(let i=0;i<46;i++){const n=Math.sin(i*127.1+3)*43758.5,m=Math.sin(i*311.7+1)*9631.7,x=(n-Math.floor(n))*512,y=14+(m-Math.floor(m))*104,q=48+i*37%66,k=.13+i*7%5*.016;for(const d of[-512,0,512]){g.save();g.translate(x+d,y);g.scale(1,k);const l=g.createRadialGradient(0,0,1,0,0,q);l.addColorStop(0,'rgba(233,239,246,.36)');l.addColorStop(1,'rgba(233,239,246,0)');g.fillStyle=l;g.fillRect(-q,-q,q*2,q*2);g.restore()}}
      g.globalCompositeOperation='destination-in';const f=g.createLinearGradient(0,0,0,128);f.addColorStop(0,'rgba(0,0,0,0)');f.addColorStop(.3,'#000');f.addColorStop(.8,'#000');f.addColorStop(1,'rgba(0,0,0,.5)');g.fillStyle=f;g.fillRect(0,0,512,128);fogTile=c.toDataURL()}
    [['-12%','112%',95,1,back,'rgba(222,230,240,.2)'],['38%','66%',70,-1,front,''],['76%','28%',46,1,null,'']].forEach(([top,height,secs,dir,before,tint])=>{
      const w=document.createElement('div'),d=document.createElement('div');w.style.cssText=`position:absolute;inset:0;overflow:hidden;pointer-events:none;opacity:0;transition:opacity 4s;background:${tint}`;
      d.style.cssText=`position:absolute;left:0;top:${top};height:${height};width:300%;will-change:transform;background:url(${fogTile}) 0 0/50% 100% repeat-x`;w.append(d);host.insertBefore(w,before);
      if(!still&&d.animate){const m=[{transform:'translateX(0)'},{transform:'translateX(-50%)'}];d.animate(dir>0?m:m.reverse(),{duration:secs*1000,iterations:Infinity})}
      fogs.push(w)});void host.offsetWidth}
  fogs.forEach((w,i)=>{w.style.opacity=on?[1,.55,.75][i]*(night?.45:1):0});
  if(!on&&fogs.length){const old=fogs.splice(0);setTimeout(()=>old.forEach(w=>w.remove()),host?4200:0)}
}
/* The lantern's warm light. */
function lantern(){
  const x=P.x+1.25*lerp(37,42,P.op),y=F+1.25*(lerp(-88,-122,P.op)+25),f=1+Math.sin(T*7)*.025+Math.sin(T*3.1)*.03,q=C.createRadialGradient(x,y,4,x,y,250*f);q.addColorStop(0,'rgba(255,220,130,.85)');q.addColorStop(.25,'rgba(255,202,108,.42)');q.addColorStop(1,'rgba(255,190,90,0)');C.fillStyle=q;C.fillRect(x-265,y-265,530,530);
}
/* The rainbow has a canvas of its own: painted once, faded by the browser, so it costs nothing to leave up. */
function rainbow(){
  fog();clearTimeout(bowTimer);const now=Date.now(),on=!!host&&o.flyovers&&(DEMO?shown==='rainbow':now<RAIN.until&&!night&&(scene==='none'));
  if(!on){bow.style.opacity=0;if(bow.isConnected)bowTimer=setTimeout(()=>bow.remove(),5200);return}
  if(!DEMO)bowTimer=setTimeout(rainbow,RAIN.until-now+50);
  if(!bow.isConnected||bow.width!==Math.round(W/2)){bow.width=Math.round(W/2);bow.height=H/2;const g=bow.getContext('2d'),x=W*.26,y=H*.43,q=Math.min(W*.22,H*.36);
    ['232,69,61','245,140,50','252,214,70','92,190,96','64,150,226','74,92,196','146,88,190'].forEach((c,i)=>{g.strokeStyle=`rgba(${c},.6)`;g.lineWidth=9.6;g.beginPath();g.arc(x,y,q-i*8.4,Math.PI,0);g.lineTo(x+q-i*8.4,H/2);g.moveTo(x-q+i*8.4,y);g.lineTo(x-q+i*8.4,H/2);g.stroke()});
    g.globalCompositeOperation='destination-out';const f=g.createLinearGradient(0,H*.14,0,H*.5);f.addColorStop(0,'rgba(0,0,0,.12)');f.addColorStop(1,'rgba(0,0,0,1)');g.fillStyle=f;g.fillRect(0,0,bow.width,bow.height);g.globalCompositeOperation='source-over';
    host.insertBefore(bow,back);bow.style.opacity=0;void bow.offsetWidth}
  bow.style.opacity=1;
}

/* ---------- simulation ---------- */
function step(dt){
  T+=dt;calm=Math.max(0,calm-dt);stepSky(dt);stepMan(dt);stepParty(dt);if(!P.on){since+=dt;if(since>next||acts.length&&since>1||due&&Date.now()>=due){since=0;send()}}stepP(dt);
  const busy=k=>calm>0||P.on&&P.k===k;
  if(wet()||sleet())for(const s of streaks){s.y+=s.v*dt;s.x-=s.v*dt*.07;if(s.y>H+40){s.y=-70;s.x=rnd(0,W+80)}}
  if(wet()){
    const hv=scene==='pour',hold=busy('wet');
    if(!hold&&drops.length<190*amount()&&Math.random()<dt*(hv?26:11)*amount())drops.push(newDrop());
    if(!hold&&Math.random()<dt*.8){M.fillStyle='rgba(225,235,245,.03)';M.fillRect(0,0,mist.width,mist.height)}
    M.globalCompositeOperation='destination-out';M.fillStyle='#000';
    const add=[];
    for(const d of drops){
      if(d.r<7){if(!hold)d.r+=dt*(hv?.25:.1);continue}
      d.go-=dt;if(d.go<0){d.sl=!d.sl;d.go=d.sl?rnd(.8,3):rnd(.1,.9)}
      d.v=lerp(d.v,d.sl?45+d.r*(hv?17:11):4,dt*4);const m=d.v*dt;d.y+=m;d.w+=dt*3;d.x+=Math.sin(d.w)*m*.16;d.l+=m;
      if(m>.15){M.beginPath();M.arc(d.x/4,d.y/4,d.r/3.4,0,TAU);M.fill()}
      if(d.l>rnd(18,60)){d.l=0;d.r=Math.max(7.5,d.r-.1);if(drops.length+add.length<230*amount())add.push({x:d.x+rnd(-1.5,1.5),y:d.y-d.r*1.6,r:rnd(2,3.8),v:0,go:9,l:0,w:0})}
      for(const o of drops)if(o!==d&&!o.dead&&o.r<d.r&&Math.abs(o.x-d.x)<d.r+o.r*.5&&o.y>d.y-d.r*.3&&o.y<d.y+d.r*1.5){o.dead=1;d.r=Math.min(17,d.r+o.r*.12)}
    }
    M.globalCompositeOperation='source-over';
    drops=drops.filter(d=>!d.dead&&d.y<H+30).concat(add);
  }
  if(snowy()){
    const hold=busy('snow'),push=mph*2.2,g=(DEMO?6:.42)/amount(),hard=blizzard(),blast=hard?540+Math.sin(T*.8)*170+Math.sin(T*2.1)*70:0;
    for(const f of flakes){f.w+=dt;f.y+=(hard?f.v*1.5+Math.sin(f.w*2+f.r)*130:f.v)*dt;f.x+=hard?-(blast+f.r*70)*dt:(Math.sin(f.w*1.3)*22+f.r*4+push)*dt;if(f.x>W+60)f.x=-20;if(f.x<-60)f.x=W+rnd(0,50);
      const i=clamp(Math.round(f.x/DX),0,N-1);
      if(f.y>F-snowH[i]+6){if(!hold)for(let k=-5;k<=5;k++){const j=i+k;if(j>=0&&j<N)snowH[j]+=g*(1-Math.abs(k)/6)*Math.max(0,1-snowH[j]/snowT[j])}
        f.y=-10;f.x=rnd(-60,W)}}
    if(!hold)for(let i=1;i<N-1;i++)snowH[i]+=(snowH[i-1]+snowH[i+1]-2*snowH[i])*.04;
  }
  if(windy()){
    const hold=busy('wind'),most=30*amount();
    for(const l of air){l.w+=dt;l.a+=l.s*dt;
      if(l.b){l.x+=l.vx*dt;l.vy+=160*dt;l.y+=l.vy*dt;if(l.y>F)l.vy=-Math.abs(l.vy)*.6;continue}
      l.x+=(l.v+Math.sin(l.w*1.7)*90)*dt;l.y+=(l.f+Math.cos(l.w*2.1)*75)*dt;
      if(l.y>F-6){if(ground.length<100*amount()&&!hold&&l.x>0&&l.x<W&&Math.random()<(DEMO?1:.35)){ground.push({x:l.x,y:F-rnd(-4,22)*Math.random(),a:l.a,z:l.z,k:l.k});l.x=W+99}else l.y=F-8}}
    air=air.filter(l=>l.x<W+60);
    if(!hold&&air.length<most&&Math.random()<dt*(DEMO?12:5))air.push(newLeaf());
  }
  for(const b of bits){b.l-=dt;b.vy+=(b.water?700:900)*dt;b.x+=b.vx*dt;b.y+=b.vy*dt}bits=bits.filter(b=>b.l>0&&b.y<H+20);
  for(const p of puffs){p.l-=dt;p.x+=p.vx*dt;p.y+=p.vy*dt}puffs=puffs.filter(p=>p.l>0);
  for(const z of shine)z.l-=dt;shine=shine.filter(z=>z.l>0);
  if(meteor){meteor.x+=620*dt;meteor.y+=230*dt;meteor.l-=dt;if(meteor.l<=0)meteor=null}
}

/* ---------- drawing ---------- */
const leaf=(g,l,flat)=>{g.save();g.translate(l.x,l.y);g.rotate(l.a);g.scale(l.z*.9,l.z*.9*(flat?.8:.35+.65*Math.abs(Math.cos((l.w||0)*2.3))));g.drawImage(leafS[l.k],-32,-32);g.restore()};
function draw(){
  B.clearRect(0,0,W,H);C.clearRect(0,0,W,H);drawSky();
  if(wet()||sleet()){B.strokeStyle='rgba(225,236,255,.5)';B.lineWidth=2;B.beginPath();for(const s of streaks){B.moveTo(s.x,s.y);B.lineTo(s.x-s.l*.07,s.y+s.l)}B.stroke()}
  if(wet()){C.globalAlpha=.17;C.drawImage(mist,0,0,mist.width*4,mist.height*4);C.globalAlpha=1;
    for(const d of drops){const k=1+Math.min(.7,d.v/220);C.drawImage(dropS,d.x-d.r,d.y-d.r*k*1.1,d.r*2,d.r*2*k)}}
  if(blizzard())drawBlizzard();
  else if(snowy()){B.fillStyle='#fff';for(const f of flakes){B.globalAlpha=.45+f.r*.1;B.drawImage(flakeS,f.x-f.r,f.y-f.r,f.r*2,f.r*2)}B.globalAlpha=1}
  if(windy()){B.strokeStyle='rgba(255,255,255,.35)';B.lineWidth=3;B.lineCap='round';
    for(let i=0;i<5;i++){const x=(T*(330+i*40)+i*430)%(W+720)-350,y=130+i*125+Math.sin(T+i)*16;B.beginPath();B.moveTo(x,y);B.bezierCurveTo(x+90,y-26,x+150,y+22,x+250,y);if(i%2)B.arc(x+250,y-17,17,Math.PI/2,-Math.PI*.8,true);B.stroke()}
    air.forEach(l=>{if(!l.b)leaf(B,l)});ground.forEach(l=>leaf(C,l,1))}
  if(meteor){const m=meteor,g=B.createLinearGradient(m.x,m.y,m.x-190,m.y-70);g.addColorStop(0,'rgba(255,255,255,.95)');g.addColorStop(1,'rgba(255,255,255,0)');B.strokeStyle=g;B.lineWidth=4;B.lineCap='round';B.globalAlpha=Math.min(1,m.l*2.5);B.beginPath();B.moveTo(m.x,m.y);B.lineTo(m.x-190,m.y-70);B.stroke();B.globalAlpha=1}
  if(rockets.length||bursts.length)drawParty();
  if(man)drawMan();
  if(P.on&&P.k==='fog')lantern();
  if(P.on&&P.k==='sun')beach(C,P.x,P.op);
  if(P.on&&P.k==='bins'){const c=P.act.colour,p=P.mode==='job'?0:P.op;wheelie(C,P.mode==='job'?P.x+92:P.bx,1-p,BIN[c]||colour(c,BIN.green),P.mode==='exit'?clamp((W+150-P.x)/200,0,1):1)}
  if(P.on&&P.k==='dance'&&P.mode!=='job')notes(C,P.x,T,P.mode==='exit'?P.say:P.op);
  if(P.on){if(P.mode==='curl')nap(C,P.x,F-P.up,T);else if(P.up){C.save();C.translate(0,-P.up);cleaner(C,P,T,o);C.restore()}else cleaner(C,P,T,o);
    if(P.act&&!/^(sign|welcome)$/.test(P.k))bubble(C,P.act.text,P.x+20,F-250,P.say,W)}
  for(const z of shine){const k=z.s*Math.sin(Math.min(1,z.l/1.1)*Math.PI);C.fillStyle='rgba(255,255,255,.95)';C.beginPath();for(let i=0;i<8;i++){const a=i*Math.PI/4,q=i%2?k*.26:k;C.lineTo(z.x+Math.sin(a)*q,z.y-Math.cos(a)*q)}C.fill()}
  if(snowy()){
    const g=C.createLinearGradient(0,F-100,0,H);g.addColorStop(0,'#fff');g.addColorStop(1,'#c9dcf2');C.fillStyle=g;C.beginPath();C.moveTo(0,H+5);
    for(let i=0;i<N;i++)C.lineTo(i*DX,F+6-snowH[i]);C.lineTo(W,H+5);C.fill();
    C.strokeStyle='rgba(120,160,210,.35)';C.lineWidth=2;C.beginPath();let pen=0;for(let i=0;i<N;i++){if(snowH[i]<25){pen=0;continue}const y=F+16-snowH[i]*.62+Math.sin(i*.3)*3;pen?C.lineTo(i*DX,y):C.moveTo(i*DX,y);pen=1}C.stroke()}
  if(blizzard())banks(C,1,.55);
  air.forEach(l=>{if(l.b)leaf(C,l)});
  for(const b of bits){C.fillStyle=b.water?'rgba(205,228,250,.85)':'#fff';C.beginPath();C.arc(b.x,b.y,b.r,0,TAU);C.fill()}
  C.strokeStyle='rgba(255,255,255,.8)';C.lineWidth=4;C.lineCap='round';for(const p of puffs){C.globalAlpha=p.l*2;C.beginPath();C.moveTo(p.x,p.y);C.lineTo(p.x+46,p.y+p.vy*.05);C.stroke()}C.globalAlpha=1;
}
/* ---------- running: 30 frames a second, easing off if the tablet struggles ---------- */
function size(){
  const w=host.clientWidth,h=host.clientHeight;if(!w||!h)return;
  const nw=Math.round(H*w/h),q=LEVELS[level][0]*h/H;
  for(const g of[B,C]){g.canvas.width=nw*q;g.canvas.height=H*q;g.setTransform(q,0,0,q,0,0)}
  if(nw!==W||snowH.length!==N){W=nw;N=Math.ceil(W/DX)+2;mist.width=Math.ceil(W/4);reset()}
}
function idle(){return(scene==='none'||scene==='fog')&&!windy()&&!DEMO&&!P.on&&!acts.length&&!man&&!melting()&&!rockets.length&&!bursts.length&&!(showT>0)&&party_()!==2&&!shine.length&&!meteor&&!fly}
function frame(t){
  if(!host||!host.isConnected||!seen){raf=0;return}
  raf=requestAnimationFrame(frame);
  const gap=t-last;if(gap<30)return;last=t;
  if(gap<1000){fps=fps?fps*.95+50/gap:1000/gap;
    slow=gap>52?slow+1:Math.max(0,slow-.5);
    if(slow>45&&level<LEVELS.length-1){level++;slow=0;size();counts()}}
  const dt=Math.min(.07,gap/1000);
  if(o.demo==='cycle'){demoT+=dt;if(demoT>32){demoT=0;demoI=(demoI+1)%CYCLE.length;show(CYCLE[demoI])}}
  step(dt);draw();
  if(idle()){cancelAnimationFrame(raf);raf=0;start();return} /* nothing left to draw: rest until the next visit */
  if(o.fps){C.fillStyle='#000';C.fillRect(W/2-190,6,380,34);C.fillStyle='#fff';C.font='20px sans-serif';C.fillText(`${scene}${gust?' wind':''} ${fps.toFixed(0)}fps level ${level} ${C.canvas.width}x${C.canvas.height} ${host.clientWidth}`,W/2-180,30)}
}
const lit=k=>k==='sun'||k==='rainbow'||k==='thaw';
const show=k=>{shown=k;task=DRY.includes(k)?k:k==='rainbow'||k==='thaw'?'polish':k==='fireworks'?'sparkler':'';storm=k==='storm';scene=k==='wind'||task?'none':storm?'pour':k==='blizzard'?'snow':k;gust=k==='wind'||k==='blizzard';mph=gust?40:0;night=k==='stars'||k==='fireworks'||!lit(k)&&dusky;next=k==='snow'||k==='blizzard'||k==='thaw'?11:6;man=null;manT=k==='thaw'?.3:2.5;rockets=[];bursts=[];nextRocket=.4;dueFly=0;nextFly=1.5;reset();rainbow();if(o.onshow)o.onshow(k)};
function start(){if(raf&&!still)return;clearTimeout(wait);cancelAnimationFrame(raf);raf=0;if(host&&still&&!idle()){for(let i=0;i<200;i++){P.on=false;since=0;step(.03)}draw()}
  else if(host&&seen&&(o.demo==='cycle'||!idle())){last=performance.now();raf=requestAnimationFrame(frame)}
  else{wipeAll();if(!host||!seen||still||!idle())return;
    /* Nothing to draw, so sleep until the next visitor or the next thing in the sky. */
    const now=Date.now(),at=[];
    if(o.cleaner&&(o.dry&&sky||scene==='fog'||chores(o.reactions,house).length))at.push(due=due||now+next*1000);
    if(party_())at.push(dueShow=dueShow||now+rnd(3,8)*1000);
    if(open())at.push(dueFly=dueFly||now+nextFly*1000);
    if(at.length)wait=setTimeout(()=>{const t=Date.now()+20;if(due&&t>=due){since=0;send()}if(dueFly&&t>=dueFly)launch();if(dueShow&&t>=dueShow&&party_())display();start()},Math.max(0,Math.min(...at)-now))}}
const wipeAll=()=>{for(const g of[B,C]){g.save();g.setTransform(1,0,0,1,0,0);g.clearRect(0,0,g.canvas.width,g.canvas.height);g.restore()}};
const ro=window.ResizeObserver?new ResizeObserver(()=>host&&size()):null;
const io=window.IntersectionObserver?new IntersectionObserver(e=>{seen=e[e.length-1].isIntersecting;if(seen)start()}):null;
if(DEMO&&o.demo!=='cycle')show(o.demo);
const api={
  /* Puts the falling weather behind `info` and the glass, drifts and cleaner in front of it. */
  attach(wrap,info){if(!host){next=P.on?Math.min(3,soon()):soon();P.on=false;P.stop=0;shine=[];meteor=fly=bolt=null;due=since=dueFly=0;nextFly=DEMO?1.5:rnd(4,10)}host=wrap;wrap.insertBefore(back,info);wrap.appendChild(front);for(const x of[ro,io])if(x){x.disconnect();x.observe(wrap)}size();rainbow();start()},
  /* Call whenever the weather entity changes. */
  set(cond,speed,unit,dark){
    if(DEMO){dusky=!!dark;if(o.demo!=='cycle')night=shown==='stars'||shown==='fireworks'||!lit(shown)&&dusky;fog();return}const first=!sky;storm=/lightning/.test(cond||'');sky=/^(unavailable|unknown)?$/.test(cond||'')?'':cond;night=dark===undefined?cond==='clear-night':!!dark;
    const k={'km/h':.6214,'m/s':2.237,kn:1.151,'ft/s':.6818}[unit]||1,min=o.wind?o.wind*k:20;mph=(parseFloat(speed)||0)*k;
    const s=SCENES[cond]||'none',g=/^windy/.test(cond)||mph>=(gust?min*.85:min);
    /* A rainbow for five minutes when daytime rain gives way to dry weather. */
    const now=Date.now();if(s==='rain'||s==='pour')RAIN.seen=now;else if(sky&&s==='none'&&!night&&RAIN.seen){if(now-RAIN.seen<54e5)RAIN.until=now+3e5;RAIN.seen=0}
    if(s===scene&&g===gust){rainbow();if(first&&sky)start();return}
    const same=s===scene;scene=s;gust=g;if(!same||!g&&!snowy())reset();else counts();rainbow();if(idle()){cancelAnimationFrame(raf);raf=0}start();
  },
  /* Sends someone in with news: {do:'bins'|'laundry'|'parcel'|'welcome'|'dance'|'sign', text, colour}. They wait for
     anyone already there to finish, unless it is for right now. */
  act(a,now){if(still||!o.cleaner||!ACT[a.do])return;if(now){P.on=false;P.act=null;acts=[a];since=9}else if(acts.length<4)acts.push(a);start()},
  /* Call with Home Assistant's `hass` whenever it changes. Looks for news: a change just now, or one in the last ten
     minutes that nobody has been told. */
  home(h){
    house=h;if(!host||!o.reactions.length)return;const old=before;before=h;
    for(const x of o.reactions)if(x.do!=='bins')for(const id of ids(x)){
      const st=h.states[id],was=old&&old.states[id];if(!st||st===was||gone(st))continue;const key=x.do+id,at=st.last_changed||'',t=Date.parse(at),ev=dom(id)==='event';
      if(!ev&&!fits(x,st)||TOLD.get(key)===at)continue;
      if(old&&(!was||gone(was)||was.state===st.state||!ev&&fits(x,was))||Date.now()-t>6e5){TOLD.set(key,at);continue}
      if(!old){ /* After a restart everything looks new, so leave out changes from the first few minutes. */
        if(began===undefined)began=Object.values(h.states).reduce((a,s)=>Math.min(a,Date.parse(s.last_changed)||a),Infinity);if(t-began<18e4)continue}
      TOLD.set(key,at);api.act(Object.assign(news(x,h,st),{key}));
    }
  },
  /* Sends the cleaner in now. */
  send(){since=due=0;send();start()},
  stop(){
    /* News cut short, or still waiting, is told again next time. */
    for(const a of[P.on&&P.mode!=='exit'&&P.act,...acts])if(a){if(a.key)TOLD.delete(a.key);else if(a===P.act&&P.k!=='sparkler')rota--}acts=[];P.act=null;before=null;
    cancelAnimationFrame(raf);clearTimeout(wait);clearTimeout(bowTimer);bow.remove();raf=0;host=null;man=null;rockets=[];bursts=[];showT=dueShow=0;fog();for(const x of[ro,io])if(x)x.disconnect()}
};
return api;
}

/* ================= reading the home =================
   Works out from Home Assistant's entities what the panels say and when someone should react. */
const ACTS={bins:'Bin day',laundry:'Washing finished',parcel:'Parcel delivered',welcome:'Someone gets home',dance:'Music playing',sign:'Hold up a sign'};
const PANELS={people:'Who’s home',event:'Next event',bins:'Bin day',playing:'Now playing',entity:'Any sensor'};
const REPEAT=['bins','dance','sign'];
const ids=x=>[].concat(x&&(x.entities||x.entity)||[]),dom=id=>String(id).split('.')[0],gone=st=>!st||/^(unavailable|unknown|)$/.test(st.state);
const label=st=>st.attributes&&st.attributes.friendly_name||st.entity_id||'';
const midnight=d=>new Date(d.getFullYear(),d.getMonth(),d.getDate()),daysTo=d=>Math.round((midnight(d)-midnight(new Date()))/864e5);
/* A date or date and time as Home Assistant writes them, or day first as many councils do. */
function when(t){
  let m=/^(\d{4})-(\d\d?)-(\d\d?)(?:[T ](\d\d):(\d\d)(?::\d\d(?:\.\d+)?)?(Z|[+-]\d\d:?\d\d)?)?/.exec(t||'');if(m)return m[6]?new Date(t):new Date(+m[1],m[2]-1,+m[3],+m[4]||0,+m[5]||0);
  m=/^(\d\d?)[/.](\d\d?)[/.](\d{4})/.exec(t||'');return m?new Date(+m[3],m[2]-1,+m[1]):null;
}
const DAYS=['sunday','monday','tuesday','wednesday','thursday','friday','saturday'];
/* How many days until something happens, from a date, a number of days or words. Null if it does not say. */
function daysIn(t){
  t=String(t==null?'':t).trim();const d=when(t);if(d)return daysTo(d);if(/^-?\d+(\.0+)?$/.test(t))return Number(t);
  if(/\btoday\b/i.test(t))return 0;if(/\btomorrow\b/i.test(t))return 1;const m=/\b(\d+) days?\b/i.exec(t);if(m)return +m[1];
  const w=DAYS.findIndex(x=>new RegExp('\\b'+x.slice(0,3)+'('+x.slice(3)+')?\\b','i').test(t));return w<0?null:(w-new Date().getDay()+7)%7;
}
const inDays=(n,lang)=>n===0?'today':n===1?'tomorrow':n<7?'on '+new Date(Date.now()+n*864e5).toLocaleDateString(lang,{weekday:'long'}):`in ${n} days`;
/* One bin sensor: {name, colour, days}. Days is null for a plain on/off sensor that is on. */
function bin(st){
  if(gone(st))return null;const a=st.attributes,cal=dom(st.entity_id)==='calendar';let days=null,text=label(st);
  if(/^(binary_sensor|input_boolean|switch)$/.test(dom(st.entity_id))){if(st.state!=='on')return null}
  else if(cal){const d=when(a.start_time);if(!d)return null;days=daysTo(d);text=a.message||text}
  else{days=daysIn(st.state);if(days===null){text=st.state;for(const k of['days','daysTo','days_until','date','next_date','next_collection','collection_date'])if(days===null&&a[k]!=null)days=daysIn(a[k])}if(days===null)return null}
  if(days!==null&&days<0)return null;
  const c=Object.keys(BIN).find(k=>new RegExp('\\b'+(k==='grey'?'gr[ea]y':k)+'\\b','i').test(text)),kind=/recycl/i.test(text)?'Recycling':/garden|green waste/i.test(text)?'Garden waste':/food/i.test(text)?'Food waste':/rubbish|refuse|general|landfill|trash|residual/i.test(text)?'Rubbish':'';
  const name=c?c[0].toUpperCase()+c.slice(1)+' bin':kind?kind+' bin':cal||a.message?text:text.replace(/[_-]/g,' ').replace(/\b(days? until|next|collection|date|days?|schedule)\b/gi,'').replace(/\s+/g,' ').trim()||'Bin';
  return{name,days,colour:c||{Recycling:'blue','Garden waste':'brown','Food waste':'brown',Rubbish:'black'}[kind]||'green'};
}
/* The bins going out next, soonest first, and together if they share a day. */
function bins(hass,x){
  const all=ids(x).map(id=>bin(hass.states[id])).filter(Boolean);if(!all.length)return null;const key=b=>b.days===null?-1:b.days,d=Math.min(...all.map(key)),now=all.filter(b=>key(b)===d),names=[...new Set(now.map(b=>b.name))];
  const name=names.length>1&&names.every(n=>/ bin$/.test(n))?names.map((n,i)=>i?n[0].toLowerCase()+n.slice(1):n).map(n=>n.replace(/ bin$/,'')).join(' and ')+' bins':names.join(' and ');
  return{name,colour:now[0].colour,days:now[0].days};
}
/* Does this state count? By default the natural one for its kind, or `when`, which can also be >5 or <5. */
function fits(rx,st){
  if(gone(st))return false;const v=String(st.state).toLowerCase(),w=rx.when==null?'':String(rx.when).trim().toLowerCase(),d=dom(st.entity_id),m=/^([<>])\s*(-?[\d.]+)$/.exec(w);
  if(m)return m[1]==='>'?Number(v)>Number(m[2]):v!==''&&Number(v)<Number(m[2]);if(w)return v===w;
  if(d==='person'||d==='device_tracker')return v==='home';if(d==='media_player')return v==='playing';
  if(rx.do==='laundry'&&d==='sensor')return/^(finish|complete|done|end)/.test(v);if(d==='sensor'&&!isNaN(v))return Number(v)>0;return v==='on';
}
/* What someone should bring in for a reaction. */
function news(rx,hass,st){
  const b=rx.do==='bins'&&bins(hass,rx),name=st?label(st):'',first=name.split(' ')[0],lang=(hass.locale||{}).language;
  const text=rx.text?String(rx.text).replace(/\{name\}/g,name).replace(/\{state\}/g,st?st.state:''):{bins:b?`${b.name}${b.days===null?' day':' '+inDays(b.days,lang)}`:'Green bin tomorrow',laundry:'The washing is done',parcel:'A parcel is here',welcome:first?`Welcome home, ${first}!`:'Welcome home!',dance:'',sign:name||'Hello!'}[rx.do];
  return{do:rx.do,text,colour:rx.colour||b&&b.colour||'green'};
}
/* Things to keep mentioning while they last: bins from four in the afternoon before until noon on the day, music, signs. */
function chores(list,hass){
  if(!hass)return[];const h=new Date().getHours();
  return list.filter(x=>REPEAT.includes(x.do)).map(x=>{if(x.do==='bins'){const b=bins(hass,x);return b&&(b.days===null||b.days===1&&h>=16||b.days===0&&h<12)?news(x,hass):null}
    const st=ids(x).map(id=>hass.states[id]).find(st=>st&&fits(x,st));return st?news(x,hass,st):null}).filter(Boolean);
}
const esc=t=>String(t==null?'':t).replace(/[&<>"']/g,c=>`&#${c.charCodeAt(0)};`);
/* One panel's contents, or '' to leave it out for now. */
function panel(x,hass,card){
  const S=hass.states,lang=(hass.locale||{}).language||navigator.language,st=S[ids(x)[0]],cap=t=>t[0].toUpperCase()+t.slice(1),out=(k,v,sub)=>`<small>${esc(x.title||k)}</small><b>${esc(v)}</b>${sub?`<span>${esc(sub)}</span>`:''}`;
  if(x.show==='people'){const all=(ids(x).length?ids(x):Object.keys(S).filter(i=>dom(i)==='person')).map(i=>S[i]).filter(Boolean),inn=all.filter(s=>s.state==='home');
    return`<small>${esc(x.title||'At home')}</small><div class="faces">${inn.map(s=>{const p=s.attributes.entity_picture;return p?`<img alt="" src="${esc(hass.hassUrl?hass.hassUrl(p):p)}">`:`<i>${esc(label(s)[0])}</i>`}).join('')}${inn.length?'':'<b>Nobody home</b>'}</div>${inn.length?`<span class="names">${inn.map(s=>esc(label(s).split(' ')[0])).join(', ')}</span>`:''}`}
  if(x.show==='bins'){const b=bins(hass,x);return b?out('Bins',b.name,b.days===null?'':cap(inDays(b.days,lang).replace(/^on /,''))):ids(x).length?out('Bins','Nothing due'):out('Bins','Choose a sensor')}
  if(x.show==='event'){if(!st)return out('Next up','Choose a calendar');const d=when(st.attributes.start_time);if(!d)return out('Next up','Nothing planned');const n=daysTo(d);
    return out('Next up',st.attributes.message,n<0||st.state==='on'&&!st.attributes.all_day?'Now':cap(inDays(n,lang).replace(/^on /,''))+(st.attributes.all_day?'':' at '+card._clock(d)))}
  if(x.show==='playing'){if(!st)return out('Now playing','Choose a player');const a=st.attributes;return st.state==='playing'?out('Now playing',a.media_title||a.app_name||label(st),a.media_artist||a.media_series_title||''):''}
  if(!st)return out('Sensor','Choose a sensor');return out(label(st),hass.formatEntityState?hass.formatEntityState(st):st.state+(st.attributes.unit_of_measurement?' '+st.attributes.unit_of_measurement:''));
}
/* Changes already acted on, so a screen saver that opens again does not repeat them. */
const TOLD=new Map();

/* ================= the card ================= */
const SKY={
  night:'linear-gradient(#0a1030,#1a1f55 55%,#33306e)',
  dawn:'linear-gradient(#2c3a7a,#8a6fb5 40%,#f39c8b 75%,#fcd38a)',
  day:'linear-gradient(#1f6fd1,#4aa3ea 50%,#9fd4f6)',
  grey:'linear-gradient(#4b6584,#7590ad 55%,#a8bccf)',
  storm:'linear-gradient(#273044,#46556c 55%,#74859b)',
  dusk:'linear-gradient(#1d1c52,#6a3a8e 40%,#e0707a 72%,#f7b267)'};
/* Sizes are in --u, one 800th of the card's height, so the layout scales with the card. */
const CSS=`
:host{display:block;height:100%}
ha-card{display:block;position:relative;overflow:hidden;height:100%;min-height:var(--wc-min-height,300px);border:0;border-radius:var(--ha-card-border-radius,12px);color:#fff;isolation:isolate}
.bg,.layer{position:absolute;inset:0}
.star{position:absolute;border-radius:50%;background:#fff;animation:tw 3.2s ease-in-out infinite}
@keyframes tw{0%,100%{opacity:.25}50%{opacity:1}}
.moon{position:absolute;right:32%;top:8%;width:calc(var(--u)*90);height:calc(var(--u)*90);border-radius:50%;box-shadow:calc(var(--u)*-18) calc(var(--u)*10) 0 0 #f8fafc;transform:rotate(-20deg)}
.sun{position:absolute;right:32%;top:7%;width:calc(var(--u)*130);height:calc(var(--u)*130);border-radius:50%;background:radial-gradient(circle,#fff7c2 0%,#fde047 45%,rgba(253,224,71,0) 70%);animation:glow 6s ease-in-out infinite}
.sun.low{top:auto;bottom:22%;right:14%;background:radial-gradient(circle,#ffe4b5 0%,#fb923c 45%,rgba(251,146,60,0) 70%)}
@keyframes glow{50%{transform:scale(1.08)}}
.cloud{position:absolute;left:-35%;border-radius:999px;background:#fff;opacity:.55;animation:drift linear infinite}
.night .cloud{background:#9aa3d8;opacity:.16}
.cloud::before,.cloud::after{content:'';position:absolute;background:inherit;border-radius:50%}
.cloud::before{width:55%;height:150%;left:15%;top:-60%}
.cloud::after{width:40%;height:120%;left:48%;top:-40%}
@keyframes drift{to{left:130%}}
.info{position:relative;box-sizing:border-box;height:100%;min-height:inherit;padding:calc(var(--u)*44) calc(var(--u)*60) calc(var(--u)*112);display:flex;flex-direction:column;justify-content:space-between;gap:calc(var(--u)*20);text-shadow:0 2px 12px rgba(0,0,0,.35)}
.top{display:flex;flex-wrap:wrap;justify-content:space-between;align-items:flex-start;gap:calc(var(--u)*20)}
.clock{font-size:calc(var(--u)*170);font-weight:500;line-height:1;letter-spacing:-.04em;font-variant-numeric:tabular-nums}
.date{font-size:max(13px,calc(var(--u)*27));margin-top:calc(var(--u)*8)}
.wx{background:rgba(10,20,45,.34);border:1px solid rgba(255,255,255,.22);border-radius:calc(var(--u)*22);padding:calc(var(--u)*16) calc(var(--u)*24);font-size:max(12px,calc(var(--u)*20));cursor:pointer}
.wx b{display:block;font-size:calc(var(--u)*60);font-weight:600;line-height:1.1}
.cards{display:grid;grid-auto-flow:column;grid-auto-columns:minmax(0,1fr);gap:calc(var(--u)*18);text-shadow:none}
.cards.fit{grid-auto-flow:row;grid-template-columns:repeat(auto-fit,minmax(min(100%,calc(var(--u)*250)),1fr))}
.panel{display:flex;flex-direction:column;gap:calc(var(--u)*6);min-width:0;background:rgba(10,20,45,.4);border:1px solid rgba(255,255,255,.22);border-radius:calc(var(--u)*24);padding:calc(var(--u)*22) calc(var(--u)*26);color:#fff}
.panel small{font-size:max(11px,calc(var(--u)*18));letter-spacing:.1em;text-transform:uppercase;opacity:.85;overflow:hidden;text-overflow:ellipsis;white-space:nowrap}.panel b{font-size:max(14px,calc(var(--u)*30));font-weight:600;line-height:1.25;overflow:hidden;display:-webkit-box;-webkit-box-orient:vertical;-webkit-line-clamp:2}.panel span{font-size:max(13px,calc(var(--u)*25));opacity:.9;overflow:hidden;text-overflow:ellipsis;white-space:nowrap}
.faces{display:flex;align-items:center}.faces img,.faces i{flex:none;box-sizing:border-box;width:calc(var(--u)*52);height:calc(var(--u)*52);margin-right:calc(var(--u)*-14);border-radius:50%;border:2px solid #fff;object-fit:cover;background:#4a6fa5;display:grid;place-items:center;font-style:normal;font-weight:600;font-size:calc(var(--u)*26)}.panel .names{white-space:normal;line-height:1.25;display:-webkit-box;-webkit-box-orient:vertical;-webkit-line-clamp:2}
.warn{padding:16px;position:relative}
[hidden]{display:none!important}
@media (prefers-reduced-motion:reduce){.star,.sun,.cloud{animation:none}.cloud{left:var(--rest)}}`;

const DEFAULTS={flyovers:true,lightning:true,snowman:true,fireworks:['new_year','bonfire_night'],sun_entity:'sun.sun',show_clock:true,show_date:true,show_weather:true,cleaner:true,dry:true,character:'person',seasonal:true,visit_min:5,visit_max:10,intensity:1,demo:'off',show_fps:false};
const DEMOS=['off','cycle','rain','pour','storm','snow','blizzard','sleet','fog','wind','rainbow',...DRY,'thaw','fireworks'];
/* Turns card settings into options for create(). */
const sceneOptions=c=>{c=Object.assign({},DEFAULTS,c);const lo=Number(c.visit_min)||5;return{cleaner:c.cleaner!==false,dry:c.dry!==false,flyovers:c.flyovers!==false,lightning:c.lightning!==false,snowman:c.snowman!==false,fireworks:[].concat(c.fireworks||[]),character:c.character,random_from:c.random_from,seasonal:c.seasonal!==false,skin:c.skin,hair:c.hair,raincoat:c.raincoat,winter_coat:c.winter_coat,jumper:c.jumper,
  reactions:c.reactions||[],
  visits:[lo,Math.max(lo,Number(c.visit_max)||10)],intensity:clamp(Number(c.intensity)||1,.3,2),wind:c.wind_threshold?Number(c.wind_threshold):null,demo:c.demo!=='off'&&DEMOS.includes(c.demo)?c.demo:false,fps:!!c.show_fps}};
/* A small picture of a character for the settings form. */
const pictures={};
const picture=who=>{if(pictures[who])return pictures[who];const c=cv(200,200),g=c.getContext('2d');g.fillStyle='#7f9ab8';g.beginPath();g.roundRect(0,0,200,200,24);g.fill();
  if(who==='random'){g.fillStyle='#fff';g.font='600 120px sans-serif';g.textAlign='center';g.fillText('?',100,142)}else{g.setTransform(.66,0,0,.66,34,-338);portrait(g,who,'wind')}return pictures[who]=c.toDataURL()};

/* The sky that goes with a demo scene: the weather condition, and the time of day if it needs one. */
const demoSky=k=>({cond:{rain:'rainy',pour:'pouring',storm:'lightning-rainy',snow:'snowy',blizzard:'snowy',sleet:'snowy-rainy',fog:'fog',wind:'partlycloudy',rainbow:'partlycloudy',thaw:'partlycloudy',sun:'sunny',stars:'clear-night',fireworks:'clear-night'}[k]||'cloudy',phase:/^(sun|rainbow|thaw)$/.test(k)?'day':/^(stars|fireworks)$/.test(k)?'night':''});

class WeatherCleanerCard extends HTMLElement{
  static getStubConfig(hass){return{entity:Object.keys(hass.states).find(e=>e.startsWith('weather.'))||'weather.home'}}
  static getConfigForm(){
    const flag=name=>({name,selector:{boolean:{}}}),num=(name,min,max,step,unit)=>({name,selector:{number:{min,max,step,mode:'box',unit_of_measurement:unit}}});
    const labels={entity:'Weather entity',height:'Height (for example 100vh)',show_clock:'Show clock',show_date:'Show date',show_weather:'Show temperature and condition',cleaner:'Show the cleaner',dry:'Visits on dry days',flyovers:'Things in the sky',lightning:'Lightning flashes',snowman:'Snowman when it snows',fireworks:'Fireworks',character:'Who comes to clean',random_from:'Random picks from',seasonal:'Seasonal guests',skin:'Skin colour',hair:'Hair colour',raincoat:'Raincoat colour',winter_coat:'Winter coat colour',jumper:'Jumper colour',visit_min:'Shortest time between visits',visit_max:'Longest time between visits',intensity:'Amount of weather',wind_threshold:'Wind speed that brings leaves',demo:'Demo',show_fps:'Show speed (frames per second)'};
    const names=list=>list.map(value=>({value,label:NAMES[value]||'Random'})),paint=name=>({name,selector:{color_rgb:{}}});
    const help={fireworks:'On dark, dry evenings. For another date, type the month and day, such as 07-14.',seasonal:'Santa in December, the Easter Bunny at Easter and a ghost at Halloween, taking turns with your choice.',random_from:'Leave empty for everyone but the seasonal guests.',wind_threshold:'In the unit your weather entity uses. Leave empty for 20 mph.',demo:'Shows a scene whatever the real weather is.'};
    return{schema:[{name:'entity',required:true,selector:{entity:{filter:{domain:'weather'}}}},{name:'height',selector:{text:{}}},
      {type:'grid',name:'',schema:[flag('show_clock'),flag('show_date'),flag('show_weather'),flag('cleaner'),flag('dry'),flag('flyovers'),flag('lightning'),flag('snowman'),num('visit_min',.25,120,.25,'min'),num('visit_max',.25,240,.25,'min'),num('intensity',.3,2,.1),num('wind_threshold',1,200,1),{name:'demo',selector:{select:{mode:'dropdown',options:DEMOS}}},flag('show_fps')]},
      {name:'fireworks',selector:{select:{multiple:true,custom_value:true,options:Object.entries(PARTIES).map(([value,label])=>({value,label}))}}},
      {type:'expandable',name:'',title:'Character',schema:[{name:'character',selector:{select:{mode:'box',box_max_columns:3,options:names([...Object.keys(NAMES),'random']).map(x=>({...x,image:{src:picture(x.value)}}))}}},{name:'random_from',selector:{select:{multiple:true,options:names(Object.keys(NAMES))}}},flag('seasonal'),paint('skin'),paint('hair'),paint('raincoat'),paint('winter_coat'),paint('jumper')]}],
      computeLabel:s=>labels[s.name],computeHelper:s=>help[s.name]};
  }
  constructor(){super();this.attachShadow({mode:'open'})}
  setConfig(config){
    if(!config||!config.entity||!String(config.entity).startsWith('weather.'))throw new Error('Set "entity" to a weather entity, such as weather.home');
    const c=Object.assign({},DEFAULTS,config);
    if(c.demo===false)c.demo='off';if(c.demo===true)c.demo='cycle';
    if(!DEMOS.includes(c.demo))throw new Error('"demo" must be one of: '+DEMOS.join(', '));
    if(c.cards!==undefined&&!Array.isArray(c.cards))throw new Error('"cards" must be a list of cards');
    if(c.character!=='random'&&!NAMES[c.character])throw new Error('"character" must be random or one of: '+Object.keys(NAMES).join(', '));
    if(c.random_from!=null&&(!Array.isArray(c.random_from)||c.random_from.some(n=>!NAMES[n])))throw new Error('"random_from" must be a list from: '+Object.keys(NAMES).join(', '));
    for(const k of['skin','hair','raincoat','winter_coat','jumper'])if(c[k]!=null&&!colour(c[k]))throw new Error(`"${k}" must be a colour such as "#ffc61a"`);
    for(const k of['visit_min','visit_max','intensity'])if(!(Number(c[k])>0))throw new Error(`"${k}" must be a number above 0`);
    if(c.wind_threshold!=null&&!(Number(c.wind_threshold)>0))throw new Error('"wind_threshold" must be a number above 0');
    for(const x of[].concat(c.fireworks||[]))if(!PARTIES[x]&&!/^(0[1-9]|1[0-2])-([0-2]\d|3[01])$/.test(x))throw new Error('"fireworks" must be a list of: '+Object.keys(PARTIES).join(', ')+', or dates such as "07-14"');
    for(const[k,key,list]of[['panels','show',PANELS],['reactions','do',ACTS]]){if(c[k]==null)continue;if(!Array.isArray(c[k]))throw new Error(`"${k}" must be a list`);for(const x of c[k])if(!x||!list[x[key]])throw new Error(`"${key}" in ${k} must be one of: ${Object.keys(list).join(', ')}`)}
    this._config=c;this._build();if(this._hass)this._update(true);
  }
  set hass(hass){
    const old=this._hass;this._hass=hass;(this._cards||[]).forEach(c=>{c.hass=hass});
    if(!this._config)return;const{entity,sun_entity}=this._config;this._panels(old);this._scene.home(hass);
    if(!old||old.states[entity]!==hass.states[entity]||old.states[sun_entity]!==hass.states[sun_entity]||old.locale!==hass.locale)this._update();
  }
  get hass(){return this._hass}
  getCardSize(){return 7}
  getGridOptions(){return{columns:'full',rows:8,min_columns:6,min_rows:4}}
  connectedCallback(){this._timer=setInterval(()=>this._tick(),1000);if(this._config){this._attach();if(this._hass){this._update();this._scene.home(this._hass)}}}
  disconnectedCallback(){clearInterval(this._timer);if(this._ro)this._ro.disconnect();if(this._scene)this._scene.stop()}

  _build(){
    const c=this._config,root=this.shadowRoot;if(this._scene)this._scene.stop();
    root.innerHTML=`<style>${CSS}</style><ha-card><div class="bg"></div><div class="layer"></div>
      <div class="info"><div class="top"><div><div class="clock"></div><div class="date"></div></div><div class="wx" role="button" tabindex="0"><b></b><span></span></div></div><div class="cards" hidden></div></div></ha-card>`;
    const q=s=>root.querySelector(s);
    this._el={card:q('ha-card'),bg:q('.bg'),layer:q('.layer'),info:q('.info'),clock:q('.clock'),date:q('.date'),wx:q('.wx'),temp:q('.wx b'),cond:q('.wx span'),cards:q('.cards')};
    if(c.height)this._el.card.style.height=typeof c.height==='number'?c.height+'px':String(c.height);
    this._el.clock.hidden=!c.show_clock;this._el.date.hidden=!c.show_date;this._el.wx.hidden=!c.show_weather;
    const more=()=>this.dispatchEvent(new CustomEvent('hass-more-info',{detail:{entityId:c.entity},bubbles:true,composed:true}));
    this._el.wx.onclick=more;this._el.wx.onkeydown=e=>{if(e.key==='Enter')more()};
    this._key='';this._time='';
    this._demo='';const scene=this._scene=create(Object.assign(sceneOptions(c),{onshow:k=>setTimeout(()=>{if(scene===this._scene&&this._hass){this._demo=k;this._update()}})}));
    this._shown='';this._panels();this._loadCards(c.cards);if(this.isConnected)this._attach();
  }
  _attach(){
    const{card,info}=this._el,fit=()=>card.style.setProperty('--u',card.clientHeight/800+'px');
    if(this._ro)this._ro.disconnect();
    if(window.ResizeObserver){this._ro=new ResizeObserver(fit);this._ro.observe(card)}fit();
    this._scene.attach(card,info);
  }
  async _loadCards(list){
    this._cards=[];if(!list||!list.length||!window.loadCardHelpers)return;
    const box=this._el.cards,helpers=await window.loadCardHelpers();
    if(box!==this._el.cards)return; /* the settings changed while the helpers loaded */
    this._cards=list.map(x=>{const el=helpers.createCardElement(x);if(this._hass)el.hass=this._hass;box.appendChild(el);return el});box.hidden=false;
  }
  _clock(d){
    const l=this._hass.locale||{},zone=l.time_zone==='server'&&this._hass.config?this._hass.config.time_zone:undefined;return d.toLocaleTimeString(l.language||navigator.language,{hour:'2-digit',minute:'2-digit',hour12:{'12':true,'24':false}[l.time_format],timeZone:zone});
  }
  /* Fills in the panels, when something they show has changed. */
  _panels(old){
    const h=this._hass,list=this._config.panels||[],box=this._el&&this._el.cards;if(!h||!box||!list.length)return;
    if(old&&!list.some(x=>(ids(x).length?ids(x):Object.keys(h.states).filter(i=>dom(i)==='person')).some(i=>old.states[i]!==h.states[i])))return;
    const all=list.map(x=>panel(x,h,this)),key=all.join('|');if(key===this._shown)return;this._shown=key;
    box.querySelectorAll(':scope>.panel').forEach(e=>e.remove());box.classList.add('fit');
    box.insertAdjacentHTML('afterbegin',all.filter(Boolean).map(t=>`<div class="panel">${t}</div>`).join(''));box.hidden=!box.children.length;
  }
  _phase(){
    const sun=this._hass.states[this._config.sun_entity],up=sun?Number(sun.attributes.elevation):NaN;
    if(isNaN(up)){const h=new Date().getHours();return h<7||h>=19?'night':'day'}
    return up<-6?'night':up<8?(sun.attributes.rising?'dawn':'dusk'):'day';
  }
  _update(){
    const h=this._hass,st=h.states[this._config.entity],e=this._el;
    if(!st){e.temp.textContent='--';e.cond.textContent=`${this._config.entity} not found`;this._sky(this._phase(),'');this._scene.set('',0);return this._tick()}
    const a=st.attributes,t=Number(a.temperature);
    e.temp.textContent=a.temperature==null||isNaN(t)?'--':Math.round(t)+'°';
    e.cond.textContent=h.formatEntityState?h.formatEntityState(st):st.state;
    this._sky(this._phase(),st.state);this._scene.set(st.state,a.wind_speed,a.wind_speed_unit,this._phase()==='night');this._tick();
  }
  _sky(phase,cond){
    if(this._config.demo!=='off'){const d=demoSky(this._demo||this._config.demo);cond=d.cond;phase=d.phase||phase}
    const key=phase+cond;if(key===this._key)return;this._key=key;
    const wet=!!SCENES[cond],few=cond==='partlycloudy',cloudy=wet||few||/cloudy|fog|windy|exceptional/.test(cond),out=[];
    this._el.bg.style.background=phase==='day'&&/lightning/.test(cond)?SKY.storm:phase==='day'&&(wet||cond==='cloudy'||cond==='fog')?SKY.grey:SKY[phase];
    this._el.layer.className='layer '+phase;
    if(phase==='night'&&!wet){for(let i=0;i<40;i++){const r=i%5?1.3:2.2;out.push(`<i class="star" style="left:${i*97%100}%;top:${i*53%55}%;width:${r}px;height:${r}px;animation-delay:${i%7*.6}s"></i>`)}if(!cloudy||few)out.push('<i class="moon"></i>')}
    if((!cloudy||few)&&phase!=='night')out.push(`<i class="sun${phase==='day'?'':' low'}"></i>`);
    if(cloudy)for(let i=0;i<(few?3:6);i++){const w=260+i*70%220;out.push(`<i class="cloud" style="--rest:${i*17}%;top:${6+i*11%40}%;width:calc(var(--u)*${w});height:calc(var(--u)*${w*.32|0});animation-duration:${70+i*17}s;animation-delay:${-i*23}s"></i>`)}
    this._el.layer.innerHTML=out.join('');
  }
  _tick(){
    if(!this._hass||!this._el)return;
    const day=new Date().toDateString();if(this._day&&day!==this._day)this._panels();this._day=day;
    const now=new Date(),l=this._hass.locale||{},lang=l.language||navigator.language,zone=l.time_zone==='server'&&this._hass.config?this._hass.config.time_zone:undefined;
    const twelve={'12':true,'24':false}[l.time_format],text=now.toLocaleTimeString(lang,{hour:'2-digit',minute:'2-digit',hour12:twelve,timeZone:zone}).replace(/\s?[AP]\.?M\.?$/i,'');
    if(text===this._time)return;this._time=text;
    this._el.clock.textContent=text;this._el.date.textContent=now.toLocaleDateString(lang,{weekday:'long',day:'numeric',month:'long',timeZone:zone});
  }
}
/* ================= the screen saver =================
   Lives alongside Home Assistant's pages rather than on one, so it can cover any dashboard.
   Each browser remembers whether it is switched on. The settings are read from the setup card on its
   dashboard, so changing them there reaches every device. */
const SETUP='weather-cleaner-screensaver',STORE='weather-cleaner-screensaver';
/* The setup card's settings, read from the dashboard it is on, or null if it is not there. */
async function readSetup(hass,dashboard){
  return findSetup(await hass.callWS({type:'lovelace/config',url_path:dashboard}));
}
function findSetup(x){
  if(!x||typeof x!=='object')return null;if(x.type==='custom:'+SETUP)return x;
  for(const v of Object.values(x)){const hit=findSetup(v);if(hit)return hit}return null;
}
const Saver={
  view:null,config:null,last:Date.now(),
  ha(){const el=document.querySelector('home-assistant');return el&&el.hass},
  read(){try{return JSON.parse(localStorage.getItem(STORE))||{}}catch(e){return{}}},
  write(v){try{localStorage.setItem(STORE,JSON.stringify(v));return true}catch(e){return false}},
  /* Settings that belong to this device only. */
  own(){try{return JSON.parse(localStorage.getItem(STORE+'-own'))||{}}catch(e){return{}}},
  setOwn(v){try{localStorage.setItem(STORE+'-own',JSON.stringify(v));return true}catch(e){return false}},
  isOn(){return !!this.read().on},
  turnOn(config){const page=location.pathname.split('/')[1];this.last=Date.now();this.config=null;return this.write({on:true,dashboard:page==='lovelace'?null:page,config})},
  /* `asked` remembers a choice to leave this device off, so the setup card stops asking. */
  turnOff(asked){this.config=null;this.write({on:false,asked:!!asked})},

  /* Reads the settings again from the dashboard. If the setup card has gone, the screen saver switches itself off. */
  async refresh(){
    const saved=this.read(),hass=this.ha();if(!saved.on)return null;
    if(hass&&hass.callWS)try{
      saved.config=await readSetup(hass,saved.dashboard);if(!saved.config){this.turnOff();return null}
      this.write(saved);
    }catch(e){if(e&&e.code==='config_not_found'){this.turnOff();return null}/* offline or no access: carry on with the last known settings */}
    return this.config=Object.assign({},saved.config,this.own());
  },

  /* A doorbell or similar: on, ringing, or an event entity that has just fired. */
  calls(hass){return[].concat(this.config&&this.config.wake_entities||[]).map(id=>{const s=hass.states[id];return s&&!/^(off|idle|unavailable|unknown)$/.test(s.state)?id+s.state:''})},

  async tick(){
    const hass=this.ha();if(!hass)return;
    if(this.view){
      if(this.card.hass!==hass)this.card.hass=hass;
      const now=this.calls(hass);if(now.some((c,i)=>c&&c!==this.heard[i]))this.stop();this.heard=now;return;
    }
    if(this.busy||!this.isOn())return;
    if(!this.config){this.busy=true;try{await this.refresh()}finally{this.busy=false}if(!this.config)return}
    if(this.calls(hass).some(c=>/on$|ringing$/.test(c)))this.last=Date.now();
    if(document.hidden||document.fullscreenElement||/[?&]edit=1/.test(location.search)){this.last=Date.now();return}
    if(Date.now()-this.last<(Number(this.config.start_after)||5)*60000)return;
    this.busy=true;try{const c=await this.refresh();if(c&&Date.now()-this.last>1000)this.start(c)}finally{this.busy=false}
  },

  start(config){
    const hass=this.ha();if(this.view||!hass)return;
    const box=document.createElement('dialog'),card=document.createElement('weather-cleaner-card');
    try{card.setConfig(Object.assign({},config,{height:'100%'}))}catch(e){console.error('Weather Cleaner screen saver:',e.message);this.last=Date.now();return}
    box.setAttribute('aria-label','Screen saver. Tap to close.');
    box.style.cssText='position:fixed;inset:0;width:100vw;height:100vh;max-width:none;max-height:none;margin:0;padding:0;border:0;outline:0;overflow:hidden;background:#000;z-index:2147483000;opacity:0;transition:opacity .6s;cursor:none;touch-action:none';
    card.style.setProperty('--ha-card-border-radius','0');card.hass=hass;box.appendChild(card);
    /* Everything stops here, so the tap that closes the screen saver never reaches the dashboard. */
    let from=null;const born=Date.now(),eat=e=>{e.stopPropagation();if(e.cancelable)e.preventDefault()};
    for(const n of['pointerdown','mousedown','mouseup','touchstart','touchend','dblclick','contextmenu','wheel'])box.addEventListener(n,eat,{capture:true,passive:false});
    box.addEventListener('pointerup',e=>{eat(e);setTimeout(()=>this.stop(),350)},true);
    for(const n of['click','keydown','cancel','wheel'])box.addEventListener(n,e=>{eat(e);this.stop()},{capture:true,passive:false});
    box.addEventListener('pointermove',e=>{if(e.pointerType!=='mouse'||Date.now()-born<1000)return;from=from||[e.clientX,e.clientY];if(Math.hypot(e.clientX-from[0],e.clientY-from[1])>12)this.stop()},true);
    document.body.appendChild(box);
    /* A modal dialog also covers any Home Assistant dialog that was left open. */
    if(box.showModal)box.showModal();else box.setAttribute('open','');
    this.view=box;this.card=card;this.config=this.config||config;this.heard=this.calls(hass);
    requestAnimationFrame(()=>requestAnimationFrame(()=>{box.style.opacity=1}));
  },
  stop(){
    const box=this.view;this.last=Date.now();if(!box||box.leaving)return;
    box.leaving=true;box.style.opacity=0;box.style.transitionDuration='.3s';
    setTimeout(()=>{if(box.close&&box.open)box.close();box.remove();this.view=this.card=null;this.last=Date.now()},320);
  },
  listen(){
    const seen=()=>{this.last=Date.now()};
    for(const n of['pointerdown','pointermove','keydown','wheel','touchstart'])window.addEventListener(n,seen,{capture:true,passive:true});
    setInterval(()=>this.tick(),1000);
  }
};

/* ================= the settings page =================
   One card with everything on it. Shared settings are saved in the dashboard itself, so only admins can change them.
   Settings "just for this device" are kept in the browser and win over the shared ones. */
const UI={scope:'all',scene:'rain',more:false}; /* survives the card being rebuilt after each save */
const CHOICES={
  start_after:['Starts after',[[1,'1 min'],[2,'2 min'],[5,'5 min'],[10,'10 min'],[15,'15 min'],[30,'30 min']]],
  visits:['Someone visits',[[[.75,1.5],'Very often'],[[2,4],'Often'],[[5,10],'Normally'],[[15,30],'Rarely']]],
  intensity:['Amount of weather',[[.5,'Light'],[1,'Normal'],[1.6,'Heavy']]]};
const SWITCHES={cleaner:'Someone comes to clean',dry:'Visits on dry days too',flyovers:'Things in the sky',lightning:'Lightning flashes',snowman:'Snowman when it snows',seasonal:'Seasonal guests',show_clock:'Clock',show_date:'Date',show_weather:'Temperature'};
const PAINTS={skin:['Skin','#f7c9a0'],hair:['Hair','#b5531f'],raincoat:['Raincoat','#ffc61a'],winter_coat:['Winter coat','#d63d3d'],jumper:['Jumper','#2c8f94']};
const SETUP_CSS=`
ha-card{display:block;padding:16px;color:var(--primary-text-color);container-type:inline-size}
.live{--ha-card-border-radius:12px;--wc-min-height:0;aspect-ratio:16/9;display:block;border-radius:12px;overflow:hidden}
h3{font-size:16px;font-weight:500;margin:24px 0 10px}p{margin:6px 0 0;color:var(--secondary-text-color);line-height:1.45;font-size:14px}
button,select,input{font:inherit;color:inherit}button{cursor:pointer}
button:focus-visible,input:focus-visible,select:focus-visible,summary:focus-visible{outline:2px solid var(--primary-color);outline-offset:2px}
.row{display:flex;flex-wrap:wrap;gap:8px;align-items:center}.row.gap{margin-top:12px}
.chip{min-height:44px;padding:6px 16px;border-radius:22px;border:1px solid var(--divider-color);background:none}
.chip[aria-pressed=true]{background:var(--primary-color);border-color:var(--primary-color);color:var(--text-primary-color,#fff)}
.chip:disabled{opacity:.45;cursor:default}
.scope{display:grid;grid-template-columns:1fr 1fr;gap:4px;padding:4px;border-radius:26px;background:var(--secondary-background-color)}
.scope .chip{border-color:transparent}.scope+.row{margin-top:10px;justify-content:space-between}.scope+.row p{margin:0;flex:1 1 240px}
.who{display:grid;grid-template-columns:repeat(auto-fill,minmax(88px,1fr));gap:8px}
.who button{padding:5px 5px 8px;border-radius:14px;border:2px solid var(--divider-color);background:none;font-size:14px;line-height:1.2}
.who button[aria-pressed=true]{border-color:var(--primary-color);background:color-mix(in srgb,var(--primary-color) 16%,transparent)}
.who img{display:block;width:100%;border-radius:9px;margin-bottom:6px}
.field{display:grid;grid-template-columns:minmax(0,1fr);gap:8px;padding:12px 0;border-top:1px solid var(--divider-color)}
@container(min-width:560px){.field{grid-template-columns:170px minmax(0,1fr);align-items:center}.who{grid-template-columns:repeat(5,minmax(0,1fr))}.who img{max-width:104px;margin:0 auto 6px}}
.switch{display:flex;align-items:center;justify-content:space-between;gap:12px;min-height:48px;border-top:1px solid var(--divider-color);cursor:pointer}
.switch input{appearance:none;-webkit-appearance:none;margin:0;flex:none;width:46px;height:26px;border-radius:13px;background:var(--disabled-text-color,#888);position:relative;cursor:pointer;transition:background .15s}
.switch input::after{content:'';position:absolute;left:3px;top:3px;width:20px;height:20px;border-radius:50%;background:#fff;transition:transform .15s}
.switch input:checked{background:var(--primary-color)}.switch input:checked::after{transform:translateX(20px)}
.device{margin-bottom:16px;padding:4px 14px 12px;border-radius:12px;background:var(--secondary-background-color)}.device:has(#ask:not([hidden])){padding:16px;background:color-mix(in srgb,var(--primary-color) 14%,transparent);box-shadow:inset 0 0 0 2px var(--primary-color)}#ask h3{margin:0;font-size:20px}#ask p{font-size:16px;color:inherit;margin:6px 0 14px}.go{background:var(--primary-color);border-color:var(--primary-color);color:var(--text-primary-color,#fff);font-weight:500}.device .switch{border:0;font-weight:500}
details{margin-top:20px;border-top:1px solid var(--divider-color)}summary{min-height:48px;display:flex;align-items:center;cursor:pointer;font-weight:500}summary::before{content:'›';width:20px;font-size:22px;transition:transform .15s}details[open] summary::before{transform:rotate(90deg) translate(2px,4px)}
.box{min-height:44px;padding:6px 12px;border-radius:10px;border:1px solid var(--divider-color);background:var(--card-background-color,transparent);max-width:100%;min-width:0}
.item{display:grid;gap:10px;padding:14px;margin-bottom:10px;border-radius:12px;background:var(--secondary-background-color)}.item .top{display:flex;align-items:center;justify-content:space-between;gap:8px;font-weight:500}.item .box{width:100%;box-sizing:border-box}.item label{display:grid;gap:4px;font-size:14px;color:var(--secondary-text-color)}.item label .box{font-size:16px;color:var(--primary-text-color)}.item .two{display:grid;gap:10px}
@container(min-width:560px){.item .two{grid-template-columns:1fr 1fr}}.hint{margin:0 0 12px}.item .chip{background:var(--card-background-color,transparent)}
.paint{display:flex;align-items:center;gap:8px;margin-right:8px}.paint input{width:44px;height:44px;padding:3px;border:1px solid var(--divider-color);border-radius:10px;background:none}
.said{position:sticky;bottom:12px;width:fit-content;max-width:100%;margin:14px auto 0;padding:10px 18px;border-radius:22px;background:var(--primary-text-color);color:var(--card-background-color,#111)}.said:empty{display:none}#wind{width:96px}[hidden]{display:none!important}`;

/* The dashboard that is open, so a save goes through Home Assistant's own editor and it does not ask for a refresh. */
function openDashboard(){
  const deep=(el,want,n=0)=>{if(!el||n>9)return null;for(const c of[...(el.shadowRoot?el.shadowRoot.children:[]),...el.children]){if(c.localName===want)return c;if(/^(home-assistant-main|ha-drawer|partial-panel-resolver|ha-panel-lovelace|app-drawer-layout)$/.test(c.localName)){const hit=deep(c,want,n+1);if(hit)return hit}}return null};
  const root=deep(document.querySelector('home-assistant'),'hui-root');return root&&root.lovelace;
}
async function saveSetup(hass,dashboard,patch){
  const page=JSON.parse(JSON.stringify(await hass.callWS({type:'lovelace/config',url_path:dashboard,force:true}))),card=findSetup(page);
  if(!card)throw new Error('The settings card is not on this dashboard any more.');
  for(const[k,v]of Object.entries(patch))if(v===undefined)delete card[k];else card[k]=v;
  const open=openDashboard();
  if(open&&open.saveConfig&&(open.urlPath||null)===dashboard)await open.saveConfig(page);else await hass.callWS({type:'lovelace/config/save',url_path:dashboard,config:page});
}

class WeatherCleanerSetup extends HTMLElement{
  static getStubConfig(hass){return{entity:WeatherCleanerCard.getStubConfig(hass).entity,start_after:5}}
  static getConfigForm(){
    const f=WeatherCleanerCard.getConfigForm(),label=f.computeLabel,help=f.computeHelper;
    return{schema:[f.schema[0],{name:'start_after',selector:{number:{min:.5,max:240,step:.5,mode:'box',unit_of_measurement:'min'}}},{name:'wake_entities',selector:{entity:{multiple:true}}},...f.schema.slice(2)],
      computeLabel:s=>({start_after:'Start after no touch for',wake_entities:'Close when one of these goes off'}[s.name]||label(s)),
      computeHelper:s=>({wake_entities:'For example a doorbell sensor.'}[s.name]||help(s))};
  }
  constructor(){super();this.attachShadow({mode:'open'});this._patch={}}
  setConfig(config){
    if(config&&config.start_after!=null&&!(Number(config.start_after)>0))throw new Error('"start_after" must be a number of minutes above 0');
    document.createElement('weather-cleaner-card').setConfig(config); /* same checks as the card */
    this._config=config;if(!this._live)this._build();this._sync();
  }
  set hass(h){const first=!this._hass;this._hass=h;if(this._live)this._live.hass=h;if(first&&this._live)this._sync()}
  getCardSize(){return 14}
  getGridOptions(){return{columns:'full',min_columns:6}}

  _admin(){return !this._hass||!this._hass.user||this._hass.user.is_admin}
  _scope(){return this._admin()?UI.scope:'this'}
  /* What the controls show: the shared settings, or those with this device's own on top. */
  _values(){return Object.assign({},DEFAULTS,{start_after:5},this._config,this._scope()==='this'?Saver.own():{})}

  _build(){
    const chips=(k,list)=>list.map(([v,l],i)=>`<button class="chip" data-k="${k}" data-i="${i}">${l}</button>`).join(''),faces=(k,list)=>list.map(n=>`<button data-${k}="${n}"><img alt="" src="${picture(n)}">${NAMES[n]||'Random'}</button>`).join('');
    this.shadowRoot.innerHTML=`<style>${SETUP_CSS}</style><ha-card>
      <div class="device"><div id="ask"><h3>One more step: turn it on</h3><p>Adding this card doesn’t start the screen saver. Switch it on once on each tablet or computer that should have it.</p><div class="row"><button class="chip go" id="yes">Turn on for this device</button><button class="chip" id="no">Not this device</button></div></div>
        <label class="switch"><span>Screen saver on this device</span><input type="checkbox" id="on"></label><p id="state"></p></div>
      <div class="live"></div>
      <div class="row gap" role="group" aria-label="Try a scene">${[['rain','Rain'],['storm','Storm'],['snow','Snow'],['blizzard','Blizzard'],['fog','Fog'],['wind','Wind'],['rainbow','Rainbow'],['sun','Sunny'],['polish','Cloudy'],['stars','Clear night'],['thaw','Thaw'],['fireworks','Fireworks'],['off','Real weather']].map(([v,l])=>`<button class="chip" data-scene="${v}">${l}</button>`).join('')}<button class="chip" id="full">Full screen</button></div>
      <h3>Change settings for</h3>
      <div class="scope" role="group" aria-label="Which devices"><button class="chip" data-scope="all">All devices</button><button class="chip" data-scope="this">Just this device</button></div>
      <div class="row"><p id="note"></p><button class="chip" id="forget">Go back to shared settings</button></div>
      <h3>Who comes to clean</h3>
      <div class="who" role="group" aria-label="Character">${faces('who',[...Object.keys(NAMES),'random'])}</div>
      <div id="mix"><h3>Random picks from</h3><div class="row">${Object.entries(NAMES).map(([k,l])=>`<button class="chip" data-mix="${k}">${l}</button>`).join('')}</div></div>
      <h3>How it behaves</h3>
      ${Object.entries(CHOICES).map(([k,[l,list]])=>`<div class="field"><span>${l}</span><div class="row" role="group" aria-label="${l}">${chips(k,list)}<span data-custom="${k}"></span></div></div>`).join('')}
      ${Object.entries(SWITCHES).map(([k,l])=>`<label class="switch"><span>${l}</span><input type="checkbox" data-flag="${k}"></label>`).join('')}
      <div class="field"><span>Fireworks</span><div class="row" role="group" aria-label="Fireworks on">${Object.entries(PARTIES).map(([k,l])=>`<button class="chip" data-party="${k}">${l}</button>`).join('')}</div></div>
      <h3>Panels along the bottom</h3><p class="hint">Little boxes of information under the clock. Add up to four.</p>
      <div id="panels"></div><div class="row" role="group" aria-label="Add a panel">${Object.entries(PANELS).map(([k,l])=>`<button class="chip" data-add="panels" data-kind="${k}">+ ${l}</button>`).join('')}</div>
      <h3>Bring news from home</h3><p class="hint">Someone comes on with the news when one of these happens.</p>
      <div id="reactions"></div><div class="row" role="group" aria-label="Add some news">${Object.entries(ACTS).map(([k,l])=>`<button class="chip" data-add="reactions" data-kind="${k}">+ ${l}</button>`).join('')}</div>
      <datalist id="l-person"></datalist><datalist id="l-calendar"></datalist><datalist id="l-media_player"></datalist><datalist id="l-any"></datalist>
      <details><summary>More settings</summary>
        <div class="field"><label for="entity">Weather from</label><select class="box" id="entity"></select></div>
        <div class="field"><label for="wind">Leaves blow from</label><div class="row"><input class="box" id="wind" type="number" min="1" max="200" placeholder="20"><span id="unit"></span></div></div>
        <div class="field"><label for="wake">Close when this goes off</label><div class="row" id="wakes"></div><span></span><input class="box" id="wake" list="wakelist" placeholder="Add a doorbell or sensor"><datalist id="wakelist"></datalist></div>
        <div class="field"><span>Little person’s colours</span><div class="row">${Object.entries(PAINTS).map(([k,[l]])=>`<label class="paint"><input type="color" data-paint="${k}">${l}</label>`).join('')}<button class="chip" id="plain">Reset colours</button></div></div>
        <label class="switch"><span>Show the speed, for testing a device</span><input type="checkbox" data-flag="show_fps"></label>
      </details>
      <p class="said" role="status"></p></ha-card>`;
    const root=this.shadowRoot,$=i=>root.getElementById(i);
    this._live=document.createElement('weather-cleaner-card');
    root.querySelector('ha-card').onclick=e=>{
      const b=e.target.closest('button');if(!b)return;const d=b.dataset,v=this._values();
      if(d.scene){UI.scene=d.scene;this._sync()}
      else if(d.add){const key=d.add==='panels'?'show':'do',now=[].concat(v[d.add]||[]);if(d.add==='panels'&&now.length>3)return this._say('Four panels is the most that fit.');this._change({[d.add]:[...now,{[key]:d.kind}]})}
      else if(d.del)this._edit(b,()=>null);
      else if(d.drop)this._edit(b,x=>{const left=ids(x).filter(i=>i!==d.drop);delete x.entity;delete x.entities;if(left.length>1)x.entities=left;else if(left.length)x.entity=left[0];return x});
      else if(d.try){const q=b.closest('.item').dataset,x=v.reactions[q.n],h=this._hass,st=ids(x).map(i=>h&&h.states[i]).find(Boolean);this._live.scrollIntoView({block:'center',behavior:'smooth'});this._live._scene.act(news(x,h||{states:{}},st),true)}
      else if(d.scope){UI.scope=d.scope;this._sync()}
      else if(d.party){const now=[].concat(v.fireworks||[]);this._change({fireworks:now.includes(d.party)?now.filter(x=>x!==d.party):[...now,d.party]})}
      else if(d.who)this._change({character:d.who},true);
      else if(d.mix){const now=v.random_from&&v.random_from.length?v.random_from:EVERYDAY,next=now.includes(d.mix)?now.filter(n=>n!==d.mix):[...now,d.mix];if(next.length)this._change({random_from:next},true);else this._say('Random needs at least one character.')}
      else if(d.k){const pick=CHOICES[d.k][1][d.i][0];this._change(d.k==='visits'?{visit_min:pick[0],visit_max:pick[1]}:{[d.k]:pick})}
      else if(d.wake)this._change({wake_entities:[].concat(v.wake_entities||[]).filter(x=>x!==d.wake)});
      else if(b.id==='yes'||b.id==='no'){this._switch(b.id==='yes');$('on').focus({preventScroll:true})}
      else if(b.id==='full')Saver.start(Object.assign({},this._config,Saver.own(),this._values(),{demo:UI.scene}));
      else if(b.id==='forget'){Saver.setOwn({});this._sync();this._say('This device follows the shared settings again.')}
      else if(b.id==='plain')this._change(Object.fromEntries(Object.keys(PAINTS).map(k=>[k,undefined])),true);
    };
    root.querySelector('ha-card').onchange=e=>{
      const t=e.target,d=t.dataset;
      if(t.id==='on')this._switch(t.checked);
      else if(d.more!==undefined){const id=t.value.trim();if(!id)return;if(!this._hass||!this._hass.states[id])return this._say(`${id} was not found.`);this._edit(t,x=>{const all=[...new Set(d.more==='many'?[...ids(x),id]:[id])];delete x.entity;delete x.entities;if(all.length>1)x.entities=all;else x.entity=all[0];return x})}
      else if(d.set)this._edit(t,x=>{if(t.value.trim())x[d.set]=t.value.trim();else delete x[d.set];return x});
      else if(d.flag)this._change({[d.flag]:t.checked});
      else if(d.paint)this._change({[d.paint]:t.value},true);
      else if(t.id==='entity')this._change({entity:t.value});
      else if(t.id==='wind')this._change({wind_threshold:Number(t.value)>0?Number(t.value):undefined});
      else if(t.id==='wake'){const id=t.value.trim(),had=[].concat(this._values().wake_entities||[]);if(this._hass&&this._hass.states[id]&&!had.includes(id)){t.value='';this._change({wake_entities:[...had,id]})}else if(id)this._say(`${id} was not found.`)}
    };
    root.querySelector('details').ontoggle=e=>{UI.more=e.target.open};
    root.querySelector('details').open=UI.more;
  }

  _say(text){this.shadowRoot.querySelector('.said').textContent=text||'';clearTimeout(this._hush);if(/^Saved|^This device/.test(text))this._hush=setTimeout(()=>this._say(''),4000)}

  /* Changes one panel or reaction, or takes it out if the change gives nothing. */
  _edit(el,f){const{list,n}=el.closest('.item').dataset,all=JSON.parse(JSON.stringify(this._values()[list]||[])),x=f(all[n]);if(x)all[n]=x;else all.splice(n,1);this._change({[list]:all.length||this._scope()==='this'?all:undefined})}
  /* The rows for panels and news. Only drawn again when one is added, taken out or given another entity, so typing is not interrupted. */
  _items(v){
    const h=this._hass,root=this.shadowRoot,name=id=>h&&h.states[id]?label(h.states[id]):id;if(!h)return;
    const from={people:'person',welcome:'person',event:'calendar',playing:'media_player',dance:'media_player'},many=['people','bins','welcome'];
    const ask={people:'Everyone is shown. Add people to choose',bins:'Add a bin sensor or calendar',event:'Choose a calendar',playing:'Choose a player',entity:'Choose a sensor',laundry:'Choose the washing machine’s sensor',parcel:'Choose a delivery sensor',welcome:'Add a person',dance:'Choose a player',sign:'Choose what sets it off'};
    for(const[list,kind,names]of[['panels','show',PANELS],['reactions','do',ACTS]]){
      const box=root.getElementById(list),all=v[list]||[],key=JSON.stringify(all.map(x=>[x[kind],ids(x)]))+Object.keys(h.states).length;if(box._key===key)continue;box._key=key;
      box.innerHTML=all.map((x,n)=>{const k=x[kind],has=ids(x),set=(f,l,p)=>`<label>${l}<input class="box" data-set="${f}" value="${esc(x[f])}" placeholder="${p}"></label>`;
        return`<div class="item" data-list="${list}" data-n="${n}"><div class="top"><span>${names[k]}</span><span class="row">${list==='reactions'?'<button class="chip" data-try="1">Try it</button>':''}<button class="chip" data-del="1" aria-label="Remove ${names[k]}">Remove</button></span></div>
          ${has.length?`<div class="row">${has.map(i=>`<button class="chip" data-drop="${esc(i)}" aria-label="Remove ${esc(name(i))}">${esc(name(i))}  ✕</button>`).join('')}</div>`:''}
          ${!has.length||many.includes(k)?`<input class="box" data-more="${many.includes(k)?'many':'one'}" list="l-${from[k]||'any'}" placeholder="${has.length?'Add another':ask[k]}" aria-label="${ask[k]}">`:''}
          ${list==='panels'?k==='entity'?set('title','Heading','The sensor’s name'):'':`<div class="two">${k==='bins'?`<label>Bin colour<select class="box" data-set="colour"><option value="">From its name</option>${Object.keys(BIN).map(c=>`<option value="${c}"${x.colour===c?' selected':''}>${c[0].toUpperCase()+c.slice(1)}</option>`).join('')}</select></label>`:k==='dance'||k==='welcome'?'':set('when','When it changes to',k==='laundry'?'on, off or finished':'on')}${k==='dance'?'':set('text','What they say',k==='sign'?'The back door is open':'Usual words')}</div>`}</div>`}).join('');
    }
    const fill=(id,f)=>{const el=root.getElementById('l-'+id),l=Object.keys(h.states).filter(f),key=l.join();if(el._key===key)return;el._key=key;el.replaceChildren(...l.map(i=>{const o=document.createElement('option');o.value=i;o.textContent=name(i);return o}))};
    for(const k of['person','calendar','media_player'])fill(k,i=>dom(i)===k);fill('any',i=>/^(sensor|binary_sensor|input_boolean|input_text|input_select|input_number|calendar|switch|event|person|cover|lock|alarm_control_panel)$/.test(dom(i)));
  }
  _switch(on){const ok=on?Saver.turnOn(this._config):(Saver.turnOff(true),true);this._sync();this._say(ok?'':'This browser is not letting the setting be saved.')}
  _change(patch,visit){
    if(this._scope()==='this'){
      const own=Object.assign({},Saver.own(),patch);for(const k of Object.keys(own))if(own[k]===undefined)delete own[k];
      this._sync.call(this,this._say(Saver.setOwn(own)?'Saved for this device.':'This browser is not letting the setting be saved.'));
    }else{
      this._config=Object.assign({},this._config,patch);for(const k of Object.keys(patch))if(patch[k]===undefined)delete this._config[k];
      Object.assign(this._patch,patch);this._page=location.pathname.split('/')[1];this._say('Saving…');clearTimeout(this._wait);this._wait=setTimeout(()=>this._save(),900);this._sync();
    }
    Saver.config=null;if(visit&&this._live._scene)this._live._scene.send();
  }
  async _save(){
    const patch=this._patch,page=this._page;this._patch={};
    try{await(this._saving=(this._saving||Promise.resolve()).catch(()=>{}).then(()=>saveSetup(this._hass,page==='lovelace'?null:page,patch)));this._say('Saved for all devices.')}
    catch(e){this._patch=Object.assign(patch,this._patch);this._say(`Home Assistant did not save that: ${e&&e.message||'unknown reason'}`)}
  }

  _sync(){
    const root=this.shadowRoot,$=i=>root.getElementById(i),v=this._values(),scope=this._scope(),own=Saver.own(),on=Saver.isOn(),mine=Object.keys(own).length,h=this._hass;
    const press=(sel,test)=>root.querySelectorAll(sel).forEach(b=>b.setAttribute('aria-pressed',!!test(b.dataset)));
    press('[data-scene]',d=>d.scene===UI.scene);press('[data-scope]',d=>d.scope===scope);press('[data-party]',d=>[].concat(v.fireworks||[]).includes(d.party));press('[data-who]',d=>d.who===v.character);
    root.querySelector('[data-scope=all]').disabled=!this._admin();
    const mix=v.random_from&&v.random_from.length?v.random_from:EVERYDAY;press('[data-mix]',d=>mix.includes(d.mix));$('mix').hidden=v.character!=='random';
    for(const[k,[,list]]of Object.entries(CHOICES)){
      const now=k==='visits'?[Number(v.visit_min),Number(v.visit_max)]:Number(v[k]),hit=list.findIndex(([x])=>String(x)===String(now));
      press(`[data-k=${k}]`,d=>Number(d.i)===hit);root.querySelector(`[data-custom=${k}]`).textContent=k==='visits'?now[1]<=2?`every ${now[0]*60} to ${now[1]*60} seconds`:`every ${now[0]} to ${now[1]} minutes`:hit<0?(k==='start_after'?`${now} min`:String(now)):'';
    }
    root.querySelectorAll('[data-flag]').forEach(x=>{x.checked=!!v[x.dataset.flag]});
    root.querySelectorAll('[data-paint]').forEach(x=>{x.value=colour(v[x.dataset.paint],PAINTS[x.dataset.paint][1])});
    const ask=!on&&!Saver.read().asked;$('ask').hidden=!ask;$('on').closest('label').hidden=$('state').hidden=ask;
    $('on').checked=on;const t=Number(scope==='this'?v.start_after:own.start_after||v.start_after);
    $('state').textContent=on?`${/[?&]edit=1/.test(location.search)?'Press Done to finish editing. Then it':'It'} starts after ${t} minute${t===1?'':'s'} without a touch, over any dashboard on this device.`:'Off here. Leave it off if a kiosk app already starts a screen saver.';
    $('note').textContent=!this._admin()?'Only an admin can change the settings for all devices.':scope==='this'?(mine?'This device has its own settings on top of the shared ones.':'Anything you change now stays on this device.'):mine?'This device has some settings of its own, which win over these.':'';
    $('note').parentNode.hidden=!$('note').textContent;$('forget').hidden=!mine;
    this._items(v);
    if(h){
      const name=id=>((h.states[id]||{}).attributes||{}).friendly_name||id,put=(el,list)=>{const key=list.join();if(el._key===key)return;el._key=key;el.replaceChildren(...list.map(id=>{const o=document.createElement('option');o.value=id;o.textContent=name(id);return o}))};
      put($('entity'),[...new Set([v.entity,...Object.keys(h.states).filter(x=>x.startsWith('weather.'))])]);$('entity').value=v.entity;
      put($('wakelist'),Object.keys(h.states).filter(x=>/^(binary_sensor|event|input_boolean)\./.test(x)));
      const unit=h.states[v.entity]&&h.states[v.entity].attributes.wind_speed_unit||'';$('unit').textContent=unit;$('wind').placeholder=Math.round(20/({'km/h':.6214,'m/s':2.237,kn:1.151,'ft/s':.6818}[unit]||1));
      $('wakes').replaceChildren(...[].concat(v.wake_entities||[]).map(id=>{const b=document.createElement('button');b.className='chip';b.dataset.wake=id;b.textContent=name(id)+'  ✕';b.setAttribute('aria-label','Remove '+name(id));return b}));
    }
    $('wind').value=v.wind_threshold||'';
    const look=Object.assign({},v,{height:'100%',demo:UI.scene,cards:undefined,reactions:undefined}),key=JSON.stringify(look);
    if(key!==this._look){this._look=key;this._live.setConfig(look);if(h)this._live.hass=h}
    if(!this._live.isConnected)root.querySelector('.live').appendChild(this._live);
  }
}

if(!customElements.get('weather-cleaner-card')){
  customElements.define('weather-cleaner-card',WeatherCleanerCard);
  customElements.define(SETUP,WeatherCleanerSetup);
  Saver.listen();
  (window.customCards=window.customCards||[]).push({type:SETUP,name:'Weather Cleaner Screen Saver',description:'Settings for the screen saver, and the switch for this device'},{type:'weather-cleaner-card',name:'Weather Cleaner Card',preview:true,description:'Live rain, snow and wind, with a little person who cleans it up'});
  /* For other custom cards that want the weather over their own content. */
  window.WeatherCleaner={create,version:VERSION,names:NAMES,portrait,guest,demoSky,
    /* Options for create(), following the setup card on a dashboard. Null if there is no setup card there. */
    settings:async(hass,dashboard)=>{const c=await readSetup(hass,dashboard);return c&&sceneOptions(Object.assign({},c,Saver.own()))},
    start:()=>Saver.config?Saver.start(Saver.config):Saver.refresh().then(c=>c&&Saver.start(c)),stop:()=>Saver.stop()};
  console.info(`Weather Cleaner Screen Saver ${VERSION}`);
}
})();
