#!/usr/bin/env python3
"""AI로 무엇을 만들었을까 (AI 창의 사례 아카이브) 공개판 빌드.
사용: 저장소 루트에서  python3 ai-creative-archive-src/build.py
입력: ai-creative-archive-src/ cases.json, feed.json(매일 Claude 수집), news.json·videos.json·contests.json(collect.py 자동 수집),
      contests_manual.json·videos_manual.json(선택, 손으로 추가), verify.html(선택)
출력: ai-creative-archive/ index.html(사례), video.html, news.html, contest.html, feed.json, sitemap.xml, rss.xml
"""
import json, os, html, datetime, re
from email.utils import format_datetime
HERE = os.path.dirname(os.path.abspath(__file__))
OUT = os.path.join(os.path.dirname(HERE), "ai-creative-archive")
URL = "https://leetaeyun27.github.io/ai-creative-archive/"
def clean(x): return str(x or "").replace(" — ", " - ").replace("—", "-").replace(" – ", " - ")
e = lambda x: html.escape(clean(x), quote=True)
KST = datetime.timezone(datetime.timedelta(hours=9))
NOW = datetime.datetime.now(KST); TODAY = NOW.date()
def load(n, d):
    try: return json.load(open(os.path.join(HERE, n), encoding="utf8"))
    except Exception: return d

C = load("cases.json", {"D": []})
feed = [f for f in load("feed.json", []) if f.get("t")]

# ============ 사례 ============
TYPES = ["해커톤", "수상작", "GitHub", "AI 사업", "개발·연구", "창작"]
TYPE_CLS = {"해커톤": "t-hack", "수상작": "t-award", "GitHub": "t-gh", "AI 사업": "t-biz", "개발·연구": "t-dev", "창작": "t-cre"}
FIELD_KW = [("게임·시뮬레이션", r"게임|game|시뮬레이|3D 세계|플레이"), ("미디어·콘텐츠", r"영상|영화|음악|작곡|노래|애니메이션|뮤직|콘텐츠|이미지|그림|웹툰|유튜브|video|music"),
    ("교육", r"교육|학습|교과서|학생|강의"), ("헬스케어·바이오", r"의료|병원|헬스|바이오|신약|건강|환자"), ("농업·식품", r"농업|농장|식품|작물|음식|급식|빵"),
    ("제조·하드웨어", r"로봇|드론|하드웨어|제조|공장|센서|기기"), ("금융·커머스", r"금융|투자|쇼핑|커머스|결제|주식"), ("마케팅·광고", r"마케팅|광고|브랜드"),
    ("법률·공공", r"공공|정부|법률|재난|안전|복지|실종|검열"), ("에너지·기후", r"에너지|기후|탄소|전력"), ("과학·소재", r"연구|과학|소재|논문|수학"),
    ("경영·창업", r"창업|소상공인|1인|매출|사업"), ("소프트웨어·앱", r"앱|에이전트|코드|코딩|개발|운영체제|agent")]
def guess_field(t, s):
    for name, pat in FIELD_KW:
        if re.search(pat, f"{t} {s}", re.I): return name
    return "기타"
def is_hack(*xs): return any(re.search(r"해커톤|hackathon|랄프톤", str(x or ""), re.I) for x in xs)

items, seen = [], set()
for f in feed:
    u = f.get("u")
    if u in seen: continue
    seen.add(u); k = f.get("k")
    ty = "GitHub" if k == "github" else ("해커톤" if is_hack(f.get("t"), f.get("s")) else "수상작") if k == "hackathon" else "AI 사업" if k == "news" else "창작"
    items.append(dict(id=f.get("id") or "", ty=ty, f=f.get("f") or guess_field(f.get("t"), f.get("s")), t=f["t"], s=f.get("s", ""), r="",
                      src=f.get("src", ""), u=u, d=f.get("d", ""), at=f.get("at", ""), rk=f.get("r", 99), live=True))
for i, x in enumerate(C["D"]):
    if x.get("u") in seen: continue
    seen.add(x.get("u"))
    if x.get("aw"): ty = "해커톤" if is_hack(x.get("n"), x.get("s"), x.get("src")) else "수상작"
    elif "github.com" in (x.get("u") or ""): ty = "GitHub"
    elif x.get("t") == "사업모델": ty = "AI 사업"
    elif x.get("t") == "크리에이티브": ty = "창작"
    else: ty = "개발·연구"
    items.append(dict(id="c%03d" % i, ty=ty, f=x.get("f") or "기타", t=x["n"], s=x.get("s", ""), r=x.get("r", ""),
                      src=x.get("src", ""), u=x.get("u"), d=x.get("d", ""), at="", rk=99, live=False))
def dkey(it):
    d = it["d"] or "0000-00"
    return d + "-00" if len(d) == 7 else d
items.sort(key=lambda it: (dkey(it), it["at"], -it["rk"]), reverse=True)
def fmt_d(d):
    try:
        p = d.split("-")
        return f"{int(p[1])}월 {int(p[2])}일" if len(p) == 3 else f"{p[0]}. {int(p[1])}"
    except Exception: return d
def is_new(it):
    try: return it["live"] and (TODAY - datetime.date.fromisoformat(it["d"])).days <= 2
    except Exception: return False
fields = {}
for it in items: fields[it["f"]] = fields.get(it["f"], 0) + 1
FIELD_ORDER = sorted(fields, key=lambda k: (k == "기타", -fields[k]))
tcount = {t: sum(1 for it in items if it["ty"] == t) for t in TYPES}
live = [it for it in items if it["live"]]
latest = live[0]["d"] if live else TODAY.isoformat()

