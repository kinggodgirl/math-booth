/* 부스 손님 닉네임 + 익명 체험 기록
   - 손님마다 수학자 이름 + 오늘 번호로 닉네임을 자동으로 붙여요 (예: 가우스 #12). 이름·학번은 받지 않아요.
     기기에 mathBoothGuest 로 저장 → [🔄 새 손님]이나 3분 자리 비움(BOOTH.reset)으로 'mathBooth' 키가 지워지면 새 닉네임.
   - 체험 페이지(booth.js 가 이 파일을 불러옴)에서는 한 번 들어갔다 나올 때마다 기록 한 줄을 선생님 Firebase 에 남겨요:
       닉네임, 활동, 머문 시간, 맞힘(ok)·틀림(no)·이김(win) 소리 횟수, 도장, 틀린 내용(활동이 BOOTH.mistake 로 알려 준 것)
     인터넷이 안 되면 기기에 모아 두었다가(boothLogQueue) 다음에 보내요.
   - 활동에서 쓰는 것
       BOOTH.mistake('좌표 x, y 바꿔 읽기')   // 틀린 까닭을 짧게. 바로 앞뒤의 BOOTH.sound('no') 와 한 번으로 셈
       BOOTH.result('win' | 'lose' | 'draw')  // 대결 결과 (없으면 'win' 소리로 짐작)
       BOOTH.guest()                          // {id, name, no, label:'가우스 #12', fact}
       BOOTH.onGuest(fn)                      // 번호가 정해지면(또는 바뀌면) 부름
   - 선생님 통계: stats.html */
