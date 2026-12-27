"""Offline only. Python 3.12, kiwipiepy==0.26.0. Offsets refer to KRV, never token.form."""
from pathlib import Path
import json, re, hashlib, itertools
from kiwipiepy import Kiwi

def read(name):
    return Path(name).read_text(encoding="utf8")

raw = Path("data/verified/revelation.krv.json").read_bytes()
assert hashlib.sha256(raw).hexdigest() == json.loads(read("data/manifest.json"))["sha256"]
book = json.loads(raw)
kiwi = Kiwi(num_workers=1)
layout = read("scripts/structure.txt").splitlines()
dest = Path("data/learning")
dest.mkdir(exist_ok=True)
profiles = {}
words = {}
for v in book:
    assert v["verificationStatus"] == "VERIFIED"
    words[v["id"]] = list(re.finditer(r"\S+", v["text"]))

# Compare consecutive word runs. Keep only contexts with an actual contrast.
best = {}
for a, b in itertools.combinations(words, 2):
    x, y = words[a], words[b]
    if [t[0] for t in x] == [t[0] for t in y]:
        continue
    for i, u in enumerate(x):
        for j, w in enumerate(y):
            if u[0] != w[0] or (i and j and x[i-1][0] == y[j-1][0]):
                continue
            k = 1
            while i+k < len(x) and j+k < len(y) and x[i+k][0] == y[j+k][0]:
                k += 1
            size = x[i+k-1].end()-u.start()
            if k < 3 or size < 10:
                continue
            for s, t, m, n in [(a,b,i,j),(b,a,j,i)]:
                if size > best.get(s,[0])[0]:
                    best[s] = [size,t,m,n,k]

def analyze(v, code):
    key, text = v["id"], v["text"]
    assert max(map(ord,text)) < 65536
    ws = words[key]
    cuts = list(itertools.accumulate(int(c,36) for c in code[1:]))
    assert not cuts or cuts[-1] < len(ws), key
    standard = [ws[i].start() for i in cuts]
    tokens = kiwi.tokenize(text)
    focus, labels = [], {}
    for t in tokens:
        a,b,tag = t.start,t.end,t.tag
        s = text[a:b]
        if not s or " " in s:
            continue
        kind = ""
        if tag.startswith("J") and s == t.form and s not in ("요","이요","서","아","하고","여","이시여"):
            kind = "조사"
        elif tag == "XSN" and s == "들":
            kind = "복수"
        elif tag in ("EF","EC","EP") and s == t.form:
            kind = "어미"
        elif tag == "MAJ" or (tag=="MAG" and s in ("또","곧","이에","그러므로","그러나")):
            kind = "접속"
        elif tag in ("NR","SN") or (tag=="MM" and s in ("한","두","세","몇")):
            kind = "수량"
        elif s in ("하나님 예수 그리스도 요한 아시아 에베소 서머나 버가모 두아디라 사데 빌라델비아 "
                   "라오디게아 안디바 발람 이스라엘 이세벨 다윗 예루살렘 유대 유다 르우벤 아셀 납달리 "
                   "므낫세 시므온 레위 잇사갈 스불론 요셉 베냐민 히브리 아바돈 헬라 아볼루온 소돔 애굽 "
                   "미가엘 바벨론 모세 아마겟돈 마곡").split():
            kind = "명칭"
        elif tag in ("NNG","NNP") and len(s)>1:
            kind = "핵심"
        elif tag=="NP":
            kind = "대명사"
        if kind and (not focus or focus[-1][1] <= a):
            focus.append([a,b,kind])
        labels[b] = tag
    # Subdivide only at internal argument or clause boundaries.
    fine, roles = standard.copy(), []
    ends = [*standard,len(text)]
    for start,end in zip([0]+standard,ends):
        part = text[start:end].rstrip()
        tag = labels.get(start+len(part),"")
        role = {"JKS":"주체","JKO":"대상","JKB":"부사어","JC":"나열","EC":"연결","EF":"종결","JX":"화제"}.get(tag,"")
        for suffix, name in [("가로되|가라사대|이르되|말하되|말하기를","발화"),("므로|연고라|인하여","이유"),("려고|위하여","목적"),("하면|한즉|거든","조건"),("때에|후에","시간"),("더라|니라|도다|하라|하리라","종결")]:
            if re.search("("+suffix+")$",part):
                role = name
                break
        roles.append(role or ("마무리" if end==len(text) else {"G":"나열","H":"대응","C":"사건","F":"수량과 대상"}.get(code[0],"의미 단위")))
        choices = [(int(labels.get(w.end())=="EC"),-abs(w.end()-(start+end)/2),w.end()+1)
                   for w in ws if labels.get(w.end()) in ("EC","JKS","JKO","JKB","JC","JX")
                   and w.end()-start>=5 and end-w.end()>=7 and len(part)>=14
                   and w.end()+1<len(text) and text[w.end()+1]!=" "]
        if choices and code[0] != "A":
            fine.append(max(choices)[2])
    p = dict(id=key,checksum=v["checksum"],type=code[0],standard=standard,fine=sorted(fine),
             wide=standard[1::2],focus=focus,roles=roles,other="",match=[])
    if key in best:
        _,other,i,j,k = best[key]
        p.update(other=other,match=[i,j,k])
    return p

assert len(layout)==22
for ch, line in enumerate(layout,1):
    batch = [v for v in book if v["chapter"]==ch]
    for v, code in zip(batch,line.split(),strict=True):
        p = analyze(v,code)
        profiles[v["id"]] = p
        assert "".join(v["text"][a:b] for a,b in zip([0]+p["standard"],p["standard"]+[None]))==v["text"]
    print(ch,len(batch))
assert len(profiles)==404
with (dest/"profiles.json").open("w",encoding="utf8",newline="\n") as f:
    f.write("[\n"+",\n".join(json.dumps(p,ensure_ascii=False,separators=(",",":")) for p in profiles.values())+"\n]\n")