# ============ 영상·기사·공모전 ============
videos = load("videos.json", []) + [v for v in load("videos_manual.json", []) if v.get("id")]
vseen = set(); V = []
for v in sorted(videos, key=lambda v: (v.get("pub") or v.get("seen") or "", v.get("views", 0)), reverse=True):
    if v["id"] in vseen: continue
    vseen.add(v["id"]); V.append(v)
VCATS = ["단편영화", "숏드라마", "뮤직비디오", "애니메이션", "광고"]
def views_txt(n):
    n = int(n or 0)
    return f"조회수 {n/1e8:.1f}억회" if n >= 1e8 else f"조회수 {n/1e4:.0f}만회" if n >= 1e4 else f"조회수 {n:,}회"
MADE = []
for m in load("made.json", []) + load("made_manual.json", []):
    if m.get("t") and m.get("u"): MADE.append(dict(m, vid=""))
for v in V:
    MADE.append({"id": "yt:" + v["id"], "k": "영상", "t": v["t"], "s": "", "u": "https://www.youtube.com/watch?v=" + v["id"], "img": f"https://i.ytimg.com/vi/{v['id']}/hqdefault.jpg",
                 "src": v.get("ch", ""), "meta": v.get("c", "영상") + " · " + views_txt(v.get("views")), "pub": v.get("pub") or v.get("seen", ""), "seen": v.get("seen", ""), "vid": v["id"], "len": v.get("len", "")})
# 종류별로 번갈아 섞어 최신순 (한 종류가 위를 다 차지하지 않게)
MKINDS = ["앱·서비스", "게임", "프로그램", "영상"]
_by = {k: sorted([m for m in MADE if m["k"] == k], key=lambda m: (m.get("seen", ""), m.get("pub", ""), m.get("score", 0)), reverse=True) for k in MKINDS}
MADE = []
while any(_by.values()):
    for k in MKINDS:
        if _by[k]: MADE.append(_by[k].pop(0))
news = load("news.json", [])
contests = load("contests.json", []) + load("contests_manual.json", [])
cseen = set(); CT = []
for c in contests:
    if c.get("u") in cseen or not c.get("t"): continue
    if c.get("dl") and c["dl"] < TODAY.isoformat(): continue
    cseen.add(c.get("u")); CT.append(c)
CT.sort(key=lambda c: c.get("dl") or "9999")

