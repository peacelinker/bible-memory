"""python -m pip install beautifulsoup4
python verify.py [snapshot-directory] [--refresh] [--cross]
Refresh downloads official HTML independently of the app. Keep snapshots outside Pages.
"""
import argparse
import json
from pathlib import Path
from urllib.request import Request, urlopen
from bs4 import BeautifulSoup

NAME, KEY, FILE = '1분기 천국고시', 'Q1', 'q1.js'
COUNTS = dict(enumerate([20, 29, 22, 11, 14, 17], 1))
BASE = 'https://www.bskorea.or.kr/bible/korbibReadpage.php?'
URLS = {c: BASE + f'linkBible=BHANrev{c:03}001' for c in COUNTS}
URLS[4] = BASE + 'back=yes&book=rev&chap=4&keyword=%EC%97%BC%EC%86%8C&sec=1&version=HAN'
URLS[6] = BASE + 'book=rev&chap=6&sec=1&version=HAN'
ROOT = Path(__file__).resolve().parent
parser = argparse.ArgumentParser()
parser.add_argument('snapshot', type=Path, nargs='?', default=ROOT/'.git'/'han')
parser.add_argument('--refresh', action='store_true')
parser.add_argument('--cross', action='store_true')
args = parser.parse_args()


def page(url, filename):
    path = args.snapshot / filename
    if args.refresh or not path.exists():
        path.parent.mkdir(exist_ok=True, parents=True)
        with urlopen(Request(url, headers={'User-Agent': 'Mozilla/5.0'}), timeout=30) as response:
            if response.url.split('/')[2] != url.split('/')[2]:
                raise ValueError(response.url)
            path.write_bytes(response.read())
    return BeautifulSoup(path.read_text('utf8'), 'html.parser')


def official(c, count):
    doc = page(URLS[c], f'{c}.html')
    if not (doc.find('b', string='개역한글') and doc.select_one('option[value="HAN"][selected]')
            and doc.select_one('.chapNum').text == f'제 {c} 장'
            and f'요한계시록 {c}:' in doc.select_one('.titleBg').text):
        raise ValueError(URLS[c])
    for note in doc.select('a.comment, div.D2'):
        note.decompose()
    numbers = doc.select('.number')
    if [int(x.text) for x in numbers] != list(range(1, count+1)):
        raise ValueError(f'HAN {c}장 번호 오류')
    for number in numbers:
        ref = f'계 {c}:{int(number.text)}'
        container = number.parent
        number.extract()
        # Remove page layout padding only. Preserve all internal characters.
        text = container.get_text().strip()
        if not text:
            raise ValueError(ref)
        yield ref, text


def compare(ref, expected, actual):
    if expected == actual:
        return 0
    offset = next((i for i, (a,b) in enumerate(zip(expected,actual)) if a != b),
                  min(len(expected),len(actual)))
    print(f'{ref} 첫 차이 {offset+1}번째 문자, HAN={expected!r}, 비교={actual!r}')
    return 1


source = (ROOT/FILE).read_text('utf8').split(f'const {KEY} = ',1)[1]
data = json.loads(source.strip().removesuffix(';'))
groups = data['groups']
if (data['name'],data['version'],data['translation']) != (NAME,'HAN','KRV') or (
        f'EXAM_DATA[{KEY}.name] = {KEY}.groups;' not in (ROOT/'index.html').read_text('utf8')):
    raise ValueError('시험 등록 또는 역본 오류')
if list(groups) != [f'계시록 {c}장' for c in COUNTS]:
    raise ValueError('장 누락 또는 순서 오류')

refs = [row['ref'] for group in groups.values() for row in group]
duplicates = len(refs)-len(set(refs))
missing = errors = differences = cross = matches = 0
for c, count in COUNTS.items():
    rows = groups[f'계시록 {c}장']
    errors += int(len(rows) != count)
    if args.cross:
        other = page(f'https://www.bible.com/ko/bible/88/REV.{c}.KRV', f'k{c}.html')
        if f'요한계시록 {c} | KRV' not in other.title.text:
            raise ValueError(other.title)
    for i,(ref,text) in enumerate(official(c,count)):
        missing += int(ref not in refs)
        row = rows[i] if i < len(rows) else {}
        if row.get('ref') != ref:
            print(ref, row.get('ref'))
            errors += 1
        diff = compare(ref, text, row.get('text',''))
        differences += diff
        matches += int(not diff and row.get('ref') == ref)
        if args.cross:
            parts = other.select(f'[data-usfm="REV.{c}.{i+1}"] [class$="_content"]')
            cross += compare(ref, text, ''.join(x.text for x in parts).strip())
    print(f'HAN {c}장 {len(rows)}/{count}')
total = sum(COUNTS.values())
print(f'예상 {total}, 실제 {len(refs)}, 일치 {matches}, 불일치 {differences}, 누락 {missing}, 중복 {duplicates}, 번호·수량 오류 {errors}')
if args.cross:
    print(f'YouVersion KRV 차이 {cross}/{total}')
if errors or duplicates or missing or differences or matches != total or cross:
    raise SystemExit('FAIL')
print('PASS')
