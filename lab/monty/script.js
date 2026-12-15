// 몬티홀 문제 (부스용)
// ① 직접 해 보기: 고르고 → 사회자가 염소 문을 열고 → [바꾼다]/[그대로] → 결과와 '만약 ~했다면'
// ② 많이 해 보기: 같은 설정으로 '바꿈'과 '그대로'를 동시에 여러 번, 이론값과 비교
// ③ 왜 그럴까?: 경우의 수 표, 흔한 오개념, 문 100개
'use strict';

const $ = (s) => document.querySelector(s);
const $$ = (s) => [...document.querySelectorAll(s)];

// ---------- 설정 ----------
const S = { n: 3, cars: 1, open: 'one', knows: true };
// 사회자가 여는 문 수: 1개 또는 '하나만 남기고 전부'(자동차가 여러 대면 남는 문 = 자동차 수)
const hostOpens = () => (S.open === 'one' ? 1 : S.n - S.cars - 1);

function gcd(a, b) { return b ? gcd(b, a % b) : a; }
function frac(p, q) { const g = gcd(p, q); return `${p / g}/${q / g}`; }
// 이론 확률 (사회자가 알 때: 그대로 c/n, 바꿈 c(n-1)/(n(n-1-k)) / 모를 때(염소만 나온 판만 보면): 닫힌 문 모두 c/(n-k))
function theory() {
  const n = S.n, c = S.cars, k = hostOpens();
  if (S.knows) return { st: c / n, sw: c * (n - 1) / (n * (n - 1 - k)), stF: frac(c, n), swF: frac(c * (n - 1), n * (n - 1 - k)) };
  return { st: c / (n - k), sw: c / (n - k), stF: frac(c, n - k), swF: frac(c, n - k) };
}
// 가장 좋은 전략 (예상과 비교용)
function bestStrategy() { const t = theory(); return Math.abs(t.sw - t.st) < 1e-9 ? 'same' : (t.sw > t.st ? 'switch' : 'stay'); }

function sample(arr, k) {
  const a = arr.slice();
  for (let i = a.length - 1; i > 0; i--) { const j = Math.floor(Math.random() * (i + 1)); [a[i], a[j]] = [a[j], a[i]]; }
  return a.slice(0, k);
}
const pick = (arr) => arr[Math.floor(Math.random() * arr.length)];
const range = (n) => Array.from({ length: n }, (_, i) => i);
const pct = (w, n) => (n ? (w / n * 100) : 0);

// 사회자가 열 문 고르기. 모르는 사회자는 아무 문이나 연다(자동차가 나오면 그 판은 무효)
function hostChoose(cars, chosen) {
  const others = range(S.n).filter((i) => i !== chosen);
  const pool = S.knows ? others.filter((i) => !cars.has(i)) : others;
  return sample(pool, hostOpens());
}

// ---------- 예상 ----------
const PRED_TXT = { switch: '🔄 바꾸는 게 유리', stay: '✋ 그대로가 유리', same: '⚖️ 똑같다' };
const PRED_ICO = { switch: '🔄', stay: '✋', same: '⚖️' };
let pred = null;
function setPred(p) {
  pred = p;
  $('#predChip').innerHTML = `${PRED_ICO[p]}<span class="long"> 내 예상: ${PRED_TXT[p].slice(PRED_ICO[p].length + 1)}</span>`;
  $('#predModal').classList.remove('on');
  // 미션 창은 내용을 가리지 않게 닫아 두고, 머리띠의 🎯 단추만 살짝 흔들어 알려 준다
  const mb = document.querySelector('.booth-mis-btn');
  if (mb && mb.animate) mb.animate([{ transform: 'scale(1)' }, { transform: 'scale(1.18)' }, { transform: 'scale(1)' }], { duration: 500, iterations: 3 });
}
$$('.pred-btns button').forEach((b) => b.addEventListener('click', () => setPred(b.dataset.pred)));
$('#predChip').addEventListener('click', () => $('#predModal').classList.add('on'));
function predLine() {
  if (!pred) return '';
  const best = bestStrategy();
  return pred === best
    ? `내 예상 <b>${PRED_TXT[pred]}</b> → 맞았어요! 🎉`
    : `내 예상은 <b>${PRED_TXT[pred]}</b>였는데… 결과는 <b>${PRED_TXT[best]}</b>!`;
}

