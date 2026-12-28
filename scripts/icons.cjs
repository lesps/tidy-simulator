/**
 * The game's small icons (tools, charms, head starts and the interface's own), as canvas paths in a 32 x 32
 * box: soft flat colour, a thin warm outline, one highlight. Writes them into public/art/ui and the manifest,
 * marked `local` so an art sync keeps them. Needs @napi-rs/canvas, which the game itself doesn't:
 *   NODE_PATH=<folder with it>/node_modules node scripts/icons.cjs
 */
const { createCanvas, Path2D } = require('@napi-rs/canvas');
const { readFileSync, writeFileSync } = require('node:fs');
const { join } = require('node:path');
const L='#9a6a6e';
function kit(c){
 c.lineJoin='round';c.lineCap='round';
 const P=(d,f,st=L,w=1.15)=>{const p=new Path2D(d);if(f){c.fillStyle=f;c.fill(p)}if(st){c.strokeStyle=st;c.lineWidth=w;c.stroke(p)}return p};
 const C=(x,y,r,f,st=L,w=1.15,ry=r)=>{c.beginPath();c.ellipse(x,y,r,ry,0,0,7);if(f){c.fillStyle=f;c.fill()}if(st){c.strokeStyle=st;c.lineWidth=w;c.stroke()}};
 const R=(x,y,w,h,r,f,st=L,lw=1.15)=>{c.beginPath();c.roundRect(x,y,w,h,r);if(f){c.fillStyle=f;c.fill()}if(st){c.strokeStyle=st;c.lineWidth=lw;c.stroke()}};
 const lg=(y0,y1,...s)=>{const g=c.createLinearGradient(0,y0,0,y1);s.forEach((q,i)=>g.addColorStop(i/(s.length-1),q));return g};
 const S=(d,st,w)=>{P(d,null,L,w+2.2);P(d,null,st,w)};
 const G=(x,y,rx,ry,a=-.6)=>{c.save();c.fillStyle='rgba(255,255,255,.65)';c.beginPath();c.ellipse(x,y,rx,ry,a,0,7);c.fill();c.restore()};
 const plus=(x,y,r=5.2)=>{C(x,y,r,lg(y-r,y+r,'#a5e0ad','#77c78c'));c.strokeStyle='#fff';c.lineWidth=2;c.beginPath();c.moveTo(x-2.4,y);c.lineTo(x+2.4,y);c.moveTo(x,y-2.4);c.lineTo(x,y+2.4);c.stroke()};
 const star=(x,y,r,f,w=1.3)=>{const p=new Path2D(),n=5,ri=r*.62;const pt=[];for(let i=0;i<10;i++){const a=-Math.PI/2+i*Math.PI/5,q=i%2?ri:r;pt.push([x+Math.cos(a)*q,y+Math.sin(a)*q])}
  for(let i=0;i<10;i++){const a=pt[i],b=pt[(i+1)%10];const m=[(a[0]+b[0])/2,(a[1]+b[1])/2];i?0:p.moveTo((pt[9][0]+pt[0][0])/2,(pt[9][1]+pt[0][1])/2);p.quadraticCurveTo(a[0],a[1],m[0],m[1])}p.closePath();c.fillStyle=f;c.fill(p);if(w){c.strokeStyle='#c98a45';c.lineWidth=w;c.stroke(p)}};
 const heart=(x,y,s,f,st=L,w=1.2)=>{c.save();c.translate(x,y);c.scale(s,s);P('M0 3.6C-6 0 -5 -4.4 -2.4 -4.4C-1 -4.4 0 -3.2 0 -2.4C0 -3.2 1 -4.4 2.4 -4.4C5 -4.4 6 0 0 3.6Z',f,st,w/s);c.restore()};
 const spark=(x,y,r,f='#ffd76a')=>P(`M${x} ${y-r}Q${x+r*.15} ${y-r*.15} ${x+r} ${y}Q${x+r*.15} ${y+r*.15} ${x} ${y+r}Q${x-r*.15} ${y+r*.15} ${x-r} ${y}Q${x-r*.15} ${y-r*.15} ${x} ${y-r}Z`,f,null);
 const basket=(x,y,w,h)=>{P(`M${x-w/2} ${y}H${x+w/2}L${x+w*.4} ${y+h-2}Q${x+w*.38} ${y+h} ${x+w*.32} ${y+h}H${x-w*.32}Q${x-w*.38} ${y+h} ${x-w*.4} ${y+h-2}Z`,lg(y,y+h,'#f7c98e','#eaa868'));R(x-w/2-1.4,y-2,w+2.8,3.8,1.9,'#e9a465')};
 const lens=(x,y,r)=>{S(`M${x+r*.8} ${y+r*.8}L${x+r*1.7} ${y+r*1.7}`,'#f3a77c',3.6);C(x,y,r,'#fff6ec');C(x,y,r-2.4,lg(y-r,y+r,'#cfe9fb','#a8d3f2'));G(x-r*.3,y-r*.35,r*.28,r*.16)};
 const mug=(x,y,s,f)=>{c.save();c.translate(x,y);c.scale(s,s);P('M4 -2.5C8.500 -3.500 8.500 4 4 3.200',null,L,3.2);P('M4 -2.5C8.500 -3.500 8.500 4 4 3.200',null,f,1.2);P('M-5 -5H5V3Q5 6 2 6H-2Q-5 6 -5 3Z',f);c.restore()};
 const tray=(x,y,w,h,n)=>{R(x,y,w,h,3.4,lg(y,y+h,'#ffe7c7','#f9d2a4'));const sw=(w-3-(n-1)*1.6)/n;for(let i=0;i<n;i++)R(x+1.5+i*(sw+1.6),y+2.2,sw,h-4.4,2.2,'#fff8ee',null)};
 return{c,P,C,R,lg,S,G,plus,star,heart,spark,basket,lens,mug,tray};
}
const charm=(hi,lo,glyph)=>(k)=>{const{C,G,lg,c}=k;C(16,4.4,2.6,'#fff6ec',L,1.3);C(16,4.4,1,L,null);C(16,18.2,12.3,lg(6,30,hi,lo));C(16,18.2,9.2,'#fffaf2',null);glyph(k);c.save();c.strokeStyle='rgba(255,255,255,.75)';c.lineWidth=1.5;c.beginPath();c.arc(16,18.2,10.8,Math.PI*1.08,Math.PI*1.38);c.stroke();c.restore()};
const I={
 long_lease:charm('#c5d8f7','#9dbbe8',({S,C})=>{S('M15 17.5L20.500 23M18.200 20.700L20.300 18.700','#ffd76a',1.8);C(12.8,15,3.4,'#ffd76a');C(12.8,15,1.2,'#fffaf2',L,1)}),
 quick_tidy:charm('#ffe49a','#fbc85c',({P})=>P('M17.800 11.200L11.400 18.600Q11 19.400 12 19.400H15L13.800 24.400Q14 25.300 14.900 24.500L20.800 17.500Q21.100 16.700 20.200 16.700H17.400L18.800 11.800Q18.700 10.700 17.800 11.200Z','#ff9f7a')),
 small_tray:charm('#ffc9b0','#f7a184',({R,lg})=>{R(9.6,13.8,12.8,9,3,lg(13,23,'#ffdcae','#f6bd86'),L,1);R(11.3,15.7,4.1,5.2,1.5,'#fffaf2',null);R(16.6,15.7,4.1,5.2,1.5,'#fffaf2',null)}),
 narrow_counter:charm('#ffb9c9','#f58fa8',({basket,C})=>{basket(16,16.8,10,6.8);C(16,13,1.7,'#ffd76a',L,1)}),
 deep_clean:charm('#bfe9e2','#8ad0c6',({P,C,R})=>{P('M11.600 17H20.400L19.400 23.200Q19.200 24.200 18.200 24.200H13.800Q12.800 24.200 12.600 23.200Z','#a7cdf5');C(13,15.6,2.3,'#fff',L,1);C(16.4,14.4,2.8,'#fff',L,1);C(19.4,15.9,1.9,'#fff',L,1);C(20.6,11.8,1.2,'#dff1fb',L,.9)}),
 bottom_pile:charm('#ffe2a8','#f3bd6b',({P,C,R})=>{R(9.4,20.4,13.2,4,1.7,'#ff9f9f');R(10.8,16.8,10.4,3.5,1.5,'#f4ebe2');R(10,13.2,12,3.5,1.5,'#f4ebe2');C(16,10.8,2.4,'#f4ebe2')}),
 look_alikes:charm('#dccbf6','#b99fe6',({P,C,c})=>{P('M12 13.800C14 13.800 15.200 17 15.200 19A3.200 3.200 0 0 1 8.800 19C8.800 17 10 13.800 12 13.800Z','#fff1d8');P('M20 13.800C22 13.800 23.200 17 23.200 19A3.200 3.200 0 0 1 16.800 19C16.800 17 18 13.800 20 13.800Z','#fff1d8');P('M17.300 18.500Q20 20 22.700 18.500','none','#ff9fb8',1.6)}),
 bargain_hunter:charm('#c9ecb9','#97d18a',({P,C,heart})=>{P('M10.200 18L14.200 13.300Q14.700 12.800 15.400 12.800H21Q22.300 12.800 22.300 14.100V22Q22.300 23.300 21 23.300H15.400Q14.700 23.300 14.200 22.800Z','#ffb9c9');C(13.9,18,1.1,'#fffaf2',L,1);heart(18.6,18.4,.62,'#fff',null)}),
 cozy_blanket:charm('#ffd0dc','#f7a5ba',({R,P})=>{R(10.4,13.4,11.2,5.4,2.2,'#ffe2a3');R(10,17.6,12,5.6,2.2,'#a9dcd3');P('M12.800 17.800V23M16 17.800V23M19.200 17.800V23','none','#fff',1.1)}),
 second_wind:charm('#bfe3fb','#8fc4ee',({P,C})=>{for(let i=0;i<4;i++){const a=i*Math.PI/2,co=Math.cos(a),si=Math.sin(a),q=(x,y)=>`${(16+x*co-y*si).toFixed(2)} ${(18.2+x*si+y*co).toFixed(2)}`;P(`M${q(0,0)}C${q(-1,-3)} ${q(0,-6.6)} ${q(4,-6.4)}C${q(5.6,-4)} ${q(3,-1)} ${q(0,0)}Z`,['#ff9fb8','#ffd76a','#9fdccd','#c6b5f2'][i],L,1)}C(16,18.2,1.5,'#fff',L,1)}),
 perk_pocket_change:({P,C,G,lg,R,star})=>{P('M5 14.500Q5 12 8 12H24Q27 12 27 14.500L28 22Q28.500 28.500 22 28.500H10Q3.500 28.500 4 22Z',lg(12,28,'#ffb3c4','#f58aa4'));P('M6 12.800Q16 4.500 26 12.800Q27.500 15.500 24.500 15.500H7.500Q4.500 15.500 6 12.800Z','#ffd0da');C(14,9.6,2,'#ffd76a');C(18,9.6,2,'#ffd76a');G(9,20,1.2,3,.1)},
 perk_toolbelt:({P,R,S,lg,C})=>{S('M12 16V8','#a7cdf5',2.6);R(8,4.5,8.5,4.6,2,'#c5d8f7');S('M20.500 16V6.500','#ffd76a',2.8);R(2,14.5,28,4.6,2.3,'#e9a465');P('M7 17H25L24 26Q23.700 28.500 21 28.500H11Q8.300 28.500 8 26Z',lg(17,28,'#ffcf9b','#f2ac6c'));C(16,22,1.6,'#fff6ec')},
 perk_haggler:({P,C,lg,heart})=>{P('M3.500 16.500L11 7.500Q12 6.400 13.500 6.400H26Q28.500 6.400 28.500 9V24Q28.500 26.600 26 26.600H13.500Q12 26.600 11 25.500Z',lg(6,27,'#c9ecb9','#9ad58f'));C(9.6,16.5,1.8,'#fff');C(17.5,13,2,null,'#fff',2);C(23.5,20,2,null,'#fff',2);P('M24 11.500L17 21.500','none','#fff',2.2)},
 tool_undo:({S,P})=>{S('M9 12.500H19A6.800 6.800 0 0 1 19 26.100H12','#a9c4f5',4);P('M10.500 5.400V19.600Q10.500 21 9.300 20.200L2.900 13.700Q2 12.500 2.900 11.300L9.300 4.800Q10.500 4 10.500 5.400Z','#a9c4f5');P('M10 9V16','none','#a9c4f5',2.4)},
 tool_magnifier:({lens})=>lens(13,13,9.4),
 tool_clean_streak:({lens,spark})=>{lens(13,14,9);spark(25,7.5,5);spark(29,14,2.4);spark(13,14,4,'#fff')},
 tool_peek:({P,C,G,lg})=>{P('M2.500 17Q9 7.500 16 7.500T29.500 17Q23 26 16 26T2.500 17Z','#fffaf2');C(16,16.8,6.8,lg(10,24,'#a9e3da','#6fc3bc'));C(16,16.8,3,'#4A2A34',null);G(13.7,14.2,1.7,1.7,0);P('M7 8.500L5.500 5.500M16 5.500V2.500M25 8.500L26.500 5.500','none',L,1.7)},
 tool_second_chance:({P,S,c,heart,lg})=>{S('M16 17Q17 25 21.500 29','#8bd28c',1.8);for(let i=0;i<4;i++){c.save();c.translate(16,14.5);c.rotate(i*Math.PI/2+Math.PI/4);heart(0,-6.4,1.42,i%2?'#a5e0a0':'#90d596');c.restore()}},
 tool_bigger_tray:({tray,plus})=>{tray(2,13,26,14.5,3);plus(24.500,10.500,6)},
 tool_wider_counter:({basket,plus})=>{basket(10.5,17,15,10.500);basket(22.500,17,13,10.500);plus(16,8,5.600)},
 tool_neat_freak:({P,S,spark,lg})=>{S('M22 3.500L14.500 16','#f3b98a',2.4);P('M9.500 14.500L18 19.500Q17.500 27 9.500 29.500Q3.500 27.500 2.800 24.500Q7.500 21 9.500 14.500Z',lg(14,29,'#ffe39a','#fbc85c'));P('M9.500 14.500L18 19.500L17 22L8 17Z','#ff9fb8');spark(26,17,4.200);spark(24,26,2.600)},
 tool_sweet_tooth:({P,C,G,c,lg})=>{P('M8.500 16L2.500 9.500Q1.500 16 2.500 22.500Z','#ffd0da');P('M23.500 16L29.500 9.500Q30.500 16 29.500 22.500Z','#ffd0da');C(16,16,8.600,'#ff9fb8');c.save();c.beginPath();c.arc(16,16,7.900,0,7);c.clip();c.strokeStyle='#fff4f6';c.lineWidth=3;for(const d of [-8,0,8]){c.beginPath();c.moveTo(8+d,26);c.quadraticCurveTo(16+d,18,20+d,4);c.stroke()}c.restore();G(12.500,12,2.400,1.300)},
 tool_sorting_tray:({tray,C})=>{tray(2,9,28,15,3);C(7.200,16.500,2.800,'#ff9fb8');C(16,16.500,2.800,'#a9c4f5');C(24.800,16.500,2.800,'#a5e0a0')},
 tool_pack_rat:({P,C,S,lg})=>{S('M25 23Q31 22 29.500 16.500','#ffb9c9',1.500);C(9,10.500,4.200,'#d6d3ea');C(9,10.500,2,'#ffc6d2',null);C(20,9.500,4.200,'#d6d3ea');C(20,9.500,2,'#ffc6d2',null);P('M15 9.500C24 9.500 27.500 17 27 22.500Q26.500 27.500 20 27.500H9Q3 27.500 3.500 21.500C4 14 8 9.500 15 9.500Z',lg(9,28,'#e6e3f4','#c5c1e0'));C(10.500,18,1.300,'#4A2A34',null,0,1.700);C(18.500,18,1.300,'#4A2A34',null,0,1.700);C(14.500,20.500,1.200,'#ff8aa0',null);C(8,21.500,1.900,'rgba(255,138,160,.5)',null);C(21,21.500,1.900,'rgba(255,138,160,.5)',null)},
 tool_matching_set:({mug,R})=>{mug(5.800,17,.74,'#a9dcd3');mug(15.500,17,.74,'#ffb9c9');mug(25.200,17,.74,'#ffe39a');R(1,21.600,30,3.800,1.900,'#f6c487')},
 tool_elbow_grease:({R,C,lg,G})=>{R(4,9,24,12,4.500,lg(9,21,'#ffe39a','#fbcf6c'));C(10,13,1.300,'#eebc55',null);C(17,16,1.500,'#eebc55',null);C(23,12.500,1.100,'#eebc55',null);for(const[x,y,r]of[[6,22,3.600],[12,24,4.200],[19,23.500,4.600],[25.500,22,3.600]]){C(x,y,r,'#eaf6fd');G(x-1,y-1.300,1,.700)}},
 tool_overtime:({C,P,lg,G})=>{C(8,7,4,'#ffd76a');C(24,7,4,'#ffd76a');P('M9 25L6 29M23 25L26 29','none',L,2.600);C(16,17,11,lg(6,28,'#ffa9ae','#f47f86'));C(16,17,7.800,'#fffaf2');P('M16 12.500V17L19.500 19','none','#4A2A34',1.900)},
 ui_coin:({C,star,lg,G})=>{C(16,16,13.600,lg(3,29,'#ffe28c','#f9c04f'),'#c98a45',1.800);C(16,16,10.300,null,'rgba(255,255,255,.6)',1.400);star(16,16.500,6.600,'#fff3c4',0);G(8.500,8.500,2.600,1.300)},
 ui_star:({star,lg,G})=>{star(16,17,15.500,lg(2,30,'#ffeaa0','#ffc84f'),1.500);G(11.500,11.500,2.700,1.500)},
 ui_keepsake:({P,C,heart,lg})=>{P('M9 17L5.500 29Q9 27.500 11.500 30L15.500 19Z','#a9c4f5');P('M23 17L26.500 29Q23 27.500 20.500 30L16.500 19Z','#a9c4f5');for(let i=0;i<8;i++){const a=i*Math.PI/4;C(16+Math.cos(a)*7.200,12.500+Math.sin(a)*7.200,3.600,'#ffb3c4')}C(16,12.500,8.300,'#ffb3c4',null);C(16,12.500,6.200,'#fffaf2',L,1);heart(16,12.900,.86,'#ff8fab',null)},
 ui_house:({P,C,R,lg,G})=>{R(20.500,3.500,4.600,9,1.600,'#ffb7a4');P('M6 14H26L27 27.500Q27 29 25.500 29H6.500Q5 29 5 27.500Z','#fff3e0');P('M2.600 16.500C1 14 6 11.500 8 8C10 4.500 12.500 3 16 3S22 4.500 24 8C26 11.500 31 14 29.400 16.500C28.500 18.500 26 18 24.500 17C19 18.800 13 18.800 7.500 17C6 18 3.500 18.500 2.600 16.500Z',lg(3,18,'#ffb9c6','#f48ea4'));P('M13 29V24A3.200 3.200 0 0 1 19.400 24V29Z','#8fd6cd');C(16.200,10.500,2.100,'#fff6d8',L,1);G(9.500,9,1,2.400,.6)},
 ui_recipe_box:({P,R,lg,heart})=>{R(8,4,15,14,2,'#fffaf2');P('M11 8H20M11 11H18','none','#f7b0bd',1.500);R(3.500,12,25,16.500,4,lg(12,28,'#ffcf9b','#f0ab70'));R(2.500,11,27,5,2.500,'#f6bd86');heart(16,22.500,1,'#ff8fab')},
 ui_settings:({c,C,lg,P})=>{const p=new Path2D();const n=7;for(let i=0;i<=n*24;i++){const a=i/(n*24)*Math.PI*2,q=Math.cos(a*n),r=11.700+2.300*Math.tanh(q*2.600)/Math.tanh(2.600);const x=16+Math.cos(a)*r,y=16+Math.sin(a)*r;i?p.lineTo(x,y):p.moveTo(x,y)}p.closePath();c.fillStyle=lg(2,30,'#d5cdf0','#b3a8dc');c.fill(p);c.strokeStyle='#7d6a94';c.lineWidth=1.700;c.stroke(p);C(16,16,4.700,'#fffaf2','#7d6a94',1.700)},
 ui_workload:({P,R,lg,G})=>{P('M9.500 24V9.500Q9.500 4 16 4T24 9.500V24Z',lg(4,24,'#ffcf9b','#f7b071'));P('M9.500 19Q4.500 18.500 4.500 14.500Q5 11 8.500 12.500L11 15.500',lg(4,24,'#ffcf9b','#f7b071'));P('M10.200 15V21','none','#f9bd84',2.400);R(8,22.500,17.500,6,3,'#ff9fb8');G(13.500,8.500,1.200,2.400,.3)},
 ui_workload_light:({P,R,lg,G})=>{P('M23 13Q30 11.500 29 17.500Q28 22.500 21.500 22',null,L,4);P('M23 13Q30 11.500 29 17.500Q28 22.500 21.500 22','none','#a9dcd3',1.900);P('M4 11H24V16Q24 25.500 14 25.500T4 16Z',lg(11,25,'#c2ebe4','#94d4c9'));R(5,25,18,3.400,1.700,'#f6c487');P('M10.500 8Q8.500 6 10.500 4M16.500 8Q14.500 6 16.500 4','none','#c9b3bb',1.500);G(8,16,1,2.400,.1)},
 tree_list:({R,P})=>{R(6,3.500,20,25,3,'#fffaf2');P('M6 25Q9 23 11 26T16 26T21 26T26 25V26Q26 29 23 29H9Q6 29 6 26Z','#ffe3ea');R(11,1.800,10,4.400,2,'#ffb9c9');for(const[y,f]of[[10,'#ff9fb8'],[15,'#a5e0a0'],[20,'#a9c4f5']]){R(9,y-1.800,3.600,3.600,1.200,f,null);P(`M15 ${y}H22.500`,'none','#b99a9f',1.700)}},
 tree_jar:({R,P,C,lg,G})=>{P('M7 11H25Q28 14 28 19V24Q28 29 23 29H9Q4 29 4 24V19Q4 14 7 11Z',lg(11,29,'#eaf6fd','#cbe5f6'));C(11,24,4,'#f0be82');C(19.500,24.500,4.200,'#e6ab6b');C(15,18.600,4,'#f4c98f');for(const[x,y]of[[10,23],[12.400,25],[14,17.600],[16.400,19.400],[18.600,23.500],[21,25.400]])C(x,y,.800,'#8a5a44',null);R(5.500,6,21,5.400,2.400,'#ff9fb8');C(16,4.400,2.200,'#ffd76a');G(8,17,1,3,.100)},
};
const CHARMS = ['long_lease', 'quick_tidy', 'small_tray', 'narrow_counter', 'deep_clean', 'bottom_pile', 'look_alikes', 'bargain_hunter', 'cozy_blanket', 'second_wind'];

