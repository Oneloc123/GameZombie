'use strict';
let helpHeld=false;
const loadout=()=>[Number($('job').value),$('gun').value];
const safeKit=a=>Array.isArray(a)&&Number.isInteger(a[0])&&jobs[a[0]]&&typeof a[1]==='string'&&Object.hasOwn(weaponData,a[1])?[a[0],a[1]]:[0,'pistol'];
let record={};
try{record=JSON.parse(localStorage.getItem('ds2')||'{}')||{}}catch{}
function saveRecord(){
 const p=world.players[myId];if(!p||record.run===world.run)return;
 record={run:world.run,games:(record.games||0)+1,wins:(record.wins||0)+Number(world.won),best:Math.max(record.best||0,world.wave),
  kills:(record.kills||0)+p.kills,peak:Math.max(record.peak||0,p.peak),saves:(record.saves||0)+p.rescues};
 try{localStorage.setItem('ds2',JSON.stringify(record))}catch{}
 displayRecord();
}
function displayRecord(){
 $('record').textContent=record.games?record.games+' trận · '+record.wins+' thắng · Đợt cao nhất '+record.best+' · '+record.kills+' mạng · '+record.saves+' cứu · '+[record.kills>=50?'★ Thợ săn':'',record.peak>=10?'★ Cuồng sát':'',record.saves?'★ Hộ vệ':'',record.wins?'★ Giải cứu thành phố':''].join(' '):'Hạ 50 zombie để mở hiệu ứng vương miện. Thành tích lưu trên thiết bị.';
}
function command(key,arg){
 if(role==='client')safeSend(hostConn,{type:'command',key,arg});
 else if(role==='solo'||role==='host')action(myId,key,arg);
}
function btn(box,label,fn){
 const el=document.createElement('button');el.textContent=label;el.onclick=()=>{fn();el.blur()};box.appendChild(el);return el;
}
function rollControls(){
 const box=document.createElement('div'),list=document.createElement('select'),l=world.levelUp,p=world.players[myId];
 box.className='rollbar';list.add(new Option('Không giữ',''));
 for(const c of l.offers[myId])list.add(new Option(c.title,c.id));
 box.appendChild(list);
 for(const [key,label] of [['roll','Giữ & đổi'],['ban','Loại & đổi']]){
  btn(box,label+' · '+p.rolls,()=>{
   if(key==='ban'&&(!list.value||list.value==='level'||list.value===weaponData[p.weapon].core||p.ban.length>=8))return toast('Chọn lõi khác. Giữ lại lõi tiến hóa, tối đa 8 lượt loại.');
   command(key,{level:l.level,item:list.value});
  }).disabled=p.rolls<=0;
 }
 $('levelOptions').after(box);
}
function setupField(){
 installTypes();displayRecord();
 jobs.forEach((j,i)=>$('job').add(new Option(j,i)));
 for(const [id,w] of Object.entries(weaponData))$('gun').add(new Option(w.name,id));
 for(const el of [$('gun'),$('job')])el.onchange=()=>{
  if(role==='client'&&hostConn?.open)safeSend(hostConn,{type:'kit',kit:loadout()});
  el.blur();
 };
 $('cast').onclick=()=>command('cast');
 $('shop').onclick=()=>{$('kitPanel').hidden=!$('kitPanel').hidden};
 $('saveAlly').onpointerdown=e=>{e.preventDefault();e.currentTarget.setPointerCapture(e.pointerId);helpHeld=true};
 for(const k of ['pointerup','pointercancel','lostpointercapture'])$('saveAlly').addEventListener(k,()=>helpHeld=false);
 window.addEventListener('blur',()=>helpHeld=false);
 const actions={c:['Nghề','cast'],z:['Nguy hiểm','ping',false],x:['Vật phẩm','ping',true],v:['Tương tác','use'],t:['Tặng máu','give']};
 for(const [code,[title,key,arg]] of Object.entries(actions))btn($('tools'),code.toUpperCase()+' · '+title,()=>command(key,arg));
 structures.forEach((s,i)=>btn($('plans'),s+' · '+prices[i],()=>command('build',i)));
 btn($('plans'),'Túi máu · 30',()=>command('buy'));
 window.addEventListener('keydown',e=>{
  if(!world?.started||world.paused||e.repeat||['INPUT','TEXTAREA','SELECT'].includes(e.target.tagName))return;
  const k=e.key.toLowerCase();
  if(k==='b')$('shop').click();
  if(actions[k])command(actions[k][1],actions[k][2]);
 });
}
function fieldInfo(p){
 const w=world;
 $('cast').textContent='C · '+jobs[p.job].split(' ')[0]+(p.ready>w.elapsed?' '+Math.ceil(p.ready-w.elapsed):'');
 $('shop').textContent='B · '+p.scrap+' ⚙';
 $('saveAlly').classList.toggle('active',helpHeld||keys.has('e'));
 if($('kitPanel').hidden)return;
 const gun=weaponData[p.weapon];
 const buttons=$('plans').querySelectorAll('button');
 structures.forEach((name,i)=>{
  if(!buttons[i])return;
  const cost=costOf(p,i);
  buttons[i].textContent=name+' · '+cost;
  buttons[i].disabled=!(w.rest||w.event===6)||p.scrap<cost;
 });
 $('gear').textContent=jobs[p.job]+' / '+(evolution(p)?gun.evo:gun.name+' '+p.weaponLevel+'/5')+' · '+p.scrap+' ⚙';
 $('hint').textContent=(w.rest?'Đặt phía trước khi nghỉ':w.event===6?'Thương nhân · giảm 40% xây dựng':'Chờ hết đợt để mua và xây')+' · '+cores.filter(o=>p.mods[o.id]).map(c=>c.title).join(' · ');
}
const debris=[],pool=[];
let freeze=0,beatAt=0;
function debrisAt(a,kind,vx,vy,life){
 if(debris.length>=120)pool.push(debris.shift());
 debris.push(Object.assign(pool.pop()||{},{x:a.x,y:a.y,vx,vy,life,kind}));
}
function corpse(z){
 debrisAt(z,'blood',0,0,5);debrisAt(z,'body',0,0,.38);
}
function kickShot(p){
 if(p.weapon==='knife'||reducedMotion.matches)return;
 const a=p.aim-1.45;
 debrisAt(p,'case',Math.cos(a)*120,Math.sin(a)*120,.55);
 const force=p.weapon==='shotgun'||p.weapon==='rocket'?5:p.weapon==='mini'?1:2;
 if(force>=5||p.shots%3===1)canvas.animate([{transform:'translate('+(-force*Math.cos(p.aim))+'px,'+(-force*Math.sin(p.aim))+'px)'},{transform:'none'}],90);
}
function overlayFx(cam,dt){
 ctx.save();ctx.translate(-cam.x,-cam.y);
 for(let i=debris.length-1;i>=0;i--){
  const a=debris[i];a.life-=dt;if(a.life<=0){pool.push(...debris.splice(i,1));continue}
  a.x+=a.vx*dt;a.y+=a.vy*dt;
  ctx.globalAlpha=Math.min(1,a.life*2);
  if(a.kind==='case'){ctx.fillStyle='#ffce72';ctx.fillRect(a.x,a.y,6,3)}
  else{
   ctx.fillStyle=a.kind==='body'?'#586747':'#761e2990';
   ctx.beginPath();ctx.ellipse(a.x,a.y,17,a.kind==='body'?a.life*36:8,.4,0,6.29);ctx.fill();
  }
 }
 ctx.restore();
 const p=world.players[myId];
 if(p?.alive&&p.hp<p.maxHp*.28){
  ctx.strokeStyle='rgba(255,40,50,'+(.36+.18*Math.sin(loopTime*8))+')';ctx.lineWidth=25;ctx.strokeRect(0,0,W,H);
  if(loopTime>beatAt&&sfxOn&&ac?.state==='running'){tone(100,45,.14,.16);beatAt=loopTime+.78}
 }
}
function drawField(cam,line){
 const w=world,p=w.players[myId],t=w.elapsed;
 if(!p)return;
 const boss=w.zombies.find(z=>z.type==='boss');
 const label=(a,s,c,y=0)=>{ctx.strokeStyle='#08110f';ctx.lineWidth=4;ctx.strokeText(s,a.x,a.y+y);ctx.fillStyle=c;ctx.fillText(s,a.x,a.y+y)};
 const circle=(a,r,c,fill=false,end=6.284)=>{
  ctx.beginPath();ctx.arc(a.x,a.y,r,-1.57,end-1.57);ctx.lineWidth=3;ctx.strokeStyle=c;ctx.stroke();
  if(fill){ctx.fillStyle=c+'24';ctx.fill()}
 };
 const ray=(a,x,y,col)=>{ctx.strokeStyle=col;ctx.lineWidth=3;ctx.beginPath();ctx.moveTo(a.x,a.y);ctx.lineTo(x,y);ctx.stroke()};
 ctx.save();ctx.textAlign='center';ctx.font='800 15px system-ui';
 if(w.event===1||w.event===9){
  const x=p.x-cam.x,y=p.y-cam.y,g=ctx.createRadialGradient(x,y,80,x,y,w.event===1?290:420);
  g.addColorStop(0,'#08121500');g.addColorStop(1,'#02070af5');ctx.fillStyle=g;ctx.fillRect(0,0,W,H);
 }
 ctx.save();ctx.translate(-cam.x,-cam.y);
 if(w.zone){
  const goal=STAGES[w.stage].goal;
  circle(w.zone,w.zone.r-7,'#aaff88',false,6.28*w.progress/goal);
  label(w.zone,w.progress>=goal?'✓ GIỮ TRẠM XONG':'TRẠM · TRÚ MƯA · −50% SÁT THƯƠNG','#afffb3',-w.zone.r+30);
 }
 if([2,3,4,7].includes(w.event)&&!(w.event===2&&w.zone)){
  circle(w.site,w.site.r,w.event===7?'#ff655c':'#9dffcc',true);
  label(w.site,events[w.event].split(' ·')[0],'#fff');
 }
 for(const o of w.props)if(o.hp>0){if(o.open){label(o,'V · Đóng','#e2ffde');continue}
  ctx.fillStyle=o.kind==='barrel'?'#b33e28':'#405958';ctx.fillRect(o.x-o.r,o.y-o.r,o.r*2,o.r*2);
  label(o,({door:'Cửa V',car:'Xe',generator:'⚡ V',barrel:'⚠',fence:'Rào'})[o.kind],'#ffe5ac',5);
 }
 for(const b of w.builds){
  circle(b,20,'#93ecff',true);
  label(b,structures[b.kind]||({ally:'Hồn',fire:'Lửa',decoy:'Bóng'})[b.kind],'#bcffeb',4);
 }
 for(const h of w.hazards){circle(h,h.r,t<h.at?'#ffb253':'#ff5649',true);label(h,'!','#fff')}
 for(const z of w.zombies){
  if(z.wind>0)ray(z,z.x+320*Math.cos(z.dir),z.y+320*Math.sin(z.dir),'#ff7159');
  if(z.type==='shield'){ctx.beginPath();ctx.arc(z.x,z.y,z.r+4,z.face-1,z.face+1);ctx.strokeStyle='#a0ddff';ctx.stroke()}
  if(!['walker','runner','stalker','mimic','boss'].includes(z.type)&&!(z.buried>t))label(z,z.type,'#ffe7bb',z.r+16);
 }
 for(const q of Object.values(w.players)){
  if(!q.alive){label(q,q.bleed>0?'E · '+Math.ceil(q.bleed)+'s':'Gục','#ff9485',35);continue}
  const pos=visualPosition('player',q);
  circle(pos,20,q.charges?'#96ffcb':'#ffa468',false,q.charges?6.284:6.284*(1-q.dashCooldown/3));
  if(q.mods.orbit)for(let i=0;i<3;i++)circle({x:q.x+72*Math.cos(t*4+i*2.094),y:q.y+72*Math.sin(t*4+i*2.094)},6,'#8efff3',true);
  if(q.weapon==='knife'&&q.lastShot!=null&&t-q.lastShot<.16){ctx.beginPath();ctx.arc(q.x,q.y,89,q.aim-1.3,q.aim+(evolution(q)?5:1.3));ctx.strokeStyle='#edffff';ctx.lineWidth=6;ctx.stroke()}
  if(evolution(q))circle(pos,25,'#ffdc76');
 }
 for(const a of w.pings)label(a,a.item?'◆':'⚠',a.item?'#7efaff':'#ff675c');
 for(const a of w.marks){
  ctx.globalAlpha=Math.min(1,Math.max(0,(a.until-t)/a.duration*2));
  if(a.r)circle(a,a.r,a.color,true);
  if(a.ex!=null)ray(a,a.ex,a.ey,a.color);
  if(a.label)label(a,a.label,a.color,-22-(a.duration-a.until+t)*42);
 }
 ctx.globalAlpha=1;
 if(w.rest||w.event===6){
  const at={x:p.x+58*Math.cos(p.aim),y:p.y+58*Math.sin(p.aim)};
  circle(at,20,'#a9ffb4',true);
 }
 if(w.exit){
  circle(w.exit,w.exit.r,'#53ffca',true);
  circle(w.exit,w.exit.r-8,'#ffffff',false,Math.min(6.28,w.exit.hold*1.256));
  label(w.exit,'DI TẢN','#ffffff');
 }
 if(record.kills>=50)label(p,'♛','#ffe457',-55);
 ctx.restore();
 for(const q of Object.values(w.players))if(q.id!==myId&&q.alive)arrow(q,cam,q.color);
 for(const a of w.pings)arrow(a,cam,a.item?'#7efaff':'#ff675c');
 if([2,3,4,7].includes(w.event))arrow(w.site,cam,'#99ffcd');
 if(w.safe)arrow(w.safe,cam,'#99ffcd');
 radar(w,p,cam);
 if(w.exit)arrow(w.exit,cam,'#53ffca');
 const phase=rainPhase(w);
 const weather=w.event===2?(phase.wet?'Mưa axit · ':'Tạnh mưa · ')+phase.left+'s':events[w.event]||'';
 if(w.zone&&!w.rest&&w.progress<STAGES[w.stage].goal)
  line((living().some(atStation)?'Đang giữ':'Vào vòng xanh · Đã lưu')+' '+w.progress.toFixed(1)+' / 10s',boss?245:162,'#bfffca');
 line(w.exit?'DI TẢN · Giữ vòng xanh '+Math.min(5,w.exit.hold).toFixed(1)+' / 5s':w.rest?'XƯỞNG MỞ · '+Math.ceil(w.rest)+'s · B':('Đợt '+w.wave+'/20 · Còn '+distToNext()+' quái · '+weather),188,'#f9db98');
 if(boss)line(bosses[w.wave/5-1]+'  /  P'+boss.phase+' · '+Math.ceil(boss.hp)+' HP',163,'#fff');
 if(t-p.lastKill<2&&p.streak>=2)line((p.streak>=10?'MASSACRE':p.streak>=5?'RAMPAGE':'COMBO')+' ×'+p.streak,221,'#ffca68');
 if(!p.alive)line(p.bleed?'Bò tới đồng đội · '+Math.ceil(p.bleed)+'s':'Chờ bản đồ kế tiếp',H/2,'#ffb7a5');
 ctx.restore();
}

