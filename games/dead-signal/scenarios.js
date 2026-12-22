startSolo();frame(performance.now());
assert.equal(cores.length,60);assert.equal(new Set(cores.map(c=>c.id)).size,60);
assert.equal(Object.keys(weaponData).length,12);
let hero=world.players[myId];
for(const k of Object.keys(weaponData)){
 startWorld();hero=world.players[myId];hero.weapon=k;hero.invuln=200;
 for(const c of cores)applyUpgrade(hero,c);
 hero.weaponLevel=5;assert.ok(evolution(hero));
 for(let i=0;i<90;i++){
  if(world.paused)processUpgradeChoice(myId,world.levelUp.offers[myId][0].id,world.teamLevel);
  inputs[myId]={manual:true,angle:0,dash:i===5,vx:0,vy:0};
  simulate(.025);
  if(i%10===0){drawWorld();fxStep(.025)}
 }
 assert.ok(hero.shots>0&&Number.isFinite(hero.x));assert.ok(JSON.stringify(networkWorld()).length>0);
}
console.log('12 weapons, 60 cores');
for(const dt of [.033,1/60,1/120]){
 startWorld();Object.assign(hero,{x:1120,y:970,aim:0});world.props=[];
 inputs[myId]={dash:true,vx:0,vy:0};
 for(let i=0;i<Math.ceil(.16/dt);i++)stepPlayer(hero,dt);
 assert.ok(Math.abs(hero.x-1252)<1e-5,hero.x);assert.equal(hero.charges,0);
}
console.log('dash timing');
startWorld();role='host';const other=makePlayer('test','Nam',1);world.players.test=other;prepare(other,[1,'tesla']);
Object.assign(other,{x:hero.x,y:hero.y,invuln:0});hurtPlayer(other,200);
inputs[myId]={help:true};for(let i=0;i<31;i++)updateRevive(.1);
assert.ok(other.alive&&hero.rescues===1);
addTeamXp(100);assert.ok(world.paused);
const old=JSON.stringify(world.levelUp.offers.test);
action(myId,'roll',{level:world.teamLevel,item:'level'});
assert.equal(old,JSON.stringify(world.levelUp.offers.test));assert.equal(hero.rolls,2);
for(const p of team())processUpgradeChoice(p.id,world.levelUp.offers[p.id][0].id,world.teamLevel);
assert.ok(!world.paused);
console.log('host: revive and independent draft');
for(let n=1;n<=20;n++){
 assert.equal(world.wave,n);assert.equal(world.stage,Math.floor((n-1)/2));
 if(!(n%5)){
  const b=world.zombies.find(q=>q.type==='boss');assert.ok(b);
  for(const f of [1,.55,.25]){b.hp=b.maxHp*f;bossMove(b,hero)}
  assert.equal(b.phase,3);killZombie(b,myId);
 }
 for(const p of team())p.invuln=300;
 for(let j=0;j<10;j++){world.event=j;fieldTick(.02);drawWorld();fxStep(.02)}
 world.kills=world.nextWaveAt;world.progress=STAGES[world.stage].goal;
 waveTick(.02);
 if(n<20){
  assert.ok(world.rest);world.paused=false;world.levelUp=null;world.teamXp=0;
  hero.scrap=500;world.builds=[];hero.x=100;hero.y=100;hero.aim=0;
  action(myId,'build',n%8);assert.equal(world.builds.length,1,"wave "+n+" blocked "+hitsObstacle(158,100,22));
  waveTick(11);assert.equal(world.builds.length,1);
 }
}
assert.ok(world.exit&&!world.over);
hero.x=world.exit.x;hero.y=world.exit.y;
for(let i=0;i<51&&!world.over;i++)waveTick(.1);
assert.ok(world.over&&world.won);console.log('20 waves · 4 boss phases · events · building · victory');
startWorld();
hero.x=202;hero.y=292;hero.aim=0;hero.scrap=999;world.rest=3;
action(myId,'build',0);
assert.equal(world.builds.length,0);assert.equal(hero.scrap,999);
world.rest=0;
for(let j=0;j<6;j++){
 hero.job=j;hero.ready=0;
 action(myId,'cast');assert.ok(hero.ready>0);
}
for(const k of specials)spawnEnemy(k,{x:1060,y:920});
for(let tick=0;tick<200;tick++){
 hero.invuln=other.invuln=5;
 updateEnemies(.03);world.elapsed+=.03;fieldTick(.03);
}
assert.ok(world.zombies.every(z=>Number.isFinite(z.x+z.y)));
const snapshot=JSON.parse(JSON.stringify(networkWorld()));
role='client';myId='test';handleClientData({type:'state',seq:500,world:snapshot});
drawWorld();fxStep(.015);assert.equal(world.players.test.id,'test');
console.log('wall rejection · jobs · special enemies · client snapshot');
role="solo";myId=hero.id;startWorld();world.mode=1;hero=world.players[myId];beginStage(2);
Object.assign(world,{event:2,site:{x:100,y:100,r:152,since:0},elapsed:12,wave:6,bossDown:true});
Object.assign(hero,{x:world.zone.x,y:world.zone.y,invuln:0});
for(const q of team())if(q!==hero)q.alive=false;
fieldTick(.01);assert.equal(hero.hp,100);
hurtPlayer(hero,20);assert.equal(hero.hp,90);
for(let i=0;i<120;i++)updateMission(1/30);
hero.x=500;hero.y=500;world.zone={x:1100,y:970,r:185};
updateMission(4);assert.ok(Math.abs(world.progress-4)<.001);
world.kills=world.nextWaveAt;world.spawnTimer=0;let count=world.zombies.length;
waveTick(.1);assert.equal(world.zombies.length,count);
hero.invuln=0;world.elapsed=14;fieldTick(.01);assert.equal(hero.hp,85);
hero.invuln=0;world.elapsed=26;fieldTick(.01);assert.equal(hero.hp,85);
hero.x=1100;hero.y=970;for(let i=0;i<180;i++)updateMission(1/30);
assert.equal(world.progress,10);waveTick(.01);assert.ok(world.rest);
console.log('station · 4 + 6 seconds · protection · wave cleared');
startWorld();hero=world.players[myId];
for(const job of [0,1,2,3,4,5]){
 hero.job=job;
 for(const weapon of Object.keys(weaponData)){
  hero.weapon=weapon;soldier(ctx,hero,1,.1,true);
 }
}
let track=[];
for(const mode of [0,1,2]){
 world.mode=mode;world.zombies=[];spawnEnemy('walker',{x:110,y:110});
 track.push(world.zombies[0].hp);
}
assert.ok(track[0]<track[1]&&track[1]<track[2]);
world.elapsed=3;hero.mods.perfect=1;hero.invuln=0;
danger(hero,120,.07,18);
inputs[myId]={dash:true,vx:1,vy:0};stepPlayer(hero,.02);
assert.equal(hero.perfectAt,3);assert.equal(hero.charges,1);
for(const mode of [0,1,2]){detail=mode;drawWorld();fxStep(.02)}
console.log('V3 · 72 previews · difficulty · perfect dodge · graphics');
dossier();