const HD = 8;
const draw = (id, px) => {
  const cv = createCanvas(px, px);
  const c = cv.getContext('2d');
  c.scale(px / 32, px / 32);
  I[id](kit(c));
  return cv;
};
const art = join(__dirname, '../public/art');
const manifest = JSON.parse(readFileSync(join(art, 'manifest.json'), 'utf8'));
for (const id of Object.keys(I)) {
  // Look-alikes keeps the art side's spelling.
  const out = CHARMS.includes(id) ? `trinket_${id === 'look_alikes' ? 'lookalikes' : id}` : id;
  const px = draw(id, 32).getContext('2d').getImageData(0, 0, 32, 32).data;
  let box = [32, 32, 0, 0];
  for (let i = 0; i < 1024; i++) if (px[i * 4 + 3] > 24) box = [Math.min(box[0], i % 32), Math.min(box[1], i >> 5), Math.max(box[2], i % 32), Math.max(box[3], i >> 5)];
  const file = `ui/${out}.png`;
  const fileHD = `ui/${out}@${HD}x.png`;
  writeFileSync(join(art, file), draw(id, 32).toBuffer('image/png'));
  writeFileSync(join(art, fileHD), draw(id, 32 * HD).toBuffer('image/png'));
  const was = manifest.ui[out] ?? {};
  manifest.ui[out] = { file, fileHD, hdScale: HD, name: was.name ?? out, w: 32, h: 32, anchor: [16, 16], bbox: box, ...(was.group ? { group: was.group } : {}), ...(was.heat !== undefined ? { heat: was.heat } : {}), local: true };
}
writeFileSync(join(art, 'manifest.json'), JSON.stringify(manifest));
