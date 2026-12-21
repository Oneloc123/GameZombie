'use strict';
let W = 1280, H = 720; const WORLD_W = 2600, WORLD_H = 1800;
const $ = id => document.getElementById(id);
const canvas = $('gameCanvas');
const ctx = canvas.getContext('2d');
const colors = ['#b9f566','#76d7ff','#ff9b62','#d6a2ff'];
const obstacles = [
  {x:260,y:250,w:230,h:110,kind:'building'},{x:620,y:150,w:130,h:210,kind:'building'},
  {x:1040,y:250,w:270,h:100,kind:'building'},{x:1600,y:180,w:200,h:150,kind:'building'},
  {x:2020,y:300,w:260,h:120,kind:'building'},{x:330,y:760,w:170,h:245,kind:'building'},
  {x:800,y:680,w:230,h:100,kind:'building'},{x:1260,y:710,w:180,h:200,kind:'building'},
  {x:1760,y:740,w:250,h:105,kind:'building'},{x:2170,y:910,w:180,h:245,kind:'building'},
  {x:170,y:1300,w:280,h:120,kind:'building'},{x:670,y:1260,w:145,h:220,kind:'building'},
  {x:1110,y:1180,w:255,h:115,kind:'building'},{x:1570,y:1320,w:170,h:220,kind:'building'},
  {x:1950,y:1320,w:320,h:115,kind:'building'},
  {x:900,y:430,w:70,h:55,kind:'crate'},{x:1000,y:470,w:60,h:70,kind:'crate'},
  {x:1460,y:350,w:90,h:65,kind:'crate'},{x:1485,y:960,w:95,h:70,kind:'crate'},
  {x:900,y:1450,w:65,h:75,kind:'crate'},{x:1840,y:1080,w:70,h:65,kind:'crate'},
  {x:520,y:1100,w:65,h:75,kind:'crate'},{x:2380,y:620,w:75,h:75,kind:'crate'}
];
let peer = null, role = 'none', myId = null, hostId = null, hostConn = null, hostGameConn = null;
let conns = new Map(), controlConns = new Map(), inputs = Object.create(null), world = null;
let localVoiceStream = null, micEnabled = false, remoteAudioMuted = false;
const voiceCalls = new Map(), voiceAudioElements = new Map(), voiceFallbackTimers = new Map(), voiceReadyPeers = new Set();
let mouse = {x:W*.7,y:H*.5,down:false}, keys = new Set(), touchInput = {x:0,y:0}, mobileFire = false, mobileDash = false;
let joystickPointer = null, joystickRect = null, firePointer = null;
let lastInputSend = 0, lastStateBroadcast = 0, lastHudUpdate = 0, lastRosterUpdate = 0, lastChatCount = -1;
let lastFrame = performance.now(), loopTime = 0, prevGameTime = 0, stateSequence = 0, lastReceivedStateSequence = 0, inputSequence = 0;
const lastInputSequences = new Map(), displayPositions = new Map(), framePositionCache = new Map();
let visualDelta = 1/60, lastChatSignature = '';
let nameSaved = false, soloMode = false, lastLevelUiKey = '', levelChoiceSending = false;

function cleanName(s){return String(s||'Survivor').replace(/[<>\u0000-\u001f]/g,'').trim().slice(0,18)||'Survivor'}
function setStatus(text, kind=''){$('networkStatusText').textContent=text;$('networkStatus').className='status '+kind}
function sysChat(text){if(!world)world={chat:[]};world.chat=world.chat||[];world.chat.push({id:Date.now()+Math.random(),sender:'SYSTEM',text:String(text).slice(0,180),system:true});if(world.chat.length>45)world.chat.shift();renderChat(world.chat)}
function renderChat(messages){if(!messages)return;const visible=messages.slice(-45);const signature=visible.map(m=>String(m.id)).join('|');if(signature===lastChatSignature)return;lastChatSignature=signature;const box=$('chatMessages');box.replaceChildren();visible.forEach(m=>{const d=document.createElement('div');d.className='chat-message'+(m.system?' system':'');if(!m.system){const s=document.createElement('span');s.className='sender';s.textContent=(m.sender||'Player')+':';d.appendChild(s)}d.appendChild(document.createTextNode(m.text||''));box.appendChild(d)});box.scrollTop=box.scrollHeight}
function addChat(sender,text,system=false){if(!world)return;world.chat=world.chat||[];const message={id:Date.now()+Math.random(),sender:system?'SYSTEM':sender,text:String(text).slice(0,160),system};world.chat.push(message);if(world.chat.length>45)world.chat.shift();renderChat(world.chat);if(role==='host'){for(const conn of controlConns.values())safeSend(conn,{type:'chatEntry',message})}}
function copyText(text){if(!text)return;const fallback=()=>{const ta=document.createElement('textarea');ta.value=text;document.body.appendChild(ta);ta.select();document.execCommand('copy');ta.remove();};if(navigator.clipboard&&window.isSecureContext)navigator.clipboard.writeText(text).then(()=>toast('Đã sao chép!')).catch(fallback);else{fallback();toast('Đã sao chép!')}}
function toast(msg){$('roomStateHint').textContent=msg;}
function setOverlay(title, text, tag='WAITING FOR SURVIVORS'){$('overlayTitle').textContent=title;$('overlayText').textContent=text;$('overlayTag').textContent=tag;$('canvasOverlay').classList.remove('hidden')}
function hideOverlay(){$('canvasOverlay').classList.add('hidden')}
function createEmptyInput(){return {up:false,down:false,left:false,right:false,shoot:false,angle:0}}
function safePlayerSpawn(index){
  // Khu vực tập kết nằm ngoài các tòa nhà; tránh spawn tại tâm bản đồ đang bị nhà chắn.
  const spots=[
    {x:1080,y:940},{x:1160,y:940},{x:1080,y:1010},{x:1160,y:1010},
    {x:1200,y:970},{x:1040,y:950},{x:1190,y:1040},{x:1060,y:1040}
  ];
  for(let n=0;n<spots.length;n++){
    const s=spots[(index+n)%spots.length];
    if(!hitsObstacle(s.x,s.y,19))return {x:s.x,y:s.y};
  }
  // Dự phòng nếu bản đồ được sửa về sau: tìm ô trống gần khu tập kết.
  for(let radius=25;radius<=700;radius+=25){
    for(let a=0;a<Math.PI*2;a+=Math.PI/8){
      const x=Math.max(24,Math.min(WORLD_W-24,1120+Math.cos(a)*radius));
      const y=Math.max(24,Math.min(WORLD_H-24,970+Math.sin(a)*radius));
      if(!hitsObstacle(x,y,19))return {x,y};
    }
  }
  return {x:1080,y:940};
}
function makePlayer(id,name,index){const spawn=safePlayerSpawn(index);return {id,name:cleanName(name),x:spawn.x,y:spawn.y,hp:100,maxHp:100,alive:true,kills:0,color:colors[index%colors.length],cooldown:0,attackCooldown:0,invuln:0,weapon:'pistol',weaponLevel:1,damageBonus:0,speedBonus:0,armor:0,skills:{dash:0,heal:0,speed:0},dashCooldown:0,dashTime:0,shieldTime:0,supplies:{medkit:0,flare:0,shield:0},lastUpgrade:''}}
function newWorld(){return {width:WORLD_W,height:WORLD_H,players:{},zombies:[],bullets:[],supplies:[],flareEffects:[],wave:1,kills:0,elapsed:0,spawnTimer:0,supplyTimer:18,started:false,over:false,paused:false,teamLevel:1,teamXp:0,xpToNext:100,levelUp:null,nextWaveAt:12,chat:[],nextEntity:1}}
function randomSpawnNearPlayer(){const alive=Object.values(world.players).filter(p=>p.alive);const p=alive[Math.floor(Math.random()*Math.max(1,alive.length))]||{x:1120,y:970};for(let i=0;i<60;i++){const a=Math.random()*Math.PI*2,d=420+Math.random()*270;const x=Math.max(40,Math.min(WORLD_W-40,p.x+Math.cos(a)*d));const y=Math.max(40,Math.min(WORLD_H-40,p.y+Math.sin(a)*d));if(!hitsObstacle(x,y,20))return{x,y}}for(let i=0;i<160;i++){const x=40+Math.random()*(WORLD_W-80),y=40+Math.random()*(WORLD_H-80);if(!hitsObstacle(x,y,20))return{x,y}}const safe=safePlayerSpawn(Math.floor(Math.random()*8));return {x:safe.x+160,y:safe.y+160}}

const BASE=obstacles.map(o=>({...o}));
const STAGES=[
 {name:'Khu phố bỏ hoang',ground:'#202c27',road:'#2c3933',wall:'#35433d',goal:125,type:'kill',map:0,text:'Tiêu diệt zombie',types:['walker','walker','walker','runner']},
 {name:'Bệnh viện nhiễm dịch',ground:'#222a35',road:'#313c49',wall:'#465466',goal:20,type:'collect',map:1,text:'Thu thập mẫu kháng virus',types:['walker','runner','spitter']},
 {name:'Nhà máy hoá chất',ground:'#31271f',road:'#423428',wall:'#5a4535',goal:10,type:'hold',map:2,text:'Giữ trạm phát sóng (giây)',types:['walker','runner','spitter','tank','boomer']},
 {name:'Ga tàu điện ngầm',ground:'#1d1f22',road:'#34363b',wall:'#4a4d55',goal:150,type:'kill',map:4,text:'Tiêu diệt zombie',types:['walker','runner','runner','spitter']},
 {name:'Trường học bỏ hoang',ground:'#2a2a1f',road:'#3b3a2a',wall:'#59563a',goal:24,type:'collect',map:2,text:'Thu thập thiết bị',types:['walker','runner','boomer']},
 {name:'Bến cảng',ground:'#17282f',road:'#22404a',wall:'#35606b',goal:10,type:'hold',map:1,text:'Giữ vị trí (giây)',types:['walker','spitter','tank']},
 {name:'Rừng nhiễm độc',ground:'#17301d',road:'#2a3f24',wall:'#3f5c31',goal:175,type:'kill',map:3,text:'Tiêu diệt zombie',types:['runner','spitter','boomer']},
 {name:'Căn cứ quân sự',ground:'#2b2d22',road:'#404332',wall:'#666a4a',goal:28,type:'collect',map:4,text:'Thu thập thiết bị',types:['walker','tank','boomer','spitter']},
 {name:'Phòng thí nghiệm ngầm',ground:'#1f1b30',road:'#302a48',wall:'#4c4270',goal:10,type:'hold',map:0,text:'Giữ vị trí (giây)',types:['runner','spitter','tank','boomer']},
 {name:'Sào huyệt Chúa tể',type:'boss',map:3,ground:'#2b1c22',road:'#3a252d',wall:'#54333f',goal:1,text:'Hạ Patient Zero ở đợt 20',types:['walker','runner','boomer']}];
const TYPES={walker:{hp:1,r:18,sp:1,dmg:14,col:'#54794a'},runner:{hp:.7,r:13,sp:1.9,dmg:9,col:'#c9b53c'},tank:{hp:5,r:30,sp:.65,dmg:28,col:'#7a4d96'},spitter:{hp:1.3,r:17,sp:.8,dmg:10,col:'#2fa89a'},boomer:{hp:1.2,r:21,sp:1.15,dmg:32,col:'#e0702f'},boss:{hp:1,r:62,sp:1,dmg:35,col:'#8e2435'}};
let mapId=0;
function setMap(stage){const n=STAGES[stage].map;if(n===mapId)return;mapId=n;obstacles.length=0;for(const o of BASE){if(n===3&&o.kind!=='crate')continue;obstacles.push({...o,x:n===1||n===4?WORLD_W-o.x-o.w:o.x,y:n===2||n===4?WORLD_H-o.y-o.h:o.y})}}
function freeSpot(r){for(let i=0;i<300;i++){const x=100+Math.random()*(WORLD_W-200),y=100+Math.random()*(WORLD_H-200);if(!hitsObstacle(x,y,r)&&Math.hypot(x-1120,y-970)>500)return{x,y}}return{x:1120,y:970}}
function beginStage(n){const w=world;w.stage=n;setMap(n);w.zombies=[];w.bullets=[];w.acid=[];w.flareEffects=[];w.progress=0;w.items=[];w.zone=null;const S=STAGES[n];
 Object.values(w.players).forEach((p,i)=>{Object.assign(p,safePlayerSpawn(i));p.alive=true;p.hp=p.maxHp;p.revive=0;p.bleed=0;p.invuln=2.5});
 if(S.type==='collect')for(let i=0;i<S.goal;i++)w.items.push({id:w.nextEntity++,...freeSpot(30)});
 if(S.type==='hold')w.zone={...freeSpot(110),r:185};
 if(n===0)for(let i=0;i<6;i++)spawnZombie();
 addChat('',`Màn ${n+1}: ${STAGES[n].name}. Nhiệm vụ: ${STAGES[n].text}.`,true)}




