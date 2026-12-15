/* 주사위 칩 예측 — 학생·교사 화면 공통 계산과 그림 */
(function(){
const DC = {};
/* 단계별 나올 수 있는 결과 */
DC.outs = st => st===2 ? [1,2,3,4,5,6,7,8,9,10,11,12] : [1,2,3,4,5,6];   // 합 1은 일어나지 않는 사건 (확률 0) 이야기용
/* 이론 확률 (교사 화면의 '이론값' 표시에만 씀) */
DC.prob = (st,v) => st===2 ? (6-Math.abs(v-7))/36 : 1/6;
/* 판마다 굴리는 횟수 선택지 (칩 개수 = 굴리는 횟수) */
DC.nOpts = st => st===2 ? [1,6,36,72] : [1,6,30,60];
/* 굴리는 횟수가 60번보다 많으면 칩은 60개로 '비율'을 예상 (점수 = 일치도 %) */
/* 칩 개수 = 굴리는 횟수. 많이 굴릴 때는 한 번에 여러 개씩 놓음 (600번: 10개씩, 6000번: 50개씩) */
DC.chipsFor = n => n;
DC.isPct = n => false;
DC.step = n => { const want = n>600 ? 50 : n>60 ? 10 : 1; for(const s of [50,25,10,5,2,1]) if(s<=want && n%s===0) return s; return 1; };
DC.pscore = (chips,counts,n) => { const C=DC.chipsFor(n); if(C===n) return DC.score(chips,counts);
  const N=DC.sum(counts)||1; return Math.round(chips.reduce((s,c,i)=>s+Math.min((c||0)/C,(counts[i]||0)/N),0)*1000)/10; };
DC.unit = n => DC.isPct(n)?'%':'점';
DC.toPct = (a,tot) => a.map(x=>tot?Math.round(x/tot*1000)/10:0);
/* 칩 배열을 다른 개수로 비율 맞춰 늘리기 (모의실험용) */
DC.scaleChips = (c,n) => { const t=DC.sum(c); if(t===n) return c.slice(); const raw=c.map(x=>x/t*n), r=raw.map(Math.floor); let left=n-DC.sum(r);
  raw.map((x,i)=>[x-Math.floor(x),i]).sort((a,b)=>b[0]-a[0]).forEach(([,i])=>{ if(left>0){ r[i]++; left--; } }); return r; };
/* 반 전체 칩 예측: 다 굴리는 데 걸리는 시간(ms). 학생·교사 화면이 같은 값을 써야 막대가 같이 쌓임 */
DC.animDur = n => n<=6 ? n*220 : Math.min(5000, Math.max(1500, n*90));
/* 활동 이름 (수업·교사 화면·슬라이드 공통. README '활동 이름표'와 같게) */
DC.ACT = {chip:'활동 1 · 칩 예측', duel1:'활동 2 · 눈 대결', duel2:'활동 3 · 합 대결', sim:'모의실험', many:'많이 굴리기', table:'합 표', ask:'생각 모으기', peek:'학생 화면 보기'};
DC.duelName = st => st===2 ? '합 대결' : '눈 대결';
DC.duelAct = st => st===2 ? DC.ACT.duel2 : DC.ACT.duel1;
DC.stageName = st => st===2 ? '2단계 · 주사위 두 개의 합' : '1단계 · 주사위 한 개';

function rnd6(){
  try{ const a=new Uint32Array(1); crypto.getRandomValues(a); return a[0]%6+1; }
  catch(e){ return Math.floor(Math.random()*6)+1; }
}
/* 굴리기: 1단계는 "3516…" (한 글자 = 한 번), 2단계는 "3561…" (두 글자 = 한 번, 두 주사위) */
DC.roll = (st,n) => { const m=n*(st===2?2:1), out=new Array(m);
  try{ const a=new Uint32Array(Math.min(m,16384)); for(let i=0;i<m;i+=a.length){ crypto.getRandomValues(a); for(let j=0;j<a.length&&i+j<m;j++) out[i+j]=a[j]%6+1; } }
  catch(e){ for(let i=0;i<m;i++) out[i]=rnd6(); }
  return out.join(''); };
/* 굴린 결과 문자열 → [{a,b,v}] */
DC.decode = (st,s) => {
  const r=[]; s=String(s||'');
  if(st===2){ for(let i=0;i+1<s.length;i+=2){ const a=+s[i], b=+s[i+1]; r.push({a,b,v:a+b}); } }
  else for(let i=0;i<s.length;i++){ const a=+s[i]; r.push({a,v:a}); }
  return r;
};
/* 결과별 횟수 (outs 순서 배열) */
DC.counts = (st,list) => { const o=DC.outs(st), c=o.map(()=>0); for(const x of list){ const i=o.indexOf(x.v); if(i>=0) c[i]++; } return c; };
/* 점수 = 칩과 실제 횟수가 겹친 만큼 */
DC.score = (chips,counts) => chips.reduce((s,c,i)=>s+Math.min(c||0,counts[i]||0),0);
DC.sum = a => (a||[]).reduce((s,x)=>s+(+x||0),0);
/* 칩 배열 검사: 길이·자연수·합 */
DC.validChips = (st,n,c) => Array.isArray(c) && c.length===DC.outs(st).length && c.every(x=>Number.isInteger(x)&&x>=0&&x<=n) && DC.sum(c)===n;

/* 순위 (같은 점수 같은 등수) : {key:score} → {key:rank} */
DC.ranks = sc => { const ks=Object.keys(sc).sort((a,b)=>sc[b]-sc[a]); const rk={}; ks.forEach((k,i)=>{ rk[k]= i>0&&sc[k]===sc[ks[i-1]] ? rk[ks[i-1]] : i+1; }); return rk; };

/* 비교용 전략 (교사 모의실험) */
DC.presets = (st,n) => {
  const o=DC.outs(st), L=o.length;
  const spread = (w) => { const t=DC.sum(w); const raw=w.map(x=>x/t*n), c=raw.map(Math.floor); let left=n-DC.sum(c);
    const order=raw.map((x,i)=>[x-Math.floor(x),i]).sort((a,b)=>b[0]-a[0]); for(let k=0;left>0;k++,left--) c[order[k%L][1]]++; return c; };
  const one = i => o.map((_,j)=>j===i?n:0);
  if(st===2) return [
    {id:'even', name:'모두 고르게', c:spread(o.map(()=>1))},
    {id:'mid', name:'7 근처에 많이', c:spread(o.map(v=>6-Math.abs(v-7)))},
    {id:'only7', name:'7에 몽땅', c:one(o.indexOf(7))},
    {id:'ends', name:'양 끝(2·12)에 많이', c:spread(o.map(v=>v<2?0:1+Math.abs(v-7)))},
  ];
  return [
    {id:'even', name:'모두 고르게', c:spread(o.map(()=>1))},
    {id:'only6', name:'6에 몽땅', c:one(5)},
    {id:'half', name:'5·6에 반반', c:o.map(v=>v===5?Math.floor(n/2):v===6?Math.ceil(n/2):0)},
    {id:'tilt', name:'큰 눈에 조금 더', c:spread([1,1,1,2,2,2])},
  ];
};
/* 모의실험: 여러 전략이 같은 판(같은 굴림)으로 games판 겨룸 → 평균 점수·1등 횟수 */
DC.simulate = (st,n,strats,games) => {
  const res=strats.map(()=>({tot:0,win:0}));
  for(let g=0;g<games;g++){
    const cnt=DC.counts(st,DC.decode(st,DC.roll(st,n)));
    const sc=strats.map(s=>DC.score(s.c,cnt)), best=Math.max(...sc), nb=sc.filter(x=>x===best).length;
    sc.forEach((x,i)=>{ res[i].tot+=x; if(x===best) res[i].win+=1/nb; });
  }
  return res.map(r=>({avg:r.tot/games, win:r.win}));
};

/* ---------- 그림 ---------- */
const PIPS={1:[[50,50]],2:[[27,27],[73,73]],3:[[27,27],[50,50],[73,73]],4:[[27,27],[73,27],[27,73],[73,73]],5:[[27,27],[73,27],[50,50],[27,73],[73,73]],6:[[27,25],[73,25],[27,50],[73,50],[27,75],[73,75]]};
DC.dieSVG = (v,size,cls) => `<svg class="die ${cls||''}" width="${size}" height="${size}" viewBox="0 0 100 100" aria-label="주사위 ${v}"><rect x="4" y="4" width="92" height="92" rx="18" fill="#fff" stroke="#1d2433" stroke-width="6"/>${(PIPS[v]||[]).map(([x,y])=>`<circle cx="${x}" cy="${y}" r="9.5" fill="${v===1?'#cf3f54':'#1d2433'}"/>`).join('')}</svg>`;

/* 굴린 주사위 전체 (순서대로) */
DC.allDiceHTML = (st,list) => `${list.length>120?`<div style="color:#4f4f55;font-size:14px">${list.length}번 중 처음 120번만 보여요</div>`:''}<div class="alld s${st}">${list.slice(0,120).map((x,i)=>`<span class="ad" title="${i+1}번째">${st===2?DC.dieSVG(x.a,26)+DC.dieSVG(x.b,26)+`<i>${x.v}</i>`:DC.dieSVG(x.a,30)}</span>`).join('')}</div>`;
/* 막대 판: chips(내 칩, 없으면 null), counts(실제, 없으면 null), opt.max(눈금 최대), opt.theory(N: 이론값 점선), opt.edit(칩 놓기 가능) */
DC.boardHTML = (st,chips,counts,opt) => {
  opt=opt||{}; const o=DC.outs(st);
  const mx=Math.max(opt.max||1, ...(chips||[0]), ...(counts||[0]), opt.theory?Math.ceil(opt.theory*Math.max(...o.map(v=>DC.prob(st,v)))):0);
  const stp=opt.step||DC.step(DC.sum(chips||[0])||1);
  const pct=x=>(x/mx*100).toFixed(2)+'%';
  return `<div class="board ${opt.edit?'edit':''} s${st}" data-max="${mx}" data-step="${stp}">${o.map((v,i)=>{
    const c=chips?chips[i]||0:0, k=counts?counts[i]||0:0, ov=Math.min(c,k);
    const th=opt.theory?opt.theory*DC.prob(st,v):null;
    return `<div class="bcol" data-i="${i}">
      <div class="bnum">${counts?`<span class="k">${k}</span>`:''}${chips&&counts?'<span class="sl">/</span>':''}${chips?`<span class="c">${c}</span>`:''}</div>
      <div class="barea" data-i="${i}">
        ${counts?`<div class="act" style="height:${pct(k)}"></div>`:''}
        ${chips?`<div class="chp ${c?'':'zero'}" style="height:${pct(c)};background-size:100% ${(100/Math.max(c/stp,1)).toFixed(3)}%"></div>`:''}
        ${chips&&counts&&ov?`<div class="ovl" style="height:${pct(ov)}"></div>`:''}
        ${th!=null?`<div class="thy" style="bottom:${pct(th)}"></div>`:''}
      </div>
      <div class="blab">${v}</div>
      ${opt.edit?`<div class="bbtn"><button class="pl" data-i="${i}" data-d="1" aria-label="${v}에 칩 ${stp}개 더">＋${stp>1?stp:''}</button><button class="mi" data-i="${i}" data-d="-1" aria-label="${v}에서 칩 ${stp}개 빼기">－${stp>1?stp:''}</button>${stp>1?`<div class="fine"><button class="pl1" data-i="${i}" data-d="1" data-one="1" aria-label="${v}에 칩 1개 더">＋1</button><button class="mi1" data-i="${i}" data-d="-1" data-one="1" aria-label="${v}에서 칩 1개 빼기">－1</button></div>`:''}</div>`:''}
    </div>`; }).join('')}</div>`;
};
/* 판 공통 스타일 (한 번만 넣음) */
DC.css = `
.board{display:flex;gap:6px;align-items:flex-end;width:100%;user-select:none;-webkit-user-select:none}
.bcol{flex:1;display:flex;flex-direction:column;align-items:stretch;min-width:0}
.bnum{text-align:center;font-weight:900;font-size:17px;height:26px;white-space:nowrap}
.bnum .k{color:#2f5d9e}.bnum .c{color:#b8730a}.bnum .sl{color:#bbb;margin:0 2px;font-weight:400}
.barea{position:relative;height:var(--bh,260px);background:repeating-linear-gradient(to top,#f3efe6 0 1px,transparent 1px 100%);border-bottom:3px solid #1d2433;border-radius:6px 6px 0 0;touch-action:none}
.board.edit .barea{cursor:pointer;background-color:#fffdf8}
.act{position:absolute;left:6%;right:6%;bottom:0;background:#9fb9de;border-radius:5px 5px 0 0;transition:height .12s}
.chp{position:absolute;left:18%;right:18%;bottom:0;border:3px solid #d9930f;border-radius:6px 6px 2px 2px;background-image:linear-gradient(to top,rgba(217,147,15,.55) 0 calc(100% - 3px),#fff8e8 calc(100% - 3px));background-color:rgba(255,214,120,.35)}
.chp.zero{border:none}
.ovl{position:absolute;left:18%;right:18%;bottom:0;background:rgba(46,139,87,.75);border-radius:4px 4px 0 0}
.thy{position:absolute;left:0;right:0;border-top:3px dashed #cf3f54;height:0}
.blab{text-align:center;font-weight:900;font-size:22px;margin-top:4px;font-family:"Times New Roman",Times,serif}
.bbtn{display:flex;flex-direction:column;gap:5px;margin-top:6px}
.bbtn button{padding:8px 0;font-size:22px;line-height:1;border-radius:10px}
.bbtn .pl{background:#d9930f}.bbtn .mi{background:#fff;color:#1d2433;border:2px solid #ddd6c8}
.bbtn .fine{display:flex;gap:3px}.bbtn .fine button{flex:1;padding:9px 0;font-size:16px;border-radius:8px}
.bbtn .pl1{background:#f3c46b;color:#1d2433}.bbtn .mi1{background:#fff;color:#4f4f55;border:1px solid #ddd6c8}
.board.s2 .bnum{font-size:14px}.board.s2 .blab{font-size:18px}.board.s2 .bbtn button{font-size:19px;padding:7px 0}
.legend{display:flex;gap:14px;flex-wrap:wrap;font-size:14px;color:#4f4f55;margin-top:8px;align-items:center}
.legend i{display:inline-block;width:16px;height:14px;border-radius:3px;vertical-align:-2px;margin-right:4px}
.legend .lc{border:3px solid #d9930f;background:rgba(255,214,120,.6)}.legend .la{background:#9fb9de}.legend .lo{background:rgba(46,139,87,.75)}.legend .lt{border-top:3px dashed #cf3f54;height:0;width:18px;border-radius:0}
.die{display:inline-block;vertical-align:middle}
.alld{display:flex;flex-wrap:wrap;gap:6px;margin-top:6px}
.alld .ad{display:inline-flex;align-items:center;gap:2px}
.alld.s2 .ad{background:#f4f1ea;border-radius:8px;padding:2px 6px 2px 3px}
.alld i{font-style:normal;font-weight:900;font-family:"Times New Roman",serif;font-size:19px;margin-left:3px;min-width:20px}
`;
/* 칩 놓기: 막대를 누르거나 끌어서 높이 정하기, ＋/－ 버튼. setChips 가 화면을 다시 그려도 끌기가 이어지게 상태는 바깥에 둠 */
let DRAG=null;
DC.bindBoard = (root,getChips,setChips,n) => {
  const el=root.querySelector('.board'); if(!el) return;
  el.querySelectorAll('.bbtn button').forEach(b=>b.addEventListener('click',()=>{
    const c=getChips().slice(), i=+b.dataset.i, s=b.dataset.one?1:DC.step(n), d=+b.dataset.d*s;   // ＋1/－1 = 세밀 조정
    if(d>0 && DC.sum(c)>=n) return setChips(c,'full');
    c[i]=Math.max(0,Math.min(c[i]+d, n-(DC.sum(c)-c[i]))); setChips(c);
  }));
  el.querySelectorAll('.barea').forEach(a=>{
    a.addEventListener('pointerdown',e=>{ DRAG={root,getChips,setChips,n}; setAt(a,e.clientY); e.preventDefault(); });
  });
};
function setAt(area,y){
  if(!DRAG) return;
  const brd=area.closest('.board'), mx=+brd.dataset.max||DRAG.n;
  const r=area.getBoundingClientRect(), i=+area.dataset.i;
  const s=DC.step(DRAG.n); let want=Math.round((r.bottom-y)/r.height*mx/s)*s; want=Math.max(0,Math.min(mx,want));
  const c=DRAG.getChips().slice(); if(c[i]===want) return;
  const room=DRAG.n-(DC.sum(c)-c[i]);
  const full=want>room; c[i]=Math.min(want,Math.floor(room/s)*s); DRAG.setChips(c,full?'full':'');
}
addEventListener('pointermove',e=>{ if(!DRAG) return; const t=document.elementFromPoint(e.clientX,e.clientY); const a=t&&t.closest&&t.closest('.barea'); if(a&&DRAG.root.contains(a)) setAt(a,e.clientY); },{passive:true});
addEventListener('pointerup',()=>{ DRAG=null; }); addEventListener('pointercancel',()=>{ DRAG=null; });
/* 칩 놓기 판의 눈금: 기본은 칩의 절반, 그보다 많이 놓으면 늘어남 */
DC.editMax = (n,chips) => Math.max(Math.ceil(n/2), ...chips);
/* 칩만 바뀌었을 때 판을 다시 만들지 않고 고침 (끌기가 끊기지 않게). 눈금을 바꿔야 하면 false */
DC.patchBoard = (root,chips) => {
  const el=root.querySelector('.board'); if(!el) return false;
  const mx=+el.dataset.max, stp=+el.dataset.step||1; if(Math.max(...chips)>mx) return false;
  el.querySelectorAll('.bcol').forEach(col=>{ const i=+col.dataset.i, c=chips[i]||0, p=col.querySelector('.chp'), t=col.querySelector('.bnum .c');
    if(p){ p.style.height=(c/mx*100).toFixed(2)+'%'; p.style.backgroundSize='100% '+(100/Math.max(c/stp,1)).toFixed(3)+'%'; p.classList.toggle('zero',!c); }
    if(t) t.textContent=c; });
  return true;
};

/* ---------- 1:1 대결 ---------- */
DC.duelN = st => st===2 ? [33,22] : [12,18];        // 대결 한 판에 굴리는 횟수 = 동그라미 개수 (첫째가 기본)
DC.rows = (st,n) => st===2 ? 8 : Math.ceil(n*2/3);  // 표의 줄 수 (한 칸에 놓을 수 있는 최대 동그라미)
/* 컴퓨터 상대의 동그라미: 그 단계 전략 중 하나를 무작위로 (표 줄 수 안으로 맞춤) */
DC.botPlan = (st,n) => {
  const R=DC.rows(st,n), L=DC.outs(st).length;
  const kinds = st===2
    ? [{name:'모두 고르게',w:DC.outs(2).map(()=>1)},{name:'7 근처에 많이',w:DC.outs(2).map(v=>6-Math.abs(v-7))},{name:'아무렇게나',w:null},{name:'큰 수 좋아',w:DC.outs(2).map(v=>v>=8?3:1)}]
    : [{name:'모두 고르게',w:[1,1,1,1,1,1]},{name:'아무렇게나',w:null},{name:'6이 좋아',w:[1,1,1,1,1,4]},{name:'홀수 좋아',w:[3,1,3,1,3,1]}];
  const k=kinds[Math.floor(Math.random()*kinds.length)];
  const c=new Array(L).fill(0);
  if(!k.w){ for(let i=0;i<n;){ const j=Math.floor(Math.random()*L); if(c[j]<R){ c[j]++; i++; } } return {name:k.name,c}; }
  const t=k.w.reduce((a,b)=>a+b), raw=k.w.map(x=>x/t*n);
  raw.forEach((x,i)=>c[i]=Math.min(R,Math.floor(x)));
  const order=raw.map((x,i)=>[x-Math.floor(x)+Math.random()*0.01,i]).sort((a,b)=>b[0]-a[0]);
  for(let left=n-DC.sum(c),k2=0; left>0 && k2<1000; k2++){ const i=order[k2%L][1]; if(c[i]<R){ c[i]++; left--; } }
  return {name:k.name,c};
};
/* 동그라미 표: c = 칸별 동그라미 수, hit = 칸별 맞힌 수, opt.edit(눌러서 놓기), opt.last(방금 나온 칸 번호) */
DC.tableHTML = (st,rows,c,hit,opt) => {
  opt=opt||{}; const o=DC.outs(st);
  let h=`<div class="dtab ${opt.edit?'edit':''} ${opt.small?'small':''} s${st}" style="--cols:${o.length};--rows:${rows}">`;
  o.forEach((v,i)=>{
    const ci=c?c[i]||0:0, hi=hit?hit[i]||0:0, mi=opt.miss?opt.miss[i]||0:0;   // mi = 칩이 없어서 놓친 주사위 수 (빨간 ✖로 칩 위에 쌓음)
    h+=`<div class="dcol ${opt.last===i?'last':''}" data-i="${i}"><div class="dcnt">${opt.hideCnt?'':(hit&&ci?`<b>${hi}</b>/`:'')+(opt.hideCnt?'':ci)}${mi&&ci+mi>rows?`<em>✖${mi}</em>`:''}</div>`;
    for(let r=rows-1;r>=0;r--){
      const cls = r<hi?'hit':(r<ci?'on':(r<ci+mi?'miss':''));
      h+=`<div class="dcell ${cls}" data-i="${i}" data-r="${r}">${cls==='hit'?'✔':cls==='miss'?'✖':''}</div>`;
    }
    h+=`<div class="dlab">${v}</div></div>`;
  });
  return h+'</div>';
};
DC.css += `
.dtab{display:grid;grid-template-columns:repeat(var(--cols),1fr);gap:4px;user-select:none;-webkit-user-select:none}
.dcol{display:flex;flex-direction:column;gap:4px;border-radius:10px;padding:2px}
.dcol.last{background:#ffe3a3}
.dcnt{text-align:center;font-weight:900;font-size:15px;color:#b8730a;height:20px}
.dcnt b{color:#2e8b57}
.dcell{aspect-ratio:1/1;max-height:48px;border:2px solid #ddd6c8;border-radius:50%;background:#fff;display:flex;align-items:center;justify-content:center;font-weight:900;color:#fff;font-size:18px;margin:0 auto;width:100%;max-width:48px}
.dtab.edit .dcell{cursor:pointer}
.dcell.on{border:4px solid #d9930f;background:#fff8e8}
.dcell.hit{border:4px solid #2e8b57;background:#2e8b57}
.dcell.miss{border:2px dashed #e7a3ad;background:#fff;color:#cf3f54;font-size:20px}
.dcnt em{font-style:normal;color:#cf3f54;margin-left:2px}
.dtab.small .dcell.miss{font-size:13px;border-width:1px}
.dlab{text-align:center;font-weight:900;font-size:22px;font-family:"Times New Roman",Times,serif;border-top:3px solid #1d2433;padding-top:2px}
.dtab.s2 .dlab{font-size:18px}
.dtab.small .dcell{max-width:22px;max-height:22px;border-width:2px;font-size:11px}
.dtab.small .dcell.on,.dtab.small .dcell.hit{border-width:3px}
.dtab.small{gap:2px}.dtab.small .dcol{gap:2px}.dtab.small .dlab{font-size:15px}.dtab.small .dcnt{font-size:12px;height:16px}
`;
/* 맞힌 수: 굴린 결과 순서대로, 그 칸에 남은 동그라미가 있으면 하나씩 체크 */
/* 놓친 수: 그 칸에 나왔는데 칩이 없어서(또는 다 써서) 못 맞힌 주사위 */
DC.misses = (st,c,list) => { const cnt=DC.counts(st,list), h=DC.hits(st,c,list); return cnt.map((x,i)=>x-h[i]); };
/* 이번 판 나의 전략 (고르기만, 강제 아님) */
DC.STRATS = [
  {id:'flat', name:'평평', d:'모든 칸에 고르게'},
  {id:'flat2', name:'평평 응용', d:'고르게 놓고 1~4개만 바꾸기'},
  {id:'mid', name:'중앙 몰림', d:'가운데 칸에 많이'},
  {id:'left', name:'왼쪽 몰림', d:'작은 수에 많이'},
  {id:'right', name:'오른쪽 몰림', d:'큰 수에 많이'},
];
/* 대표 전략의 예시 칩 모양 (보여 주기만, 강제 아님) */
DC.stratChips = (id,st,n) => {
  const o=DC.outs(st), ok=v=>st!==2||v>=2;   // 2단계 합 1은 일어나지 않으니 빼고
  const W={flat:v=>1, flat2:v=>1, mid:v=>st===2?6-Math.abs(v-7):[1,2,3,3,2,1][v-1], left:v=>st===2?13-v:7-v, right:v=>st===2?v-1:v};
  const w=o.map(v=>ok(v)?W[id](v):0), t=DC.sum(w), raw=w.map(x=>x/t*n), c=raw.map(Math.floor), mid=(o.indexOf(st===2?7:3)+o.indexOf(st===2?7:4))/2;
  let left=n-DC.sum(c); raw.map((x,i)=>[x-Math.floor(x),Math.abs(i-mid),i]).filter(x=>w[x[2]]).sort((a,b)=>(b[0]-a[0])||(a[1]-b[1])).forEach(([,,i])=>{ if(left>0){ c[i]++; left--; } });   // 남는 칩은 가운데 쪽부터
  if(id==='flat2'){ const idx=o.map((v,i)=>ok(v)?i:-1).filter(i=>i>=0), a=idx[0], z=idx[idx.length-1];   // 평평에서 양 끝 칩을 1~2개씩 가운데로
    const to=st===2?[o.indexOf(7),o.indexOf(7)]:[2,3], k=Math.max(1,Math.min(2,Math.floor(n/idx.length/3)));
    [a,z].forEach((i,j)=>{ const m=Math.min(k,c[i]); c[i]-=m; c[to[j]]+=m; }); }
  return c; };
/* 대결 표에 넣을 수 있게: 한 칸이 표 줄 수(R)를 넘으면 넘친 칩을 가운데 가까운 빈 칸부터 옮김 */
DC.fitRows = (c,R,st) => { c=c.slice(); const o=DC.outs(st), mid=o.indexOf(st===2?7:3)+(st===2?0:0.5);
  let extra=0; c.forEach((x,i)=>{ if(x>R){ extra+=x-R; c[i]=R; } });
  const order=o.map((v,i)=>i).filter(i=>st!==2||o[i]>=2).sort((a,b)=>Math.abs(a-mid)-Math.abs(b-mid));
  for(let k=0;extra>0&&k<1000;k++){ const i=order[k%order.length]; if(c[i]<R){ c[i]++; extra--; } }
  return c; };
DC.stratPics = (st,n,sel,onclick) => `<div class="spics">${DC.STRATS.filter(x=>!(st===1&&x.id==='flat2')).map(x=>{   // 1단계에서 '평평 응용'은 '중앙 몰림'과 모양이 같아서 뺌
 const c=DC.stratChips(x.id,st,n);
  return `<div class="spic ${sel===x.id?'sel':''}" ${onclick?`onclick="${onclick}('${x.id}')"`:''} title="${x.d}"><b>${x.name}</b><div class="board-mini">${DC.boardHTML(st,c,null,{max:Math.max(...c,1),step:1})}</div></div>`; }).join('')}</div>`;
DC.css += `
.spics{display:grid;grid-template-columns:repeat(5,1fr);gap:6px;margin-top:6px}
.spic{background:#fff;border:2px solid #e6dfd1;border-radius:10px;padding:5px 5px 2px;text-align:center;min-width:0}
.spic b{font-size:14px;white-space:nowrap}.spic.sel{border-color:#b8730a;background:#fff8e8}
.spic[onclick]{cursor:pointer}
.spic .board-mini{--bh:38px}.spic .board{gap:1px}.spic .bnum{display:none}.spic .blab{font-size:10px!important;margin-top:1px}
.spic .chp{left:8%;right:8%;border-width:2px;background-size:100% 100%!important}
`;
DC.stratName = id => (DC.STRATS.find(x=>x.id===id)||{}).name||'';
/* ---------- 💡 경우의 수 보너스 문제 ----------
   같은 seed → 같은 문제 (학생 화면이 풀고, 교사 화면이 seed로 다시 만들어 정답 확인) */
DC.BONUS = {under:60, gain:50, wait:30};   // 포인트가 under점 미만이면 문제를 풀어 gain점, 틀리면 wait초 기다리기
DC.cntProb = seed => {
  let s=(+seed>>>0)||1; const R=()=>{ s=(s+0x6D2B79F5)>>>0; let t=s; t=Math.imul(t^(t>>>15),t|1); t^=t+Math.imul(t^(t>>>7),t|61); return ((t^(t>>>14))>>>0)/4294967296; };
  const I=(a,b)=>a+Math.floor(R()*(b-a+1)), P=a=>a[Math.floor(R()*a.length)];
  const T=[
    ()=>{ const k=P([['짝수',[2,4,6]],['홀수',[1,3,5]],['소수',[2,3,5]],['3의 배수',[3,6]],['6의 약수',[1,2,3,6]],['4 이상인 수',[4,5,6]],['3 이하인 수',[1,2,3]]]);
      return {q:`주사위 한 개를 던질 때, ${k[0]}의 눈이 나오는 경우의 수를 구하시오.`, a:k[1].length, ex:`${k[1].join(', ')} → ${k[1].length}가지`}; },
    ()=>{ const v=I(2,12), L=[]; for(let a=1;a<=6;a++){ const b=v-a; if(b>=1&&b<=6) L.push(`(${a}, ${b})`); }
      return {q:`서로 다른 두 개의 주사위를 동시에 던질 때, 나오는 두 눈의 수의 합이 ${v}인 경우의 수를 구하시오.`, a:L.length, ex:`${L.join(', ')} → ${L.length}가지`}; },
    ()=>{ let x=I(2,12), y=I(2,12); while(y===x) y=I(2,12); if(x>y) [x,y]=[y,x]; const f=v=>6-Math.abs(v-7);
      return {q:`서로 다른 두 개의 주사위를 동시에 던질 때, 나오는 두 눈의 수의 합이 ${x} 또는 ${y}인 경우의 수를 구하시오.`, a:f(x)+f(y), ex:`합이 ${x}: ${f(x)}가지, 합이 ${y}: ${f(y)}가지 → ${f(x)}+${f(y)}=${f(x)+f(y)}`}; },
    ()=>{ const d=I(0,4), n=d?2*(6-d):6;
      return {q:`서로 다른 두 개의 주사위를 동시에 던질 때, 나오는 두 눈의 수의 차가 ${d}인 경우의 수를 구하시오.`, a:n, ex:d?`(큰 수, 작은 수) 짝이 ${6-d}가지, 순서를 바꾸면 2배 → ${n}가지`:`(1, 1), (2, 2), …, (6, 6) → 6가지`}; },
    ()=>{ const m=I(2,4), w=P(['모든','앞면이 한 개만 나오는']);
      return w==='모든'?{q:`서로 다른 동전 ${m}개를 동시에 던질 때, 일어나는 모든 경우의 수를 구하시오.`, a:2**m, ex:`${Array(m).fill(2).join('×')}=${2**m}`}
        :{q:`서로 다른 동전 ${m}개를 동시에 던질 때, 앞면이 한 개만 나오는 경우의 수를 구하시오.`, a:m, ex:`앞면이 나오는 동전을 하나 고르면 → ${m}가지`}; },
    ()=>{ const k=P([['앞면','짝수',3],['뒷면','소수',3],['앞면','5 이상인 수',2],['뒷면','3의 배수',2]]);
      return R()<0.4?{q:`동전 한 개와 주사위 한 개를 동시에 던질 때, 일어나는 모든 경우의 수를 구하시오.`, a:12, ex:`2×6=12`}
        :{q:`동전 한 개와 주사위 한 개를 동시에 던질 때, 동전은 ${k[0]}이 나오고 주사위는 ${k[1]}의 눈이 나오는 경우의 수를 구하시오.`, a:k[2], ex:`1×${k[2]}=${k[2]}`}; },
    ()=>{ const N=I(10,30), k=I(2,6), a=Math.floor(N/k);
      return {q:`1부터 ${N}까지의 자연수가 하나씩 적힌 ${N}장의 카드 중에서 한 장을 뽑을 때, ${k}의 배수가 적힌 카드가 나오는 경우의 수를 구하시오.`, a, ex:`${k}, ${2*k}, …, ${a*k} → ${a}가지`}; },
    ()=>{ const a=I(2,6), b=I(2,5);
      return {q:`티셔츠 ${a}종류와 바지 ${b}종류가 있다. 티셔츠와 바지를 각각 하나씩 골라 입는 경우의 수를 구하시오.`, a:a*b, ex:`${a}×${b}=${a*b}`}; },
    ()=>{ const a=I(2,4), b=I(2,4), c=I(1,3);
      return R()<0.5?{q:`A 마을에서 B 마을로 가는 길이 ${a}가지, B 마을에서 C 마을로 가는 길이 ${b}가지 있다. A 마을에서 B 마을을 거쳐 C 마을로 가는 경우의 수를 구하시오.`, a:a*b, ex:`${a}×${b}=${a*b}`}
        :{q:`A 마을에서 B 마을로 가는 길이 ${a}가지, B 마을에서 C 마을로 가는 길이 ${b}가지, A 마을에서 C 마을로 바로 가는 길이 ${c}가지 있다. A 마을에서 C 마을로 가는 경우의 수를 구하시오. (같은 마을을 두 번 지나지 않는다.)`, a:a*b+c, ex:`B를 거쳐 ${a}×${b}=${a*b}가지, 바로 ${c}가지 → ${a*b}+${c}=${a*b+c}`}; },
    ()=>{ const n=I(3,5), f=[1,1,2,6,24,120][n];
      return R()<0.5?{q:`${n}명의 학생을 한 줄로 세우는 경우의 수를 구하시오.`, a:f, ex:`${Array.from({length:n},(_,i)=>n-i).join('×')}=${f}`}
        :{q:`${n}명의 학생 중에서 회장 1명, 부회장 1명을 뽑는 경우의 수를 구하시오.`, a:n*(n-1), ex:`${n}×${n-1}=${n*(n-1)}`}; },
  ];
  return T[Math.floor(R()*T.length)]();
};
DC.hits = (st,c,list) => { const o=DC.outs(st), h=o.map(()=>0); for(const x of list){ const i=o.indexOf(x.v); if(i>=0&&h[i]<(c[i]||0)) h[i]++; } return h; };
window.DC = DC;
})();