# ============ 공통 틀 ============
PAGES = [("index.html", "사례"), ("made.html", "AI로 만든 것"), ("news.html", "AI 기사"), ("contest.html", "공모전")]
vf = os.path.join(HERE, "verify.html")
verify = open(vf, encoding="utf8").read().strip() if os.path.exists(vf) else ""
CSS = '''
:root{--ultra:#1d3f93;--ultra-3:#0e2358;--verm:#e5432a;--paper:#f6f6f3;--card:#fff;--ink:#111526;--ink-2:#4a5068;--ink-3:#868ba0;--line:rgba(17,21,38,.12);--line-2:rgba(17,21,38,.06);--chip:#ecece6;
--f:"Noto Sans KR",system-ui,-apple-system,"Apple SD Gothic Neo","Malgun Gothic",sans-serif;--fn:"Space Grotesk","Noto Sans KR",sans-serif}
[data-theme=dark]{--paper:#0c1020;--card:#141a30;--ink:#eef0f7;--ink-2:#b4b9cf;--ink-3:#80869f;--line:rgba(238,240,247,.14);--line-2:rgba(238,240,247,.06);--chip:#1d2440}
*{box-sizing:border-box}html{-webkit-text-size-adjust:100%}
body{margin:0;background:var(--paper);color:var(--ink);font-family:var(--f);line-height:1.6;word-break:keep-all;overflow-wrap:break-word;-webkit-font-smoothing:antialiased}
a{color:inherit}button,select,input{font:inherit;color:inherit}button{cursor:pointer}
.wrap{max-width:1120px;margin:0 auto;padding:0 clamp(16px,4vw,32px)}
:focus-visible{outline:2px solid var(--verm);outline-offset:3px}
.gnb{position:sticky;top:0;z-index:20;background:var(--card);border-bottom:1px solid var(--line)}
.gnb .wrap{display:flex;align-items:center;gap:32px;height:64px}
.logo{font-weight:900;font-size:1.05rem;letter-spacing:-.01em;text-decoration:none;white-space:nowrap;display:flex;align-items:center;gap:8px}
.logo i{width:11px;height:11px;border-radius:50%;background:var(--verm)}
.menu{display:flex;height:100%;overflow-x:auto;scrollbar-width:none}.menu::-webkit-scrollbar{display:none}
.menu a{position:relative;display:flex;align-items:center;padding:0 16px;height:100%;text-decoration:none;color:var(--ink-2);font-weight:500;white-space:nowrap}
.menu a:hover{color:var(--ink)}.menu a.on{color:var(--ink);font-weight:700}
.menu a.on::after{content:"";position:absolute;left:16px;right:16px;bottom:-1px;height:3px;background:var(--verm)}
.util{margin-left:auto;display:flex;align-items:center;gap:8px}
.search{display:flex;align-items:center;gap:6px;border:1px solid var(--line);border-radius:6px;padding:0 10px;height:36px;background:var(--paper)}
.search input{border:0;background:transparent;font-size:.9rem;outline:none;width:170px}
.theme{width:36px;height:36px;border-radius:6px;border:1px solid var(--line);background:transparent;display:grid;place-items:center}
.ph{padding:44px 0 8px}.ph h1{margin:0;font-size:clamp(1.7rem,4vw,2.4rem);font-weight:900;letter-spacing:-.02em}
.ph p{margin:6px 0 0;color:var(--ink-2)}
.sub{display:flex;gap:2px;border-bottom:1px solid var(--line);margin:22px 0 0;overflow-x:auto;scrollbar-width:none}.sub::-webkit-scrollbar{display:none}
.sub button{border:0;background:none;padding:10px 14px;color:var(--ink-2);white-space:nowrap;position:relative;font-size:.95rem}
.sub button b{font-family:var(--fn);font-weight:500;color:var(--ink-3);font-size:.8rem;margin-left:4px}
.sub button.on{color:var(--ink);font-weight:700}.sub button.on::after{content:"";position:absolute;left:14px;right:14px;bottom:-1px;height:2px;background:var(--ink)}
.tool{display:flex;align-items:center;justify-content:space-between;gap:12px;padding:14px 0;color:var(--ink-3);font-size:.9rem;scroll-margin-top:80px}
.tool select{background:var(--card);border:1px solid var(--line);border-radius:6px;padding:6px 10px;font-size:.9rem;color:var(--ink)}
.t-hack{color:#d63c22}.t-award{color:#b07900}.t-gh{color:#3355b8}.t-biz{color:#12775d}.t-dev{color:#6d47b8}.t-cre{color:#c2427f}
[data-theme=dark] .t-gh{color:#8ea7f2}[data-theme=dark] .t-award{color:#f0b429}[data-theme=dark] .t-hack{color:#ff7a5c}[data-theme=dark] .t-biz{color:#4fd1a6}[data-theme=dark] .t-dev{color:#b79cf0}[data-theme=dark] .t-cre{color:#f08bbb}
.more{display:flex;justify-content:center;margin:26px 0 0}
.more button{border:1px solid var(--ink);background:transparent;border-radius:4px;padding:10px 30px;font-weight:700}
.empty{padding:40px 0;text-align:center;color:var(--ink-3)}
[hidden]{display:none!important}
main{padding-bottom:70px}
footer{border-top:1px solid var(--line);color:var(--ink-3);font-size:.84rem;background:var(--card)}footer .wrap{padding-top:22px;padding-bottom:36px}footer ul{margin:0;padding-left:1.1em}
@media (max-width:820px){.gnb .wrap{flex-wrap:wrap;height:auto;gap:0;padding-top:6px}.logo{flex:1;min-width:0;height:44px;font-size:.98rem}.util{order:2;margin-left:8px;gap:6px}.search input{width:84px}.menu{order:3;width:calc(100% + 24px);height:46px;border-top:1px solid var(--line);margin:4px -12px 0}.menu a{padding:0 14px}.menu a.on::after{left:14px;right:14px}.tool{scroll-margin-top:120px}}
'''
FONT = '<link rel="preconnect" href="https://fonts.googleapis.com"><link rel="preconnect" href="https://fonts.gstatic.com" crossorigin><link href="https://fonts.googleapis.com/css2?family=Noto+Sans+KR:wght@400;500;700;900&family=Space+Grotesk:wght@500;700&display=swap" rel="stylesheet">'
ICON = '<link rel="icon" href="data:image/svg+xml,%3Csvg xmlns=%22http://www.w3.org/2000/svg%22 viewBox=%220 0 32 32%22%3E%3Ccircle cx=%2216%22 cy=%2216%22 r=%2215%22 fill=%22%231d3f93%22/%3E%3Ccircle cx=%2221%22 cy=%2211%22 r=%225%22 fill=%22%23e5432a%22/%3E%3C/svg%3E">'
JS_COMMON = '''const $=s=>document.querySelector(s),$$=s=>[...document.querySelectorAll(s)];const root=document.documentElement;
try{const t=localStorage.getItem("aica-theme");if(t)root.dataset.theme=t;else if(matchMedia("(prefers-color-scheme: dark)").matches)root.dataset.theme="dark"}catch(e){}
$("#theme").onclick=()=>{root.dataset.theme=root.dataset.theme==="dark"?"light":"dark";try{localStorage.setItem("aica-theme",root.dataset.theme)}catch(e){}};
function listCtl(sel,opts){const S={k:"",f:"",q:"",lim:opts.step};const rows=$$(sel);rows.forEach(r=>r._t=r.textContent.toLowerCase());
 function render(){const q=S.q.trim().toLowerCase();let n=0,sh=0;rows.forEach(r=>{const ok=(!S.k||r.dataset.k.split("|").includes(S.k))&&(!S.f||r.dataset.f===S.f)&&(!q||r._t.includes(q));if(ok)n++;const v=ok&&sh<S.lim;if(v)sh++;r.hidden=!v});
  if(opts.groups)$$(opts.groups).forEach(g=>g.hidden=!g.querySelector(sel+":not([hidden])"));
  $("#count").textContent=n+"건"+(S.k||S.f||q?" · 필터 적용":"");$("#empty").hidden=n>0;$("#more").hidden=sh>=n}
 $$(".sub button").forEach(b=>b.onclick=()=>{S.k=b.dataset.v;S.lim=opts.step;$$(".sub button").forEach(x=>x.classList.toggle("on",x===b));render()});
 const fs=$("#field");if(fs)fs.onchange=ev=>{S.f=ev.target.value;S.lim=opts.step;render()};
 let tm;$("#q").oninput=ev=>{clearTimeout(tm);tm=setTimeout(()=>{S.q=ev.target.value;S.lim=opts.step;render()},120)};
 $("#more").onclick=()=>{S.lim+=opts.step;render()};const h=location.hash.slice(1);if(h&&document.getElementById(h))S.lim=9999;render();if(h&&document.getElementById(h))document.getElementById(h).scrollIntoView()}
'''
def page(fn, title, desc, body, css="", js="", ld=None):
    url = URL + ("" if fn == "index.html" else fn)
    menu = "".join(f'<a href="{"./" if f == "index.html" else f}"{" class=on aria-current=page" if f == fn else ""}>{n}</a>' for f, n in PAGES)
    ldj = ('<script type="application/ld+json">' + json.dumps(ld, ensure_ascii=False).replace("</", "<\\/") + "</script>") if ld else ""
    out = f'''<!DOCTYPE html>
<html lang="ko" data-theme="light">
<head>
<meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1, viewport-fit=cover">
<title>{e(title)}</title>
<meta name="description" content="{e(desc)}">
<meta name="robots" content="index,follow,max-image-preview:large">
<link rel="canonical" href="{url}">
<link rel="alternate" type="application/rss+xml" title="AI로 무엇을 만들었을까" href="{URL}rss.xml">
<meta property="og:type" content="website"><meta property="og:site_name" content="AI로 무엇을 만들었을까"><meta property="og:locale" content="ko_KR">
<meta property="og:title" content="{e(title)}"><meta property="og:description" content="{e(desc)}"><meta property="og:url" content="{url}">
<meta property="og:image" content="{URL}thumb.jpg"><meta property="og:image:width" content="1200"><meta property="og:image:height" content="630">
<meta name="twitter:card" content="summary_large_image"><meta name="twitter:title" content="{e(title)}"><meta name="twitter:description" content="{e(desc)}"><meta name="twitter:image" content="{URL}thumb.jpg">
<meta name="theme-color" content="#1d3f93">
{ICON}
{verify}
{ldj}
{FONT}
<style>{CSS}{css}</style>
</head>
<body>
<header class="gnb"><div class="wrap">
  <a class="logo" href="./"><i></i>AI로 무엇을 만들었을까</a>
  <nav class="menu" aria-label="주 메뉴">{menu}</nav>
  <div class="util">
    <label class="search"><svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" aria-hidden="true"><circle cx="11" cy="11" r="7"/><path d="m20 20-3.5-3.5"/></svg><input id="q" type="search" placeholder="검색" aria-label="이 페이지에서 검색"></label>
    <button class="theme" id="theme" aria-label="밝기 전환"><svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><path d="M21 12.8A9 9 0 1 1 11.2 3a7 7 0 0 0 9.8 9.8z"/></svg></button>
  </div>
</div></header>
<p class="wrap" style="margin-top:14px;font-size:14px;font-weight:600">만든 사람의 다른 작품 「인더스트리와이어」가 선봄 AI 박람회에 출품 중입니다 - <a href="https://seonbom.com/b/industry-wire-5vafm?f=archive" target="_blank" rel="noopener" style="text-decoration:underline;text-underline-offset:3px">써 보고 12/21까지 투표하기</a></p>
{body}
<footer><div class="wrap"><ul>
<li>사례는 매일 아침 7시 40분, AI로 만든 것·기사·공모전은 하루 두 번(오전 7시, 오후 7시) 자동으로 새로 모읍니다.</li>
<li>모든 항목은 원문이 있는 공개 자료로, 원문 링크를 달았습니다. 영상은 YouTube 공식 플레이어로 재생되며 저작권은 각 제작자에게 있습니다.</li>
<li>공모전 일정은 주최 측 공고를 꼭 다시 확인해 주세요. <a href="rss.xml">RSS</a></li>
</ul></div></footer>
<script>{JS_COMMON}{js}</script>
</body>
</html>
'''
    out = clean(out)
    open(os.path.join(OUT, fn), "w", encoding="utf8").write(out)