// ---------- 탭 ----------
function showTab(name) {
  $$('.tab').forEach((t) => t.classList.toggle('on', t.dataset.tab === name));
  $$('.pane').forEach((p) => p.classList.toggle('on', p.id === 'tab-' + name));
  if (name === 'sim') { simSettingLine(); drawChart(); }
  scrollTo(0, 0);
}
$$('.tab').forEach((t) => t.addEventListener('click', () => showTab(t.dataset.tab)));

// ---------- ① 직접 해 보기 ----------
const stats = { sw: { w: 0, n: 0 }, st: { w: 0, n: 0 }, void: 0 };
let G = null;     // 지금 판
let doorEls = [];

function newRound() {
  G = { cars: new Set(sample(range(S.n), S.cars)), first: null, chosen: null, opened: new Set(), phase: 'pick' };
  const box = $('#doors');
  box.className = 'doors' + (S.n > 10 ? ' many' : S.n > 5 ? ' mid' : '');
  box.innerHTML = '';
  doorEls = range(S.n).map((i) => {
    const b = document.createElement('button');
    b.type = 'button'; b.className = 'door';
    b.innerHTML = `<span class="prize">${G.cars.has(i) ? '🚗' : '🐐'}</span><span class="front">${i + 1}</span>`;
    b.setAttribute('aria-label', `${i + 1}번 문`);
    b.addEventListener('click', () => onDoor(i));
    box.appendChild(b);
    return b;
  });
  $('#msg').textContent = S.n > 10 ? `문 ${S.n}개 중 하나를 골라 보세요! 🚗는 ${S.cars}대예요.` : '문을 하나 골라 보세요! 하나 뒤에 🚗 자동차가 있어요.';
  if (S.cars > 1 && S.n <= 10) $('#msg').textContent = `문을 하나 골라 보세요! 🚗 자동차가 ${S.cars}대 숨어 있어요.`;
  $('#actions').innerHTML = '';
  $('#whatif').innerHTML = '';
}

function mark() {
  doorEls.forEach((d, i) => {
    d.classList.toggle('sel', i === G.chosen);
    d.classList.toggle('first', G.first !== null && i === G.first && G.phase !== 'pick');
    // 열린 문은 누를 수 없음 (열린 염소 문을 최종 선택하던 오류 수정)
    d.disabled = G.phase === 'host' || G.phase === 'done' || d.classList.contains('open');
  });
}

function onDoor(i) {
  if (G.opened.has(i)) return;
  if (G.phase === 'pick') {
    G.first = G.chosen = i; G.phase = 'host';
    if (window.BOOTH) BOOTH.sound('tap');
    mark();
    $('#msg').textContent = '사회자가 🐐 문을 열고 있어요…';
    setTimeout(hostOpen, 650);
  } else if (G.phase === 'decide') {
    finish(i);
  }
}

