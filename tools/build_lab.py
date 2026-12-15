"""원래 조작 학습 앱을 부스용으로 옮기는 스크립트.
사용: python3 build_lab.py <원래 앱들을 클론한 폴더> [이름 ...]
각 앱을 lab/<이름>/ 으로 복사하고, 부스 버튼·체험 미션·수업용 단추 숨기기를 넣는다.

주의: 지금은 exterior(외각의 합)만 이 스크립트로 만든다.
- sector, monty, probability: 부스용으로 새로 짰다. 이 스크립트에 없다.
- polyhedron, scale: lab/<이름>/index.html 을 직접 고쳤다. 다시 빌드하면 고친 내용이 사라지므로
  이름을 직접 적고 --force 를 붙여야만 다시 만든다.  예) python3 build_lab.py ../src polyhedron --force"""
import json, os, re, shutil, sys, textwrap

SRC = sys.argv[1]
OUT = os.path.join(os.path.dirname(os.path.abspath(__file__)), '..', 'lab')

APPS = {
  'exterior': dict(repo='polygon-angle-lab', title='외각의 합 실험실',
    # 미션은 해내면 저절로 ✓ (tools/lab_extra/exterior.js). 순서를 바꾸면 그 파일의 mission(번호)도 같이 고쳐요.
    missions=['<b>각도 직접 입력</b>으로 코너마다 몇 도 꺾을지 넣어 한 바퀴 돌아 보세요. 내각만큼 돌면 어떻게 될까요?',
              '<b>외각 모으기</b>: 몇 도가 될지 먼저 예측하고 모아 보세요.',
              '<b>+</b>를 눌러 다른 다각형으로도 돌거나 모아 보세요. 꼭짓점을 끌어 모양을 바꿔도 돼요. 합이 달라지나요?',
              '<b>확인 문제</b>를 2개 맞혀 보세요.',
              '👩‍🏫 선생님과 함께 도전: <b>응용</b>에서 별다각형을 모아 보세요. 꺾은 각의 합은? (교과서 밖 내용)'],
    open=False, extra='exterior.js', split=True,   # split: index.html 에서 tailwind.css·style.css·app.js 를 따로 뺌
    css='button[onclick="openPpt()"],#btn-board{display:none!important}',
    # 같은 저장소 안의 내각의 합 탐구실: 부스 버튼과 '외각의 합으로' 돌아가기만 붙임
    sub={'interior/index.html': '<style>#btn-board,button[onclick="toggleFullscreen()"],#app > header .w-8.h-8{display:none!important}'
         '@media (min-width:1024px){#app{height:calc(100% - 64px)!important}}'
         '.booth-head a.bx-back-ext{background:#fff;color:var(--booth-accent,#2a7f62)}'
         '@media (max-width:600px){.booth-head a.bx-back-ext{width:auto!important;padding:0 10px!important;font-size:14px!important}}</style>\n'
         # 공통 머리띠는 booth.js 보다 먼저 있어야 그 안에 🏠·🔊 가 들어감
         '<script>(function(){var h=document.createElement("header");h.className="booth-head";'
         'h.innerHTML=\'<span class="ico">🔺</span><h1>내각의 합 탐구실<small>삼각형으로 나누어 내각의 합 구하기</small></h1>'
         '<a class="booth-hbtn bx-back-ext" href="../index.html">📐 외각으로</a>\';document.body.prepend(h);})();</script>\n'
         '<script src="../../../booth.js" data-home="../../../index.html#hands" data-pos="side"></script>\n'}),
  # sector(부채꼴)는 부스용으로 새로 짰으므로 여기 없음 (lab/sector 직접 수정)
  'polyhedron': dict(repo='polyhedron-lab', title='입체도형 탐구', edited=True,   # lab/polyhedron/index.html 직접 고침
    missions=['활동 1: 도형을 손가락으로 돌려 보며 <b>다면체일까?</b> 맞혀 보세요.',
              '활동 2: 각뿔을 잘라 각기둥·각뿔·각뿔대를 만들어 보세요.',
              '활동 3: 면·모서리·꼭짓점의 수를 세어 보세요. 어떤 규칙이 보이나요?'],
    replace=[('다 했어요! 선생님께 이 화면을 보여 주세요', '다 했어요! 🎉 부스 선생님께 보여 주면 확인해 드려요')]),
  'scale': dict(repo='math-scale', title='양팔저울 방정식', edited=True,
    missions=['<b>🎯 부스 코스</b> 5문제에 도전해요. 저울이 기울지 않게 양쪽에 똑같이!',
              '일부러 틀린 단추도 눌러 보세요. 저울이 왜 기우는지 알려 줘요.',
              '마지막 문제는 <b>저울 없이</b> 식만 보고! 한 번에 풀 수 있나요?']),
    # 주의: 부스 코스·등식의 성질 안내·배지 정리·저장 키(mathBooth_scale)는 lab/scale/index.html 에 직접 고쳐 넣었다. 다시 빌드하면 사라진다.
  # monty(몬티홀)는 부스용으로 새로 짰으므로 여기 없음 (lab/monty 직접 수정)
  # probability(확률 체험)는 부스용으로 새로 짰으므로 이 스크립트로 다시 만들지 않음 (덮어쓰기 방지)
}

