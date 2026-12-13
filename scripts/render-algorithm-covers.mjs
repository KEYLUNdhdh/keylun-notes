// node scripts/render-algorithm-covers.mjs
// All four illustrations share a 1000px central crop on a 1600px wide canvas.
import { mkdir } from 'node:fs/promises';
import { fileURLToPath } from 'node:url';
import sharp from 'sharp';

const dir = new URL('../public/assets/posts/covers/', import.meta.url);
await mkdir(dir, {recursive: true});
const repeat = (n, fn) => Array.from({length:n}, (_,i)=>fn(i)).join('');
const dot = (x,y,r,c) => `<circle cx="${x}" cy="${y}" r="${r}" fill="${c}"/>`;
const rect = (x,y,w,h,r,c) => `<rect x="${x}" y="${y}" width="${w}" height="${h}" rx="${r}" fill="${c}"/>`;
const path = (d,c) => `<path d="${d}" fill="${c}"/>`;
const line = (d,c,w,dash='none') => `<path d="${d}" fill="none" stroke="${c}" stroke-width="${w}" stroke-dasharray="${dash}"/>`;
const group = (transform,body) => `<g transform="${transform}">${body}</g>`;
const star = (x,y,r,c) => group(`translate(${x} ${y}) scale(${r})`,path('M0 -1 Q.08 -.1 .86 0 Q.08 .1 0 1 Q-.08 .1 -.86 0 Q-.08 -.1 0 -1',c));
const grad = (name,palette,radial=false) => {
  const tag = radial?'radialGradient':'linearGradient';
  return `<${tag} id="${name}" ${radial?'':'x2="0" y2="1"'}>${palette.map((c,i)=>`<stop offset="${i/(palette.length-1)}" stop-color="${c}"/>`).join('')}</${tag}>`;
};
const light = body => `<g filter="url(#blur)">${body}</g>${body}`;
let seed=135;
const random=()=> (seed=seed*16807%2147483647)/2147483647;
async function render(name,defs,body) {
  const svg = `<svg xmlns="http://www.w3.org/2000/svg" width="1600" height="1000" viewBox="-300 0 1600 1000" stroke-linejoin="round" stroke-linecap="round">
    <defs><filter id="blur" x="-100%" y="-100%" width="300%" height="300%"><feGaussianBlur stdDeviation="13"/></filter>${defs}</defs>
    ${rect(-300,0,1600,1000,0,'url(#bg)')}${body}</svg>`;
  await sharp(Buffer.from(svg)).webp({quality:94}).toFile(fileURLToPath(new URL(name+'.webp',dir)));
}

// A pocket-sized programming workstation.
function terminal(){
  const ink='#411c36', cream='#fff0c0', mint='#76ffe0';
  return dot(500,460,407,'#ffab76')+
    repeat(16,i=>rect(-300,526+i*31,1600,5+i,0,'#b53050'))+
    repeat(17,i=>line(`M500 490L${i*240-1420} 1030`,'#ff7b72',3))+
    [110,885,-86,1090].map((x,i)=>star(x,310+i%2*180,46,cream)+star(x+45,245+i%2*180,18,cream)).join('')+
    `<ellipse cx="505" cy="848" rx="396" ry="49" fill="#822442"/>`+
    line('M753 608C945 593 914 765 795 754',ink,22)+
    rect(210,148,593,571,61,ink)+rect(223,162,566,536,51,'#bd5958')+
    rect(223,162,535,516,45,'#ffbf85')+rect(223,162,535,490,45,cream)+
    rect(257,200,468,350,52,ink)+rect(269,212,444,326,44,'url(#screen)')+
    repeat(24,i=>rect(281,231+12*i,420,3,2,'#28314a'))+
    light(line('M399 313L333 372 399 431M586 313L652 372 586 431',mint,25)+line('M526 288L461 455','#ff927b',24))+
    line('M296 273Q296 239 332 239H386','#527486',10)+
    rect(279,581,88,33,12,ink)+dot(302,597,10,mint)+dot(340,597,10,'#ff7758')+
    repeat(9,i=>rect(515+i*22,576,11,45,5,ink))+
    path('M219 700H778L853 795V847H145V795Z',ink)+
    path('M224 710H773L840 798V833H158V798Z','#f88970')+
    path('M224 710H773L840 798H158Z',cream)+
    repeat(3,r=>repeat(12,i=>rect(225-r*16+i*(46+3*r),720+25*r,38+3*r,17,5,i===11?'#ff5d50':ink)));
}

// The missing tile in {0,1,2,4} is drawn above its empty slot.
function mex(){
  const ink='#51263a', white='#fff6d4';
  const digits=['M-25 -20a25 25 0 0 1 50 0v40a25 25 0 0 1 -50 0Z','M-20 -26L3 -45V45M-20 45H25','M-26 -23Q-23 -53 8 -44Q40 -33 16 -3L-27 44H29','M-25 -43H23L-7 -5C37 -12 38 46 0 46Q-17 46 -27 32','M13 44V-45L-32 14H33'];
  function tile(i,x,y,angle,fill,face){
    return group(`translate(${x} ${y}) rotate(${angle})`,
      rect(-74,-81,148,185,28,ink)+rect(-68,-75,136,171,22,fill)+
      rect(-68,-75,136,149,22,face)+line(digits[i],i===3?white:ink,17));
  }
  return repeat(30,i=>group(`rotate(${i*12} 581 530)`,path('M581 530L500 -620H641Z','#ffdb66')))+
    repeat(60,()=>group(`translate(${random()*1600-300} ${random()*1000}) rotate(${random()*180})`,rect(0,0,11,26,3,['#ff8041','#fff0a4','#f7a32e'][Math.floor(random()*3)])))+
    group('rotate(-6 500 525)',
      rect(93,484,814,254,55,ink)+rect(104,494,792,213,42,'#a74b31')+
      repeat(5,i=>i===3?`<rect x="599" y="520" width="127" height="162" rx="23" fill="#682c33" stroke="#ffec9e" stroke-width="6" stroke-dasharray="10 15"/>`:
        tile(i,176+162*i,589,0,'#f09941',white))+
      line('M662 455V588M628 557L662 592 696 557','#fff8c0',14)+
      tile(3,662,313,11,'#bc3642','#ff5346')+
      line('M538 256l-37 -23M575 183l-12 -30M782 239l33 -22',ink,13))+
    group('translate(305 328) rotate(-18)',rect(-91,-80,182,186,38,ink)+rect(-83,-72,166,170,32,'#31828c')+rect(-83,-82,166,151,32,'#54e2d0')+
      [[0,-7],[-44,-47],[44,-47],[-44,33],[44,33]].map(([x,y])=>dot(x,y,15,ink)).join(''))+
    star(144,370,36,white)+star(493,798,47,white)+star(846,762,30,white);
}