function finish(won){world.over=true;world.won=won;showEnd();addChat('',won?'CHIẾN THẮNG! Chúa tể đã bị hạ.':'Cả đội đã gục. Nhiệm vụ thất bại.',true);broadcastState()}
function showEnd(){$('gameOverOverlay').classList.remove('hidden');document.querySelector('#gameOverOverlay h3').textContent=world.won?'Thành phố được giải cứu!':'Đội hình đã thất thủ';document.querySelector('#gameOverOverlay .small-tag').textContent=world.won?'MISSION COMPLETE':'MISSION FAILED';$('gameOverText').textContent=`Màn ${(world.stage||0)+1}/${STAGES.length}, hạ ${world.kills} zombie trong ${formatTime(world.elapsed)}. Sát thương: ${Math.round(world.players[myId]?.damageDealt||0)} · Chuỗi: ${world.players[myId]?.peak||0} · Cứu: ${world.players[myId]?.rescues||0}.`;saveRecord()}
function clearShot(a,b){const d=Math.hypot(b.x-a.x,b.y-a.y);for(let t=20;t<d;t+=20)if(hitsObstacle(a.x+(b.x-a.x)*t/d,a.y+(b.y-a.y)*t/d,3))return false;return true}
function autoTarget(p,wp){const range=p.weapon==='knife'?wp.range:Math.min(540,wp.speed*wp.life*.85);let best=null,bd=Infinity;for(const z of world.zombies){const d=Math.hypot(z.x-p.x,z.y-p.y)-z.r;if(d<range&&d<bd&&clearShot(p,z)){best=z;bd=d}}return best}











function updateMission(dt){const w=world,alive=Object.values(w.players).filter(p=>p.alive);
 if(STAGES[w.stage].type==='collect')w.items=w.items.filter(it=>{if(alive.some(p=>Math.hypot(p.x-it.x,p.y-it.y)<40)){w.progress++;return false}return true});
 if(w.zone&&alive.some(atStation)){
  const goal=STAGES[w.stage].goal;
  w.progress=goal-w.progress<=dt+1e-8?goal:w.progress+dt;
 }
}
function arrow(t,cam,col){const x=t.x-cam.x,y=t.y-cam.y;if(x>0&&y>0&&x<W&&y<H)return;const a=Math.atan2(y-H/2,x-W/2);ctx.save();ctx.translate(Math.max(40,Math.min(W-40,x)),Math.max(150,Math.min(H-150,y)));ctx.rotate(a);ctx.fillStyle=col;ctx.beginPath();ctx.moveTo(22,0);ctx.lineTo(-12,-14);ctx.lineTo(-12,14);ctx.fill();ctx.restore()}
function drawExtras(cam){const w=world,circle=(x,y,r,col,fill)=>{ctx.beginPath();ctx.arc(x,y,r,0,6.283);if(fill){ctx.fillStyle=col;ctx.fill()}else{ctx.strokeStyle=col;ctx.lineWidth=4;ctx.stroke()}};
 ctx.save();ctx.translate(-cam.x,-cam.y);
 if(w.zone){circle(w.zone.x,w.zone.y,w.zone.r,'#76d7ff22',1);circle(w.zone.x,w.zone.y,w.zone.r,'#76d7ff')}
 for(const it of w.items||[]){circle(it.x,it.y,15,'#76d7ff',1);circle(it.x,it.y,23,'#ffffff')}
 for(const a of w.acid||[])circle(a.x,a.y,8,'#7dffb0',1);
 for(const p of Object.values(w.players))if(!p.alive){circle(p.x,p.y,80,'#ffffff55');ctx.beginPath();ctx.arc(p.x,p.y,80,-1.57,-1.57+6.283*Math.min(1,(p.revive||0)/3));ctx.strokeStyle='#b9f566';ctx.lineWidth=8;ctx.stroke()}
 ctx.restore();
 for(const it of w.items||[])arrow(it,cam,'#76d7ff');if(w.zone)arrow(w.zone,cam,'#76d7ff');
 for(const p of Object.values(w.players))if(!p.alive&&p.id!==myId)arrow(p,cam,'#ff5b59');
 const boss=w.zombies.find(z=>z.type==='boss');if(boss){arrow(boss,cam,'#ff2b50');ctx.fillStyle='#000a';ctx.fillRect(W*.15,152,W*.7,16);ctx.fillStyle='#e0304d';ctx.fillRect(W*.15,152,W*.7*boss.hp/boss.maxHp,16)}
 const S=STAGES[w.stage||0];ctx.font='900 19px system-ui';ctx.textAlign='center';ctx.lineWidth=5;ctx.strokeStyle='#000c';const line=(t,y,c)=>{ctx.strokeText(t,W/2,y);ctx.fillStyle=c;ctx.fillText(t,W/2,y)};line(`Màn ${(w.stage||0)+1}/${STAGES.length}: ${S.name}`,112,'#b9f566');line(`${S.text}: ${Math.floor(w.progress||0)}/${S.goal}`,138,'#ffffff');ctx.textAlign='left';drawField(cam,line);
 if(!autoAim){const me=w.players[myId];if(me?.alive){const x=me.x-cam.x,y=me.y-cam.y,a=getInput().angle;ctx.strokeStyle='#ffdd77aa';ctx.lineWidth=3;ctx.setLineDash([10,10]);ctx.beginPath();ctx.moveTo(x+Math.cos(a)*30,y+Math.sin(a)*30);ctx.lineTo(x+Math.cos(a)*230,y+Math.sin(a)*230);ctx.stroke();ctx.setLineDash([])}}
 if(aim.on){circle(aim.x,aim.y,70,'#ffdd7766');circle(aim.x+aim.dx*55,aim.y+aim.dy*55,28,'#ffdd77aa',1)}
 if(stick.on){circle(stick.x,stick.y,70,'#ffffff55');circle(stick.x+touchInput.x*55,stick.y+touchInput.y*55,28,'#b9f566aa',1)}}
function resizeView(){const match=document.body.classList.contains('in-match'),a=match?innerWidth/innerHeight:16/9;const me=world?.players?.[myId],zoom=me&&world.started&&!reducedMotion.matches&&world.zombies.filter(z=>dist(z,me)<280).length>=7?1.15:1;
const w0=a>=1?Math.round(Math.min(1700,720*a)):720;let h=a>=1?720:Math.round(Math.min(1600,720/a));const w=Math.round(w0*zoom);h=Math.round(h*zoom);if(w!==W||h!==H){W=canvas.width=w;H=canvas.height=h}}
const stick={on:false,id:null,x:0,y:0},aim={on:false,id:null,x:0,y:0,dx:0,dy:0};
let aimAngle=0,autoAim=true;try{autoAim=localStorage.getItem('dsAim')!=='0'}catch(e){}