function hostOpen() {
  const opens = hostChoose(G.cars, G.first);
  opens.forEach((i) => { G.opened.add(i); doorEls[i].classList.add('open'); });
  if (opens.some((i) => G.cars.has(i))) {           // 모르는 사회자가 자동차를 열어 버림 → 무효
    stats.void++;
    if (window.BOOTH) BOOTH.sound('no');
    G.phase = 'done'; mark(); updateScore();
    $('#msg').innerHTML = '😱 사회자가 모르고 <b>자동차 문</b>을 열어 버렸어요! 이 판은 <b>무효</b>예요.';
    $('#whatif').textContent = '무효 판은 기록에 넣지 않아요. 염소가 나온 판만 비교해야 공정해요.';
    nextButton();
    return;
  }
  G.phase = 'decide'; mark(); $('#doors').classList.add('decide');
  const rest = closedOthers();
  const who = S.knows ? '답을 아는 사회자가' : '아무것도 모르는 사회자가 우연히';
  $('#msg').innerHTML = `${who} 🐐 문 ${opens.length}개를 열었어요. <b>바꿀까요?</b>`;
  const a = $('#actions'); a.innerHTML = '';
  const bs = document.createElement('button'); bs.type = 'button'; bs.className = 'booth-btn primary sw';
  const bt = document.createElement('button'); bt.type = 'button'; bt.className = 'booth-btn primary st';
  bt.innerHTML = `✋ 그대로<span class="long"> (${G.first + 1}번)</span>`;
  bt.addEventListener('click', () => finish(G.first));
  if (rest.length === 1) {
    bs.innerHTML = `🔄 바꾼다<span class="long"> (${rest[0] + 1}번으로)</span>`;
    bs.addEventListener('click', () => finish(rest[0]));
  } else {
    bs.textContent = '🔄 바꾼다';
    bs.addEventListener('click', () => { $('#msg').innerHTML = '바꿀 <b>닫힌 문</b>을 눌러 주세요.'; doorEls.forEach((d, i) => { if (rest.includes(i)) d.animate([{ transform: 'translateY(0)' }, { transform: 'translateY(-8px)' }, { transform: 'translateY(0)' }], 400); }); });
  }
  a.append(bs, bt);
}

function closedOthers() { return range(S.n).filter((i) => i !== G.first && !G.opened.has(i)); }

function finish(final) {
  const switched = final !== G.first;
  const rest = closedOthers();
  G.chosen = final; G.phase = 'done'; $('#doors').classList.remove('decide');
  doorEls.forEach((d) => d.classList.add('open'));
  mark();
  const win = G.cars.has(final);
  if (win) doorEls[final].classList.add('win');
  const s = switched ? stats.sw : stats.st;
  s.n++; if (win) s.w++;
  updateScore();

  $('#msg').innerHTML = (win ? '🎉 <b>🚗 자동차</b>를 얻었어요!' : '😅 <b>🐐 염소</b>가 나왔어요.') + (switched ? ' (바꿈)' : ' (그대로)');
  // 만약 ~했다면?
  const stayRes = G.cars.has(G.first) ? '🚗' : '🐐';
  if (switched) {
    $('#whatif').innerHTML = `만약 <b>그대로</b> 뒀다면 → ${stayRes}`;
  } else if (rest.length === 1) {
    $('#whatif').innerHTML = `만약 <b>바꿨다면</b> (${rest[0] + 1}번) → ${G.cars.has(rest[0]) ? '🚗' : '🐐'}`;
  } else {
    const k = rest.filter((i) => G.cars.has(i)).length;
    $('#whatif').innerHTML = `만약 <b>바꿨다면</b> → 닫힌 다른 문 ${rest.length}개 중 🚗가 ${k}개 있었어요`;
  }
  if (window.BOOTH) { BOOTH.sound(win ? 'win' : 'no'); if (win) BOOTH.confetti(50); }
  nextButton();
  maybeLearn();
}

function nextButton() {
  const a = $('#actions'); a.innerHTML = '';
  const b = document.createElement('button'); b.type = 'button'; b.className = 'booth-btn primary next'; b.textContent = '다음 판 ▶';
  b.addEventListener('click', newRound);
  a.append(b);
}

function updateScore() {
  const f = (s) => s.n ? `${s.w}/${s.n}판 승 · ${Math.round(pct(s.w, s.n))}%` : '0판';
  $('#swBar').style.width = pct(stats.sw.w, stats.sw.n) + '%';
  $('#stBar').style.width = pct(stats.st.w, stats.st.n) + '%';
  $('#swTxt').textContent = f(stats.sw);
  $('#stTxt').textContent = f(stats.st);
  $('#voidTxt').textContent = stats.void ? `무효(사회자가 자동차를 연 판): ${stats.void}판` : '';
}

