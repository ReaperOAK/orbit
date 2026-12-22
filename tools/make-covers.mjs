// Renders the three Playgama cover images (and store screenshots) with headless Edge: node tools/make-covers.mjs
import { chromium } from 'playwright-core';
import { mkdirSync, writeFileSync } from 'node:fs';

const OUT = 'covers'; mkdirSync(OUT, { recursive: true });
const SIZES = { square: [800, 800], portrait: [1080, 1920], landscape: [1920, 1080] };

// Same look as the game: star at the centre, orbit ring, comet orb, amber rocks.
const PAGE = `<!DOCTYPE html><body style="margin:0;background:#07050f"><canvas id=c></canvas><script>
function rng(a){return()=>{a|=0;a=a+0x6D2B79F5|0;let t=Math.imul(a^a>>>15,1|a);t=t+Math.imul(t^t>>>7,61|t)^t;return((t^t>>>14)>>>0)/4294967296}}
window.draw=(w,h)=>{
  const c=document.getElementById('c');c.width=w;c.height=h;const x=c.getContext('2d');const u=Math.min(w,h)/800*(w>h?0.95:1);
  const g=x.createRadialGradient(w/2,h/2,10,w/2,h/2,Math.max(w,h)*0.75);g.addColorStop(0,'#2a1640');g.addColorStop(0.55,'#120b24');g.addColorStop(1,'#07050f');x.fillStyle=g;x.fillRect(0,0,w,h);
  const r=rng(11);for(let i=0;i<260;i++){const z=0.3+r()*0.7;x.globalAlpha=z;x.fillStyle=z>0.8?'#ffe9c4':'#cfe3ff';const s=(1+z*2.2)*u;x.fillRect(r()*w,r()*h,s,s)}x.globalAlpha=1;
  const cx=w>h?w*0.66:w/2, cy=w>h?h/2:(w===h?h*0.38:h*0.42), R=(w===h?215:260)*u;
  const sun=x.createRadialGradient(cx,cy,4,cx,cy,150*u);sun.addColorStop(0,'#fff3d6');sun.addColorStop(0.35,'#ffb85c');sun.addColorStop(1,'rgba(255,120,60,0)');x.fillStyle=sun;x.beginPath();x.arc(cx,cy,150*u,0,7);x.fill();
  x.lineWidth=4*u;x.strokeStyle='rgba(255,255,255,.28)';x.beginPath();x.arc(cx,cy,R,0,7);x.stroke();
  x.strokeStyle='rgba(255,196,107,.6)';x.lineWidth=8*u;x.setLineDash([4*u,34*u]);x.beginPath();x.arc(cx,cy,R+22*u,0,7);x.stroke();x.setLineDash([]);
  // comet trail + orb
  const a0=-0.6;for(let i=0;i<40;i++){const a=a0-i*0.022,px=cx+R*Math.cos(a),py=cy+R*Math.sin(a);x.fillStyle='rgba(111,216,255,'+(0.5*(1-i/40))+')';x.beginPath();x.arc(px,py,(20-i*0.4)*u,0,7);x.fill()}
  const ox=cx+R*Math.cos(a0),oy=cy+R*Math.sin(a0);const hg=x.createRadialGradient(ox,oy,2,ox,oy,52*u);hg.addColorStop(0,'rgba(111,216,255,.6)');hg.addColorStop(1,'rgba(111,216,255,0)');x.fillStyle=hg;x.beginPath();x.arc(ox,oy,52*u,0,7);x.fill();x.fillStyle='#f4fbff';x.beginPath();x.arc(ox,oy,21*u,0,7);x.fill();
  // rocks
  const rock=(px,py,s,rot,seed)=>{const q=rng(seed);x.save();x.translate(px,py);x.rotate(rot);const n=9,pts=[];for(let i=0;i<n;i++){const k=0.78+q()*0.4,a=i/n*6.2832;pts.push([Math.cos(a)*s*k,Math.sin(a)*s*k])}
    const gg=x.createRadialGradient(-s*0.4,-s*0.4,2,0,0,s*1.4);gg.addColorStop(0,'#ffb06a');gg.addColorStop(1,'#a8452c');x.fillStyle=gg;x.strokeStyle='#ffd9a8';x.lineWidth=2*u;x.beginPath();pts.forEach((p,i)=>i?x.lineTo(p[0],p[1]):x.moveTo(p[0],p[1]));x.closePath();x.fill();x.stroke();
    x.fillStyle='rgba(80,20,10,.45)';x.beginPath();x.arc(-s*0.3,-s*0.2,s*0.26,0,7);x.fill();x.beginPath();x.arc(s*0.35,s*0.25,s*0.18,0,7);x.fill();x.restore()};
  rock(cx+R*0.95*Math.cos(1.1),cy+R*0.95*Math.sin(1.1),46*u,0.4,3);rock(cx+R*1.55*Math.cos(2.5),cy+R*1.55*Math.sin(2.5),38*u,1.2,7);rock(cx+R*1.35*Math.cos(-2.2),cy+R*1.35*Math.sin(-2.2),52*u,2.1,9);rock(cx+R*1.9*Math.cos(0.2),cy+R*1.9*Math.sin(0.2),34*u,0.9,13);
  // title
  x.textAlign='center';const tg=x.createLinearGradient(0,0,w,0);tg.addColorStop(0.2,'#ffc46b');tg.addColorStop(0.55,'#ff8f4d');tg.addColorStop(0.9,'#6fd8ff');
  const tx=w>h?w*0.22:w/2, ty=w>h?h*0.5:(w===h?h*0.9:h*0.82), fs=(w>h?150:w===h?130:150)*(w>h?1:Math.min(1,w/1080+0.2));
  x.font='200 '+fs+'px system-ui, Segoe UI, sans-serif';x.letterSpacing=(fs*0.25)+'px';x.fillStyle=tg;x.fillText('Orbit',tx+fs*0.12,ty);
  x.letterSpacing=(fs*0.06)+'px';x.font='400 '+(fs*0.16)+'px system-ui, Segoe UI, sans-serif';x.fillStyle='#d9cfe8';x.fillText('ONE TAP. ONE DAILY COURSE.',tx,ty+fs*0.32);
}</script></body>`;

const b = await chromium.launch({ channel: 'msedge', headless: true });
try {
  const page = await b.newPage();
  await page.setContent(PAGE);
  for (const [name, [w, h]] of Object.entries(SIZES)) {
    await page.setViewportSize({ width: w, height: h });
    await page.evaluate(([W, H]) => window.draw(W, H), [w, h]);
    await page.locator('#c').screenshot({ path: `${OUT}/cover-${name}.png` });
    console.log(name, w, h);
  }
} finally { await b.close(); }
