/* 부스 공통
   - '← 부스로' 버튼 (data-home: 돌아갈 주소, data-pos="bottom": 왼쪽 아래에 띄우기)
   - 🎯 체험 미션 카드 (window.BOOTH_MISSIONS = {title, items:[...]} 가 있으면)
   - 오래 손대지 않으면 부스 처음 화면으로
   - 공통 디자인(2026-12-15): 페이지에 <header class="booth-head"><span class="ico">⚾</span><h1>제목</h1></header> 를 두면
     색 머리띠가 되고 🏠·🔊·🎯 단추가 그 안으로 들어감(옆 탭·모서리 단추 없음).
     색: --booth-accent (대결 주황 / 조작 초록, 자동), 단추: .booth-btn / .booth-btn.primary / .booth-btn.ghost
     효과음: BOOTH.sound('tap'|'ok'|'no'|'win'|'stamp'), 🔊 단추로 끄고 켬(기기에 기억) */

/* ---------- 공용: 도장 · 축하 · 알림 ---------- */
window.BOOTH = (function(){
  const KEY = 'mathBoothStamps';
  const get = () => { try { return JSON.parse(localStorage.getItem(KEY) || '{}'); } catch(e) { return {}; } };
  function toast(html, ms){
    let t = document.querySelector('.booth-toast');
    if (!t){ t = document.createElement('div'); t.className = 'booth-toast'; document.body.appendChild(t); }
    t.innerHTML = html; t.classList.add('on'); clearTimeout(t._h); t._h = setTimeout(()=>t.classList.remove('on'), ms || 2600);
  }
  /* 효과음: 파일 없이 짧게 합성. 끄기 상태는 boothMute(손님이 바뀌어도 유지) */
  let ac = null;
  const muted = () => localStorage.getItem('boothMute') === '1';
  const SND = { tap:[[660,.05]], ok:[[660,.08],[880,.12]], no:[[300,.12],[220,.16]],
    win:[[523,.1],[659,.1],[784,.1],[1047,.22]], stamp:[[784,.08],[1047,.08],[1319,.2]] };
  function sound(name){
    if (muted() || !SND[name]) return;
    try {
      ac = ac || new (window.AudioContext || window.webkitAudioContext)();
      if (ac.state === 'suspended') ac.resume();
      let t = ac.currentTime;
      for (const [f, d] of SND[name]){
        const o = ac.createOscillator(), g = ac.createGain();
        o.type = name === 'no' ? 'triangle' : 'sine'; o.frequency.value = f;
        g.gain.setValueAtTime(.0001, t); g.gain.exponentialRampToValueAtTime(.18, t + .01); g.gain.exponentialRampToValueAtTime(.0001, t + d);
        o.connect(g).connect(ac.destination); o.start(t); o.stop(t + d + .02); t += d * .9;
      }
    } catch(e) {}
  }
  function setMute(m){ localStorage.setItem('boothMute', m ? '1' : '0'); document.querySelectorAll('.booth-snd').forEach(b=>{ b.textContent = m ? '🔇' : '🔊'; b.title = m ? '소리 켜기' : '소리 끄기'; }); }
  function stamp(id, title){
    const st = get(); if (st[id]) return false;
    st[id] = Date.now(); localStorage.setItem(KEY, JSON.stringify(st));
    sound('stamp');
    toast(`<span style="font-size:40px">🏅</span><br>도장 획득!<br><small>${(title||'').replace(/ 미션$/,'')} · 지금까지 ${Object.keys(st).length}개</small>`, 3200);
    confetti(80);
    return true;
  }
  function confetti(n){
    n = n || 140;
    const c = document.createElement('canvas'); c.className = 'booth-confetti'; document.body.appendChild(c);
    const W = c.width = innerWidth, H = c.height = innerHeight, g = c.getContext('2d');
    const col = ['#ffd23f','#e4572e','#3a86ff','#2e8b57','#ff6bd6','#7b61ff'];
    const P = Array.from({length:n}, () => ({x: W/2 + (Math.random()-.5)*W*.3, y: H*.35, vx:(Math.random()-.5)*14, vy: -Math.random()*14-4, r: Math.random()*360, vr:(Math.random()-.5)*20, s: 6+Math.random()*7, c: col[Math.floor(Math.random()*col.length)]}));
    let f = 0;
    (function tick(){
      g.clearRect(0,0,W,H);
      for (const p of P){ p.vy += .35; p.vx *= .99; p.x += p.vx; p.y += p.vy; p.r += p.vr;
        g.save(); g.translate(p.x,p.y); g.rotate(p.r*Math.PI/180); g.fillStyle = p.c; g.fillRect(-p.s/2,-p.s/4,p.s,p.s/2); g.restore(); }
      if (++f < 150) requestAnimationFrame(tick); else c.remove();
    })();
  }
  return { stamp, confetti, toast, sound, muted, setMute, stamps: get, reset(){   // 손님이 바뀌면 도장판과 각 활동의 부스 기록(mathBooth 로 시작하는 키)을 함께 지운다
    Object.keys(localStorage).filter(k => k.indexOf('mathBooth') === 0).forEach(k => localStorage.removeItem(k)); } };
})();

