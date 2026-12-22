const fs=require('fs'),vm=require('vm'),assert=require('assert/strict');
const stub=new Proxy(function(){return stub},{get:(s,k)=>['querySelectorAll','getTracks'].includes(k)?()=>[]:k==='value'?'0':k==='contains'?()=>false:k===Symbol.iterator?[][Symbol.iterator].bind([]):k==='matches'?false:k==='then'?undefined:k===Symbol.toPrimitive?()=>0:stub});
const box={console,assert,document:stub,navigator:stub,location:{search:'',href:'http://localhost/'},performance,URL,URLSearchParams,innerWidth:1280,innerHeight:720,matchMedia:stub,window:stub,screen:stub,localStorage:{getItem:()=>null,setItem(){}},requestAnimationFrame(){},setTimeout(){},setInterval(){},clearTimeout(){},clearInterval(){},Option:stub};
vm.createContext(box);
for(const file of [...Array.from(fs.readFileSync('index.html','utf8').matchAll(/<script src="([a-z]+\.js)(?:\?[^"]*)?"/g),m=>m[1]),'scenarios.js']){
 vm.runInContext(fs.readFileSync(file,'utf8'),box,{filename:file});
}

function tab(){
 const ctx=vm.createContext({...box,BroadcastChannel,document:{documentElement:stub,createTextNode:stub,getElementById:id=>id==='job'?{value:'1',add(){} }:id==='gun'?{value:'tesla',add(){}}:stub,querySelector:stub,querySelectorAll:()=>[],createElement:stub,body:stub,addEventListener:stub}});
 const run=s=>vm.runInContext(s,ctx);
 for(const file of fs.readFileSync('index.html','utf8').matchAll(/<script src="([a-z]+\.js)(?:\?[^"]*)?"/g))run(fs.readFileSync(file[1],'utf8'));
 return run;
}
async function until(ok){
 for(let i=0;i<80;i++){
  if(ok())return;
  await new Promise(r=>setTimeout(r,10));
 }
 assert.fail('room sync timeout');
}
(async()=>{
 const host=tab(),guest=tab();
 try{
  host("world=newWorld();role='host';myId=hostId='test-host';peer={id:myId};world.players[myId]=makePlayer(myId,'Host',0);serveTabs(myId)");
  guest("role='client';world=newWorld();hostId='test-host';myId='guest';tryTab(hostId,myId,()=>assert.fail())");
  await until(()=>host("conns.has('guest')"));
  guest("safeSend(hostConn,{type:'prepared',flag:true})");await until(()=>host("world.players.guest.prepared"));
  host('startWorld()');
  await until(()=>guest('world.started'));
  guest("assert.equal(world.players.guest.job,1);command('cast')");
  await until(()=>host('world.builds.some(b=>b.kind===5)'));
  host("simulate(.02);broadcastState()");
  await until(()=>guest("world.players.guest.ready>0"));
  guest("stopRoomBus()");
  await until(()=>host("team().length===1"));
  console.log('two tabs: join, loadout, cast, snapshot, leave');
 }finally{guest('stopRoomBus()');host('stopRoomBus()')}
})().catch(e=>{console.error(e);process.exitCode=1});