os.makedirs(OUT, exist_ok=True)

# ---- 사례 (index) ----
rows = []
for it in items:
    rows.append(
        f'<li class="case" id="sig-{e(it["id"])}" data-k="{e(it["ty"])}" data-f="{e(it["f"])}">'
        f'<time datetime="{e(it["d"])}">{e(fmt_d(it["d"]))}{"<i class=new>NEW</i>" if is_new(it) else ""}</time>'
        f'<div class="body"><div class="lab"><span class="{TYPE_CLS[it["ty"]]}">{e(it["ty"])}</span><span>{e(it["f"])}</span></div>'
        f'<h3><a href="{e(it["u"])}" target="_blank" rel="noopener">{e(it["t"])}</a></h3><p>{e(it["s"])}</p>'
        f'{("<p class=res>성과 · " + e(it["r"]) + "</p>") if it["r"] else ""}</div>'
        f'<div class="src">{e(it["src"])}<a href="{e(it["u"])}" target="_blank" rel="noopener">원문 보기</a></div></li>')
sub = f'<button class="on" data-v="">전체<b>{len(items)}</b></button>' + "".join(f'<button data-v="{e(t)}">{e(t)}<b>{tcount[t]}</b></button>' for t in TYPES if tcount[t])
fsel = '<option value="">분야 전체</option>' + "".join(f'<option value="{e(f)}">{e(f)} ({fields[f]})</option>' for f in FIELD_ORDER)
new_n = sum(1 for it in items if it["live"] and it["d"] == latest)
idx_css = '''
.hero{position:relative;color:#fff;background:var(--ultra-3);overflow:hidden;isolation:isolate}
.hero video,.hero img{position:absolute;inset:0;width:100%;height:100%;object-fit:cover;z-index:-2;opacity:.55}
.hero::after{content:"";position:absolute;inset:0;z-index:-1;background:linear-gradient(90deg,rgba(14,35,88,.94),rgba(14,35,88,.35))}
.hero .wrap{padding-top:clamp(40px,7vw,80px);padding-bottom:clamp(36px,6vw,64px)}
.hero h1{margin:0;font-size:clamp(2rem,5vw,3.4rem);font-weight:900;line-height:1.2;letter-spacing:-.02em}.hero h1 em{font-style:normal;color:#ff7a5c}
.hero p{margin:14px 0 0;max-width:600px;color:rgba(255,255,255,.85)}
.stats{display:flex;flex-wrap:wrap;gap:22px;margin-top:22px;font-size:.92rem;color:rgba(255,255,255,.8)}.stats b{font-family:var(--fn);color:#fff;font-size:1.15rem;margin-left:4px}
.jump{display:grid;grid-template-columns:repeat(3,1fr);border-bottom:1px solid var(--line);background:var(--card)}
.jump a{padding:18px clamp(16px,3vw,28px);text-decoration:none;border-right:1px solid var(--line);display:flex;justify-content:space-between;align-items:center;gap:10px}.jump a:last-child{border-right:0}
.jump b{font-size:1.02rem}.jump span{color:var(--ink-3);font-size:.85rem}.jump a:hover b{text-decoration:underline;text-underline-offset:4px}
ol.list{list-style:none;margin:0;padding:0;border-top:2px solid var(--ink)}
.case{display:grid;grid-template-columns:92px minmax(0,1fr) 190px;gap:22px;padding:20px 0;border-bottom:1px solid var(--line)}
.case time{font-family:var(--fn);color:var(--ink-3);font-size:.9rem;padding-top:2px}
.case .new{display:block;font-style:normal;color:var(--verm);font-weight:700;font-size:.72rem;letter-spacing:.06em;margin-top:2px}
.lab{display:flex;gap:10px;font-size:.8rem;font-weight:700;color:var(--ink-3);margin-bottom:4px}
.case h3{margin:0;font-size:1.08rem;line-height:1.45}.case h3 a{text-decoration:none}.case h3 a:hover{text-decoration:underline;text-underline-offset:3px}
.case p{margin:4px 0 0;color:var(--ink-2);font-size:.93rem}.case .res{color:var(--ink);font-size:.88rem}
.case .src{font-size:.82rem;color:var(--ink-3);display:flex;flex-direction:column;align-items:flex-end;gap:6px;text-align:right}
.case .src a{color:var(--ink);font-weight:700;text-decoration:underline;text-underline-offset:3px}
@media (max-width:820px){.case{grid-template-columns:1fr;gap:4px}.case .src{flex-direction:row;justify-content:space-between;text-align:left;margin-top:6px}.jump{grid-template-columns:1fr}.jump a{border-right:0;border-bottom:1px solid var(--line)}}
'''
idx_body = f'''<section class="hero">
  <img src="img/hero.webp" alt="" aria-hidden="true">
  <video autoplay muted loop playsinline preload="metadata" poster="img/hero.webp" aria-hidden="true"><source src="video/hero.mp4" type="video/mp4"></video>
  <div class="wrap"><h1>AI로 <em>무엇을</em> 만들었을까</h1>
  <p>해커톤 수상작, GitHub에서 뜨는 AI 프로젝트, AI로 만든 사업까지. 매일 아침 새 사례를 모아 짧게 정리합니다.</p>
  <div class="stats"><span>사례<b>{len(items)}</b>건</span><span>최근 추가<b>{new_n}</b>건</span><span>업데이트<b>{e(fmt_d(latest))}</b></span></div></div>
</section>
<nav class="jump" aria-label="바로가기"><a href="made.html"><b>AI로 만든 앱·게임·영상</b><span>{len(MADE)}개 →</span></a><a href="news.html"><b>오늘의 AI 기사</b><span>{len(news)}건 →</span></a><a href="contest.html"><b>지금 접수 중인 AI 공모전</b><span>{len(CT)}건 →</span></a></nav>
<main><div class="wrap">
  <div class="sub" role="tablist" aria-label="유형">{sub}</div>
  <div class="tool" id="list"><span id="count"></span><select id="field" aria-label="분야">{fsel}</select></div>
  <ol class="list">
{chr(10).join(rows)}
  </ol>
  <p class="empty" id="empty" hidden>조건에 맞는 사례가 없습니다.</p><div class="more"><button id="more" hidden>더 보기</button></div>
</div></main>'''
ld_idx = {"@context": "https://schema.org", "@type": "CollectionPage", "url": URL, "name": "AI로 무엇을 만들었을까", "inLanguage": "ko-KR", "dateModified": latest,
          "mainEntity": {"@type": "ItemList", "numberOfItems": len(items), "itemListElement": [{"@type": "ListItem", "position": i + 1, "name": clean(it["t"]), "url": it["u"]} for i, it in enumerate(items[:200])]}}