function maybeLearn() {
  const box = $('#playLearn');
  if (stats.sw.n >= 3 && stats.st.n >= 3) {
    const a = Math.round(pct(stats.sw.w, stats.sw.n)), b = Math.round(pct(stats.st.w, stats.st.n));
    box.innerHTML = `📊 지금까지 <b>바꿨을 때 ${a}%</b>, <b>그대로일 때 ${b}%</b> 이겼어요.` +
      (pred ? `<br>내 예상은 <b>${PRED_TXT[pred]}</b>. 몇 판만으로는 우연이 클 수 있어요.` : '') +
      '<div class="go"><button type="button" class="booth-btn ghost" id="goSim">② 1000번 돌려서 확인하기 ▶</button></div>';
    box.classList.remove('hidden');
    $('#goSim').addEventListener('click', () => showTab('sim'));
  } else if (stats.sw.n + stats.st.n >= 2) {
    const need = [];
    if (stats.sw.n < 3) need.push(`바꾸기 ${3 - stats.sw.n}번`);
    if (stats.st.n < 3) need.push(`그대로 ${3 - stats.st.n}번`);
    box.innerHTML = `👉 비교하려면 ${need.join(', ')} 더 해 보세요.`;
    box.classList.remove('hidden');
  }
}

// ---------- 설정 바꾸기 ----------
function syncCarsOptions() {
  const sel = $('#optC'), max = Math.max(1, S.n - 2);
  const keep = Math.min(S.cars, max);
  sel.innerHTML = range(max).map((i) => `<option${i + 1 === keep ? ' selected' : ''}>${i + 1}</option>`).join('');
  S.cars = keep;
  $('#allLabel').textContent = S.cars === 1 ? '하나만 남기고 전부' : `${S.cars}개만 남기고 전부`;
}
function applySettings() {
  S.n = +$('#optN').value;
  S.cars = +$('#optC').value;
  syncCarsOptions();
  S.open = document.querySelector('input[name=optOpen]:checked').value;
  S.knows = document.querySelector('input[name=optKnows]:checked').value === 'yes';
  stats.sw = { w: 0, n: 0 }; stats.st = { w: 0, n: 0 }; stats.void = 0;
  updateScore(); $('#playLearn').classList.add('hidden');
  resetSim();
  newRound();
}
['#optN', '#optC'].forEach((s) => $(s).addEventListener('change', applySettings));
$$('input[name=optOpen], input[name=optKnows]').forEach((r) => r.addEventListener('change', applySettings));

function setOptions(o) {
  if (o.n) $('#optN').value = String(o.n);
  syncCarsOptions();
  if (o.cars) $('#optC').value = String(o.cars);
  if (o.open) document.querySelector(`input[name=optOpen][value=${o.open}]`).checked = true;
  if (o.knows !== undefined) document.querySelector(`input[name=optKnows][value=${o.knows ? 'yes' : 'no'}]`).checked = true;
  applySettings();
  $('#adv').open = true;
}
$$('[data-try]').forEach((b) => b.addEventListener('click', () => {
  if (b.dataset.try === 'hundred') setOptions({ n: 100, cars: 1, open: 'all', knows: true });
  else setOptions({ n: 3, cars: 1, open: 'one', knows: false });
  showTab('play');
}));

// ---------- ② 많이 해 보기 ----------
let simHist = { sw: [], st: [] };   // 누적 승률 기록 (그래프용)
let simRunning = false;

function settingText() {
  const k = hostOpens();
  return `지금 설정: 문 ${S.n}개 · 🚗 ${S.cars}대 · 사회자가 🐐 문 ${k}개를 열어요 · 사회자는 위치를 ${S.knows ? '<b>알아요</b>' : '<b>몰라요</b>'}`;
}
function simSettingLine() { $('#simSetting').innerHTML = settingText() + ' <small>(① 아래 ‘도전 설정’에서 바꿔요)</small>'; }