function startWorld(){if((role!=='host'&&role!=='solo')||!world)return;world.zombies=[];world.bullets=[];world.supplies=[];world.flareEffects=[];world.kills=0;world.wave=1;world.elapsed=0;world.spawnTimer=1;world.supplyTimer=18;world.over=false;world.paused=false;world.teamLevel=1;world.teamXp=0;world.xpToNext=100;world.levelUp=null;world.started=true;hideOverlay();lastLevelUiKey='';levelChoiceSending=false;lastChatCount=-1;lastChatSignature='';world.nextWaveAt=12;world.nextEntity=1;world.chat=[];const ps=Object.values(world.players);ps.forEach((p,i)=>{const spawn=safePlayerSpawn(i);p.x=spawn.x;p.y=spawn.y;p.hp=100;p.maxHp=100;p.alive=true;p.kills=0;p.lastShot=null;p.cooldown=0;p.attackCooldown=0;p.invuln=1.5;p.weapon='pistol';p.weaponLevel=1;p.damageBonus=0;p.speedBonus=0;p.armor=0;p.skills={dash:0,heal:0,speed:0};p.dashCooldown=0;p.dashTime=0;p.dashed=0;p.fireAt=0;p.shieldTime=0;p.supplies={medkit:0,flare:0,shield:0};p.lastUpgrade='';inputs[p.id]=createEmptyInput()});world.safe=null;world.won=false;debris.length=0;fxPrev=null;$('kitPanel').hidden=true;initRun();$('gameOverOverlay').classList.add('hidden');$('levelUpOverlay').classList.add('hidden');hideOverlay();addChat('',`Đợt 1 bắt đầu. Đội hình: ${ps.length} người.`,true);broadcastState();updateRoster();}
function startSolo(){if(role!=='none')leaveRoom(false);role='solo';soloMode=true;myId='solo-player';hostId=myId;world=newWorld();world.players[myId]=makePlayer(myId,cleanName($('playerName').value),0);inputs={};inputs[myId]=createEmptyInput();startWorld();$('roomDetails').classList.add('hidden');$('startGameBtn').disabled=false;updateRoster();setStatus('Đang chơi solo','ok');toast('Chế độ thử solo');}
function addRemotePlayer(conn,name){if(!world)return false;if(world.started){safeSend(conn,{type:'reject',reason:'Trận đấu đã bắt đầu. Hãy tạo phòng mới.'});conn.close();return false}if(Object.keys(world.players).length>=4){safeSend(conn,{type:'reject',reason:'Phòng đã đủ 4 người.'});conn.close();return false}if(world.players[conn.peer])return true;const idx=Object.keys(world.players).length;world.players[conn.peer]=makePlayer(conn.peer,name||`Survivor ${idx+1}`,idx);inputs[conn.peer]=createEmptyInput();lastInputSequences.set(conn.peer,0);controlConns.set(conn.peer,conn);addChat('',`${cleanName(name)} đã tham gia đội.`,true);updateRoster();safeSend(conn,{type:'welcome',you:conn.peer,hostId:peer.id,chat:(world.chat||[]).slice(-45)});broadcastState();syncVoiceCalls();return true}
function safeSend(conn,data){try{if(conn&&conn.open){const queued=Number(conn.bufferSize??conn.dataChannel?.bufferedAmount??0);if(data?.type==='state'&&queued>128*1024)return false;conn.send(data);return true}}catch(e){console.warn('Send failed',e)}return false}
function voiceRoomActive(){return (role==='host'||role==='client')&&!!peer&&!!myId}
function voicePeerIds(){return Object.keys(world?.players||{}).filter(id=>id&&id!==myId)}
function closeVoiceCall(id){const entry=voiceCalls.get(id);if(!entry)return;voiceCalls.delete(id);try{entry.call.close()}catch(_){}removeVoiceAudio(id);updateVoiceUi()}
function removeVoiceAudio(id){const audio=voiceAudioElements.get(id);if(audio){try{audio.pause()}catch(_){}audio.srcObject=null;audio.remove();voiceAudioElements.delete(id)}}
function renderVoiceAudio(id,stream){let audio=voiceAudioElements.get(id);if(!audio){audio=document.createElement('audio');audio.autoplay=true;audio.playsInline=true;audio.controls=false;audio.dataset.peerId=id;$('voiceAudioContainer').appendChild(audio);voiceAudioElements.set(id,audio)}audio.srcObject=stream;audio.muted=remoteAudioMuted;audio.volume=0.9;const playAttempt=audio.play();if(playAttempt&&typeof playAttempt.catch==='function')playAttempt.catch(()=>{ $('voiceStatusText').textContent='Âm thanh đã kết nối. Nếu chưa nghe được, hãy chạm vào trang hoặc bật âm thanh.' });updateVoiceUi()}
function watchVoiceCall(call,outgoing){if(!call)return;const id=call.peer;const entry={call,outgoing:!!outgoing};voiceCalls.set(id,entry);call.on('stream',stream=>{if(voiceCalls.get(id)!==entry)return;renderVoiceAudio(id,stream)});call.on('close',()=>{const isCurrent=voiceCalls.get(id)===entry;if(isCurrent){voiceCalls.delete(id);removeVoiceAudio(id)}updateVoiceUi();if(isCurrent&&voiceRoomActive()&&localVoiceStream&&voicePeerIds().includes(id))setTimeout(()=>syncVoiceCalls(),350)});call.on('error',err=>{console.warn('Voice call error',err);if(voiceCalls.get(id)===entry){voiceCalls.delete(id);removeVoiceAudio(id)}updateVoiceUi()});updateVoiceUi()}
function handleIncomingVoiceCall(call){if(!call)return;if(!voiceRoomActive()){try{call.close()}catch(_){}return}const id=call.peer;const existing=voiceCalls.get(id);if(existing){const shouldPreferCurrentOutgoing=existing.outgoing&&String(myId).localeCompare(String(id))<0;if(shouldPreferCurrentOutgoing){try{call.close()}catch(_){}return}closeVoiceCall(id)}try{call.answer(localVoiceStream||undefined);watchVoiceCall(call,false)}catch(err){console.warn('Unable to answer voice call',err);try{call.close()}catch(_){}}}
function startVoiceCall(id){if(!voiceRoomActive()||!localVoiceStream||!id||id===myId||voiceCalls.has(id))return;try{const call=peer.call(id,localVoiceStream,{metadata:{kind:'dead-signal-voice'}});if(call)watchVoiceCall(call,true)}catch(err){console.warn('Unable to start voice call',err)}}
function syncVoiceCalls(){if(!voiceRoomActive()||!world)return;const ids=voicePeerIds();for(const [id,timer] of voiceFallbackTimers){if(!ids.includes(id)){clearTimeout(timer);voiceFallbackTimers.delete(id)}}for(const id of [...voiceCalls.keys()])if(!ids.includes(id))closeVoiceCall(id);if(!localVoiceStream){updateVoiceUi();return}for(const id of ids){if(voiceCalls.has(id))continue;const remoteReady=voiceReadyPeers.has(id);if(remoteReady){const timer=voiceFallbackTimers.get(id);if(timer){clearTimeout(timer);voiceFallbackTimers.delete(id)}if(String(myId).localeCompare(String(id))<0)startVoiceCall(id)}else if(!voiceFallbackTimers.has(id)){const timer=setTimeout(()=>{voiceFallbackTimers.delete(id);if(!voiceRoomActive()||!localVoiceStream||!voicePeerIds().includes(id)||voiceCalls.has(id)||voiceReadyPeers.has(id))return;startVoiceCall(id)},1200);voiceFallbackTimers.set(id,timer)}}updateVoiceUi()}
function onPeerVoiceReady(id){if(!id||id===myId)return;const wasReady=voiceReadyPeers.has(id);voiceReadyPeers.add(id);const timer=voiceFallbackTimers.get(id);if(timer){clearTimeout(timer);voiceFallbackTimers.delete(id)}const entry=voiceCalls.get(id);const iAmLower=String(myId).localeCompare(String(id))<0;if(entry&&(!wasReady||(entry.outgoing&&!iAmLower)||(!entry.outgoing&&iAmLower&&localVoiceStream)))closeVoiceCall(id);syncVoiceCalls()}
function announceVoiceReady(){if(!myId||!localVoiceStream||!voiceRoomActive())return;voiceReadyPeers.add(myId);const packet={type:'voiceReady',peerId:myId};if(role==='host'){for(const conn of controlConns.values())safeSend(conn,packet)}else if(hostConn?.open)safeSend(hostConn,packet);syncVoiceCalls()}
function updateVoiceUi(){const joined=role==='host'||role==='client';const micBtn=$('voiceMicBtn'),outBtn=$('voiceOutputBtn');if(!micBtn||!outBtn)return;micBtn.disabled=!joined;outBtn.disabled=!joined;micBtn.textContent=micEnabled?'🎙 Tắt micro':'🎙 Bật micro';micBtn.className=micEnabled?'btn btn-primary':'btn btn-secondary';outBtn.textContent=remoteAudioMuted?'🔇 Bật âm thanh':'🔊 Tắt âm thanh';$('voiceStatePill').textContent=!joined?'CHƯA VÀO PHÒNG':(micEnabled?'MIC ĐANG BẬT':(localVoiceStream?'MIC ĐANG TẮT':'VOICE CHAT'));$('voiceStatePill').classList.toggle('live',joined&&(micEnabled||voiceAudioElements.size>0));if(!joined)$('voiceStatusText').textContent='Vào phòng online để trò chuyện bằng micro. Trình duyệt chỉ xin quyền micro khi bạn bấm bật.';else if(!localVoiceStream)$('voiceStatusText').textContent='Bấm “Bật micro” để cấp quyền và tham gia voice chat. Bạn vẫn có thể nghe người đã bật micro.';else if(micEnabled)$('voiceStatusText').textContent=`Micro đang bật. Âm thanh nhận từ ${voiceAudioElements.size} người chơi.`;else $('voiceStatusText').textContent=`Micro đang tắt; bạn vẫn có thể nghe ${voiceAudioElements.size} người chơi.`;const list=$('voicePeerList');list.replaceChildren();const ids=voicePeerIds();if(!joined||!ids.length){const row=document.createElement('div');row.className='voice-peer';const name=document.createElement('span');name.className='voice-peer-name';name.textContent=joined?'Chưa có đồng đội':'Chưa kết nối';const state=document.createElement('span');state.className='voice-peer-status';state.textContent=joined?'Chờ người chơi vào phòng':'Offline';row.append(name,state);list.appendChild(row)}else for(const id of ids){const row=document.createElement('div');row.className='voice-peer';const name=document.createElement('span');name.className='voice-peer-name';name.textContent=world?.players?.[id]?.name||`${id.slice(0,10)}…`;const state=document.createElement('span');state.className='voice-peer-status';const audible=voiceAudioElements.has(id);state.classList.toggle('live',audible);state.textContent=audible?'Đang nhận âm thanh':(voiceCalls.has(id)?'Đang kết nối':(voiceReadyPeers.has(id)?'Đã bật voice':'Chưa bật micro'));row.append(name,state);list.appendChild(row)}}
async function toggleVoiceMic(){if(!voiceRoomActive()){toast('Hãy tạo hoặc tham gia phòng online trước.');return}if(!navigator.mediaDevices?.getUserMedia){toast('Trình duyệt này không hỗ trợ truy cập micro. Hãy mở game qua HTTPS hoặc localhost.');return}if(localVoiceStream){micEnabled=!micEnabled;for(const track of localVoiceStream.getAudioTracks())track.enabled=micEnabled;updateVoiceUi();toast(micEnabled?'Đã bật micro.':'Đã tắt micro; bạn vẫn có thể nghe đồng đội.');return}try{const stream=await navigator.mediaDevices.getUserMedia({audio:{echoCancellation:true,noiseSuppression:true,autoGainControl:true},video:false});localVoiceStream=stream;micEnabled=true;for(const track of stream.getAudioTracks())track.enabled=true;announceVoiceReady();updateVoiceUi();toast('Đã bật micro. Hãy cho phép quyền micro trong trình duyệt nếu được hỏi.')}catch(err){console.warn('Microphone permission error',err);micEnabled=false;updateVoiceUi();const reason=err?.name==='NotAllowedError'?'Bạn đã từ chối quyền micro. Hãy cấp quyền trong cài đặt trình duyệt.':err?.name==='NotFoundError'?'Không tìm thấy micro trên thiết bị.':'Không thể mở micro. Kiểm tra quyền truy cập và thiết bị âm thanh.';toast(reason)}}
function toggleRemoteAudio(){remoteAudioMuted=!remoteAudioMuted;for(const audio of voiceAudioElements.values()){audio.muted=remoteAudioMuted;if(!remoteAudioMuted){const p=audio.play();if(p&&typeof p.catch==='function')p.catch(()=>{})}}updateVoiceUi();toast(remoteAudioMuted?'Đã tắt tiếng đồng đội.':'Đã bật âm thanh đồng đội.')}
function stopVoiceChat(){for(const timer of voiceFallbackTimers.values())clearTimeout(timer);voiceFallbackTimers.clear();const stream=localVoiceStream;localVoiceStream=null;micEnabled=false;for(const entry of voiceCalls.values()){try{entry.call.close()}catch(_){}}voiceCalls.clear();for(const id of [...voiceAudioElements.keys()])removeVoiceAudio(id);if(stream)for(const track of stream.getTracks())try{track.stop()}catch(_){}voiceReadyPeers.clear();remoteAudioMuted=false;updateVoiceUi()}
function networkWorld(){const players={};for(const p of Object.values(world.players||{})){const inp=inputs[p.id]||{};players[p.id]={...p,angle:Number.isFinite(inp.angle)?inp.angle:0,skills:{...(p.skills||{})},supplies:{...(p.supplies||{})}}}return {exit:world.exit,run:world.run,marks:world.marks,rest:world.rest,builds:world.builds,props:world.props,site:world.site,safe:world.safe,event:world.event,hazards:world.hazards,pings:world.pings,stage:world.stage,progress:world.progress,zone:world.zone,items:world.items,acid:world.acid,won:world.won,width:world.width,height:world.height,players,zombies:(world.zombies||[]).map(z=>({...z})),bullets:(world.bullets||[]).map(b=>({...b})),supplies:(world.supplies||[]).map(x=>({...x})),flareEffects:(world.flareEffects||[]).map(x=>({...x})),wave:world.wave,kills:world.kills,elapsed:world.elapsed,started:world.started,over:world.over,paused:!!world.paused,teamLevel:world.teamLevel||1,teamXp:world.teamXp||0,xpToNext:world.xpToNext||100,levelUp:world.levelUp?{level:world.levelUp.level,offers:world.levelUp.offers,choices:{...world.levelUp.choices}}:null,nextWaveAt:world.nextWaveAt}}
function createRoom(){if(!window.Peer){setStatus('Không tải được PeerJS','bad');toast('Không tải được thư viện PeerJS. Kiểm tra Internet rồi tải lại trang.');return}if(role!=='none')leaveRoom(false);role='host';soloMode=false;conns=new Map();controlConns=new Map();inputs=Object.create(null);lastInputSequences.clear();stateSequence=0;lastReceivedStateSequence=0;displayPositions.clear();framePositionCache.clear();world=newWorld();setStatus('Đang tạo phòng...');$('createRoomBtn').disabled=true;$('joinRoomBtn').disabled=true;$('roomStateHint').textContent='Đang kết nối máy chủ báo hiệu PeerJS...';peer=new Peer(undefined,{debug:0});peer.on('call',handleIncomingVoiceCall);
  peer.on('open',id=>{myId=id;hostId=id;serveTabs(id);world.players[id]=makePlayer(id,cleanName($('playerName').value),0);inputs[id]=createEmptyInput();$('roomDetails').classList.remove('hidden');$('roomCodeText').textContent=id;$('joinCodeInput').value=id;setStatus('Bạn là chủ phòng','ok');toast('Phòng đã sẵn sàng. Sao chép link mời để rủ đồng đội.');updateRoster();makeInviteLink();$('startGameBtn').disabled=false;setOverlay('Đang chờ đồng đội','Gửi link mời cho 1–3 người bạn. Khi mọi người vào phòng, nhấn Bắt đầu trận.','ROOM OPEN · READY TO SURVIVE')});
  peer.on('connection',conn=>{conn.on('data',data=>handleHostData(conn,data));conn.on('close',()=>removeConnection(conn.peer));conn.on('error',err=>console.warn('Connection error',err))});
  peer.on('error',err=>{console.error(err);setStatus('Lỗi PeerJS','bad');toast(peerErrorMessage(err));$('createRoomBtn').disabled=false;$('joinRoomBtn').disabled=false});peer.on('disconnected',()=>{setStatus('Mất kết nối báo hiệu','bad');toast('PeerJS bị ngắt kết nối. Thử tải lại trang nếu không tự phục hồi.')});peer.on('close',()=>{if(role!=='none')setStatus('Kết nối đã đóng','bad')});
}
function peerErrorMessage(err){const map={ 'peer-unavailable':'Không tìm thấy phòng. Kiểm tra Peer ID hoặc chủ phòng đã thoát.','network':'Không kết nối được máy chủ báo hiệu PeerJS.','server-error':'Máy chủ báo hiệu PeerJS đang lỗi. Thử lại sau.','unavailable-id':'ID đã được sử dụng. Hãy tạo phòng mới.','browser-incompatible':'Trình duyệt không hỗ trợ WebRTC cần thiết.','ssl-unavailable':'Hãy mở game qua HTTPS (GitHub Pages).'};return map[err?.type]||`Kết nối thất bại${err?.type?': '+err.type:''}. Kiểm tra mạng và thử lại.`}
function joinRoom(target){
  target=String(target||$('joinCodeInput').value).trim();
  if(target.startsWith('http://')||target.startsWith('https://')){try{const inviteUrl=new URL(target);target=inviteUrl.searchParams.get('join')||target}catch(_){}}
  if(!target){toast('Hãy nhập Peer ID hoặc mở link mời.');return}
  $('joinCodeInput').blur();if(!window.Peer){setStatus('Không tải được PeerJS','bad');return}if(role!=='none')leaveRoom(false);role='client';soloMode=false;hostId=target;hostGameConn=null;conns=new Map();controlConns=new Map();inputs=Object.create(null);inputSequence=0;lastReceivedStateSequence=0;displayPositions.clear();world=newWorld();setStatus('Đang kết nối chủ phòng...');$('createRoomBtn').disabled=true;$('joinRoomBtn').disabled=true;$('roomStateHint').textContent='Đang thiết lập WebRTC tới chủ phòng...';peer=new Peer(undefined,{debug:1});peer.on('call',handleIncomingVoiceCall);
  const joining=peer;
  joinTimer=setTimeout(()=>{
   if(role==='client'&&peer===joining&&!hostGameConn?.open){
    leaveRoom();setStatus('Quá thời gian kết nối','bad');
    toast('Không kết nối được trong 18 giây. Kiểm tra phòng hoặc thử mạng khác.');
   }
  },18000);
  peer.on('open',id=>{if(joining!==peer)return;myId=id;tryTab(target,id,()=>{const conn=peer.connect(target,{reliable:true,label:'control',serialization:'binary',metadata:{name:cleanName($('playerName').value)}});hostConn=conn;conn.on('open',()=>{setStatus('Đã kết nối chủ phòng','ok');safeSend(conn,{type:'hello',kit:loadout(),name:cleanName($('playerName').value)});if(localVoiceStream)announceVoiceReady();$('roomDetails').classList.remove('hidden');$('roomCodeText').textContent=target;$('roomStateHint').textContent='Đã kết nối. Đang chờ chủ phòng xác nhận người chơi.'});conn.on('data',data=>handleClientData(data));conn.on('close',()=>{hostGameConn?.close();hostGameConn=null;setStatus('Mất kết nối chủ phòng','bad');setOverlay('Mất kết nối','Chủ phòng đã rời đi hoặc kết nối bị gián đoạn. Quay về sảnh và thử lại.','CONNECTION LOST')});conn.on('error',err=>{console.error(err);setStatus('Lỗi kết nối','bad');toast(peerErrorMessage(err))})})});
  peer.on('error',err=>{console.error(err);setStatus('Không thể tham gia','bad');toast(peerErrorMessage(err));$('createRoomBtn').disabled=false;$('joinRoomBtn').disabled=false});peer.on('disconnected',()=>setStatus('Mất kết nối báo hiệu','bad'));
}
function handleHostData(conn,data){if(!data||typeof data!=='object')return;if(data.type==='voiceReady'){if(data.peerId!==conn.peer||!world?.players?.[conn.peer])return;for(const c of controlConns.values())safeSend(c,{type:'voiceReady',peerId:conn.peer});onPeerVoiceReady(conn.peer);return}if(data.type==='hello'){controlConns.set(conn.peer,conn);if(!world.players[conn.peer])addRemotePlayer(conn,cleanName(data.name||conn.metadata?.name));else safeSend(conn,{type:'welcome',you:conn.peer,hostId:peer.id,chat:(world.chat||[]).slice(-45)});if(!world.started&&world.players[conn.peer])world.players[conn.peer].loadout=safeKit(data.kit);return}if(data.type==='gameHello'){if(world?.players?.[conn.peer]){conns.set(conn.peer,conn);broadcastState()}else safeSend(conn,{type:'reject',reason:'Không tìm thấy người chơi trong phòng.'});return}if(!world.players[conn.peer])return;if(data.type==='command'){action(conn.peer,data.key,data.arg);return}if(data.type==='kit'&&!world.started){world.players[conn.peer].loadout=safeKit(data.kit);return}if(data.type==='upgradeChoice'){processUpgradeChoice(conn.peer,data.optionId,data.level);return}if(data.type==='useSupply'){usePlayerSupply(conn.peer,data.supply);return}if(data.type==='input'&&data.input){const seq=Number.isFinite(data.seq)?data.seq:((lastInputSequences.get(conn.peer)||0)+1);const last=lastInputSequences.get(conn.peer)||0;if(seq<=last)return;lastInputSequences.set(conn.peer,seq);const a=data.input;const vx=Number.isFinite(a.vx)?Math.max(-1,Math.min(1,a.vx)):((a.right?1:0)-(a.left?1:0));const vy=Number.isFinite(a.vy)?Math.max(-1,Math.min(1,a.vy)):((a.down?1:0)-(a.up?1:0));inputs[conn.peer]={up:!!a.up,down:!!a.down,left:!!a.left,right:!!a.right,vx,vy,help:!!a.help,shoot:!!a.shoot,dash:!!a.dash,manual:!!a.manual,angle:Number.isFinite(a.angle)?a.angle:0};}else if(data.type==='chat'){const text=String(data.text||'').trim().slice(0,160);if(text)addChat(world.players[conn.peer].name,text,false)}}
function connectGameChannel(){if(role!=='client'||!peer||!hostId||hostGameConn)return;const conn=peer.connect(hostId,{reliable:false,label:'game',serialization:'binary'});hostGameConn=conn;conn.on('open',()=>{safeSend(conn,{type:'gameHello'});setStatus('Đã kết nối — tối ưu truyền game','ok')});conn.on('data',data=>handleClientData(data));conn.on('close',()=>{if(hostGameConn===conn)hostGameConn=null;if(role==='client'){setStatus('Mất kênh game','bad');setOverlay('Mất kết nối','Kênh dữ liệu game đã bị ngắt. Hãy rời phòng rồi tham gia lại.','GAME CHANNEL LOST')}});conn.on('error',err=>{console.warn('Game channel error',err);setStatus('Lỗi kênh game','bad')})}
function handleClientData(data){if(!data||typeof data!=='object')return;if(data.type==='voiceReady'){onPeerVoiceReady(data.peerId);return}if(data.type==='reject'){toast(data.reason||'Không thể tham gia phòng.');setStatus('Bị từ chối','bad');return}if(data.type==='welcome'){myId=data.you||myId;hostId=data.hostId||hostId;if(Array.isArray(data.chat)){world=world||newWorld();world.chat=data.chat;lastChatSignature='';renderChat(world.chat)}setStatus('Đã vào phòng','ok');toast('Đã vào đội. Đang mở kênh game tốc độ cao.');connectGameChannel();return}if(data.type==='chatEntry'&&data.message){world=world||newWorld();world.chat=world.chat||[];if(!world.chat.some(m=>m.id===data.message.id)){world.chat.push(data.message);if(world.chat.length>45)world.chat.shift();renderChat(world.chat)}return}if(data.type==='state'&&data.world){if(Number.isFinite(data.seq)&&data.seq<=lastReceivedStateSequence)return;if(Number.isFinite(data.seq))lastReceivedStateSequence=data.seq;const chat=world?.chat||[];const previousVoiceRoster=Object.keys(world?.players||{}).sort().join('|');world={...data.world,chat};setMap(world.stage||0);hostId=data.hostId||hostId;levelChoiceSending=false;pruneDisplayPositions();renderChat(world.chat||[]);renderLevelUp();if(previousVoiceRoster!==Object.keys(world.players||{}).sort().join('|'))syncVoiceCalls();if(world.started){hideOverlay();if(world.over)showEnd();else $('gameOverOverlay').classList.add('hidden')}else{setOverlay('Đang chờ chủ phòng','Bạn đã kết nối. Chủ phòng sẽ bắt đầu trận khi đội hình sẵn sàng.','CONNECTED · WAITING FOR HOST')}if(role==='client')$('roomStateHint').textContent=world.started?'Đang trong trận — phối hợp với đồng đội.':'Đã kết nối. Chờ chủ phòng bắt đầu.';}}
function makeInviteLink(){const u=new URL(window.location.href);u.searchParams.set('join',myId);$('copyLinkBtn').dataset.url=u.toString();}
function makeCurrentInvite(){const u=new URL(window.location.href);u.searchParams.set('join',hostId||myId);return u.toString()}
function openJoinModal(code=''){
  $('joinCodeInput').value=String(code||'');
  $('joinRoomError').textContent='';
  $('joinRoomError').classList.add('hidden');
  $('joinRoomModal').classList.remove('hidden');
  $('joinRoomModal').setAttribute('aria-hidden','false');
  setTimeout(()=>$('joinCodeInput').focus(),40);
}
function closeJoinModal(){
  $('joinRoomModal').classList.add('hidden');
  $('joinRoomModal').setAttribute('aria-hidden','true');
}
function updateShareLinks(){
  const url=makeCurrentInvite();
  const text='Tham gia phòng DEAD SIGNAL — Zombie Co-op cùng mình!';
  $('shareLinkInput').value=url;
  $('shareWhatsApp').href='https://wa.me/?text='+encodeURIComponent(text+' '+url);
  $('shareTelegram').href='https://t.me/share/url?url='+encodeURIComponent(url)+'&text='+encodeURIComponent(text);
  $('shareFacebook').href='https://www.facebook.com/sharer/sharer.php?u='+encodeURIComponent(url);
  $('shareEmail').href='mailto:?subject='+encodeURIComponent('Mời tham gia phòng DEAD SIGNAL')+'&body='+encodeURIComponent(text+'\n'+url);
}
function openShareModal(){
  updateShareLinks();
  $('shareRoomModal').classList.remove('hidden');
  $('shareRoomModal').setAttribute('aria-hidden','false');
}
function closeShareModal(){
  $('shareRoomModal').classList.add('hidden');
  $('shareRoomModal').setAttribute('aria-hidden','true');
}
async function shareRoomViaDevice(){
  const url=makeCurrentInvite();
  if(!navigator.share){
    toast('Trình duyệt chưa hỗ trợ bảng chia sẻ hệ thống. Hãy chọn WhatsApp, Telegram, Facebook, Email hoặc sao chép link.');
    return;
  }
  try{
    await navigator.share({title:'DEAD SIGNAL — Zombie Co-op',text:'Tham gia phòng của mình!',url});
    closeShareModal();
  }catch(err){if(err?.name!=='AbortError')toast('Không thể mở bảng chia sẻ. Hãy chọn một nền tảng bên dưới.')}
}
function removeConnection(id){if(role!=='host'||!world)return;const control=controlConns.get(id),game=conns.get(id);if(world.players[id]){addChat('',`${world.players[id].name} đã rời phòng.`,true);delete world.players[id]}delete inputs[id];lastInputSequences.delete(id);voiceReadyPeers.delete(id);const timer=voiceFallbackTimers.get(id);if(timer){clearTimeout(timer);voiceFallbackTimers.delete(id)}closeVoiceCall(id);controlConns.delete(id);conns.delete(id);if(world.levelUp?.choices&&Object.prototype.hasOwnProperty.call(world.levelUp.choices,id)){delete world.levelUp.choices[id];finishLevelUpIfReady()}if(control?.open)try{control.close()}catch(_){}if(game?.open)try{game.close()}catch(_){}updateRoster();broadcastState()}
function broadcastState(){if(role!=='host'||!world)return;const packet={type:'state',seq:++stateSequence,hostId:myId,world:networkWorld()};for(const conn of conns.values())safeSend(conn,packet)}
function leaveRoom(showMessage=true){stopRoomBus();stopVoiceChat();if(peer){try{peer.destroy()}catch(e){}}peer=null;hostConn=null;hostGameConn=null;conns=new Map();controlConns=new Map();lastInputSequences.clear();displayPositions.clear();framePositionCache.clear();world=null;inputs=Object.create(null);role='none';myId=null;hostId=null;soloMode=false;$('roomDetails').classList.add('hidden');$('createRoomBtn').disabled=false;$('joinRoomBtn').disabled=false;$('startGameBtn').disabled=true;$('playerCount').textContent='0 / 4';$('playerList').innerHTML='<div class="player-card"><div class="avatar" style="background:#b9f566">?</div><div class="player-info"><div class="player-name">Đang chờ kết nối</div><div class="player-detail">Tạo phòng hoặc tham gia phòng có sẵn</div></div></div>';$('rosterSide').innerHTML='<div class="helper" style="margin:0">Người chơi sẽ xuất hiện tại đây khi kết nối.</div>';$('gameOverOverlay').classList.add('hidden');$('levelUpOverlay').classList.add('hidden');lastLevelUiKey='';$('medkitCount').textContent='×0';$('flareCount').textContent='×0';$('shieldCount').textContent='×0';$('useMedkitBtn').disabled=true;$('useFlareBtn').disabled=true;$('useShieldBtn').disabled=true;$('startGameBtn').textContent='▶ Bắt đầu trận';lastChatCount=-1;lastChatSignature='';$('chatMessages').replaceChildren();const m=document.createElement('div');m.className='chat-message system';m.textContent='[HỆ THỐNG] Kênh liên lạc đang chờ kết nối.';$('chatMessages').appendChild(m);setOverlay('Chuẩn bị sống sót','Tạo phòng mới hoặc tham gia bằng Peer ID. Khi đội hình đã sẵn sàng, bắt đầu trận để chống lại từng đợt zombie.','WAITING FOR SURVIVORS');setStatus('Chưa kết nối');updateVoiceUi();toast('Đã rời phòng.');if(showMessage)drawIdleBackground()}
function updateRoster(){if(!world)return;const ps=Object.values(world.players||{});$('playerCount').textContent=`${ps.length} / 4`;$('startGameBtn').disabled=role!=='host';$('soloBtn').disabled=role==='host'&&world.started;const makeCard=p=>{const d=document.createElement('div');d.className='player-card';const av=document.createElement('div');av.className='avatar';av.style.background=p.color||'#b9f566';av.textContent=(p.name||'?').slice(0,1).toUpperCase();const info=document.createElement('div');info.className='player-info';const n=document.createElement('div');n.className='player-name';n.textContent=p.name+(p.id===hostId?' ★':'');const detail=document.createElement('div');detail.className='player-detail';detail.textContent=world.started?(p.alive?`HP ${Math.ceil(p.hp)}/${p.maxHp} · ${weaponData[p.weapon]?.name||'Lục'} · ${p.kills} hạ gục`:'ĐÃ BỊ HẠ'):'Sẵn sàng';const bar=document.createElement('div');bar.className='player-hp';const fill=document.createElement('span');fill.style.width=Math.max(0,p.hp||0)/Math.max(1,p.maxHp||100)*100+'%';fill.style.background=p.alive?'var(--green)':'var(--red)';bar.appendChild(fill);info.append(n,detail,bar);d.append(av,info);if(p.id===hostId){const badge=document.createElement('span');badge.className='host-badge';badge.textContent='HOST';d.appendChild(badge)}return d};const roster=$('playerList'),side=$('rosterSide');roster.replaceChildren();side.replaceChildren();if(!ps.length){roster.textContent='Chưa có người chơi.';side.textContent='Chưa có người chơi.'}else ps.forEach(p=>{roster.appendChild(makeCard(p));side.appendChild(makeCard(p))});const alive=ps.filter(p=>p.alive).length;$('aliveStat').textContent=alive;$('zombieStat').textContent=world.zombies?.length||0;$('killStat').textContent=world.kills||0;$('waveHud').textContent=world.started?world.wave:'—';$('levelHud').textContent=world.teamLevel||1;$('xpHud').textContent=`${Math.floor(world.teamXp||0)} / ${world.xpToNext||100}`;$('killsHud').textContent=world.kills||0;$('timeHud').textContent=formatTime(world.elapsed||0);$('timeStat').textContent=formatTime(world.elapsed||0);const me=world.players?.[myId];const supplies=me?.supplies||{};for(const [id,type] of [['medkitCount','medkit'],['flareCount','flare'],['shieldCount','shield']])$(id).textContent=`×${supplies[type]||0}`;$('useMedkitBtn').disabled=!me?.alive||!(supplies.medkit>0)||!!world.paused;$('useFlareBtn').disabled=!me?.alive||!(supplies.flare>0)||!!world.paused;$('useShieldBtn').disabled=!me?.alive||!(supplies.shield>0)||!!world.paused;updateVoiceUi()}
function formatTime(s){s=Math.floor(Math.max(0,s||0));return `${String(Math.floor(s/60)).padStart(2,'0')}:${String(s%60).padStart(2,'0')}`}
function hitsObstacle(x,y,r){for(const o of obstacles){const cx=Math.max(o.x,Math.min(x,o.x+o.w)),cy=Math.max(o.y,Math.min(y,o.y+o.h));const dx=x-cx,dy=y-cy;if(dx*dx+dy*dy<r*r)return true}return false}
function blocked(e,x,y,r){
 if(!e.skills)return false;
 return world.props.some(o=>!o.open&&o.hp>0&&Math.hypot(o.x-x,o.y-y)<r+o.r&&Math.hypot(o.x-x,o.y-y)<dist(o,e));
}
function moveEntity(e,dx,dy,r){const steps=Math.max(1,Math.ceil(Math.max(Math.abs(dx),Math.abs(dy))/6));const sx=dx/steps,sy=dy/steps;for(let i=0;i<steps;i++){const nx=Math.max(r,Math.min(WORLD_W-r,e.x+sx));if(!hitsObstacle(nx,e.y,r)&&!blocked(e,nx,e.y,r))e.x=nx;const ny=Math.max(r,Math.min(WORLD_H-r,e.y+sy));if(!hitsObstacle(e.x,ny,r)&&!blocked(e,e.x,ny,r))e.y=ny}}
function getInput(){const up=keys.has('w')||keys.has('arrowup'),down=keys.has('s')||keys.has('arrowdown'),left=keys.has('a')||keys.has('arrowleft'),right=keys.has('d')||keys.has('arrowright');let vx=(right?1:0)-(left?1:0)+touchInput.x,vy=(down?1:0)-(up?1:0)+touchInput.y;const len=Math.hypot(vx,vy);if(len>1){vx/=len;vy/=len}const p=world?.players?.[myId];let angle=0;if(p){const cam=cameraFor(p);const mx=mouse.x+cam.x,my=mouse.y+cam.y;angle=Math.atan2(my-p.y,mx-p.x);if(!Number.isFinite(angle))angle=0;if(isTouchDevice()&&world.zombies?.length){let nearest=world.zombies[0],dist=Infinity;for(const z of world.zombies){const dd=(z.x-p.x)**2+(z.y-p.y)**2;if(dd<dist){dist=dd;nearest=z}}angle=Math.atan2(nearest.y-p.y,nearest.x-p.x)}}return {up:vy<-.05,down:vy>.05,left:vx<-.05,right:vx>.05,vx,vy,help:keys.has('e')||helpHeld,shoot:mouse.down||keys.has(' ')||mobileFire,dash:keys.has('shift')||mobileDash,manual:!autoAim,angle:!autoAim&&isTouchDevice()?aimAngle:angle}}
function isTouchDevice(){return window.matchMedia('(pointer: coarse)').matches}
function cameraFor(p){return {x:Math.max(0,Math.min(WORLD_W-W,p.x-W/2)),y:Math.max(0,Math.min(WORLD_H-H,p.y-H/2))}}




