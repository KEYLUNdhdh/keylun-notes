/* Run with node scripts/render-research-covers.mjs. The center square is the desktop crop. */
import { fileURLToPath } from 'node:url';
import sharp from 'sharp';
import { mkdir } from 'node:fs/promises';

const out = new URL('../public/assets/posts/covers/', import.meta.url);
await mkdir(out, { recursive: true });
const gradient = (id, colors, radial = false) => {
  const tag = radial ? 'radialGradient' : 'linearGradient';
  return `<${tag} id="${id}" ${radial ? '' : 'x2="0.35" y2="1"'}>${
    colors.split(' ').map((c,i,a)=>`<stop offset="${i/(a.length-1)}" stop-color="#${c}"/>`).join('')
  }</${tag}>`;
};
const dot = (x,y,r,c) => `<circle cx="${x}" cy="${y}" r="${r}" fill="${c}"/>`;
const box = (x,y,w,h,r,c) => `<rect x="${x}" y="${y}" width="${w}" height="${h}" rx="${r}" fill="${c}"/>`;
const line = (d,c,w) => `<path d="${d}" stroke="${c}" stroke-width="${w}" fill="none"/>`;
const star = (x,y,s,c) => `<path transform="translate(${x} ${y}) scale(${s})" fill="${c}" d="M0 -1 Q.09 -.08 .83 0 Q.09 .08 0 1 Q-.09 .08 -.83 0 Q-.09 -.08 0 -1"/>`;
const seq = (n,fn) => Array.from({length:n},(_,i)=>fn(i)).join('');
const glow = body => `<g filter="url(#blur)">${body}</g>${body}`;
const tilt = 'rotate(-20 500 500)';
function scene(cold, body){
  let seed=97;
  const rand=()=> (seed=seed*16807%2147483647)/2147483647;
  const accent=cold?'#64ffed':'#a799ff';
  return `<svg xmlns="http://www.w3.org/2000/svg" width="1600" height="1000" viewBox="-300 0 1600 1000" stroke-linecap="round" stroke-linejoin="round">
  <defs>
  ${gradient('space',cold?'0d8289 085163 051733':'564494 282764 0e1139',true)}
  ${gradient('shell','ffffff e3ffff 88b9d4')}
  ${gradient('edge','429dbc 164574 0a2546')}
  ${gradient('face','195274 0e263d 051029')}
  ${gradient('gold','fff6a1 ffc242 ff7143')}
  ${gradient('aqua','cbfff6 3dffdf 00a7ca')}
  ${gradient('purple','ffdaff c794ff 8862fe')}
  <filter id="blur" x="-100%" y="-100%" width="300%" height="300%"><feGaussianBlur stdDeviation="14"/></filter>
  </defs>
  ${box(-300,0,1600,1000,0,'url(#space)')}
  <g opacity=".5">${seq(330,()=>dot(rand()*1600-300,rand()*1000,rand()*2.6+.5,'#d6ffff'))}</g>
  <g transform="${tilt}" fill="none" stroke="${accent}" opacity=".35">
  ${seq(4,i=>`<ellipse cx="500" cy="500" rx="${484+i*99}" ry="${186+i*62}" stroke-width="2" stroke-dasharray="${i%2?'4 13':'none'}"/>`)}
  </g>
  ${[[165,256,45],[793,157,28],[901,414,36],[134,712,21],[278,843,29],[827,796,42],[-93,464,53],[1111,610,52]].map(([x,y,s],i)=>star(x,y,s,i%2?accent:'#fff3bf')).join('')}
  ${body}
  </svg>`;
}
const robot = `
<g transform="rotate(-8 474 477)">
${line('M472 284V167','#a8ebff',17)}
${glow(dot(472,160,33,'url(#gold)'))}
${dot(463,149,9,'white')}
${box(146,378,655,155,62,'url(#edge)')}
${box(160,384,622,123,47,'url(#aqua)')}
${box(202,243,546,414,170,'url(#edge)')}
${box(202,232,546,391,163,'url(#shell)')}
${box(247,285,456,283,122,'#488fac')}
${box(247,295,456,279,122,'url(#face)')}
${line('M291 388Q309 326 392 326H502','#51829f',8)}
${[376,568].map(x=>glow(box(x-21,380,42,83,21,'url(#aqua)'))).join('')}
${line('M439 479Q471 514 505 479','#9cfff6',13)}
${[313,606].map(x=>seq(3,i=>line(`M${x+i*13} 476l-6 13`,'#ff9586',7))).join('')}
</g>
<g transform="rotate(8 547 693)">
${box(257,580,470,259,44,'#123355')}
${box(257,560,470,259,44,'url(#shell)')}
${box(257,560,470,79,32,'url(#gold)')}
${box(257,603,470,32,0,'#ff9852')}
${[327,643].map(x=>box(x,536,27,63,13,'#194969')+box(x,536,18,53,9,'#8ad5ea')).join('')}
${seq(8,i=>box(319+74*(i%4),663+65*Math.floor(i/4),46,39,10,i===2?'#ff8055':'#66a7bf'))}
${box(207,610,104,145,51,'url(#edge)')}
${box(201,601,98,134,48,'url(#shell)')}
${line('M217 671H250M216 701H241','#89bdce',7)}
</g>
${dot(725,722,128,'#102d4a')}${dot(725,711,116,'url(#aqua)')}
${line('M670 710l37 38 73-81','#043a51',27)}
`;
function lattice(){
  const cells=[];
  for(let i=-1;i<=1;i++)for(let j=-1;j<=1;j++)for(let k=-1;k<=1;k++){
    const x=500+112*(i-j), y=500+58*(i+j)-130*k;
    const hot=(i===1 && j===0 && k>=0)||(i===0 && j===0 && k===1)||(i===0 && j===1 && k===1)||(i===1 && j===1 && k===0);
    const top=hot?'url(#gold)':k===1?'url(#aqua)':'url(#purple)';
    const left=hot?'#ff9348':j===1?'#6755cc':'#5041a8';
    const right=hot?'#ed4c44':'#2543a2';
    const shape=`<g transform="translate(${x} ${y})" stroke="${hot?'#fff2a0':'#9ddeff'}" stroke-width="3">
    <path d="M-94 -55L0 -104 94 -55 0 -6Z" fill="${top}"/>
    <path d="M-94 -55L0 -6V104L-94 55Z" fill="${left}"/>
    <path d="M94 -55L0 -6V104L94 55Z" fill="${right}"/>
    ${line('M-91 -55L0 -8 91 -55M0 -8V99',hot?'#ffffcc':'#d7f7ff',4)}
    ${hot?dot(47,27,13,'#fffad2'):''}</g>`;
    cells.push({depth:i+j+k,shape:hot?glow(shape):shape});
  }
  return cells.sort((a,b)=>a.depth-b.depth).map(c=>c.shape).join('')+
    `<g transform="${tilt}">${line('M16 500 A484 186 0 0 0 984 500','#ffdc98',4)}
    ${glow(dot(772,654,22,'url(#gold)'))}${dot(113,612,10,'#fff')}${dot(919,593,12,'#fff')}</g>`;
}
for(const [name,svg] of [['agent-calendar',scene(true,robot)],['funsearch',scene(false,lattice())]]){
  await sharp(Buffer.from(svg)).webp({quality:94}).toFile(fileURLToPath(new URL(name+'.webp',out)));
}