(function(){
  'use strict';
  const DB = 'https://daicheong-math-default-rtdb.asia-southeast1.firebasedatabase.app';
  const qs = new URLSearchParams(location.search);
  const base = (qs.get('logdb') || DB).replace(/\/+$/, '');   // 시험용: ?logdb=http://…  끄기: ?logdb=off
  const OFF = base === 'off';
  const ROOT = base + '/boothlog/v1';
  const KEY = 'mathBoothGuest', QKEY = 'boothLogQueue';

  // 이름, 한 줄 이야기 (중학생 눈높이)
  const MATH = [
    ['가우스', '1부터 100까지의 합을 어린 시절 눈 깜짝할 새에 구했다는 이야기로 유명해요.'],
    ['피타고라스', '직각삼각형 세 변 사이의 관계, 피타고라스 정리에 이름이 붙었어요.'],
    ['유클리드', '책 『원론』으로 기하학을 정리했고, 소수가 끝없이 많다는 것을 증명했어요.'],
    ['아르키메데스', '정96각형으로 원주율이 약 3.14라는 것을 알아냈어요.'],
    ['히파티아', '고대 알렉산드리아에서 수학과 천문학을 가르친 학자예요.'],
    ['페르마', '책 여백에 남긴 문제가 350여 년 뒤인 1994년에야 풀렸어요.'],
    ['파스칼', '십 대에 톱니바퀴 계산기를 만들었고, 확률 이론의 기초를 세웠어요.'],
    ['데카르트', '점을 (x, y)로 나타내는 좌표평면을 생각해 냈어요.'],
    ['뉴턴', '미적분과 만유인력의 법칙을 세웠어요.'],
    ['라이프니츠', '미적분을 따로 만들었고, 0과 1만 쓰는 이진법을 연구했어요.'],
    ['오일러', '다면체에서 꼭짓점 − 모서리 + 면 = 2 라는 공식을 남겼어요.'],
    ['에미 뇌터', '현대 대수학의 기초를 세운 수학자로, 아인슈타인도 크게 칭찬했어요.'],
    ['소피 제르맹', '남자 이름으로 편지를 보내며 수학을 연구해 페르마 문제 연구에 이바지했어요.'],
    ['에이다 러브레이스', '세계 최초의 컴퓨터 프로그램을 쓴 사람으로 꼽혀요.'],
    ['최석정', '조선의 학자로, 『구수략』에 9차 직교 라틴 방진을 남겼어요. 오일러보다 60여 년 앞섰어요.'],
    ['홍정하', '조선의 산학자로, 『구일집』에 방정식 풀이를 정리했어요.'],
    ['라마누잔', '거의 혼자 공부해 수천 개의 공식을 찾아냈어요. 1729는 \'라마누잔의 수\'예요.'],
    ['앨런 튜링', '컴퓨터의 원리를 세우고 암호를 푸는 데 큰 역할을 했어요.'],
    ['미르자하니', '여성 최초로 수학의 노벨상이라 불리는 필즈상을 받았어요.'],
    ['캐서린 존슨', 'NASA에서 우주선이 날아갈 길을 계산했어요.'],
    ['탈레스', '그림자 길이로 피라미드의 높이를 쟀다고 전해져요.'],
    ['피보나치', '1, 1, 2, 3, 5, 8, … 피보나치 수열로 유명해요.'],
    ['알콰리즈미', '\'알고리즘\'이라는 말이 이 수학자의 이름에서 나왔어요.'],
    ['브라마굽타', '0을 하나의 수로 다루고 계산 규칙을 정리했어요.'],
    ['카르다노', '주사위 놀이의 확률을 처음으로 책에 정리했어요.'],
    ['베르누이', '많이 던질수록 상대도수가 확률에 가까워진다는 큰 수의 법칙을 증명했어요.'],
    ['라플라스', '확률을 \'일어나는 경우의 수 ÷ 모든 경우의 수\'로 정리했어요.'],
    ['리만', '소수의 비밀을 담은 \'리만 가설\'은 아직도 풀리지 않았어요.'],
    ['칸토어', '무한에도 크기가 다른 것이 있다는 것을 보였어요.'],
    ['힐베르트', '1900년에 앞으로 풀어야 할 23개의 문제를 발표했어요.'],
    ['폰 노이만', '게임 이론과 오늘날 컴퓨터 구조의 기초를 세웠어요.'],
    ['존 내시', '게임 이론의 \'내시 균형\'으로 노벨 경제학상을 받았어요.'],
    ['갈루아', '스무 살에 세상을 떠났지만 방정식 이론에 큰 업적을 남겼어요.'],
    ['아벨', '5차 방정식에는 근의 공식이 없다는 것을 증명했어요.'],
    ['조충지', '원주율을 355/113으로, 소수 여섯째 자리까지 정확히 구했어요.'],
    ['디오판토스', '묘비에 나이를 맞히는 방정식 문제가 새겨져 있었다고 전해져요.'],
    ['에라토스테네스', '체로 거르듯 소수를 찾는 방법을 만들고, 지구 둘레도 쟀어요.'],
    ['아녜시', '미적분을 쉽게 풀어 쓴 교과서를 지은 이탈리아 수학자예요.'],
  ];

  const day = () => { const d = new Date(); return d.getFullYear() + '-' + String(d.getMonth() + 1).padStart(2, '0') + '-' + String(d.getDate()).padStart(2, '0'); };
  const rid = () => Math.random().toString(36).slice(2, 10);
  const read = k => { try { return JSON.parse(localStorage.getItem(k) || 'null'); } catch(e) { return null; } };
  const listeners = [];
  let G = null;

  function label(g){ return g.no ? `${g.name} #${g.no}` : g.name; }
  function fresh(){
    const [name, fact] = MATH[Math.floor(Math.random() * MATH.length)];
    G = {id: rid(), name, fact, no: 0, day: day(), t: Date.now()};
    save(); number();
    return G;
  }
  function save(){ try { localStorage.setItem(KEY, JSON.stringify(G)); } catch(e) {} }
  function guest(){
    if (!G){ const g = read(KEY); if (g && g.id && g.name && g.day === day()) G = g; }
    if (!G || !localStorage.getItem(KEY)) fresh();   // 지워졌으면(새 손님) 새로
    return Object.assign({label: label(G)}, G);
  }
  // 오늘 번호: 오늘 손님 목록에 내 칸을 만들고, 내 칸이 몇 번째인지 셈 (패드가 여러 대여도 겹치지 않음)
  function number(){
    const g = G;
    if (OFF){ g.no = 1 + Math.floor(Math.random() * 99); save(); tell(); return; }
    fetch(`${ROOT}/guests/${g.day}.json`, {method: 'POST', body: JSON.stringify({'.sv': 'timestamp'})})
      .then(r => r.ok ? r.json() : Promise.reject(r.status))
      .then(x => fetch(`${ROOT}/guests/${g.day}.json?shallow=true`).then(r => r.ok ? r.json() : Promise.reject(r.status))
        .then(all => { const ks = Object.keys(all || {}).sort(); const i = ks.indexOf(x.name); if (i < 0) throw 0; return i + 1; }))
      .catch(() => 100 + Math.floor(Math.random() * 900))   // 인터넷이 안 되면 세 자리 번호
      .then(no => { if (G !== g) return; g.no = no; save(); tell(); });
  }
  function tell(){ const g = guest(); listeners.forEach(f => { try { f(g); } catch(e) {} }); render(); }
  function onGuest(f){ listeners.push(f); if (G && G.no) f(guest()); }

  /* ---------- 보내기 (실패하면 모아 두었다가 다시) ---------- */
  function post(path, rec){
    return fetch(`${ROOT}/${path}.json`, {method: 'POST', body: JSON.stringify(rec), keepalive: true})
      .then(r => { if (!r.ok) throw r.status; });
  }
  function queue(path, rec){ const q = read(QKEY) || []; q.push([path, rec]); try { localStorage.setItem(QKEY, JSON.stringify(q.slice(-200))); } catch(e) {} }
  function send(path, rec){ if (OFF) return; post(path, rec).catch(() => queue(path, rec)); }
  function retry(){
    const q = read(QKEY); if (OFF || !q || !q.length) return;
    localStorage.removeItem(QKEY);
    q.forEach(([p, r]) => post(p, r).catch(() => queue(p, r)));
  }

  /* ---------- 체험 한 번 = 기록 한 줄 ---------- */
  const s = [...document.scripts].find(x => /booth\.js(\?|$)/.test(x.src));
  const app = (s && s.dataset.id) || (location.pathname.match(/([a-z]+)\.html$/) || location.pathname.match(/([a-z]+)\/(index\.html)?$/) || [])[1] || '';
  const isActivity = !!(window.BOOTH && app && app !== 'index');
  const LUCK = {monty: 1};   // 'no' 소리가 실수가 아니라 운인 활동
  let V = null, lastNo = 0, lastMis = 0;
  const start = () => { V = {t0: Date.now(), ok: 0, no: 0, win: 0, st: 0, r: '', m: []}; };
  function mistake(text){
    text = String(text || '').replace(/<[^>]*>/g, '').replace(/\s+/g, ' ').trim().slice(0, 40);
    if (!V || !text) return;
    lastMis = Date.now();
    if (Date.now() - lastNo > 400) V.no++;   // 소리 없이 알려 준 실수도 틀림 1번
    if (V.m.length < 30) V.m.push(text);
  }
  function flush(){
    if (!V) return;
    const d = Math.round((Date.now() - V.t0) / 1000), v = V; start();
    if (d < 8 && !(v.ok + v.no + v.win + v.st)) return;   // 잠깐 들렀다 나간 것은 빼기
    const g = guest();
    const rec = {g: g.id, n: label(g), a: app, d: Math.min(d, 7200), ok: Math.min(v.ok, 999), no: Math.min(v.no, 999), win: Math.min(v.win, 999), st: v.st, t: {'.sv': 'timestamp'}};
    if (v.r) rec.r = v.r;
    if (v.m.length) rec.m = v.m;
    send(`plays/${day()}`, rec);
  }
  if (isActivity){
    start();
    const B = window.BOOTH, snd = B.sound, stamp = B.stamp;
    B.sound = function(name){
      if (V){
        if (name === 'ok') V.ok++;
        else if (name === 'win') V.win++;
        else if (name === 'no'){
          if (LUCK[app] || Date.now() - lastMis < 400) {}   // 운(몬티홀 꽝)이거나 방금 BOOTH.mistake·result 로 셌음
          else { V.no++; lastNo = Date.now(); }
        }
      }
      return snd.apply(this, arguments);
    };
    B.stamp = function(){ const got = stamp.apply(this, arguments); if (got && V) V.st = 1; return got; };
    addEventListener('pagehide', flush);
    document.addEventListener('visibilitychange', () => { if (document.visibilityState === 'hidden') flush(); });
  }
  if (window.BOOTH){
    Object.assign(window.BOOTH, {
      guest, onGuest, mistake,
      result(r){ if (V && /^(win|lose|draw)$/.test(r)){ V.r = r; lastMis = Date.now(); } },   // 바로 뒤 '진 소리'는 틀림으로 세지 않음
    });
    const reset = window.BOOTH.reset;
    window.BOOTH.reset = function(){ flush(); reset.apply(this, arguments); G = null; };
  }
  window.BoothGuest = {guest, onGuest, fresh: () => { G = null; localStorage.removeItem(KEY); fresh(); tell(); return guest(); }, MATH};

  /* ---------- 화면: [data-guest] 자리에 닉네임 카드 ---------- */
  function render(){
    document.querySelectorAll('[data-guest]').forEach(el => {
      const g = guest();
      el.innerHTML = `<span class="gn-ico">🎩</span><span class="gn-txt"><small>오늘 나의 수학자 이름</small><b></b><em></em></span>`;
      el.querySelector('b').textContent = g.no ? label(g) : g.name + ' #…';
      el.querySelector('em').textContent = g.fact;
    });
  }
  guest(); retry();
  addEventListener('pageshow', render);
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', render); else render();
})();
