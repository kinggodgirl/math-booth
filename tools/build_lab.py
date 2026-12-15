"""원래 조작 학습 앱을 부스용으로 옮기는 스크립트.
사용: python3 build_lab.py <원래 앱들을 클론한 폴더>
각 앱을 booth/lab/<이름>/ 으로 복사하고, 부스 버튼·체험 미션·수업용 단추 숨기기를 넣는다."""
import json, os, re, shutil, sys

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
    open=False, extra='exterior.js',
    css='button[onclick="openPpt()"],#btn-board{display:none!important}',
    # 같은 저장소 안의 내각의 합 탐구실: 부스 버튼과 '외각의 합으로' 돌아가기만 붙임
    sub={'interior/index.html': '<style>#btn-board,button[onclick="toggleFullscreen()"]{display:none!important}'
         '.bx-back-ext{position:fixed;left:12px;bottom:12px;z-index:9999;font:800 16px "Noto Sans KR",system-ui,sans-serif;background:#059669;color:#fff;'
         'border-radius:999px;padding:10px 16px;text-decoration:none;box-shadow:0 2px 10px rgba(0,0,0,.2)}</style>\n'
         '<a class="bx-back-ext" href="../index.html">← 외각의 합으로</a>\n'
         '<script src="../../../booth.js" data-home="../../../index.html#hands" data-pos="side"></script>\n'}),
  'sector': dict(repo='sector', title='부채꼴 학습',
    missions=['1단계: 부채꼴의 호의 길이와 넓이를 먼저 <b>추측</b>해 보세요.',
              '2단계: 중심각이 2배, 3배가 되면 호의 길이와 넓이는 어떻게 될까요?',
              '3단계: 넓이와 호의 길이를 구해 보세요.',
              '<b>공식 정리 카드</b>를 완성해 보세요.']),
  'polyhedron': dict(repo='polyhedron-lab', title='입체도형 탐구',
    missions=['활동 1: 도형을 손가락으로 돌려 보며 <b>다면체일까?</b> 맞혀 보세요.',
              '활동 2: 각뿔을 잘라 각기둥·각뿔·각뿔대를 만들어 보세요.',
              '활동 3: 면·모서리·꼭짓점의 수를 세어 보세요. 어떤 규칙이 보이나요?'],
    replace=[('다 했어요! 선생님께 이 화면을 보여 주세요', '다 했어요! 🎉 부스 선생님께 보여 주면 확인해 드려요')]),
  'scale': dict(repo='math-scale', title='양팔저울 방정식',
    missions=['<b>▶ 시범 보기</b>로 저울 다루는 법을 익혀요.',
              '첫 레벨을 깨 보세요. 저울이 기울지 않게 양쪽에서 똑같이!',
              '배지를 몇 개 모을 수 있나요?']),
  'monty': dict(repo='monty', title='몬티홀 문제',
    missions=['문을 하나 골라 보세요. 사회자가 염소 문을 열어 주면… <b>바꿀까요, 그대로 둘까요?</b>',
              '바꾸기로 10번, 그대로 두기로 10번 해 보고 결과를 비교해 보세요.',
              '<b>시뮬레이션 실행</b>으로 아주 많이 해 보세요. 어느 쪽이 유리한가요?']),
  'probability': dict(repo='probability', title='확률 체험',
    missions=['1번 체험: <b>10회 연속 실행</b>을 여러 번 눌러 보세요. 상대도수는 어떤 값에 가까워지나요?',
              '2번 체험: 몬티홀 문제에서 바꾸기와 유지를 비교해 보세요.',
              '3번 체험: 친구와 <b>주사위 예측 대결</b>을 해 보세요!'],
    # 부스 와이파이가 느려도 되도록 Chart.js를 폴더 안에 둠 (npm 의 chart.js 4 → dist/chart.umd.js)
    vendor=[('https://cdn.jsdelivr.net/npm/chart.js', 'chart.umd.js')]),
}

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
    print('ok', slug)

for slug, a in APPS.items(): build(slug, a)
