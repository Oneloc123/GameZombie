const fs=require('fs'),vm=require('vm'),assert=require('assert/strict');
const stub=new Proxy(function(){return stub},{get:(s,k)=>['querySelectorAll','getTracks'].includes(k)?()=>[]:k==='value'?'0':k==='contains'?()=>false:k===Symbol.iterator?[][Symbol.iterator].bind([]):k==='matches'?false:k==='then'?undefined:k===Symbol.toPrimitive?()=>0:stub});
const box={console,assert,document:stub,navigator:stub,location:{search:'',href:'http://localhost/'},performance,URL,URLSearchParams,innerWidth:1280,innerHeight:720,matchMedia:stub,window:stub,screen:stub,localStorage:{getItem:()=>null,setItem(){}},requestAnimationFrame(){},setTimeout(){},setInterval(){},clearTimeout(){},clearInterval(){},Option:stub};
vm.createContext(box);
for(const file of [...Array.from(fs.readFileSync('index.html','utf8').matchAll(/<script src="([a-z]+\.js)"/g),m=>m[1]),'scenarios.js']){
 vm.runInContext(fs.readFileSync(file,'utf8'),box,{filename:file});
}