// Three branches meet at the only square vertex in a moonlit forest.
function forest(){
  const gold='#ffd575';
  const pine=(x,y,h,c)=>group(`translate(${x} ${y}) scale(${h/100})`,path('M0 -100L-14 -62H-8L-22 -36H-13L-29 -6H-3V0H3V-6H29L13 -36H22L8 -62H14Z',c));
  const layer=(base,h,c)=> repeat(47,i=>{
    const x=i*36-330, y=base-125*Math.sin((x-500)/440)**2;
    return pine(x,y,h*(.42+random()*.7),c)+rect(x-22,y-20,48,1000,0,c);
  });
  const branches=['M500 506Q467 402 336 360Q257 331 228 233','M500 506Q534 413 657 364Q755 325 779 233','M500 506Q575 604 501 703Q476 743 500 819'];
  return repeat(150,()=>dot(random()*1600-300,random()*470,random()*2+.8,'#b6ffe2'))+
    dot(497,276,125,'#90e9aa')+dot(497,276,109,'#fff5ba')+
    path('M-300 378L13 279 240 438 455 306 558 406 665 324 780 411 988 282 1300 433V1000H-300Z','#58b286')+
    path('M-300 442L100 345 363 523 585 407 672 476 890 382 1300 548V1000H-300Z','#237e67')+
    layer(705,237,'#176254')+layer(853,344,'#0a473e')+layer(1030,449,'#052f31')+
    repeat(90,()=>dot(random()*1600-300,500+random()*500,random()*3+1,'#9fc873'))+
    line('M336 360Q283 401 152 394M336 360L362 268M657 364Q735 440 852 426M657 364L638 274M501 703L326 658M501 703L700 718','#78caaa',8)+
    [[152,394],[362,268],[852,426],[638,274],[326,658],[700,718]].map(([x,y])=>dot(x,y,18,'#acf5c4')).join('')+
    light(branches.map(d=>line(d,gold,15)).join(''))+
    [[228,233],[779,233],[500,819],[336,360],[657,364],[501,703]].map(([x,y],i)=>dot(x,y,i<3?46:26,'#145540')+dot(x,y,i<3?37:19,'#ffdd80')+dot(x-4,y-5,i<3?20:10,'#fffade')).join('')+
    group('rotate(45 500 506)',rect(432,438,136,136,19,'#08483e')+rect(443,449,114,114,12,gold)+rect(456,462,88,88,6,'#14584a'))+
    star(500,506,51,'#fff6b3');
}

// K3,3 minus one perfect matching is a six-cycle. Dashed diameters are the missing edges.
function biplex(){
  const xy=i=>[500+306*Math.cos(i*Math.PI/3),500+306*Math.sin(i*Math.PI/3)];
  const cyan='#7ff6ff', rose='#ffa6d5';
  return repeat(440,()=>dot(random()*1600-300,random()*1000,random()*2.3+.3,'#99caff'))+
    repeat(8,i=>`<circle cx="500" cy="500" r="${150+i*76}" fill="none" stroke="#5385ff" stroke-width="2" opacity=".46"/>`)+
    repeat(72,i=>group(`rotate(${i*5} 500 500)`,line('M500 100V'+(i%6===0?129:111),'#6cafff',i%6===0?5:2)))+
    repeat(3,i=>line(`M${xy(i)}L${xy(i+3)}`,'#83a6ff',6,'10 19'))+
    light(repeat(6,i=>line(`M${xy(i)}L${xy(i+1)}`,'#a8edff',10)))+
    repeat(6,i=>{
      const [x,y]=xy(i),color=i%2?rose:cyan;
      return dot(x,y,72,'#172767')+dot(x,y,65,color)+dot(x,y,59,'#101d62')+
        light(dot(x,y,43,i%2?'url(#pink)':'url(#blue)'))+dot(x-13,y-15,10,'white');
    })+star(500,500,43,'#ffffff')+
    [[117,227],[890,720],[-60,450],[1020,324],[245,860]].map(([x,y])=>star(x,y,31,cyan)).join('');
}
await render('algorithm-kit',grad('bg',['#ff7261','#f64755','#852449'])+grad('screen',['#392644','#101a32']),terminal());
await render('mex',grad('bg',['#ffef9a','#ffc02b','#ff9325']),mex());
await render('fair-square',grad('bg',['#063e42','#54c691','#124738']),forest());
await render('biplex',grad('bg',['#275cde','#1738b2','#070f44'],true)+grad('pink',['#fff5fc','#ff84cf','#d934ae'])+grad('blue',['#f3ffff','#3af0ff','#3391ff']),biplex());
