'use strict';
const bosses=['The Butcher','Mother Hive','The Devourer','Patient Zero'];
const events=['Trăng máu · địch tăng tốc','Mất điện · tầm nhìn hẹp','Mưa axit · trú vòng xanh','Tiếp tế · đến kiện hàng','Cứu hộ · tìm người sống','Bầy đàn · tăng viện','Thương nhân · mở Xưởng','Ổ dịch · tránh vùng đỏ','Cơn sốt vàng · x2 phế liệu','Đêm im lặng · tiếng súng hút địch'];
const structures=['Rào gỗ','Gai','Mìn','Tường thép','Trụ súng','Trạm máu','Tháp điện','Máy khiên'];
const prices=[20,30,40,60,100,120,150,200];
const distToNext=()=>Math.max(0,world.nextWaveAt-world.kills);
function initRun(){
 Object.assign(world,{exit:null,run:Date.now(),marks:[],builds:[],props:[],rest:0,event:-1,pings:[],hazards:[],bossDown:false,clock:0});
 for(const p of team())prepare(p,p.id===myId?loadout():p.loadout);
 for(const s of STAGES){
  if(s.type==='kill')s.goal=22;
  if(s.type==='collect')s.goal=6;

 }
 beginStage(0);startWave();
}
function atStation(p){
 return !!world.zone&&dist(p,world.zone)<=world.zone.r;
}
// Start each rain event with a dry window for reaching cover.
function rainPhase(w){
 const age=Math.max(0,w.elapsed-(w.site?.since??w.elapsed))%25;
 return {wet:age>=10,left:Math.ceil((age<10?10:25)-age)};
}
function startWave(){
 const w=world,n=w.wave;
 w.nextWaveAt=w.kills+10+n+3*(team().length-1);
 w.safe=null;w.bossDown=n%5!==0;w.rest=0;w.event=n===1?-1:Math.floor(Math.random()*10);
 w.site={...(w.event===2&&w.zone?w.zone:freeSpot(65)),since:w.elapsed,r:w.event===2?(w.zone?.r||152):110};
 if(n%2===1){
  if(n>1)for(let i=0;i<6;i++)spawnZombie();
  w.props=[];w.hazards=[];w.pings=[];
  for(const kind of ['barrel','barrel','door','car','generator','fence','barrel']){
   const a=freeSpot(55);
   if(!w.builds.some(b=>dist(b,a)<70)&&!w.items.some(i=>dist(i,a)<55)&&!w.props.some(o=>dist(o,a)<80)&&!team().some(p=>dist(p,a)<100))w.props.push({...a,kind,r:kind==='car'?32:21,hp:kind==='barrel'?4:14});
  }
 }
 if(!w.bossDown)spawnEnemy('boss',freeSpot(68));
 w.warning=w.elapsed+([0,1,2,5,7,9].includes(w.event)?5:0);w.hordePending=w.event===5;
 for(const p of team()){p.invuln=2;p.scrap+=10}
 addChat('','Đợt '+n+' · '+(w.bossDown?events[w.event]||'Khởi động':bosses[n/5-1]),true);
}
function waveTick(dt){
 const w=world;
 if(!living().length){finish(false);return}
 if(w.rest>0){
  w.rest=Math.max(0,w.rest-dt);
  if(!w.rest){w.wave++;startWave()}
  return;
 }
 const s=STAGES[w.stage];
 if(w.bossDown&&!distToNext()&&(w.wave%2||w.progress>=s.goal||s.type==='boss')){
  if(w.wave===20){
   if(!w.exit){
    w.exit={...freeSpot(100),r:124,hold:0};
    w.safe=null;w.event=-1;w.hazards=[];
    addChat('','Đến điểm di tản màu xanh và giữ 5 giây để chiến thắng!',true);
   }
   const inside=living().some(q=>dist(q,w.exit)<w.exit.r);
   w.exit.hold=Math.max(0,w.exit.hold+(inside?dt:-dt*.5));
   if(w.exit.hold>=5)finish(true);
   return;
  }
  // Open the workshop on the map where the next wave will be played.
  if(w.wave%2===0){
   w.props=[];w.builds=[];w.marks=[];w.pings=[];
   beginStage(w.wave/2);
  }
  w.safe=null;w.rest=10;w.event=-1;w.zombies=[];w.bullets=[];w.acid=[];w.hazards=[];
  for(const p of team()){p.scrap+=w.wave%5?20:100;heal(p,20)}
  if(w.wave%5===0)addTeamXp(w.xpToNext);
  return;
 }
 if(!distToNext()&&w.bossDown&&s.type!=='kill')return;
 w.spawnTimer-=dt;
 if(w.spawnTimer<=0){
  if(w.zombies.length<Math.min(55,13+w.wave*2+team().length*2))spawnZombie();
  w.spawnTimer=Math.max(.32,1.15-w.wave*.04)/Math.sqrt(team().length);
 }
}
function place(p,kind,pos,life=9999){
 if(world.builds.length>=65)return;
 world.builds.push({x:pos.x,y:pos.y,kind,owner:p.id,life,hp:(kind===3?250:75)*(1+.5*(p.mods.repair||0)),next:0});
}
function costOf(p,i){
 return Math.ceil(prices[i]*Math.max(.4,1-.2*(p.mods.builder||0))*(world.event===6?.6:1));
}
function action(id,key,arg){
 const w=world,p=w?.players?.[id];if(!p||!w.started||w.over)return;
 if(w.paused){
  const l=w.levelUp,opts=l?.offers[id];
  if(!opts||l.choices[id]||arg?.level!==l.level||!p.rolls)return;
  const o=opts.find(c=>c.id===arg.item);
  if(key==='ban'&&o&&o.id!=='level'&&p.ban.length<8&&o.id!==weaponData[p.weapon].core)p.ban.push(o.id);
  else if(key!=='roll')return;
  p.rolls--;l.offers[id]=optionsFor(p,key==='roll'?o:null);renderLevelUp();broadcastState();return;
 }
 if(!p.alive)return;
 const t=w.elapsed;
 if(key==='cast'&&p.ready<=t&&!w.rest){
  p.ready=t+(p.mods.battery?12:15);
  if(p.job===0)p.fury=t+6;
  if(p.job===1)place(p,5,p,8);
  if(p.job===2){p.taunt=t+6;p.shieldTime=6}
  if(p.job===3)place(p,4,p,12);
  if(p.job===4)p.hidden=t+5;
  if(p.job===5){
   const end={x:p.x+3100*Math.cos(p.aim),y:p.y+3100*Math.sin(p.aim)};
   mark(p,'','#aaf3ff',0,.35,end);
   for(const z of [...w.zombies]){
    const a=Math.atan2(z.y-p.y,z.x-p.x)-p.aim;
    if(Math.cos(a)>0&&Math.abs(Math.sin(a)*dist(z,p))<z.r+25)hit(p,z,28,true);
   }
  }
 }
 if(key==='ping'&&p.nextPing<=t){
  p.nextPing=t+1;
  const item=arg?w.supplies.slice().sort((a,b)=>dist(a,p)-dist(b,p))[0]:null;
  w.pings.push({x:item?.x??p.x+110*Math.cos(p.aim),y:item?.y??p.y+110*Math.sin(p.aim),item:!!arg,until:t+5});
 }
 if(key==='give'){
  const q=living().find(q=>q!==p&&dist(p,q)<120);
  if(q&&p.supplies.medkit&&q.supplies.medkit<3){p.supplies.medkit--;q.supplies.medkit++;mark(q,'+1 ✚')}
 }
 if(key==='use'){
  const o=w.props.find(o=>dist(p,o)<85&&o.hp>0);
  if(o?.kind==='door')o.open=!o.open;
  if(o?.kind==='generator'&&!o.used){o.used=true;p.scrap+=45;p.ready=t;mark(p,'+45')}
 }
 if(key==='build'&&Number.isInteger(arg)&&prices[arg]&&(w.rest||w.event===6)){
  const cost=costOf(p,arg);
  const a={x:p.x+58*Math.cos(p.aim),y:p.y+58*Math.sin(p.aim)};
  if(p.scrap>=cost&&w.builds.length<65&&!hitsObstacle(a.x,a.y,22)&&!w.builds.some(b=>dist(b,a)<35)&&!w.props.some(o=>o.hp>0&&dist(o,a)<o.r+22)&&a.x>24&&a.y>24&&a.x<WORLD_W-24&&a.y<WORLD_H-24){
   place(p,arg,a);p.scrap-=cost;mark(p,'−'+cost);
  }else mark(p,'Thiếu vật liệu / vị trí bị chặn');
 }
 if(key==='buy'&&(w.rest||w.event===6)&&p.scrap>=30&&p.supplies.medkit<3){p.scrap-=30;p.supplies.medkit++}
}
function fieldTick(dt){
 const w=world,t=w.elapsed,ps=living();
 w.marks=w.marks.filter(a=>a.until>t);w.pings=w.pings.filter(a=>a.until>t);
 if(w.rest)return;
 if(w.hordePending&&t>=w.warning){w.hordePending=false;for(let i=0;i<10;i++)spawnZombie()}
 for(const b of w.builds){
  b.life-=dt;const p=w.players[b.owner];
  if(!p||b.life<=0||b.hp<=0){b.life=0;continue}
  if(b.next>t)continue;
  const k=b.kind,boost=(p.job===3?1.5:1)*(p.mods.engine?1.5:1);
  b.next=t+.45;
  if(k===5||k===7)for(const q of ps)if(dist(q,b)<125){
   if(k===5){
    heal(q,p.job===1?6:3);
    if(q.taunt>t&&p.job===1){q.shieldTime=Math.max(1,q.shieldTime);area(q,q,80,1.5,'#83efca')}
   }else q.shieldTime=Math.max(q.shieldTime,1);
  }
  if(k===6)chain(p,b,3*boost,4);
  if(k===4||k==='ally'){
   const z=w.zombies.find(z=>dist(b,z)<360&&clearShot(b,z));
   if(z){mark(b,'','#ffc477',0,.15,z);hit(p,z,2.2*boost*(ps.some(q=>q.taunt>t&&dist(q,z)<155)?1.5:1))}
  }
  if(k===1||k==='fire')area(p,b,43,1.5*boost);
  if(k===2&&w.zombies.some(z=>dist(b,z)<52)){area(p,b,130,16);b.life=0}
 }
 w.builds=w.builds.filter(b=>b.hp>0&&b.life>0);
 for(const h of w.hazards){
  if(t<h.at)continue;
  if(t>=h.next){h.next=t+.65;for(const p of ps)if(dist(p,h)<h.r)hurtPlayer(p,h.dmg)}
 }
 w.hazards=w.hazards.filter(h=>h.end>t);
 const tick=Math.floor(t*4);if(tick===w.clock)return;w.clock=tick;
 for(const p of ps){
  const m=p.mods;
  if(w.event===2&&tick%4===0&&rainPhase(w).wet&&!atStation(p)&&dist(p,w.site)>w.site.r)hurtPlayer(p,5);
  if(w.event===7&&t>=(w.warning||0)&&dist(p,w.site)<110)hurtPlayer(p,8);
  if([3,4].includes(w.event)&&dist(p,w.site)<45){
   for(const q of ps){q.scrap+=65;heal(q,30);q.rolls++}
   w.event=-1;mark(p,'+65 · +1 đổi');
  }
  if(m.angel&&tick%4===0)for(const q of ps)heal(q,3);
  if(m.orbit)for(const z of [...w.zombies])if(Math.abs(dist(z,p)-72)<z.r+14)hit(p,z,1.3);
  if(m.nova&&tick%16===0)area(p,p,160,5);
  if(m.storm&&tick%12===0)chain(p,p,8,5);
  if(m.well&&tick%32<5){
   const a={x:p.x+130*Math.cos(p.aim),y:p.y+130*Math.sin(p.aim)};
   mark(a,'','#d487ff',105,.25);
   for(const z of w.zombies)if(dist(z,a)<220&&z.type!=='boss')moveEntity(z,(a.x-z.x)*.32,(a.y-z.y)*.32,z.r);
  }
 }
 for(const z of [...w.zombies])if(z.burn>t)hit(w.players[z.by],z,.4);
}