function randomPick(list){return list[Math.floor(Math.random()*list.length)]}


function openLevelUp(){if(!world||world.paused||world.over)return;const players=Object.values(world.players||{}).filter(p=>p.alive);if(!players.length)return;world.paused=true;world.levelUp={level:world.teamLevel,offers:Object.fromEntries(players.map(p=>[p.id,optionsFor(p)])),choices:Object.fromEntries(players.map(p=>[p.id,null]))};for(const id of Object.keys(inputs))inputs[id]=createEmptyInput();levelChoiceSending=false;lastLevelUiKey='';renderLevelUp();addChat('','Cả đội đã lên cấp. Bản đồ tạm dừng để mọi người chọn nâng cấp.',true);broadcastState()}
function checkTeamLevel(){if(!world||world.paused||world.over)return;if(world.teamXp>=world.xpToNext){world.teamXp-=world.xpToNext;world.teamLevel++;world.xpToNext=Math.floor(100+(world.teamLevel-1)*35);openLevelUp()}}
function addTeamXp(amount){if(!world)return;world.teamXp=(world.teamXp||0)+amount;checkTeamLevel()}
function finishLevelUpIfReady(){if(!world?.levelUp)return;const choices=world.levelUp.choices||{};if(Object.keys(choices).some(id=>!choices[id]))return;world.levelUp=null;world.paused=false;levelChoiceSending=false;lastLevelUiKey='';renderLevelUp();addChat('','Đội đã hoàn tất nâng cấp. Tiếp tục chiến đấu!',true);if(world.teamXp>=world.xpToNext){world.teamXp-=world.xpToNext;world.teamLevel++;world.xpToNext=Math.floor(100+(world.teamLevel-1)*35);openLevelUp()}else broadcastState();updateRoster()}
function processUpgradeChoice(playerId,optionId,level){if((role!=='host'&&role!=='solo')||!world?.levelUp||!world.paused||level!==world.levelUp.level)return;if(!Object.prototype.hasOwnProperty.call(world.levelUp.choices,playerId))return;const choice=world.levelUp.choices[playerId];if(choice!==null&&choice!==undefined)return;const option=world.levelUp.offers[playerId].find(item=>item.id===optionId);const player=world.players[playerId];if(!option||!player)return;applyUpgrade(player,option);world.levelUp.choices[playerId]=optionId;renderLevelUp();broadcastState();finishLevelUpIfReady()}
function submitUpgradeChoice(optionId){if(!world?.levelUp||levelChoiceSending)return;const level=world.levelUp.level;if(role==='client'){if(!hostGameConn?.open){toast('Mất kết nối với chủ phòng.');return}levelChoiceSending=true;renderLevelUp();safeSend(hostConn?.open?hostConn:hostGameConn,{type:'upgradeChoice',optionId,level})}else processUpgradeChoice(myId,optionId,level)}
let lockLevel=null,lockUntil=0,lockTimer=null;
function tickLock(){clearTimeout(lockTimer);const box=$('levelOptions'),buttons=box.querySelectorAll('.level-option');let note=box.querySelector('.lock-note');const left=lockUntil-Date.now();if(left<=0){buttons.forEach(b=>b.disabled=false);note?.remove();return}if(!note){note=document.createElement('div');note.className='lock-note';box.appendChild(note)}note.textContent=`🔒 Đọc kỹ lựa chọn, mở khóa sau ${Math.ceil(left/1000)} giây`;lockTimer=setTimeout(tickLock,200)}
function renderLevelUp(){const overlay=$('levelUpOverlay');if(!overlay)return;if(!world?.paused||!world.levelUp){document.querySelector('.rollbar')?.remove();overlay.classList.add('hidden');lastLevelUiKey='';lockLevel=null;return}if(lockLevel!==world.levelUp.level){lockLevel=world.levelUp.level;lockUntil=Date.now()+650}const choices=world.levelUp.choices||{};const completed=Object.values(choices).filter(Boolean).length,total=Object.keys(choices).length,myChoice=choices[myId];const key=[world.players[myId]?.rolls,world.levelUp.level,myId,myChoice||'',completed,total,levelChoiceSending?1:0,(world.levelUp.offers[myId]||[]).map(x=>x.id).join(',')].join('|');if(key===lastLevelUiKey)return;lastLevelUiKey=key;document.querySelector(".rollbar")?.remove();overlay.classList.remove('hidden');$('levelUpTitle').textContent=`ĐỘI ĐÃ LÊN LEVEL ${world.levelUp.level}`;$('levelUpStatus').textContent=myChoice||levelChoiceSending?`Bạn đã gửi lựa chọn. Đang chờ đồng đội... (${completed}/${total} đã chọn).`:`Chọn 1 trong 3 nâng cấp bên dưới. Toàn bộ người chơi và zombie đang tạm dừng (${completed}/${total} đã chọn).`;$('levelOptions').replaceChildren();if(!Object.hasOwn(choices,myId)||myChoice||levelChoiceSending){const waiting=document.createElement('div');waiting.className='level-up-status';waiting.textContent='Nâng cấp của bạn sẽ có hiệu lực khi tất cả thành viên hoàn tất lựa chọn.';$('levelOptions').appendChild(waiting);return}for(const option of (world.levelUp.offers[myId]||[])){const button=document.createElement('button');button.type='button';button.className='level-option';const kind=document.createElement('span');kind.className='level-option-kind';kind.textContent=option.kind;kind.style.color=inks[option.tier]||'#b9f566';button.style.borderColor=kind.style.color;const title=document.createElement('strong');title.textContent=option.title;const desc=document.createElement('small');desc.textContent=option.desc;button.append(kind,title,desc);button.disabled=Date.now()<lockUntil;button.addEventListener('click',()=>{if(Date.now()>=lockUntil)submitUpgradeChoice(option.id)});$('levelOptions').appendChild(button)}rollControls();tickLock()}
function spawnSupply(){if(!world||world.supplies.length>=5)return;let pos=null;for(let i=0;i<80;i++){const x=45+Math.random()*(WORLD_W-90),y=45+Math.random()*(WORLD_H-90);if(!hitsObstacle(x,y,19)){pos={x,y};break}}if(!pos)return;const type=randomPick(['medkit','flare','shield']);world.supplies.push({id:world.nextEntity++,type,x:pos.x,y:pos.y,life:75})}
function usePlayerSupply(playerId,type){if(role!=='host'&&role!=='solo')return;const p=world?.players?.[playerId];if(!p?.alive||world.paused||!p.supplies||!(p.supplies[type]>0))return;if(type==='medkit'){if(p.hp>=p.maxHp){if(playerId===myId)toast('HP đang đầy, chưa cần dùng bộ cứu thương.');return}heal(p,p.job===1?68:45)}else if(type==='flare'){world.flareEffects.push({id:world.nextEntity++,x:p.x,y:p.y,life:6,radius:245,pulse:.1})}else if(type==='shield'){p.shieldTime=8}else return;p.supplies[type]--;if(playerId===myId)toast(type==='medkit'?'Đã hồi máu.':type==='flare'?'Đã kích hoạt pháo hiệu.':'Giáp năng lượng hoạt động trong 8 giây.');broadcastState();updateRoster()}
function requestSupply(type){if(role==='host'||role==='solo')usePlayerSupply(myId,type);else if(role==='client'&&hostGameConn?.open)safeSend(hostGameConn,{type:'useSupply',supply:type});else toast('Hãy vào trận để sử dụng tiếp tế.')}
function simulate(dt){
 if(!['host','solo'].includes(role)||!world?.started||world.over||world.paused)return;
 world.elapsed+=dt;const ps=team();
 fieldTick(dt);if(world.paused)return;
 for(const p of ps)if(p.alive)stepPlayer(p,dt);
 updateRevive(dt);
 if(world.rest){waveTick(dt);return}
 if(world.paused)return;














  for(const effect of world.flareEffects||[]){effect.life-=dt;effect.pulse-=dt;if(effect.pulse<=0){for(const z of world.zombies){if((z.x-effect.x)**2+(z.y-effect.y)**2<effect.radius**2){z.hp-=.65;if(z.hp<=0){z._dead=true}}}effect.pulse=.65}}for(const z of world.zombies.filter(z=>z._dead))killZombie(z);if(world.over)return;world.flareEffects=(world.flareEffects||[]).filter(x=>x.life>0);if(world.paused)return;
  updateEnemies(dt);if(world.over)return;
 fly(dt);if(world.paused)return;updateMission(dt);
  world.supplyTimer-=dt;if(world.supplyTimer<=0){spawnSupply();world.supplyTimer=23+Math.random()*13}for(let i=world.supplies.length-1;i>=0;i--){const item=world.supplies[i];item.life-=dt;if(item.life<=0){world.supplies.splice(i,1);continue}for(const p of ps){if(!p.alive)continue;const bag=p.supplies||(p.supplies={medkit:0,flare:0,shield:0});if((bag[item.type]||0)>=3)continue;if((p.x-item.x)**2+(p.y-item.y)**2<(34+45*(p.mods.magnet||0))**2){bag[item.type]=(bag[item.type]||0)+1;world.supplies.splice(i,1);addChat('',`${p.name} đã nhặt ${item.type==='medkit'?'bộ cứu thương':item.type==='flare'?'pháo hiệu':'giáp năng lượng'}.`,true);break}}}
checkTeamLevel();if(!world.paused)waveTick(dt)}
function drawIdleBackground(){const g=ctx.createLinearGradient(0,0,0,H);g.addColorStop(0,'#182624');g.addColorStop(1,'#0a1111');ctx.fillStyle=g;ctx.fillRect(0,0,W,H);ctx.strokeStyle='#2a3c3619';ctx.lineWidth=1;for(let x=0;x<W;x+=40){ctx.beginPath();ctx.moveTo(x,0);ctx.lineTo(x,H);ctx.stroke()}for(let y=0;y<H;y+=40){ctx.beginPath();ctx.moveTo(0,y);ctx.lineTo(W,y);ctx.stroke()}ctx.fillStyle='#b9f566';ctx.font='900 17px ui-monospace,monospace';ctx.fillText('SECTOR 07 // SIGNAL LOST',28,40);ctx.fillStyle='#91a59a';ctx.font='12px ui-monospace,monospace';ctx.fillText('WAITING FOR SURVIVORS...',28,64);for(let i=0;i<7;i++){ctx.fillStyle=`rgba(185,245,102,${.03+i*.004})`;ctx.beginPath();ctx.arc(150+i*180,310+Math.sin(i)*60,40+i*5,0,Math.PI*2);ctx.fill()}}
function visualPosition(kind,entity){if(role!=='client'||!entity||!Number.isFinite(entity.x)||!Number.isFinite(entity.y))return entity;const key=`${kind}:${entity.id}`;if(framePositionCache.has(key))return framePositionCache.get(key);let v=displayPositions.get(key);if(!v){v={x:entity.x,y:entity.y};displayPositions.set(key,v)}else{const alpha=1-Math.exp(-visualDelta*22);v.x+=(entity.x-v.x)*alpha;v.y+=(entity.y-v.y)*alpha;if(Math.abs(entity.x-v.x)<.15)v.x=entity.x;if(Math.abs(entity.y-v.y)<.15)v.y=entity.y}framePositionCache.set(key,v);return v}
function pruneDisplayPositions(){if(role!=='client'||!world)return;const active=new Set();for(const p of Object.values(world.players||{}))active.add(`player:${p.id}`);for(const z of world.zombies||[])active.add(`zombie:${z.id}`);for(const b of world.bullets||[])active.add(`bullet:${b.id}`);for(const key of displayPositions.keys())if(!active.has(key))displayPositions.delete(key)}
const reducedMotion=matchMedia('(prefers-reduced-motion: reduce)');
const gunKick={pistol:5,dual:4,shotgun:9,rifle:6,smg:3,sniper:10,mini:3,rocket:11,flame:1,tesla:5,boom:4};
function drawMuzzle(q){
  const age=world.elapsed-q.lastShot;
  if(q.lastShot==null || age<0 || age>.14)return;
  const kick=gunKick[q.weapon]||4;
  const barrel=q.weapon==='rifle'?37:q.weapon==='shotgun'?32:30;
  if(!reducedMotion.matches)ctx.translate(-kick*(1-age/.14)**2,0);
  if(age>=.085)return;
  ctx.save();
  ctx.translate(barrel,0);
  const fade=1-age/.085;
  ctx.globalAlpha=fade*(reducedMotion.matches?.45:1);
  ctx.scale(.6+fade*.55,.7+kick*.05);
  ctx.fillStyle=evolution(q)?'#bd8aff':'#ffad36';
  ctx.shadowBlur=12;
  ctx.shadowColor='#ff8c23';
  ctx.beginPath();
  ctx.moveTo(0,-3);ctx.lineTo(10,-8);ctx.lineTo(7,-3);
  ctx.lineTo(12+kick*2,0);ctx.lineTo(7,3);ctx.lineTo(10,8);
  ctx.lineTo(0,3);ctx.fill();
  ctx.fillStyle='#fffbd7';
  ctx.fillRect(0,-2,8+kick,4);
  ctx.restore();
}
function drawDashTrail(q,pos){
  if(!q.dashTime || reducedMotion.matches)return;
  ctx.save();
  ctx.translate(pos.x,pos.y);
  ctx.rotate(Math.atan2(q.dashY,q.dashX));
  ctx.fillStyle=q.color||'#b9f566';
  for(let i=1;i<=4;i++){
    ctx.globalAlpha=.36-i*.075;
    ctx.beginPath();ctx.arc(-i*13,0,14-i,0,Math.PI*2);ctx.fill();
  }
  ctx.globalAlpha=.75;
  ctx.fillStyle='#baffef';
  ctx.fillRect(-57,-12,48,2);
  ctx.fillRect(-75,7,57,2);
  ctx.fillRect(-40,14,31,1);
  ctx.restore();
}
function drawWorld(){resizeView();if(!world||!world.started){drawIdleBackground();return}const p=world.players?.[myId]||Object.values(world.players||{})[0];const cameraPlayer=p?visualPosition('player',p):p;const cam=cameraPlayer?cameraFor(cameraPlayer):{x:0,y:0};ctx.clearRect(0,0,W,H);ctx.fillStyle='#17211e';ctx.fillRect(0,0,W,H);ctx.save();ctx.translate(-cam.x,-cam.y);
  const S=STAGES[world.stage||0];ctx.fillStyle=S.ground;ctx.fillRect(0,0,WORLD_W,WORLD_H);ctx.strokeStyle='#9db39a0b';ctx.lineWidth=1;for(let x=0;x<=WORLD_W;x+=70){ctx.beginPath();ctx.moveTo(x,0);ctx.lineTo(x,WORLD_H);ctx.stroke()}for(let y=0;y<=WORLD_H;y+=70){ctx.beginPath();ctx.moveTo(0,y);ctx.lineTo(WORLD_W,y);ctx.stroke()}
  ctx.fillStyle=S.road;ctx.fillRect(0,570,WORLD_W,95);ctx.fillRect(520,0,88,WORLD_H);ctx.fillRect(1400,0,78,WORLD_H);ctx.fillStyle='#c0b78530';for(let x=0;x<WORLD_W;x+=100){ctx.fillRect(x,615,48,4);ctx.fillRect(x,45,48,4)}for(let y=0;y<WORLD_H;y+=100){ctx.fillRect(558,y,4,45);ctx.fillRect(1437,y,4,45)}
  for(const o of obstacles){ctx.fillStyle='#0a100f66';ctx.fillRect(o.x+8,o.y+12,o.w,o.h);ctx.fillStyle=o.kind==='crate'?'#5c5740':S.wall;ctx.fillRect(o.x,o.y,o.w,o.h);ctx.strokeStyle=o.kind==='crate'?'#a18e5b':'#566b5e';ctx.lineWidth=3;ctx.strokeRect(o.x+1.5,o.y+1.5,o.w-3,o.h-3);if(o.kind==='building'){ctx.fillStyle='#27342e';ctx.fillRect(o.x+12,o.y+12,o.w-24,18);ctx.fillStyle='#91a18c30';for(let xx=o.x+16;xx<o.x+o.w-15;xx+=37)ctx.fillRect(xx,o.y+o.h-20,20,6)}else{ctx.strokeStyle='#d7bd7038';ctx.lineWidth=3;ctx.beginPath();ctx.moveTo(o.x+8,o.y+8);ctx.lineTo(o.x+o.w-8,o.y+o.h-8);ctx.moveTo(o.x+o.w-8,o.y+8);ctx.lineTo(o.x+8,o.y+o.h-8);ctx.stroke()}}
  for(const effect of world.flareEffects||[]){ctx.save();ctx.globalAlpha=.18+.08*Math.sin(loopTime*7);ctx.fillStyle='#ffb64e';ctx.beginPath();ctx.arc(effect.x,effect.y,effect.radius,0,Math.PI*2);ctx.fill();ctx.globalAlpha=.9;ctx.strokeStyle='#ffc66b';ctx.lineWidth=3;ctx.beginPath();ctx.arc(effect.x,effect.y,effect.radius,0,Math.PI*2);ctx.stroke();ctx.restore()}for(const item of world.supplies||[]){ctx.save();ctx.translate(item.x,item.y);ctx.shadowColor=item.type==='medkit'?'#b9f566':item.type==='flare'?'#ffae54':'#76d7ff';ctx.shadowBlur=18;ctx.fillStyle=item.type==='medkit'?'#9bdc54':item.type==='flare'?'#e98b39':'#4aadd1';ctx.fillRect(-12,-12,24,24);ctx.shadowBlur=0;ctx.strokeStyle='#f3ffe7';ctx.lineWidth=2;ctx.strokeRect(-12,-12,24,24);ctx.fillStyle='#132019';ctx.font='900 16px ui-sans-serif';ctx.textAlign='center';ctx.textBaseline='middle';ctx.fillText(item.type==='medkit'?'＋':item.type==='flare'?'✦':'⬡',0,1);ctx.restore()}for(const b of world.bullets||[]){const bp=visualPosition('bullet',b);ctx.fillStyle=b.evo?'#d695ff':b.k==='tesla'?'#7aeaff':b.k==='flame'?'#ff782e':'#f7dd8b';ctx.shadowColor='#ffda77';ctx.shadowBlur=12;ctx.beginPath();ctx.arc(bp.x,bp.y,b.k==='rocket'?9:b.k==='boom'?7:4,0,Math.PI*2);ctx.fill();ctx.shadowBlur=0;ctx.strokeStyle='#fff6c9';ctx.lineWidth=2;ctx.beginPath();ctx.moveTo(bp.x-b.vx*.018,bp.y-b.vy*.018);ctx.lineTo(bp.x,bp.y);ctx.stroke()}
  for(const z of world.zombies||[]){if(z.buried>world.elapsed)continue;
 const zp=visualPosition('zombie',z);ctx.save();ctx.translate(zp.x,zp.y);ctx.fillStyle='#0007';ctx.beginPath();ctx.ellipse(2,12,z.r+2,7,0,0,Math.PI*2);ctx.fill();if(z.type==='stalker'&&p&&dist(p,z)>165)ctx.globalAlpha=.15;ctx.fillStyle=z.flash>world.elapsed?'#fff':(TYPES[z.type]||TYPES.walker).col;ctx.beginPath();ctx.arc(0,0,z.r,0,Math.PI*2);ctx.fill();ctx.strokeStyle='#263c2d';ctx.lineWidth=3;ctx.stroke();if(z.type==='mimic'&&!z.awake){ctx.fillStyle='#a5eb7a';ctx.fillRect(-18,-18,36,36);ctx.fillStyle='#18321c';ctx.fillRect(-3,-11,6,22);ctx.fillRect(-11,-3,22,6);ctx.restore();continue}
 ctx.fillStyle='#f25d52';ctx.beginPath();ctx.arc(-6,-3,3,0,Math.PI*2);ctx.arc(6,-3,3,0,Math.PI*2);ctx.fill();ctx.strokeStyle='#18271f';ctx.lineWidth=3;ctx.beginPath();ctx.moveTo(-6,7);ctx.lineTo(6,7);ctx.stroke();if(z.hp<z.maxHp){ctx.fillStyle='#121918';ctx.fillRect(-18,-z.r-10,36,4);ctx.fillStyle='#ff7168';ctx.fillRect(-18,-z.r-10,36*(z.hp/z.maxHp),4)}ctx.restore()}
  for(const q of Object.values(world.players||{})){const qp=visualPosition('player',q);if(q.alive)drawDashTrail(q,qp);ctx.save();ctx.translate(qp.x,qp.y);const inp=inputs[q.id];const angle=q.aim||0;ctx.fillStyle='#0008';ctx.beginPath();ctx.ellipse(1,13,18,9,0,0,Math.PI*2);ctx.fill();if(!q.alive){ctx.globalAlpha=.4;ctx.fillStyle='#6b7770';ctx.beginPath();ctx.arc(0,0,14,0,Math.PI*2);ctx.fill();ctx.strokeStyle='#ff6660';ctx.lineWidth=3;ctx.beginPath();ctx.moveTo(-8,-8);ctx.lineTo(8,8);ctx.moveTo(8,-8);ctx.lineTo(-8,8);ctx.stroke();ctx.restore();continue}ctx.rotate(angle);if(q.weapon==='dual')ctx.translate(0,q.shots%2?8:-8);if(q.weapon==='knife'){ctx.strokeStyle='#dce8d9';ctx.lineWidth=4;ctx.beginPath();ctx.moveTo(4,0);ctx.lineTo(27,-2);ctx.stroke()}else{drawMuzzle(q);ctx.fillStyle='#171e19';ctx.fillRect(1,-4,q.weapon==='shotgun'?31:26,q.weapon==='shotgun'?9:8);ctx.fillStyle=evolution(q)?'#cd8bff':'#a7b5aa';ctx.fillRect(q.weapon==='rifle'?13:12,-2,q.weapon==='rifle'?24:18,4)}ctx.restore();ctx.save();ctx.translate(qp.x,qp.y);ctx.fillStyle=q.color||'#b9f566';ctx.beginPath();ctx.arc(0,0,14,0,Math.PI*2);ctx.fill();ctx.strokeStyle=q.id===myId?'#f1ffd9':'#24332b';ctx.lineWidth=q.id===myId?3:2;ctx.stroke();ctx.fillStyle='#17221b';ctx.beginPath();ctx.arc(-4,-3,2.5,0,Math.PI*2);ctx.arc(4,-3,2.5,0,Math.PI*2);ctx.fill();ctx.fillStyle='#111918';ctx.fillRect(-22,-28,44,4);ctx.fillStyle=q.hp>35?'#b9f566':'#ff615c';ctx.fillRect(-22,-28,44*Math.max(0,q.hp/q.maxHp),4);ctx.font='900 12px ui-sans-serif,system-ui';ctx.textAlign='center';ctx.fillStyle='#08100df0';ctx.fillText(q.name,1,-36);ctx.fillStyle=q.color||'#b9f566';ctx.fillText(q.name,0,-37);if(q.id===myId){ctx.strokeStyle='#b9f56677';ctx.lineWidth=1;ctx.beginPath();ctx.arc(0,0,21,0,Math.PI*2);ctx.stroke()}ctx.restore()}
  ctx.restore();drawExtras(cam)}
