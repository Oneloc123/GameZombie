'use strict';
// Presentation stays local. Only the host owns combat, loadouts and progression.
const kits=['#87ab6e','#e3efea','#8195a7','#ed993d','#457b81','#99a579'];
const trims=['#c2ff75','#ff4f58','#c9dfee','#ffe591','#76ffdf','#efd9a9'];
const gait=new Map(),echoes=[],traces=new Map();
let quality=2,detail=2,frameAvg=.016,lobbyTime=-1,oldHealth=1,lastCue='',lastBadge=0;
function rect(c,x,y,w,h,col){c.fillStyle=col;c.fillRect(x,y,w,h)}
function oval(c,x,y,w,h,col){
 c.fillStyle=col;c.beginPath();c.ellipse(x,y,w,h,0,0,Math.PI*2);c.fill();
}
function stroke(c,x,y,u,v,width,col){
 c.beginPath();c.moveTo(x,y);c.lineTo(u,v);c.lineWidth=width;c.strokeStyle=col;c.stroke();
}
function halo(c,x,y,r,color){
 if(!detail)return;
 const g=c.createRadialGradient(x,y,0,x,y,r);
 g.addColorStop(0,color);g.addColorStop(1,color.slice(0,7)+'00');
 rect(c,x-r,y-r,2*r,2*r,g);
}
function stride(id,pos,t){
 const old=gait.get(id)||{x:pos.x,y:pos.y,phase:0,t};
 const d=dist(old,pos);
 old.phase+=Math.min(15,d)*.19;
 if(d>.1)old.t=t;
 old.x=pos.x;old.y=pos.y;gait.set(id,old);
 return reducedMotion.matches?0:Math.sin(old.phase)*Math.max(0,1-(t-old.t)*9);
}
function soldier(c,q,step,t,preview=false,ghost=false){
 const j=q.job||0,k=q.weapon,body=kits[j],edge=trims[j],dark='#10191f',steel='#768891';
 const age=preview||q.lastShot==null?5:t-q.lastShot;
 const kick=reducedMotion.matches?0:Math.max(0,1-age/.16)**2*(gunKick[k]||3);
 const evo=!preview&&evolution(q),bob=step*1.6+(reducedMotion.matches?0:Math.sin(t*3)*.65);
 c.save();c.lineCap='round';
 for(const a of [-1,1]){
  const foot=step*a*9;
  stroke(c,-4,a*6,foot,a*8,8,dark);rect(c,foot-3,a*8-3,9,6,'#39464a');
  rect(c,foot+4,a*8-3,2,6,'#10191a');
 }
 c.translate((q.dashTime?4:0)-kick*.38,bob*.65);
 if(j===4||j===5){
  c.fillStyle=j===4?'#1b3a43':'#4c5b41';c.beginPath();c.moveTo(1,-13);c.lineTo(-24,-12+bob);c.lineTo(-19,0);c.lineTo(-25,12+bob);c.lineTo(2,13);c.fill();
 }
 const width=j===2?17:13;
 oval(c,0,0,12,width+2,dark);oval(c,-1,0,10,width,body);
 rect(c,-16,-10+bob,10,20,dark);rect(c,-15,-8+bob,7,16,j===1?'#f7fbef':'#465353');
 if(j===1){rect(c,-13,bob-6,3,12,edge);rect(c,-15,bob-2,7,4,edge)}
 else for(let i=-6;i<=6;i+=6)rect(c,-14,i+bob,6,2,steel);
 for(const a of [-1,1]){
  const elbow=7+a*step*2,y=a*(width+1);
  stroke(c,0,y,elbow,y,10,dark);stroke(c,0,y,elbow,y,7,body);
  stroke(c,elbow,y,k==='dual'?16:a>0?12:21,a*(k==='dual'?8:3),6,'#243239');
  rect(c,0,y-3,3,6,edge);
 }
 c.save();c.translate(-kick*.6,0);
 if(k==='knife'){
  c.rotate(age<.2?(age/.2-.5)*2.7:.45);
  rect(c,11,-2,28,4,'#dcf6ff');rect(c,14,-6,3,12,'#fbb74f');
 }else{
  const len=({sniper:45,rifle:37,rocket:36,mini:36,smg:26,dual:25,boom:24})[k]||31;
  for(const side of k==='dual'?[-1,1]:[0]){
   c.save();c.translate(0,side*8);
   rect(c,9,-4,len-8,8,dark);rect(c,11,-3,len-12,4,evo?'#dd9eff':steel);
   rect(c,len-6,-4,5,8,'#364149');
   if(k==='shotgun')rect(c,16,-4,10,8,'#ab7746');
   if(k==='sniper'){rect(c,13,-5,14,10,dark);rect(c,23,-4,3,8,'#83f7ff')}
   if(k==='mini')for(let a=0;a<3;a++)rect(c,17,-5+a*4+Math.sin(t*32),18,2,q.heat>.7?'#ff774f':steel);
   if(k==='rocket'){rect(c,12,-7,21,14,'#596548');rect(c,29,-7,4,14,'#fea652')}
   if(k==='tesla'||k==='flame')for(let i=14;i<27;i+=4)rect(c,i,-4,2,8,k==='tesla'?'#85efff':'#ff8545');
   if(k==='boom')for(const a of [-1,1])stroke(c,25,0,17,a*11,4,'#ffc965');
   if(age<.09&&!ghost&&k!=='boom'&&(!side||side===(q.shots%2?1:-1))){
    halo(c,len,0,55,k==='tesla'?'#56eaff81':'#ff99388c');
    c.translate(len-(k==='rifle'?37:k==='shotgun'?32:30)+kick,0);
    c.scale(1,.72+(q.shots%4)*.15);drawMuzzle(q);
   }
   c.restore();
  }
 }
 c.restore();
 c.rotate(step*.06);oval(c,1,0,10,10,dark);oval(c,0,-.6,8.8,8.8,body);
 oval(c,-2,-2,6,6,'#ffffff24');rect(c,4,-7,6,14,dark);rect(c,7,-5,2,10,j===3?'#ffcf47':'#91dfef');
 if(j===5)for(let i=-6;i<7;i+=4)rect(c,-6,i,7,2,'#455534');
 if(j===2){rect(c,-5,-10,4,20,steel);rect(c,5,-9,4,2,'#e2f6ff')}
 if(j===4)oval(c,-3,0,7,9,'#25474f');
 c.restore();
}
function drawOperator(p){
 const a=visualPosition('player',p),t=world.elapsed,s=stride('p'+p.id,a,t);
 if(!p.alive){oval(ctx,a.x,a.y,17,9,'#333f45');rect(ctx,a.x-7,a.y-2,14,4,'#ff5064');rect(ctx,a.x-2,a.y-7,4,14,'#ff5064');return}
 if(p.dashTime&&detail&&!reducedMotion.matches){
  const last=echoes.findLast(e=>e.id===p.id);
  if(!last||dist(last,a)>12)echoes.push({id:p.id,x:a.x,y:a.y,t,s,a:p.aim});
 }
 if(p.dashTime&&!reducedMotion.matches){
  ctx.save();ctx.translate(a.x,a.y);ctx.rotate(Math.atan2(p.dashY,p.dashX));
  for(const y of [-17,15,21])stroke(ctx,-70+y,y,-16,y,2,'#8bffedab');
  ctx.restore();
 }
 ctx.save();ctx.translate(a.x,a.y);
 oval(ctx,2,7,p.dashTime?24:19,14,'#03080880');
 ctx.rotate(p.aim||0);
 if(p.hidden>t)ctx.globalAlpha=.45;
 soldier(ctx,p,s,t);ctx.restore();
 if(p.id!==myId){
  ctx.save();ctx.textAlign='center';ctx.font='bold 13px system-ui';ctx.fillStyle=p.color;ctx.fillText(p.name,a.x,a.y-34);
  rect(ctx,a.x-18,a.y-28,36,4,'#111922');rect(ctx,a.x-18,a.y-28,36*p.hp/p.maxHp,4,p.color);ctx.restore();
 }
}
function drawInfected(z,p){
 if(z.buried>world.elapsed)return;
 const a=visualPosition('zombie',z),r=z.r,k=z.type,t=world.elapsed;
 if(k==='mimic'&&!z.awake){rect(ctx,a.x-12,a.y-12,24,24,'#9edc51');rect(ctx,a.x-8,a.y-2,16,4,'#142419');rect(ctx,a.x-2,a.y-8,4,16,'#142419');return}
 const s=stride('z'+z.id,a,t),f=z.flash>t,skin=f?'#fff':z.ice>t?'#93e7ec':TYPES[k].col;
 ctx.save();ctx.translate(a.x,a.y);ctx.scale(r/18,r/18);
 if(k==='stalker'&&p&&dist(z,p)>165)ctx.globalAlpha=.16;
 oval(ctx,1,7,17,12,'#0006');ctx.rotate((z.face||0)+s*.13+(f?.14:0)+(z.lean>t?.26*Math.sin(z.impact-z.face):0));
 for(const i of [-1,1]){
  stroke(ctx,-5,i*6,-10+i*s*8,i*8,7,'#1e2828');
  stroke(ctx,0,i*11,13+i*s*4,i*10,7,skin);
  oval(ctx,16+i*s*4,i*10,3,3,'#b8b092');
 }
 oval(ctx,-2,0,11,14,'#192129');oval(ctx,-2,0,10,12,skin);
 if(k==='boss'||k==='tank')for(const i of [-1,1])rect(ctx,-8,i*14-3,12,6,'#62707a');
 if(k==='boomer'||k==='spitter'||k==='nest')oval(ctx,-7,-3,6,7,'#d2f644');
 if(k==='medic'){rect(ctx,-9,-5,3,10,'white');rect(ctx,-12,-2,9,4,'white')}
 oval(ctx,4,0,8,8,'#21271f');oval(ctx,4,0,7,6,f?'white':'#92a37a');
 for(const i of [-1,1])oval(ctx,9,i*3,2,1.6,'#ff4535');
 if(z.burn>t)halo(ctx,-5,2,24,'#ff692bbf');
 ctx.restore();
 if(z.hp<z.maxHp&&k!=='stalker'){rect(ctx,a.x-r,a.y-r-9,2*r,3,'#1c2426');rect(ctx,a.x-r,a.y-r-9,2*r*z.hp/z.maxHp,3,'#ff6456')}
}
function scene(cam,p){
 const w=world,t=w.elapsed;
 ctx.save();
 if(detail){
  for(let i=0;i<850;i++){
   const x=(i*473+Math.floor(i*i/17))%WORLD_W,y=(i*821+i*i)%WORLD_H;
   if(x<cam.x-35||x>cam.x+W||y<cam.y-35||y>cam.y+H)continue;
   if(i%6===0){stroke(ctx,x,y,x+9,y-6,1,'#080f1580');stroke(ctx,x+9,y-6,x+21,y-3,1,'#080f1580')}
   else stroke(ctx,x,y,x+2,y-i%9,2,i%3?'#7b955550':'#bfc7c133');
  }
  for(const o of obstacles)if(o.kind==='building'){
   rect(ctx,o.x+8,o.y+33,o.w-16,o.h-60,'#0c161933');
   for(let i=17;i<o.w-22;i+=27)rect(ctx,o.x+i,o.y+15,16,9,w.stage===1?'#ef574f99':'#b6d1b555');
   for(let i=0;i<4;i++)rect(ctx,o.x+14,o.y+38+i*6,29,3,'#101a1cb0');
  }
  for(let x=100;x<WORLD_W;x+=370){
   rect(ctx,x,561,5,24,'#18201e');rect(ctx,x-4,582,14,5,'#ffe695');
   halo(ctx,x,586,103,Math.sin(t*10+x)<-.94?'#f8ca6311':'#f8ca6345');
  }
  if([1,2,6,8].includes(w.stage))for(let i=0;i<8;i++)
   halo(ctx,cam.x+(i*527+t*19)%(W+300)-150,cam.y+i*223%H,185,w.stage===1?'#ff382b23':w.stage===8?'#bc68ff29':'#81e78221');
 }
 if([1,9].includes(w.event)||w.stage===3){
  ctx.save();ctx.translate(p.x,p.y);ctx.rotate(p.aim||0);
  ctx.beginPath();ctx.moveTo(0,0);ctx.arc(0,0,350,-.39,.39);ctx.closePath();ctx.clip();
  halo(ctx,0,0,350,'#fffac058');ctx.restore();
 }
 if(w.zone&&!reducedMotion.matches){
  ctx.beginPath();ctx.arc(w.zone.x,w.zone.y,w.zone.r*(.75+.25*(t%1)),0,6.29);
  ctx.strokeStyle='#7bfddf55';ctx.stroke();
 }
 for(let i=echoes.length-1;i>=0;i--){
  const e=echoes[i],q=w.players[e.id],dt=t-e.t;
  if(!q||dt>.21||dt<0){echoes.splice(i,1);continue}
  ctx.save();ctx.translate(e.x,e.y);ctx.rotate(e.a);ctx.globalAlpha=.35*(1-dt/.21);
  soldier(ctx,q,e.s,t,false,true);ctx.restore();
 }
 if(w.event===2&&rainPhase(w).wet&&!reducedMotion.matches){
  for(let i=0;i<45+detail*65;i++){
   const y=(i*89+t*650)%H,x=cam.x+((i*223+W-y*.25)%W);
   stroke(ctx,x,cam.y+y,x-5,cam.y+y+20,1,'#b4ff8080');
   if(i%6===0)oval(ctx,x,cam.y+y+22,4,1,'#bffb7e66');
  }
 }
 ctx.restore();
}
function projectiles(){
 const live=new Set();
 for(const b of world.bullets){
  const a=visualPosition('bullet',b),k=b.k;
  live.add(b.id);
  const path=traces.get(b.id)||[],color=b.evo?'#dc94ff':k==='tesla'?'#79eeff':k==='flame'?'#ff7d34':'#ffda71';
  path.push({x:a.x,y:a.y});if(path.length>3+detail*2)path.shift();traces.set(b.id,path);
  ctx.save();
  for(let i=1;i<path.length;i++){
   ctx.globalAlpha=i/path.length*.72;
   stroke(ctx,path[i-1].x,path[i-1].y,path[i].x,path[i].y,k==='rocket'?7:2,k==='rocket'?'#aeaaa1':color);
  }
  ctx.globalAlpha=1;
  ctx.translate(a.x,a.y);ctx.rotate(Math.atan2(b.vy,b.vx));
  if(k==='boom'){
   ctx.rotate(loopTime*24);for(const s of [-1,1])stroke(ctx,6,0,-4,s*10,4,color);
  }else if(k==='flame'){
   halo(ctx,0,0,36,'#ff602288');oval(ctx,0,0,11,6,color);oval(ctx,2,0,6,3,'#fff295');
  }else{
   stroke(ctx,-13,0,0,0,k==='rocket'?8:3,color);
   if(k==='sniper')stroke(ctx,-64,0,0,0,2,'#fff');
   oval(ctx,0,0,4,3,'#fffcdc');
  }
  ctx.restore();
 }
 for(const id of traces.keys())if(!live.has(id))traces.delete(id);
}
function playCue(a,b,d=.13){
 if(sfxOn&&ac?.state==='running')tone(a,b,d,.075,'triangle');
}
function vibrate(ms){
 if($('buzz').checked&&typeof navigator.vibrate==='function')navigator.vibrate(ms);
}
function feedback(p,cur,prev){
 if(!p)return;
 const t=world.elapsed;
 if(cur.hp<prev.hp)vibrate(35);
 if(cur.dash>prev.dash){
  playCue(270+Math.round((p.speedBonus||0)*180),68,.14);
  if(!reducedMotion.matches)burst(p.x,p.y,7,'#c3dabb');
  if(p.perfectAt===p.dashed){playCue(620,1450);vibrate(22)}
 }
 if(p.charges>prev.charges)playCue(470,760,.08);
 if(cur.streak>prev.streak&&cur.streak>=2)playCue(300+Math.min(900,cur.streak*32),800);
 if(cur.crit>prev.crit)playCue(1450,430,.055);
 if(cur.shot!==prev.shot&&cur.shot!=null){
  const tones={knife:510,tesla:960,flame:120,dual:360,mini:90,boom:570,smg:300,sniper:78,rocket:60};
  if(tones[p.weapon])playCue(tones[p.weapon],p.weapon==='tesla'?1720:50,.085);
 }
 if(cur.shot!==prev.shot&&cur.shot!=null&&detail&&!reducedMotion.matches&&p.weapon!=='knife'){
  const a=p.aim;
  debrisAt({x:p.x+31*Math.cos(a),y:p.y+31*Math.sin(a)},'smoke',Math.cos(a)*28,Math.sin(a)*28-20,.36);
 }
 if(cur.lv===prev.lv&&cur.up!==prev.up&&p.badge>=3){playCue(480,1650,.32);lastBadge=t+1.6}
 if(cur.wave!==prev.wave||cur.complete&&!prev.complete)playCue(760,1320);
 if(cur.danger!==prev.danger&&world.warning>t)playCue(320,150,.24);
 if(cur.zone!==prev.zone&&world.zone)playCue(cur.zone?480:720,cur.zone?820:380);
}
function groundFx(dt){
 const p=world.players[myId];
 ctx.save();
 for(let i=debris.length-1;i>=0;i--){
  const a=debris[i];a.life-=dt;
  if(a.life<=0){pool.push(...debris.splice(i,1));continue}
  const age=a.total-a.life;
  a.x+=a.vx*dt;a.y+=a.vy*dt;
  ctx.globalAlpha=Math.min(1,a.life*2);
  if(a.kind==='case'){
   a.vx*=Math.exp(-dt*6);a.vy*=Math.exp(-dt*6);
   const bounce=Math.abs(Math.sin(age*17))*12*Math.exp(-age*5);
   rect(ctx,a.x,a.y-bounce,5,2,'#ffe086');
  }else if(a.kind==='smoke')oval(ctx,a.x,a.y,3+age*22,3+age*18,'#d7dac777');
  else if(a.kind==='xp'&&p){
   const f=Math.min(1,age/a.total)**2;
   oval(ctx,a.x+(p.x-a.x)*f,a.y+(p.y-a.y)*f-24*Math.sin(f*3.14),5,5,'#b8ff57');
  }else if(a.kind==='blood')oval(ctx,a.x,a.y,9+Math.min(1,age)*11,10,'#671620aa');
  else{
   a.vx*=Math.exp(-dt*10);a.vy*=Math.exp(-dt*10);
   ctx.save();ctx.translate(a.x,a.y);ctx.rotate(a.angle+Math.min(.4,age)*2);
   oval(ctx,0,0,15,8,a.tint);oval(ctx,12,0,6,6,'#626c53');
   for(const s of [-1,1])stroke(ctx,-6,0,-20,s*6,5,'#263532');
   ctx.restore();
  }
 }
 ctx.restore();
}
function statsHud(w,p,cam){
 const t=w.elapsed,S=STAGES[w.stage],alive=Object.values(w.players),boss=w.zombies.find(z=>z.type==='boss');
 const progress=Math.min(S.goal,w.progress),done=progress>=S.goal;
 const target=w.exit||w.safe||(!done&&w.zone)||w.items.slice().sort((a,b)=>dist(a,p)-dist(b,p))[0]||boss;
 const scale=Math.min(1,W/1040);
 ctx.save();ctx.scale(scale,scale);
 const width=W/scale,h=H/scale,center=width/2;
 const txt=(s,x,y,col='#ecf2ef',n=15,align='left')=>{
  ctx.textAlign=align;ctx.font='800 '+n+'px system-ui';ctx.fillStyle=col;ctx.fillText(s,x,y);
 };
 const bar=(x,y,len,f,col,thick=6)=>{
  rect(ctx,x,y,len,thick,'#354249');rect(ctx,x,y,len*Math.max(0,Math.min(1,f)),thick,col);
 };
 const hp=p.hp/p.maxHp;
 oldHealth=Math.max(hp,oldHealth-visualDelta*.32);
 rect(ctx,15,16,248,68,'#071118e6');rect(ctx,15,16,4,68,p.color);
 ctx.save();ctx.translate(46,49);ctx.rotate(-.65);ctx.scale(.86,.86);soldier(ctx,p,0,t,true);ctx.restore();
 txt(jobs[p.job].split(' ')[0]+'  LV '+w.teamLevel,78,37,p.color,14);
 txt(Math.ceil(p.hp)+' / '+p.maxHp,249,37,'#fff',13,'right');
 bar(78,45,171,oldHealth,'#ff8e60',9);rect(ctx,78,45,171*hp,9,hp<.3?'#ff5658':'#b8f34a');
 txt('⬡ '+p.armor+(p.shieldTime?' + '+Math.ceil(p.shieldTime)+'s':'')+'   '+weaponData[p.weapon].name+'  '+p.weaponLevel+'/5',78,73,'#a7d3df',13);
 let y=99;
 for(const q of alive)if(q!==p){
  rect(ctx,16,y-12,198,24,'#081218ce');txt(q.name.slice(0,12),24,y+4,q.color,12);
  if(q.alive)bar(118,y-3,86,q.hp/q.maxHp,q.color);
  else txt(q.bleed?'SOS '+Math.ceil(q.bleed)+'s':'GỤC',121,y+4,Math.sin(t*8)>0?'#ff5861':'#fff',14);
  y+=26;
 }
 const phase=rainPhase(w),wait=Math.ceil((w.warning||0)-t);
 const weather=w.event===2?(phase.wet?'MƯA AXIT ':'TẠNH MƯA ')+phase.left+'s':events[w.event]||'';
 const sub=w.exit?'DI TẢN  '+Math.min(5,w.exit.hold).toFixed(1)+'/5s':w.rest?'MỞ XƯỞNG [B]   '+Math.ceil(w.rest)+'s':wait>0?'⚠ '+weather.split(' ·')[0]+'  '+wait+'s':weather;
 const objective=w.exit?'Giữ vòng xanh':(done?'✓ ':'')+'Màn '+(w.stage+1)+' · '+(S.type==='hold'?'Giữ trạm (s)':S.type==='collect'?'Thu thập':S.type==='boss'?'Hạ boss':'Hạ quái')+'  '+(S.type==='hold'?progress.toFixed(1):progress)+'/'+S.goal;
 rect(ctx,center-196,14,392,sub?92:69,'#071116e6');
 txt('ĐỢT '+w.wave+'/20     '+formatTime(t)+'     CÒN '+distToNext()+' QUÁI TRONG ĐỢT',center,36,'#dfece6',15,'center');
 txt(objective+(target?'  › '+Math.ceil(dist(p,target)/10)+' m':''),center,60,done?'#b8f34a':'#71defc',14,'center');
 bar(center-176,70,352,w.exit?w.exit.hold/5:progress/S.goal,done?'#bcff64':'#47d7ff',4);
 if(sub)txt(sub,center,96,'#ffbe61',14,'center');
 if(boss){bar(center-166,116,332,boss.hp/boss.maxHp,'#df4459',21);txt(bosses[w.wave/5-1]+'  ·  P'+boss.phase+'  '+Math.ceil(boss.hp)+' HP',center,132,'#fff',14,'center')}
 if(t-p.lastKill<2&&p.streak>=2){
  const name=[[50,'GODLIKE'],[30,'UNSTOPPABLE'],[20,'MASSACRE'],[10,'RAMPAGE'],[5,'KILLING SPREE'],[3,'TRIPLE KILL'],[2,'DOUBLE KILL']].find(x=>p.streak>=x[0])[1];
  txt(name+' ×'+p.streak,width-24,h*.43,'#ffce70',20+Math.max(0,5-25*(t-p.lastKill)),'right');
  bar(width-188,h*.43+10,164,1-(t-p.lastKill)/2,'#ffa638',4);
 }
 if(!isTouchDevice()){
  const info='Q  ✚ '+p.supplies.medkit+'    G  ✹ '+p.supplies.flare+'    R  ⬡ '+p.supplies.shield;
  rect(ctx,58,h-51,190,34,'#071118d9');txt(info,70,h-29,'#c4f1d6',15);
 }
 const xp=w.teamXp/w.xpToNext;
 if(xp>.82){ctx.shadowBlur=10;ctx.shadowColor='#b8f34a'}
 bar(center-175,h-18,350,xp,'#b8f34a',5);ctx.shadowBlur=0;
 txt('XP  '+w.teamXp+' / '+w.xpToNext+'   ·   '+w.kills+' HẠ',center,h-25,'white',12,'center');
 if(t-p.perfectAt<2&&p.perfectAt>=0)txt('PERFECT DODGE  +20%',center,h*.67,'#64fcff',21,'center');
 else if(lastBadge>t)txt('✦ '+p.lastUpgrade,center,h*.67,'#ffbb49',23,'center');
 if(w.zone&&!done)txt(living().some(atStation)?'ĐANG GIỮ · GIẢM 50% SÁT THƯƠNG':'→ VÀO VÒNG XANH · ĐÃ LƯU TIẾN ĐỘ',center,160,'#abffb2',14,'center');
 ctx.restore();
 if(p.alive&&!autoAim&&!aim.on){
  const d=7+Math.max(0,1-(t-(p.lastShot??-5))/.19)*11;
  for(const i of [-1,1]){
   stroke(ctx,mouse.x+i*d,mouse.y,mouse.x+i*(d+7),mouse.y,2,'white');
   stroke(ctx,mouse.x,mouse.y+i*d,mouse.x,mouse.y+i*(d+7),2,'white');
  }
 }
 for(const z of w.zombies)if((z.rush>0||z.wind>0)&&dist(z,p)<680)arrow(z,cam,'#ff424e');
}
function paintLobby(){
 if(loopTime-lobbyTime<1/24)return;
 lobbyTime=loopTime;dossier();
 const c=$('stagePreview').getContext('2d'),t=reducedMotion.matches?0:loopTime;
 const sky=c.createLinearGradient(0,0,0,300);
 sky.addColorStop(0,'#12242d');sky.addColorStop(.66,'#60756a');sky.addColorStop(1,'#10191e');
 rect(c,0,0,900,300,sky);halo(c,670,145,200,'#eb8c4377');
 for(let i=0;i<26;i++){
  const x=i*38,y=48+i*37%105;
  rect(c,x,y,34,190,i%2?'#14262b':'#213236');
  for(let j=0;j<7;j++)rect(c,x+7+(j%2)*13,y+j*13+7,7,4,(i+j)%4?'#334349':'#c19256');
  if(i%4===0){stroke(c,x+19,y,x+19,y-32,2,'#142227');oval(c,x+19,y-32,2,2,'#ff5c45')}
 }
 rect(c,0,180,900,120,'#182526');for(let i=0;i<10;i++)rect(c,i*100,242,63,3,'#cfbf803d');
 for(let i=0;i<8;i++)halo(c,(t*24+177*i)%1010-50,153+i%3*19,105,'#a4b6a335');
 const squad=world&&!world.started?team():[];
 const list=squad.length?squad:[{id:myId}];
 list.forEach((q,i)=>{
  const [job,weapon]=safeKit(q.id===myId?loadout():q.loadout);
  const x=450+(i-(list.length-1)/2)*185;
  halo(c,x,185,114,trims[job]+'50');oval(c,x,222,67,13,'#050e12af');
  c.save();c.translate(x,156);c.scale(3.4,3.4);c.rotate(-.51+.04*Math.sin(t*2+i));soldier(c,{job,weapon,shots:0},0,t+i,true);c.restore();
  c.textAlign='center';c.font='900 17px system-ui';c.fillStyle=trims[job];
  c.fillText(jobs[job].split(' ')[0].toUpperCase()+'  /  '+weaponData[weapon].name,x,269,178);
  c.fillStyle='#edf3ef';c.font='600 13px system-ui';c.fillText(q.name||'01 • SURVIVOR',x,288,170);
 });
 for(let i=0;i<100;i++){const x=(i*73-t*80%900+900)%900,y=(i*41+t*320)%300;stroke(c,x,y,x-4,y+15,1,'#a6dbe042')}
}
function upgradeCard(button,o,p){
 const w=weaponData[p.weapon],lv=o.id==='level'?p.weaponLevel:p.mods[o.id]||0;
 const icon=document.createElement('span'),caption=document.createElement('small');
 icon.className='sigil';
 const codes={fire:'♨',bolt:'ϟ',iceDash:'❄',shadow:'◐',perfect:'◎',level:'✚',vital:'♥',life:'♥',armor:'⬡',speed:'➤',time:'◷',well:'◉',orbit:'✧',lucky:'♠'};
 icon.textContent=codes[o.id]||['◈','✦','⬢','◇','✣','✥'][cores.indexOf(o)%6]||'✧';
 icon.style.color=inks[o.tier]||'#b8f34a';
 button.prepend(icon);
 const value={power:20,haste:12,speed:10,vital:25,armor:2,focus:8,regen:1,reach:20,force:50,caliber:3};
 const v=value[o.id],unit=['power','haste','speed','focus','reach','force'].includes(o.id)?'%':'';
 caption.textContent='Cấp '+lv+' → '+(lv+1)+(v?'   ·   '+lv*v+unit+' → '+(lv+1)*v+unit:'');
 if(o.id==='level')caption.textContent+='  ·  +20% sát thương cơ bản';
 if(o.id===w.core)caption.textContent+='  ◆ '+w.evo+' · cấp 5 + '+cores.find(c=>c.id===w.core).title;
 button.appendChild(caption);
 if(o.tier>=3)button.classList.add('rareDrop');
}
function readyState(){
 const client=role==='client',p=world?.players?.[myId];
 $('ready').hidden=!client;
 $('ready').textContent=p?.prepared?'✓ Đã sẵn sàng':'Sẵn sàng';
 $('mode').disabled=client;
 if(client&&world?.mode!=null)$('mode').value=String(world.mode);
 if(role==='host'&&world&&!world.started)$('startGameBtn').disabled=team().some(q=>q.id!==myId&&!q.prepared);
}
function syncKit(){
 if(role==='client')safeSend(hostConn,{type:'kit',kit:loadout()});
 if(role==='host'&&world&&!world.started){
  world.players[myId].loadout=loadout();world.mode=Number($('mode').value);broadcastState();
 }
}
function bindV3(){
 $('ready').onclick=()=>safeSend(hostConn,{type:'prepared',flag:!world?.players[myId]?.prepared});
 $('mode').onchange=syncKit;
 $('crewToggle').onclick=()=>document.body.classList.toggle('comms');
 $('prefs').onclick=()=>{$('preferences').hidden=!$('preferences').hidden};
 $('closePrefs').onclick=()=>{$('preferences').hidden=true};
 const root=document.documentElement;
 function config(){
  quality=Number($('graphics').value);
  root.style.setProperty('--size',$('size').value+'px');
  root.style.setProperty('--lift',$('lift').value+'px');
  root.style.setProperty('--inset',$('inset').value+'px');
 }
 for(const id of ['graphics','size','lift','inset','buzz']){
  const el=$(id);
  try{const saved=localStorage.getItem('v3-'+id);if(saved!==null){if(id==='buzz')el.checked=saved==='true';else el.value=saved}}catch{}
  el.oninput=()=>{config();try{localStorage.setItem('v3-'+id,id==='buzz'?el.checked:el.value)}catch{}};
 }
 config();
}
function updateControls(p){
 const w=world;
 const cd=Math.max(1,3-.4*(p.mods.dash||0));
 const btn=$('mobileDashBtn');
 btn.textContent=p.charges?'➤ '+p.charges:p.dashCooldown.toFixed(1);
 btn.style.setProperty('--fill',(p.charges?360:360*(1-p.dashCooldown/cd))+'deg');
 btn.classList.toggle('charged',!!p.charges);
 $('cast').style.setProperty('--fill',Math.min(360,360*(1-Math.max(0,p.ready-w.elapsed)/(p.mods.battery?12:15)))+'deg');
 for(const el of document.querySelectorAll('[data-supply]')){
  const k=el.dataset.supply;
  el.textContent=({medkit:'✚',flare:'✹',shield:'⬡'})[k]+' '+p.supplies[k];
 }
}
function drawScenery(o,t){
 ctx.save();ctx.translate(o.x,o.y);
 const r=o.r,k=o.kind;
 rect(ctx,-r+4,-r+6,2*r,2*r,'#02090a66');
 if(k==='car'){
  rect(ctx,-30,-19,60,38,'#1b232a');rect(ctx,-26,-17,52,34,'#6b7672');rect(ctx,-18,-15,34,30,'#1b333c');
  rect(ctx,-11,-16,17,32,'#53625d');stroke(ctx,7,-8,15,2,1,'#a6d8db');stroke(ctx,11,-3,14,-12,1,'#9fbec6');
  for(const y of [-13,9])rect(ctx,24,y,4,5,'#ffb047');
  if(Math.sin(t*6)>0)halo(ctx,28,0,42,'#ffb63266');
 }else if(k==='barrel'){
  oval(ctx,0,0,19,19,'#311815');oval(ctx,0,-2,17,17,'#c35031');oval(ctx,0,-2,14,14,'#8c2c22');
  oval(ctx,8,-11,3,3,'#261716');
  if(o.hp<3){halo(ctx,0,0,36,'#ff732880');oval(ctx,4,-20-t*12%20,7,9,'#ccc8b64a')}
 }else{
  rect(ctx,-r,-r,r*2,r*2,'#222f34');
  for(let y=-16;y<=16;y+=8)rect(ctx,-18,y,36,4,'#597073');
  if(k==='generator')rect(ctx,-14,-14,28,28,o.used?'#35393b':'#986b17');
 }
 ctx.restore();
}
function pulseDodge(p){
 if(reducedMotion.matches||!p.alive)return;
 const dt=world.elapsed-p.perfectAt;
 if(p.perfectAt>=0&&dt<.15){
  const a=visualPosition('player',p),cam=cameraFor(a);
  halo(ctx,a.x-cam.x,a.y-cam.y,100,'#51f6ff92');
 }
}

