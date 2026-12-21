'use strict';
const jobs=['Assault · Cuồng nộ','Medic · Vùng hồi máu','Tank · Khiêu khích','Engineer · Trụ súng','Scout · Tàng hình','Sniper · Xuyên phá'];
const weaponData={};
for(const [id,name,damage,cooldown,speed,life,pellets,spread,core,evo] of [
 ['pistol','Pistol',2,.46,740,.9,1,.02,'twin','Phantom Pistols'],
 ['dual','Dual Pistol',1.25,.23,760,.85,1,.08,'haste','Crossfire'],
 ['shotgun','Shotgun',1.15,1,610,.55,7,.55,'fire','Inferno Shotgun'],
 ['rifle','Rifle',1.85,.28,920,.97,1,.03,'focus','Vanguard'],
 ['smg','SMG',.85,.115,770,.62,1,.18,'bolt','Storm SMG'],
 ['sniper','Sniper',9,1.32,1300,1.4,1,0,'pierce','Railgun'],
 ['mini','Minigun',.91,.19,780,.8,1,.22,'heat','Gatling'],
 ['flame','Flamethrower',.52,.14,380,.49,3,.66,'fire','Wildfire'],
 ['rocket','Rocket',6,1.5,510,1.4,1,0,'shard','Cluster Launcher'],
 ['tesla','Tesla',2.5,.62,830,.58,1,0,'bolt','Thunderstorm'],
 ['knife','Katana',4,.52,0,0,1,0,'speed','Blade Tornado'],
 ['boom','Boomerang',3,.88,650,1.15,1,0,'bounce','Twin Orbit']
])weaponData[id]={name,damage,cooldown,speed,life,pellets,spread,core,evo,range:105};
const rarity=['Thường','Hiếm','Sử thi','Huyền thoại','Thần thoại'];
const inks=['#e1ede9','#70ccff','#d695ff','#ffc16c','#ff7676'];
const cores=[
 'power|Đạn thép|+20% sát thương','haste|Nạp nhanh|+12% tốc bắn','speed|Bước nhẹ|+10% tốc chạy','vital|Thể lực|+25 máu và hồi 25','armor|Giáp thép|+2 giáp','regen|Tái tạo|Hồi 1 máu/giây','focus|Tập trung|+8% chí mạng','force|Xung lực|+50% đẩy lùi','reach|Tầm xa|+20% thời gian bay','caliber|Đạn lớn|+3 bán kính đạn',
 'scrap|Thu gom|+2 phế liệu mỗi mạng','aid|Cấp cứu|Nhận 2 túi máu','guard|Dự phòng|Nhận 2 khiên','signal|Tín hiệu|Nhận 2 pháo hiệu','repair|Gia cố|+50% độ bền công trình','builder|Thợ xây|Giảm 20% giá xây','mentor|Học nhanh|+20% EXP khi hạ quái','magnet|Nam châm|Tăng tầm nhặt đồ','roll|Thử vận|+3 lượt đổi lõi','dash|Lướt nhanh|Giảm hồi lướt 0,4 giây',
 'fire|Hỏa lực|Đốt mục tiêu','bolt|Điện liên hoàn|Điện lan sang 2 mục tiêu','pierce|Xuyên giáp|Xuyên thêm 1 mục tiêu','bounce|Nảy đạn|Đổi hướng sang mục tiêu mới','heat|Quá nhiệt|Tăng tốc bắn liên tục','shard|Phân mảnh|Gây sát thương lan','frost|Đạn băng|Làm chậm 1 giây','toxic|Nhiễm độc|Ăn mòn 3 giây','sharp|Sắc bén|+50% sát thương chí mạng','execute|Kết liễu|+80% sát thương khi địch dưới 30% máu',
 'med|Y thuật|Hồi máu mạnh hơn 50%','rescue|Cứu hộ|Hồi sinh nhanh gấp đôi','engine|Kỹ sư|+50% sát thương trụ','battery|Pin dự phòng|Giảm hồi nghề 20%','boss|Thợ săn|+50% sát thương boss','thorns|Phản đòn|Gây sát thương quanh người khi bị đánh','ward|Hộ thể|Miễn thương ngắn sau khi trúng đòn','flameDash|Dấu lửa|Để lại lửa khi lướt','shockDash|Lôi bộ|Phóng điện khi lướt','iceDash|Băng bộ|Đóng băng khi lướt',
 'bladeDash|Kiếm bộ|Chém xuyên khi lướt','shadow|Ảnh bộ|Phân thân thu hút địch','double|Lướt kép|Thêm 1 lần tích lướt','perfect|Né hoàn hảo|Né sát địch hồi ngay lướt','blast|Nổ dây chuyền|Kẻ địch chết phát nổ','vamp|Hút máu|Hồi 5% sát thương','rage|Cuồng chiến|Máu càng thấp bắn càng mạnh','glass|Đại bác thủy tinh|Gấp đôi sát thương, giảm nửa HP tối đa','lucky|Viên đạn may mắn|Mỗi phát thứ 10 mạnh gấp 5','orbit|Kiếm trận|3 lưỡi dao quay xung quanh',
 'twin|Nhân đôi|Thêm một viên mỗi phát','life|Tái sinh|Tự hồi sinh một lần','well|Hố đen|Hút địch mỗi 8 giây','time|Thời đình|Làm chậm địch trong bán kính 200','necro|Chiêu hồn|20% tạo đồng minh khi hạ địch','nova|Siêu tân tinh|Xung kích mỗi 4 giây','storm|Bão sét|Sét đánh 5 mục tiêu mỗi 3 giây','angel|Thiên thần|Hồi máu cả đội mỗi giây','immortal|Bất khuất|Dưới 20% HP nhận khiên 4 giây một lần','surge|Bùng nổ|Hạ địch giảm 1 giây hồi nghề'
].map((s,i)=>{const [id,title,desc]=s.split('|'),tier=i<20?0:i<40?1:i<50?2:i<56?3:4;return {id,title,desc,tier,kind:rarity[tier]}});
const evolution=p=>p.weaponLevel>=5&&p.mods?.[weaponData[p.weapon].core];
function optionsFor(p,locked){
 const out=locked?[locked]:[],gun=weaponData[p.weapon];
 if(p.weaponLevel<5&&!out.some(o=>o.id==='level'))out.push({id:'level',kind:'Vũ khí',title:gun.name+' +1',desc:'Cấp '+(p.weaponLevel+1)+'/5 · Cần '+cores.find(c=>c.id===gun.core).title+' để tiến hóa thành '+gun.evo});
 while(out.length<3){
  const roll=Math.random()*100,t=roll<50?0:roll<78?1:roll<93?2:roll<99?3:4;
  const pool=cores.filter(c=>!p.ban.includes(c.id)&&!out.some(o=>o.id===c.id)&&(!p.mods[c.id]||c.tier===0));
  const sub=pool.filter(c=>c.tier===t),key=pool.find(c=>c.id===gun.core);
  out.push(key&&p.weaponLevel>=4?key:randomPick(sub.length?sub:pool));
 }
 return out;
}
function applyUpgrade(p,o){
 const k=o.id;
 if(k==='level')p.weaponLevel=Math.min(5,p.weaponLevel+1);
 else p.mods[k]=(p.mods[k]||0)+1;
 if(k==='vital'){p.maxHp+=25;p.hp+=25}
 if(k==='glass'){p.maxHp=Math.ceil(p.maxHp/2);p.hp=Math.min(p.hp,p.maxHp)}
 if(k==='armor')p.armor+=2;
 if(k==='speed')p.speedBonus+=.1;
 if(k==='double')p.charges++;
 if(k==='roll')p.rolls+=3;
 for(const [id,s] of Object.entries({aid:'medkit',guard:'shield',signal:'flare'}))
  if(k===id)p.supplies[s]=Math.min(3,p.supplies[s]+2);
 p.badge=o.tier||0;p.lastUpgrade=evolution(p)?weaponData[p.weapon].evo:o.title;
}
function prepare(p,loadout){
 const [job,gun]=Array.isArray(loadout)?loadout:[];
 Object.assign(p,{job:Number.isInteger(job)&&jobs[job]?job:0,weapon:typeof gun==='string'&&Object.hasOwn(weaponData,gun)?gun:'pistol',
  mods:{},ban:[],rolls:3,charges:1,ready:0,scrap:40,shots:0,heat:0,streak:0,peak:0,lastKill:-10,
  bleed:0,held:false,hidden:0,taunt:0,fury:0,usedLife:false,usedShield:false,nextPing:0,
  dashX:0,dashY:0,aim:0,damageDealt:0,rescues:0,perfectAt:-1,critAt:-1,badge:0});
 p.skills.dash=1;
 if(p.job===2)p.hp=p.maxHp=150;
 if(p.job===4)p.speedBonus=.25;
}
