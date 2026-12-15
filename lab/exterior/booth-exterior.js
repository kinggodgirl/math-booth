/* 외각의 합 실험실 부스용 보완 (booth.js 다음에 불러옴)
   1. 미션을 실제로 해내면 저절로 ✓ (손으로 누르는 ✓는 막음) → 2개면 도장
   2. 외각을 모으기 전에 몇 도일지 먼저 예측
   3. 한 바퀴 완주하면 축하
   4. 확인한 다각형 기록 + 💡 오늘의 수학 (정n각형의 한 외각, 내각의 합)
   5. 오목·별 모드는 '교과서 밖 도전', 외각 대신 '꺾은 각'이라고 부름
   6. 내각의 합 탐구실(interior/)로 이어 가기
   7·8. 위쪽 단추 줄이기, 미션 탭이 오른쪽 패널을 가리지 않게
   9. 자주 쓰는 각도 단추, 패드 키보드가 저절로 뜨지 않게(코너에 닿을 때 focus 대신 입력 판이 보이게 굴림)
   10. 처음 틀리면 정답 대신 힌트, 두 번째부터 정답 단추 */
(function(){
  const $ = id => document.getElementById(id);
  const W = window;

  /* ---------- 화면 정리 (7, 8) ---------- */
  const css = document.createElement('style');
  css.textContent = `
  #btn-view-menu, #view-menu, #btn-fullscreen, #btn-general, #app > header .h-6.w-px, #app > header .w-8.h-8{display:none!important}
  /* 공통 머리띠(패드 64px)만큼 원래 앱 높이를 줄여 화면이 넘치지 않게 */
  @media (min-width:1024px){ #app{height:calc(100% - 64px)!important} }
  /* 공통 색: 주 행동 버튼은 부스 색(조작 활동 초록) */
  #btn-drive-corner.bg-slate-900,#btn-drive-corner.bg-blue-600,#btn-turn-wheel,#btn-gather-quick,#app > header button[onclick="openQuiz()"],.bx-guide .acts .hl,.bx-hint button{
    background:var(--booth-accent,#2a7f62)!important;border-color:var(--booth-accent,#2a7f62)!important;color:#fff!important}
  #btn-drive-corner.bg-slate-900,#btn-drive-corner.bg-blue-600,#btn-turn-wheel{box-shadow:0 4px 0 rgba(0,0,0,.18)}
  #btn-turn-wheel:disabled{opacity:.45}
  /* 흐린 글자는 #4f4f55 보다 옅지 않게 (어두운 판 위 글자는 그대로) */
  #app .text-slate-500,#app .text-slate-600,#app .text-slate-400:not(.bg-slate-900 *):not(.bg-slate-800 *){color:#4f4f55!important}
  #app input::placeholder{color:#6b6b72}
  .bx-guide{pointer-events:auto;background:rgba(255,255,255,.97);border:2px solid #1d1d1f;border-radius:16px;padding:9px 12px;box-shadow:0 4px 14px rgba(0,0,0,.12);
    width:min(23rem,100%);font:400 15px/1.45 "Noto Sans KR",system-ui,sans-serif;color:#1d1d1f;word-break:keep-all;text-align:left}
  .bx-guide .hd{display:flex;align-items:center;justify-content:space-between;gap:8px;font-weight:900;font-size:15px;color:#4f4f55}
  .bx-guide .hd button{font:800 13px inherit;font-family:inherit;border:0;background:#ffd23f;border-radius:999px;padding:4px 10px;cursor:pointer}
  .bx-guide .now{margin-top:3px;font-size:15.5px}
  .bx-guide .rec{display:flex;flex-wrap:wrap;gap:4px;margin-top:6px}
  .bx-guide .rec span{font:800 13px "JetBrains Mono",Consolas,monospace;background:#eef2ff;color:#3730a3;border-radius:8px;padding:2px 7px}
  .bx-guide .acts{display:flex;flex-wrap:wrap;gap:6px;margin-top:7px}
  .bx-guide .acts a,.bx-guide .acts button{font:800 14px "Noto Sans KR",system-ui,sans-serif;border-radius:10px;padding:6px 10px;text-decoration:none;cursor:pointer;border:2px solid #1d1d1f;background:#fff;color:#1d1d1f}
  .bx-guide .acts .hl{background:#1d1d1f;color:#fff}
  .bx-chips{display:grid;grid-template-columns:repeat(5,1fr);gap:6px}
  .bx-chips button{padding:9px 0;border-radius:9px;border:2px solid #c7d2fe;background:#eef2ff;color:#3730a3;font:800 15px "JetBrains Mono",Consolas,monospace;cursor:pointer}
  .bx-chips button.sg{border-color:#fed7aa;background:#fff7ed;color:#c2410c}
  .bx-hint{background:#fff8dc;border:2px solid #f0c94a;border-radius:12px;padding:9px 11px;font:600 15px/1.5 "Noto Sans KR",system-ui,sans-serif;color:#1d1d1f;word-break:keep-all}
  .bx-hint button{margin-top:6px;font:800 14px "Noto Sans KR",system-ui,sans-serif;border:0;border-radius:9px;padding:6px 11px;background:#059669;color:#fff;cursor:pointer}
  .bx-pulse{animation:bxp .5s ease 3}
  @keyframes bxp{50%{transform:scale(1.07);box-shadow:0 0 0 5px rgba(37,99,235,.35)}}
  .bx-pred{display:grid;grid-template-columns:repeat(2,1fr);gap:12px}
  .bx-pred button{padding:20px 0;border-radius:16px;border:3px solid #cbd5e1;background:#fff;font:800 28px "JetBrains Mono",Consolas,monospace;cursor:pointer}
  .bx-pred button.wide{grid-column:span 2;font:800 20px "Noto Sans KR",system-ui,sans-serif}
  .bx-sum p{font:600 20px/1.6 "Noto Sans KR",system-ui,sans-serif;margin:0 0 12px;word-break:keep-all}
  .bx-sum b{font-weight:900}
  .bx-sum .big{font-size:26px;font-weight:900;background:#fff8dc;border:2px solid #f0c94a;border-radius:14px;padding:12px 16px;text-align:center}
  /* ---------- 버튼 크기 (부스 공통 규칙: 폰 600px 이하 / 패드) ----------
     누르는 것 최소 44/48px·글자 15/16px, 일반 버튼 48/56px·17/19px, 주 행동 버튼 56/64px·19/22px, 버튼 사이 8px */
  #btn-drive-corner,#btn-turn-wheel{min-height:64px!important;font-size:22px!important}
  #app > header button[onclick="resetToRegularPolygon()"],#btn-shape-menu,#app > header button[onclick="openHelp()"],#app > header button[onclick="openQuiz()"],
  #btn-extension,aside button[onclick="resetCarSimulation()"],#btn-offtrack,button[onclick="snapToCorrectAngle()"],#btn-gather-quick,
  .bx-guide .acts a,.bx-guide .acts button,.bx-hint button{min-height:56px!important;font-size:19px!important}
  #btn-sides-minus,#btn-sides-plus{width:48px!important;height:48px!important;font-size:24px!important}
  #mode-manual-btn,#mode-auto-btn,.bx-guide .hd button{min-height:48px!important;font-size:16px!important}
  .bx-guide .hd button{padding:4px 14px}
  #modal-backdrop button[onclick="closeModal()"]{min-width:48px;min-height:48px}
  .bx-guide .acts a{display:inline-flex;align-items:center}
  button[onclick^="adjustAngleInput"],#btn-preset-interior,.bx-chips button{min-height:48px!important;font-size:16px!important;border-radius:10px!important}
  #btn-preset-interior{padding:4px 2px!important;line-height:1.15;word-break:keep-all}
  .bx-chips,.bx-adj{gap:8px!important}
  #wrong-action-buttons{gap:8px!important}
  #btn-turn-wheel{padding-left:14px!important;padding-right:14px!important}
  #gatherSlider{height:48px!important;background:linear-gradient(#E2E8F0,#E2E8F0) center/100% 8px no-repeat!important;cursor:pointer}
  #gatherSlider::-webkit-slider-thumb{width:32px!important;height:32px!important}
  @media (max-width: 600px){
    #btn-drive-corner,#btn-turn-wheel{min-height:56px!important;font-size:19px!important}
    #app > header button[onclick="resetToRegularPolygon()"],#btn-shape-menu,#app > header button[onclick="openHelp()"],#app > header button[onclick="openQuiz()"],
    #btn-extension,aside button[onclick="resetCarSimulation()"],#btn-offtrack,button[onclick="snapToCorrectAngle()"],#btn-gather-quick,
    .bx-guide .acts a,.bx-guide .acts button,.bx-hint button{min-height:48px!important;font-size:17px!important}
    #btn-sides-minus,#btn-sides-plus{width:44px!important;height:44px!important}
    #mode-manual-btn,#mode-auto-btn,.bx-guide .hd button{min-height:44px!important;font-size:15px!important}
    button[onclick^="adjustAngleInput"],#btn-preset-interior,.bx-chips button{min-height:44px!important;font-size:15px!important}
  }
  /* ---------- 폰 (좁은 화면) ---------- */
  @media (max-width: 600px){
    #app{width:100%!important;padding-bottom:24px}   /* 🏠·🎯 단추는 booth.js 가 아래 모서리에 둠 */
    #app > header{padding:8px 10px!important}
    /* 그림은 위에 붙여 두고, 아래 조작판만 스크롤 → 각도를 넣는 동안에도 자동차가 보여요 */
    main > section{position:sticky!important;top:56px;z-index:15;height:46svh!important;min-height:0!important;padding:8px!important;border-bottom:2px solid #e2e8f0}
    #gather-panel{padding:6px 10px!important;gap:8px!important}
    #gather-panel button{padding:8px 12px!important}
    aside{padding:12px!important}
    .bx-guide{width:100%;border-width:2px;padding:10px 12px;font-size:15px}
    .bx-chips{gap:5px}
    .bx-chips button{padding:10px 0;font-size:14px}
    .bx-chips .w{display:none}
    .bx-pred button{padding:16px 0;font-size:24px}
    .bx-pred button.wide{font-size:17px}
    .bx-pq{font-size:19px!important}
    .bx-sum p{font-size:16px}
    .bx-sum .big{font-size:19px;padding:10px}
  }`;
  document.head.appendChild(css);

  /* ---------- 공통 머리띠: booth.js 가 DOMContentLoaded 에 🏠·🔊·🎯 을 넣으므로 그 전에 둔다 ---------- */
  if (!document.querySelector('.booth-head')){
    const hd = document.createElement('header'); hd.className = 'booth-head';
    hd.innerHTML = '<span class="ico">📐</span><h1>외각의 합 실험실<small>자동차가 꺾은 각을 모두 모으면 몇 도일까?</small></h1>';
    document.body.prepend(hd);
  }
  // booth.js 의 미션 상자는 DOMContentLoaded 에 생기므로, 나머지는 그 뒤에 (booth.js 보다 늦게 등록 → 늦게 실행)
  if (document.readyState === 'loading') addEventListener('DOMContentLoaded', init); else init();
  function init(){

  /* ---------- 미션: 해내면 저절로 ✓ (1, 3) ---------- */
  const misBox = document.querySelector('.booth-mis');
  const misItems = () => misBox ? [...misBox.querySelectorAll('li')] : [];
  let auto = false;
  if (misBox){
    misBox.addEventListener('click', e => {               // 손으로 누르는 ✓ 막기
      if (!auto && e.target.closest('li')){ e.stopPropagation(); BOOTH.toast('미션을 해내면 저절로 ✓ 돼요!', 1600); }
    }, true);
    const sm = misBox.querySelector('small');
    if (sm) sm.innerHTML = '미션을 해내면 저절로 ✓ 표시가 돼요. <b>2개 이상 하면 🏅 도장!</b>';
  }
  const isDone = i => { const li = misItems()[i]; return !!(li && li.classList.contains('done')); };
  function mission(i){
    const li = misItems()[i]; if (!li || li.classList.contains('done')) return;
    BOOTH.toast(`✓ 미션 ${i + 1} 성공!`, 1800); BOOTH.confetti(40);
    auto = true; li.click(); auto = false;                  // booth.js 가 2개째에 도장
    renderGuide();
  }

  /* ---------- 기록 (4) ---------- */
  const records = [];   // {key, name, sum, convex}
  function shapeName(){
    if (state.shapeMode === 'STAR') return STAR_TYPES[state.starIndex].name;
    return (state.shapeMode === 'CONCAVE' ? '오목 ' : '') + polyName(state.vertices.length);
  }
  function record(){
    const key = state.shapeMode + ':' + (state.shapeMode === 'STAR' ? state.starIndex : state.vertices.length);
    if (!records.some(r => r.key === key))
      records.push({ key, name: shapeName(), sum: getTurnTarget(), convex: state.shapeMode === 'CONVEX', n: state.vertices.length });
    if (state.shapeMode === 'STAR') mission(4);
    const convexN = new Set(records.filter(r => r.convex).map(r => r.n));
    if (convexN.size >= 2){
      mission(2);
      if (!sumShown){ sumShown = true; setTimeout(showSummary, 1400); }
    }
    renderGuide();
  }

  /* ---------- 💡 오늘의 수학 (4, 6) ---------- */
  let sumShown = false;
  function showSummary(){
    const list = records.filter(r => r.convex).map(r => `${r.name} ${r.sum}°`).join(', ');
    openModal('💡 오늘의 수학', `<div class="bx-sum">
      <p>내가 확인한 것: <b>${list || '삼각형 360°'}</b></p>
      <p class="big">변이 몇 개든 다각형의 외각의 합은 항상 360°</p>
      <p>그래서 ① <b>정n각형의 한 외각 = 360° ÷ n</b> &nbsp;(예: 정육각형 → 360° ÷ 6 = 60°)</p>
      <p>② 한 꼭짓점에서 <b>내각 + 외각 = 180°</b>이니까<br>&nbsp;&nbsp;&nbsp;&nbsp;<b>내각의 합 = 180° × n − 360° = 180° × (n − 2)</b></p>
      <div style="display:flex;gap:10px;justify-content:flex-end;flex-wrap:wrap">
        <a href="interior/index.html" style="padding:12px 18px;border-radius:12px;background:#059669;color:#fff;font:800 18px 'Noto Sans KR',sans-serif;text-decoration:none">🔺 내각의 합 탐구실로 ▶</a>
        <button onclick="closeModal()" style="padding:12px 18px;border-radius:12px;border:2px solid #cbd5e1;background:#fff;font:800 18px 'Noto Sans KR',sans-serif">계속 실험하기</button>
      </div></div>`);
  }

  /* ---------- 안내 카드 (지금 할 일 + 기록) ---------- */
  const guide = document.createElement('div'); guide.className = 'bx-guide';
  const row = $('gather-panel') && $('gather-panel').parentElement;
  const aside = document.querySelector('main > aside');
  const phone = matchMedia('(max-width: 600px)');
  function placeGuide(){                       // 폰: 그림 아래 조작판 맨 위 / 패드: 그림 아래쪽 오른편
    if (phone.matches && aside) aside.prepend(guide); else if (row) row.appendChild(guide);
  }
  placeGuide();
  phone.addEventListener('change', () => { placeGuide(); resizeCanvas(); initRegularPolygon(state.numSides); });
  let lapsDone = 0;
  function renderGuide(){
    const items = (W.BOOTH_MISSIONS && W.BOOTH_MISSIONS.items) || [];
    const done = items.filter((_, i) => isDone(i)).length;
    const next = items.findIndex((_, i) => !isDone(i));
    guide.innerHTML = `<div class="hd"><span>🎯 미션 ${done} / ${items.length}</span><button type="button" data-a="mis">전체 미션</button></div>
      <div class="now">${next < 0 ? '🎉 미션을 모두 해냈어요!' : `<b>${next + 1}.</b> ${items[next]}`}</div>
      ${records.length ? `<div class="rec">${records.map(r => `<span>${r.name} ${r.sum}°</span>`).join('')}</div>` : ''}
      ${lapsDone || records.length ? `<div class="acts">${sumShown ? '<button type="button" data-a="sum">💡 오늘의 수학</button>' : ''}<a class="hl" href="interior/index.html">🔺 내각의 합 탐구실 ▶</a></div>` : ''}`;
  }
  guide.addEventListener('click', e => {
    const a = e.target.closest('[data-a]'); if (!a) return;
    if (a.dataset.a === 'mis' && misBox) misBox.classList.toggle('on');
    if (a.dataset.a === 'sum') showSummary();
  });

  /* ---------- 모으기 전에 예측 (2) ---------- */
  let predicted = null, predKey = null, gatherDone = false;
  const curKey = () => state.shapeMode + ':' + state.vertices.map(v => Math.round(v.x) + ',' + Math.round(v.y)).join(';');
  function needPrediction(){ return state.gatherRatio < 0.05 && predKey !== curKey(); }
  function askPrediction(then){
    const n = state.vertices.length, star = state.shapeMode === 'STAR';
    let opts = star ? [360, 540, 720, 1080] : [180, 360, 540, 720];
    const it = 180 * (n - 2);                      // 내각의 합과 헷갈리는지 보기
    if (!star && !opts.includes(it)) opts[3] = it;
    opts = [...new Set(opts)].sort((a, b) => a - b);
    const word = star ? '꺾은 각' : '외각';
    W.__bxPick = v => { predicted = v; predKey = curKey(); closeModal(); then(); };
    openModal('🤔 먼저 예측해 보세요', `<p class="bx-pq" style="font:800 24px/1.5 'Noto Sans KR',sans-serif;margin:0 0 16px;word-break:keep-all">${shapeName()}의 ${word}을 한가운데 모두 모으면<br>몇 도가 될까요?</p>
      <div class="bx-pred">${opts.map(v => `<button onclick="__bxPick(${v})">${v}°</button>`).join('')}
      <button class="wide" onclick="__bxPick(0)">모양마다 달라서 모르겠어요</button></div>`);
  }
  const origToggle = W.toggleGatherPeak;
  W.toggleGatherPeak = function(){
    if (needPrediction()) return askPrediction(() => origToggle());
    origToggle();
  };
  const origSlider = W.onGatherSliderChange;
  W.onGatherSliderChange = function(v){
    if (+v > 0 && needPrediction()){
      $('gatherSlider').value = 0; $('gatherValueLabel').textContent = '0%';
      return askPrediction(() => origToggle());
    }
    origSlider(v);
  };
  function onGathered(){
    const target = getTurnTarget();
    BOOTH.sound('win');
    if (predicted !== null && predKey === curKey()){
      const ok = predicted === target;
      BOOTH.toast(ok ? `🎯 예측 성공!<br><small>${target}°가 맞아요</small>`
                     : `${predicted ? `예측 ${predicted}°` : '예측: 모르겠어요'} → 실제 <span style="color:#ffd23f">${target}°</span><br><small>${predicted === 180 * (state.vertices.length - 2) && state.shapeMode === 'CONVEX' ? '그건 <b>내각</b>의 합이에요!' : '모양을 바꿔서 다시 해 볼까요?'}</small>`, 3200);
      if (ok) BOOTH.confetti(60);
      if (state.shapeMode !== 'STAR') mission(1);
      predicted = null;
    }
    record();
  }

  /* ---------- 각도 입력: 빠른 단추, 키보드 안 띄우기 (9) ---------- */
  const inp = $('angleInput');
  const adjRow = $('btn-preset-interior') && $('btn-preset-interior').parentElement;
  if (adjRow){
    const chips = document.createElement('div'); chips.className = 'bx-chips';
    chips.innerHTML = [30, 45, 60, 72, 90, 108, 120, 135, 144].map(v => `<button type="button" data-v="${v}">${v}°</button>`).join('') +
      '<button type="button" class="sg" data-v="sign">±<span class="w"> 부호</span></button>';
    adjRow.classList.add('bx-adj'); adjRow.after(chips);
    chips.addEventListener('click', e => {
      const b = e.target.closest('button'); if (!b) return;
      if (!['WAITING_INPUT', 'TURN_WRONG', 'OFF_TRACK_STOP'].includes(state.carStage)){ BOOTH.toast('먼저 ▶ 코너로 이동해요', 1500); return; }
      if (b.dataset.v === 'sign') inp.value = -(parseFloat(inp.value) || 0);
      else inp.value = (parseFloat(inp.value) < 0 ? -1 : 1) * +b.dataset.v;
      const go = $('btn-turn-wheel'); go.classList.remove('bx-pulse'); void go.offsetWidth; go.classList.add('bx-pulse');
    });
  }
  /* 코너에 닿으면 원래 앱이 입력칸에 focus() 해서 (1) 패드 키보드가 뜨고 (2) 폰에서는 입력칸이 위에 고정된 그림 밑으로 숨었음.
     focus 대신 입력 판 전체(입력칸·핸들 돌리기·각도 단추)가 고정 그림 바로 아래에 보이게 굴린다. 손님이 입력칸을 직접 누르면 키보드는 그대로 뜸 */
  if (inp){
    inp.focus = function(){
      const panel = $('manual-steering-panel') || inp;
      const sec = innerWidth <= 600 && document.querySelector('main > section');
      const top = sec ? sec.getBoundingClientRect().bottom + 8 : 80;
      const r = panel.getBoundingClientRect();
      // 조금만 굴려서(그림은 되도록 화면에 남게) 입력 판이 다 보이게, 판이 너무 크면 판 윗부분부터
      const need = Math.min(r.bottom, inp.getBoundingClientRect().bottom + 130);   // 입력칸 + 각도 단추 두 줄
      const dy = r.top < top ? r.top - top : (need > innerHeight - 8 ? Math.min(r.top - top, need - innerHeight + 8) : 0);
      if (dy) scrollBy({ top: dy, behavior: 'smooth' });
    };
  }
  const origPrimary = W.handlePrimaryDriveAction;
  W.handlePrimaryDriveAction = function(){
    if (state.carStage === 'WAITING_INPUT' && state.steeringMode === 'MANUAL' && inp.value.trim() === ''){
      BOOTH.toast('몇 도 꺾을까요?<br><small>아래 각도 단추를 골라 보세요</small>', 1800);
      const c = document.querySelector('.bx-chips'); if (c){ c.classList.remove('bx-pulse'); void c.offsetWidth; c.classList.add('bx-pulse'); }
      return;
    }
    origPrimary();
  };

  /* ---------- 처음 틀리면 힌트, 두 번째부터 정답 단추 (10) ---------- */
  const wrongs = {};
  const cornerKey = () => curKey() + '#' + state.activeCornerIndex;
  const origSubmit = W.submitManualAngle;
  W.submitManualAngle = function(){
    origSubmit();
    if (state.carStage === 'TURNING'){
      if (!state.isTargetAngleCorrect){ wrongs[cornerKey()] = (wrongs[cornerKey()] || 0) + 1; BOOTH.sound('no'); BOOTH.mistake && BOOTH.mistake('코너에서 꺾을 각(외각) 입력'); }
      else BOOTH.sound('ok');
    }
  };
  const snapBtn = $('text-snap-correct') && $('text-snap-correct').closest('button');
  const offBtn = $('btn-offtrack');
  const hint = document.createElement('div'); hint.className = 'bx-hint'; hint.style.display = 'none';
  hint.innerHTML = '💡 <b>힌트</b>: 꺾는 각은 <b>연장선</b>(원래 가던 방향)에서 다음 변까지의 각이에요. 한 꼭짓점에서 <b>내각 + 꺾는 각 = 180°</b><br><button type="button">연장선 보기</button>';
  hint.querySelector('button').addEventListener('click', () => { if (!state.showExtension) toggleExtension(); });
  if ($('wrong-action-buttons')) $('wrong-action-buttons').after(hint);
  function updateHint(){
    const wrongStage = ['TURN_WRONG', 'DRIVING_OFF', 'OFF_TRACK_STOP'].includes(state.carStage) ||
                       (state.carStage === 'TURNING' && !state.isTargetAngleCorrect);
    const first = wrongStage && state.steeringMode === 'MANUAL' && (wrongs[cornerKey()] || 0) < 2;
    hint.style.display = first ? '' : 'none';
    if (snapBtn) snapBtn.style.display = first ? 'none' : '';
    if (offBtn) offBtn.style.gridColumn = first ? 'span 2' : '';
  }

  /* ---------- 교과서 밖 모드: '꺾은 각' (5) ---------- */
  const opt = k => SHAPE_OPTIONS.find(o => o.key === k);
  if (opt('CONCAVE')) Object.assign(opt('CONCAVE'), { title: '오목다각형 · 👩‍🏫 선생님과 도전', desc: '교과서 밖 내용 · 들어간 꼭짓점에서는 왼쪽으로 꺾어요 → 그 꺾은 각은 −' });
  if (opt('STAR')) Object.assign(opt('STAR'), { title: '별다각형 · 👩‍🏫 선생님과 도전', desc: '교과서 밖 내용 · 두 바퀴 이상 돌아요 → 꺾은 각의 합 = 360° × 바퀴 수' });
  renderShapeMenu();
  const origSetShape = W.setShapeMode;
  W.setShapeMode = function(m){
    origSetShape(m);
    if (m !== 'CONVEX') BOOTH.toast('👩‍🏫 교과서 밖 도전!<br><small>교과서의 <b>외각</b>은 볼록다각형에서만 써요.<br>여기서는 자동차가 <b>꺾은 각</b>이라고 불러요.</small>', 4200);
  };
  const sumHead = [...document.querySelectorAll('span')].find(s => s.textContent.trim() === '외각의 크기의 합');
  function renameTick(){
    const out = state.shapeMode !== 'CONVEX';
    if (sumHead) sumHead.textContent = out ? '꺾은 각의 합' : '외각의 크기의 합';
    const g = $('btn-gather-quick');
    if (g){ const t = g.textContent; const u = out ? t.replace('외각', '꺾은 각') : t.replace('꺾은 각', '외각'); if (u !== t) g.textContent = u; }
    const f = $('feedback-status-text');
    if (f && out && f.textContent.includes('외각')) f.textContent = f.textContent.replace('외각만큼', '꺾어야 할 만큼');
    const s = $('interior-sum-line');
    if (s && out && s.textContent.includes('외각')) s.innerHTML = s.innerHTML.replace('(외각의 합)', '(꺾은 각의 합)');
  }

  /* ---------- 확인 문제 2개 맞히기 ---------- */
  const origAnswer = W.answerQuiz;
  W.answerQuiz = function(i){
    const before = quiz.score, was = quiz.answered;
    origAnswer(i);
    if (!was){ BOOTH.sound(quiz.score > before ? 'ok' : 'no'); if (quiz.score <= before && BOOTH.mistake) BOOTH.mistake('확인 문제: 외각의 합'); }
    if (quiz.score >= 2) setTimeout(() => mission(3), 600);
  };

  /* ---------- 상태 지켜보기: 완주 축하, 모으기 끝 ---------- */
  let lastStage = state.carStage;
  setInterval(() => {
    if (state.carStage === 'LAP_COMPLETE' && lastStage !== 'LAP_COMPLETE'){
      lapsDone++;
      BOOTH.confetti(120); BOOTH.sound('win');
      BOOTH.toast(`🏁 한 바퀴 완주!<br><small>${shapeName()}: 꺾은 각을 모두 더하면 <b>${getTurnTarget()}°</b><br>처음 방향으로 돌아왔어요</small>`, 3400);
      if (state.steeringMode === 'MANUAL' && state.shapeMode === 'CONVEX') setTimeout(() => mission(0), 1500);
      setTimeout(record, 1500);
    }
    lastStage = state.carStage;
    const full = state.gatherRatio >= 0.999 && state.gatherAnimTarget === null;
    if (full && !gatherDone) onGathered();
    gatherDone = full;
    updateHint();
    renameTick();
  }, 200);

  renderGuide();
  }
})();