let kitSignature='';
function dossier(){
 const [j,k]=safeKit(loadout()),w=weaponData[k];
 const signature=j+'/'+k;
 if(kitSignature===signature)return;
 kitSignature=signature;
 const passive=['+20% sát thương','Túi máu hồi 68 HP','150 HP ban đầu','Trụ gây thêm 50% sát thương','+25% tốc độ di chuyển','+30% tỉ lệ chí mạng'];
 const active=['Bắn nhanh gấp đôi trong 6 giây.','Đặt trạm hồi máu trong 8 giây.','Thu hút địch và bật khiên trong 6 giây.','Đặt trụ tự động bắn trong 12 giây.','Ẩn khỏi tầm truy đuổi trong 5 giây.','Bắn xuyên mục tiêu theo hướng ngắm.'];
 $('operatorName').textContent=jobs[j];
 $('passive').textContent=passive[j];$('skillText').textContent=active[j];
 $('weaponTitle').textContent=w.name;
 $('powerStat').textContent=Number((w.damage*(j===0?1.2:1)).toFixed(2))+(w.pellets>1?' × '+w.pellets:'');
 $('rateStat').textContent=(1/w.cooldown).toFixed(1)+'/s';
 $('critStat').textContent=j===5?'38%':'8%';
 $('evolution').textContent='Cấp 5 + '+cores.find(o=>o.id===w.core).title+' → '+w.evo;
}