function updateLocalInput(){if(world?.paused){if(role==='host'||role==='solo')inputs[myId]=createEmptyInput();return}if(role==='host'||role==='solo'){if(!world||!world.started)return;inputs[myId]=getInput()}else if(role==='client'&&hostGameConn?.open&&world?.started){const now=performance.now();if(now-lastInputSend>=33){lastInputSend=now;const inp=getInput();safeSend(hostGameConn,{type:'input',seq:++inputSequence,input:inp})}}}
function frame(now){const elapsed=Math.min(.15,Math.max(0,(now-lastFrame)/1000)),dt=Math.min(.033,elapsed);lastFrame=now;if(now<freeze){requestAnimationFrame(frame);return}visualDelta=dt;framePositionCache.clear();loopTime+=dt;updateLocalInput();if(role==='host'||role==='solo'){const steps=Math.max(1,Math.ceil(elapsed/.033));for(let i=0;i<steps;i++)simulate(elapsed/steps);if(role==='host'&&now-lastStateBroadcast>=50){lastStateBroadcast=now;broadcastState()}}if((role==='host'||role==='solo'||role==='client')&&now-lastRosterUpdate>=350){lastRosterUpdate=now;if(world)updateRoster()}drawWorld();fxStep(dt);renderLevelUp();if(now-lastHudUpdate>220){lastHudUpdate=now;if(world?.started&&world.players[myId])fieldInfo(world.players[myId]);if(world){$('aliveStat').textContent=Object.values(world.players||{}).filter(p=>p.alive).length;$('zombieStat').textContent=world.zombies?.length||0;$('killStat').textContent=world.kills||0;$('waveHud').textContent=world.started?world.wave:'—';$('killsHud').textContent=world.kills||0;$('timeHud').textContent=formatTime(world.elapsed||0);$('timeStat').textContent=formatTime(world.elapsed||0);$('levelHud').textContent=world.teamLevel||1;$('xpHud').textContent=`${Math.floor(world.teamXp||0)} / ${world.xpToNext||100}`}}requestAnimationFrame(frame)}
function addHostChat(text){const t=String(text||'').trim().slice(0,160);if(!t)return;if(role==='host'||role==='solo'){addChat(world?.players?.[myId]?.name||cleanName($('playerName').value),t,false)}else if(role==='client'&&hostConn?.open){safeSend(hostConn,{type:'chat',text:t})}}
$('voiceMicBtn').addEventListener('click',toggleVoiceMic);$('voiceOutputBtn').addEventListener('click',toggleRemoteAudio);window.addEventListener('pointerdown',()=>{if(!remoteAudioMuted)for(const audio of voiceAudioElements.values()){const p=audio.play();if(p&&typeof p.catch==='function')p.catch(()=>{})}},{passive:true});updateVoiceUi();
$('createRoomBtn').addEventListener('click',createRoom);
$('joinRoomBtn').addEventListener('click',()=>openJoinModal(new URLSearchParams(location.search).get('join')||''));
$('joinRoomForm').addEventListener('submit',e=>{
  e.preventDefault();
  const code=$('joinCodeInput').value.trim();
  if(!code){$('joinRoomError').textContent='Vui lòng nhập Peer ID hoặc link mời.';$('joinRoomError').classList.remove('hidden');return}
  closeJoinModal();
  joinRoom(code);
});
$('cancelJoinRoomBtn').addEventListener('click',closeJoinModal);
$('closeJoinRoomModalBtn').addEventListener('click',closeJoinModal);
$('joinRoomModal').addEventListener('click',e=>{if(e.target===e.currentTarget)closeJoinModal()});
$('shareLinkBtn').addEventListener('click',openShareModal);
$('copyShareLinkBtn').addEventListener('click',()=>copyText(makeCurrentInvite()));
$('nativeShareBtn').addEventListener('click',shareRoomViaDevice);
$('closeShareRoomModalBtn').addEventListener('click',closeShareModal);
$('shareRoomModal').addEventListener('click',e=>{if(e.target===e.currentTarget)closeShareModal()});
window.addEventListener('keydown',e=>{
  if(e.key==='Escape'){
    closeJoinModal();
    closeShareModal();
  }
});
$('saveNameBtn').addEventListener('click',()=>{const n=cleanName($('playerName').value);$('playerName').value=n;try{localStorage.setItem('deadSignalName',n)}catch(e){}nameSaved=true;toast('Đã lưu tên người chơi.')});
$('startGameBtn').addEventListener('click',()=>{if(role==='host'){document.activeElement?.blur?.();startWorld()}else toast('Chỉ chủ phòng mới có thể bắt đầu trận.')});
$('soloBtn').addEventListener('click',()=>{document.activeElement?.blur?.();startSolo()});
$('restartGameBtn').addEventListener('click',()=>{if(role==='host'||role==='solo')startWorld();else toast('Chỉ chủ phòng mới có thể khởi động lại.')});
$('leaveBtn').addEventListener('click',()=>leaveRoom(true));
$('copyCodeBtn').addEventListener('click',()=>copyText(hostId||myId||''));
$('copyLinkBtn').addEventListener('click',()=>copyText(makeCurrentInvite()));
$('resetSoloBtn').addEventListener('click',()=>{if(role==='solo')startWorld();else if(role==='none')startSolo();else toast('Hãy rời phòng trực tuyến trước khi thử solo.')});
$('focusBtn').addEventListener('click',()=>canvas.scrollIntoView({behavior:'smooth',block:'center'}));
$('useMedkitBtn').addEventListener('click',()=>requestSupply('medkit'));$('useFlareBtn').addEventListener('click',()=>requestSupply('flare'));$('useShieldBtn').addEventListener('click',()=>requestSupply('shield'));
$('chatForm').addEventListener('submit',e=>{e.preventDefault();const input=$('chatInput');addHostChat(input.value);input.value='';input.blur()});
function movementKey(e){const codeMap={KeyW:'w',KeyA:'a',KeyS:'s',KeyD:'d',ArrowUp:'arrowup',ArrowDown:'arrowdown',ArrowLeft:'arrowleft',ArrowRight:'arrowright',Space:' '};return codeMap[e.code]||String(e.key||'').toLowerCase()}
window.addEventListener('keydown',e=>{const tag=document.activeElement?.tagName;if(tag==='INPUT'||tag==='TEXTAREA'||tag==='SELECT')return;const key=movementKey(e);if(['w','a','s','d','arrowup','arrowdown','arrowleft','arrowright',' ','q','e','r','shift'].includes(key))e.preventDefault();if(!e.repeat&&key==='q')requestSupply('medkit');if(!e.repeat&&key==='g')requestSupply('flare');if(!e.repeat&&key==='r')requestSupply('shield');keys.add(key)});
window.addEventListener('keyup',e=>keys.delete(movementKey(e)));
function clearControls(){aim.on=false;aim.id=null;stick.on=false;stick.id=null;keys.clear();mouse.down=false;mobileFire=false;mobileDash=false;firePointer=null;fireBtn?.classList.remove('active');dashBtn?.classList.remove('active');touchInput={x:0,y:0};resetJoystick()}
window.addEventListener('blur',clearControls);document.addEventListener('visibilitychange',()=>{if(document.hidden)clearControls()});
function canvasPoint(e){const r=canvas.getBoundingClientRect();return{x:(e.clientX-r.left)/r.width*W,y:(e.clientY-r.top)/r.height*H}}
canvas.addEventListener('pointermove',e=>{mouse=Object.assign(mouse,canvasPoint(e))});canvas.addEventListener('pointerdown',e=>{if(document.activeElement&&['INPUT','TEXTAREA','SELECT'].includes(document.activeElement.tagName))document.activeElement.blur();if(e.pointerType==='mouse'){mouse=Object.assign(mouse,canvasPoint(e));mouse.down=true;canvas.setPointerCapture?.(e.pointerId)}});canvas.addEventListener('pointerup',e=>{if(e.pointerType==='mouse')mouse.down=false});canvas.addEventListener('pointercancel',()=>mouse.down=false);canvas.addEventListener('contextmenu',e=>e.preventDefault());
canvas.addEventListener('pointerdown',e=>{if(e.pointerType==='mouse')return;e.preventDefault();const pt=canvasPoint(e),s=!autoAim&&pt.x>W/2?aim:stick;if(s.on)return;Object.assign(s,pt,{on:true,id:e.pointerId,dx:0,dy:0});canvas.setPointerCapture?.(e.pointerId)});
canvas.addEventListener('pointermove',e=>{if(!aim.on||e.pointerId!==aim.id)return;const p=canvasPoint(e),dx=(p.x-aim.x)/70,dy=(p.y-aim.y)/70,d=Math.hypot(dx,dy),l=Math.max(1,d);aim.dx=dx/l;aim.dy=dy/l;if(d>.2)aimAngle=Math.atan2(dy,dx)});
canvas.addEventListener('pointermove',e=>{if(!stick.on||e.pointerId!==stick.id)return;const p=canvasPoint(e),dx=(p.x-stick.x)/70,dy=(p.y-stick.y)/70,l=Math.max(1,Math.hypot(dx,dy));touchInput={x:dx/l,y:dy/l}});
['pointerup','pointercancel','lostpointercapture'].forEach(n=>canvas.addEventListener(n,e=>{if(e.pointerId===aim.id){aim.on=false;aim.id=null}if(e.pointerId===stick.id){stick.on=false;stick.id=null;touchInput={x:0,y:0}}}));
for(const b of document.querySelectorAll('[data-supply]'))b.addEventListener('pointerdown',e=>{e.preventDefault();requestSupply(b.dataset.supply)});
const joy=$('joystick'), knob=$('joystickKnob');function resetJoystick(){joystickPointer=null;joystickRect=null;touchInput={x:0,y:0};knob.style.left='30px';knob.style.top='30px'}
joy.addEventListener('pointerdown',e=>{e.preventDefault();if(joystickPointer!==null&&joystickPointer!==e.pointerId)return;joystickPointer=e.pointerId;try{joy.setPointerCapture(e.pointerId)}catch(_){}joystickRect=joy.getBoundingClientRect();moveJoystick(e)});joy.addEventListener('pointermove',e=>{if(joystickPointer===e.pointerId)moveJoystick(e)});joy.addEventListener('pointerup',e=>{if(joystickPointer===e.pointerId)resetJoystick()});joy.addEventListener('pointercancel',e=>{if(joystickPointer===null||joystickPointer===e.pointerId)resetJoystick()});joy.addEventListener('lostpointercapture',()=>{if(joystickPointer!==null)resetJoystick()});
function moveJoystick(e){if(!joystickRect)joystickRect=joy.getBoundingClientRect();const cx=joystickRect.left+joystickRect.width/2,cy=joystickRect.top+joystickRect.height/2;let dx=e.clientX-cx,dy=e.clientY-cy;const max=32,len=Math.hypot(dx,dy);if(len>max){dx=dx/len*max;dy=dy/len*max}touchInput={x:dx/max,y:dy/max};knob.style.left=`${30+dx}px`;knob.style.top=`${30+dy}px`}
const dashBtn=$('mobileDashBtn');dashBtn.addEventListener('pointerdown',e=>{e.preventDefault();mobileDash=true;dashBtn.classList.add('active');try{dashBtn.setPointerCapture(e.pointerId)}catch(_){}});function endDash(){mobileDash=false;dashBtn.classList.remove('active')}['pointerup','pointercancel','lostpointercapture'].forEach(ev=>dashBtn.addEventListener(ev,endDash));const fireBtn=$('mobileFireBtn');fireBtn.addEventListener('pointerdown',e=>{e.preventDefault();firePointer=e.pointerId;mobileFire=true;fireBtn.classList.add('active');try{fireBtn.setPointerCapture(e.pointerId)}catch(_){}});function endFire(e){if(firePointer!==null&&(e?.pointerId===undefined||e.pointerId===firePointer)){mobileFire=false;firePointer=null;fireBtn.classList.remove('active')}}['pointerup','pointercancel','lostpointercapture'].forEach(ev=>fireBtn.addEventListener(ev,endFire));window.addEventListener('pointerup',e=>{if(joystickPointer===e.pointerId)resetJoystick();endFire(e)});window.addEventListener('pointercancel',e=>{if(joystickPointer===e.pointerId)resetJoystick();endFire(e)});
try{const saved=localStorage.getItem('deadSignalName');if(saved)$('playerName').value=saved;else $('playerName').value=`Survivor${Math.floor(10+Math.random()*90)}`}catch(e){$('playerName').value='Survivor'}
const query=new URLSearchParams(location.search);const invited=query.get('join');if(invited){$('roomStateHint').textContent='Bạn được mời vào một phòng. Xác nhận tham gia để kết nối.';setTimeout(()=>openJoinModal(invited),0)}
window.addEventListener('beforeunload',()=>{try{stopVoiceChat();peer?.destroy()}catch(e){}});