function radar(w,p,cam){
 const width=Math.min(206,W*.165),s=width/WORLD_W,height=WORLD_H*s;
 ctx.save();ctx.translate(W-width-18,Math.max(94,H*.135));
 ctx.fillStyle='#081414df';ctx.fillRect(-4,-4,width+8,height+8);
 ctx.strokeStyle='#789589';ctx.lineWidth=1.5;ctx.strokeRect(-4,-4,width+8,height+8);
 ctx.beginPath();ctx.rect(0,0,width,height);ctx.clip();
 ctx.fillStyle='#465958';
 for(const o of obstacles)ctx.fillRect(o.x*s,o.y*s,o.w*s,o.h*s);
 ctx.strokeStyle='#e7fff451';ctx.strokeRect(cam.x*s,cam.y*s,W*s,H*s);
 function dot(a,c,r){
  ctx.beginPath();ctx.arc(a.x*s,a.y*s,r,0,2*Math.PI);ctx.fillStyle=c;ctx.fill();
 }
 for(const a of w.items)dot(a,'#8cdcff',2.5);
 for(const b of w.builds)if(Number.isInteger(b.kind))dot(b,'#e9ae58',2);
 for(const z of w.zombies){
  if(z.type==='boss')dot(z,'#ff4564',5);
  else if(![1,9].includes(w.event)&&dist(p,z)<500&&z.type!=='stalker'&&(z.type!=='mimic'||z.awake))dot(z,'#fc765e',2);
 }
 for(const a of [w.zone,w.exit,w.safe])if(a)dot(a,'#68ffe3',5);
 if([2,3,4,7].includes(w.event))dot(w.site,w.event===7?'#ff6757':'#fff175',4);
 for(const a of w.pings)dot(a,a.item?'#5dfdff':'#ffa039',4);
 for(const q of Object.values(w.players))dot(q,q.alive?q.color:'#ff4351',4);
 dot(p,'#fff',2);ctx.restore();
}