(function(){
  const s = document.currentScript;
  // 손님 닉네임(수학자 이름) + 익명 체험 기록: guest.js (booth.js 옆)
  if (s && s.src && !window.BoothGuest){ const g = document.createElement('script'); g.src = new URL('guest.js', s.src).href; document.head.appendChild(g); }
  const home = (s && s.dataset.home) || '../index.html';
  const side = s && s.dataset.pos === 'side';
  const appId = s && s.dataset.id;   // 도장판에 쓰는 이름   // 원래 앱 위에 얹을 때: 화면 왼쪽·오른쪽 가장자리 탭
  const IDLE_MIN = 3;            // 이 시간(분) 동안 손대지 않으면 부스 처음으로
  const css = `
  :root{--booth-ink:#1d1d1f;--booth-muted:#4f4f55;--booth-bg:#f6f4ee;--booth-line:#e4e0d6;--booth-yellow:#ffd23f;
    --booth-battle:#e4572e;--booth-hands:#2a7f62;--booth-accent:${side ? '#2a7f62' : '#e4572e'};--booth-font:"Noto Sans KR",system-ui,sans-serif}
  .booth-head{position:sticky;top:0;z-index:9990;display:flex;align-items:center;gap:12px;min-height:64px;padding:8px 14px;
    background:var(--booth-accent);color:#fff;font-family:var(--booth-font);box-shadow:0 2px 12px rgba(0,0,0,.15);box-sizing:border-box;word-break:keep-all}
  .booth-head .ico{font-size:28px;line-height:1}
  .booth-head h1{margin:0;font-size:23px;font-weight:900;line-height:1.2;color:#fff;flex:1;min-width:0;overflow:hidden;text-overflow:ellipsis;white-space:nowrap}
  .booth-head h1 small{display:block;font-size:15px;font-weight:500;opacity:.92;white-space:normal}
  .booth-head .booth-hbtn{position:static;transform:none;writing-mode:horizontal-tb;letter-spacing:0;flex:none;min-height:48px;min-width:48px;padding:0 16px;
    border-radius:999px;border:0;font:800 17px var(--booth-font);display:inline-flex;align-items:center;justify-content:center;gap:6px;cursor:pointer;text-decoration:none;box-shadow:none}
  .booth-head a.booth-hbtn{background:rgba(0,0,0,.22);color:#fff}
  .booth-head .booth-snd{background:rgba(255,255,255,.18);color:#fff;padding:0;font-size:20px}
  .booth-head .booth-mis-btn{background:var(--booth-yellow);color:var(--booth-ink)}
  .booth-head ~ .booth-mis, body.booth-has-head .booth-mis{top:76px;right:12px;transform:none}
  .booth-nudge{animation:boothNudge 1s ease-in-out 1s 4}
  @keyframes boothNudge{0%,100%{transform:none}20%{transform:rotate(-12deg) scale(1.12)}40%{transform:rotate(10deg) scale(1.12)}60%{transform:rotate(-6deg)}}
  .booth-btn{font:800 19px var(--booth-font);min-height:56px;padding:0 22px;border-radius:16px;border:2px solid var(--booth-ink);background:#fff;color:var(--booth-ink);
    cursor:pointer;display:inline-flex;align-items:center;justify-content:center;gap:8px;box-sizing:border-box}
  .booth-btn.primary{background:var(--booth-accent);border-color:var(--booth-accent);color:#fff;font-size:22px;min-height:64px;width:100%;box-shadow:0 4px 0 rgba(0,0,0,.18)}
  .booth-btn.primary:active{transform:translateY(2px);box-shadow:0 2px 0 rgba(0,0,0,.18)}
  .booth-btn.ghost{border-color:var(--booth-line);background:#faf9f6}
  .booth-btn:disabled{opacity:.45;cursor:default}
  .booth-back{position:absolute;left:12px;top:10px;z-index:9999;font:700 16px "Noto Sans KR",system-ui,sans-serif;
    background:rgba(255,255,255,.96);color:#1d1d1f;border:2px solid rgba(0,0,0,.15);border-radius:999px;padding:0 18px;min-height:48px;display:inline-flex;align-items:center;
    text-decoration:none;box-shadow:0 2px 10px rgba(0,0,0,.18);line-height:1.2}
  .booth-back.side{position:fixed;left:0;top:50%;transform:translateY(-50%);border-left:0;border-radius:0 16px 16px 0;padding:12px 9px;
    writing-mode:vertical-rl;letter-spacing:2px;font-size:16px;min-width:48px;justify-content:center;background:#1d1d1f;color:#fff;border-color:#1d1d1f}
  .booth-mis-btn{position:fixed;right:0;top:50%;transform:translateY(-50%);z-index:9999;font:800 15px "Noto Sans KR",system-ui,sans-serif;background:#ffd23f;color:#1d1d1f;
    border:0;border-radius:16px 0 0 16px;padding:14px 10px;box-shadow:0 2px 10px rgba(0,0,0,.2);cursor:pointer;writing-mode:vertical-rl;letter-spacing:2px;min-width:48px;font-size:16px}
  .booth-mis{position:fixed;right:52px;top:50%;transform:translateY(-50%);z-index:9999;width:min(380px,calc(100vw - 24px));background:#fff;color:#1d1d1f;border-radius:18px;
    box-shadow:0 8px 30px rgba(0,0,0,.25);padding:16px 18px;font:400 17px/1.5 "Noto Sans KR",system-ui,sans-serif;display:none;word-break:keep-all;text-align:left}
  .booth-mis.on{display:block}
  .booth-mis h4{margin:0 0 8px;font-size:19px;font-weight:900}
  .booth-mis ol{margin:0;padding-left:0;list-style:none;counter-reset:m}
  .booth-mis li{counter-increment:m;display:flex;align-items:flex-start;gap:10px;padding:8px 0;border-top:1px dashed #ddd;cursor:pointer}
  .booth-mis li::before{content:counter(m);flex:none;width:26px;height:26px;border-radius:50%;background:#1d1d1f;color:#fff;font-weight:900;display:grid;place-items:center;font-size:15px}
  .booth-mis li.done{color:#888;text-decoration:line-through}
  .booth-mis li.done::before{content:'✓';background:#2e8b57}
  .booth-mis small{display:block;color:#777;font-size:14px;margin-top:6px}
  .booth-toast{position:fixed;left:50%;top:40%;transform:translate(-50%,-50%) scale(.6);opacity:0;pointer-events:none;z-index:10001;background:#1d1d1f;color:#fff;
    font:900 26px/1.35 "Noto Sans KR",system-ui,sans-serif;text-align:center;padding:22px 34px;border-radius:24px;box-shadow:0 10px 40px rgba(0,0,0,.35);transition:all .25s cubic-bezier(.3,1.6,.5,1)}
  .booth-toast small{font-size:17px;font-weight:700;opacity:.85}
  .booth-toast.on{opacity:1;transform:translate(-50%,-50%) scale(1)}
  .booth-confetti{position:fixed;inset:0;pointer-events:none;z-index:10002}
  .booth-learn{background:#fff8dc;border:2px solid #f0c94a;border-radius:16px;padding:12px 16px;margin-top:12px;color:#1d1d1f;text-align:left;font:400 17px/1.55 "Noto Sans KR",system-ui,sans-serif;word-break:keep-all}
  .booth-learn b.t{display:block;font-weight:900;margin-bottom:4px}
  @media (max-width:600px){
    .booth-head{min-height:56px;padding:6px 8px;gap:8px}
    .booth-head .ico{font-size:22px}
    .booth-head h1{font-size:19px} .booth-head h1 small{font-size:13.5px;white-space:nowrap;overflow:hidden;text-overflow:ellipsis}
    .booth-head .booth-hbtn{min-height:44px;min-width:44px;padding:0;font-size:20px;width:44px}
    body.booth-has-head .booth-mis{top:auto}
    .booth-btn{font-size:17px;min-height:48px} .booth-btn.primary{font-size:19px;min-height:56px}
    .booth-back{padding:0 14px;min-height:44px;display:inline-flex;align-items:center;font-size:15px;top:6px;left:8px}
    .booth-back.side,.booth-mis-btn{writing-mode:horizontal-tb;letter-spacing:0;font-size:20px;line-height:1;width:44px;min-width:0;height:44px;padding:0;display:grid;place-items:center;
      top:auto;bottom:84px;transform:none;border-radius:50%;opacity:.92;border:2px solid rgba(255,255,255,.85)}
    .booth-back.side{left:8px} .booth-mis-btn{right:8px}
    .booth-back.side,.booth-mis-btn{transition:opacity .2s}
    body.booth-scrolling .booth-back.side,body.booth-scrolling .booth-mis-btn{opacity:.15;pointer-events:none}
    body.booth-pad-end::after{content:"";display:block;height:140px}
    .booth-mis{left:8px;right:8px;bottom:8px;top:auto;transform:none;width:auto;max-height:62vh;overflow:auto;font-size:16px;border-radius:20px 20px 16px 16px;box-shadow:0 -6px 30px rgba(0,0,0,.3)}
    .booth-mis li{padding:7px 0}
    .booth-toast{font-size:21px;padding:18px 24px;max-width:88vw}
    .booth-learn{font-size:15.5px;padding:10px 12px}
  }
  .booth-idle{position:fixed;inset:0;z-index:10000;background:rgba(0,0,0,.7);display:none;align-items:center;justify-content:center;
    font:700 22px "Noto Sans KR",system-ui,sans-serif;color:#fff;text-align:center;padding:20px}
  .booth-idle.on{display:flex}
  .booth-idle button{margin-top:18px;font:inherit;padding:14px 26px;border-radius:14px;border:0;background:#ffd23f;color:#1d1d1f}`;
  const st = document.createElement('style'); st.textContent = css; document.head.appendChild(st);
  const phone = matchMedia('(max-width:600px)').matches;
  function mount(){
    const head = document.querySelector('.booth-head');
    if (head) return mountHead(head);
    const a = document.createElement('a'); a.className='booth-back'+(side?' side':''); a.href=home; a.textContent= side ? (phone ? '🏠' : '🏠 부스로') : '← 부스로'; a.title='부스 처음으로';
    document.body.appendChild(a);
    // 머리띠를 스크립트가 나중에 만드는 페이지: 다 읽은 뒤 머리띠가 생겼으면 단추를 그 안으로 옮김
    addEventListener('DOMContentLoaded', ()=>{ const h = document.querySelector('.booth-head'); if (h) adopt(h, a); });
    if (phone && side){
      // 폰: 모서리 단추가 아래 버튼을 가리지 않게 — 맨 아래에 여백, 스크롤하는 동안은 흐리게
      // 한 화면에 다 들어오는 페이지는 그대로, 스크롤이 생기는 페이지에만 아래 여백
      const B=document.body, fit=()=>{ if (B.classList.contains('booth-has-head')) return B.classList.remove('booth-pad-end'); const has=B.classList.contains('booth-pad-end');
        const h=document.documentElement.scrollHeight-(has?140:0); B.classList.toggle('booth-pad-end', h>innerHeight+4); };
      setTimeout(fit, 300); setInterval(fit, 1500);
      let tm; addEventListener('scroll', ()=>{ document.body.classList.add('booth-scrolling'); clearTimeout(tm);
        tm=setTimeout(()=>document.body.classList.remove('booth-scrolling'), 600); }, {passive:true, capture:true});
    }
    const M = window.BOOTH_MISSIONS;
    if (M && M.items && M.items.length){
      const btn = document.createElement('button'); btn.className='booth-mis-btn'; btn.textContent= phone ? '🎯' : '🎯 미션'; btn.title='체험 미션';
      const box = document.createElement('div'); box.className='booth-mis';
      box.innerHTML = `<h4>🎯 ${M.title || '체험 미션'}</h4><ol>${M.items.map(t=>`<li><span>${t}</span></li>`).join('')}</ol><small>해 본 미션을 누르면 ✓ 표시가 돼요. <b>2개 이상 하면 🏅 도장!</b> 노란 단추로 접고 펼쳐요.</small>`;
      box.querySelectorAll('li').forEach(li=>li.addEventListener('click',()=>{
        li.classList.toggle('done');
        const n = box.querySelectorAll('li.done').length;
        if (n >= Math.min(2, M.items.length) && appId) BOOTH.stamp(appId, M.title);
      }));
      btn.addEventListener('click',()=>box.classList.toggle('on'));
      document.body.append(btn, box);
      if (M.open !== false && !phone) setTimeout(()=>box.classList.add('on'), 600);   // 폰에서는 화면을 가리지 않게 처음엔 닫아 둠
      if (phone){ const x=document.createElement('button'); x.textContent='닫기 ✕'; x.style.cssText='position:sticky;top:0;float:right;border:0;background:#eee;border-radius:999px;padding:5px 12px;font:700 14px inherit;font-family:inherit'; x.onclick=()=>box.classList.remove('on'); box.prepend(x); }
    }
    idle();
  }
  function missionBox(btn){
    const M = window.BOOTH_MISSIONS;
    const box = document.createElement('div'); box.className='booth-mis';
    box.innerHTML = `<h4>🎯 ${M.title || '체험 미션'}</h4><ol>${M.items.map(t=>`<li><span>${t}</span></li>`).join('')}</ol><small>해 본 미션을 누르면 ✓ 표시가 돼요. <b>2개 이상 하면 🏅 도장!</b> 🎯 단추로 접고 펼쳐요.</small>`;
    box.querySelectorAll('li').forEach(li=>li.addEventListener('click',()=>{
      li.classList.toggle('done'); BOOTH.sound('tap');
      const n = box.querySelectorAll('li.done').length;
      if (n >= Math.min(2, M.items.length) && appId) BOOTH.stamp(appId, M.title);
    }));
    btn.addEventListener('click',()=>box.classList.toggle('on'));
    if (phone){ const x=document.createElement('button'); x.textContent='닫기 ✕'; x.style.cssText='position:sticky;top:0;float:right;border:0;background:#eee;border-radius:999px;padding:0 14px;min-height:44px;font:700 15px inherit;font-family:inherit'; x.onclick=()=>box.classList.remove('on'); box.prepend(x); }
    document.body.appendChild(box);
    // 머리띠가 있으면 미션 창을 저절로 열지 않고(내용을 가림) 🎯 단추를 몇 번 흔들어 알림
    if (document.body.classList.contains('booth-has-head')) btn.classList.add('booth-nudge');
    else if (M.open !== false && !phone) setTimeout(()=>box.classList.add('on'), 600);
    return box;
  }
  function adopt(head, a){
    document.body.classList.add('booth-has-head'); document.body.classList.remove('booth-pad-end');
    a.className='booth-hbtn booth-home'; a.textContent = phone ? '🏠' : '🏠 부스로'; head.prepend(a);
    head.appendChild(sndBtn());
    const btn = document.querySelector('body > .booth-mis-btn');
    if (btn){ btn.className='booth-hbtn booth-mis-btn'; head.appendChild(btn); }
  }
  function sndBtn(){
    const snd = document.createElement('button'); snd.type='button'; snd.className='booth-hbtn booth-snd';
    snd.addEventListener('click', ()=>{ BOOTH.setMute(!BOOTH.muted()); BOOTH.sound('tap'); });
    setTimeout(()=>BOOTH.setMute(BOOTH.muted())); return snd;
  }
  function mountHead(head){
    // 머리띠 안에: 🏠 부스로 (맨 앞) · 🔊 · 🎯 미션 (맨 뒤)
    document.body.classList.add('booth-has-head');
    const a = document.createElement('a'); a.className='booth-hbtn booth-home'; a.href=home; a.title='부스 처음으로';
    a.textContent = phone ? '🏠' : '🏠 부스로';
    head.prepend(a);
    head.appendChild(sndBtn());
    const M = window.BOOTH_MISSIONS;
    if (M && M.items && M.items.length){
      const btn = document.createElement('button'); btn.type='button'; btn.className='booth-hbtn booth-mis-btn'; btn.textContent = phone ? '🎯' : '🎯 미션'; btn.title='체험 미션';
      head.appendChild(btn); missionBox(btn);
    }
    idle();
  }
  function idle(){
    const ov = document.createElement('div'); ov.className='booth-idle';
    ov.innerHTML = '<div>아무도 없나요?<br><span style="font-weight:400;font-size:18px">10초 뒤 처음 화면으로 돌아가고 도장판도 비워져요.</span><br><button>계속할게요</button></div>';
    document.body.appendChild(ov);
    let t1, t2;
    function arm(){
      clearTimeout(t1); clearTimeout(t2); ov.classList.remove('on');
      t1 = setTimeout(()=>{ ov.classList.add('on'); t2 = setTimeout(()=>{ BOOTH.reset(); location.href = home; }, 10000); }, IDLE_MIN*60000);   // 손님이 떠났으면 도장도 지움
    }
    ['pointerdown','keydown','wheel','touchstart','booth-active'].forEach(e=>addEventListener(e, arm, {passive:true, capture:true}));   // booth-active: 친구와 대결(room.js)에서 상대가 움직일 때
    ov.querySelector('button').addEventListener('click', arm);
    arm();
  }
  if (document.body) mount(); else addEventListener('DOMContentLoaded', mount);   // body 끝에 둔 스크립트는 바로 붙임(뒤 스크립트가 .booth-mis 를 바로 찾을 수 있게)
})();
