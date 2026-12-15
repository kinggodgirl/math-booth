/* 부채꼴 학습 (부스판)
   1 원 채우기: 몇 조각이면 원이 가득? → 중심각 = 360° ÷ 조각 수, 원의 1/n
   2 중심각 키우기: 슬라이더로 각을 2배·3배 → 호·넓이는 정비례, 현은 아님
   3 계산 도전: 원의 몇 분의 몇 → 호의 길이 → 넓이 (오답마다 흔한 실수 짚기), S = ½rl 확인
   4 정리 카드: 빈칸을 골라 완성하면 도장 */
document.addEventListener('DOMContentLoaded', () => {
    const $ = (s, el = document) => el.querySelector(s);
    const $$ = (s, el = document) => [...el.querySelectorAll(s)];
    const NS = 'http://www.w3.org/2000/svg';
    const C = 120, R = 95;                       // 그림 중심, 반지름(px)
    const COLORS = ['#5bb592', '#ffd98a'];
    const snd = n => { if (window.BOOTH && BOOTH.sound) BOOTH.sound(n); };
    const miss = t => { if (window.BOOTH && BOOTH.mistake) BOOTH.mistake(t); };   // 선생님 통계(guest.js): 자주 틀리는 곳
    const MISS_AT = { '#q3-frac .choices': '원의 몇 분의 몇인지', '#q3-arc .choices': '호의 길이 계산', '#q3-area .choices': '부채꼴 넓이 계산' };

    // ---------- 공용 ----------
    function el(tag, attrs, parent) {
        const e = document.createElementNS(NS, tag);
        for (const k in attrs) e.setAttribute(k, attrs[k]);
        if (parent) parent.appendChild(e);
        return e;
    }
    function pt(r, deg, cx = C, cy = C) {           // 위쪽에서 시계 방향으로 deg
        const a = (deg - 90) * Math.PI / 180;
        return { x: cx + r * Math.cos(a), y: cy + r * Math.sin(a) };
    }
    function sectorPath(r, a0, a1, cx = C, cy = C) {
        if (a1 - a0 >= 359.999) return `M ${cx - r} ${cy} A ${r} ${r} 0 1 1 ${cx + r} ${cy} A ${r} ${r} 0 1 1 ${cx - r} ${cy} Z`;
        const s = pt(r, a0, cx, cy), e = pt(r, a1, cx, cy);
        return `M ${cx} ${cy} L ${s.x} ${s.y} A ${r} ${r} 0 ${a1 - a0 > 180 ? 1 : 0} 1 ${e.x} ${e.y} Z`;
    }
    function arcPath(r, a0, a1, cx = C, cy = C) {
        if (a1 - a0 >= 359.999) a1 = a0 + 359.99;
        const s = pt(r, a0, cx, cy), e = pt(r, a1, cx, cy);
        return `M ${s.x} ${s.y} A ${r} ${r} 0 ${a1 - a0 > 180 ? 1 : 0} 1 ${e.x} ${e.y}`;
    }
    function newSvg(box) {
        box.innerHTML = '';
        const svg = el('svg', { viewBox: '0 0 240 240' }, box);
        el('circle', { cx: C, cy: C, r: R, fill: '#fafcff', stroke: '#8a9bb0', 'stroke-width': 2.5, 'stroke-dasharray': '6 5' }, svg);
        el('circle', { cx: C, cy: C, r: 3, fill: '#555' }, svg);
        return svg;
    }
    const num = x => { const r = Math.round(x * 100) / 100; return String(r); };
    const piStr = k => (Math.abs(k - 1) < 1e-9 ? 'π' : `${num(k)}π`);
    const shuffle = a => { for (let i = a.length - 1; i > 0; i--) { const j = Math.floor(Math.random() * (i + 1)); [a[i], a[j]] = [a[j], a[i]]; } return a; };
    const pick = a => a[Math.floor(Math.random() * a.length)];

    // 폰에서 새로 나온 질문·버튼이 화면 밖이면 보이게 굴리기
    function reveal(sel) { setTimeout(() => { const e = $(sel); if (e && !e.hidden) e.scrollIntoView({ behavior: 'smooth', block: 'nearest' }); }, 60); }
    function celebrate(small) { if (window.BOOTH) BOOTH.confetti(small ? 50 : 140); }
    function missionDone(i) {                       // 부스 미션 카드에 ✓, 2개 이상이면 도장
        const li = $$('.booth-mis li')[i];
        if (li && !li.classList.contains('done')) li.click();
    }

    // ---------- 단계 이동 ----------
    const done = new Set();
    let cur = 0;
    function go(n) {
        cur = n;
        $$('.step').forEach((s, i) => s.hidden = i + 1 !== n);
        $$('#steps button').forEach((b, i) => { b.classList.toggle('active', i + 1 === n); b.classList.toggle('done', done.has(i + 1)); });
        ({ 1: start1, 2: start2, 3: start3, 4: start4 })[n]();
        window.scrollTo(0, 0);
    }
    function finish(n) { done.add(n); missionDone(n - 1); $$('#steps button')[n - 1].classList.add('done'); }
    $$('#steps button').forEach(b => b.addEventListener('click', () => go(+b.dataset.step)));

    // ---------- 1단계: 원 채우기 ----------
    const S1 = { rounds: 2, i: 0, used: [] };
    function start1() { S1.i = 0; S1.used = []; round1(); }
    function round1() {
        const pool = [3, 4, 5, 6, 8, 9, 10, 12].filter(n => !S1.used.includes(n));
        const n = pick(pool); S1.used.push(n); S1.n = n;
        const ang = 360 / n;
        const svg = newSvg($('#svg-1'));
        el('path', { d: sectorPath(R, 0, ang), fill: COLORS[0], stroke: '#fff', 'stroke-width': 1.5 }, svg);
        $('#round-1').textContent = `문제 ${S1.i + 1} / ${S1.rounds}`;
        $('#fb-1').innerHTML = '';
        $('#next-1').hidden = true;
        const near = [3, 4, 5, 6, 8, 9, 10, 12].filter(m => m !== n && Math.abs(m - n) <= 4);
        const opts = shuffle([n, ...shuffle(near).slice(0, 3)]).sort((a, b) => a - b);
        const box = $('#choices-1'); box.innerHTML = '';
        opts.forEach(v => {
            const b = document.createElement('button'); b.className = 'booth-btn'; b.textContent = `${v}개`;
            b.onclick = () => answer1(v, b);
            box.appendChild(b);
        });
    }
    function answer1(v, btn) {
        const n = S1.n, ang = 360 / n;
        $$('#choices-1 button').forEach(b => b.disabled = true);
        btn.classList.add(v === n ? 'right' : 'wrong'); snd(v === n ? 'ok' : 'no'); if (v !== n) miss('원을 채우는 조각 수 (360 ÷ 중심각)');
        if (v !== n) $$('#choices-1 button').find(b => b.textContent === `${n}개`).classList.add('right');
        // 한 조각씩 놓아 보기
        const svg = $('#svg-1 svg');
        let k = 1;
        const t = setInterval(() => {
            if (k >= n) {
                clearInterval(t);
                // 중심각 표시
                el('path', { d: arcPath(22, 0, ang), fill: 'none', stroke: '#222', 'stroke-width': 2 }, svg);
                const p = pt(40, ang / 2);
                el('text', { x: p.x, y: p.y + 5, 'text-anchor': 'middle', 'font-size': 14, 'font-weight': 700, fill: '#222' }, svg).textContent = `${num(ang)}°`;
                const head = v === n ? `<span class="ok">정답! 딱 ${n}조각이에요.</span>` : `<span class="no">아쉬워요. ${v}개가 아니라 ${n}조각이 들어가요.</span>`;
                $('#fb-1').innerHTML = `${head}<span class="tip">원 한 바퀴는 <b>360°</b>.<br>그래서 이 부채꼴의 중심각은 <b>360° ÷ ${n} = ${num(ang)}°</b>이고, 원의 <b>1/${n}</b>이에요.</span>`;
                $('#next-1').hidden = false;
                $('#next-1').textContent = S1.i + 1 < S1.rounds ? '다음 문제 →' : '2단계로 →';
                reveal('#next-1');
                if (v === n) celebrate(true);
                return;
            }
            el('path', { d: sectorPath(R, k * ang, (k + 1) * ang), fill: COLORS[k % 2], stroke: '#fff', 'stroke-width': 1.5, class: 'pop' }, svg);
            k++;
        }, Math.min(220, 1400 / n));
    }
    $('#next-1').onclick = () => {
        S1.i++;
        if (S1.i < S1.rounds) round1(); else { finish(1); go(2); }
    };

    // ---------- 2단계: 중심각 키우기 ----------
    const r2 = 6, BASE = 60;
    const S2 = { stage: 0 };
    const MISSIONS2 = [
        { target: 120, text: '슬라이더를 움직여 중심각을 기준(60°)의 <b>2배</b>로 만들어 보세요.' },
        { target: 180, text: '이번에는 중심각을 기준의 <b>3배</b>로 만들어 보세요.' },
    ];
    function draw2(a) {
        const svg = newSvg($('#svg-2'));
        el('path', { d: sectorPath(R, 0, BASE), fill: 'none', stroke: '#2a7f62', 'stroke-width': 2, 'stroke-dasharray': '4 4' }, svg);
        el('path', { d: sectorPath(R, 0, a), fill: 'rgba(91,181,146,.5)', stroke: 'none' }, svg);
        el('path', { d: arcPath(R, 0, a), fill: 'none', stroke: '#f39c12', 'stroke-width': 6, 'stroke-linecap': 'round' }, svg);
        if (a < 360) {
            const s = pt(R, 0), e = pt(R, a);
            el('line', { x1: s.x, y1: s.y, x2: e.x, y2: e.y, stroke: '#e04848', 'stroke-width': 3, 'stroke-dasharray': '7 4' }, svg);
        }
        // 반지름 표시
        const s = pt(R, 0);
        el('line', { x1: C, y1: C, x2: s.x, y2: s.y, stroke: '#333', 'stroke-width': 2 }, svg);
        el('text', { x: C - 14, y: C - R / 2, 'font-size': 13, 'font-weight': 700, fill: '#333' }, svg).textContent = '6';
        // 범례
        const lg = [['#f39c12', '호'], ['#5bb592', '넓이'], ['#e04848', '현']];
        lg.forEach(([c, t], i) => {
            el('rect', { x: 6 + i * 62, y: 226, width: 14, height: 10, fill: c, rx: 2 }, svg);
            el('text', { x: 24 + i * 62, y: 235, 'font-size': 12, fill: '#333' }, svg).textContent = t;
        });
    }
    function update2() {
        const a = +$('#angle').value;
        $('#angle-val').textContent = `${a}°`;
        draw2(a);
        const k = a / BASE;
        const arc = a / 30, area = a / 10;                 // 2π·6·a/360, π·36·a/360 (π의 계수)
        const chord = a >= 360 ? 0 : 2 * r2 * Math.sin(a * Math.PI / 360);
        $('#v-ang').textContent = `${a}°`;
        $('#v-arc').textContent = piStr(arc);
        $('#v-area').textContent = piStr(area);
        $('#v-chord').textContent = num(chord);
        $('#x-ang').textContent = `×${num(k)}`;
        $('#x-arc').textContent = `×${num(arc / 2)}`;
        $('#x-area').textContent = `×${num(area / 6)}`;
        $('#x-chord').textContent = `×${num(chord / 6)}`;
        const same = x => Math.abs(x - k) < 0.005;
        [['#x-arc', arc / 2], ['#x-area', area / 6], ['#x-chord', chord / 6]].forEach(([id, x]) => {
            $(id).className = a === BASE ? '' : (same(x) ? 'same' : 'diff');
        });
        const m = MISSIONS2[S2.stage];
        if (S2.wait && m && a === m.target) { S2.wait = false; reached2(); }
    }
    function start2() {
        S2.stage = 0; S2.wait = true;
        $('#angle').value = BASE;
        $('#next-2').hidden = true;
        showMission2();
        update2();
    }
    function showMission2() {
        $('#choices-2').innerHTML = ''; $('#fb-2').innerHTML = '';
        const m = MISSIONS2[S2.stage];
        $('#mission-2').innerHTML = `🎯 ${m.text}`;
        S2.wait = true;
    }
    function ask(boxSel, fbSel, opts, onRight) {
        // opts: [{t, right, why}]
        const box = $(boxSel); box.innerHTML = '';
        opts.forEach(o => {
            const b = document.createElement('button'); b.className = 'booth-btn'; b.textContent = o.t;
            b.onclick = () => {
                if (o.right) {
                    $$('button', box).forEach(x => x.disabled = true);
                    b.classList.add('right'); snd('ok');
                    onRight();
                } else {
                    b.classList.add('wrong'); b.disabled = true; snd('no');
                    miss(MISS_AT[boxSel] || (S2.stage === 0 ? '현의 길이도 정비례라고 생각' : '중심각과 넓이의 정비례'));
                    $(fbSel).innerHTML = `<span class="no">다시 생각해 봐요.</span> ${o.why || ''}`;
                    box.classList.remove('shake'); void box.offsetWidth; box.classList.add('shake');
                }
            };
            box.appendChild(b);
        });
    }
    function reached2() {
        const st = S2.stage;
        reveal('#choices-2');
        if (st === 0) {
            $('#mission-2').innerHTML = '👀 중심각이 2배가 되니 <b style="color:#f39c12">호</b>와 <b>넓이</b>도 2배! 그럼 <b style="color:#e04848">현의 길이</b>도 2배가 됐을까요?';
            ask('#choices-2', '#fb-2', [
                { t: '네, 2배예요', why: '표의 <b style="color:#e04848">현의 길이</b> 줄을 보세요. ×2가 맞나요?' },
                { t: '2배보다 작아요', right: true },
                { t: '2배보다 커요', why: '표의 <b style="color:#e04848">현의 길이</b> 줄을 다시 보세요.' },
            ], () => {
                $('#fb-2').innerHTML = `<span class="ok">맞아요! 현은 약 1.73배뿐이에요.</span><span class="tip">60° 부채꼴 두 개를 붙이면 현 두 개(6 + 6 = 12)가 꺾인 길이 되는데, 120°의 현은 곧은 지름길이라 12보다 짧아요.<br><b>호의 길이와 넓이는 중심각에 정비례하지만, 현의 길이는 정비례하지 않아요.</b></span>`;
                celebrate(true);
                nextMission2();
            });
        } else if (st === 1) {
            $('#mission-2').innerHTML = '👀 3배! 호와 넓이는 ×3. 이제 계산 없이 맞혀 볼까요?<br>중심각이 <b>40°</b>인 부채꼴의 넓이가 <b>5 cm²</b>예요. 같은 원에서 중심각이 <b>120°</b>이면 넓이는?';
            ask('#choices-2', '#fb-2', shuffle([
                { t: '15 cm²', right: true },
                { t: '10 cm²', why: '120°는 40°의 몇 배인가요? (120 ÷ 40)' },
                { t: '45 cm²', why: '각이 3배일 때 넓이가 3×3=9배가 되지는 않아요. 넓이는 중심각에 <b>정비례</b>!' },
                { t: '20 cm²', why: '120°는 40°의 몇 배인가요? (120 ÷ 40)' },
            ]), () => {
                $('#fb-2').innerHTML = `<span class="ok">정답! 120° = 40° × 3 이니까 넓이도 5 × 3 = 15 cm²</span><span class="tip">같은 원에서는 <b>중심각이 ■배 → 호의 길이·넓이도 ■배</b>.</span>`;
                celebrate(true);
                finish(2);
                $('#next-2').hidden = false;
                reveal('#next-2');
            });
        }
    }
    function nextMission2() {
        setTimeout(() => {
            S2.stage = 1;
            const keep = $('#fb-2').innerHTML;
            showMission2();
            $('#fb-2').innerHTML = keep;
        }, 300);
    }
    $('#angle').addEventListener('input', update2);
    $$('.quick button').forEach(b => b.addEventListener('click', () => { $('#angle').value = b.dataset.a; update2(); }));
    $('#next-2').onclick = () => go(3);

    // ---------- 3단계: 계산 도전 ----------
    // 호의 길이·넓이의 π 계수가 모두 자연수가 되는 문제
    const PROBLEMS = [
        { a: 30, r: 6 }, { a: 45, r: 4 }, { a: 60, r: 6 }, { a: 90, r: 4 }, { a: 120, r: 3 },
        { a: 180, r: 2 }, { a: 120, r: 6 }, { a: 150, r: 6 }, { a: 72, r: 5 }, { a: 90, r: 6 },
    ];
    const FRACS = { 30: [1, 12], 45: [1, 8], 60: [1, 6], 72: [1, 5], 90: [1, 4], 120: [1, 3], 150: [5, 12], 180: [1, 2] };
    const S3 = { rounds: 2, i: 0, used: [] };
    function start3() { S3.i = 0; S3.used = []; round3(); }
    function draw3(p) {
        const svg = newSvg($('#svg-3'));
        const rp = 45 + p.r * 8;                         // 반지름에 따라 크기도 달라지게
        el('circle', { cx: C, cy: C, r: rp, fill: 'none', stroke: '#b5c3d3', 'stroke-width': 1.5 }, svg);
        el('path', { d: sectorPath(rp, 0, p.a), fill: 'rgba(255,210,63,.65)', stroke: '#b58900', 'stroke-width': 2 }, svg);
        el('path', { d: arcPath(18, 0, p.a), fill: 'none', stroke: '#222', 'stroke-width': 1.8 }, svg);
        const t = pt(34, p.a / 2);
        el('text', { x: t.x, y: t.y + 5, 'text-anchor': 'middle', 'font-size': 14, 'font-weight': 700, fill: '#222' }, svg).textContent = `${p.a}°`;
        const s = pt(rp, 0);
        el('text', { x: C - 22, y: (C + s.y) / 2 + 5, 'font-size': 15, 'font-weight': 700, fill: '#2e5d3a' }, svg).textContent = `${p.r}cm`;
        // 반지름 표시를 원 크기와 상관없이 잘 보이게: 반지름 선 강조
        el('line', { x1: C, y1: C, x2: s.x, y2: s.y, stroke: '#2e5d3a', 'stroke-width': 3 }, svg);
    }
    function round3() {
        const usedA = S3.used.map(i => PROBLEMS[i].a);
        const pool = PROBLEMS.filter((q, i) => !S3.used.includes(i) && !usedA.includes(q.a));   // 같은 각 반복 안 하게
        const p = pick(pool); S3.used.push(PROBLEMS.indexOf(p)); S3.p = p;
        draw3(p);
        $('#round-3').textContent = `문제 ${S3.i + 1} / ${S3.rounds}`;
        $('#q3-title').textContent = `반지름 ${p.r} cm, 중심각 ${p.a}°인 부채꼴`;
        $('#q3-arc').hidden = $('#q3-area').hidden = true;
        $('#work-3').hidden = true; $('#next-3').hidden = true; $('#fb-3').innerHTML = '';
        const [fn, fd] = FRACS[p.a];
        const fracT = `${fn}/${fd}`;
        const others = shuffle(Object.values(FRACS).map(([n, d]) => `${n}/${d}`).filter(t => t !== fracT)).slice(0, 3);
        ask('#q3-frac .choices', '#fb-3', shuffle([{ t: fracT, right: true }, ...others.map(t => ({ t, why: `원 한 바퀴 360° 중에 ${p.a}°만큼이에요. ${p.a}/360을 약분해 보세요.` }))]), () => {
            $('#fb-3').innerHTML = `<span class="ok">맞아요! ${p.a}° ÷ 360° = ${fracT}</span>`;
            $('#q3-arc').hidden = false;
            askArc();
            reveal('#q3-arc');
        });
    }
    // 오답 보기: 흔한 실수마다 다른 설명
    function choiceSet(right, wrongs) {
        const seen = new Set([right]); const list = [{ t: piStr(right) + ' cm', right: true }];
        wrongs.forEach(([v, why]) => { if (v > 0 && !seen.has(v) && list.length < 4) { seen.add(v); list.push({ t: piStr(v) + ' cm', why }); } });
        for (let d = 1; list.length < 4; d++) {
            [right + d, right - d].forEach(v => { if (v > 0 && !seen.has(v) && list.length < 4) { seen.add(v); list.push({ t: piStr(v) + ' cm', why: '원의 둘레·넓이 공식에 몇 분의 몇을 곱했는지 확인해 보세요.' }); } });
        }
        return shuffle(list);
    }
    function askArc() {
        const p = S3.p, f = p.a / 360, right = 2 * p.r * f;
        ask('#q3-arc .choices', '#fb-3', choiceSet(right, [
            [p.r * f, '원의 둘레는 <b>2πr</b>이에요. 2를 빠뜨리지 않았나요?'],
            [p.r * p.r * f, '그건 넓이 공식(πr²)으로 계산한 값이에요. 호는 <b>둘레 2πr</b>에서 출발해요.'],
            [2 * p.r, `그건 원 전체의 둘레예요. 원의 <b>${FRACS[p.a].join('/')}</b>만 곱해 주세요.`],
        ]), () => {
            $('#fb-3').innerHTML = `<span class="ok">정답! 호의 길이 = 2π × ${p.r} × ${FRACS[p.a].join('/')} = ${piStr(right)} cm</span>`;
            $('#q3-area').hidden = false;
            askArea();
            reveal('#q3-area');
        });
    }
    function askArea() {
        const p = S3.p, f = p.a / 360, right = p.r * p.r * f, arc = 2 * p.r * f;
        const set = choiceSet(right, [
            [2 * p.r * f, '그건 둘레 공식(2πr)으로 계산한 값이에요. 넓이는 <b>πr²</b>!'],
            [p.r * p.r, `그건 원 전체의 넓이예요. 원의 <b>${FRACS[p.a].join('/')}</b>만 곱해 주세요.`],
            [2 * p.r * f * 2, 'r²은 r × r 이에요. r × 2 가 아니에요.'],
            [p.r * f, 'r²은 r × r 이에요. r을 한 번만 곱하지 않았나요?'],
        ]).map(o => ({ ...o, t: o.t.replace(' cm', ' cm²') }));
        ask('#q3-area .choices', '#fb-3', set, () => {
            const fr = FRACS[p.a].join('/');
            $('#fb-3').innerHTML = `<span class="ok">완벽해요! 🎉</span>`;
            $('#work-3').hidden = false;
            $('#work-3').innerHTML =
                `${p.a}°는 원의 <b>${fr}</b><br>` +
                `호의 길이 = 2π × ${p.r} × ${fr} = <b>${piStr(arc)}</b> cm<br>` +
                `넓이 = π × ${p.r}² × ${fr} = <b>${piStr(right)}</b> cm²` +
                `<div class="s">💡 또 다른 방법: 넓이 = ½ × 반지름 × 호의 길이 = ½ × ${p.r} × ${piStr(arc)} = ${piStr(right)} cm² (같아요!)</div>`;
            celebrate(true);
            $('#next-3').hidden = false;
            $('#next-3').textContent = S3.i + 1 < S3.rounds ? '다음 문제 →' : '정리 카드로 →';
            reveal('#next-3');
        });
    }
    $('#next-3').onclick = () => {
        S3.i++;
        if (S3.i < S3.rounds) round3(); else { finish(3); go(4); snd('win'); }
    };

    // ---------- 4단계: 정리 카드 ----------
    const CARD = [
        { pre: '호의 길이 = 2πr ×', post: '', right: '중심각/360°', opts: ['중심각/360°', '360°/중심각', '중심각'], why: '원의 몇 분의 몇만큼인지 곱해요. 90°면 1/4!' },
        { pre: '넓이 = πr² ×', post: '', right: '중심각/360°', opts: ['중심각/360°', '360°/중심각', '중심각'], why: '호의 길이와 같은 방법이에요.' },
        { pre: '같은 원에서 중심각이 2배가 되면 호의 길이와 넓이는', post: '', right: '2배', opts: ['2배', '4배', '그대로'], why: '2단계 표에서 ×2 였죠?' },
        { pre: '현의 길이는 중심각에', post: '', right: '정비례하지 않아요', opts: ['정비례해요', '정비례하지 않아요'], why: '120°일 때 현은 ×1.73이었어요.' },
        { pre: '넓이 = ½ × 반지름 ×', post: '', right: '호의 길이', opts: ['호의 길이', '반지름', '중심각'], why: '3단계 마지막에 나온 또 다른 방법이에요.' },
    ];
    function start4() {
        const ol = $('#card-lines'); ol.innerHTML = '';
        $('#card').classList.remove('complete');
        $('#fb-4').innerHTML = ''; $('#restart').hidden = true;
        CARD.forEach(c => {
            const li = document.createElement('li');
            li.innerHTML = `${c.pre} <span class="blank">?</span> ${c.post}<div class="opts" hidden></div>`;
            const blank = $('.blank', li), opts = $('.opts', li);
            shuffle([...c.opts]).forEach(t => {
                const b = document.createElement('button'); b.className = 'booth-btn ghost'; b.textContent = t;
                b.onclick = () => {
                    if (t === c.right) {
                        blank.textContent = t; blank.classList.add('filled'); opts.hidden = true; snd('ok');
                        checkCard();
                    } else {
                        b.classList.add('wrong'); b.disabled = true; snd('no'); miss('공식 정리 카드 빈칸');
                        $('#fb-4').innerHTML = `<span class="no">힌트:</span> ${c.why}`;
                        li.classList.remove('shake'); void li.offsetWidth; li.classList.add('shake');
                    }
                };
                opts.appendChild(b);
            });
            blank.onclick = () => { if (!blank.classList.contains('filled')) opts.hidden = !opts.hidden; };
            ol.appendChild(li);
        });
        // 첫 빈칸은 바로 펼쳐 두기
        $('#card-lines .opts').hidden = false;
    }
    function checkCard() {
        const blanks = $$('#card-lines .blank');
        const next = blanks.find(b => !b.classList.contains('filled'));
        $('#fb-4').innerHTML = '';
        if (next) { next.parentElement.querySelector('.opts').hidden = false; next.parentElement.scrollIntoView({ behavior: 'smooth', block: 'nearest' }); return; }
        $('#card').classList.add('complete');
        $('#fb-4').innerHTML = '<span class="ok">🎉 공식 정리 카드 완성! 부채꼴 박사가 되었어요.</span>';
        $('#restart').hidden = false;
        reveal('#restart');
        celebrate(false); snd('win');
        finish(4);
    }
    $('#restart').onclick = () => { done.clear(); go(1); };

    go(1);
});