/* Nhạc nền + hiệu ứng: tự tạo bằng Web Audio, không cần file ngoài */
let ac,musicBus,sfxBus,noiseBuf,beat=0,nextBeat=0,fxPrev=null,flash=0,parts=[];
const pref=k=>{try{return localStorage.getItem(k)!=='0'}catch(e){return true}};
let musicOn=pref('dsMusic'),sfxOn=pref('dsSfx');
function initAudio(){if(!ac){const AC=window.AudioContext||window.webkitAudioContext;if(!AC)return;ac=new AC();musicBus=ac.createGain();sfxBus=ac.createGain();musicBus.connect(ac.destination);sfxBus.connect(ac.destination);noiseBuf=ac.createBuffer(1,ac.sampleRate,ac.sampleRate);const d=noiseBuf.getChannelData(0);for(let i=0;i<d.length;i++)d[i]=Math.random()*2-1;applyAudio();setInterval(music,100)}if(ac.state==='suspended')ac.resume()}
function env(node,vol,at,dur,bus){const g=ac.createGain();g.gain.setValueAtTime(.0001,at);g.gain.exponentialRampToValueAtTime(vol,at+.01);g.gain.exponentialRampToValueAtTime(.0001,at+dur);node.connect(g);g.connect(bus);node.start(at);node.stop(at+dur+.05)}
function tone(freq,end,dur,vol,type='square',at=ac.currentTime,bus=sfxBus){const o=ac.createOscillator();o.type=type;o.frequency.setValueAtTime(freq,at);o.frequency.exponentialRampToValueAtTime(end,at+dur);env(o,vol,at,dur,bus)}
function noise(dur,vol,cut){const n=ac.createBufferSource(),f=ac.createBiquadFilter();n.buffer=noiseBuf;f.frequency.value=cut;n.connect(f);const at=ac.currentTime;const g=ac.createGain();g.gain.setValueAtTime(vol,at);g.gain.exponentialRampToValueAtTime(.0001,at+dur);f.connect(g);g.connect(sfxBus);n.start(at);n.stop(at+dur)}
function soft(freq,at,dur,vol,type='sine'){const o=ac.createOscillator(),g=ac.createGain();o.type=type;o.frequency.value=freq;g.gain.setValueAtTime(.0001,at);g.gain.linearRampToValueAtTime(vol,at+dur*.3);g.gain.exponentialRampToValueAtTime(.0001,at+dur);o.connect(g);g.connect(musicBus);o.start(at);o.stop(at+dur+.05)}
function music(){if(!ac||!musicOn||ac.state!=='running')return;
 const fight=!!(world?.started&&!world.over&&!world.paused),step=fight?(world.zombies.some(z=>z.type==="boss")?.23:.42):.55;
 if(nextBeat<ac.currentTime)nextBeat=ac.currentTime+.05;
 while(nextBeat<ac.currentTime+.3){const t=nextBeat,i=beat%8,chord=[[220,261.63,329.63],[174.61,220,261.63],[261.63,329.63,392],[196,246.94,293.66]][Math.floor(beat/8)%4];
  if(i===0){for(const n of chord)soft(n,t,step*9,.035);soft(chord[0]/2,t,step*8,.07)}
  soft(chord[[0,1,2,1,0,2,1,2][i]]*2,t,step*2,.03,'triangle');
  if(fight&&i%4===0)soft(65,t,.3,.08);
  nextBeat+=step;beat++}}