page("index.html", "AI로 무엇을 만들었을까 - 해커톤 수상작·GitHub AI 프로젝트·AI 창업 사례 모음",
     f"AI 해커톤 수상작, GitHub에서 뜨는 AI 프로젝트, AI로 만든 사업과 서비스 사례 {len(items)}건을 해커톤·수상작·GitHub·분야별로 정리했습니다. AI로 만든 영상, AI 기사, AI 공모전도 매일 모읍니다.",
     idx_body, idx_css, 'listCtl(".case",{step:30});', ld_idx)

# ---- AI로 만든 것 ----
mrows = []
for m in MADE:
    img = m.get("img") or ""
    thumb = (f'<img loading="lazy" src="{e(img)}" alt="" referrerpolicy="no-referrer" onerror="this.remove()">' if img else "") + f'<span class="ph-t">{e(m["t"][:28])}</span>'
    if m.get("vid"):
        media = f'<button class="play th" data-id="{e(m["vid"])}" aria-label="{e(m["t"])} 재생">{thumb}<span class="len">{e(m.get("len",""))}</span></button>'
    else:
        media = f'<a class="th" href="{e(m["u"])}" target="_blank" rel="noopener" tabindex="-1" aria-hidden="true">{thumb}</a>'
    extra = f' · <a href="{e(m["hn"])}" target="_blank" rel="noopener">토론</a>' if m.get("hn") else ""
    mrows.append(f'<li class="mk" data-k="{e(m["k"])}" data-f="">{media}<div class="vm"><span class="vc">{e(m["k"])}</span><h3><a href="{e(m["u"])}" target="_blank" rel="noopener">{e(m["t"])}</a></h3>'
                 f'{("<p class=ds>" + e(m.get("ko") or m["s"]) + "</p>") if (m.get("ko") or m.get("s")) else ""}<p>{e(m.get("src",""))} · {e(m.get("meta",""))}{extra}</p></div></li>')
