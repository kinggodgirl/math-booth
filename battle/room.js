/* 부스 대결 방 (두 사람이 각자 패드로)
   - 한 사람이 방을 만들면 4자리 방 번호가 뜨고, 다른 사람은 그 번호를 눌러 들어온다.
   - 서버: 계정이 필요 없는 무료 공용 MQTT 서버 여러 곳(웹소켓, wss)에 한꺼번에 붙어서 같은 말을 보낸다.
     한 곳이 막히거나 끊겨도 다른 곳으로 이어진다. 같은 컴퓨터의 두 탭은 BroadcastChannel 로도 이어진다.
     공용 서버라 내용이 남에게 보일 수 있으니 비밀(비밀 숫자, 배 위치)은 보내지 말고 각자 판정해서 결과만 보낸다.
   - 시험용: 주소에 ?broker=ws://localhost:8888 을 붙이면 그 서버만 쓴다.

   쓰는 법
     const room = await BoothRoom.lobby({game:'baseball', title:'숫자 야구 대전', settings:{...}});
       // 방 만들기/들어가기 창을 띄우고 두 사람이 이어지면 room 을, 취소하면 null 을 준다.
     room.isHost, room.me (만든 사람 0 · 들어온 사람 1), room.settings (만든 사람의 설정, 양쪽 같음), room.code
     room.send(obj)                       // 순서대로, 빠짐없이 전달(받았다는 답이 올 때까지 다시 보냄)
     room.on('msg', obj => ...)           // 상대가 보낸 것
     room.on('lost' | 'back' | 'left', fn) // 상대 연결이 잠깐 끊김 / 다시 이어짐 / 나감(또는 45초 넘게 끊김)
     room.leave()                         // 그만하기·처음으로
*/
(function(){
  'use strict';
  const NS = 'kgg-mathbooth/v1/';
  const BROKERS = ['wss://broker.emqx.io:8084/mqtt', 'wss://broker.hivemq.com:8884/mqtt', 'wss://test.mosquitto.org:8081/mqtt'];
  // 선생님 Firebase Realtime Database 주소(있으면 공용 MQTT 서버와 함께 씀). 규칙: {"rules":{"rooms":{"$room":{".read":true,".write":true}}}}
  const FIREBASE = 'https://daicheong-math-default-rtdb.asia-southeast1.firebasedatabase.app';   // 선생님 daicheong-math (규칙에 booth 칸 필요: database.rules.json)
  const HB_MS = 2000, LOST_MS = 7000, LEFT_MS = 45000, RESEND_MS = 1500, FIND_MS = 9000;
  const qs = new URLSearchParams(location.search);
  const testing = qs.getAll('broker').length > 0;
  const brokers = testing ? qs.getAll('broker') : BROKERS;
  const fbUrl = (qs.get('fb') || (testing ? '' : FIREBASE)).replace(/\/+$/, '');
  const rid = () => Math.random().toString(36).slice(2, 10);

  /* ---------- 아주 작은 MQTT 3.1.1 클라이언트 (QoS 0) ---------- */
  const te = new TextEncoder(), td = new TextDecoder();
  const str = s => { const b = te.encode(s); return [b.length >> 8, b.length & 255, ...b]; };
  function pkt(type, body){
    const len = []; let n = body.length;
    do { let d = n % 128; n = Math.floor(n / 128); if (n > 0) d |= 128; len.push(d); } while (n > 0);
    return new Uint8Array([type, ...len, ...body]);
  }
  function Mqtt(url, onMsg, onState){
    let ws = null, buf = new Uint8Array(0), up = false, ping = null, retry = 1000, closed = false, topics = new Set(), pid = 1;
    const cid = 'mb-' + rid();
    function open(){
      if (closed) return;
      try { ws = new WebSocket(url, 'mqtt'); } catch(e) { return later(); }
      ws.binaryType = 'arraybuffer';
      ws.onopen = () => {
        const body = [...str('MQTT'), 4, 0x02, 0, 30, ...str(cid)];   // 깨끗한 세션, keepalive 30초
        ws.send(pkt(0x10, body));
      };
      ws.onmessage = e => { const d = new Uint8Array(e.data), b = new Uint8Array(buf.length + d.length); b.set(buf); b.set(d, buf.length); buf = b; parse(); };
      ws.onclose = ws.onerror = () => { if (ws){ ws.onclose = ws.onerror = ws.onmessage = null; try{ ws.close(); }catch(e){} } ws = null; down(); later(); };
    }
    function later(){ if (closed) return; setTimeout(open, retry); retry = Math.min(retry * 2, 8000); }
    function down(){ clearInterval(ping); if (up){ up = false; onState(); } }
    function parse(){
      for (;;){
        if (buf.length < 2) return;
        let mul = 1, len = 0, i = 1, d;
        do { if (i >= buf.length) return; d = buf[i++]; len += (d & 127) * mul; mul *= 128; } while (d & 128);
        if (buf.length < i + len) return;
        const type = buf[0] >> 4, body = buf.subarray(i, i + len);
        buf = buf.slice(i + len);
        if (type === 2){   // CONNACK
          if (body[1] !== 0){ try{ ws.close(); }catch(e){} return; }
          up = true; retry = 1000; topics.forEach(sub);
          ping = setInterval(() => { try{ ws.send(new Uint8Array([0xC0, 0])); }catch(e){} }, 20000);
          onState();
        } else if (type === 3){   // PUBLISH (QoS 0)
          const tl = (body[0] << 8) | body[1], qos = (buf[0] >> 1) & 3;
          const topic = td.decode(body.subarray(2, 2 + tl));
          const payload = td.decode(body.subarray(2 + tl + (qos ? 2 : 0)));
          try { onMsg(topic, JSON.parse(payload)); } catch(e) {}
        }
      }
    }
    function sub(t){ if (up){ const id = pid++ & 0xffff || 1; ws.send(pkt(0x82, [id >> 8, id & 255, ...str(t), 0])); } }
    open();
    return {
      get up(){ return up; },
      subscribe(t){ topics.add(t); sub(t); },
      unsubscribe(t){ topics.delete(t); if (up){ const id = pid++ & 0xffff || 1; ws.send(pkt(0xA2, [id >> 8, id & 255, ...str(t)])); } },
      publish(t, obj){ if (!up) return; try { ws.send(pkt(0x30, [...str(t), ...te.encode(JSON.stringify(obj))])); } catch(e) {} },
      close(){ closed = true; if (ws){ try{ ws.send(new Uint8Array([0xE0, 0])); ws.close(); }catch(e){} } down(); }
    };
  }


  /* ---------- Firebase Realtime Database (REST + EventSource, SDK 없이) ---------- */
  function Fire(base, onMsg, onState){
    const subs = new Map();   // topic -> EventSource
    let upN = 0;
    const key = t => t.replace(/^.*?\/v1\//, 'v1/').replace(/[.#$\[\]\/]/g, '_');
    const url = (t, rest) => `${base}/booth/${key(t)}${rest || ''}.json`;
    function subscribe(t){
      if (subs.has(t)) return;
      let first = true, open = false, es;
      const mark = v => { if (open !== v){ open = v; upN += v ? 1 : -1; onState(); } };
      const start = () => { first = true; es = new EventSource(url(t)); wire(); };
      const wire = () => {
      es.addEventListener('put', e => {
        mark(true);
        let x; try { x = JSON.parse(e.data); } catch(_) { return; }
        if (first && x.path === '/'){ first = false; return; }   // 들어오기 전에 쌓인 것은 건너뜀
        first = false;
        if (x.data && x.path !== '/') onMsg(t, x.data);
      });
      es.addEventListener('patch', e => { try { const x = JSON.parse(e.data); Object.values(x.data || {}).forEach(m => onMsg(t, m)); } catch(_) {} });
      es.onopen = () => mark(true);
      es.onerror = () => { mark(false); if (es.readyState === 2 && subs.get(t) === sub) setTimeout(() => { if (subs.get(t) === sub){ es.close(); start(); } }, 5000); };   // 규칙 거부 등으로 끊기면 5초 뒤 다시
      es.addEventListener('cancel', () => mark(false));
      };
      const sub = {close: () => es.close(), mark};
      subs.set(t, sub); start();
    }
    return {
      get up(){ return upN > 0; },
      subscribe,
      unsubscribe(t){ const s = subs.get(t); if (s){ subs.delete(t); s.mark(false); s.close(); } },
      publish(t, m){
        const fixed = /^(hb|hi|join|ack|room|closed)$/.test(m.k);   // 자주 보내는 것은 한 칸에 덮어써서 쌓이지 않게
        const slot = /^(room|closed)$/.test(m.k) ? 'r' : m.k;
        fetch(fixed ? url(t, '/' + slot + '_' + m.f) : url(t), {method: fixed ? 'PUT' : 'POST', body: JSON.stringify(m), keepalive: true}).catch(() => {});
      },
      remove(t){ fetch(url(t), {method: 'DELETE'}).catch(() => {}); }
    };
  }

  /* ---------- 여러 서버를 하나처럼 (한 번만 받기) ---------- */
  let NET = null;
  function net(){
    if (NET) return NET;
    const handlers = new Map(), seen = new Map();
    const state = new Set();
    function onMsg(topic, m){
      if (!m || !m.f || !m.id) return;
      if (seen.has(m.id)) return; seen.set(m.id, Date.now());
      if (seen.size > 2000){ const cut = Date.now() - 60000; for (const [k, t] of seen) if (t < cut) seen.delete(k); }
      const h = handlers.get(topic); if (h) h(m);
    }
    const tell = () => state.forEach(f => f());
    const links = brokers.map(u => Mqtt(u, onMsg, tell));
    if (fbUrl && window.EventSource) links.push(Fire(fbUrl, onMsg, tell));
    let bc = null;
    try { bc = new BroadcastChannel('mathbooth-room'); bc.onmessage = e => { const x = e.data; if (x && x.t) onMsg(x.t, x.m); }; } catch(e) {}
    NET = {
      online: () => links.some(l => l.up),
      onState: f => { state.add(f); return () => state.delete(f); },
      sub(t, h){ handlers.set(t, h); links.forEach(l => l.subscribe(t)); },
      unsub(t, wipe){ handlers.delete(t); links.forEach(l => { l.unsubscribe(t); if (wipe && l.remove) l.remove(t); }); },
      pub(t, m){ m.id = m.id || rid() + rid(); links.forEach(l => l.publish(t, m)); if (bc) try { bc.postMessage({t, m}); } catch(e) {} }
    };
    return NET;
  }

  /* ---------- 방 ---------- */
  const ANIMALS = ['🐯 호랑이', '🐰 토끼', '🐼 판다', '🦊 여우', '🐧 펭귄', '🐨 코알라', '🦁 사자', '🐸 개구리', '🐙 문어', '🦄 유니콘', '🐳 고래', '🐿️ 다람쥐', '🐢 거북', '🦒 기린'];
  const lobbyTopic = game => NS + game + '/lobby';   // 기다리는 방 목록: 방장이 2초마다 '방 있어요'를 알림
  // 손님 닉네임(guest.js, 예: 가우스 #12). 방 목록과 '들어왔어요'에 보여 줌. room.peer = 상대 닉네임
  const myNick = () => { try { return window.BOOTH && BOOTH.guest ? BOOTH.guest().label : ''; } catch(e) { return ''; } };
  function Room(game, code, isHost, settings, info){
    const n = net(), topic = NS + game + '/' + code, me = rid();
    info = info || {};
    const nick = myNick();
    const announce = k => n.pub(lobbyTopic(game), {k, f: me, code, a: info.animal, d: info.desc, n: nick});
    if (isHost) setTimeout(() => { if (alive && !partner) announce('room'); }, 300);
    const ev = {}, out = [];
    let partner = null, seq = 0, got = 0, early = new Map(), lastSeen = 0, lost = false, gone = false, alive = true;
    let onPartner = null, onFound = null;
    const R = {
      code, isHost, me: isHost ? 0 : 1, settings,
      on(k, f){ (ev[k] = ev[k] || []).push(f); return R; },
      send(d){ if (!alive) return; out.push({s: ++seq, d}); flush(); },
      leave(){ if (!alive) return; say({k: 'bye'}); stop(); },
      get connected(){ return !!partner && !lost && !gone; }
    };
    const emit = (k, x) => (ev[k] || []).forEach(f => { try { f(x); } catch(e) { console.error(e); } });
    const say = m => { m.f = me; if (partner) m.to = partner; n.pub(topic, m); };
    function flush(){ if (partner && out.length) say({k: 'm', q: out.map(o => [o.s, o.d])}); }
    function deliver(){ while (early.has(got + 1)){ const d = early.get(++got); early.delete(got); emit('msg', d); } }
    function heard(){
      lastSeen = Date.now();
      if (lost){ lost = false; emit('back'); badge(); }
      window.dispatchEvent(new Event('booth-active'));   // 상대가 움직이면 '아무도 없나요?' 시간을 다시 잰다
    }
    n.sub(topic, m => {
      if (!alive || m.f === me || (m.to && m.to !== me)) return;
      if (isHost && m.k === 'join'){
        if (!partner || partner === m.f){ if (m.nk) R.peer = String(m.nk).slice(0, 24); if (!partner){ partner = m.f; announce('closed'); heard(); if (onPartner) onPartner(); } say({k: 'welcome', to: m.f, set: R.settings, nk: nick}); }
        else n.pub(topic, {k: 'full', f: me, to: m.f});
        return;
      }
      if (isHost && m.k === 'hi' && m.host && !partner){ if (onFound) onFound(); return; }   // 같은 번호 방이 이미 있음
      if (!isHost && !partner){
        if (m.k === 'hi' && m.host && onFound) onFound(m);
        if (m.k === 'welcome'){ partner = m.f; R.settings = m.set; if (m.nk) R.peer = String(m.nk).slice(0, 24); heard(); if (onPartner) onPartner(); }
        if (m.k === 'full' && onFound) onFound({full: true});
        return;
      }
      if (m.f !== partner) return;
      heard();
      if (m.k === 'bye'){ gone = true; emit('left'); badge(); return; }
      if (m.k === 'm'){
        for (const [s, d] of m.q) if (s > got && !early.has(s)) early.set(s, d);
        deliver(); say({k: 'ack', a: got});
      } else if (m.k === 'ack'){
        while (out.length && out[0].s <= m.a) out.shift();
      }
    });
    const timer = setInterval(() => {
      if (!alive) return;
      if (isHost && !partner){ n.pub(topic, {k: 'hi', host: 1, f: me}); announce('room'); }
      if (!partner) return;
      say({k: 'hb', a: got});
      flush();
      const quiet = Date.now() - lastSeen;
      if (!gone && !lost && quiet > LOST_MS){ lost = true; emit('lost'); badge(); }
      if (!gone && quiet > LEFT_MS){ gone = true; emit('left'); badge(); }
    }, HB_MS);
    const offState = n.onState(badge);
    const bye = () => { if (alive) say({k: 'bye'}); };
    addEventListener('pagehide', bye);
    function stop(){ if (isHost && !partner) announce('closed'); alive = false; clearInterval(timer); offState(); removeEventListener('pagehide', bye); n.unsub(topic, isHost); if (ROOM === R) ROOM = null; badge(); }
    // 아래는 lobby 가 쓰는 것
    R._wait = f => { onPartner = f; if (partner) f(); };
    R._found = f => { onFound = f; };
    R._join = () => n.pub(topic, {k: 'join', f: me, nk: nick});
    R._probe = () => n.pub(topic, {k: 'hi', host: 1, f: me});
    R._stop = stop;
    R._state = () => !n.online() ? 'off' : gone ? 'gone' : lost ? 'lost' : partner ? 'ok' : 'wait';
    ROOM = R;
    return R;
  }

  /* ---------- 상태 표시 ---------- */
  let ROOM = null, badgeEl = null;
  function badge(){
    if (!badgeEl){ badgeEl = document.createElement('div'); badgeEl.className = 'br-badge'; document.body.appendChild(badgeEl); }
    if (!ROOM){ badgeEl.classList.remove('on'); return; }
    const st = ROOM._state();
    const t = {ok: ['ok', '🟢', '연결됨'], wait: ['wait', '🟡', '친구 기다리는 중'], lost: ['bad', '🟡', '상대 연결 확인 중…'],
      gone: ['bad', '⚪', '상대가 나갔어요'], off: ['bad', '🔴', '인터넷 연결 끊김 · 다시 잇는 중…']}[st];
    badgeEl.className = 'br-badge on ' + t[0];
    badgeEl.textContent = `${t[1]} 방 ${ROOM.code} · ${t[2]}`;
    clearTimeout(badgeEl._t);   // 잘 이어져 있으면 잠시 뒤 작은 점만 남겨 단추를 가리지 않게
    if (st === 'ok') badgeEl._t = setTimeout(() => { badgeEl.textContent = t[1]; badgeEl.classList.add('dot'); }, 3000);
  }

  /* ---------- 방 만들기 / 들어가기 창 ---------- */
  const CSS = `
  .br-ov{position:fixed;inset:0;z-index:10001;background:rgba(10,20,15,.88);display:flex;align-items:center;justify-content:center;padding:14px;
    font-family:"Noto Sans KR",system-ui,sans-serif;color:#1d1d1f;word-break:keep-all;-webkit-user-select:none;user-select:none}
  .br-card{background:#fffdf7;border-radius:22px;max-width:520px;width:100%;padding:24px 22px;text-align:center;box-shadow:0 10px 40px rgba(0,0,0,.35);max-height:96vh;overflow:auto}
  .br-card h2{font:400 30px "Black Han Sans","Noto Sans KR",sans-serif;margin:0 0 6px;color:#1d1d1f}
  .br-card p{margin:6px 0;font-size:17px;color:#4f4f55;line-height:1.5}
  .br-pick{display:grid;grid-template-columns:1fr 1fr;gap:12px;margin:16px 0 12px}
  .br-pick button{border:3px solid #e4e0d6;background:#fff;border-radius:18px;padding:18px 8px;min-height:150px;cursor:pointer;font:800 21px "Noto Sans KR",sans-serif;color:#1d1d1f;display:flex;flex-direction:column;align-items:center;gap:6px}
  .br-pick button i{font-style:normal;font-size:44px;line-height:1}
  .br-pick button small{font-size:15px;font-weight:500;color:#4f4f55}
  .br-pick button:active{transform:scale(.97)}
  .br-code{display:flex;justify-content:center;gap:10px;margin:14px 0}
  .br-code b{width:68px;height:86px;border-radius:14px;background:#1d1d1f;color:#ffd23f;font:400 58px/86px "Black Han Sans",monospace}
  .br-code.entry b{background:#fff;color:#1d1d1f;border:3px solid #e4e0d6}
  .br-code.entry b.cur{border-color:var(--booth-accent,#e4572e)}
  .br-keys{display:grid;grid-template-columns:repeat(3,1fr);gap:8px;max-width:330px;margin:8px auto 4px}
  .br-keys button{min-height:62px;border-radius:14px;border:0;background:#efece3;font:800 28px "Noto Sans KR",sans-serif;color:#1d1d1f;cursor:pointer}
  .br-keys button:active{background:#ffd23f}
  .br-row{display:flex;gap:10px;margin-top:14px}.br-row>*{flex:1}
  .br-btn{min-height:56px;border-radius:14px;border:0;font:800 19px "Noto Sans KR",sans-serif;cursor:pointer;padding:0 14px;background:#efece3;color:#1d1d1f}
  .br-btn.pri{background:var(--booth-accent,#e4572e);color:#fff}
  .br-btn:disabled{opacity:.35}
  .br-msg{min-height:26px;font-weight:700;margin-top:8px;font-size:17px}
  .br-msg.bad{color:#c0392b}.br-msg.ok{color:#2a7f62}
  .br-dots::after{content:'';animation:brd 1.2s steps(4) infinite}
  @keyframes brd{0%{content:''}25%{content:'.'}50%{content:'..'}75%{content:'...'}}
  .br-list{display:grid;grid-template-columns:repeat(auto-fill,minmax(140px,1fr));gap:10px;margin:12px 0 4px}
  .br-list button{min-height:84px;border:3px solid var(--booth-accent,#e4572e);background:#fff;border-radius:16px;cursor:pointer;font:800 20px "Noto Sans KR",sans-serif;color:#1d1d1f;display:flex;flex-direction:column;align-items:center;justify-content:center;gap:2px;padding:8px}
  .br-list button small{font-size:14px;font-weight:500;color:#4f4f55}
  .br-list button:active{transform:scale(.97);background:#fff6d1}
  .br-empty{grid-column:1/-1;padding:16px;border:2px dashed #e4e0d6;border-radius:14px;font-weight:700;color:#4f4f55}
  .br-empty small{font-weight:500}
  .br-or{margin-top:14px!important;font-size:15px!important;border-top:1.5px solid #e4e0d6;padding-top:12px}
  .br-badge{position:fixed;right:10px;bottom:10px;z-index:9995;display:none;padding:8px 14px;border-radius:999px;background:#fff;color:#1d1d1f;
    font:700 15px "Noto Sans KR",sans-serif;box-shadow:0 2px 10px rgba(0,0,0,.25);pointer-events:none}
  .br-badge.on{display:block}.br-badge.dot{padding:4px 6px;font-size:13px;opacity:.85}.br-badge.bad{background:#ffe2dc}.br-badge.wait{background:#fff6d1}
  @media (max-width:600px){ .br-card{padding:18px 14px} .br-pick button{min-height:120px;font-size:18px} .br-pick button i{font-size:36px}
    .br-code b{width:56px;height:72px;font-size:46px;line-height:72px} .br-badge{font-size:13px;padding:6px 10px} }`;
  function css(){ if (document.getElementById('br-css')) return; const s = document.createElement('style'); s.id = 'br-css'; s.textContent = CSS; document.head.appendChild(s); }
  const snd = k => { try { window.BOOTH && BOOTH.sound(k); } catch(e) {} };
  const esc = s => String(s).replace(/[&<>"]/g, c => ({'&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;'})[c]);

  function lobby(o){
    o = o || {};
    css(); net();
    if (ROOM) ROOM.leave();
    return new Promise(done => {
      const ov = document.createElement('div'); ov.className = 'br-ov';
      ov.innerHTML = '<div class="br-card"></div>'; document.body.appendChild(ov);
      const card = ov.firstChild;
      let room = null, timers = [], offNet = null, offLobby = null;
      const clear = () => { timers.forEach(t => { clearTimeout(t); clearInterval(t); }); timers = []; if (offNet){ offNet(); offNet = null; } if (offLobby){ offLobby(); offLobby = null; } };
      const finish = r => { clear(); ov.remove(); if (!r && room){ room._stop(); room = null; } else badge(); done(r); };
      const netLine = el => { const f = () => { el.className = 'br-msg ' + (NET.online() ? 'ok' : ''); el.innerHTML = NET.online() ? '' : '<span class="br-dots">서버에 연결하는 중</span>'; }; f(); offNet = NET.onState(f);
        timers.push(setTimeout(() => { if (!NET.online()){ el.className = 'br-msg bad'; el.textContent = '인터넷에 연결되지 않아요. 와이파이를 확인해 주세요.'; } }, 10000)); };

      const reset = () => { clear(); if (room){ room._stop(); room = null; } };
      function pick(){
        reset();
        card.innerHTML = `<h2>👥 친구와 대결</h2><p>${esc(o.title || '')}${o.title ? ' · ' : ''}각자 자기 패드로 해요</p>
          <div class="br-pick"><button data-k="host"><i>🏠</i>방 만들기<small>내가 방 번호를 받아요</small></button><button data-k="join"><i>🚪</i>방 들어가기<small>친구의 방 번호를 눌러요</small></button></div>
          <button class="br-btn" style="width:100%">취소</button>`;
        card.querySelector('[data-k=host]').onclick = () => { snd('tap'); host(); };
        card.querySelector('[data-k=join]').onclick = () => { snd('tap'); join(); };
        card.querySelector('.br-btn').onclick = () => { snd('tap'); finish(null); };
      }

      function host(){
        reset();
        const code = String(1000 + Math.floor(Math.random() * 9000));
        const animal = ANIMALS[Math.floor(Math.random() * ANIMALS.length)];
        room = Room(o.game, code, true, o.settings || {}, {animal, desc: o.desc || ''});
        card.innerHTML = `<h2>${animal} 방</h2><div class="br-code">${[...code].map(d => `<b>${d}</b>`).join('')}</div>
          <p>친구가 자기 패드에서 <b>🚪 방 들어가기</b>를 누르고<br><b>${animal} 방</b>을 누르면 바로 시작해요.</p>
          <p class="br-msg"><span class="br-dots">친구를 기다리는 중</span></p><div class="br-msg" id="brNet"></div>
          <button class="br-btn" style="width:100%;margin-top:10px">취소</button>`;
        card.querySelector('.br-btn').onclick = () => { snd('tap'); pick(); };
        netLine(card.querySelector('#brNet'));
        room._found(() => host());                       // 같은 번호 방이 있으면 다른 번호로
        timers.push(setTimeout(() => room && room._probe(), 300));
        room._wait(() => { snd('ok'); card.innerHTML = `<h2>🎉 ${room.peer ? esc(room.peer) + ' 님이' : '친구가'} 들어왔어요!</h2><p>곧 시작해요</p>`; const r = room; room = null; timers.push(setTimeout(() => finish(r), 900)); });
      }

      function join(){
        reset();
        let v = '';
        card.innerHTML = `<h2>🚪 방 들어가기</h2><p>친구가 만든 방을 누르세요</p>
          <div class="br-list"></div>
          <p class="br-or">또는 친구 화면의 4자리 번호 누르기</p>
          <div class="br-code entry"></div>
          <div class="br-keys">${[1,2,3,4,5,6,7,8,9].map(d => `<button data-d="${d}">${d}</button>`).join('')}<button data-d="x">⌫</button><button data-d="0">0</button><button data-d="c" style="font-size:18px">지우기</button></div>
          <div class="br-msg" id="brMsg"></div>
          <div class="br-row"><button class="br-btn" data-a="back">뒤로</button><button class="br-btn pri" data-a="go" disabled>들어가기</button></div>`;
        const codeEl = card.querySelector('.br-code'), msg = card.querySelector('#brMsg'), go = card.querySelector('[data-a=go]');
        const show = () => { codeEl.innerHTML = [0,1,2,3].map(i => `<b class="${i === v.length ? 'cur' : ''}">${v[i] || ''}</b>`).join(''); go.disabled = v.length < 4; };
        card.querySelector('.br-keys').onclick = e => { const b = e.target.closest('button'); if (!b) return; snd('tap'); msg.textContent = ''; msg.className = 'br-msg';
          const d = b.dataset.d; if (d === 'x') v = v.slice(0, -1); else if (d === 'c') v = ''; else if (v.length < 4) v += d; show(); };
        card.querySelector('[data-a=back]').onclick = () => { snd('tap'); pick(); };
        go.onclick = () => { snd('tap'); find(v); };
        show();
        // 기다리는 방 목록 (5초 동안 소식이 없으면 지움)
        const rooms = new Map(), list = card.querySelector('.br-list'), lt = lobbyTopic(o.game);
        const draw = () => {
          const now = Date.now();
          for (const [c, r] of rooms) if (now - r.t > 5000) rooms.delete(c);
          const rs = [...rooms.values()].sort((a, b) => a.since - b.since);
          list.innerHTML = rs.length ? rs.map(r => `<button data-c="${esc(r.code)}"><b>${esc(r.a || '🏠')} 방</b><small>${r.n ? '🎩 ' + esc(r.n) + '<br>' : ''}${esc(r.code)}${r.d ? ' · ' + esc(r.d) : ''}</small></button>`).join('')
            : '<div class="br-empty"><span class="br-dots">기다리는 방을 찾는 중</span><br><small>친구가 🏠 방 만들기를 누르면 여기에 떠요</small></div>';
        };
        list.onclick = e => { const b = e.target.closest('button'); if (!b) return; snd('tap'); find(b.dataset.c); };
        NET.sub(lt, m => {
          if (!/^[0-9]{4}$/.test(m.code || '')) return;
          if (m.k === 'closed'){ rooms.delete(m.code); return draw(); }
          if (m.k !== 'room') return;
          const old = rooms.get(m.code);
          rooms.set(m.code, {code: m.code, a: String(m.a || '').slice(0, 12), d: String(m.d || '').slice(0, 30), n: String(m.n || '').slice(0, 24), t: Date.now(), since: old ? old.since : Date.now()});
          draw();
        });
        offLobby = () => NET.unsub(lt);
        timers.push(setInterval(draw, 1000));
        draw();
      }

      function find(code){
        reset();
        room = Room(o.game, code, false, null);
        card.innerHTML = `<h2>🚪 방 ${esc(code)}</h2><p class="br-msg"><span class="br-dots">방을 찾는 중</span></p><div class="br-msg" id="brNet"></div>
          <button class="br-btn" style="width:100%;margin-top:10px">취소</button>`;
        card.querySelector('.br-btn').onclick = () => { snd('tap'); join(); };
        netLine(card.querySelector('#brNet'));
        const fail = why => {
          clear(); if (room){ room._stop(); room = null; } snd('no');
          card.innerHTML = `<h2>😢 ${why}</h2><p>번호를 다시 확인해 주세요.<br>친구 화면에 방 번호가 떠 있어야 해요.</p>
            <div class="br-row"><button class="br-btn" data-a="back">처음으로</button><button class="br-btn pri" data-a="again">다시 누르기</button></div>`;
          card.querySelector('[data-a=back]').onclick = () => { snd('tap'); pick(); };
          card.querySelector('[data-a=again]').onclick = () => { snd('tap'); join(); };
        };
        room._found(m => { if (m && m.full) fail('이미 두 사람이 들어간 방이에요'); });
        room._join(); timers.push(setInterval(() => room && room._join(), 1000));
        timers.push(setTimeout(() => fail(NET.online() ? '방을 찾을 수 없어요' : '인터넷에 연결되지 않아요'), FIND_MS));
        room._wait(() => { snd('ok'); card.innerHTML = `<h2>🎉 ${room.peer ? esc(room.peer) + ' 님의' : ''} 방에 들어왔어요!</h2><p>곧 시작해요</p>`; const r = room; room = null; timers.push(setTimeout(() => finish(r), 900)); });
      }

      if (o.start === 'join') join(); else if (o.start === 'host') host(); else pick();
    });
  }

  /* 상대가 나갔을 때 띄우는 공통 안내 (게임이 원하면 사용) */
  function leftNotice(onHome){
    css();
    const ov = document.createElement('div'); ov.className = 'br-ov';
    ov.innerHTML = `<div class="br-card"><h2>👋 상대가 나갔어요</h2><p>상대의 연결이 끊겼거나 그만하기를 눌렀어요.</p><button class="br-btn pri" style="width:100%;margin-top:12px">처음으로</button></div>`;
    document.body.appendChild(ov);
    ov.querySelector('button').onclick = () => { snd('tap'); ov.remove(); if (onHome) onHome(); };
  }

  window.BoothRoom = { lobby, leftNotice, get current(){ return ROOM; } };
})();