function burst(x,y,n,color){for(let i=0;i<n&&parts.length<250;i++){const a=Math.random()*6.28,v=40+Math.random()*160;parts.push({x,y,vx:Math.cos(a)*v,vy:Math.sin(a)*v,life:.3+Math.random()*.4,color})}}
function detectFx(){if(!world?.started){fxPrev=null;return}const me=world.players?.[myId];const cur={el:world.elapsed,z:new Map((world.zombies||[]).map(z=>[z.id,{x:z.x,y:z.y,hp:z.hp}])),shot:me?.lastShot,dash:me?.dashed||0,hp:me?.hp??0,sup:me?Object.values(me.supplies||{}).reduce((a,b)=>a+b,0):0,wave:world.wave,lv:world.teamLevel,over:world.over,kills:world.kills};const o=fxPrev;fxPrev=cur;if(!o||cur.el<o.el)return;const snd=ac&&sfxOn&&ac.state==='running';let dead=0,hit=0;for(const [id,z] of o.z){const n=cur.z.get(id);if(!n){if(cur.kills>o.kills){if(!reducedMotion.matches&&['shotgun','rocket','sniper'].includes(me?.weapon))freeze=performance.now()+36;corpse(z);burst(z.x,z.y,16,'#8fd14f');dead++}}else if(n.hp<z.hp){burst(n.x,n.y,5,'#c8403c');hit++}}if(!reducedMotion.matches&&cur.hp<o.hp-.5){flash=.35;canvas.animate([{transform:'translate(-7px,3px)'},{transform:'translate(6px,-3px)'},{transform:'none'}],180);if(snd)tone(190,60,.22,.2,'sawtooth')}if(cur.shot!=null&&cur.shot!==o.shot)kickShot(me);if(!snd)return;
if(cur.dash>(o.dash||0))noise(.15,.13,1200);
if(cur.shot!=null && cur.shot!==o.shot){
  const heavy=['shotgun','rocket','sniper'].includes(me.weapon);if(evolution(me))tone(690,200,.11,.07);
  noise(heavy?.16:.09,heavy?.25:.18,heavy?1500:2600);
  tone(heavy?145:220,heavy?40:70,heavy?.15:.07,.09);
}
if(dead){noise(.22,.3,700);tone(140,40,.2,.16,'sawtooth')}else if(hit)tone(320,180,.05,.07);const t=ac.currentTime;if(cur.lv>o.lv)[523,659,784,1047].forEach((f,i)=>tone(f,f,.25,.12,'triangle',t+i*.09));if(cur.wave>o.wave)[0,.45].forEach(d=>tone(300,620,.4,.09,'sawtooth',t+d));if(cur.sup>o.sup)tone(600,1200,.14,.12,'sine');else if(cur.sup<o.sup)tone(900,300,.25,.12,'sine');if(cur.over&&!o.over)[220,185,147,110].forEach((f,i)=>tone(f,f*.9,.5,.16,'sawtooth',t+i*.3))}
function fxStep(dt){detectFx();if(!world?.started){debris.length=0;parts=[];flash=0;return}const p=world.players?.[myId]||Object.values(world.players||{})[0];if(!p)return;const cam=cameraFor(visualPosition('player',p));for(const q of parts){q.life-=dt;q.x+=q.vx*dt;q.y+=q.vy*dt;ctx.fillStyle=q.color;ctx.globalAlpha=Math.max(0,Math.min(1,q.life*2.5));ctx.fillRect(q.x-cam.x-2,q.y-cam.y-2,5,5)}parts=parts.filter(q=>q.life>0);if(flash>0){ctx.globalAlpha=flash;ctx.fillStyle='#ff2b2b';ctx.fillRect(0,0,W,H);flash-=dt}ctx.globalAlpha=1;overlayFx(cam,dt)}
const audioBox=document.createElement('div');audioBox.style.cssText='display:flex;gap:6px';audioBox.innerHTML='<button class="btn btn-secondary" id="musicBtn"></button><button class="btn btn-secondary" id="sfxBtn"></button>';
function applyAudio(){for(const [id,on,icon,name] of [['musicBtn',musicOn,'🎵','Nhạc nền'],['sfxBtn',sfxOn,'💥','Hiệu ứng âm thanh']]){const x=$(id)||audioBox.querySelector('#'+id);x.textContent=icon;x.title=name+(on?': bật':': tắt');x.style.opacity=on?1:.35}if(ac){musicBus.gain.value=musicOn?.6:0;sfxBus.gain.value=sfxOn?.8:0}}
function placeAudio(){const parent=document.body.classList.contains('in-match')?document.querySelector('.hud-corner'):document.querySelector('.topbar');if(audioBox.parentNode!==parent)parent.insertBefore(audioBox,parent.classList.contains('topbar')?$('networkStatus'):parent.firstChild)}
placeAudio();applyAudio();setInterval(placeAudio,150);
audioBox.addEventListener('click',e=>{const b=e.target.closest('button');if(!b)return;b.blur();if(b.id==='musicBtn')musicOn=!musicOn;else sfxOn=!sfxOn;try{localStorage.setItem('dsMusic',musicOn?'1':'0');localStorage.setItem('dsSfx',sfxOn?'1':'0')}catch(_){}applyAudio()});
['pointerdown','keydown'].forEach(n=>window.addEventListener(n,initAudio));
drawIdleBackground();requestAnimationFrame(frame);
const setRotateHint=(title,detail)=>{const box=$('rotate');const heading=box.querySelector('b'),small=box.querySelector('small');if(heading)heading.textContent=title;if(small)small.textContent=detail};
const isMobileDevice=()=>isTouchDevice();
const syncMobileFullscreen=(fromGesture=false)=>{
  if(!isMobileDevice()){document.body.classList.remove('mobile-fullscreen-gate');return}
  if(world?.started)resizeView();
  if(document.fullscreenElement){document.body.classList.remove('mobile-fullscreen-gate');return}
  document.body.classList.add('mobile-fullscreen-gate');
  if(!fromGesture)setRotateHint('Chạm để mở toàn màn hình','Game chơi được ở cả chiều dọc và chiều ngang.');
  try{
    const p=document.documentElement.requestFullscreen?.({navigationUI:'hide'});
    if(p&&typeof p.then==='function'){
      p.then(()=>{document.body.classList.remove('mobile-fullscreen-gate')}).catch(()=>{
        setRotateHint('Chạm để mở toàn màn hình','Chạm vào màn hình để cho phép trình duyệt mở rộng game.');
      });
    }else{
      setRotateHint('Chạm để mở toàn màn hình','Trình duyệt này không hỗ trợ tự động mở toàn màn hình.');
    }
  }catch(_){
    setRotateHint('Chạm để mở toàn màn hình','Chạm vào màn hình để cho phép trình duyệt mở rộng game.');
  }
};
const goFull=()=>syncMobileFullscreen(true);
window.addEventListener('orientationchange',()=>{clearControls();setTimeout(()=>{if(isMobileDevice()&&!document.fullscreenElement)syncMobileFullscreen(false);if(document.body.classList.contains('in-match'))resizeView()},180)});
window.addEventListener('resize',()=>{
  if(document.body.classList.contains('in-match'))resizeView();
  if(isMobileDevice()&&!document.fullscreenElement)syncMobileFullscreen(false);
  if(!isMobileDevice())document.body.classList.remove('mobile-fullscreen-gate');
},{passive:true});
document.addEventListener('pointerdown',()=>{
  if(isMobileDevice()&&!document.fullscreenElement)syncMobileFullscreen(true);
},{capture:true,passive:true});
document.addEventListener('fullscreenchange',()=>{
  if(document.fullscreenElement)document.body.classList.remove('mobile-fullscreen-gate');
  else if(isMobileDevice()){
    document.body.classList.add('mobile-fullscreen-gate');
    setRotateHint('Chạm để mở toàn màn hình','Game chơi được ở cả chiều dọc và chiều ngang.');
  }
  if(document.body.classList.contains('in-match'))resizeView();
});
if(isMobileDevice())setTimeout(()=>syncMobileFullscreen(false),120);
$('joinRoomBtn').addEventListener('click',()=>{if(isTouchDevice())goFull()});
const showAim=()=>$('aimBtn').textContent=autoAim?'🎯 Tự ngắm':'✋ Tự chỉnh';
const toggleAim=()=>{const me=world?.players?.[myId];if(me)aimAngle=me.aim||0;autoAim=!autoAim;aim.on=false;aim.id=null;try{localStorage.setItem('dsAim',autoAim?'1':'0')}catch(e){}showAim()};
$('aimBtn').addEventListener('click',e=>{e.currentTarget.blur();toggleAim()});
window.addEventListener('keydown',e=>{if(e.code==='KeyF'&&!e.repeat&&document.activeElement?.tagName!=='INPUT')toggleAim()});
window.matchMedia('(orientation: portrait)').addEventListener?.('change',clearControls);showAim();
$('startGameBtn').addEventListener('click',()=>{if(role==='host')goFull()});
$('soloBtn').addEventListener('click',goFull);
$('fsBtn').addEventListener('click',e=>{e.currentTarget.blur();if(document.fullscreenElement)document.exitFullscreen();else goFull()});
$('menuBtn').addEventListener('click',e=>{e.currentTarget.blur();document.body.classList.toggle('drawer')});
let exitArmed=0;$('exitBtn').addEventListener('click',e=>{const b=e.currentTarget;b.blur();if(Date.now()<exitArmed){exitArmed=0;b.textContent='✕';$('leaveBtn').click();return}exitArmed=Date.now()+3000;b.textContent='Bấm lần nữa để rời';setTimeout(()=>b.textContent='✕',3000)});
setInterval(()=>{const on=!!world?.started;if(on===document.body.classList.contains('in-match'))return;document.body.classList.toggle('in-match',on);document.body.classList.remove('drawer');clearControls();if(!on&&document.fullscreenElement)document.exitFullscreen()},100);