mcount = {k: sum(1 for m in MADE if m["k"] == k) for k in MKINDS}
msub = f'<button class="on" data-v="">전체<b>{len(MADE)}</b></button>' + "".join(f'<button data-v="{k}">{k}<b>{mcount[k]}</b></button>' for k in MKINDS if mcount[k])
vid_css = '''
ul.vgrid{list-style:none;margin:0;padding:0;display:grid;grid-template-columns:repeat(auto-fill,minmax(min(100%,250px),1fr));gap:28px 18px}
.th{position:relative;display:block;width:100%;padding:0;border:0;aspect-ratio:16/9;overflow:hidden;border-radius:4px;background:linear-gradient(135deg,#1d3f93,#0e2358);text-decoration:none}
.th img{position:absolute;inset:0;width:100%;height:100%;object-fit:cover;transition:transform .4s,opacity .3s;z-index:1}.th:hover img{transform:scale(1.04);opacity:.88}
.ph-t{position:absolute;inset:0;display:grid;place-items:center;padding:14px;color:#fff;font-weight:900;font-size:1.1rem;text-align:center;line-height:1.3}
.play::after{content:"";position:absolute;z-index:2;left:50%;top:50%;width:52px;height:52px;margin:-26px 0 0 -26px;border-radius:50%;background:rgba(229,67,42,.92) url("data:image/svg+xml,%3Csvg xmlns='http://www.w3.org/2000/svg' viewBox='0 0 24 24'%3E%3Cpath d='M9 7l8 5-8 5z' fill='white'/%3E%3C/svg%3E") center/26px no-repeat;opacity:0;transition:opacity .25s}
.play:hover::after,.play:focus-visible::after{opacity:1}
.len{position:absolute;z-index:2;right:6px;bottom:6px;background:rgba(0,0,0,.78);color:#fff;font-size:.74rem;padding:1px 5px;border-radius:3px;font-family:var(--fn)}.len:empty{display:none}
.vm{padding-top:10px}.vc{font-size:.78rem;font-weight:700;color:var(--verm)}
.vm h3{margin:2px 0 0;font-size:.98rem;line-height:1.4;display:-webkit-box;-webkit-line-clamp:2;-webkit-box-orient:vertical;overflow:hidden}.vm h3 a{text-decoration:none}.vm h3 a:hover{text-decoration:underline}
.vm p{margin:4px 0 0;color:var(--ink-3);font-size:.82rem}.vm p.ds{color:var(--ink-2);font-size:.86rem;display:-webkit-box;-webkit-line-clamp:2;-webkit-box-orient:vertical;overflow:hidden}
.vm p a{color:var(--ink-2)}
.modal{position:fixed;inset:0;z-index:50;background:rgba(5,8,20,.86);display:grid;place-items:center;padding:16px}
.modal .box{width:min(1000px,100%)}.modal iframe{width:100%;aspect-ratio:16/9;border:0;background:#000}
.modal .bar{display:flex;justify-content:space-between;gap:12px;color:#fff;padding:10px 0;font-size:.92rem}.modal button{background:none;border:1px solid rgba(255,255,255,.5);color:#fff;border-radius:4px;padding:4px 12px}
'''
vid_body = f'''<main><div class="wrap">
  <div class="ph"><h1>AI로 만든 것</h1><p>사람들이 AI로 만들어 공개한 앱·서비스, 게임, 프로그램, 영상을 한곳에 모았습니다. Product Hunt·Hacker News(앱), itch.io(게임), GitHub(프로그램), YouTube(영상)에서 하루 두 번 새로 찾습니다.</p></div>
  <div class="sub" role="tablist" aria-label="종류">{msub}</div>
  <div class="tool"><span id="count"></span><span>영상은 썸네일을 누르면 바로 재생됩니다</span></div>
  <ul class="vgrid">
{chr(10).join(mrows)}
  </ul>
  <p class="empty" id="empty" hidden>아직 모은 항목이 없습니다.</p><div class="more"><button id="more" hidden>더 보기</button></div>
</div></main>
<div class="modal" id="modal" hidden role="dialog" aria-modal="true" aria-label="영상 재생"><div class="box"><div class="bar"><span id="mt"></span><button id="mx">닫기</button></div><iframe id="mf" allow="autoplay; encrypted-media; picture-in-picture; fullscreen" allowfullscreen title="YouTube 영상"></iframe></div></div>'''
vid_js = '''listCtl(".mk",{step:24});
const md=$("#modal"),mf=$("#mf");function close(){md.hidden=true;mf.src="about:blank"}
$$(".play").forEach(b=>b.onclick=()=>{mf.src="https://www.youtube-nocookie.com/embed/"+b.dataset.id+"?autoplay=1&rel=0";$("#mt").textContent=b.getAttribute("aria-label").replace(/ 재생$/,"");md.hidden=false;$("#mx").focus()});
$("#mx").onclick=close;md.onclick=ev=>{if(ev.target===md)close()};addEventListener("keydown",ev=>{if(ev.key==="Escape"&&!md.hidden)close()});
if(location.hash==="#video"){const b=document.querySelector('.sub button[data-v="영상"]');if(b)b.click()}'''
page("made.html", "AI로 만든 것 - AI로 만든 앱·게임·프로그램·영상 모음 | AI로 무엇을 만들었을까",
     "사람들이 AI로 만든 앱과 서비스, 게임, 오픈소스 프로그램, AI 영상을 Product Hunt, Hacker News, itch.io, GitHub, YouTube에서 하루 두 번 모아 종류별로 보여 드립니다.",
     vid_body, vid_css, vid_js, {"@context": "https://schema.org", "@type": "CollectionPage", "url": URL + "made.html", "name": "AI로 만든 것", "inLanguage": "ko-KR"})
