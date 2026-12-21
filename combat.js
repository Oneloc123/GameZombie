'use strict';
const dist=(a,b)=>Math.hypot(a.x-b.x,a.y-b.y);
const team=()=>Object.values(world.players);
const living=()=>team().filter(p=>p.alive);
function heal(p,n){if(p.alive)p.hp=Math.min(p.maxHp,p.hp+n*(p.mods.med?1.5:1))}
function mark(a,label,color='#ffdf84',r=0,duration=.48,end=null){
 if(world.marks.length>=48)world.marks.shift();
 world.marks.push({x:a.x,y:a.y,label,color,r,duration,until:world.elapsed+duration,ex:end?.x,ey:end?.y});
}
function hurtPlayer(p,raw){
 if(!p.alive||p.invuln>0||world.over)return;
 const m=p.mods;
 p.hp=Math.max(0,p.hp-Math.max(3,raw*([.75,1,1.25][world.mode]||1)-p.armor)*(p.shieldTime>0?.25:1)*(atStation(p)?.5:1));
 p.invuln=m.ward?.65:.22;
 if(m.immortal&&!p.usedShield&&p.hp<p.maxHp*.2){p.shieldTime=4;p.usedShield=true}
 if(m.thorns)area(p,p,88,3);
 if(p.hp>0)return;
 if(m.life&&!p.usedLife){p.usedLife=true;p.hp=p.maxHp*.6;p.invuln=3;mark(p,'TÁI SINH');return}
 p.alive=false;p.bleed=20;p.revive=0;p.dashTime=0;
 addChat('',p.name+' đã gục! Giữ E ở gần trong 3 giây.',true);
}
function updateRevive(dt){
 for(const p of team()){
  if(p.alive||p.bleed<=0)continue;
  p.bleed=Math.max(0,p.bleed-dt);
  const a=inputs[p.id]||{},len=Math.max(1,Math.hypot(a.vx||0,a.vy||0));
  moveEntity(p,(a.vx||0)*50*dt/len,(a.vy||0)*50*dt/len,15);
  const q=living().find(t=>inputs[t.id]?.help&&dist(p,t)<80&&clearShot(p,t));
  p.revive=q?p.revive+dt*(q.mods.rescue?2:1):0;
  if(p.revive>=3){p.alive=true;p.hp=p.maxHp*.5;p.invuln=2.5;p.revive=p.bleed=0;q.rescues++;mark(p,'ĐÃ CỨU','#9effaf')}
 }
}
function killZombie(z,id){
 const i=world.zombies.indexOf(z);if(i<0)return;
 world.zombies.splice(i,1);
 if(z.type==='nest')return;
 const p=world.players[id];world.kills++;
 if(STAGES[world.stage].type==='kill')world.progress++;
 if(z.type==='boss'){world.bossDown=true;if(world.wave===20)world.progress=1}
 if(z.type==='boomer'){mark(z,'','#ff704e',95);for(const q of living())if(dist(q,z)<95)hurtPlayer(q,24)}
 if(z.type==='splitter')for(const x of [-18,18])spawnEnemy('runner',{x:z.x+x,y:z.y},.42);
 if(p){
  p.kills++;p.scrap+=(world.event===8?10:5)+2*(p.mods.scrap||0);
  p.streak=world.elapsed-p.lastKill<2?p.streak+1:1;p.peak=Math.max(p.streak,p.peak);p.lastKill=world.elapsed;
  if(p.mods.surge)p.ready--;
  if(p.mods.necro&&Math.random()<.2)place(p,'ally',z,9);
  if(p.mods.blast)area(p,z,85,2);
 }
 addTeamXp(Math.round((z.type==='boss'?90:z.type==='tank'?22:10)*(1+.2*(p?.mods.mentor||0))));
}
function hit(p,z,n,crit=false,push=0,angle=0){
 if(z.hp<=0||world.over)return;
 if(z.type==='shield'&&push&&Math.cos(angle-z.face)<-.4&&!p?.mods.pierce)n*=.22;
 if(p){
  if(p.mods.execute&&z.hp<z.maxHp*.3)n*=1.8;
  if(p.mods.boss&&z.type==='boss')n*=1.5;
  p.damageDealt+=Math.min(z.hp,n);
  if(p.mods.vamp)heal(p,Math.min(z.hp,n)*.05);
 }
 if(crit&&p)p.critAt=world.elapsed;
 z.impact=angle;if(push)z.lean=world.elapsed+.12;
 z.tint=z.burn>world.elapsed?'#f47f37':z.ice>world.elapsed?'#74d7ff':p?.weapon==='tesla'?'#83b4ff':'#754344';
 z.hp-=n;z.flash=world.elapsed+.075;
 mark(z,(crit?'✦ ':'')+Number(n.toFixed(1)),crit?'#ffe055':'#fff');
 if(z.hp<=0){killZombie(z,p?.id);return}
 if(push&&z.type!=='boss'&&z.type!=='nest'){
  const d=push*(1+.5*(p?.mods.force||0))*(z.type==='tank'?.35:1);
  moveEntity(z,Math.cos(angle)*d,Math.sin(angle)*d,z.r);
 }
}
function area(p,a,r,n,color='#ffa655'){
 mark(a,'',color,r,.25);
 for(const z of [...world.zombies])if(dist(a,z)<r+z.r)hit(p,z,n);
}
function chain(p,a,n,count){
 let prev=a;const seen=new Set([a]);
 while(count--){
  const z=world.zombies.find(z=>!seen.has(z)&&dist(prev,z)<175);
  if(!z)break;
  mark(prev,'','#77deff',0,.18,z);hit(p,z,n);seen.add(z);prev=z;
 }
}
function stepPlayer(p,dt){
 const a=inputs[p.id]||{},m=p.mods,t=world.elapsed;
 for(const k of ['cooldown','invuln','shieldTime','dashCooldown'])p[k]=Math.max(0,p[k]-dt);
 heal(p,(m.regen||0)*dt);
 const cap=m.double?2:1,cd=Math.max(1,3-.4*(m.dash||0));
 if(p.charges<cap&&!p.dashCooldown){p.charges++;if(p.charges<cap)p.dashCooldown=cd}
 const x=a.vx||0,y=a.vy||0,l=Math.hypot(x,y);
 if(a.dash&&!p.held&&p.charges&&!p.dashTime){
  p.charges--;if(!p.dashCooldown)p.dashCooldown=cd;
  const dir=l>.05?Math.atan2(y,x):a.manual?a.angle:p.aim;
  p.dashX=Math.cos(dir);p.dashY=Math.sin(dir);p.dashTime=.15;p.invuln=Math.max(.12,p.invuln);p.dashed=t;
  if(m.perfect&&(world.hazards.some(h=>h.at>=t&&h.at-t<=.14&&dist(p,h)<h.r)||world.zombies.some(z=>dist(z,p)<z.r+33&&z.attack<.16)||world.acid.some(b=>dist(b,p)<44))){
   p.perfectAt=t;p.charges=Math.min(cap,p.charges+1);if(p.charges===cap)p.dashCooldown=0;mark(p,'PERFECT','#82ffda');
  }
  if(m.shadow)place(p,'decoy',p,3);
  if(m.shockDash)chain(p,p,5,6);
  if(m.iceDash)for(const z of world.zombies)if(dist(z,p)<160)z.stun=1.3;
 }
 p.held=!!a.dash;
 const sprint=Math.min(p.dashTime,dt),v=220*(1+p.speedBonus);
 if(sprint){
  moveEntity(p,p.dashX*v*4*sprint,p.dashY*v*4*sprint,15);p.dashTime-=sprint;
  if(m.flameDash&&t>=(p.fireAt||0)){place(p,'fire',p,2);p.fireAt=t+.05}
  if(m.bladeDash)for(const z of [...world.zombies])if(dist(p,z)<z.r+32&&z.cut!==p.dashed){z.cut=p.dashed;hit(p,z,6)}
 }
 moveEntity(p,x*v*(dt-sprint)/Math.max(1,l),y*v*(dt-sprint)/Math.max(1,l),15);
 const k=p.weapon,w=weaponData[k],target=a.manual?null:autoTarget(p,w);
 p.aim=a.manual?a.angle:target?Math.atan2(target.y-p.y,target.x-p.x):l>.05?Math.atan2(y,x):p.aim;
 if(world.rest||!(target||a.manual)){p.heat=0;return}
 if(p.cooldown>0||a.help)return;
 const evo=!!evolution(p),crit=Math.random()<.08+(p.job===5?.3:0)+.08*(m.focus||0);
 p.shots++;p.lastShot=t;
 const damage=w.damage*(1+(p.weaponLevel-1)*.2+.2*(m.power||0)+(p.job===0?.2:0))*
 (evo?1.6:1)*(m.glass?2:1)*(m.rage?2-p.hp/p.maxHp:1)*(m.lucky&&p.shots%10===0?5:1)*(crit?2+(m.sharp?.5:0):1);
 if(k==='mini'||m.heat)p.heat=Math.min(1.3,p.heat+.11);
 p.cooldown=w.cooldown/(p.perfectAt>=0&&t-p.perfectAt<2?1.2:1)/(1+.12*(m.haste||0)+p.heat+(t<p.fury?1:0));
 if(k==='knife'){
  for(const z of [...world.zombies])if(dist(z,p)<w.range+z.r&&clearShot(p,z)&&(evo||Math.cos(Math.atan2(z.y-p.y,z.x-p.x)-p.aim)>.25))hit(p,z,damage,crit,20,p.aim);
  return;
 }
 const count=w.pellets+(m.twin||0)+(evo&&['dual','boom','pistol'].includes(k)?1:0);
 for(let i=0;i<count&&world.bullets.length<240;i++){
  const dir=p.aim+(Math.random()-.5)*w.spread+(i-(count-1)/2)*.045,dx=Math.cos(dir),dy=Math.sin(dir),off=k==='dual'?(p.shots%2?9:-9):0;
  world.bullets.push({id:world.nextEntity++,x:p.x+dx*21-dy*off,y:p.y+dy*21+dx*off,vx:dx*w.speed,vy:dy*w.speed,
   life:w.life*(1+.2*(m.reach||0)),owner:p.id,damage,crit,evo,k,seen:[],bounce:!!m.bounce,
   pierce:(m.pierce||0)+(k==='sniper'?(evo?40:4):k==='boom'?50:evo&&k==='rifle'?3:0)});
 }
}
const grid=new Map(), cell=(x,y)=>Math.floor(x/100)+100*Math.floor(y/100);
function fly(dt){
 for(const bucket of grid.values())bucket.length=0;
 for(const z of world.zombies){
  const c=cell(z.x,z.y);if(!grid.has(c))grid.set(c,[]);grid.get(c).push(z);
 }
 world.bullets=world.bullets.filter(b=>{
  const p=world.players[b.owner];if(!p)return false;
  const m=p.mods,k=b.k;
  b.life-=dt;
  if(k==='boom'&&b.life<.57){
   if(!b.back){b.back=true;b.seen=[]}
   const d=dist(p,b);if(d<18)return false;
   b.vx=(p.x-b.x)*760/d;b.vy=(p.y-b.y)*760/d;
  }
  const steps=Math.ceil(Math.hypot(b.vx,b.vy)*dt/16);
  for(let i=0;i<steps;i++){
   b.x+=b.vx*dt/steps;b.y+=b.vy*dt/steps;
   const prop=world.props.find(o=>!o.open&&o.hp>0&&dist(o,b)<o.r);
   if(prop||b.life<=0||b.x<0||b.y<0||b.x>WORLD_W||b.y>WORLD_H||hitsObstacle(b.x,b.y,3)){
    if(prop||hitsObstacle(b.x,b.y,3))mark(b,'✦','#ffc67e',0,.16);
    if(prop){prop.hp-=b.damage;if(prop.hp<=0&&prop.kind==='barrel')area(p,prop,155,18)}
    if(k==='rocket')area(p,b,110,b.damage);
    return false;
   }
   const c=cell(b.x,b.y);
   for(const off of [0,1,-1,100,-100,101,-101,99,-99])for(const z of grid.get(c+off)||[]){
    if(z.hp<=0||b.seen.includes(z.id)||dist(b,z)>z.r+5+Math.min(21,(m.caliber||0)*3))continue;
    b.seen.push(z.id);
    if(k==='flame'||m.fire||m.toxic){z.burn=world.elapsed+(m.toxic?3:1.6);z.by=p.id}
    if(m.frost)z.ice=world.elapsed+1;
    hit(p,z,b.damage,b.crit,k==='shotgun'?28:5,Math.atan2(b.vy,b.vx));
    if(m.bolt||k==='tesla')chain(p,z,b.damage*.65,b.evo?6:k==='tesla'?3:2);
    if(k==='rocket'&&b.evo)for(let i=0;i<6;i++){
     const a=i*Math.PI/3;
     area(p,{x:b.x+110*Math.cos(a),y:b.y+110*Math.sin(a)},42,b.damage*.3);
    }
    if(k==='rocket'||m.shard||k==='flame'&&b.evo)area(p,b,k==='rocket'?(b.evo?165:110):60,b.damage*.65);
    if(b.bounce){
     const next=world.zombies.find(q=>!b.seen.includes(q.id)&&dist(q,b)<250);
     if(next){const d=dist(b,next)||1;b.vx=760*(next.x-b.x)/d;b.vy=760*(next.y-b.y)/d;b.bounce=false;return true}
    }
    if(b.pierce--<=0)return false;
   }
  }
  return true;
 });
}