function resetSim() {
  simHist = { sw: [], st: [] };
  ['#simSwBar', '#simStBar'].forEach((s) => { $(s).style.width = '0'; });
  ['#simSwTh', '#simStTh'].forEach((s) => { $(s).style.display = 'none'; });
  $('#simSwTxt').textContent = '-'; $('#simStTxt').textContent = '-'; $('#simVoid').textContent = '';
  $('#simLearn').classList.add('hidden');
  drawChart();
}

// 한 판: 같은 문 배치에서 '그대로'와 '바꿈' 결과를 함께 얻는다
function trial() {
  const cars = new Set(sample(range(S.n), S.cars));
  const first = Math.floor(Math.random() * S.n);
  const opens = hostChoose(cars, first);
  if (opens.some((i) => cars.has(i))) return null;      // 무효 (모르는 사회자가 자동차를 엶)
  const op = new Set(opens);
  const rest = range(S.n).filter((i) => i !== first && !op.has(i));
  return { st: cars.has(first), sw: cars.has(pick(rest)) };
}

function runSim(total) {
  if (simRunning) return;
  simRunning = true;
  $$('.sim-btns button').forEach((b) => { b.disabled = true; });
  resetSim();
  const c = { sw: 0, st: 0, n: 0, void: 0, done: 0 };
  const frames = 50, step = Math.ceil(total / frames);
  const sampleEvery = Math.max(1, Math.floor(total / 300));
  const t = theory();
  (function tick() {
    const end = Math.min(total, c.done + step);
    for (; c.done < end; c.done++) {
      const r = trial();
      if (!r) { c.void++; continue; }
      c.n++; if (r.sw) c.sw++; if (r.st) c.st++;
      if (c.n % sampleEvery === 0 || c.n <= 30) { simHist.sw.push([c.n, c.sw / c.n]); simHist.st.push([c.n, c.st / c.n]); }
    }
    $('#simSwBar').style.width = pct(c.sw, c.n) + '%';
    $('#simStBar').style.width = pct(c.st, c.n) + '%';
    $('#simSwTxt').textContent = `${c.sw}/${c.n} · ${pct(c.sw, c.n).toFixed(1)}%`;
    $('#simStTxt').textContent = `${c.st}/${c.n} · ${pct(c.st, c.n).toFixed(1)}%`;
    $('#simVoid').textContent = c.void ? `무효(사회자가 자동차를 연 판) ${c.void}판은 빼고 계산했어요.` : '';
    simHist.n = c.n; drawChart(c.n);
    if (c.done < total) { requestAnimationFrame(tick); return; }
    // 끝: 이론값 표시와 정리
    [['#simSwTh', t.sw, t.swF], ['#simStTh', t.st, t.stF]].forEach(([s, v, f]) => { const e = $(s); e.style.left = (v * 100) + '%'; e.dataset.l = '이론 ' + f; e.style.display = 'block'; });
    const best = bestStrategy();
    let head;
    if (best === 'switch') {
      const ratio = t.sw / t.st;
      head = `바꾸면 약 <b>${(c.sw / c.n * 100).toFixed(0)}%</b>, 그대로면 약 <b>${(c.st / c.n * 100).toFixed(0)}%</b>. 바꾸는 쪽이 ${ratio >= 1.9 && ratio <= 2.1 ? '약 <b>2배</b>' : '<b>더</b>'} 유리해요!`;
    } else {
      head = `바꾸든 그대로든 둘 다 약 <b>${(c.sw / c.n * 100).toFixed(0)}%</b> 안팎. 사회자가 모르고 연 거라면 정말 반반이에요.`;
    }
    $('#simLearn').innerHTML = `${head}<br>이론값: 바꿈 <b>${t.swF}</b>, 그대로 <b>${t.stF}</b>. 많이 반복할수록 그래프가 점선(이론값)에 가까워져요.` +
      (pred ? `<br>${predLine()}` : '') +
      '<div class="go"><button type="button" class="booth-btn ghost" id="goWhy">③ 왜 그럴까? ▶</button></div>';
    $('#simLearn').classList.remove('hidden');
    $('#goWhy').addEventListener('click', () => showTab('why'));
    if (pred === best && window.BOOTH) BOOTH.confetti(90);
    simRunning = false;
    $$('.sim-btns button').forEach((b) => { b.disabled = false; });
  })();
}
$$('.sim-btns button').forEach((b) => b.addEventListener('click', () => runSim(+b.dataset.count)));