open(os.path.join(OUT, "video.html"), "w", encoding="utf8").write(f'<!DOCTYPE html><html lang="ko"><head><meta charset="utf-8"><title>AI로 만든 것</title><link rel="canonical" href="{URL}made.html"><meta name="robots" content="noindex"><meta http-equiv="refresh" content="0; url=made.html#video"></head><body><a href="made.html#video">AI로 만든 것으로 이동</a></body></html>')

# ---- 기사 ----
groups = {}
for n in news:
    groups.setdefault(n["at"][:10], []).append(n)
nb = []
for d in sorted(groups, reverse=True):
    li = "".join(f'<li class="nw" data-k="{e(n.get("g",""))}" data-f=""><time>{e(n["at"][11:16])}</time><a href="{e(n["u"])}" target="_blank" rel="noopener">{e(n["t"])}</a><span>{e(n.get("src",""))}{" · 해외" if n.get("g")=="해외" else ""}</span></li>' for n in groups[d])
    nb.append(f'<section class="day"><h2>{e(fmt_d(d))}</h2><ul>{li}</ul></section>')
ncount = {g: sum(1 for n in news if n.get("g") == g) for g in ("국내", "해외")}
nsub = f'<button class="on" data-v="">전체<b>{len(news)}</b></button>' + "".join(f'<button data-v="{g}">{g}<b>{ncount[g]}</b></button>' for g in ("국내", "해외") if ncount[g])
news_css = '''
.day{display:grid;grid-template-columns:120px minmax(0,1fr);gap:20px;border-top:2px solid var(--ink);padding-top:14px;margin-top:26px}
.day h2{margin:0;font-size:1.05rem}.day ul{list-style:none;margin:0;padding:0}
.nw{display:grid;grid-template-columns:52px minmax(0,1fr) auto;gap:14px;align-items:baseline;padding:11px 0;border-bottom:1px solid var(--line-2)}
.nw time{font-family:var(--fn);color:var(--ink-3);font-size:.85rem}.nw a{text-decoration:none;font-weight:500}.nw a:hover{text-decoration:underline;text-underline-offset:3px}
.nw span{color:var(--ink-3);font-size:.82rem;white-space:nowrap}
@media (max-width:820px){.day{grid-template-columns:1fr;gap:4px}.nw{grid-template-columns:44px minmax(0,1fr)}.nw span{grid-column:2;white-space:normal}}
'''
news_body = f'''<main><div class="wrap">
  <div class="ph"><h1>오늘의 AI 기사</h1><p>생성형 AI, AI 서비스 출시, AI 스타트업 투자, AI 에이전트 소식을 국내외 언론에서 모았습니다. 하루 두 번 새로 모으고, 최근 1주일치를 보여 드립니다.</p></div>
  <div class="sub" role="tablist" aria-label="구분">{nsub}</div>
  <div class="tool"><span id="count"></span><span>제목을 누르면 언론사 원문으로 이동합니다</span></div>
  {"".join(nb)}
  <p class="empty" id="empty" hidden>아직 모은 기사가 없습니다.</p><div class="more"><button id="more" hidden>더 보기</button></div>
</div></main>'''
page("news.html", "오늘의 AI 기사 - 생성형 AI·AI 스타트업·AI 서비스 뉴스 모음 | AI로 무엇을 만들었을까",
     "생성형 AI, AI 서비스 출시, AI 스타트업 투자, AI 에이전트 관련 국내외 기사를 하루 두 번 모아 날짜별로 정리했습니다.",
     news_body, news_css, 'listCtl(".nw",{step:60,groups:".day"});', {"@context": "https://schema.org", "@type": "CollectionPage", "url": URL + "news.html", "name": "오늘의 AI 기사", "inLanguage": "ko-KR"})

# ---- 공모전 ----
def dday(dl):
    if not dl: return "상시", 999
    n = (datetime.date.fromisoformat(dl) - TODAY).days
    return ("오늘 마감" if n == 0 else f"D-{n}"), n
