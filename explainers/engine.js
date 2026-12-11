const R=window.REEL, S=R.scenes;
const $=(s,r=document)=>[...r.querySelectorAll(s)];
document.body.className=new URLSearchParams(location.search).get('theme')==='dark'?'dark':'light';
// resolve cues
function resolve(el,sc){const v=el.dataset.at; if(v===undefined) return null;
 if(v==='end') return sc.speechEnd+0.2;
 if(v[0]==='w'){const w=sc.words[+v.slice(1)]; return w?Math.max(0,w.s-0.08):0;} return +v;}
function resolveEnd(el,sc,key){const v=el.dataset[key]; if(v[0]==='w'){const w=sc.words[+v.slice(1)];return w?w.s:0;} return +v;}
const eo=p=>1-Math.pow(1-p,3), eb=p=>{const c=1.9;return 1+(c+1)*Math.pow(p-1,3)+c*Math.pow(p-1,2)};
const cl=x=>Math.max(0,Math.min(1,x));
// caption chunks
S.forEach(sc=>{ sc.chunks=[]; let cur=[]; sc.words.forEach((w,i)=>{cur.push(i); if(/[.,?!]$/.test(w.w)||cur.length>=4){sc.chunks.push(cur);cur=[];}}); if(cur.length)sc.chunks.push(cur); });
const sceneEls=S.map(s=>document.getElementById('s'+s.n));
const cap=document.getElementById('cap'), captx=document.getElementById('captx'), scl=document.getElementById('sc');
let lastCap='';
window.renderAt=function(T){
 let idx=S.findIndex(s=>T>=s.start&&T<s.start+s.dur); if(idx<0) idx=S.length-1;
 const sc=S[idx], t=T-sc.start;
 sceneEls.forEach((e,i)=>e.style.display=i===idx?'block':'none');
 scl.textContent=sc.n+'/'+S.length;
 const el0=sceneEls[idx];
 // scene entrance
 const ent=cl(t/0.14); el0.style.opacity=ent; el0.style.transform=`translateY(${(1-eo(ent))*36}px)`;
 $('[data-fx]',el0).forEach(el=>{
  const fx=el.dataset.fx; let at=resolve(el,sc); if(at===null)return; at+=+(el.dataset.delay||0); const dur=+(el.dataset.dur||.3);
  const p=cl((t-at)/dur); const rot=el.dataset.rot?`rotate(${el.dataset.rot}deg)`:'';
  if(fx==='pop'){ el.style.opacity=p>0?1:0; const s=p>0?.55+.45*eb(p):.55; el.style.transformOrigin=el.dataset.origin||'center center'; el.style.transform=`${rot} scale(${s})`; }
  else if(fx==='count'){ el.style.opacity=p>0?1:0; const rot2=el.dataset.rot?`rotate(${el.dataset.rot}deg)`:''; el.style.transform=rot2+` scale(${p>0?.6+.4*eb(Math.min(1,p*1.6)):.6})`; const c=el.classList.contains('cnt')?el:el.querySelector('.cnt'); c.textContent=Math.round((+el.dataset.from||0)+(+el.dataset.to-(+el.dataset.from||0))*eo(p))+(p>=1?el.dataset.suffix||'':''); }
  else if(fx==='out'){ el.style.opacity=1-eo(p); }
  else if(fx==='grow2'){ el.style.transformBox='fill-box'; el.style.transformOrigin='0% 50%'; el.style.transform=`scaleX(${eo(p)})`; el.style.opacity=p>0?1:0; }
  else if(fx==='fade'){ el.style.opacity=p; }
  else if(fx==='swipe'){ el.style.clipPath=`inset(0 ${(1-eo(p))*100}% 0 0)`; }
  else if(fx==='draw'){ el.setAttribute('pathLength','1'); el.style.strokeDasharray='1 1.01'; el.style.strokeDashoffset=String(1-eo(p)); el.style.opacity=p>0?1:0; }
  else if(fx==='grow'){ const b=el.getBBox(); el.style.transformBox='fill-box'; el.style.transformOrigin='50% 100%'; el.style.transform=`scaleY(${eo(p)})`; el.style.opacity=p>0?1:0; }
  else if(fx==='shrinkx'){ const e=resolveEnd(el,sc,'end'); const q=cl((t-at)/Math.max(.1,e-at)); const f=+el.dataset.from,to=+el.dataset.to; el.style.transformBox='fill-box'; el.style.transformOrigin='0% 50%'; el.style.transform=`scaleX(${f+(to-f)*q})`; el.style.opacity=t>=at-.3?1:0;
     if(el.dataset.coralAt){ el.setAttribute('fill', q>.6?'#e0533a':'#2a66d9'); } }
  else if(fx==='spin'){ const e=resolveEnd(el,sc,'end'); const q=cl((t-at)/Math.max(.1,e-at)); el.style.transformOrigin=`${el.dataset.cx}px ${el.dataset.cy}px`; el.style.transform=`rotate(${eo(q)*360*+el.dataset.turns}deg)`; el.style.opacity=1; }
  else if(fx==='scrollY'){ const sp=+el.dataset.speed, pe=+el.dataset.period; const d=t>at?((t-at)*sp)%pe:0; el.style.transform=`translateY(${-d}px)`; }
  else if(fx==='ripple'){ const cx=+el.dataset.cx, cy=+el.dataset.cy; const ph=t>at?(((t-at)%0.9)/0.9):0; const c=el.firstElementChild; c.setAttribute('cx',cx); c.setAttribute('cy',cy); c.setAttribute('r',20+ph*80); el.style.opacity=t>at?1-ph:0; }
  else if(fx==='drift'){ const pa=resolve({dataset:{at:el.dataset.popat}},sc); const pp=cl((t-pa)/.4); const q=cl((t-at)/(+el.dataset.fade)); el.style.opacity=pp>0?(1-q):0; el.style.transform=`translate(${q*+el.dataset.dx}px,${q*+el.dataset.dy}px) scale(${pp>0?.55+.45*eb(pp):.55})`; }
 });
 // captions
 let html='', show=false;
 if(t<sc.speechEnd+.1){ const ci=sc.chunks.findIndex(ch=>t<(sc.words[ch.at(-1)].e+.12)); const ch=sc.chunks[ci<0?sc.chunks.length-1:ci];
  if(t>=sc.words[0].s-.1 && ch){ show=true; html=ch.map(i=>{const w=sc.words[i];return `<span class="cw${t>=w.s-.03&&t<w.e+.05?' on':''}">${w.w}</span>`}).join(' '); } }
 cap.style.display=show?'flex':'none'; if(html!==lastCap){captx.innerHTML=html;lastCap=html;}
};
document.fonts.ready.then(()=>{window.READY=true; renderAt(0);});