def split_files(path):
    """원래 앱의 한 파일(index.html)을 고치기 쉽게 나눈다: 큰 <style> → tailwind.css·style.css, 큰 <script> → app.js.
    동작은 그대로(같은 자리에서 같은 순서로 불러옴). 부스용으로 붙인 짧은 <style>·<script>는 그대로 둔다."""
    d = os.path.dirname(path); s = open(path, encoding='utf-8').read(); used = set()
    def name(base, ext):
        n, k = f'{base}.{ext}', 2
        while n in used: n, k = f'{base}{k}.{ext}', k + 1
        used.add(n); return n
    def style(m):
        body = m.group(2)
        if len(body) < 2000: return m.group(0)
        n = name('tailwind' if 'tailwind' in m.group(1) else 'style', 'css')
        open(os.path.join(d, n), 'w', encoding='utf-8').write(textwrap.dedent(body).strip('\n') + '\n')
        return f'<link rel="stylesheet" href="{n}">'
    def script(m):
        body = m.group(2)
        if 'src=' in m.group(1) or len(body) < 2000: return m.group(0)
        n = name('app', 'js')
        open(os.path.join(d, n), 'w', encoding='utf-8').write(textwrap.dedent(body).strip('\n') + '\n')
        return f'<script src="{n}"></script>'
    s = re.sub(r'<style([^>]*)>(.*?)</style>', style, s, flags=re.S)
    s = re.sub(r'<script([^>]*)>(.*?)</script>', script, s, flags=re.S)
    open(path, 'w', encoding='utf-8').write(s)

def build(slug, a):
    src = os.path.join(SRC, a['repo']); dst = os.path.join(OUT, slug)
    if os.path.exists(dst): shutil.rmtree(dst)
    shutil.copytree(src, dst, ignore=shutil.ignore_patterns('.git', 'README.md', '.nojekyll', 'CNAME'))
    p = os.path.join(dst, 'index.html'); s = open(p, encoding='utf-8').read()
    for old, new in a.get('replace', []): s = s.replace(old, new)
    for jsf in [f for f in os.listdir(dst) if f.endswith('.js')]:
        q = os.path.join(dst, jsf); t = open(q, encoding='utf-8').read()
        for old, new in a.get('replace', []): t = t.replace(old, new)
        open(q, 'w', encoding='utf-8').write(t)
    keep = os.path.join(OUT, '_vendor')
    for url, name in a.get('vendor', []):
        s = s.replace(f'src="{url}"', f'src="{name}"'); shutil.copy(os.path.join(keep, name), os.path.join(dst, name))
    inject = '\n<!-- 부스용 -->\n'
    if a.get('css'): inject += f'<style>{a["css"]}</style>\n'
    mis = {'title': a['title'] + ' 미션', 'items': a['missions']}
    if 'open' in a: mis['open'] = a['open']
    inject += '<script>window.BOOTH_MISSIONS=' + json.dumps(mis, ensure_ascii=False) + ';</script>\n'
    inject += f'<script src="../../booth.js" data-id="{slug}" data-home="../../index.html#hands" data-pos="side"></script>\n'
    if a.get('extra'):   # 부스용 보완 스크립트: tools/lab_extra/<파일> → lab/<이름>/booth-<파일>
        shutil.copy(os.path.join(os.path.dirname(os.path.abspath(__file__)), 'lab_extra', a['extra']), os.path.join(dst, 'booth-' + a['extra']))
        inject += f'<script src="booth-{a["extra"]}"></script>\n'
    i = s.lower().rfind('</body>')
    s = s[:i] + inject + s[i:]
    open(p, 'w', encoding='utf-8').write(s)
    for rel, sub_inject in a.get('sub', {}).items():
        q = os.path.join(dst, rel); t = open(q, encoding='utf-8').read()
        j = t.lower().rfind('</body>'); t = t[:j] + '\n<!-- 부스용 -->\n' + sub_inject + t[j:]
        open(q, 'w', encoding='utf-8').write(t)
    if a.get('split'):   # 한 파일에 몰린 CSS·JS를 따로 빼기 (부스용 코드를 붙인 뒤에 함)
        for rel in ['index.html', *a.get('sub', {})]: split_files(os.path.join(dst, rel))
    print('ok', slug)

args = [x for x in sys.argv[2:] if not x.startswith('--')]
force = '--force' in sys.argv
for slug, a in APPS.items():
    if args and slug not in args: continue
    if a.get('edited') and not (force and slug in args):
        print('skip', slug, '(직접 고친 앱: 이름과 --force 를 함께 적어야 다시 만듦)'); continue
    build(slug, a)