crow = []
for c in CT:
    dt, n = dday(c.get("dl"))
    k = "마감 임박" if n <= 7 else "접수 중"
    crow.append(f'<tr class="ct" data-k="{k}" data-f=""><td class="dd{" soon" if n <= 7 else ""}">{e(dt)}</td>'
                f'<td><a href="{e(c["u"])}" target="_blank" rel="noopener">{e(c["t"])}</a><small>{e(c.get("fd",""))}</small></td>'
                f'<td>{e(c.get("org",""))}</td><td class="dl">{e(c.get("dl","") .replace("-", ". ") if c.get("dl") else "-")}</td></tr>')
soon = sum(1 for c in CT if dday(c.get("dl"))[1] <= 7)
csub = f'<button class="on" data-v="">접수 중 전체<b>{len(CT)}</b></button><button data-v="마감 임박">마감 7일 이내<b>{soon}</b></button>'
ct_css = '''
table{width:100%;border-collapse:collapse;border-top:2px solid var(--ink);background:transparent}
th{text-align:left;font-size:.82rem;color:var(--ink-3);font-weight:500;padding:10px 8px;border-bottom:1px solid var(--line)}
td{padding:14px 8px;border-bottom:1px solid var(--line);vertical-align:top;font-size:.93rem}
td a{font-weight:700;text-decoration:none}td a:hover{text-decoration:underline;text-underline-offset:3px}
td small{display:block;color:var(--ink-3);font-size:.8rem;margin-top:3px}
.dd{font-family:var(--fn);font-weight:700;white-space:nowrap;width:86px}.dd.soon{color:var(--verm)}
.dl{white-space:nowrap;color:var(--ink-2);font-family:var(--fn)}
@media (max-width:820px){thead{display:none}tr.ct{display:grid;grid-template-columns:70px minmax(0,1fr);border-bottom:1px solid var(--line);padding:10px 0}td{border:0;padding:2px 4px}td:nth-child(3),td:nth-child(4){grid-column:2;font-size:.82rem;color:var(--ink-3)}}
'''
ct_body = f'''<main><div class="wrap">
  <div class="ph"><h1>AI 활용 공모전</h1><p>지금 접수 중인 AI·인공지능·생성형 AI·해커톤 공모전을 마감이 가까운 순서로 모았습니다. 하루 두 번 새로 확인하고, 마감된 공모전은 자동으로 빠집니다.</p></div>
  <div class="sub" role="tablist" aria-label="구분">{csub}</div>
  <div class="tool"><span id="count"></span><span>지원 전 주최 측 공고를 꼭 확인해 주세요</span></div>
  <table><thead><tr><th>마감</th><th>공모전명</th><th>주최</th><th>마감일</th></tr></thead><tbody>
{chr(10).join(crow)}
  </tbody></table>
  <p class="empty" id="empty" hidden>지금 접수 중인 공모전이 없습니다.</p><div class="more"><button id="more" hidden>더 보기</button></div>
</div></main>'''
page("contest.html", "AI 공모전 모음 - 접수 중인 AI·생성형 AI·해커톤 공모전 | AI로 무엇을 만들었을까",
     "지금 접수 중인 AI 공모전, 생성형 AI 영상 공모전, AI 해커톤을 마감일 순으로 정리했습니다. 하루 두 번 새로 확인합니다.",
     ct_body, ct_css, 'listCtl(".ct",{step:50});', {"@context": "https://schema.org", "@type": "CollectionPage", "url": URL + "contest.html", "name": "AI 활용 공모전", "inLanguage": "ko-KR"})

# ---- 부가 파일 ----
json.dump(feed, open(os.path.join(OUT, "feed.json"), "w", encoding="utf8"), ensure_ascii=False, separators=(",", ":"))
lm = TODAY.isoformat()
open(os.path.join(OUT, "sitemap.xml"), "w", encoding="utf8").write('<?xml version="1.0" encoding="UTF-8"?>\n<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">\n' + "".join(
    f'<url><loc>{URL}{"" if f == "index.html" else f}</loc><lastmod>{lm}</lastmod><changefreq>daily</changefreq><priority>{"1.0" if f == "index.html" else "0.8"}</priority></url>\n' for f, _ in PAGES) + '</urlset>\n')
def rfc(it):
    try: dt = datetime.datetime.fromisoformat((it["at"] or it["d"] + "T00:00:00").replace("Z", "+00:00"))
    except Exception: dt = datetime.datetime.now(datetime.timezone.utc)
    if dt.tzinfo is None: dt = dt.replace(tzinfo=datetime.timezone.utc)
    return format_datetime(dt)
rss_items = "".join(
    f'<item><title>[{e(it["ty"])}] {e(it["t"])}</title><link>{URL}#sig-{e(it["id"])}</link><guid isPermaLink="false">{e(it["id"])}</guid><category>{e(it["f"])}</category><pubDate>{rfc(it)}</pubDate><description>{e(it["s"])} 원문: {e(it["u"])}</description></item>'
    for it in live[:60])
open(os.path.join(OUT, "rss.xml"), "w", encoding="utf8").write(
    f'<?xml version="1.0" encoding="UTF-8"?>\n<rss version="2.0" xmlns:atom="http://www.w3.org/2005/Atom"><channel><title>AI로 무엇을 만들었을까</title><link>{URL}</link><atom:link href="{URL}rss.xml" rel="self" type="application/rss+xml"/><description>매일 아침 모으는 AI 해커톤 수상작·GitHub 프로젝트·AI 사업 사례</description><language>ko</language><lastBuildDate>{format_datetime(datetime.datetime.now(datetime.timezone.utc))}</lastBuildDate>{rss_items}</channel></rss>\n')
print(f"built: cases {len(items)} (live {len(live)}), made {len(MADE)} (videos {len(V)}), news {len(news)}, contests {len(CT)}")