setupField();

// Same-browser rooms use the normal host protocol over a room-specific channel.
// Different devices continue via PeerJS when the local probe goes unanswered.
let roomBus=null,probeTimer,joinTimer;
function stopRoomBus(){
 clearTimeout(probeTimer);clearTimeout(joinTimer);
 if(!roomBus)return;
 roomBus.postMessage({from:myId,bye:true});
 roomBus.close();roomBus=null;
}
function roomLink(bus,id){
 return {peer:id,open:true,local:true,send(data){
  if(bus===roomBus&&this.open)bus.postMessage({from:myId,to:id,data});
 },close(){this.open=false}};
}
function serveTabs(id){
 if(typeof BroadcastChannel==='undefined')return;
 const bus=roomBus=new BroadcastChannel('dead-signal-v2/'+id);
 bus.onmessage=({data:m})=>{
  if(role!=='host'||bus!==roomBus||!m||typeof m.from!=='string'||m.from===id||!/^[-\w]{1,80}$/.test(m.from)||Object.hasOwn(Object.prototype,m.from))return;
  const c=controlConns.get(m.from);
  if(m.bye){if(c?.local)removeConnection(m.from);return}
  if(m.to!==id)return;
  if(m.probe){bus.postMessage({from:id,to:m.from,answer:true});return}
  if(c?.local)handleHostData(c,m.data);
  else if(!c&&m.data?.type==='hello')handleHostData(roomLink(bus,m.from),m.data);
 };
}
function tryTab(target,id,connectRemote){
 if(typeof BroadcastChannel==='undefined')return connectRemote();
 const bus=roomBus=new BroadcastChannel('dead-signal-v2/'+target);
 probeTimer=setTimeout(()=>{
  if(bus!==roomBus)return;
  bus.close();roomBus=null;connectRemote();
 },550);
 bus.onmessage=({data:m})=>{
  if(bus!==roomBus||m?.from!==target)return;
  if(m.bye){leaveRoom();setStatus('Chủ phòng đã thoát','bad');return}
  if(m.to!==id)return;
  if(m.answer&&!hostConn){
   clearTimeout(probeTimer);hostConn=hostGameConn=roomLink(bus,target);
   safeSend(hostConn,{type:'hello',kit:loadout(),name:cleanName($('playerName').value)});
   return;
  }
  if(!hostConn?.local||!m.data)return;
  if(m.data.type==='welcome'){
   $('roomDetails').classList.remove('hidden');$('roomCodeText').textContent=target;
   $('roomStateHint').textContent='Đang chơi cùng trình duyệt.';
   safeSend(hostConn,{type:'gameHello'});
  }
  handleClientData(m.data);
 };
 bus.postMessage({from:id,to:target,probe:true});
}
window.addEventListener('pagehide',stopRoomBus);
