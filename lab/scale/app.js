(function () {
  'use strict';
  const { html, render, useState, useEffect, useLayoutEffect, useRef } = htmPreact;

  /* ───────────────────────── 기본 도구 ───────────────────────── */
  const LIMIT = { num: 18, x: 6 };          // 접시 한쪽에 올릴 수 있는 최대 개수
  const MAX_SCALES = 6;                      // 나눠 담기에 쓸 수 있는 저울 수
  const ZERO_TEMP = { left: 0, right: 0, leftX: 0, rightX: 0 };
  const rand = (a, b) => Math.floor(Math.random() * (b - a + 1)) + a;
  const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
  const sgn = n => (n < 0 ? '−' : '') + Math.abs(n);        // -3 → −3
  const signed = n => (n < 0 ? '−' : '+') + Math.abs(n);    //  3 → +3
  const weightOf = (p, s) => p.x * s + p.num;
  const cmp = (l, r, s) => { const a = weightOf(l, s), b = weightOf(r, s); return a === b ? '=' : (a > b ? '>' : '<'); };

  function fmt(p, gift) {
    const parts = [], n = Math.abs(p.x);
    // 튜토리얼의 선물 상자는 글자로 "상자", 방정식에서는 x
    if (p.x !== 0) parts.push(gift ? (p.x < 0 ? '−' : '') + (n === 1 ? '상자' : '상자 ' + n + '개') : (p.x === 1 ? 'x' : (p.x === -1 ? '−x' : sgn(p.x) + 'x')));
    if (p.num !== 0) parts.push(parts.length ? (p.num > 0 ? '+ ' : '− ') + Math.abs(p.num) : sgn(p.num));
    return parts.length ? parts.join(' ') : '0';
  }
  // 검산: 처음 식의 x 자리에 값을 넣은 모습 (예: 2×3 + 1)
  function subst(p, s) {
    const v = s < 0 ? '(' + sgn(s) + ')' : String(s), parts = [];
    if (p.x !== 0) parts.push(p.x === 1 ? v : (p.x === -1 ? '−' + v : sgn(p.x) + '×' + v));
    if (p.num !== 0) parts.push(parts.length ? (p.num > 0 ? '+ ' : '− ') + Math.abs(p.num) : sgn(p.num));
    return parts.length ? parts.join(' ') : '0';
  }
  const eqText = (l, r, s, gift) => fmt(l, gift) + ' ' + cmp(l, r, s) + ' ' + fmt(r, gift);

  /* ───────────────────────── 저장 (새로고침해도 유지) ───────────────────────── */
  const STORE_KEY = 'mathBooth_scale';   // 부스판: 원래 앱(math_scale_v2)과 섞이지 않게, 손님이 바뀌면 booth.js 가 지운다
  function loadStore() {
    const base = { stars: 0, streak: 0, solved: {}, tut: {}, muted: false, helpMode: 'auto', badges: {}, name: '', seen: {}, eqLv: {}, w2Lv: {}, w3Lv: {}, w4Lv: {}, w5Lv: {}, w6Lv: {} };
    try {
      const raw = localStorage.getItem(STORE_KEY);
      if (raw) return Object.assign(base, JSON.parse(raw));
    } catch (e) {}
    return base;
  }
  function saveStore(s) { try { localStorage.setItem(STORE_KEY, JSON.stringify(s)); } catch (e) {} }

  /* ───────────────────────── 소리 ───────────────────────── */
  const SoundFX = {
    ctx: null, muted: false,
    tone(freq, type, dur, endFreq, vol) {
      if (this.muted) return;
      try {
        if (!this.ctx) { const AC = window.AudioContext || window.webkitAudioContext; this.ctx = new AC(); }
        if (this.ctx.state === 'suspended') this.ctx.resume();
        const t = this.ctx.currentTime, osc = this.ctx.createOscillator(), gain = this.ctx.createGain();
        osc.type = type; osc.frequency.setValueAtTime(freq, t);
        if (endFreq) osc.frequency.exponentialRampToValueAtTime(endFreq, t + dur);
        gain.gain.setValueAtTime(vol || 0.15, t);
        gain.gain.exponentialRampToValueAtTime(0.001, t + dur);
        osc.connect(gain); gain.connect(this.ctx.destination);
        osc.start(); osc.stop(t + dur);
      } catch (e) {}
    },
    booth(n) { if (window.BOOTH && BOOTH.sound) { BOOTH.sound(n); return true; } return false; },   // 부스 공통 효과음 (🔊 로 끄고 켬)
    select() { if (!this.booth('tap')) this.tone(500, 'sine', 0.06, 600, 0.1); },
    drop() { if (this.booth('tap')) return; this.tone(180, 'triangle', 0.14, 70, 0.25); },
    float() { if (this.booth('tap')) return; this.tone(350, 'sine', 0.16, 650, 0.15); },
    move() { if (this.booth('tap')) return; this.tone(420, 'sine', 0.1, 580, 0.15); },
    poof() { if (this.booth('tap')) return; this.tone(520, 'sawtooth', 0.22, 120, 0.2); },
    magic() { if (this.booth('ok')) return; [440, 554, 659].forEach((f, i) => setTimeout(() => this.tone(f, 'sine', 0.2, null, 0.12), i * 70)); },
    error() { if (this.booth('no')) return; this.tone(150, 'sawtooth', 0.25, 110, 0.2); },
    win() { if (this.booth('ok')) return; [523.25, 659.25, 783.99, 1046.5].forEach((f, i) => setTimeout(() => this.tone(f, 'triangle', 0.35, null, 0.2), i * 110)); }
  };

  /* ───────────────────────── 색종이 (외부 라이브러리 없이) ───────────────────────── */
  function confetti() {
    try {
      if (window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches) return;
      const cv = document.createElement('canvas');
      cv.className = 'confetti-canvas';
      cv.width = window.innerWidth; cv.height = window.innerHeight;
      document.body.appendChild(cv);
      const c = cv.getContext('2d');
      const colors = ['#f59e0b', '#3b82f6', '#10b981', '#ef4444', '#8b5cf6', '#facc15'];
      const ps = [];
      for (let i = 0; i < 80; i++) {
        const a = -Math.PI / 2 + (Math.random() - 0.5) * 1.5, v = 6 + Math.random() * 9;
        ps.push({ x: cv.width / 2, y: cv.height * 0.6, vx: Math.cos(a) * v, vy: Math.sin(a) * v, r: 3 + Math.random() * 4, col: colors[i % colors.length], rot: Math.random() * 6 });
      }
      let frame = 0;
      (function tick() {
        c.clearRect(0, 0, cv.width, cv.height);
        ps.forEach(p => {
          p.x += p.vx; p.y += p.vy; p.vy += 0.28; p.vx *= 0.99; p.rot += 0.2;
          c.save(); c.translate(p.x, p.y); c.rotate(p.rot);
          c.globalAlpha = Math.max(0, 1 - frame / 90);
          c.fillStyle = p.col; c.fillRect(-p.r, -p.r / 2, p.r * 2, p.r);
          c.restore();
        });
        if (++frame < 90) requestAnimationFrame(tick); else cv.remove();
      })();
    } catch (e) {}
  }

  /* ───────────────────────── 문제·미션 데이터 ───────────────────────── */
  const TUTORIAL = [
    {
      title: '미션 1/5: 한쪽 접시만 건드려 보기',
      inst: '지금은 3 = 3 으로 수평이에요. 왼쪽 접시에만 추 2개를 더 올리면 어떻게 될까요?',
      sub: '아래에서 [① 대상]과 [② 개수]를 직접 고른 뒤 [③ 실행]에서 추를 올려 보세요.',
      l: { x: 0, num: 3 }, r: { x: 0, num: 3 }, secret: 1,
      check: (l, r) => l.num === 5 && r.num === 3,
      goal: { l: { x: 0, num: 5 }, r: { x: 0, num: 3 } },
      coach: (l, r) => r.num !== 3 ? '오른쪽 접시는 건드리지 않는 미션이에요. [↩ 되돌리기]를 누르고 왼쪽에만 올려 보세요.'
        : ((l.num > 5 || l.num < 3) ? '왼쪽에 정확히 2개만 더 올려서 5 > 3 을 만들어 보세요. [↩ 되돌리기]로 고칠 수 있어요.' : null),
      clear: '맞아요! 한쪽에만 추를 올리면 저울이 기울어져 등식(=)이 깨집니다.'
    },
    {
      title: '미션 2/5: 등식의 성질 1 (양변에 같은 수 더하기)',
      inst: '5 > 3 으로 기울어진 저울을 [ 5 = 5 ] 수평으로 되돌리려면, 어느 접시에 추를 몇 개 올려야 할까요?',
      sub: '기울어진 쪽을 보고 [① 대상]과 [② 개수]를 스스로 판단해 보세요.',
      l: { x: 0, num: 5 }, r: { x: 0, num: 3 }, secret: 1,
      check: (l, r) => l.num === 5 && r.num === 5,
      goal: { l: { x: 0, num: 5 }, r: { x: 0, num: 5 } },
      coach: (l, r) => l.num !== 5 ? '왼쪽은 이미 2개를 올린 상태(5)예요. 왼쪽은 그대로 두고 오른쪽을 맞춰 보세요. [↩ 되돌리기]'
        : (r.num > 5 ? '너무 많이 올려서 이번엔 반대로 기울었어요! 왼쪽에 올린 만큼만 올려야 해요. [↩ 되돌리기]'
        : (r.num < 3 ? '오른쪽에서 빼면 더 기울어져요. 추를 올려야 해요. [↩ 되돌리기]' : null)),
      clear: '성공! 양변에 같은 수를 더하면 등식은 그대로 성립합니다. (등식의 성질 1)'
    },
    {
      title: '미션 3/5: 등식의 성질 2 (양변에서 같은 수 빼기)',
      inst: '지금은 5 = 5 예요. 수평이 깨지지 않게 풍선(−1)을 달아서 [ 2 = 2 ] 를 만들어 보세요!',
      sub: '풍선(−1) 하나는 추(+1) 하나를 달고 날아가요. 어디에, 몇 개를 달아야 할까요?',
      l: { x: 0, num: 5 }, r: { x: 0, num: 5 }, secret: 1,
      check: (l, r) => l.num === 2 && r.num === 2,
      goal: { l: { x: 0, num: 2 }, r: { x: 0, num: 2 } },
      coach: (l, r) => l.num !== r.num ? '한쪽에만 풍선을 달면 저울이 기울어져요! [① 대상]을 "양변 동시"로 골라 보세요. [↩ 되돌리기]'
        : (l.num < 2 ? '너무 많이 뺐어요. 2 = 2 가 되도록 [↩ 되돌리기]로 고쳐 보세요.'
        : (l.num > 5 ? '추를 더 올렸네요. 이번엔 풍선으로 빼는 미션이에요. [↩ 되돌리기]' : null)),
      clear: '완벽해요! 양변에서 같은 수를 빼도 등식은 성립합니다. (등식의 성질 2)'
    },
    {
      title: '미션 4/5: 등식의 성질 3 (양변에 같은 수 곱하기)',
      inst: '[상자 1개 = 추 2개]로 수평이에요. 양쪽을 똑같이 3배로 늘려 [ 상자 3개 = 6 ] 을 만들어 보세요!',
      sub: '[① 대상]과 [② 개수](= 몇 배)를 고른 뒤 [배로 늘리기] 버튼을 누르세요.',
      l: { x: 1, num: 0 }, r: { x: 0, num: 2 }, secret: 2, gift: true, mul: true,
      check: (l, r) => l.x === 3 && l.num === 0 && r.x === 0 && r.num === 6,
      goal: { l: { x: 3, num: 0 }, r: { x: 0, num: 6 } },
      coach: (l, r, bal) => !bal ? '한쪽만 늘리면 저울이 기울어져요! 양쪽을 똑같이 3배 해야 해요. [↩ 되돌리기]'
        : ((l.x !== 1 || r.num !== 2) ? '수평이긴 하지만 목표는 [ 상자 3개 = 6 ] 이에요. [↩ 되돌리기] 후 정확히 3배를 해 보세요.' : null),
      clear: '좋아요! 양변에 같은 수를 곱해도 등식은 성립합니다. (등식의 성질 3)'
    },
    {
      title: '미션 5/5: 등식의 성질 4 (양변을 같은 수로 나누기)',
      inst: '왼쪽엔 [상자 2개], 오른쪽엔 [추 6개]가 있어요. 수평을 유지하면서 상자 1개의 무게를 알아내려면?',
      sub: '[빈 저울 가져오기]를 눌러 저울 2대에 똑같이 나누어 담아 보세요!',
      l: { x: 2, num: 0 }, r: { x: 0, num: 6 }, secret: 3, gift: true, split: true,
      check: (l, r) => l.x === 1 && l.num === 0 && r.x === 0 && r.num === 3,
      goal: { l: { x: 1, num: 0 }, r: { x: 0, num: 3 } },
      coach: (l, r, bal) => !bal ? '한쪽에서만 빼면 저울이 기울어져요! [↩ 되돌리기]를 누른 뒤 [빈 저울 가져오기]로 똑같이 나누어 담아 보세요.'
        : ((l.x !== 2 || r.num !== 6) ? '상자가 2개, 추가 6개인 처음 상태에서 나누어 담아야 해요. [리셋]을 눌러 보세요.' : null),
      clear: '유레카! 양변을 같은 수로 나누어도 등식은 성립합니다. (등식의 성질 4) 이제 방정식을 풀러 가요!'
    }
  ];

  const BADGES = [      // 부스판: 짧은 체험에서 받을 수 있는 배지만 남김
    { id: 'first', icon: '첫', name: '첫 정답', how: '방정식 문제를 처음으로 해결' },
    { id: 'course', icon: '완', name: '코스 완주', how: '부스 코스 5문제를 끝까지 해결' },
    { id: 'nobal', icon: '식', name: '저울 졸업', how: '부스 코스 마지막 문제를 저울 없이 한 번에 해결' },
    { id: 'streak5', icon: '5', name: '5연속 완벽', how: '틀리지 않고 ★3으로 5문제 연속 해결' },
    { id: 'equal', icon: '=', name: '등호 달인', how: '수평 만들기를 5문제 해결' },
    { id: 'star30', icon: '★', name: '별 수집가', how: '별 30개 모으기' }
  ];

  const EQ = -1;   // 등호 놀이 스테이지 번호
  const STAGES = [
    { id: EQ, name: '수평 만들기' },
    { id: 0, name: '등식의 성질', tutorial: true },
    { id: 1, name: 'Stage 1: 덧셈' },
    { id: 2, name: 'Stage 2: 곱셈' },
    { id: 3, name: 'Stage 3: 2단계' },
    { id: 4, name: '도전 1: 양변 x', adv: true },
    { id: 5, name: '도전 2: 음수 항', adv: true },
    { id: 6, name: '도전 3: 음수 해', adv: true }
  ];

  /* 등호 놀이: 미지수 없이 "= 는 양쪽이 같다는 뜻"을 저울로 익힌다.
     저울은 늘 살아 움직이고, 학생은 ▢ 자리(노란 테두리)의 추만 바꿀 수 있다.
     tap  → 추를 하나씩 올리고 내려서 수평 만들기
     pick → 추 묶음 하나를 골라 한 번에 수평 만들기 (오답에는 "= 다음엔 답" 오개념이 고르는 수를 넣는다) */
  const B = (side, idx) => ({ side, idx });
  const EQ_LEVELS = [
    { L: [3], R: [0], blank: B('right', 0), mode: 'tap' },                       // 3 = ▢
    { L: [0], R: [4], blank: B('left', 0), mode: 'tap' },                        // ▢ = 4
    { L: [2, 3], R: [0], blank: B('right', 0), mode: 'tap' },                    // 2 + 3 = ▢
    { L: [6], R: [4, 0], blank: B('right', 1), mode: 'tap' },                    // 6 = 4 + ▢
    { L: [0, 2], R: [5], blank: B('left', 0), mode: 'tap' },                     // ▢ + 2 = 5
    { L: [3, 2], R: [0], blank: B('right', 0), mode: 'tap', start: 8 },          // 너무 많이 올라가 있음 → 내리기
    { L: [4, 3], R: [2, 0], blank: B('right', 1), mode: 'pick', options: [3, 5, 7, 9] },   // 4 + 3 = 2 + ▢
    { L: [0, 2], R: [6, 1], blank: B('left', 0), mode: 'pick', options: [3, 5, 7, 9] },    // ▢ + 2 = 6 + 1
    { L: [9], R: [0, 4], blank: B('right', 0), mode: 'pick', options: [4, 5, 9, 13] },     // 9 = ▢ + 4
    { L: [4, 4], R: [0, 2], blank: B('right', 0), mode: 'pick', options: [2, 6, 8, 10] }   // 4 + 4 = ▢ + 2
  ];
  const EQ_CHECKS = 3, EQ_COUNT = EQ_LEVELS.length + EQ_CHECKS;      // 마지막 3칸은 저울 없이 식만 푸는 "확인 문제"
  const EQ_SLOTS = Array.from({ length: EQ_COUNT }, (_, i) => i);
  // 확인 문제와 자유 놀이: 묶음 고르기 문제를 계속 만든다
  function makeEqProblem(prev) {
    let p;
    for (let attempt = 0; attempt < 12; attempt++) {
      const a = rand(1, 5), b = rand(1, 5), total = a + b, c = rand(1, total - 1), ans = total - c;
      const swap = rand(0, 1) === 1, first = rand(0, 1) === 1;
      const A = [a, b], Bside = first ? [0, c] : [c, 0];
      const opts = new Set([ans, total, total + c]);                 // total: "= 다음엔 답" / total + c: 전부 더하기
      for (const d of [1, -1, 2, -2, 3]) { if (opts.size >= 4) break; if (ans + d >= 1) opts.add(ans + d); }
      p = { L: swap ? Bside : A, R: swap ? A : Bside, blank: B(swap ? 'left' : 'right', first ? 0 : 1), mode: 'pick', options: [...opts].sort((x, y) => x - y) };
      if (!prev || JSON.stringify([prev.L, prev.R]) !== JSON.stringify([p.L, p.R])) break;
    }
    return p;
  }
  // 지금 접시에 올라간 묶음별 개수 (▢ 자리는 학생이 올린 수)
  const eqTerms = (eq, side) => (side === 'left' ? eq.L : eq.R).map((t, i) => eq.blank.side === side && eq.blank.idx === i ? eq.guess : t);
  const eqSum = (eq, side) => eqTerms(eq, side).reduce((x, y) => x + y, 0);
  const eqSign = eq => { const a = eqSum(eq, 'left'), b = eqSum(eq, 'right'); return a === b ? '=' : (a > b ? '>' : '<'); };
  const eqExpr = (eq, side, filled) => (side === 'left' ? eq.L : eq.R).map((t, i) => eq.blank.side === side && eq.blank.idx === i ? (filled ? eq.guess : '▢') : t).join(' + ');

  // 스테이지별 문제 생성. 직전 문제와 같은 식은 피한다.
  function makeProblem(stage, prevInit) {
    let s, l, r;
    for (let attempt = 0; attempt < 12; attempt++) {
      s = rand(1, 4);
      if (stage === 1) { const a = rand(1, 5); l = { x: 1, num: a }; r = { x: 0, num: s + a }; }
      else if (stage === 2) { const a = rand(2, 3); l = { x: a, num: 0 }; r = { x: 0, num: a * s }; }
      else if (stage === 3) { const a = rand(2, 3), b = rand(1, 4); l = { x: a, num: b }; r = { x: 0, num: a * s + b }; }
      else if (stage === 4) { const c = rand(1, 2), a = c + rand(1, 2), b = rand(1, 4); l = { x: a, num: b }; r = { x: c, num: (a - c) * s + b }; }
      else if (stage === 5) { const a = rand(1, 3), b = rand(-4, -1), c = a > 1 ? rand(0, a - 1) : 0; l = { x: a, num: b }; r = { x: c, num: (a - c) * s + b }; }
      else { s = -rand(1, 4); const a = rand(1, 3), b = rand(1, 5), c = (a > 1 && rand(0, 1)) ? rand(1, a - 1) : 0; l = { x: a, num: b }; r = { x: c, num: (a - c) * s + b }; }
      if (stage <= 3 && rand(0, 1)) [l, r] = [r, l];      // 기본 스테이지: x가 오른쪽에 있는 식(5 = x + 2)도 절반쯤
      const same = prevInit && l.x === prevInit.l.x && l.num === prevInit.l.num && r.x === prevInit.r.x && r.num === prevInit.r.num;
      if (!same) break;
    }
    return { secret: s, l, r };
  }

  // 별: 저울을 한 번도 기울이지 않고 풀면 ★3 (양변에 똑같이 하는 것 자체를 칭찬한다)
  const starsFor = tilts => tilts === 0 ? 3 : (tilts <= 2 ? 2 : 1);

  // "직접 만든 문제" 검사: 통과하면 {l, r, secret}, 아니면 {error}
  function buildCustom(lx, lnum, rx, x) {
    [lx, lnum, rx, x] = [lx, lnum, rx, x].map(v => Math.trunc(Number(v)));
    if ([lx, lnum, rx, x].some(v => !isFinite(v))) return { error: '빈칸에 정수를 넣어 주세요.' };
    if (lx < 1 || lx > 4) return { error: '좌변의 x 개수는 1~4개로 해 주세요.' };
    if (rx < 0 || rx >= lx) return { error: '우변의 x 개수는 0 이상, 좌변보다 적어야 해요.' };
    if (x === 0 || Math.abs(x) > 6) return { error: '정답 x는 −6 ~ 6 사이(0 제외)로 해 주세요.' };
    if (Math.abs(lnum) > 9) return { error: '좌변의 숫자는 −9 ~ 9 사이로 해 주세요.' };
    const rnum = (lx - rx) * x + lnum;
    if (Math.abs(rnum) > LIMIT.num) return { error: `우변 숫자가 ${sgn(rnum)}이 되어 접시에 다 올릴 수 없어요. (최대 ${LIMIT.num}개)` };
    return { l: { x: lx, num: lnum }, r: { x: rx, num: rnum }, secret: x };
  }
  // 링크(#q=좌x,좌수,우x,우수)로 받은 문제 읽기. 도전장이면 &t=기울인 횟수&by=이름 이 붙는다.
  function parseHash() {
    const m = /[#&]q=(-?\d+),(-?\d+),(-?\d+),(-?\d+)/.exec(location.hash || '');
    if (!m) return null;
    const lx = +m[1], lnum = +m[2], rx = +m[3], rnum = +m[4];
    if (lx === rx) return null;
    const x = (rnum - lnum) / (lx - rx);
    if (!Number.isInteger(x)) return null;
    // x가 오른쪽에 더 많은 식은 좌우를 바꿔서 검사한 뒤 다시 돌려놓는다
    const flip = lx < rx;
    let p = flip ? buildCustom(rx, rnum, lx, x) : buildCustom(lx, lnum, rx, x);
    if (p.error) return null;
    if (flip) p = { l: p.r, r: p.l, secret: p.secret };
    const tt = /[#&]t=(\d)(?:&|$)/.exec(location.hash), by = /[#&]by=([^&]*)/.exec(location.hash);
    if (tt) {
      let name = '';
      try { name = decodeURIComponent(by ? by[1] : '').trim().slice(0, 12); } catch (e) {}
      p.challenge = { t: +tt[1], by: name || '친구' };
    }
    return p;
  }

  let PID = 0;   // 문제마다 고유 번호 (애니메이션 도중 문제가 바뀌어도 꼬이지 않게)
  function newGame(stage, tutIdx, prob, custom, autoHelp) {
    const step = stage === 0 && !custom ? TUTORIAL[tutIdx] : null;
    const l = step ? step.l : prob.l, r = step ? step.r : prob.r, secret = step ? step.secret : prob.secret;
    return {
      pid: ++PID, stage, tutIdx, custom: !!custom, secret,
      init: { l: { ...l }, r: { ...r } },
      left: { ...l }, right: { ...r },
      moves: 0, lastKey: null, tilts: 0,   // tilts: 수평이던 저울을 기울인 횟수 (되돌려도 남는다)
      log: [{ action: step ? step.title : (prob.challenge ? `${prob.challenge.by}의 도전장` : (custom ? '직접 만든 방정식' : '처음 주어진 방정식')), eq: eqText(l, r, secret, step && step.gift) }],
      multi: null, past: [],
      best: 0, counted: false,         // 이 문제에서 이미 받은 별 / 콤보 반영 여부
      autoHelp: autoHelp == null ? 2 : autoHelp,   // 이 문제를 시작할 때 정해진 도움 단계 (2 자세히 · 1 목표만 · 0 스스로)
      hint: 0, hintUsed: false,        // 지금 펼쳐 본 힌트 단계 / 이 문제에서 힌트를 썼는지
      opened: false,                   // 마지막에 상자 안의 값을 맞혀서 열었는지
      challenge: (!step && prob && prob.challenge) || null,
      w2: null, w3: null, w6: null,    // 월드 2 / 상자 월드(3·4·5) / 월드 6 문제 (그 월드에서만)  // 친구가 보낸 도전장 { t: 기울인 횟수, by: 이름 }
      eq: null                         // 등호 놀이 문제 (그 스테이지에서만)
    };
  }
  // lv: 0~9 는 정해진 레벨, null 은 자유 놀이
  /* 상자 월드 (3·4·5): 한 가지 엔진으로 n x + a = b 를 다룬다
     월드 3 상자 열기      x + a = b   양쪽에서 똑같이 내리기
     월드 4 똑같이 나누기   n x = b     저울 n대로 똑같이 나누기
     월드 5 두 번에 풀기    n x + a = b 내리기와 나누기를 이어서
     레벨 방식:  tap → 직접 조작 / plan → 접시가 가려진 채 식만 보고 고르기 / check → 저울 없이 x 고르기 */
  const W3 = -3, W4 = -4, W5 = -5;
  const BOX_NAME = { [W3]: '상자 열기', [W4]: '똑같이 나누기', [W5]: '두 번에 풀기' };
  const BOX_LEVELS = {
    [W3]: [
      { a: 2, x: 3, see: true },                    // x + 2 = 5 (상자 속이 보임)
      { a: 1, x: 3 },                               // x + 1 = 4
      { a: 3, x: 2 },                               // x + 3 = 5
      { bx: 'right', a: 2, x: 4 },                  // 6 = x + 2
      { a: 4, x: 5 },                               // x + 4 = 9
      { bx: 'right', a: 3, x: 3 },                  // 6 = x + 3
      { a: 3, x: 4, mode: 'plan' },                 // x + 3 = 7
      { bx: 'right', a: 2, x: 5, mode: 'plan' },    // 7 = x + 2
      { a: 5, x: 2, mode: 'plan' },                 // x + 5 = 7
      { bx: 'right', a: 4, x: 4, mode: 'plan' }     // 8 = x + 4
    ],
    [W4]: [
      { n: 2, x: 3, see: true, splitOpts: [2] },    // 2x = 6 (상자 속이 보임)
      { n: 2, x: 4, splitOpts: [2] },               // 2x = 8
      { n: 3, x: 2, splitOpts: [2, 3] },            // 3x = 6: 몇 대로 나눌지 고르기
      { bx: 'right', n: 2, x: 5, splitOpts: [2, 5] },   // 10 = 2x
      { n: 3, x: 3, splitOpts: [2, 3] },            // 3x = 9
      { bx: 'right', n: 4, x: 2, splitOpts: [2, 4] },   // 8 = 4x (2대로 두 번 나눠도 됨)
      { n: 2, x: 6, mode: 'plan' },                 // 2x = 12
      { bx: 'right', n: 3, x: 4, mode: 'plan' },    // 12 = 3x
      { n: 4, x: 3, mode: 'plan' },                 // 4x = 12
      { bx: 'right', n: 5, x: 2, mode: 'plan' }     // 10 = 5x
    ],
    [W5]: [
      { n: 2, a: 1, x: 3 },                         // 2x + 1 = 7
      { n: 2, a: 2, x: 3 },                         // 2x + 2 = 8 (나누기를 먼저 해도 됨)
      { n: 3, a: 1, x: 2 },                         // 3x + 1 = 7
      { bx: 'right', n: 2, a: 3, x: 3 },            // 9 = 2x + 3
      { n: 3, a: 2, x: 3 },                         // 3x + 2 = 11
      { bx: 'right', n: 2, a: 4, x: 3 },            // 10 = 2x + 4
      { n: 2, a: 3, x: 4, mode: 'plan' },           // 2x + 3 = 11
      { bx: 'right', n: 3, a: 1, x: 3, mode: 'plan' },  // 10 = 3x + 1
      { n: 2, a: 5, x: 3, mode: 'plan' },           // 2x + 5 = 11
      { bx: 'right', n: 4, a: 2, x: 2, mode: 'plan' }   // 10 = 4x + 2
    ]
  };
  const BOX_CHECKS = 3;
  const uniq4 = (first, cands) => { const out = [first]; for (const c of cands) { if (out.length >= 4) break; if (c > 0 && c <= 20 && !out.includes(c)) out.push(c); } return out.sort((p, q) => p - q); };
  // 지금 접시의 모습. trial: 확인 문제에서 틀린 답을 "상자가 그만큼이라면"으로 보여 줄 때
  function w3Plates(w) {
    const box = w.trial != null ? { x: 0, num: w.trial * w.N + w.A } : { x: w.N, num: w.A }, other = { x: 0, num: w.Bn };
    return w.bx === 'left' ? { l: box, r: other } : { l: other, r: box };
  }
  const w3Label = w => { const nm = BOX_NAME[w.world], L = BOX_LEVELS[w.world].length; return w.lv == null ? `${nm} · 자유 놀이` : (w.check ? `확인 문제 ${w.lv - L + 1}/${BOX_CHECKS}` : `${nm} ${w.lv + 1}/${L}`); };
  function randBox(world, prev) {
    let src;
    for (let k = 0; k < 12; k++) {
      const n = world === W3 ? 1 : (world === W4 ? rand(2, 4) : rand(2, 3));
      const x = world === W3 ? rand(1, 5) : (world === W4 ? rand(1, Math.floor(12 / n)) : rand(1, 3));
      const a = world === W4 ? 0 : (world === W3 ? rand(1, 5) : rand(1, 4));
      src = { bx: rand(0, 1) ? 'left' : 'right', n, a, x };
      if (!prev || prev.a !== a || prev.x !== x || prev.n !== n) break;
    }
    return src;
  }
  function newBoxGame(world, lv, prev) {
    const levels = BOX_LEVELS[world], fixed = lv != null && lv < levels.length, check = lv != null && lv >= levels.length && lv < levels.length + BOX_CHECKS;
    const src = { bx: 'left', n: 1, a: 0, ...(fixed ? levels[lv] : randBox(world, prev)) };
    const b = src.n * src.x + src.a, mode = check ? 'check' : (fixed ? (src.mode || 'tap') : 'plan');
    const sp = [src.n]; for (const m of [2, 3, 4, 5]) { if (sp.length >= 2) break; if (!sp.includes(m)) sp.push(m); }
    const w3 = { ...src, world, mode, b, lv: fixed || check ? lv : null, check, N: src.n, A: src.a, Bn: b, groups: 1, splitShow: null, planned: false,
      phase: check ? 'ask' : 'work', misses: 0, done: false, tried: [], triedS: [], triedX: [], attempt: null, trial: null, touched: false,
      planOpts: src.a > 0 ? uniq4(src.a, [b, src.x, src.a + 1, src.a - 1, src.a + 2]) : [],                 // b: "반대쪽 숫자만큼", x: 답과 헷갈림
      splitOpts: src.n > 1 ? (src.splitOpts || sp.sort((p, q) => p - q)) : [],
      xOpts: uniq4(src.x, [b, b - src.a, b - src.a - src.n, b - src.n, src.n, src.x + 1, src.x - 1, src.x + 2]) };   // b - a - n: 나누지 않고 빼기
    const pl = w3Plates(w3);
    const base = newGame(world, 0, { l: pl.l, r: pl.r, secret: src.x }, false, 2);
    return { ...base, w3, log: [{ action: w3Label(w3), eq: eqText(pl.l, pl.r, src.x) }] };
  }

  /* 월드 6 "식으로 풀기": 저울 대신 식을 한 줄씩 고쳐 쓴다
     scale: always → 저울이 옆에서 같이 움직임 / after → 한 줄 풀 때마다 잠깐 확인 / never → 저울 없음(틀렸을 때만 보여 줌) */
  const W6 = -6;
  const W6_LEVELS = [
    { n: 1, a: 3, x: 4, scale: 'always' },                // x + 3 = 7
    { bx: 'right', n: 1, a: 5, x: 2, scale: 'always' },   // 7 = x + 5
    { n: 2, a: 0, x: 4, scale: 'always' },                // 2x = 8
    { n: 3, a: 0, x: 3, scale: 'always' },                // 3x = 9
    { n: 2, a: 1, x: 3, scale: 'always' },                // 2x + 1 = 7
    { n: 2, a: 3, x: 2, scale: 'after' },                 // 2x + 3 = 7
    { bx: 'right', n: 3, a: 2, x: 2, scale: 'after' },    // 8 = 3x + 2
    { n: 1, a: 6, x: 5, scale: 'never' },                 // x + 6 = 11
    { n: 4, a: 0, x: 3, scale: 'never' },                 // 4x = 12
    { n: 2, a: 5, x: 4, scale: 'never' },                 // 2x + 5 = 13
    { n: 3, a: 4, x: 5, scale: 'never' },                 // 3x + 4 = 19
    { bx: 'right', n: 5, a: 2, x: 2, scale: 'never' }     // 12 = 5x + 2
  ];
  const W6_CHECKS = 3, W6_COUNT = W6_LEVELS.length + W6_CHECKS;
  const ro = n => [0, 3, 6].includes(Math.abs(n) % 10) ? '으로' : '로';      // 2로, 3으로
  const w6Plates = w => { const v = w.trial || w, box = { x: v.N, num: v.A }, other = { x: 0, num: v.Bn }; return w.bx === 'left' ? { l: box, r: other } : { l: other, r: box }; };
  // 지금 식에서 고를 수 있는 조작들: 맞는 것과, 학생들이 흔히 하는 틀린 것을 섞는다
  function w6Opts(w) {
    const { N, A, Bn } = w, o = [];
    if (A > 0) o.push({ id: 'sub', ok: true, label: `양쪽에서 ${A} 빼기` });
    if (N > 1) o.push(A % N === 0 && Bn % N === 0 ? { id: 'div', ok: true, label: `양쪽을 ${N}${ro(N)} 나누기` }
      : { id: 'div', ok: false, label: `양쪽을 ${N}${ro(N)} 나누기`, why: `지금은 ${N}${ro(N)} 똑같이 나눌 수 없어요. 먼저 x 옆의 수를 없애요.` });
    if (A > 0) o.push({ id: 'subOne', ok: false, label: `x 쪽에서만 ${A} 빼기`, why: '한쪽에서만 빼면 저울이 기울어요. = 가 깨져요.' });
    if (N > 1 && A === 0) o.push({ id: 'subN', ok: false, label: `양쪽에서 ${N} 빼기`, why: `${N}x 는 x 가 ${N}개라는 뜻이에요. 빼지 말고 나눠야 해요.` });
    if (A > 0 && Bn !== A) o.push({ id: 'subB', ok: false, label: `양쪽에서 ${Bn} 빼기`, why: `x 옆에는 ${A}만 있어요. ${A}만 빼면 돼요.` });
    if (N === 1 && A > 0) o.push({ id: 'add', ok: false, label: `양쪽에 ${A} 더하기`, why: 'x 옆의 수가 더 커져요. 없애려면 빼야 해요.' });
    if (N > 1 && A === 0 && Bn !== N) o.push({ id: 'divB', ok: false, label: `양쪽을 ${Bn}${ro(Bn)} 나누기`, why: `x 는 ${N}개예요. ${N}${ro(N)} 나눠야 x 1개가 돼요.` });
    const out = o.slice(0, 4);
    for (let i = out.length - 1; i > 0; i--) { const j = rand(0, i); [out[i], out[j]] = [out[j], out[i]]; }
    return out;
  }
  const w6Label = w => w.lv == null ? '식으로 풀기 · 자유 놀이' : (w.check ? `확인 문제 ${w.lv - W6_LEVELS.length + 1}/${W6_CHECKS}` : `식으로 풀기 ${w.lv + 1}/${W6_LEVELS.length}`);
  function newW6Game(lv, prev) {
    const fixed = lv != null && lv < W6_LEVELS.length, check = lv != null && lv >= W6_LEVELS.length && lv < W6_COUNT;
    let src = fixed ? W6_LEVELS[lv] : null;
    if (!src) for (let k = 0; k < 12; k++) {
      const n = rand(1, 4), a = n === 1 ? rand(1, 6) : rand(0, 5), x = rand(1, 5);
      src = { bx: rand(0, 1) ? 'left' : 'right', n, a, x, scale: 'never' };
      if (!prev || prev.a !== a || prev.x !== x || prev.n !== n) break;
    }
    const w6 = { bx: 'left', ...src, b: src.n * src.x + src.a, lv: fixed || check ? lv : null, check, N: src.n, A: src.a, Bn: src.n * src.x + src.a,
      misses: 0, done: false, tried: [], why: null, peek: false, trial: null };
    w6.opts = w6Opts(w6);
    const pl = w6Plates(w6);
    w6.lines = [{ eq: `${fmt(pl.l)} = ${fmt(pl.r)}`, note: null }];
    const base = newGame(W6, 0, { l: pl.l, r: pl.r, secret: src.x }, false, 2);
    return { ...base, w6, log: [{ action: w6Label(w6), eq: w6.lines[0].eq }] };
  }

  /* 월드 2 "상자 무게 재기": 모르는 것(상자)이 처음 나온다
     weigh   → 상자 반대쪽에 추를 올려 수평을 만들면 상자의 무게를 안다 (월드 1과 같은 동작)
     peel    → 상자 옆에 추가 붙어 있으면, 양쪽에서 똑같이 떼어내야 상자만의 무게를 안다
     predict → 예고된 조작을 보고 저울이 어떻게 될지 먼저 고른다 */
  const W2 = -2;
  const W2_LEVELS = [
    { bx: 'left', a: 0, x: 3 },                           // 상자 = ?
    { bx: 'right', a: 0, x: 5 },
    { bx: 'left', a: 2, x: 3 },                           // 상자 + 2: 재고 나서 떼어내기 (한쪽씩)
    { bx: 'right', a: 1, x: 4 },
    { bx: 'left', a: 3, x: 2, link: true },               // 양쪽 묶기 등장
    { bx: 'right', a: 4, x: 4, link: true },
    { bx: 'left', a: 2, x: 3, plan: { box: -2, other: -2 } },   // 예상하기
    { bx: 'right', a: 3, x: 4, plan: { box: -3, other: 0 } }
  ];
  const nextLv = (levels, done) => { for (let i = 0; i < levels.length; i++) if (!(done || {})[i]) return i; return null; };
  const w2Plates = w => { const box = { x: 1, num: w.A }, other = { x: 0, num: w.O }; return w.bx === 'left' ? { l: box, r: other } : { l: other, r: box }; };
  const w2Label = w => w.lv != null ? `상자 무게 재기 ${w.lv + 1}/${W2_LEVELS.length}` : '상자 무게 재기 · 자유 놀이';
  function newW2Game(lv, prev) {
    let src = lv != null && W2_LEVELS[lv] ? W2_LEVELS[lv] : null;
    if (!src) for (let k = 0; k < 12; k++) {       // 자유 놀이: 재고 떼어내기와 예상하기가 섞여 나온다
      const a = rand(1, 4), x = rand(1, 5), same = rand(0, 1) === 1;
      src = { bx: rand(0, 1) ? 'left' : 'right', a, x, link: true };
      if (rand(0, 2) === 0) src.plan = same ? { box: -a, other: -a } : (rand(0, 1) ? { box: -a, other: 0 } : { box: -a, other: -a - 1 });
      if (!prev || prev.a !== a || prev.x !== x) break;
    }
    const w2 = { ...src, lv: lv != null && W2_LEVELS[lv] ? lv : null, A: src.a, O: src.plan ? src.a + src.x : 0, phase: src.plan ? 'predict' : 'weigh',
      linked: false, tilts: 0, misses: 0, done: false, touched: false, shown: false, picked: null };
    const pl = w2Plates(w2);
    const base = newGame(W2, 0, { l: pl.l, r: pl.r, secret: src.x }, false, 2);
    return { ...base, w2, log: [{ action: w2Label(w2), eq: src.plan ? eqText(pl.l, pl.r, src.x) : `${fmt(src.bx === 'left' ? pl.l : pl.r)} 의 무게는?` }] };
  }
  const sign2 = (a, b) => a === b ? '=' : (a > b ? '>' : '<');
  const planTag = n => n > 0 ? '+' + n : (n < 0 ? '−' + (-n) : '그대로');
  // 월드 등록부: 이름, 기록이 저장되는 곳, 칸 수, 확인 문제가 시작되는 칸, 문제 만드는 함수
  const slots = n => Array.from({ length: n }, (_, i) => i);
  const boxReg = wd => ({ name: BOX_NAME[wd], key: 'w' + (-wd) + 'Lv', count: BOX_LEVELS[wd].length + BOX_CHECKS, chk: BOX_LEVELS[wd].length, make: (lv, prev) => newBoxGame(wd, lv, prev) });
  const REG = {
    [EQ]: { name: '수평 만들기', key: 'eqLv', count: EQ_COUNT, chk: EQ_LEVELS.length, make: (lv, prev) => newEqGame(lv, prev) },
    [W2]: { name: '상자 무게 재기', key: 'w2Lv', count: W2_LEVELS.length, chk: 99, make: (lv, prev) => newW2Game(lv, prev) },
    [W3]: boxReg(W3), [W4]: boxReg(W4), [W5]: boxReg(W5),
    [W6]: { name: '식으로 풀기', key: 'w6Lv', count: W6_COUNT, chk: W6_LEVELS.length, make: (lv, prev) => newW6Game(lv, prev) }
  };
  const LV_KEYS = Object.values(REG).map(r => r.key);
  // 첫 화면의 지도에 나오는 월드 목록 (soon: 아직 만드는 중)
  const WORLDS = [
    { id: EQ, name: '수평 만들기', sub: '= 는 양쪽이 같다는 뜻', key: 'eqLv', count: EQ_COUNT },
    { id: W2, name: '상자 무게 재기', sub: '상자는 추 몇 개만큼 무거울까', key: 'w2Lv', count: W2_LEVELS.length },
    { id: W3, name: '상자 열기', sub: 'x + 3 = 7', key: 'w3Lv', count: REG[W3].count },
    { id: W4, name: '똑같이 나누기', sub: '2x = 6', key: 'w4Lv', count: REG[W4].count },
    { id: W5, name: '두 번에 풀기', sub: '2x + 1 = 7', key: 'w5Lv', count: REG[W5].count },
    { id: W6, name: '식으로 풀기', sub: '저울 없이 한 줄씩', key: 'w6Lv', count: REG[W6].count }
  ];

  /* 부스 코스: 3~5분 안에 핵심만. 수평 → x + a = b → nx = b → nx + a = b → 저울 없이 식으로 */
  const COURSE = [
    { w: EQ, lv: 0, name: '= 의 뜻' },
    { w: W3, lv: 0, name: 'x + 2 = 5' },
    { w: W4, lv: 1, name: '2x = 8' },       // 답이 매번 3이면 생각 없이 3만 누르게 돼서 답을 3·4·2·4로 섞음
    { w: W5, lv: 2, name: '3x + 1 = 7' },
    { w: W6, lv: 9, name: '저울 없이' }        // 2x + 5 = 13, 저울은 틀렸을 때만 나온다
  ];
  const makeCourse = i => REG[COURSE[i].w].make(COURSE[i].lv, null);
  // 풀고 나서 보여 주는 교과서 말: 등식의 성질
  const LAW = {
    sub: '등식의 성질: 양변에서 같은 수를 빼도 등식은 성립해요.',
    div: '등식의 성질: 양변을 0이 아닌 같은 수로 나누어도 등식은 성립해요.'
  };
  const lawFor = (a, n) => [a > 0 ? LAW.sub : null, n > 1 ? LAW.div : null].filter(Boolean);

  const eqLabel = eq => eq.lv == null ? '수평 만들기 · 자유 놀이' : (eq.check ? `확인 문제 ${eq.lv - EQ_LEVELS.length + 1}/${EQ_CHECKS}` : `수평 만들기 ${eq.lv + 1}/${EQ_LEVELS.length}`);
  const nextEqLv = st => { for (let i = 0; i < EQ_COUNT; i++) if (!(st.eqLv || {})[i]) return i; return null; };
  function newEqGame(lv, prev) {
    const fixed = lv != null && lv < EQ_LEVELS.length, check = lv != null && lv >= EQ_LEVELS.length && lv < EQ_COUNT;
    const src = fixed ? EQ_LEVELS[lv] : makeEqProblem(prev);
    const eq = { ...src, lv: fixed || check ? lv : null, check, start: src.start || 0, guess: src.start || 0, misses: 0, done: false, tried: [], touched: false, crossed: false };
    eq.dir0 = eqSign(eq);
    const base = newGame(EQ, 0, { l: { x: 0, num: eqSum(eq, 'left') }, r: { x: 0, num: eqSum(eq, 'right') }, secret: 1 }, false, 2);
    return { ...base, eq, log: [{ action: eqLabel(eq), eq: `${eqExpr(eq, 'left')} = ${eqExpr(eq, 'right')}` }] };
  }
  const snapshot = g => ({ left: g.left, right: g.right, moves: g.moves, lastKey: g.lastKey, log: g.log, multi: g.multi });

  /* ───────────────────────── 저울 그림 ───────────────────────── */
  const BASE_W = 620, BASE_H = 380;
  const SLIM_X = 72, SLIM_W = 476;      // 폰: 팔 320px·접시 150px로 줄인 저울의 그림 범위 (72~548)
  const MINI_CROP = 90;   // 작은 저울은 위쪽 빈 공간을 잘라 내고 그린다

  function ScaleView({ left, right, secret, tilt, cleared, poof, temp = ZERO_TEMP, onItem, gift, roleTags, scale = 1, crop = 0, mark = true, fly = ZERO_TEMP, groups = null, mine = null, held = false, lock = null, sign = null, planTags = null, exprTags = null, cover = false, hl = null, seeBox = null, slim = false }) {
    const renderItems = (plate, side) => {
      const items = [];
      const opened = cleared && plate.x === 1 && plate.num === 0;
      for (let i = 0; i < Math.abs(plate.x); i++) {
        if (opened) {
          items.push(html`<div key=${side + '-open'} class="item box-x opened">${gift ? '상자' : 'x'} = ${sgn(secret)}</div>`);
        } else {
          const pos = plate.x > 0;
          const k = i - (Math.abs(plate.x) - (fly[side + 'X'] || 0));      // 0 이상이면 지금 날아가는 중
          items.push(html`<button key=${side + '-x-' + i} class=${'item ' + (gift ? 'box-gift' : (pos ? 'box-x' : 'box-neg-x')) + (k >= 0 ? ' fly' : '') + (lock === 'open' ? ' ready' : '') + (seeBox && pos ? ' see' : '')}
            style=${k >= 0 ? { animationDelay: k * 70 + 'ms' } : null}
            aria-label=${(side === 'left' ? '왼쪽' : '오른쪽') + ' 접시의 ' + (pos ? '' : '마이너스 ') + '상자'}
            onClick=${() => onItem && onItem(side, 'x')}>${gift ? '' : (pos ? 'x' : '−x')}${seeBox && pos && k < 0 && html`<span class="inside">${Array.from({ length: seeBox }, () => html`<i></i>`)}</span>`}${lock && pos && k < 0 && html`<span class=${'lock' + (lock === 'open' ? ' open' : '')}></span>`}${k >= 0 && html`<span class=${'partner ' + (pos ? 'box-neg-x up' : 'box-x down')}>${pos ? '−x' : 'x'}</span>`}</button>`);
        }
      }
      for (let i = 0; i < Math.abs(plate.num); i++) {
        const pos = plate.num > 0;
        const k = i - (Math.abs(plate.num) - (fly[side] || 0));
        const gi = groups && i >= groups[side][0] ? 1 : 0;       // 등호 놀이: 몇 번째 묶음의 추인지
        items.push(html`<button key=${side + '-n-' + i} class=${'item ' + (pos ? 'weight-pos' : 'balloon-neg') + (mark && plate.x !== 0 && k < 0 ? ' distractor' : '') + (k >= 0 ? ' fly' : '') + (gi === 1 ? ' alt' : '') + (hl && hl.side === side && hl.gi === gi ? ' pulse' : '') + (mine && mine.side === side && mine.idx === gi ? ' mine' : '')}
          style=${k >= 0 ? { animationDelay: k * 70 + 'ms' } : null}
          aria-label=${(side === 'left' ? '왼쪽' : '오른쪽') + ' 접시의 ' + (pos ? '추' : '풍선')}
          onClick=${() => onItem && onItem(side, 'num')}>${pos ? '1' : '−1'}${k >= 0 && html`<span class=${'partner ' + (pos ? 'balloon-neg up' : 'weight-pos down')}>${pos ? '−1' : '1'}</span>`}</button>`);
      }
      if (plate.q) items.push(html`<div key=${side + '-q'} class="item weight-pos q">?</div>`);      // 목표 그림: "몇 개인지 모르는 추"
      for (let i = 0; i < (temp[side] || 0); i++) items.push(html`<div key=${side + '-tb-' + i} class="item balloon-neg temp">−1</div>`);
      for (let i = 0; i < (temp[side + 'X'] || 0); i++) items.push(html`<div key=${side + '-txb-' + i} class="item box-neg-x temp">−x</div>`);
      return items;
    };
    // 물건이 올라가거나 내려가면 접시가 살짝 출렁인다 → "방금 내 조작이 여기에 반영됐다"
    const refL = useRef(null), refR = useRef(null), first = useRef(true);
    const bob = el => { try { if (el && el.animate && !(window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches)) el.animate([{ transform: 'translateY(0)' }, { transform: 'translateY(5px)' }, { transform: 'translateY(0)' }], { duration: 240, easing: 'ease-out' }); } catch (e) {} };
    useEffect(() => { if (!first.current) bob(refL.current); }, [left.x, left.num]);
    useEffect(() => { if (!first.current) bob(refR.current); first.current = false; }, [right.x, right.num]);
    const count = side => { const p = side === 'left' ? left : right; return Math.abs(p.x) + Math.abs(p.num) + (temp[side] || 0) + (temp[side + 'X'] || 0); };
    const plate = (p, side) => html`
      <div class=${'plate-wrapper ' + side} style=${{ transform: `rotate(${-tilt}deg)` }}>
        ${((fly[side] || 0) + (fly[side + 'X'] || 0)) > 0 && html`<div class="poof-effect zero">${fly[side] ? '+1 과 −1' : '+x 와 −x'} 이 만나 0!</div>`}
        ${planTags && html`<div class="plan-tag">${planTags[side]}</div>`}
        <div class="plate-load" ref=${side === 'left' ? refL : refR}>
          <div class=${'items-box' + (count(side) > 12 ? ' compact' : '')}>${cover ? html`<div class="cloth" aria-label="천으로 가려져 있음">?</div>` : renderItems(p, side)}</div>
          <div class="plate"></div>
        </div>
        <div class="plate-pillar"></div>
        ${exprTags && html`<div class="expr-tag">${exprTags[side]}</div>`}
        ${roleTags && roleTags[side] && scale >= 0.7 && html`<div class=${'plate-role-tag ' + (roleTags[side] === 'x' ? 'tag-x-goal' : 'tag-num-goal')}>
          ${roleTags[side] === 'x' ? `목표: ${gift ? '상자' : 'x'} 1개만 남기기` : '목표: 숫자만 남기기'}</div>`}
      </div>`;
    return html`
      <div class="scale-sizer" style=${{ width: (slim ? SLIM_W : BASE_W) * scale + 'px', height: (BASE_H - crop) * scale + 'px' }}>
        <div class=${'scale-area' + (slim ? ' slim' : '')} style=${{ top: -crop * scale + 'px', left: (slim ? -SLIM_X * scale : 0) + 'px', transform: `scale(${scale})` }}>
          <div class="scale-beam" style=${{ transform: `rotate(${tilt}deg)` }}>
            <div class="scale-pointer"></div>
            <div class="scale-center-cap"></div>
            ${held && html`<div class="hold-tag">저울을 잡고 있어요</div>`}
            ${plate(left, 'left')}
            ${plate(right, 'right')}
          </div>
          ${sign && html`<div key=${sign} class=${'scale-sign ' + (sign === '=' ? 'equal' : (sign === '?' ? 'unknown' : 'unequal'))}>${sign}</div>`}
          <div class="scale-stand"></div>
          <div class="scale-base"></div>
        </div>
      </div>`;
  }
  // 안내 카드 옆에 늘 보이는 "목표 그림": 글을 읽지 않아도 어떤 모습을 만들어야 하는지 보인다
  function GoalPic({ left, right, secret, gift, level }) {
    const icons = p => {
      const out = [];
      for (let i = 0; i < Math.abs(p.x); i++) out.push(html`<i class=${'gi ' + (gift ? 'gift' : 'box')}>${gift ? '' : 'x'}</i>`);
      for (let i = 0; i < Math.abs(p.num); i++) out.push(html`<i class=${'gi ' + (p.num > 0 ? 'w' : 'b')}></i>`);
      if (p.q) out.push(html`<i class="gi q">추 ?개</i>`);
      return out;
    };
    const sign = level ? '=' : cmp(left, right, secret);
    return html`
      <div class="goal-pic" aria-hidden="true">
        <span class="cap">목표</span>
        <div class="grp">${icons(left)}</div>
        <span class=${'sign-badge ' + (sign === '=' ? 'equal' : 'unequal')}>${sign}</span>
        <div class="grp">${icons(right)}</div>
      </div>`;
  }

  /* 스테이지에 처음 들어가면 보여 주는 "시범": 다른 문제가 저절로 풀리는 모습을 말 없이 반복한다 */
  const N = n => ({ x: 0, num: n }), X = (x, n) => ({ x, num: n || 0 });
  const DEMOS = {
    1: { secret: 3, frames: [
      { l: X(1, 2), r: N(5) }, { l: X(1, 2), r: N(5), fly: { left: 2, right: 2 }, ms: 1250 },
      { l: X(1), r: N(3), lock: 'open' }, { l: X(1), r: N(3), open: true, ms: 1900 }] },
    2: { secret: 3, frames: [
      { l: X(2), r: N(6) }, { l: X(1), r: N(3), split: 2, ms: 1500 },
      { l: X(1), r: N(3), lock: 'open' }, { l: X(1), r: N(3), open: true, ms: 1900 }] },
    3: { secret: 3, frames: [
      { l: X(2, 1), r: N(7) }, { l: X(2, 1), r: N(7), fly: { left: 1, right: 1 }, ms: 1250 },
      { l: X(2), r: N(6) }, { l: X(1), r: N(3), split: 2, ms: 1500 },
      { l: X(1), r: N(3), lock: 'open' }, { l: X(1), r: N(3), open: true, ms: 1900 }] },
    4: { secret: 2, frames: [
      { l: X(3, 1), r: X(1, 5) }, { l: X(3, 1), r: X(1, 5), fly: { leftX: 1, rightX: 1 }, ms: 1250 },
      { l: X(2, 1), r: N(5) }, { l: X(2, 1), r: N(5), fly: { left: 1, right: 1 }, ms: 1250 },
      { l: X(2), r: N(4) }, { l: X(1), r: N(2), split: 2, ms: 1500 },
      { l: X(1), r: N(2), lock: 'open' }, { l: X(1), r: N(2), open: true, ms: 1900 }] },
    5: { secret: 3, frames: [
      { l: X(1, -2), r: N(1) }, { l: X(1, -2), r: N(1), fly: { left: 2 }, ms: 1250 },
      { l: X(1), r: N(3), lock: 'open' }, { l: X(1), r: N(3), open: true, ms: 1900 }] },
    6: { secret: -2, frames: [
      { l: X(1, 3), r: N(1) }, { l: X(1, 3), r: N(1), fly: { left: 3, right: 1 }, temp: { right: 2 }, ms: 1250 },
      { l: X(1), r: N(-2), lock: 'open' }, { l: X(1), r: N(-2), open: true, ms: 1900 }] }
  };
  function Demo({ stage }) {
    const demo = DEMOS[stage];
    const [i, setI] = useState(0);
    const [w, setW] = useState(360);
    const box = useRef(null);
    useLayoutEffect(() => { if (box.current) setW(box.current.clientWidth); }, []);
    useEffect(() => { setI(0); }, [stage]);
    useEffect(() => {
      if (!demo) return;
      const t = setTimeout(() => setI(v => (v + 1) % demo.frames.length), demo.frames[i % demo.frames.length].ms || 1100);
      return () => clearTimeout(t);
    }, [i, stage]);
    if (!demo) return null;
    const f = demo.frames[i % demo.frames.length], s = demo.secret;
    const eq = f.eq || [fmt(f.l), cmp(f.l, f.r, s), fmt(f.r)];
    const one = (key, sc) => html`<${ScaleView} key=${key} left=${f.l} right=${f.r} secret=${s} tilt=${f.held ? 0 : tiltOf(f.l, f.r, s)} held=${!!f.held}
      cleared=${!!f.open} lock=${f.open ? null : (f.lock || (f.l.x || f.r.x ? 'closed' : null))} fly=${{ ...ZERO_TEMP, ...(f.fly || {}) }} temp=${{ ...ZERO_TEMP, ...(f.temp || {}) }}
      groups=${f.groups || null} scale=${sc} crop=${60} mark=${false} />`;
    return html`
      <div class="demo" aria-hidden="true">
        <div class="demo-eq"><span>${eq[0]}</span><span key=${eq[1]} class=${'sign-badge ' + (eq[1] === '?' ? 'unknown' : (eq[1] === '=' ? 'equal' : 'unequal'))}>${eq[1]}</span><span>${eq[2]}</span></div>
        <div class="demo-stage" ref=${box}>${f.split ? [one('a', Math.min(0.44, (w - 16) / 2 / BASE_W)), one('b', Math.min(0.44, (w - 16) / 2 / BASE_W))] : one('main', Math.min(0.62, (w - 10) / BASE_W))}</div>
        <div class="demo-dots">${demo.frames.map((_, k) => html`<span class=${k === i ? 'on' : ''}></span>`)}</div>
      </div>`;
  }

  const tiltOf = (l, r, s) => clamp((weightOf(r, s) - weightOf(l, s)) * 4, -18, 18);

  /* ───────────────────────── 앱 ───────────────────────── */
  function App() {
    const [store, setStore] = useState(loadStore);
    const [g, setG] = useState(() => { const p = parseHash(); return p ? newGame(3, 0, p, true, 1) : makeCourse(0); });
    // 부스 코스에서 지금 몇 번째 문제인지 (null: 코스 밖). 처음 온 손님은 코스 1번부터
    const [course, setCourse] = useState(() => { const st = loadStore(); return !parseHash() && ![...LV_KEYS, 'solved'].some(k => Object.keys(st[k] || {}).length) ? 0 : null; });
    const [targetSide, setTargetSide] = useState(null);
    const [stepSize, setStepSize] = useState(null);
    const [msg, setMsg] = useState(null);                 // { text, kind: 'error' | 'info' }
    const [poof, setPoof] = useState(null);
    const [temp, setTemp] = useState(ZERO_TEMP);
    const [fly, setFly] = useState(ZERO_TEMP);           // 풍선과 짝지어 날아가는 중인 물건 수
    const [animating, setAnimating] = useState(false);
    const [modal, setModal] = useState(null);             // 'custom' | 'help' | 'badges' | 'challenge' | null
    const [guess, setGuess] = useState(0);                // 상자 열기: 학생이 고른 x의 값
    const [badgeToast, setBadgeToast] = useState(null);   // 방금 받은 배지 id 목록
    const [challengeLink, setChallengeLink] = useState('');
    const [intro, setIntro] = useState(null);
    const [askReset, setAskReset] = useState(false);      // 초기화: 한 번 더 눌러야 지워진다
    const [rv, setRv] = useState(null);                   // 성공 장면에서 지금 옮겨 적는 칸 번호             // 시범을 보여 줄 스테이지 번호
    const [showNote, setShowNote] = useState(false);
    // 처음 온 학생은 바로 1레벨부터, 해 본 적이 있으면 지도부터
    const [view, setView] = useState(() => { const st = loadStore(); return !parseHash() && [...LV_KEYS, 'solved'].some(k => Object.keys(st[k] || {}).length) ? 'map' : 'play'; });
    const [form, setForm] = useState({ lx: 2, lnum: 1, rx: 0, x: 3 });
    const [shareLink, setShareLink] = useState('');
    const [box, setBox] = useState({ w: 700, h: 400 });   // 저울을 그릴 수 있는 실제 공간
    const [narrow, setNarrow] = useState(() => window.innerWidth <= 900);
    const stageRef = useRef(null);
    const pidRef = useRef(g.pid); pidRef.current = g.pid;
    const undoRef = useRef(null), closeRef = useRef(null);

    useEffect(() => { saveStore(store); SoundFX.muted = !!store.muted; }, [store]);
    // 폰: 레벨 줄이 옆으로 넘치면 지금 레벨이 보이게 굴린다
    useEffect(() => { const el = document.querySelector('.lv-strip .lv.on'), bar = el && el.parentElement; if (bar && bar.scrollWidth > bar.clientWidth) bar.scrollLeft = el.offsetLeft - bar.clientWidth / 2 + el.offsetWidth / 2; }, [g.pid, view]);

    // 저울 영역의 실제 크기를 재서 배율을 정한다 (폭·높이 둘 다 넘치지 않게)
    useLayoutEffect(() => {
      const el = stageRef.current; if (!el) return;
      const measure = () => { setBox({ w: el.clientWidth, h: el.clientHeight }); setNarrow(window.innerWidth <= 900); };
      measure();
      let ro = null;
      if (window.ResizeObserver) { ro = new ResizeObserver(measure); ro.observe(el); }
      window.addEventListener('resize', measure);
      return () => { if (ro) ro.disconnect(); window.removeEventListener('resize', measure); };
    }, []);

    useEffect(() => {
      const onKey = e => {
        if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'z' && !/input|textarea/i.test(e.target.tagName)) { e.preventDefault(); undoRef.current && undoRef.current(); }
        if (e.key === 'Escape') { setModal(null); setShowNote(false); closeRef.current && closeRef.current(); }
      };
      const onHash = () => { const p = parseHash(); if (p) { setModal(null); startGame(newGame(3, 0, p, true, 1)); } };   // 열어 둔 채로 다른 문제 링크를 붙여 넣은 경우
      window.addEventListener('keydown', onKey);
      window.addEventListener('hashchange', onHash);
      return () => { window.removeEventListener('keydown', onKey); window.removeEventListener('hashchange', onHash); };
    }, []);

    /* ── 지금 상태에서 계산되는 값들 ── */
    const step = g.stage === 0 && !g.custom ? TUTORIAL[g.tutIdx] : null;
    const gift = !!(step && step.gift);
    const { left, right, secret, multi } = g;
    const lW = weightOf(left, secret), rW = weightOf(right, secret);
    const balanced = lW === rW;
    const hasBoxes = g.init.l.x !== 0 || g.init.r.x !== 0;
    const solvedForm = (left.x === 1 && left.num === 0 && right.x === 0) || (right.x === 1 && right.num === 0 && left.x === 0);
    const isEq = g.stage === EQ && !!g.eq;
    const isW2 = g.stage === W2 && !!g.w2;
    const isW3 = (g.stage === W3 || g.stage === W4 || g.stage === W5) && !!g.w3;     // 상자 월드(3·4·5)
    const isW6 = g.stage === W6 && !!g.w6;
    const slimS = box.w < 560;      // 폰: 저울을 날씬하게 그려 더 크게
    const simple = isEq || isW2 || isW3 || isW6;          // 새 방식(월드): 화면을 단순하게 쓴다
    const mini = isEq ? g.eq : (isW2 ? g.w2 : (isW3 ? g.w3 : (isW6 ? g.w6 : null)));
    const atGoal = !simple && !step && !multi && !animating && balanced && solvedForm;
    const awaiting = atGoal && !g.opened;        // x 상자 1개만 남음 → 값을 맞혀야 상자가 열린다
    const cleared = simple ? mini.done : !multi && !animating && (step ? step.check(left, right) : (atGoal && g.opened));
    const checkText = `${subst(g.init.l, secret)} = ${subst(g.init.r, secret)} → ${sgn(weightOf(g.init.l, secret))} = ${sgn(weightOf(g.init.r, secret))} ✔`;
    // 도움 단계: 같은 스테이지를 풀수록 자동으로 줄어든다 (처음 3문제 자세히 → 다음 3문제 목표만 → 이후 스스로)
    const autoHelpFor = st => { const n = store.solved[st] || 0; return n < 3 ? 2 : (n < 6 ? 1 : 0); };
    const baseHelp = step ? 2 : (store.helpMode === 'full' ? 2 : (store.helpMode === 'none' ? 0 : g.autoHelp));
    const help = Math.min(2, baseHelp + g.hint);
    const earned = step ? 3 : isEq ? (g.eq.misses === 0 ? 3 : (g.eq.misses === 1 ? 2 : 1))
      : isW3 || isW6 ? (mini.misses === 0 ? 3 : (mini.misses === 1 ? 2 : 1))
      : isW2 ? (g.w2.plan ? (g.w2.misses === 0 ? 3 : (g.w2.misses === 1 ? 2 : 1)) : (g.w2.link ? starsFor(g.w2.tilts) : 3)) : Math.min(g.hintUsed ? 2 : 3, starsFor(g.tilts));
    const tools = {
      x: g.custom || g.stage >= 4,
      split: g.custom || g.stage >= 2 || !!(step && step.split),
      negate: g.custom || g.stage >= 4,
      mul: !!(step && step.mul)
    };
    const locked = !!multi || cleared || animating || awaiting;
    const ready = !!targetSide && !!stepSize && !animating;

    const say = (text, kind) => setMsg({ text, kind: kind || 'error' });
    const fail = text => { SoundFX.error(); say(text, 'error'); try { window.BOOTH && BOOTH.mistake && BOOTH.mistake(String(text).replace(/\d+/g, '□')); } catch (e) {} };   // 선생님 통계(guest.js): 숫자는 □로 묶어 같은 실수끼리 모이게
    const clearSel = () => { setTargetSide(null); setStepSize(null); };
    const resetFx = () => { setTemp(ZERO_TEMP); setFly(ZERO_TEMP); setPoof(null); setAnimating(false); };

    // 상태를 바꿀 때마다 직전 상태를 쌓아 둔다 → [↩ 되돌리기]
    const commit = fields => setG(cur => ({ ...cur, past: [...cur.past, snapshot(cur)].slice(-80), hint: 0, ...fields }));   // 한 단계 진행하면 펼친 힌트는 다시 접힌다
    const showHint = () => { SoundFX.select(); setG(cur => ({ ...cur, hint: cur.hint + 1, hintUsed: true })); };
    const startGame = next => { resetFx(); clearSel(); setMsg(null); setGuess(0); setG(next); };

    const goStage = id => { if (DEMOS[id] && !store.seen[id]) setIntro(id); startGameFor(id); };
    const closeIntro = () => { if (intro != null) setStore(s => ({ ...s, seen: { ...s.seen, [intro]: true } })); setIntro(null); };
    const startGameFor = id => startGame(id === EQ ? newEqGame(nextEqLv(store)) : id === 0 ? newGame(0, 0) : newGame(id, 0, makeProblem(id, null), false, autoHelpFor(id)));
    const enterWorld = id => { const r = REG[id]; setCourse(null); startGame(r.make(nextLv(slots(r.count), store[r.key]))); setView('play'); };
    const playLevel = i => { setCourse(null); startGame(REG[g.stage].make(i, mini)); };
    const startCourse = i => { setCourse(i); startGame(makeCourse(i)); setView('play'); };
    const newProblem = () => {
      if (course != null) {     // 부스 코스: 다음 문제로, 끝나면 완주 화면
        if (course + 1 < COURSE.length) return startCourse(course + 1);
        setCourse(null); setView('map'); setModal('courseDone'); SoundFX.booth('win');
        grantBadges(['course']);
        try { window.BOOTH && BOOTH.stamp('scale', '양팔저울 방정식'); } catch (e) {}
        return;
      }
      if (simple) {     // 다음 레벨로. 마지막 레벨을 깨면 지도로 돌아간다
        const total = REG[g.stage].count;
        if (mini.lv != null && mini.lv + 1 >= total) { setView('map'); return playLevel(null); }
        return playLevel(mini.lv != null ? mini.lv + 1 : null);
      }
      const st = g.stage <= 0 ? 3 : g.stage; startGame(newGame(st, 0, makeProblem(st, g.custom ? null : g.init), false, autoHelpFor(st))); };
    const handleNext = () => {
      if (step) { if (g.tutIdx < TUTORIAL.length - 1) startGame(newGame(0, g.tutIdx + 1)); else goStage(1); }
      else newProblem();
    };
    const handleReset = () => {
      SoundFX.float(); resetFx(); clearSel(); setMsg(null); setGuess(0);
      setG(cur => ({ ...cur, left: { ...cur.init.l }, right: { ...cur.init.r }, moves: 0, lastKey: null, multi: null, past: [], log: [cur.log[0]], opened: false, tilts: 0 }));
    };
    const handleUndo = () => {
      if (animating || !g.past.length) return;
      SoundFX.move(); clearSel(); setMsg(null);
      setG(cur => { if (!cur.past.length) return cur; const prev = cur.past[cur.past.length - 1]; return { ...cur, ...prev, past: cur.past.slice(0, -1) }; });
    };
    undoRef.current = handleUndo; closeRef.current = closeIntro;

    // 상자 열기: 값을 맞히면 열리고, 처음 식에 넣어 검산한 결과를 보여 준다
    const tryOpen = () => {
      if (!awaiting) return;
      if (guess === secret) { SoundFX.magic(); setMsg(null); setG(cur => ({ ...cur, opened: true })); }
      else fail(`x = ${sgn(guess)} ? 아직 아니에요. 상자 반대쪽 접시에 무엇이 남았는지 다시 살펴보세요!`);
    };

    /* ── 배지 ── */
    const grantBadges = ids => {
      const fresh = ids.filter(id => !store.badges[id] && BADGES.some(b => b.id === id));
      if (!fresh.length) return;
      setStore(s => ({ ...s, badges: { ...s.badges, ...Object.fromEntries(fresh.map(id => [id, true])) } }));
      setBadgeToast(prev => [...new Set([...(prev || []), ...fresh])]);
    };
    useEffect(() => {      // 기록에서 저절로 정해지는 배지
      const total = Object.values(store.solved).reduce((a, b) => a + b, 0), ids = [];
      if (TUTORIAL.every((_, i) => store.tut[i])) ids.push('tutor');
      if (total >= 1) ids.push('first');
      if (store.streak >= 5) ids.push('streak5');
      if (store.streak >= 10) ids.push('streak10');
      if ((store.solved[6] || 0) >= 3) ids.push('neg');
      if ((store.solved[EQ] || 0) >= 5) ids.push('equal');
      if ([1, 2, 3, 4, 5, 6].every(i => store.solved[i])) ids.push('all');
      if (store.stars >= 30) ids.push('star30');
      grantBadges(ids);
    }, [store.stars, store.streak, store.solved, store.tut]);
    useEffect(() => { if (!badgeToast) return; const t = setTimeout(() => setBadgeToast(null), 2600); return () => clearTimeout(t); }, [badgeToast]);
    // 도전장을 열었을 때 한 번 알려 준다
    useEffect(() => { if (g.challenge) say(`${g.challenge.by}의 도전장! 저울을 ${g.challenge.t === 0 ? '한 번도 기울이지 않고' : g.challenge.t + '번만 기울이고'} 풀었대요. 나도 할 수 있을까요?`, 'info'); }, [g.pid]);

    /* ── 클리어 처리: 별·콤보는 문제당 한 번만 ── */
    useEffect(() => {
      if (!cleared) return;
      SoundFX.win();
      if (earned === 3) confetti();
      if (step) {
        if (!store.tut[g.tutIdx]) setStore(s => ({ ...s, stars: s.stars + 3, tut: { ...s.tut, [g.tutIdx]: true } }));
        return;
      }
      if (course === COURSE.length - 1 && isW6 && g.w6.misses === 0) grantBadges(['nobal']);
      if (simple && mini.lv != null) { const key = REG[g.stage].key, lv = mini.lv; setStore(s => ({ ...s, [key]: { ...s[key], [lv]: Math.max((s[key] || {})[lv] || 0, earned) } })); }
      const ev = [];
      if (g.challenge) { ev.push('challenger'); if (g.tilts <= g.challenge.t) ev.push('beat'); }
      if (!g.custom && !simple && baseHelp === 0 && !g.hintUsed) ev.push('solo');
      if (ev.length) grantBadges(ev);
      if (g.custom) return;                       // 직접 만든 문제·도전장은 연습용 (별 없음)
      const gain = Math.max(0, earned - g.best);
      const first = !g.counted;
      if (gain || first) {
        setStore(s => ({
          ...s, stars: s.stars + gain,
          streak: first ? (earned === 3 ? s.streak + 1 : 0) : s.streak,
          solved: first ? { ...s.solved, [g.stage]: (s.solved[g.stage] || 0) + 1 } : s.solved
        }));
        setG(cur => cur.pid !== g.pid ? cur : { ...cur, best: Math.max(cur.best, earned), counted: true });
      }
    }, [cleared, g.pid]);

    /* ── 조작: 더하기 / 풍선 달아 빼기 ── */
    const handleAction = (type, dir, forceSide, forceStep) => {
      if (locked) return;
      setMsg(null);
      const side = forceSide || targetSide, n = forceStep || stepSize;
      if (!side || !n) return fail('먼저 아래에서 [① 대상(어느 접시)]과 [② 개수(몇 개)]를 골라 주세요!');
      const onL = side !== 'right', onR = side !== 'left';
      const amount = dir * n;
      const nextL = onL ? { ...left, [type]: left[type] + amount } : left;
      const nextR = onR ? { ...right, [type]: right[type] + amount } : right;

      if (Math.abs(nextL[type]) > LIMIT[type] || Math.abs(nextR[type]) > LIMIT[type])
        return fail(`접시가 꽉 찼어요! ${type === 'x' ? '상자는' : '추와 풍선은'} 한 접시에 ${LIMIT[type]}개까지만 올릴 수 있어요.`);
      if (hasBoxes && nextL.x === 0 && nextR.x === 0)
        return fail(`앗! 주인공인 ${gift ? '상자' : 'x 상자'}까지 전부 없애면 무게를 구할 수 없어요!`);

      const key = `${side}-${type}-${dir > 0 ? 'pos' : 'neg'}`;
      const sideLabel = side === 'both' ? '양변에' : (side === 'left' ? '좌변에만' : '우변에만');
      const itemLabel = type === 'x' ? (n === 1 ? 'x' : n + 'x') : String(n);
      const action = type === 'x'
        ? `${sideLabel} ${itemLabel} ${dir > 0 ? '더하기 (+)' : '빼기 (−)'}`
        : `${sideLabel} ${itemLabel} ${dir > 0 ? '더하기 (+)' : '빼기 (풍선 −)'}`;

      // 양변에 같은 조작을 해서 한쪽의 항이 사라졌다면 → '이항'과 같은 결과임을 알려 준다
      let note = null;
      if (side === 'both' && hasBoxes && !step && g.stage >= 4) {      // 이항 설명은 도전 스테이지에서만
        const term = v => type === 'x' ? ((v < 0 ? '−' : '+') + (Math.abs(v) === 1 ? '' : Math.abs(v)) + 'x') : signed(v);
        if (left[type] !== 0 && nextL[type] === 0 && left[type] === -amount) note = `이항과 같아요: 좌변의 ${term(left[type])} → 우변에서는 ${term(amount)}`;
        else if (right[type] !== 0 && nextR[type] === 0 && right[type] === -amount) note = `이항과 같아요: 우변의 ${term(right[type])} → 좌변에서는 ${term(amount)}`;
      }
      const fields = {
        left: nextL, right: nextR,
        moves: g.lastKey === key ? g.moves : g.moves + 1, lastKey: key,
        tilts: g.tilts + (balanced && weightOf(nextL, secret) !== weightOf(nextR, secret) ? 1 : 0),
        log: [...g.log, { action, eq: eqText(nextL, nextR, secret, gift), note }]
      };
      clearSel();

      // 추(+)와 풍선(−)이 만나는 경우: 풍선이 추를 하나씩 달고 날아간 뒤에 식이 바뀐다
      const pairs = old => ((old > 0 && amount < 0) || (old < 0 && amount > 0)) ? Math.min(Math.abs(old), n) : 0;
      const cL = onL ? pairs(left[type]) : 0, cR = onR ? pairs(right[type]) : 0;
      if (cL || cR) {
        const pid = g.pid, K = type === 'x' ? 'X' : '';
        setAnimating(true); SoundFX.float();
        setFly({ ...ZERO_TEMP, ['left' + K]: cL, ['right' + K]: cR });
        // 짝이 없는 풍선은 접시에 매달린 채 기다린다
        if (dir < 0) setTemp({ ...ZERO_TEMP, ['left' + K]: onL ? n - cL : 0, ['right' + K]: onR ? n - cR : 0 });
        setTimeout(() => {
          if (pidRef.current !== pid) return;         // 그 사이 다른 문제로 넘어갔으면 무시
          setFly(ZERO_TEMP); setTemp(ZERO_TEMP); setAnimating(false);
          commit(fields);
        }, 1200);
        return;
      }
      if (amount > 0) SoundFX.drop(); else SoundFX.float();
      commit(fields);
    };

    // 접시 위 물건을 직접 누르면 그 접시에서만 1개가 빠진다
    const handleItemClick = (side, type) => {
      if (locked || simple) return;
      if (type === 'x' && !tools.x) return fail('상자는 눌러서 그냥 없앨 수 없어요! ' + (tools.split ? '빈 저울을 가져와 나누어 담아 보세요.' : '숫자 쪽을 조작해 보세요.'));
      const v = (side === 'left' ? left : right)[type];
      handleAction(type, v > 0 ? -1 : 1, side, 1);
    };

    // 배로 늘리기 (등식의 성질 3)
    const handleMultiply = () => {
      if (locked) return;
      setMsg(null);
      if (!targetSide || !stepSize) return fail('먼저 [① 대상]과 [② 개수(몇 배)]를 골라 주세요!');
      if (stepSize === 1) return fail('1배는 그대로예요. 2 이상을 골라 보세요.');
      const k = stepSize, onL = targetSide !== 'right', onR = targetSide !== 'left';
      const mul = p => ({ x: p.x * k, num: p.num * k });
      const nextL = onL ? mul(left) : left, nextR = onR ? mul(right) : right;
      if ([nextL, nextR].some(p => Math.abs(p.x) > LIMIT.x || Math.abs(p.num) > LIMIT.num)) return fail('그렇게 늘리면 접시에 다 올릴 수 없어요! 더 작은 수를 골라 보세요.');
      const key = `${targetSide}-mul`;
      SoundFX.magic(); clearSel();
      commit({
        left: nextL, right: nextR, moves: g.lastKey === key ? g.moves : g.moves + 1, lastKey: key,
        tilts: g.tilts + (balanced && weightOf(nextL, secret) !== weightOf(nextR, secret) ? 1 : 0),
        log: [...g.log, { action: `${targetSide === 'both' ? '양변을' : (targetSide === 'left' ? '좌변만' : '우변만')} ${k}배로 늘리기 (×${k})`, eq: eqText(nextL, nextR, secret, gift) }]
      });
    };

    // 양변에 −1 곱하기: 추 ↔ 풍선이 모두 뒤집힌다
    const handleNegate = () => {
      if (locked) return;
      setMsg(null);
      const neg = p => ({ x: -p.x || 0, num: -p.num || 0 });
      const nextL = neg(left), nextR = neg(right);
      SoundFX.magic(); clearSel();
      commit({
        left: nextL, right: nextR, moves: g.lastKey === 'negate' ? g.moves : g.moves + 1, lastKey: 'negate',
        log: [...g.log, { action: '양변에 −1 곱하기 (부호 뒤집기)', eq: eqText(nextL, nextR, secret, gift) }]
      });
    };

    /* ── 등호 놀이 ── */
    const withEq = (cur, eq, logItem) => ({ ...cur, eq, left: { x: 0, num: eqSum(eq, 'left') }, right: { x: 0, num: eqSum(eq, 'right') }, log: logItem ? [...cur.log, logItem] : cur.log });
    const eqLine = eq => ({ action: '수평!', eq: `${eqExpr(eq, 'left', true)} = ${eqExpr(eq, 'right', true)}` });
    const eqStep = d => {           // 추를 하나 올리거나 내린다 → 저울이 바로 움직인다
      if (!isEq || g.eq.done || g.eq.mode !== 'tap') return;
      if (d > 0) SoundFX.drop(); else SoundFX.float();
      setG(cur => {
        const e0 = cur.eq; if (!e0 || e0.done) return cur;
        const guess = clamp(e0.guess + d, 0, 12); if (guess === e0.guess) return cur;
        const eq = { ...e0, guess, touched: true }, sgnNow = eqSign(eq);
        if (sgnNow === '=') eq.done = true;
        else if (sgnNow !== e0.dir0 && !e0.crossed) { eq.misses = e0.misses + 1; eq.crossed = true; }     // 수평을 지나쳐 반대로 기울었다
        else if (sgnNow === e0.dir0) eq.crossed = false;
        return withEq(cur, eq, eq.done ? eqLine(eq) : null);
      });
    };
    const eqPick = n => {           // 추 묶음 하나를 골라 올린다
      if (!isEq || g.eq.done || g.eq.mode !== 'pick' || g.eq.guess !== 0 || g.eq.tried.includes(n)) return;
      const pid = g.pid, right = eqSign({ ...g.eq, guess: n }) === '=';
      if (right) SoundFX.drop(); else SoundFX.error();
      setG(cur => {
        const e0 = cur.eq; if (!e0 || e0.done) return cur;
        const eq = { ...e0, guess: n, touched: true, done: right, misses: e0.misses + (right ? 0 : 1), tried: right ? e0.tried : [...e0.tried, n] };
        return withEq(cur, eq, right ? eqLine(eq) : { action: `추 ${n}개를 올려 봄`, eq: `${eqExpr(eq, 'left', true)} ${eqSign(eq)} ${eqExpr(eq, 'right', true)}` });
      });
      // 틀린 묶음은 기울어진 모습을 잠깐 보여 준 뒤 도로 내려온다
      if (!right) setTimeout(() => setG(cur => cur.pid !== pid || !cur.eq || cur.eq.done ? cur : withEq(cur, { ...cur.eq, guess: 0 })), 1500);
    };
    const eqRetry = () => { SoundFX.float(); setG(cur => !cur.eq || cur.eq.done ? cur : withEq(cur, { ...cur.eq, guess: cur.eq.start, crossed: false })); };
    const eqNow = isEq ? { a: eqSum(g.eq, 'left'), b: eqSum(g.eq, 'right'), sign: eqSign(g.eq) } : null;
    const eqWhy = isEq ? `왼쪽 ${eqNow.a}, 오른쪽 ${eqNow.b} → 양쪽이 같으니까 = 를 써요.` : '';
    const eqClearText = isEq ? `수평! ${eqExpr(g.eq, 'left', true)} = ${eqExpr(g.eq, 'right', true)}` : '';
    // 성공하면 방금 만든 저울이 식으로 한 칸씩 옮겨 적힌다 (왼쪽 묶음들 → 부호 → 오른쪽 묶음들)
    const rvTotal = isEq ? g.eq.L.length + g.eq.R.length + 1 : 0;
    useEffect(() => {
      if (!isEq || !g.eq.done) { setRv(null); return; }
      if (window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches) { setRv(rvTotal); return; }
      let k = 0; setRv(0);
      const t = setInterval(() => { k++; SoundFX.select(); setRv(k); if (k >= rvTotal) clearInterval(t); }, 520);
      return () => clearInterval(t);
    }, [isEq && g.eq.done, g.pid]);
    const revealing = isEq && g.eq.done && (rv == null || rv < rvTotal);
    const tk = k => rv == null || !isEq || !g.eq.done ? '' : (k < rv ? '' : (k === rv ? ' now' : ' dim'));
    const eqHide = isEq && g.eq.check && g.eq.guess === 0 && !g.eq.done;                       // 확인 문제: 고르기 전에는 저울이 없다
    const eqCover = isEq && !g.eq.check && g.eq.mode === 'pick' && g.eq.guess === 0 && !g.eq.done;   // 식 먼저: 고르기 전에는 접시가 가려져 있다
    const eqShownSign = isEq ? (eqHide || eqCover ? '?' : eqNow.sign) : null;
    const eqSide = (side, base) => (side === 'left' ? g.eq.L : g.eq.R).map((t, i) => html`<span key=${i} class=${'tok' + (base == null ? '' : tk(base + i))}>${i > 0 ? ' + ' : ''}${g.eq.blank.side === side && g.eq.blank.idx === i ? html`<span class="blank-box">${g.eq.guess || '\u00a0'}</span>` : t}</span>`);
    const eqHl = isEq && g.eq.done && rv != null && rv < rvTotal && rv !== g.eq.L.length ? (rv < g.eq.L.length ? { side: 'left', gi: rv } : { side: 'right', gi: rv - g.eq.L.length - 1 }) : null;
    const reg = simple ? REG[g.stage] : null, lvList = reg ? slots(reg.count) : [], lvDone = (reg && store[reg.key]) || {};
    const chkFrom = reg ? reg.chk : 99;      // 이 칸부터는 "확인 문제"
    const lvOpen = nextLv(lvList, lvDone);     // 아직 못 깬 첫 레벨 (다 깼으면 null)

    /* ── 월드 2: 상자 무게 재기 ── */
    const withW2 = (cur, w, logItem) => { const pl = w2Plates(w); return { ...cur, w2: w, left: pl.l, right: pl.r, log: logItem ? [...cur.log, logItem] : cur.log }; };
    // side: 'box'(상자 쪽) | 'other'(반대쪽). 묶기가 켜져 있으면 양쪽이 같이 움직인다
    const w2Step = (side, d) => {
      if (!isW2 || g.w2.done || g.w2.phase === 'predict') return;
      if (g.w2.phase === 'weigh' && side !== 'other') return;
      if (d > 0) SoundFX.drop(); else SoundFX.float();
      setMsg(null);
      setG(cur => {
        const w = cur.w2; if (!w || w.done) return cur;
        const both = w.phase === 'peel' && w.linked;
        const A = w.A + (both || side === 'box' ? d : 0), O = w.O + (both || side === 'other' ? d : 0);
        if (A < 0 || O < 0 || A > 8 || O > 12) return cur;
        const was = w.O === w.x + w.A, now = O === w.x + A;
        const n = { ...w, A, O, touched: true };
        let line = null;
        if (w.phase === 'weigh' && now) {          // 수평! 상자(와 옆의 추)의 무게를 알았다
          if (A === 0) n.done = true; else n.phase = 'peel';
          line = { action: `반대쪽에 추 ${O}개 → 수평`, eq: eqText(w2Plates(n).l, w2Plates(n).r, w.x) };
        } else if (w.phase === 'peel') {
          if (was && !now) n.tilts = w.tilts + 1;
          if (now && A === 0) { n.done = true; line = { action: `양쪽에서 ${w.a}개 내리기`, eq: `x = ${w.x}` }; }
        }
        return withW2(cur, n, line);
      });
    };
    const w2Link = () => { SoundFX.select(); setG(cur => cur.w2 ? { ...cur, w2: { ...cur.w2, linked: !cur.w2.linked, touched: true } } : cur); };
    const w2After = w => ({ A: w.a + w.plan.box, O: w.a + w.x + w.plan.other });
    const w2Predict = pick => {         // 먼저 고르면, 예고된 조작이 실제로 일어난다
      if (!isW2 || g.w2.phase !== 'predict' || g.w2.shown) return;
      const w0 = g.w2, nx = w2After(w0);
      const lw = w0.bx === 'left' ? w0.x + nx.A : nx.O, rw = w0.bx === 'left' ? nx.O : w0.x + nx.A, right = pick === sign2(lw, rw);
      if (right) SoundFX.drop(); else SoundFX.error();
      setG(cur => { const w = cur.w2; if (!w || w.shown) return cur;
        const n = { ...w, ...nx, shown: true, picked: pick, done: right, misses: w.misses + (right ? 0 : 1) }, pl = w2Plates(n);
        return withW2(cur, n, { action: `내 예상: ${pick === '=' ? '수평 그대로' : (pick === '>' ? '왼쪽이 내려간다' : '오른쪽이 내려간다')} → ${right ? '맞음' : '틀림'}`, eq: eqText(pl.l, pl.r, w.x) }); });
    };
    const w2Retry = () => { SoundFX.float(); setG(cur => { const w = cur.w2; if (!w || w.done) return cur;
      return withW2(cur, w.plan ? { ...w, A: w.a, O: w.a + w.x, shown: false, picked: null } : { ...w, A: w.a, O: 0, phase: 'weigh', linked: false }); }); };
    const w2Bal = isW2 && g.w2.O === g.w2.x + g.w2.A;
    const w2Sign = isW2 ? cmp(left, right, secret) : null;
    const w2Same = isW2 && g.w2.plan && g.w2.plan.box === g.w2.plan.other;
    const w2Why = !isW2 ? '' : g.w2.plan ? (w2Same ? '양쪽에서 똑같이 내리면 수평 그대로예요.' : '양쪽에 다르게 하면 기울어요.')
      : (g.w2.a === 0 ? `반대쪽에 추 ${g.w2.x}개를 올리니 수평 → x = ${g.w2.x}` : `x + ${g.w2.a} = ${g.w2.x + g.w2.a} → 양쪽에서 ${g.w2.a}개 내리기 → x = ${g.w2.x}`);
    const w2ClearText = !isW2 ? '' : g.w2.plan ? `맞아요! ${fmt(left)} ${w2Sign} ${fmt(right)}` : `상자의 무게를 알아냈어요! x = ${g.w2.x}`;
    const w2TagFor = side => planTag(g.w2.plan[side === g.w2.bx ? 'box' : 'other']);
    // 저울에 넘길 월드 2 전용 설정
    const w2Sv = !isW2 ? {} : {
      sign: w2Sign, cleared: g.w2.done && !g.w2.plan, lock: g.w2.plan ? null : (g.w2.A === 0 && w2Bal ? 'open' : 'closed'),
      exprTags: { left: fmt(left), right: fmt(right) },
      planTags: g.w2.phase === 'predict' && !g.w2.shown ? { left: w2TagFor('left'), right: w2TagFor('right') } : null
    };

    /* ── 상자 월드 (3·4·5) ── */
    const withW3 = (cur, w, logItem) => { const pl = w3Plates(w); return { ...cur, w3: w, left: pl.l, right: pl.r, log: logItem ? [...cur.log, logItem] : cur.log }; };
    const w3Phase = w => (w.N === 1 && w.A === 0 ? 'ask' : 'work');      // 상자 1개만 남으면 "안에 몇 개?"를 묻는다
    const w3Step = d => {            // 양쪽에서 똑같이 하나 내리거나 올린다
      if (!isW3 || g.w3.done || g.w3.mode !== 'tap' || g.w3.phase !== 'work' || g.w3.splitShow) return;
      if (d > 0 && g.w3.Bn >= 12) return fail('접시가 꽉 찼어요.');
      if (d < 0 && g.w3.A === 0) return;
      if (d < 0) SoundFX.float(); else SoundFX.drop();
      setMsg(null);
      setG(cur => {
        const w = cur.w3; if (!w || w.phase !== 'work') return cur;
        const A = w.A + d, Bn = w.Bn + d; if (A < 0 || Bn < 0 || Bn > 12) return cur;
        const n = { ...w, A, Bn, touched: true }; n.phase = w3Phase(n);
        const pl = w3Plates(n);
        return withW3(cur, n, A === 0 ? { action: '양쪽에서 똑같이 내리기', eq: eqText(pl.l, pl.r, w.x) } : null);
      });
    };
    const w3Split = m => {           // 저울 m대로 똑같이 나눈다
      if (!isW3 || g.w3.done || g.w3.phase !== 'work' || g.w3.splitShow || g.w3.attempt != null || g.w3.triedS.includes(m)) return;
      const w0 = g.w3, pid = g.pid;
      setMsg(null);
      const bad = w0.N % m ? `상자 ${w0.N}개는 저울 ${m}대에 똑같이 나눌 수 없어요.`
        : (w0.A % m ? `상자 옆의 추 ${w0.A}개는 저울 ${m}대에 똑같이 나눌 수 없어요. 먼저 내려 보세요.`
        : (w0.Bn % m ? `추 ${w0.Bn}개는 저울 ${m}대에 똑같이 나눌 수 없어요.` : null));
      if (bad) { SoundFX.error(); say(bad); setG(cur => withW3(cur, { ...cur.w3, misses: cur.w3.misses + 1, triedS: [...cur.w3.triedS, m], touched: true })); return; }
      SoundFX.magic();
      setG(cur => {
        const w = cur.w3, n = { ...w, N: w.N / m, A: w.A / m, Bn: w.Bn / m, groups: w.groups * m, splitShow: m, planned: true, touched: true, triedS: [] };
        n.phase = w3Phase(n);
        const pl = w3Plates(n);
        return withW3(cur, n, { action: `저울 ${m}대로 똑같이 나누기 (÷${m})`, eq: eqText(pl.l, pl.r, w.x) });
      });
      setTimeout(() => setG(cur => cur.pid !== pid || !cur.w3 ? cur : { ...cur, w3: { ...cur.w3, splitShow: null } }), 1700);
    };
    const w3Plan = n => {            // 식만 보고 "몇 개씩 내릴지" 고른다
      if (!isW3 || g.w3.mode !== 'plan' || g.w3.phase !== 'work' || g.w3.attempt != null || g.w3.A === 0 || g.w3.tried.includes(n)) return;
      const w0 = g.w3, pid = g.pid;
      setMsg(null);
      if (n === w0.a) {
        SoundFX.float();
        setG(cur => { const w = { ...cur.w3, A: 0, Bn: cur.w3.b - n, planned: true, touched: true }; w.phase = w3Phase(w); const pl = w3Plates(w); return withW3(cur, w, { action: `양쪽에서 ${n}개 내리기`, eq: eqText(pl.l, pl.r, w.x) }); });
        return;
      }
      SoundFX.error();
      const over = n > w0.a;        // 상자 옆의 추보다 많이 내릴 수는 없다
      setG(cur => withW3(cur, { ...cur.w3, attempt: n, A: over ? cur.w3.a : cur.w3.a - n, Bn: over ? cur.w3.b : cur.w3.b - n, misses: cur.w3.misses + 1, tried: [...cur.w3.tried, n], touched: true }));
      setTimeout(() => setG(cur => cur.pid !== pid || !cur.w3 || cur.w3.attempt == null ? cur : withW3(cur, { ...cur.w3, attempt: null, A: cur.w3.a, Bn: cur.w3.b })), 1900);
    };
    const w3Answer = n => {          // 상자 안의 개수(x)를 고른다
      if (!isW3 || g.w3.done || g.w3.phase !== 'ask' || g.w3.trial != null || g.w3.triedX.includes(n)) return;
      const w0 = g.w3, pid = g.pid;
      setMsg(null);
      if (n === w0.x) { SoundFX.magic(); setG(cur => withW3(cur, { ...cur.w3, N: 1, A: 0, Bn: cur.w3.x, splitShow: null, done: true }, { action: '상자 열기', eq: `x = ${n}` })); return; }
      SoundFX.error();
      setG(cur => withW3(cur, { ...cur.w3, misses: cur.w3.misses + 1, triedX: [...cur.w3.triedX, n], trial: cur.w3.check ? n : null }));
      if (w0.check) setTimeout(() => setG(cur => cur.pid !== pid || !cur.w3 || cur.w3.done ? cur : withW3(cur, { ...cur.w3, trial: null })), 1900);
      else say(`상자 안이 ${n}개라면 수평일 수 없어요. 반대쪽 접시를 세어 보세요.`);
    };
    const w3Retry = () => { SoundFX.float(); setMsg(null); setG(cur => !cur.w3 || cur.w3.done || cur.w3.mode !== 'tap' ? cur : withW3(cur, { ...cur.w3, N: cur.w3.n, A: cur.w3.a, Bn: cur.w3.b, groups: 1, splitShow: null, triedS: [], phase: 'work' })); };
    const w3Cover = isW3 && g.w3.mode === 'plan' && g.w3.phase === 'work' && g.w3.attempt == null && !g.w3.planned;     // 식 먼저: 접시가 가려져 있다
    const w3Hide = isW3 && g.w3.check && g.w3.trial == null && !g.w3.done;                                               // 확인 문제: 저울이 없다
    const w3Sign = isW3 ? cmp(left, right, secret) : null;      // 가려져 있어도 식은 참이므로 = 그대로
    const w3ClearText = isW3 ? `상자를 열었어요! x = ${g.w3.x}` : '';
    const w3Why = !isW3 ? '' : [`${fmt(g.init.l)} = ${fmt(g.init.r)}`, ...(g.w3.a > 0 ? [`양쪽에서 ${g.w3.a}개 내리기`] : []), ...(g.w3.n > 1 ? [`저울 ${g.w3.n}대로 나누기`] : []), `x = ${g.w3.x}`].join(' → ');
    const w3TrialExpr = isW3 && g.w3.trial != null ? (g.w3.n > 1 ? `${g.w3.n} × ${g.w3.trial}` : String(g.w3.trial)) + (g.w3.a > 0 ? ` + ${g.w3.a}` : '') : '';
    const w3Other = isW3 ? (g.w3.bx === 'left' ? 'right' : 'left') : null;
    // 저울에 넘길 상자 월드 전용 설정 (기본 설정을 덮어쓴다)
    const w3Sv = !isW3 ? {} : {
      tilt: w3Cover ? 0 : tiltOf(left, right, secret), sign: w3Sign, cover: w3Cover, cleared: g.w3.done,
      lock: g.w3.trial != null ? null : (g.w3.phase === 'ask' ? 'open' : 'closed'), seeBox: g.w3.see ? g.w3.x : null,
      exprTags: g.w3.trial != null ? { [g.w3.bx]: w3TrialExpr, [w3Other]: String(g.w3.b) } : { left: fmt(left), right: fmt(right) },
      groups: g.w3.trial != null ? { [g.w3.bx]: [g.w3.trial * g.w3.n, g.w3.a], [w3Other]: [g.w3.b] } : null,
      mine: g.w3.trial != null ? { side: g.w3.bx, idx: 0 } : null
    };
    const w3MiniF = (() => {       // 나눈 직후 잠깐 보여 주는 작은 저울들의 크기
      if (!isW3 || !g.w3.splitShow) return 0.3;
      const m = g.w3.splitShow, cols = box.w < 560 ? Math.min(m, 2) : Math.min(m, 3), rows = Math.ceil(m / cols);
      return clamp(Math.min(((box.w - 10 * (cols - 1) - 8) / cols - 26) / BASE_W, ((box.h - 20) / rows - 28) / (BASE_H - MINI_CROP)), 0.18, 0.55);
    })();

    /* ── 월드 6: 식으로 풀기 ── */
    const withW6 = (cur, w, logItem) => { const pl = w6Plates(w); return { ...cur, w6: w, left: pl.l, right: pl.r, log: logItem ? [...cur.log, logItem] : cur.log }; };
    const w6Choose = id => {         // 식에 할 조작을 고른다
      if (!isW6 || g.w6.done || g.w6.trial || g.w6.tried.includes(id)) return;
      const w0 = g.w6, o = w0.opts.find(v => v.id === id), pid = g.pid;
      if (!o) return;
      if (o.ok) {
        SoundFX.drop();
        setG(cur => {
          const w = cur.w6; if (!w || w.done) return cur;
          let N = w.N, A = w.A, Bn = w.Bn, note;
          if (id === 'sub') { note = `양쪽 − ${A}`; Bn -= A; A = 0; } else { note = `양쪽 ÷ ${N}`; A /= N; Bn /= N; N = 1; }
          const n = { ...w, N, A, Bn, tried: [], why: null, trial: null, peek: w.scale === 'after', done: N === 1 && A === 0 };
          n.opts = n.done ? [] : w6Opts(n);
          const pl = w6Plates(n), eq = `${fmt(pl.l)} = ${fmt(pl.r)}`;
          n.lines = [...w.lines, { eq, note }];
          return withW6(cur, n, { action: o.label, eq });
        });
        if (w0.scale === 'after') setTimeout(() => setG(cur => cur.pid !== pid || !cur.w6 || cur.w6.done ? cur : { ...cur, w6: { ...cur.w6, peek: false } }), 1800);
        return;
      }
      SoundFX.error();
      const showTilt = id === 'subOne' && w0.Bn <= 12;       // 한쪽만 빼면 어떻게 되는지 저울로 보여 준다
      setG(cur => withW6(cur, { ...cur.w6, misses: cur.w6.misses + 1, tried: [...cur.w6.tried, id], why: o.why, trial: showTilt ? { N: cur.w6.N, A: 0, Bn: cur.w6.Bn } : null }));
      if (showTilt) setTimeout(() => setG(cur => cur.pid !== pid || !cur.w6 || !cur.w6.trial ? cur : withW6(cur, { ...cur.w6, trial: null })), 2000);
    };
    const w6Show = isW6 && g.w6.b <= 12 && (g.w6.scale === 'always' || g.w6.peek || !!g.w6.trial || (g.w6.done && g.w6.scale !== 'never'));
    const w6F = isW6 ? clamp(Math.min(box.w / ((slimS ? SLIM_W : BASE_W) + 20), (box.h - 30 - (g.w6.lines.length + (g.w6.done ? 1 : 0)) * 50) / (BASE_H - MINI_CROP)), 0.2, 0.7) : 0.4;
    const w6ClearText = isW6 ? `풀었어요! x = ${g.w6.x}` : '', w6Why = isW6 ? `검산: ${checkText}` : '';

    const miniClearText = isEq ? eqClearText : isW3 ? w3ClearText : isW6 ? w6ClearText : w2ClearText, miniWhy = isEq ? eqWhy : isW3 ? w3Why : isW6 ? w6Why : w2Why;

    /* ── 나눠 담기 (등식의 성질 4) ── */
    const scales = multi ? multi.scales : null;
    const splitReady = (() => {
      if (!scales || scales.length < 2) return false;
      const f = scales[0];
      if (!f.left.x && !f.left.num && !f.right.x && !f.right.num) return false;
      if (weightOf(f.left, secret) !== weightOf(f.right, secret)) return false;
      return scales.every(s => s.left.x === f.left.x && s.left.num === f.left.num && s.right.x === f.right.x && s.right.num === f.right.num);
    })();
    const splitTotals = scales ? scales.reduce((t, s) => ({ lx: t.lx + s.left.x, ln: t.ln + s.left.num, rx: t.rx + s.right.x, rn: t.rn + s.right.num }), { lx: 0, ln: 0, rx: 0, rn: 0 }) : null;
    const splitPossible = scales ? Object.values(splitTotals).every(v => v % scales.length === 0) : true;

    const handleAddScale = () => {
      if (cleared || animating || awaiting) return;
      setMsg(null);
      if (!multi) {
        if (!balanced) return fail('저울이 수평(=)일 때만 나누어 담을 수 있어요! [↩ 되돌리기]로 먼저 수평을 맞춰 보세요.');
        SoundFX.magic(); clearSel();
        const counted = g.lastKey !== 'split';
        commit({
          moves: counted ? g.moves + 1 : g.moves, lastKey: 'split',
          multi: { scales: [{ left: { ...left }, right: { ...right } }, { left: { x: 0, num: 0 }, right: { x: 0, num: 0 } }] }
        });
      } else {
        if (scales.length >= MAX_SCALES) return fail(`저울은 최대 ${MAX_SCALES}대까지만 놓을 수 있어요!`);
        SoundFX.magic();
        commit({ multi: { scales: [...scales, { left: { x: 0, num: 0 }, right: { x: 0, num: 0 } }] } });
      }
    };
    // idx번 저울의 물건 1개 옮기기: 1번 저울 → 가장 적게 담긴 저울 / 다른 저울 → 1번 저울
    const moveSplitItem = (idx, side, type) => {
      if (!scales) return;
      const v = scales[idx][side][type];
      if (v === 0) return;
      const s = v > 0 ? 1 : -1;
      let to = 0;
      if (idx === 0) { let min = Infinity; to = 1; for (let i = 1; i < scales.length; i++) { const a = Math.abs(scales[i][side][type]); if (a < min) { min = a; to = i; } } }
      const next = scales.map(sc => ({ left: { ...sc.left }, right: { ...sc.right } }));
      next[idx][side][type] -= s; next[to][side][type] += s;
      SoundFX.move(); setMsg(null);
      commit({ multi: { scales: next } });
    };
    const confirmSplit = () => {
      if (!splitReady) return;
      const n = scales.length, nextL = { ...scales[0].left }, nextR = { ...scales[0].right };
      SoundFX.drop(); clearSel(); setMsg(null);
      commit({ left: nextL, right: nextR, multi: null, log: [...g.log, { action: `저울 ${n}대에 똑같이 나눠 담기 (÷${n})`, eq: eqText(nextL, nextR, secret, gift) }] });
    };
    const cancelSplit = () => {
      if (!multi) return;
      SoundFX.float(); setMsg(null);
      // 나눠 담기를 시작하기 직전 상태로 돌아간다 (횟수도 원래대로)
      setG(cur => { let i = cur.past.length - 1; while (i >= 0 && cur.past[i].multi) i--; return i < 0 ? { ...cur, multi: null } : { ...cur, ...cur.past[i], past: cur.past.slice(0, i) }; });
    };

    /* ── 안내 카드 ── */
    const fullGuide = (() => {
      if (isEq) {
        const badge = eqLabel(g.eq);
        if (g.eq.done) return { kind: '', badge, title: eqClearText, sub: eqWhy };
        if (g.eq.mode === 'pick' && g.eq.guess !== 0) return { kind: 'warn', badge, title: `${eqNow.sign === '>' ? '왼쪽' : '오른쪽'}이 더 무거워요!`, sub: `왼쪽 ${eqNow.a}, 오른쪽 ${eqNow.b}` };
        return { kind: 'tutorial', badge, title: g.eq.mode === 'tap' ? '저울을 수평으로 만들어요.' : (g.eq.check ? '저울 없이, 식만 보고 ▢ 를 골라요.' : '식을 보고 ▢ 에 올릴 추를 골라요.'), sub: null };
      }
      if (isW6) {
        const w = g.w6, badge = w6Label(w);
        if (w.done) return { kind: '', badge, title: w6ClearText, sub: w6Why };
        if (w.why) return { kind: 'warn', badge, title: w.why, sub: null };
        return { kind: 'tutorial', badge, title: '무엇을 하면 x 만 남을까요?', sub: w.scale === 'never' && w.lines.length === 1 ? '이제 저울 없이 풀어요. 틀리면 저울이 알려 줘요.' : (w.scale === 'after' && w.lines.length === 1 ? '저울은 한 줄 풀 때마다 잠깐 확인만 해 줘요.' : null) };
      }
      if (isW3) {
        const w = g.w3, badge = w3Label(w);
        if (w.done) return { kind: '', badge, title: w3ClearText, sub: w3Why };
        if (w.trial != null) return { kind: 'warn', badge, title: `x 가 ${w.trial} 이면 수평이 아니에요.`, sub: `${w3TrialExpr} = ${w.trial * w.n + w.a} ≠ ${w.b}` };
        if (w.attempt != null) return { kind: 'warn', badge, title: w.attempt > w.a ? `상자 쪽에는 추가 ${w.a}개뿐이에요.` : '상자 옆에 아직 추가 남았어요.', sub: null };
        if (w.splitShow) return { kind: 'split', badge, title: `똑같은 저울이 ${w.splitShow}대 생겼어요!`, sub: '모두 똑같으니까 한 대만 보면 돼요.' };
        if (w.check) return { kind: 'tutorial', badge, title: '저울 없이, 식만 보고 x 를 골라요.', sub: null };
        if (w.phase === 'ask') return { kind: 'tutorial', badge, title: '상자만 남았어요! 상자 안에는 추가 몇 개일까요?', sub: null };
        if (w.mode === 'plan') return { kind: 'tutorial', badge, title: w.A > 0 ? '식을 보고, 양쪽에서 몇 개씩 내릴지 골라요.' : '식을 보고, 저울 몇 대로 나눌지 골라요.', sub: null };
        if (w.A > 0 && w.N > 1) return { kind: 'tutorial', badge, title: '상자 옆의 추를 없애고, 똑같이 나눠서 상자 1개만 남겨요.', sub: null };
        if (w.N > 1) return { kind: 'tutorial', badge, title: `상자가 ${w.N}개예요. 똑같이 나누면 상자 1개의 무게를 알 수 있어요.`, sub: null };
        return { kind: 'tutorial', badge, title: '양쪽에서 똑같이 내려서 상자만 남겨요.', sub: w.world === W3 && w.lv === 0 ? '이번엔 반대쪽 추가 미리 올려져 있어요.' : null };
      }
      if (isW2) {
        const w = g.w2, badge = w2Label(w);
        if (w.done) return { kind: '', badge, title: w2ClearText, sub: w2Why };
        if (w.phase === 'predict') return w.shown ? { kind: 'warn', badge, title: `아니에요. 결과는 ${fmt(left)} ${w2Sign} ${fmt(right)}`, sub: w2Why }
          : { kind: 'tutorial', badge, title: '이렇게 하면 저울은 어떻게 될까요?', sub: null };
        if (w.phase === 'weigh') return { kind: 'tutorial', badge, title: '상자는 얼마나 무거울까요? 반대쪽에 추를 올려 수평을 만들어요.', sub: w.lv === 0 ? '이 상자의 이름은 x 예요.' : null };
        if (!w2Bal) return { kind: 'warn', badge, title: '저울이 기울면 상자의 무게를 알 수 없어요.', sub: '반대쪽에서도 똑같이 내려 수평을 되찾아요.' };
        return { kind: 'tutorial', badge, title: `수평! 그런데 상자 옆에 추 ${w.A}개가 붙어 있어요. 상자만 남겨 보세요.`, sub: w.link && !w.linked ? '[양쪽 묶기]를 켜면 양쪽에서 한 번에 내릴 수 있어요.' : null };
      }
      if (multi) {
        const n = scales.length;
        if (splitReady) return { kind: 'split', badge: `저울 ${n}대에 똑같이 나누기 성공!`, title: `모든 저울이 똑같이 [ ${fmt(scales[0].left, gift)} = ${fmt(scales[0].right, gift)} ] 로 수평이에요!`, sub: '아래의 [똑같이 나눴어요!] 버튼을 눌러 저울 1대만 남기세요.' };
        if (!splitPossible) return { kind: 'warn', badge: `${n}대로는 똑같이 나눌 수 없어요`, title: `지금 가진 상자와 추는 저울 ${n}대에 똑같이 나누어지지 않아요.`, sub: '[빈 저울 더 가져오기]로 대수를 바꾸거나, [나누기 취소] 후 먼저 다른 것을 정리해 보세요.' };
        return { kind: 'split', badge: `빈 저울에 나누어 담기 (지금 ${n}대)`, title: `1번 저울의 물건을 옮겨서 저울 ${n}대가 모두 똑같아지게 만들어 보세요!`, sub: '아래 [옮기기] 버튼을 누르거나 저울 위 물건을 직접 눌러도 돼요. 잘못 옮겼으면 [↩ 되돌리기].' };
      }
      if (step) {
        if (cleared) return { kind: 'tutorial', badge: `${step.title}`, title: step.clear, sub: '[다음] 버튼을 눌러 계속하세요.' };
        const c = step.coach && step.coach(left, right, balanced);
        if (c) return { kind: 'warn', badge: '잠깐! 목표와 달라졌어요', title: c, sub: step.inst };
        return { kind: 'tutorial', badge: `등식의 성질 연습 (${g.tutIdx + 1}/${TUTORIAL.length})`, title: step.inst, sub: step.sub };
      }
      if (awaiting) return { kind: 'tutorial', badge: '상자 열기', title: 'x 상자만 남았어요! 상자 안은 얼마일까요?', sub: '위에서 −, + 로 맞추고 [열기]를 누르세요.' };
      if (!balanced) return { kind: 'warn', badge: '저울이 기울었어요!', title: '양쪽이 달라져서 = 가 깨졌어요.', sub: '반대쪽에도 똑같이 하거나 [↩ 되돌리기]를 누르세요.' };
      if (cleared) return { kind: '', badge: '성공!', title: `x = ${sgn(secret)} 을 찾았어요!`, sub: '양쪽에 똑같이 했더니 x 를 알 수 있었어요.' };
      if (left.x !== 0 && right.x !== 0) return { kind: '', badge: '목표: x 상자를 한쪽으로', title: 'x 상자가 양쪽에 있어요. 한쪽으로 모아 보세요.', sub: '양쪽에서 x 를 똑같이 빼 보세요.' };
      const xp = left.x !== 0 ? left : right;
      if (xp.num !== 0) return { kind: '', badge: '목표: x 상자만 남기기', title: `x 상자 옆의 ${xp.num > 0 ? '추' : '풍선'} ${Math.abs(xp.num)}개를 없애 보세요.`, sub: xp.num > 0 ? '양쪽에 풍선을 똑같이 달면 수평이 유지돼요.' : '양쪽에 추를 똑같이 올리면 수평이 유지돼요.' };
      if (xp.x === -1) return { kind: '', badge: '목표: −x 를 x 로', title: '−x 만 남았어요. 부호를 뒤집어야 해요.', sub: '[×(−1)] 버튼을 눌러 보세요.' };
      if (Math.abs(xp.x) > 1) return { kind: '', badge: '목표: 상자 1개의 무게', title: `x 상자가 ${Math.abs(xp.x)}개예요. 1개는 얼마일까요?`, sub: '[빈 저울 가져오기]로 똑같이 나눠 담아 보세요.' };
      return { kind: '', badge: '거의 다 왔어요', title: '한쪽에 x 상자 1개만 남겨 보세요.', sub: '[↩ 되돌리기]로 돌아갈 수 있어요.' };
    })();
    // 도움 줄이기: 단계가 낮으면 방법()을 감추고, 가장 낮으면 목표도 감춘다. 기울어짐 같은 '결과 알림'은 남긴다.
    const lawLines = isW3 ? lawFor(g.w3.a, g.w3.n) : isW6 ? lawFor(g.w6.a, g.w6.n) : isW2 && !g.w2.plan && g.w2.a > 0 ? lawFor(g.w2.a, 1) : [];
    const fading = !simple && !step && !multi && !cleared && !awaiting;
    const canHint = fading && help < 2;
    const guide = !fading || help === 2 ? fullGuide
      : (help === 1 || fullGuide.kind === 'warn') ? { ...fullGuide, sub: null }
      : { kind: 'solo', badge: '스스로 풀기', title: '안내 없이 풀어 보세요. 목표는 x 상자 1개만 남기기!', sub: null };

    // 목표 그림: 튜토리얼은 미션의 완성 모습, 방정식은 "x 상자 혼자 = 추 ?개"
    const goalPic = isEq ? (cleared ? null : { l: { x: 0, num: 2 }, r: { x: 0, num: 2 }, secret: 1, gift: false, level: true })
      : (isW2 && g.w2.plan) || isW6 ? null
      : multi || cleared ? null
      : step ? { ...step.goal, secret: step.secret, gift, level: false }
      : hasBoxes ? (Math.abs(left.x) >= Math.abs(right.x)
          ? { l: { x: 1, num: 0 }, r: { x: 0, num: 0, q: 1 }, secret, gift: false, level: true }
          : { l: { x: 0, num: 0, q: 1 }, r: { x: 1, num: 0 }, secret, gift: false, level: true })
      : null;

    // 접시 아래 목표 표시 (x가 더 많은 쪽이 "x만 남기기")
    const roleTags = (hasBoxes && !step && !simple && help >= 1) || (step && step.split) ? (() => {
      const xLeft = Math.abs(left.x) >= Math.abs(right.x);
      return { left: xLeft ? 'x' : 'num', right: xLeft ? 'num' : 'x' };
    })() : null;

    /* ── 저울 배율 ── */
    const mainScale = clamp(Math.min(box.w / ((slimS ? SLIM_W : BASE_W) + 10), (box.h - 26) / BASE_H), 0.3, 1.15);
    const miniScale = (() => {
      if (!scales) return 0.4;
      const n = scales.length;
      const cols = box.w < 560 ? Math.min(n, 2) : (n <= 4 ? n : 3);
      const rows = Math.ceil(n / cols);
      const cw = (box.w - 10 * (cols - 1) - 8) / cols - 26;
      const ch = (box.h - (narrow ? 120 : 70)) / rows - 62;
      return clamp(Math.min(cw / BASE_W, ch / (BASE_H - MINI_CROP)), 0.2, 0.62);
    })();

    /* ── 문제 만들기 / 공유 ── */
    const customProb = buildCustom(form.lx, form.lnum, form.rx, form.x);
    const applyCustom = () => {
      if (customProb.error) return;
      setModal(null); setShareLink('');
      startGame(newGame(g.stage <= 0 ? 3 : g.stage, 0, customProb, true, 1));
    };
    const makeLink = () => {
      if (customProb.error) return;
      const { l, r } = customProb;
      const url = location.href.split('#')[0] + `#q=${l.x},${l.num},${r.x},${r.num}`;
      setShareLink(url);
      try { navigator.clipboard.writeText(url).then(() => say('문제 링크를 복사했어요! 학생들에게 붙여넣어 보내세요.', 'info'), () => {}); } catch (e) {}
    };
    const makeChallenge = () => {
      const { l, r } = g.init, name = (store.name || '').trim().slice(0, 12);
      const url = location.href.split('#')[0] + `#q=${l.x},${l.num},${r.x},${r.num}&t=${Math.min(9, g.tilts)}` + (name ? `&by=${encodeURIComponent(name)}` : '');
      setChallengeLink(url);
      if (g.custom && !g.challenge) grantBadges(['maker']);
      try { navigator.clipboard.writeText(url).catch(() => {}); } catch (e) {}
    };
    const challengeResult = g.challenge ? (g.tilts < g.challenge.t ? `${g.challenge.by}보다 덜 기울였어요! (${g.tilts}회 / ${g.challenge.t}회)`
      : (g.tilts === g.challenge.t ? `${g.challenge.by}와 똑같이 해냈어요! (기울임 ${g.tilts}회)` : `${g.challenge.by}는 ${g.challenge.t}번만 기울였어요. [리셋]으로 다시 도전!`)) : null;
    const badgeCount = BADGES.filter(b => store.badges[b.id]).length;
    const copyNote = () => {
      const lines = g.log.map((it, i) => (i === 0 ? '[시작] ' : `[${i}] ${it.action}\n     `) + it.eq);
      if (cleared && (hasBoxes || gift)) lines.push(`∴ ${gift ? '상자' : 'x'} = ${sgn(secret)}`);
      if (cleared && !step) lines.push(`검산: ${checkText}`);
      try { navigator.clipboard.writeText(lines.join('\n')).then(() => say('풀이 과정을 복사했어요.', 'info'), () => say('복사하지 못했어요. 브라우저 권한을 확인해 주세요.')); }
      catch (e) { say('이 브라우저에서는 복사를 지원하지 않아요.'); }
    };
    const resetRecords = () => {       // 기록을 모두 지우고 월드 1의 1레벨부터 다시
      setStore(st => ({ stars: 0, streak: 0, solved: {}, tut: {}, badges: {}, seen: {}, eqLv: {}, w2Lv: {}, w3Lv: {}, w4Lv: {}, w5Lv: {}, w6Lv: {}, name: st.name, muted: st.muted, helpMode: st.helpMode, openAll: st.openAll }));
      setModal(null); setAskReset(false); setBadgeToast(null);
      try { history.replaceState(null, '', location.pathname + location.search); } catch (e) {}
      setCourse(0); startGame(makeCourse(0)); setView('play');
    };

    const tutAllDone = TUTORIAL.every((_, i) => store.tut[i]);
    const nextLabel = course != null ? (course + 1 < COURSE.length ? `다음 문제 (${course + 2}/${COURSE.length}) ▶` : '코스 완주! ▶') : simple ? (mini.lv != null && mini.lv + 1 >= lvList.length ? '월드 완료! 지도로 ▶' : '다음 ▶') : step ? (g.tutIdx < TUTORIAL.length - 1 ? `다음 미션 (${g.tutIdx + 2}/${TUTORIAL.length}) ▶` : 'Stage 1 출발! ▶') : '다음 문제 ▶';
    // 부스 머리띠(booth-head) 안의 내 단추: 지도 · 별 · 배지 · 메뉴 (🏠·🔊·🎯 는 booth.js 가 넣는다)
    useEffect(() => {
      const slot = document.getElementById('head-slot'), sub = document.getElementById('head-sub');
      if (sub) sub.textContent = view === 'map' ? '저울로 푸는 일차방정식' : (course != null ? `부스 코스 ${course + 1}/${COURSE.length}` : (simple ? REG[g.stage].name : '방정식 연습'));
      if (!slot) return;
      render(html`
        ${view !== 'map' && html`<button class="hb" aria-label="지도" onClick=${() => setView('map')}><span class="hb-i" aria-hidden="true">🗺️</span><span class="hb-t">지도</span></button>`}
        <span class="hb-stars" title="모은 별">★ ${store.stars}</span>
        <button class="hb hb-badge" aria-label=${'배지 ' + badgeCount + '개'} onClick=${() => setModal('badges')}>🏅<span class="hb-t"> ${badgeCount}/${BADGES.length}</span></button>
        <button class="hb" aria-label="메뉴" aria-haspopup="dialog" onClick=${() => { setAskReset(false); setModal('menu'); }}><span class="hb-i" aria-hidden="true">☰</span><span class="hb-t">메뉴</span></button>`, slot);
    });
    const starRow = n => [1, 2, 3].map(i => html`<span class=${n >= i ? 'star-on' : 'star-off'}>★</span>`);
    const pick = fn => () => { SoundFX.select(); fn(); setMsg(null); };

    return html`
      <div class="game-window">
        ${view !== 'map' && !simple && html`
          <div class="header-bar legacy-bar">
            <nav class="stage-nav" aria-label="스테이지 선택">
              ${STAGES.filter(s => s.id !== EQ && (!s.adv || store.showAdv || g.stage >= 4)).map(s => html`
                <button key=${s.id} class=${'stage-pill' + (s.tutorial ? ' tutorial-pill' : '') + (g.stage === s.id && !g.custom ? ' active' : '')}
                  aria-current=${g.stage === s.id && !g.custom ? 'true' : null} onClick=${() => goStage(s.id)}>
                  ${s.name}${s.tutorial ? (tutAllDone ? html`<span class="done">✓</span>` : null) : (store.solved[s.id] ? html`<span class="done">✓${store.solved[s.id]}</span>` : null)}
                </button>`)}
              ${g.stage < 4 && html`<button class="stage-pill adv-toggle" aria-expanded=${!!store.showAdv} onClick=${() => setStore(s => ({ ...s, showAdv: !s.showAdv }))}>${store.showAdv ? '◂ 도전 접기' : '도전 ▸'}</button>`}
            </nav>
            <button class="icon-btn mobile-only-btn" onClick=${() => setShowNote(true)}>노트 ${g.log.length - 1}</button>
          </div>`}

        ${view === 'map' && html`
          <div class="map-view">
            <div class="map-path">
              <button class="world-card course-card here" onClick=${() => startCourse(course != null ? course : 0)}>
                <span class="wn">🎯</span>
                <span class="wbody">
                  <span class="wt">부스 코스</span>
                  <span class="ws">5문제 · 3분. 마지막엔 저울 없이!</span>
                </span>
                <span class="wgo">${course != null ? `이어하기 ${course + 1}/${COURSE.length} ▶` : (store.badges.course ? '다시 하기' : '시작 ▶')}</span>
              </button>
              ${WORLDS.map((w, i) => {
                const done = w.key ? (store[w.key] || {}) : {}, n = Object.keys(done).length, stars = Object.values(done).reduce((a, b) => a + b, 0);
                const here = false;      // 부스판: 강조는 맨 위 부스 코스 카드에만
                return html`
                  <button key=${i} class=${'world-card' + (w.soon ? ' soon' : '') + (here ? ' here' : '') + (!w.soon && n >= w.count ? ' clear' : '')} disabled=${!!w.soon} onClick=${() => enterWorld(w.id)}>
                    <span class="wn">${i + 1}</span>
                    <span class="wbody">
                      <span class="wt">${w.name}</span>
                      <span class="ws">${w.sub}</span>
                      ${!w.soon && html`<span class="wdots">${Array.from({ length: w.count }, (_, k) => html`<i class=${done[k] ? 'on' : ''}></i>`)}<b>★ ${stars}/${w.count * 3}</b></span>`}
                    </span>
                    <span class="wgo">${w.soon ? '준비 중' : (n >= w.count ? '다시 하기' : (n ? '이어하기 ▶' : '시작 ▶'))}</span>
                  </button>`;
              })}
            </div>
          </div>`}

        <div class=${'main-workspace' + (simple ? ' simple' : '') + (view === 'map' ? ' off' : '')}>
          <main class=${'canvas-section' + (isW6 ? ' w6mode' : '')}>
            <div class="canvas-hud">
              <div class=${'goal-guide-card ' + (guide.kind === 'tutorial' ? 'tutorial-card' : guide.kind === 'split' ? 'split-card' : guide.kind === 'warn' ? 'warn-card' : guide.kind === 'solo' ? 'solo-card' : '')} aria-live="polite">
                <div class="goal-text">
                  <div class="goal-badge">${course != null && guide.kind !== 'warn' ? `🎯 부스 코스 ${course + 1}/${COURSE.length}` : guide.badge}</div>
                  <div class="goal-title">${guide.title}</div>
                  ${guide.sub && html`<div class="goal-sub">${guide.sub}</div>`}
                  ${canHint && html`<button class="hint-btn" onClick=${showHint}>${help === 0 && fullGuide.kind !== 'warn' ? '힌트: 지금 목표 보기' : '힌트: 방법 보기'}${g.hintUsed ? '' : ' (쓰면 ★ 최대 2개)'}</button>`}
                  ${!step && !g.custom && DEMOS[g.stage] && !cleared && html`<button class="hint-btn" onClick=${() => setIntro(g.stage)}>▶ 시범 보기</button>`}
                </div>
                ${goalPic && html`<${GoalPic} left=${goalPic.l} right=${goalPic.r} secret=${goalPic.secret} gift=${goalPic.gift} level=${goalPic.level} />`}
              </div>
              <div class="hud-right-group">
                <div class="equation-hud" aria-label="지금의 식">
                  ${isEq ? html`
                    <span>${eqSide('left', 0)}</span>
                    <span key=${eqShownSign} class=${'sign-badge ' + (eqShownSign === '?' ? 'unknown' : (balanced ? 'equal' : 'unequal')) + tk(g.eq.L.length)}>${eqShownSign}</span>
                    <span>${eqSide('right', g.eq.L.length + 1)}</span>
                  ` : html`
                    <span>${fmt(left, gift)}</span>
                    <span key=${cmp(left, right, secret)} class=${'sign-badge ' + (balanced ? 'equal' : 'unequal')}>${cmp(left, right, secret)}</span>
                    <span>${fmt(right, gift)}</span>`}
                </div>
                ${!step && !simple && html`
                  <div class="moves-hud">
                    <div class="count">기울임: ${g.tilts}회</div>
                    <div class="target">${g.challenge ? `도전: 기울임 ${g.challenge.t}회 이하` : g.custom ? '연습 문제' : (g.hintUsed ? '힌트 사용: ★ 최대 2개' : '★3: 기울이지 않고 풀기')}</div>
                    <div class="stars">${starRow(earned)}</div>
                  </div>`}
              </div>
            </div>

            ${simple && course != null && html`
              <div class="course-strip" aria-label="부스 코스 진행">
                ${COURSE.map((c, i) => html`<span key=${i} data-n=${i + 1} class=${i === course ? 'on' : (i < course ? 'done' : '')}>${i < course ? '✓ ' : ''}${i + 1}. ${c.name}</span>`)}
              </div>`}
            ${simple && course == null && html`
              <div class="lv-strip" role="group" aria-label="레벨">
                ${lvList.map((_, i) => html`
                  <button key=${i} class=${'lv' + (mini.lv === i ? ' on' : '') + (lvDone[i] ? ' done' : '') + (i >= chkFrom ? ' chk' : '')} disabled=${!store.openAll && lvOpen != null && i > lvOpen}
                    aria-label=${`레벨 ${i + 1}` + (lvDone[i] ? `, 별 ${lvDone[i]}개` : '')} onClick=${() => playLevel(i)}>
                    ${i >= chkFrom ? '확인' : i + 1}${lvDone[i] ? html`<span class="st">${'★'.repeat(lvDone[i])}</span>` : null}
                  </button>`)}
                <button class=${'lv free' + (mini.lv == null ? ' on' : '')} disabled=${!store.openAll && lvOpen != null} aria-label="자유 놀이" onClick=${() => playLevel(null)}>∞</button>
              </div>`}
            <div class="scale-stage-center" ref=${stageRef}>
              ${isW3 && g.w3.groups > 1 && !g.w3.splitShow && !w3Hide && html`<div class="split-note">똑같은 저울 ${g.w3.groups}대 중 1대</div>`}
              ${cleared && !revealing && html`
                <div class="clear-banner" role="status">
                  <div class="banner-stars" aria-label=${'별 ' + earned + '개'}>${starRow(earned)}</div>
                  <div class="txt">
                    <div class="main">${step ? step.clear : simple ? miniClearText : `정답! x 상자 1개의 무게는 ${sgn(secret)} 입니다 `}</div>
                    ${simple && html`<div class="sub">${miniWhy}</div>`}
                    ${simple && lawLines.map(t => html`<div key=${t} class="goal-law">${t}</div>`)}
                    ${!step && !simple && html`<div class="sub">검산: ${checkText}</div>`}
                    ${!step && !simple && html`<div class="sub">${challengeResult || `기울임 ${g.tilts}회 · 조작 ${g.moves}회${g.hintUsed ? ' · 힌트 사용' : ''}`}</div>`}
                  </div>
                  ${!step && !simple && earned < 3 && !g.hintUsed && html`<button class="dock-btn d-xpos" onClick=${handleReset}>별3 재도전</button>`}
                  <button class="booth-btn primary next-btn" onClick=${handleNext}>${nextLabel}</button>
                </div>`}
              ${awaiting && html`
                <div class="clear-banner open-box" role="group" aria-label="상자 열기">
                  <div class="main">상자 안의 값은?</div>
                  <div class="stepper">
                    <span>x =</span>
                    <button class="num-chip light" aria-label="1 줄이기" onClick=${() => { SoundFX.select(); setGuess(v => Math.max(-20, v - 1)); }}>−</button>
                    <output class="guess" aria-live="polite">${sgn(guess)}</output>
                    <button class="num-chip light" aria-label="1 늘리기" onClick=${() => { SoundFX.select(); setGuess(v => Math.min(20, v + 1)); }}>+</button>
                  </div>
                  <button class="dock-btn d-green pulse-highlight" onClick=${tryOpen}>열기</button>
                </div>`}
              ${msg && !cleared && html`<div class=${'stage-toast ' + msg.kind + (awaiting ? ' low' : '')} role="alert" onClick=${() => setMsg(null)}>${msg.kind === 'error' ? '' : ''}${msg.text}</div>`}

              ${eqHide ? html`
                <div class="eq-only">
                  <div class="eq-only-eq"><span>${eqSide('left')}</span><span class="eqs">=</span><span>${eqSide('right')}</span></div>
                </div>
              ` : w3Hide ? html`
                <div class="eq-only">
                  <div class="eq-only-eq"><span>${fmt(g.init.l)}</span><span class="eqs">=</span><span>${fmt(g.init.r)}</span></div>
                </div>
              ` : isW6 ? html`
                <div class=${'w6' + (g.w6.done ? ' done' : '')}>
                  <div class="sheet" aria-live="polite">
                    ${g.w6.lines.map((ln, i) => html`
                      <div key=${i} class=${'ln' + (i === g.w6.lines.length - 1 && !g.w6.done ? ' cur' : '')}>
                        <span class="e">${ln.eq}</span>${ln.note && html`<span class="nt">${ln.note}</span>`}
                      </div>`)}
                    ${g.w6.done && html`<div class="ln chk"><span class="e">${checkText}</span><span class="nt">검산</span></div>`}
                  </div>
                  ${w6Show && html`<${ScaleView} left=${left} right=${right} secret=${secret} tilt=${tiltOf(left, right, secret)} sign=${cmp(left, right, secret)}
                    lock=${g.w6.done || g.w6.trial ? null : 'closed'} cleared=${g.w6.done} scale=${w6F} crop=${MINI_CROP} mark=${false} slim=${slimS} />`}
                </div>
              ` : isW3 && g.w3.splitShow ? html`
                <div class="mini-scales-container split-show">
                  ${slots(g.w3.splitShow).map(i => html`
                    <div key=${i} class="mini-scale-card equal-ready">
                      <${ScaleView} left=${left} right=${right} secret=${secret} tilt=${0} sign=${null} lock=${g.w3.phase === 'ask' ? 'open' : 'closed'} scale=${w3MiniF} crop=${MINI_CROP} mark=${false} />
                    </div>`)}
                </div>
              ` : !multi ? html`
                <${ScaleView} left=${left} right=${right} secret=${secret} tilt=${eqCover ? 0 : tiltOf(left, right, secret)}
                  held=${isEq && g.eq.held} groups=${isEq ? { left: eqTerms(g.eq, 'left'), right: eqTerms(g.eq, 'right') } : null} mine=${isEq ? g.eq.blank : null} sign=${isEq ? eqShownSign : null} cover=${eqCover} hl=${eqHl}
                  exprTags=${isEq ? { left: eqSide('left'), right: eqSide('right') } : null}
                  cleared=${cleared && (hasBoxes || gift)} poof=${poof} temp=${temp} fly=${fly} lock=${hasBoxes && !step ? (awaiting ? 'open' : 'closed') : null} onItem=${handleItemClick}
                  gift=${gift} roleTags=${roleTags} scale=${mainScale} slim=${slimS} mark=${help >= 1} ...${w3Sv} ...${w2Sv} />
              ` : html`
                <div class="multi-scales-workspace">
                  <div class="mini-scales-container">
                    ${scales.map((s, idx) => html`
                      <div key=${idx} class=${'mini-scale-card' + (idx === 0 ? ' source-card' : '') + (splitReady ? ' equal-ready' : '')}>
                        <div class="mini-badge">${idx === 0 ? '1번 저울' : `${idx + 1}번 저울`}</div>
                        <div class="mini-eq" style=${{ color: weightOf(s.left, secret) === weightOf(s.right, secret) ? '#047857' : '#b91c1c' }}>${eqText(s.left, s.right, secret, gift)}</div>
                        <${ScaleView} left=${s.left} right=${s.right} secret=${secret} tilt=${tiltOf(s.left, s.right, secret)}
                          gift=${gift} scale=${miniScale} crop=${MINI_CROP} onItem=${(side, type) => moveSplitItem(idx, side, type)} />
                      </div>`)}
                  </div>
                  <div class="split-control-bar">
                    ${!splitReady && html`
                      <span class="lbl">1번 저울에서 옮기기:</span>
                      ${scales[0].left.x !== 0 && html`<button class="dock-btn d-xpos" onClick=${() => moveSplitItem(0, 'left', 'x')}>왼쪽 ${gift ? '상자' : 'x 상자'} 1개</button>`}
                      ${scales[0].left.num !== 0 && html`<button class="dock-btn d-pos" onClick=${() => moveSplitItem(0, 'left', 'num')}>왼쪽 ${scales[0].left.num > 0 ? '추' : '풍선'} 1개</button>`}
                      ${scales[0].right.x !== 0 && html`<button class="dock-btn d-xpos" onClick=${() => moveSplitItem(0, 'right', 'x')}>오른쪽 ${gift ? '상자' : 'x 상자'} 1개</button>`}
                      ${scales[0].right.num !== 0 && html`<button class="dock-btn d-pos" onClick=${() => moveSplitItem(0, 'right', 'num')}>오른쪽 ${scales[0].right.num > 0 ? '추' : '풍선'} 1개</button>`}
                    `}
                    ${splitReady && html`<button class="dock-btn d-green pulse-highlight" onClick=${confirmSplit}>똑같이 나눴어요! (저울 1대만 남기기)</button>`}
                  </div>
                </div>`}
            </div>

            <div class="floating-dock" role="toolbar" aria-label="조작 도구" style=${isW6 && g.w6.done && g.w6.lv != null ? 'display:none' : null}>
              ${isEq && html`
                ${g.eq.mode === 'tap' ? html`
                  <div class="dock-section">
                    <button class=${'dock-btn tray-btn d-pos' + (!g.eq.touched && g.eq.start === 0 ? ' nudge' : '')} aria-label="추 1개 올리기" disabled=${g.eq.done} onClick=${() => eqStep(1)}><i class="gi w"></i> 올리기</button>
                    <button class=${'dock-btn tray-btn d-neg' + (!g.eq.touched && g.eq.start > 0 ? ' nudge' : '')} aria-label="추 1개 내리기" disabled=${g.eq.done || g.eq.guess === 0} onClick=${() => eqStep(-1)}>내리기</button>
                  </div>` : html`
                  <div class="dock-section">
                    ${g.eq.options.map(n => html`
                      <button key=${n} class="dock-btn tray-btn pick d-pos" aria-label=${`추 ${n}개 올리기`} disabled=${g.eq.done || g.eq.guess !== 0 || g.eq.tried.includes(n)} onClick=${() => eqPick(n)}><i class="gi w"></i><span class="num">${n}</span></button>`)}
                  </div>`}
                <div class="dock-section">
                  ${g.eq.mode === 'tap' && html`<button class="booth-btn ghost" disabled=${g.eq.done} onClick=${eqRetry}>처음으로</button>`}
                  ${g.eq.lv == null && html`<button class="booth-btn ghost" onClick=${newProblem}>새 문제</button>`}
                </div>`}
              ${isW6 && html`
                <div class="dock-section opt-list">
                  ${g.w6.opts.map(o => html`
                    <button key=${o.id} class="dock-btn tray-btn opt d-light" disabled=${g.w6.done || !!g.w6.trial || g.w6.tried.includes(o.id)} onClick=${() => w6Choose(o.id)}>${o.label}</button>`)}
                </div>
                ${g.w6.lv == null && html`<div class="dock-section"><button class="booth-btn ghost" onClick=${newProblem}>새 문제</button></div>`}`}
              ${isW3 && (g.w3.phase === 'ask' ? html`
                <div class="dock-section">
                  <span class="dock-label">${g.w3.check ? 'x 는?' : '상자 안에는 추가'}</span>
                  ${g.w3.xOpts.map(n => html`
                    <button key=${n} class="dock-btn tray-btn pick d-xpos" aria-label=${`${n}개`} disabled=${g.w3.done || g.w3.trial != null || g.w3.triedX.includes(n)} onClick=${() => w3Answer(n)}><span class="num">${n}</span></button>`)}
                </div>
                ${g.w3.lv == null && html`<div class="dock-section"><button class="booth-btn ghost" onClick=${newProblem}>새 문제</button></div>`}
              ` : g.w3.mode === 'plan' ? html`
                ${g.w3.A > 0 ? html`
                  <div class="dock-section">
                    <span class="dock-label">양쪽에서 몇 개씩?</span>
                    ${g.w3.planOpts.map(n => html`
                      <button key=${n} class="dock-btn tray-btn pick d-neg" aria-label=${`양쪽에서 ${n}개 내리기`} disabled=${g.w3.attempt != null || g.w3.tried.includes(n)} onClick=${() => w3Plan(n)}><span class="num">−${n}</span></button>`)}
                  </div>` : html`
                  <div class="dock-section">
                    <span class="dock-label">저울 몇 대로 나눌까요?</span>
                    ${g.w3.splitOpts.map(m => html`
                      <button key=${m} class="dock-btn tray-btn pick d-div" aria-label=${`저울 ${m}대로 나누기`} disabled=${!!g.w3.splitShow || g.w3.triedS.includes(m)} onClick=${() => w3Split(m)}><span class="num">${m}대</span></button>`)}
                  </div>`}
                ${g.w3.lv == null && html`<div class="dock-section"><button class="booth-btn ghost" onClick=${newProblem}>새 문제</button></div>`}
              ` : html`
                ${g.w3.a > 0 && html`
                  <div class="dock-section">
                    <button class=${'dock-btn tray-btn d-neg' + (!g.w3.touched ? ' nudge' : '')} aria-label="양쪽에서 1개씩 내리기" disabled=${g.w3.A === 0 || !!g.w3.splitShow} onClick=${() => w3Step(-1)}>양쪽에서 내리기</button>
                  </div>`}
                ${g.w3.n > 1 && html`
                  <div class="dock-section">
                    ${g.w3.splitOpts.map((m, k) => html`
                      <button key=${m} class=${'dock-btn tray-btn d-div' + (g.w3.a === 0 && !g.w3.touched && k === 0 ? ' nudge' : '')} aria-label=${`저울 ${m}대로 나누기`} disabled=${g.w3.N === 1 || !!g.w3.splitShow || g.w3.triedS.includes(m)} onClick=${() => w3Split(m)}>저울 ${m}대로 나누기</button>`)}
                  </div>`}
                <div class="dock-section"><button class="booth-btn ghost" onClick=${w3Retry}>처음으로</button></div>`)}
              ${isW2 && (g.w2.phase === 'predict' ? html`
                <div class="dock-section">
                  <button class="dock-btn tray-btn d-pos" disabled=${g.w2.shown} onClick=${() => w2Predict('>')}>왼쪽이 내려가요</button>
                  <button class="dock-btn tray-btn d-green" disabled=${g.w2.shown} onClick=${() => w2Predict('=')}>수평 그대로</button>
                  <button class="dock-btn tray-btn d-pos" disabled=${g.w2.shown} onClick=${() => w2Predict('<')}>오른쪽이 내려가요</button>
                </div>
                ${g.w2.shown && !g.w2.done && html`<div class="dock-section"><button class="dock-btn tray-btn d-light nudge" onClick=${w2Retry}>다시 해 보기</button></div>`}
                ${g.w2.lv == null && html`<div class="dock-section"><button class="booth-btn ghost" onClick=${newProblem}>새 문제</button></div>`}
              ` : g.w2.phase === 'weigh' ? html`
                <div class="dock-section">
                  <span class="dock-label">상자 반대쪽에</span>
                  <button class=${'dock-btn tray-btn d-pos' + (!g.w2.touched ? ' nudge' : '')} aria-label="추 1개 올리기" disabled=${g.w2.done} onClick=${() => w2Step('other', 1)}><i class="gi w"></i> 올리기</button>
                  <button class="dock-btn tray-btn d-neg" aria-label="추 1개 내리기" disabled=${g.w2.done || g.w2.O === 0} onClick=${() => w2Step('other', -1)}>내리기</button>
                </div>
              ` : html`
                ${['left', 'right'].map(sd => { const role = sd === g.w2.bx ? 'box' : 'other', nm = sd === 'left' ? '왼쪽' : '오른쪽'; return html`
                  <div key=${sd} class=${'dock-section side-ctl' + (g.w2.linked ? ' linked' : '')}>
                    <span class="dock-label">${nm}</span>
                    <button class=${'dock-btn tray-btn d-neg' + (role === 'box' && !g.w2.link && g.w2.A === g.w2.a && w2Bal ? ' nudge' : '')} aria-label=${nm + ' 추 1개 내리기'} disabled=${g.w2.done} onClick=${() => w2Step(role, -1)}>−</button>
                    <button class="dock-btn tray-btn d-pos" aria-label=${nm + ' 추 1개 올리기'} disabled=${g.w2.done} onClick=${() => w2Step(role, 1)}>＋</button>
                  </div>`; })}
                ${g.w2.link && html`
                  <div class="dock-section">
                    <button class=${'dock-btn tray-btn link-btn' + (g.w2.linked ? ' on' : '') + (!g.w2.linked && g.w2.A === g.w2.a ? ' nudge' : '')} aria-pressed=${g.w2.linked} disabled=${g.w2.done} onClick=${w2Link}>${g.w2.linked ? '양쪽 묶임' : '양쪽 묶기'}</button>
                  </div>`}
                <div class="dock-section"><button class="booth-btn ghost" disabled=${g.w2.done} onClick=${w2Retry}>처음으로</button></div>`)}
              ${simple ? null : !multi ? html`
                <div class=${'dock-section' + (!targetSide && !locked ? ' needs-select' : '')}>
                  <span class="dock-label">① 대상:</span>
                  ${[['both', '양변 동시'], ['left', '좌변만'], ['right', '우변만']].map(([v, label]) => html`
                    <button key=${v} class=${'num-chip' + (targetSide === v ? ' active' : '')} aria-pressed=${targetSide === v} disabled=${locked} onClick=${pick(() => setTargetSide(v))}>${label}</button>`)}
                </div>
                <div class=${'dock-section' + (!stepSize && !locked ? ' needs-select' : '')}>
                  <span class="dock-label">② 개수:</span>
                  ${[1, 2, 3, 4, 5, 6].map(n => html`
                    <button key=${n} class=${'num-chip' + (stepSize === n ? ' active' : '')} aria-pressed=${stepSize === n} disabled=${locked} onClick=${pick(() => setStepSize(n))}>${n}</button>`)}
                </div>
                <div class="dock-section">
                  <span class="dock-label">③ 실행:</span>
                  <button class=${'dock-btn d-pos' + (ready ? '' : ' locked-action')} disabled=${locked} onClick=${() => handleAction('num', 1)}>+${stepSize || '?'} 추</button>
                  <button class=${'dock-btn d-neg' + (ready ? '' : ' locked-action')} disabled=${locked} onClick=${() => handleAction('num', -1)}>−${stepSize || '?'} 풍선</button>
                  ${tools.x && html`
                    <button class=${'dock-btn d-xpos' + (ready ? '' : ' locked-action')} disabled=${locked} onClick=${() => handleAction('x', 1)}>+${stepSize || '?'}x</button>
                    <button class=${'dock-btn d-xneg' + (ready ? '' : ' locked-action')} disabled=${locked} onClick=${() => handleAction('x', -1)}>−${stepSize || '?'}x</button>`}
                  ${tools.mul && html`<button class=${'dock-btn d-div' + (ready ? '' : ' locked-action')} disabled=${locked} onClick=${handleMultiply}>${stepSize || '?'}배로 늘리기</button>`}
                </div>
                ${(tools.split || tools.negate) && html`
                  <div class="dock-section">
                    ${tools.split && html`<button class="dock-btn d-div" disabled=${cleared || animating || awaiting} onClick=${handleAddScale}>빈 저울 가져오기</button>`}
                    ${tools.negate && html`<button class="dock-btn d-div" disabled=${locked} onClick=${handleNegate}>×(−1)</button>`}
                  </div>`}
              ` : html`
                <div class="dock-section">
                  <button class="dock-btn d-div" disabled=${scales.length >= MAX_SCALES} onClick=${handleAddScale}>빈 저울 더 가져오기 (지금 ${scales.length}대)</button>
                  <button class="booth-btn ghost" onClick=${cancelSplit}>나누기 취소</button>
                </div>`}
              ${!simple && html`
                <div class="dock-section">
                  <button class="dock-btn d-light" disabled=${animating || !g.past.length || cleared} onClick=${handleUndo}>↩ 되돌리기</button>
                  <button class="booth-btn ghost" disabled=${animating} onClick=${handleReset}>리셋</button>
                  ${(!step) && html`<button class="booth-btn ghost" disabled=${animating} onClick=${newProblem}>새 문제</button>`}
                </div>`}
            </div>
          </main>

          <aside class=${'notebook-sidebar' + (showNote ? ' mobile-open' : '')} aria-label="풀이 노트">
            <div class="notebook-header">
              <span>풀이 노트<span class="n">${g.log.length - 1}단계</span></span>
              <div style="display:flex;gap:6px">
                <button class="mini-btn" onClick=${copyNote}>복사</button>
                ${narrow && html`<button class="mini-btn" onClick=${() => setShowNote(false)}>닫기</button>`}
              </div>
            </div>
            <div class="notebook-body">
              ${g.log.map((it, i) => html`
                <div key=${i} class=${'log-step' + (i === 0 ? ' first' : '')}>
                  <div class="log-action">${i === 0 ? '시작: ' + it.action : `${i}. ${it.action}`}</div>
                  <div class="log-eq">${it.eq}</div>
                  ${it.note && html`<div class="log-note">${it.note}</div>`}
                </div>`)}
              ${cleared && (hasBoxes || gift) && html`
                <div class="log-step final">
                  <div class="log-action">상자 1개의 무게 구하기 완료!</div>
                  <div class="log-eq">∴ ${gift ? '상자' : 'x'} = ${sgn(secret)}</div>
                  ${!step && html`<div class="log-note">검산: ${checkText}</div>`}
                </div>`}
            </div>
            <div class="notebook-footer">
              ${isEq ? html`<b>= 는 "양쪽이 같다"는 뜻이에요.</b> 저울이 수평일 때만 = 를 쓸 수 있어요.` : html`<b>조작 방법:</b> <b>① 대상</b>과 <b>② 개수</b>를 스스로 정한 뒤 <b>③ 실행</b>을 누르세요. 실수했다면 <b>↩ 되돌리기</b>(Ctrl+Z).`}
            </div>
          </aside>
        </div>

        ${modal === 'custom' && html`
          <div class="modal-backdrop" onClick=${() => setModal(null)}>
            <div class="modal-card" role="dialog" aria-label="문제 만들기" onClick=${e => e.stopPropagation()}>
              <h3>내 방정식 문제 만들기</h3>
              <p style="margin:0 0 10px">빈칸과 정답(x)을 넣으면 우변의 숫자가 자동으로 맞춰집니다.</p>
              <div class="custom-input-row">
                <input type="number" aria-label="좌변 x의 개수" min="1" max="4" value=${form.lx} onInput=${e => setForm({ ...form, lx: e.target.value })} />
                <span>x + (</span>
                <input type="number" aria-label="좌변의 숫자" min="-9" max="9" value=${form.lnum} onInput=${e => setForm({ ...form, lnum: e.target.value })} />
                <span>) =</span>
                <input type="number" aria-label="우변 x의 개수" min="0" max="3" value=${form.rx} onInput=${e => setForm({ ...form, rx: e.target.value })} />
                <span>x + <b>?</b></span>
              </div>
              <div class="custom-input-row" style="background:#fef3c7">
                <span>숨겨진 정답 x =</span>
                <input type="number" aria-label="정답 x" min="-6" max="6" value=${form.x} onInput=${e => setForm({ ...form, x: e.target.value })} />
              </div>
              ${customProb.error
                ? html`<div class="preview-row bad">${customProb.error}</div>`
                : html`<div class="preview-row">${fmt(customProb.l)} = ${fmt(customProb.r)}</div>`}
              ${shareLink && html`<input class="link-box" readonly value=${shareLink} aria-label="문제 링크" onFocus=${e => e.target.select()} />`}
              <div class="modal-actions">
                <button class="booth-btn ghost" onClick=${() => setModal(null)}>취소</button>
                <button class="dock-btn d-light" disabled=${!!customProb.error} onClick=${makeLink}>링크 만들기</button>
                <button class="dock-btn d-pos" disabled=${!!customProb.error} onClick=${applyCustom}>이 문제로 시작</button>
              </div>
            </div>
          </div>`}

        ${intro != null && DEMOS[intro] && html`
          <div class="modal-backdrop" onClick=${closeIntro}>
            <div class="modal-card intro-card" role="dialog" aria-label=${(STAGES.find(x => x.id === intro) || {}).name + ' 시범'} onClick=${e => e.stopPropagation()}>
              <h3>${(STAGES.find(x => x.id === intro) || {}).name}</h3>
              <${Demo} stage=${intro} />
              <div class="modal-actions" style="justify-content:center">
                <button class="dock-btn d-green start-btn" onClick=${closeIntro}>▶ 나도 해 보기</button>
              </div>
            </div>
          </div>`}

        ${modal === 'courseDone' && html`
          <div class="modal-backdrop" onClick=${() => setModal(null)}>
            <div class="modal-card course-done" role="dialog" aria-label="부스 코스 완주" onClick=${e => e.stopPropagation()}>
              <h3>🎉 부스 코스 완주!</h3>
              <p>저울을 기울이지 않으려고 <b>양쪽에 똑같이</b> 했죠? 그게 바로 중학교 1학년에서 배우는 <b>등식의 성질</b>이에요.</p>
              <div class="steps">3x + 1 = 7<br /><small>양변에서 1 빼기</small><br />3x = 6<br /><small>양변을 3으로 나누기</small><br />x = 2</div>
              <p>그래서 저울이 없어도 식만 보고 방정식을 풀 수 있어요. 더 해 보고 싶으면 지도에서 다른 단계를 골라 보세요!</p>
              <div class="modal-actions"><button class="booth-btn primary" onClick=${() => setModal(null)}>지도 보기</button></div>
            </div>
          </div>`}

        ${modal === 'badges' && html`
          <div class="modal-backdrop" onClick=${() => setModal(null)}>
            <div class="modal-card" role="dialog" aria-label="배지" onClick=${e => e.stopPropagation()}>
              <h3>내 배지 (${badgeCount}/${BADGES.length})</h3>
              <div class="badge-grid">
                ${BADGES.map(b => html`
                  <div key=${b.id} class=${'badge-card' + (store.badges[b.id] ? ' got' : '')}>
                    <div class="ico" aria-hidden="true">${b.icon}</div>
                    <div><div class="nm">${b.name}</div><div class="how">${b.how}</div></div>
                  </div>`)}
              </div>
              <div class="modal-actions"><button class="booth-btn primary" onClick=${() => setModal(null)}>닫기</button></div>
            </div>
          </div>`}

        ${modal === 'challenge' && html`
          <div class="modal-backdrop" onClick=${() => setModal(null)}>
            <div class="modal-card" role="dialog" aria-label="도전장 보내기" onClick=${e => e.stopPropagation()}>
              <h3>친구에게 도전장 보내기</h3>
              <p style="margin:0 0 10px">방금 푼 문제를 내 기록과 함께 링크로 보냅니다. 친구가 링크를 열면 같은 문제가 나와요.</p>
              <div class="custom-input-row" style="font-size:0.95rem">
                <span>내 이름(별명)</span>
                <input type="text" maxlength="12" aria-label="내 이름 또는 별명" style="width:150px" value=${store.name} onInput=${e => { setChallengeLink(''); setStore(s => ({ ...s, name: e.target.value.slice(0, 12) })); }} />
              </div>
              <div class="preview-row" style="font-size:1rem">
                ${(store.name || '').trim() || '친구'}의 도전장<br />
                <span style="font-size:1.3rem">${fmt(g.init.l)} = ${fmt(g.init.r)}</span><br />
                나는 저울을 ${g.tilts === 0 ? '한 번도 기울이지 않고' : g.tilts + '번만 기울이고'} 풀었어!
              </div>
              ${challengeLink && html`
                <p style="margin:0;font-size:0.78rem">링크를 복사했어요. 복사가 안 됐다면 아래 주소를 눌러 직접 복사하세요.</p>
                <input class="link-box" readonly value=${challengeLink} aria-label="도전장 링크" onFocus=${e => e.target.select()} />`}
              <div class="modal-actions">
                <button class="booth-btn ghost" onClick=${() => setModal(null)}>닫기</button>
                <button class="dock-btn d-pos" onClick=${makeChallenge}>도전장 링크 만들기</button>
              </div>
            </div>
          </div>`}

        ${badgeToast && !modal && html`
          <div class="badge-toast" role="status" onClick=${() => { setBadgeToast(null); setModal('badges'); }}>
            새 배지! ${badgeToast.map(id => { const b = BADGES.find(x => x.id === id); return b ? b.name : ''; }).join(', ')}
          </div>`}

        ${modal === 'menu' && html`
          <div class="modal-backdrop" onClick=${() => setModal(null)}>
            <div class="modal-card menu-card" role="dialog" aria-label="메뉴" onClick=${e => e.stopPropagation()}>
              <h3>메뉴</h3>
              <div class="menu-list">
                <button class="booth-btn" onClick=${() => setModal('badges')}>🏅 내 배지 보기 (${badgeCount}/${BADGES.length})</button>
                <button class="booth-btn" onClick=${() => setModal('help')}>도움말</button>
                ${askReset
                  ? html`<button class="booth-btn danger" onClick=${resetRecords}>정말 지울까요? 한 번 더 누르면 지워져요</button>`
                  : html`<button class="booth-btn ghost" onClick=${() => setAskReset(true)}>초기화 (처음부터 다시)</button>`}
              </div>
              <div class="menu-small">
                <button onClick=${() => { setShareLink(''); setModal('custom'); setView('play'); }}>문제 만들기</button>
                <button onClick=${() => { setModal(null); goStage(1); setView('play'); }}>예전 방식 연습</button>
                <button aria-pressed=${!!store.openAll} onClick=${() => setStore(st => ({ ...st, openAll: !st.openAll }))}>${store.openAll ? '레벨 잠그기' : '모든 레벨 열기'}</button>
                <button disabled=${view === 'map' || simple || !!step || !cleared} title="방정식 연습에서 문제를 푼 직후에 보낼 수 있어요" onClick=${() => { setChallengeLink(''); setModal('challenge'); }}>도전장 보내기</button>
              </div>
              <div class="modal-actions"><button class="booth-btn primary" onClick=${() => setModal(null)}>닫기</button></div>
            </div>
          </div>`}

        ${modal === 'help' && html`
          <div class="modal-backdrop" onClick=${() => setModal(null)}>
            <div class="modal-card" role="dialog" aria-label="도움말" onClick=${e => e.stopPropagation()}>
              <h3>이렇게 해요</h3>
              <ul>
                <li><b>= 는 "양쪽이 같다"</b>는 뜻이에요. 저울이 수평일 때만 = 를 쓸 수 있어요.</li>
                <li><b>추(+1)</b>는 접시를 무겁게, <b>풍선(−1)</b>은 가볍게 해요. 풍선은 추를 하나씩 달고 날아가요. 그래서 +1과 −1이 만나면 0이 됩니다.</li>
                <li><b>① 대상</b>(어느 접시) → <b>② 개수</b> → <b>③ 실행</b> 순서로 조작해요.</li>
                <li>저울이 <b>수평(=)</b>을 유지해야 등식이 성립해요. 그래서 <b>양변에 똑같이</b> 해야 합니다.</li>
                <li>상자가 여러 개면 <b>빈 저울 가져오기</b>로 똑같이 나누어 담아요. (나눗셈)</li>
                <li>목표: 한쪽에 <b>x 상자 1개</b>, 반대쪽에 <b>숫자만</b> 남기기! 그다음 상자 안의 값을 맞히면 상자가 열려요.</li>
                <li>문제를 풀면 <b>도전장</b>으로 친구에게 같은 문제를 보낼 수 있어요. <b>배지</b>도 모아 보세요.</li>
                <li><b>↩ 되돌리기</b>로 한 단계씩 돌아갈 수 있어요. (Ctrl+Z)</li>
                <li>저울을 <b>한 번도 기울이지 않고</b>, 힌트 없이 풀면 별 3개예요.</li>
              </ul>
              <p style="margin:0 0 6px"><b>안내(도움) 수준</b></p>
              <div class="mode-row" role="group" aria-label="안내 수준">
                ${[['auto', '자동 (풀수록 줄어듦)'], ['full', '항상 자세히'], ['none', '항상 스스로']].map(([v, label]) => html`
                  <button key=${v} class=${'mode-chip' + (store.helpMode === v ? ' active' : '')} aria-pressed=${store.helpMode === v} onClick=${() => setStore(s => ({ ...s, helpMode: v }))}>${label}</button>`)}
              </div>
              <p style="margin:6px 0 12px;font-size:0.9rem;color:#4f4f55">자동: 스테이지마다 처음 3문제는 방법까지, 다음 3문제는 목표만, 그다음부터는 안내 없이 풉니다. 막히면 [힌트] 버튼으로 한 단계씩 펼칠 수 있어요. (힌트를 쓴 문제는 ★ 최대 2개)</p>
              <p style="margin:0"><b>선생님께:</b> [문제 만들기]에서 만든 문제는 [링크 만들기]로 학생에게 그대로 보낼 수 있어요. 별·기록은 이 기기의 브라우저에만 저장됩니다.</p>
              <div class="modal-actions">
                <button class="dock-btn d-neg" onClick=${resetRecords}>내 기록 지우기</button>
                <button class="dock-btn d-pos" onClick=${() => setModal(null)}>닫기</button>
              </div>
            </div>
          </div>`}
      </div>`;
  }

  document.addEventListener('touchstart', function () {}, { passive: true });   // iOS에서 :active(눌림 효과)가 바로 보이게
  render(html`<${App} />`, document.getElementById('root'));
})();