// 누적 승률 그래프
function drawChart(nMax) {
  // 화면 폭에 맞춰 캔버스 크기를 정한다 (폰에서 글자가 작아지지 않게)
  const cv = $('#chart'), g = cv.getContext('2d');
  const W = Math.max(280, Math.round(cv.clientWidth || 760)), H = W < 500 ? 190 : 260, L = W < 500 ? 38 : 46, R = 10, T = 14, B = 28;
  const dpr = window.devicePixelRatio || 1;
  if (cv.width !== Math.round(W * dpr) || cv.height !== Math.round(H * dpr)) { cv.width = Math.round(W * dpr); cv.height = Math.round(H * dpr); cv.style.height = H + 'px'; }
  g.setTransform(dpr, 0, 0, dpr, 0, 0);
  g.clearRect(0, 0, W, H);
  g.font = '13px "Noto Sans KR", system-ui, sans-serif'; g.fillStyle = '#4f4f55'; g.strokeStyle = '#dde3ea'; g.lineWidth = 1;
  const y = (v) => T + (1 - v) * (H - T - B);
  for (let v = 0; v <= 1.0001; v += 0.25) {
    g.beginPath(); g.moveTo(L, y(v)); g.lineTo(W - R, y(v)); g.stroke();
    g.fillText(Math.round(v * 100) + '%', 6, y(v) + 4);
  }
  const last = nMax || simHist.n || 0;
  g.fillText('판 수 →', W - R - 52, H - 8);
  if (!last) {
    g.fillStyle = '#4f4f55';
    const tip = ['위 단추를 눌러 시작해요.', '바꿈(빨강)과 그대로(파랑)의 승률이 어떻게 변하는지 보세요.'];
    if (W >= 640) g.fillText(tip.join(' '), L + 8, H / 2); else tip.forEach((t, i) => g.fillText(t, L + 8, H / 2 - 8 + i * 18));
    return;
  }
  g.fillText(String(last), W - R - 52 - g.measureText(String(last)).width - 10, H - 8);
  const x = (n) => L + (n / last) * (W - L - R);
  const t = theory();
  [[t.sw, '#e4572e'], [t.st, '#3a86ff']].forEach(([v, col]) => {
    g.save(); g.setLineDash([6, 5]); g.strokeStyle = col; g.globalAlpha = .55; g.lineWidth = 2;
    g.beginPath(); g.moveTo(L, y(v)); g.lineTo(W - R, y(v)); g.stroke(); g.restore();
  });
  [[simHist.sw, '#e4572e'], [simHist.st, '#3a86ff']].forEach(([pts, col]) => {
    if (!pts.length) return;
    g.strokeStyle = col; g.lineWidth = 3; g.beginPath();
    pts.forEach(([n, v], i) => (i ? g.lineTo(x(n), y(v)) : g.moveTo(x(n), y(v))));
    g.stroke();
  });
  g.font = '800 14px "Noto Sans KR", system-ui, sans-serif';
  [[simHist.sw, '#e4572e', '바꿈'], [simHist.st, '#3a86ff', '그대로']].forEach(([pts, col, name]) => {
    if (!pts.length) return;
    const [n, v] = pts[pts.length - 1];
    g.fillStyle = col; g.fillText(name, W - R - g.measureText(name).width - 4, y(v) + (v > 0.5 ? -8 : 18));
  });
}

addEventListener('resize', () => { if ($('#tab-sim').classList.contains('on')) drawChart(); });

// ---------- 시작 ----------
syncCarsOptions();
newRound();
updateScore();
drawChart();
