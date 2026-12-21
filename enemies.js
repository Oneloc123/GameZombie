'use strict';
const specials=['hunter','screamer','shield','burrower','leech','splitter','stalker','charger','medic','mimic'];
function installTypes(){
 specials.forEach((name,i)=>TYPES[name]={hp:[1.4,2,3,1,1.6,2,1,3,1.5,2][i],r:18,sp:1,dmg:14,
  col:['#bd734c','#cf6daa','#8093ad','#91715b','#ac305c','#e49744','#738399','#b95336','#5aa7a7','#a8d766'][i]});
 TYPES.nest={hp:4,r:25,sp:0,dmg:0,col:'#a04478'};
}
function spawnEnemy(type,pos,scale=1){
 if(world.zombies.length>=80&&type!=='boss')return;
 const k=TYPES[type],boss=type==='boss',n=world.wave;
 const hp=(boss?75+n*10:k.hp*(2+n*.32))*scale*([.8,1,1.25][world.mode]||1)*(1+(team().length-1)*(boss?.65:.14));
 world.zombies.push({id:world.nextEntity++,type,...pos,hp,maxHp:hp,r:k.r,speed:boss?62:(60+Math.min(45,n*3))*k.sp,attack:0,stun:0,skill:2,face:0,turn:0,phase:1});
}
function spawnZombie(){
 const pool=STAGES[world.stage].types;
 const type=world.wave>1&&Math.random()<.42?randomPick(specials.slice(0,world.wave)):randomPick(pool);
 spawnEnemy(type,randomSpawnNearPlayer());
}
function danger(a,r,delay,dmg,life=.22){
 const t=world.elapsed+delay;
 world.hazards.push({x:a.x,y:a.y,r,at:t,next:t,end:t+life,dmg});
}
function bossMove(z,p){
 const n=world.wave,idx=z.turn++%3;
 z.phase=z.hp<z.maxHp/3?3:z.hp<z.maxHp*.66?2:1;
 z.skill=4.4-z.phase*.75;
 if(n===5){
  if(idx===1)danger(z,160,.7,30);
  else{z.wind=.6;z.dir=z.face;z.rush=.65;z.speed=z.hp<z.maxHp/2?105:74}
 }
 if(n===10){
  if(idx===0)spawnEnemy('nest',freeSpot(38));
  if(idx===1)for(let i=0;i<2+z.phase;i++)spawnEnemy('runner',{x:z.x+i*10,y:z.y});
  for(const q of living())danger(q,90,.85,15,4);
 }
 if(n===15){
  if(idx===0)for(const q of living())moveEntity(q,(z.x-q.x)*.35,(z.y-q.y)*.35,15);
  if(idx===1){
   const food=world.zombies.find(q=>q!==z&&dist(q,z)<250);
   if(food){world.zombies.splice(world.zombies.indexOf(food),1);z.hp=Math.min(z.maxHp,z.hp+12)}
  }
  danger(p,125,1,19,5);
 }
 if(n===20){
  for(const q of living())danger(q,120,.9,24,2);
  if(z.phase>=2){spawnEnemy(randomPick(specials),randomSpawnNearPlayer());world.props.push({...freeSpot(44),kind:'fence',hp:8,r:25})}
  if(z.phase===3){
   const safe={x:p.x,y:p.y};mark(safe,'TẬP HỢP','#87ffa8',160,3);
   world.safe={...safe,at:world.elapsed+3};
  }
 }
}
function updateEnemies(dt){
 const w=world,t=w.elapsed,ps=living();
 if(w.safe&&w.safe.at<=t){for(const p of ps)if(dist(p,w.safe)>160)hurtPlayer(p,24);w.safe=null}
 for(const z of [...w.zombies]){
  if(z.hp<=0)continue;
  const k=z.type;
  if(z.stun>0&&k!=='boss'){z.stun-=dt;continue}
  z.attack-=dt;z.skill-=dt;
  if(k==='nest'){
   const b=w.zombies.find(q=>q.type==='boss');if(b)b.hp=Math.min(b.maxHp,b.hp+dt*3);
   continue;
  }
  const score=p=>dist(p,z)-(p.taunt>t?5000:w.event===9&&t>=w.warning&&t-p.lastShot<.6?400:0);
  const p=ps.filter(q=>q.hidden<=t&&q.alive).sort((a,b)=>score(a)-score(b))[0];
  const target=w.builds.find(b=>b.kind==='decoy'&&dist(z,b)<320)||p;
  if(!target)continue;
  const d=dist(target,z);
  z.face=Math.atan2(target.y-z.y,target.x-z.x);
  if(k==='boss'&&z.skill<=0)bossMove(z,target);
  if(k==='mimic'&&!z.awake){if(d>110)continue;z.awake=true}
  if(k==='spitter'&&d<380&&clearShot(z,target)){
   if(z.attack<=0){danger(target,58,.8,12,2.4);z.attack=2.4}
   continue;
  }
  if(k==='medic'&&z.skill<=0){for(const q of w.zombies)if(dist(z,q)<155)q.hp=Math.min(q.maxHp,q.hp+1);mark(z,'+','#8effbc',155);z.skill=3}
  if(k==='screamer'&&z.skill<=0&&distToNext()>0){spawnZombie();spawnZombie();z.skill=7;mark(z,'!!!')}
  if(k==='burrower'&&z.skill<=0){z.buried=t+.85;z.dest={x:target.x,y:target.y};danger(target,55,.85,13);z.skill=6}
  if(z.buried>t)continue;
  if(z.dest){if(!hitsObstacle(z.dest.x,z.dest.y,z.r))Object.assign(z,z.dest);z.dest=null}
  if((k==='hunter'||k==='charger')&&d<340&&z.skill<=0){z.wind=.5;z.rush=k==='hunter'?.32:.65;z.dir=z.face;z.skill=4}
  if(z.wind>0){z.wind-=dt;continue}
  const rushing=z.rush>0,dir=rushing?z.dir:z.face;
  if(rushing)z.rush-=dt;
  const block=w.builds.find(b=>[0,3].includes(b.kind)&&dist(z,b)<z.r+24)||w.props.find(o=>!o.open&&o.hp>0&&dist(o,z)<z.r+o.r);
  if(block){block.hp-=dt*(k==='tank'?85:20);continue}
  if(d<=z.r+17){
   if(k==='boomer'){killZombie(z);continue}
   if(z.attack<=0){
    if(target.kind)target.hp-=25;else hurtPlayer(target,TYPES[k].dmg);
    if(k==='leech')z.hp=Math.min(z.maxHp,z.hp+2);
    z.attack=.85;
   }
  }else{
   const slow=z.ice>t||w.flareEffects.some(e=>dist(z,e)<e.radius)||ps.some(q=>q.mods.time&&dist(q,z)<200);
   const v=z.speed*(slow?.42:1)*(rushing?5:1)*(w.event===0&&t>=w.warning?1.4:1)*dt;
   const x=z.x,y=z.y;
   moveEntity(z,Math.cos(dir)*v,Math.sin(dir)*v,z.r);
   if(!rushing&&Math.hypot(x-z.x,y-z.y)<v*.2){
    const turn=(z.id%2?1:-1)*Math.PI/2;
    moveEntity(z,Math.cos(dir+turn)*v,Math.sin(dir+turn)*v,z.r);
   }
  }
 }
}
