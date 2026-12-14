#!/usr/bin/env python3
"""AI로 무엇을 만들었을까 (AI 창의 사례 아카이브) 공개판 빌드.
사용: 저장소 루트에서  python3 ai-creative-archive-src/build.py
입력: ai-creative-archive-src/{cases.json, feed.json, verify.html(선택)}
출력: ai-creative-archive/{index.html, feed.json, sitemap.xml, rss.xml}
"""
import json, os, html, datetime, re
from email.utils import format_datetime
HERE = os.path.dirname(os.path.abspath(__file__))
OUT = os.path.join(os.path.dirname(HERE), "ai-creative-archive")
URL = "https://leetaeyun27.github.io/ai-creative-archive/"
e = lambda x: html.escape(str(x or "").replace(" — ", " - ").replace("—", "-"), quote=True)
KST = datetime.timezone(datetime.timedelta(hours=9))
TODAY = datetime.datetime.now(KST).date()

C = json.load(open(os.path.join(HERE, "cases.json"), encoding="utf8"))
feed = [f for f in json.load(open(os.path.join(HERE, "feed.json"), encoding="utf8")) if f.get("t")]

TYPES = ["해커톤", "수상작", "GitHub", "AI 사업", "개발·연구", "창작"]
TYPE_CLS = {"해커톤": "t-hack", "수상작": "t-award", "GitHub": "t-gh", "AI 사업": "t-biz", "개발·연구": "t-dev", "창작": "t-cre"}

def is_hack(*xs):
    return any(re.search(r"해커톤|hackathon|해카톤|랄프톤", str(x or ""), re.I) for x in xs)

FIELD_KW = [("게임·시뮬레이션", r"게임|game|시뮬레이|3D 세계|플레이"), ("미디어·콘텐츠", r"영상|영화|음악|작곡|노래|애니메이션|뮤직|콘텐츠|이미지|그림|웹툰|유튜브|video|music"),
    ("교육", r"교육|학습|교과서|학생|강의"), ("헬스케어·바이오", r"의료|병원|헬스|바이오|신약|건강|환자"), ("농업·식품", r"농업|농장|식품|작물|음식|급식|빵"),
    ("제조·하드웨어", r"로봇|드론|하드웨어|제조|공장|센서|기기"), ("금융·커머스", r"금융|투자|쇼핑|커머스|결제|주식"), ("마케팅·광고", r"마케팅|광고|브랜드"),
    ("법률·공공", r"공공|정부|법률|재난|안전|복지|실종|검열"), ("에너지·기후", r"에너지|기후|탄소|전력"), ("과학·소재", r"연구|과학|소재|논문|수학"),
    ("경영·창업", r"창업|소상공인|1인|매출|사업"), ("소프트웨어·앱", r"앱|에이전트|코드|코딩|개발|운영체제|agent")]
def guess_field(t, s):
    txt = f"{t} {s}"
    for name, pat in FIELD_KW:
        if re.search(pat, txt, re.I): return name
    return "기타"

items, seen = [], set()
for f in feed:
    u = f.get("u")
    if u in seen: continue
    seen.add(u)
    k = f.get("k")
    if k == "github": ty = "GitHub"
    elif k == "hackathon": ty = "해커톤" if is_hack(f.get("t"), f.get("s")) else "수상작"
    elif k == "news": ty = "AI 사업"
    else: ty = "창작"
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
    if len(d) == 7: d += "-00"
    return d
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
new_n = sum(1 for it in items if it["live"] and it["d"] == latest)

cards = []
for it in items:
    cards.append(
        f'<article class="card" id="sig-{e(it["id"])}" data-ty="{e(it["ty"])}" data-f="{e(it["f"])}">'
        f'<div class="meta"><span class="ty {TYPE_CLS[it["ty"]]}">{e(it["ty"])}</span><span class="fd">{e(it["f"])}</span>'
        f'{"<span class=new>NEW</span>" if is_new(it) else ""}<time datetime="{e(it["d"])}">{e(fmt_d(it["d"]))}</time></div>'
        f'<h3><a href="{e(it["u"])}" target="_blank" rel="noopener">{e(it["t"])}</a></h3>'
        f'<p>{e(it["s"])}</p>'
        f'{("<p class=res><b>성과</b> " + e(it["r"]) + "</p>") if it["r"] else ""}'
        f'<div class="src"><span>{e(it["src"])}</span><a href="{e(it["u"])}" target="_blank" rel="noopener" aria-label="원문 보기">원문 →</a></div>'
        f'</article>')

chips_t = '<a href="#list" class="on" data-v="">전체</a>' + "".join(
    f'<a href="#list" data-v="{e(t)}">{e(t)}</a>' for t in TYPES if tcount[t])
chips_f = '<option value="">분야 전체</option>' + "".join(
    f'<option value="{e(f)}">{e(f)} ({fields[f]})</option>' for f in FIELD_ORDER)

TITLE = "AI로 무엇을 만들었을까 - 해커톤 수상작·GitHub AI 프로젝트·AI 창업 사례 모음"
DESC = f"AI 해커톤 수상작, GitHub에서 뜨는 AI 프로젝트, AI로 만든 사업과 서비스 사례 {len(items)}건을 해커톤·수상작·GitHub·분야별로 정리했습니다. 매일 아침 새 사례를 추가합니다."
ld = {"@context": "https://schema.org", "@graph": [
    {"@type": "WebSite", "@id": URL + "#site", "url": URL, "name": "AI로 무엇을 만들었을까", "alternateName": "AI 창의 사례 아카이브", "inLanguage": "ko-KR"},
    {"@type": "CollectionPage", "url": URL, "name": TITLE, "isPartOf": {"@id": URL + "#site"}, "inLanguage": "ko-KR", "dateModified": latest, "description": DESC,
     "mainEntity": {"@type": "ItemList", "numberOfItems": len(items), "itemListElement": [{"@type": "ListItem", "position": i + 1, "name": it["t"], "url": it["u"]} for i, it in enumerate(items[:200])]}}]}
jsonld = json.dumps(ld, ensure_ascii=False).replace("</", "<\\/")
vf = os.path.join(HERE, "verify.html")
verify = open(vf, encoding="utf8").read().strip() if os.path.exists(vf) else ""

PAGE = f'''<!DOCTYPE html>
<html lang="ko" data-theme="light">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1, viewport-fit=cover">
<title>{e(TITLE)}</title>
<meta name="description" content="{e(DESC)}">
<meta name="keywords" content="AI로 무엇을 만들었을까, AI 활용 사례, AI 해커톤 수상작, GitHub AI 프로젝트, AI 창업 사례, AI 사업, 생성형 AI 사례, 바이브 코딩">
<meta name="robots" content="index,follow,max-image-preview:large">
<link rel="canonical" href="{URL}">
<link rel="alternate" type="application/rss+xml" title="AI로 무엇을 만들었을까" href="{URL}rss.xml">
<meta property="og:type" content="website"><meta property="og:site_name" content="AI로 무엇을 만들었을까"><meta property="og:locale" content="ko_KR">
<meta property="og:title" content="{e(TITLE)}"><meta property="og:description" content="{e(DESC)}"><meta property="og:url" content="{URL}">
<meta property="og:image" content="{URL}thumb.jpg"><meta property="og:image:width" content="1200"><meta property="og:image:height" content="630">
<meta name="twitter:card" content="summary_large_image"><meta name="twitter:title" content="{e(TITLE)}"><meta name="twitter:description" content="{e(DESC)}"><meta name="twitter:image" content="{URL}thumb.jpg">
<meta name="theme-color" content="#1d3f93">
<link rel="icon" href="data:image/svg+xml,%3Csvg xmlns=%22http://www.w3.org/2000/svg%22 viewBox=%220 0 32 32%22%3E%3Ccircle cx=%2216%22 cy=%2216%22 r=%2215%22 fill=%22%231d3f93%22/%3E%3Ccircle cx=%2221%22 cy=%2211%22 r=%225%22 fill=%22%23e5432a%22/%3E%3C/svg%3E">
{verify}
<script type="application/ld+json">{jsonld}</script>
<link rel="preconnect" href="https://fonts.googleapis.com"><link rel="preconnect" href="https://fonts.gstatic.com" crossorigin>
<link href="https://fonts.googleapis.com/css2?family=Noto+Sans+KR:wght@400;500;700;900&family=Space+Grotesk:wght@500;700&display=swap" rel="stylesheet">
<style>
:root{{--ultra:#1d3f93;--ultra-3:#0e2358;--hi:#3d63c4;--verm:#e5432a;--paper:#f4f5f8;--card:#fff;--ink:#0d1433;--ink-2:#46507a;--ink-3:#7a83a6;--line:rgba(13,20,51,.1);--chip:#e8ebf3;
--f:"Noto Sans KR",system-ui,-apple-system,"Apple SD Gothic Neo","Malgun Gothic",sans-serif;--fn:"Space Grotesk","Noto Sans KR",sans-serif;--ease:cubic-bezier(.2,.7,.2,1)}}
[data-theme=dark]{{--paper:#0a1129;--card:#111a3a;--ink:#eef1fa;--ink-2:#b3bbd9;--ink-3:#8089ad;--line:rgba(238,241,250,.12);--chip:#18234a}}
*{{box-sizing:border-box}}html{{-webkit-text-size-adjust:100%}}
body{{margin:0;background:var(--paper);color:var(--ink);font-family:var(--f);line-height:1.6;word-break:keep-all;overflow-wrap:break-word;-webkit-font-smoothing:antialiased;transition:background .3s,color .3s}}
a{{color:inherit}}button{{font:inherit;color:inherit;cursor:pointer}}
.wrap{{max-width:1120px;margin:0 auto;padding:0 clamp(16px,4vw,32px)}}
:focus-visible{{outline:2px solid var(--verm);outline-offset:3px;border-radius:6px}}
.gnb{{position:sticky;top:0;z-index:20;background:var(--card);border-bottom:1px solid var(--line)}}
.gnb .wrap{{display:flex;align-items:center;gap:28px;height:64px}}
.logo{{font-weight:900;font-size:1.05rem;letter-spacing:-.01em;text-decoration:none;white-space:nowrap;display:flex;align-items:center;gap:8px}}
.logo i{{width:12px;height:12px;border-radius:50%;background:var(--verm);box-shadow:0 0 0 4px color-mix(in srgb,var(--verm) 20%,transparent)}}
.menu{{display:flex;gap:4px;height:100%;overflow-x:auto;scrollbar-width:none}}.menu::-webkit-scrollbar{{display:none}}
.menu a{{position:relative;display:flex;align-items:center;padding:0 12px;height:100%;text-decoration:none;color:var(--ink-2);font-weight:500;font-size:.95rem;white-space:nowrap}}
.menu a:hover{{color:var(--ink)}}
.menu a.on{{color:var(--ink);font-weight:700}}.menu a.on::after{{content:"";position:absolute;left:12px;right:12px;bottom:-1px;height:3px;background:var(--verm)}}
.util{{margin-left:auto;display:flex;align-items:center;gap:10px}}
.search{{display:flex;align-items:center;gap:6px;border:1px solid var(--line);border-radius:8px;padding:0 10px;height:36px;background:var(--paper)}}
.search input{{border:0;background:transparent;color:inherit;font:inherit;font-size:.9rem;outline:none;width:180px}}
.theme{{width:36px;height:36px;border-radius:8px;border:1px solid var(--line);background:transparent;display:grid;place-items:center}}
.hero{{position:relative;color:#fff;background:var(--ultra-3);overflow:hidden;isolation:isolate}}
.hero video,.hero img.bg{{position:absolute;inset:0;width:100%;height:100%;object-fit:cover;z-index:-2;opacity:.55}}
.hero::after{{content:"";position:absolute;inset:0;z-index:-1;background:linear-gradient(90deg,rgba(14,35,88,.92),rgba(14,35,88,.4))}}
.hero .wrap{{padding-top:clamp(40px,7vw,80px);padding-bottom:clamp(36px,6vw,64px)}}
h1{{margin:0;font-size:clamp(2rem,5vw,3.4rem);font-weight:900;line-height:1.2;letter-spacing:-.02em}}
h1 em{{font-style:normal;color:#ff7a5c}}
.lead{{margin:14px 0 0;max-width:600px;color:rgba(255,255,255,.85);font-size:clamp(1rem,2vw,1.08rem)}}
.stats{{display:flex;flex-wrap:wrap;gap:22px;margin-top:22px;font-size:.92rem;color:rgba(255,255,255,.8)}}
.stats b{{font-family:var(--fn);color:#fff;font-size:1.15rem;margin-left:4px}}
#list{{scroll-margin-top:90px}}.tool{{display:flex;align-items:center;justify-content:space-between;gap:12px;margin-bottom:16px}}
.tool select{{font:inherit;font-size:.9rem;color:inherit;background:var(--card);border:1px solid var(--line);border-radius:8px;padding:7px 10px}}
@media (max-width:820px){{.gnb .wrap{{flex-wrap:wrap;height:auto;gap:0;padding-top:8px}}.logo{{flex:1;min-width:0;height:44px;font-size:.98rem}}.util{{order:2;margin-left:8px;gap:6px}}.search input{{width:84px}}.menu{{order:3;width:calc(100% + 24px);height:46px;border-top:1px solid var(--line);margin:4px -12px 0}}#list{{scroll-margin-top:120px}}}}
.dot{{width:8px;height:8px;border-radius:50%;display:inline-block;background:currentColor}}
.t-hack{{color:#e5432a}}.t-award{{color:#c58a00}}.t-gh{{color:#3d63c4}}.t-biz{{color:#14876a}}.t-dev{{color:#7a52c7}}.t-cre{{color:#d24f8c}}
[data-theme=dark] .t-gh{{color:#7f9cf0}}[data-theme=dark] .t-award{{color:#f0b429}}
main .wrap{{scroll-margin-top:80px;padding-top:26px;padding-bottom:60px}}
.count{{color:var(--ink-3);font-size:.9rem}}
.grid{{display:grid;grid-template-columns:repeat(auto-fill,minmax(min(100%,330px),1fr));gap:14px}}
.card{{background:var(--card);border:1px solid var(--line);border-radius:16px;padding:18px 18px 14px;display:flex;flex-direction:column;gap:8px;transition:transform .25s var(--ease),box-shadow .25s;animation:in .5s var(--ease) both}}
.card:hover{{transform:translateY(-3px);box-shadow:0 18px 40px -24px rgba(14,35,88,.5)}}
@keyframes in{{from{{opacity:0;transform:translateY(8px)}}}}
.card[hidden]{{display:none}}
.meta{{display:flex;flex-wrap:wrap;align-items:center;gap:6px;font-size:.78rem}}
.ty{{font-weight:700;border:1px solid currentColor;border-radius:6px;padding:1px 7px}}
.fd{{color:var(--ink-2);background:var(--chip);border-radius:6px;padding:2px 7px}}
.new{{background:var(--verm);color:#fff;border-radius:6px;padding:1px 6px;font-family:var(--fn);font-weight:700;font-size:.7rem}}
.meta time{{margin-left:auto;color:var(--ink-3);font-family:var(--fn)}}
.card h3{{margin:2px 0 0;font-size:1.05rem;line-height:1.4;text-wrap:balance}}
.card h3 a{{text-decoration:none}}.card h3 a:hover{{text-decoration:underline;text-underline-offset:3px}}
.card p{{margin:0;color:var(--ink-2);font-size:.92rem;text-wrap:pretty}}
.card .res{{font-size:.86rem}}.card .res b{{color:var(--verm);margin-right:4px}}
.src{{margin-top:auto;padding-top:8px;border-top:1px dashed var(--line);display:flex;justify-content:space-between;gap:10px;font-size:.8rem;color:var(--ink-3)}}
.src a{{color:var(--ultra);font-weight:700;text-decoration:none;flex:none}}[data-theme=dark] .src a{{color:#9db3f5}}
.more{{display:flex;justify-content:center;margin-top:24px}}
.more button{{border:1px solid var(--line);background:var(--card);border-radius:999px;padding:10px 26px;font-weight:700}}
.empty{{padding:40px 0;text-align:center;color:var(--ink-3)}}
footer{{border-top:1px solid var(--line);color:var(--ink-3);font-size:.84rem}}footer .wrap{{padding-top:24px;padding-bottom:40px}}footer ul{{margin:0;padding-left:1.1em}}
@media (prefers-reduced-motion:reduce){{.card{{animation:none}}.hero video{{display:none}}}}
</style>
</head>
<body>
<header class="gnb">
  <div class="wrap">
    <a class="logo" href="./"><i></i>AI로 무엇을 만들었을까</a>
    <nav class="menu" aria-label="유형">{chips_t}</nav>
    <div class="util">
      <label class="search"><svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" aria-hidden="true"><circle cx="11" cy="11" r="7"/><path d="m20 20-3.5-3.5"/></svg><input id="q" type="search" placeholder="검색" aria-label="검색"></label>
      <button class="theme" id="theme" aria-label="밝기 전환"><svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><path d="M21 12.8A9 9 0 1 1 11.2 3a7 7 0 0 0 9.8 9.8z"/></svg></button>
    </div>
  </div>
</header>
<section class="hero">
  <img class="bg" src="img/hero.webp" alt="" aria-hidden="true">
  <video autoplay muted loop playsinline preload="metadata" poster="img/hero.webp" aria-hidden="true"><source src="video/hero.mp4" type="video/mp4"></video>
  <div class="wrap">
    <h1>AI로 <em>무엇을</em> 만들었을까</h1>
    <p class="lead">해커톤 수상작, GitHub에서 뜨는 AI 프로젝트, AI로 만든 사업까지. 매일 아침 새 사례를 모아 짧게 정리합니다.</p>
    <div class="stats"><span>전체<b>{len(items)}</b>건</span><span>최근 추가<b>{new_n}</b>건</span><span>업데이트<b>{e(fmt_d(latest))}</b></span></div>
  </div>
</section>
<main>
  <div class="wrap">
    <div class="tool" id="list"><div class="count" id="count"></div><select id="field" aria-label="분야">{chips_f}</select></div>
    <div class="grid" id="grid">
{chr(10).join(cards)}
    </div>
    <p class="empty" id="empty" hidden>조건에 맞는 사례가 없습니다.</p>
    <div class="more"><button id="more" hidden>더 보기</button></div>
  </div>
</main>
<footer><div class="wrap"><ul>
<li>매일 아침 7시 40분(한국 시간)에 GitHub, 국내외 해커톤·공모전, AI 창업·사업 기사에서 새 사례를 모아 추가합니다.</li>
<li>모든 사례는 원문 링크가 있는 공개 자료이며, 요약은 원문 수치를 그대로 옮겼습니다. 날짜는 보도·발표 시점입니다.</li>
<li><a href="rss.xml">RSS로 받아 보기</a></li>
</ul></div></footer>
<script>
const $=s=>document.querySelector(s),$$=s=>[...document.querySelectorAll(s)];
const root=document.documentElement;
try{{const t=localStorage.getItem("aica-theme");if(t)root.dataset.theme=t;else if(matchMedia("(prefers-color-scheme: dark)").matches)root.dataset.theme="dark"}}catch(e){{}}
$("#theme").onclick=()=>{{root.dataset.theme=root.dataset.theme==="dark"?"light":"dark";try{{localStorage.setItem("aica-theme",root.dataset.theme)}}catch(e){{}}}};
const S={{ty:"",f:"",q:"",lim:30}};const cards=$$(".card");
cards.forEach(c=>c._t=c.textContent.toLowerCase());
function render(){{const q=S.q.trim().toLowerCase();let n=0,shown=0;
  cards.forEach(c=>{{const ok=(!S.ty||c.dataset.ty===S.ty)&&(!S.f||c.dataset.f===S.f)&&(!q||c._t.includes(q));if(ok)n++;const vis=ok&&shown<S.lim;if(vis)shown++;c.hidden=!vis}});
  $("#count").textContent=`${{n}}건${{S.ty||S.f||q?" (필터 적용)":""}} · 최신순`;$("#empty").hidden=n>0;$("#more").hidden=shown>=n;}}
$$(".menu a").forEach(b=>b.onclick=ev=>{{ev.preventDefault();S.ty=b.dataset.v;S.lim=30;$$(".menu a").forEach(x=>x.classList.toggle("on",x===b));render();$("#list").scrollIntoView({{behavior:"smooth",block:"start"}})}});
$("#field").onchange=ev=>{{S.f=ev.target.value;S.lim=30;render()}};
let tm;$("#q").oninput=e=>{{clearTimeout(tm);tm=setTimeout(()=>{{S.q=e.target.value;S.lim=30;render()}},120)}};
$("#more").onclick=()=>{{S.lim+=30;render()}};
const h=location.hash.slice(1);if(h&&document.getElementById(h)){{S.lim=999}}
render();if(h&&document.getElementById(h))document.getElementById(h).scrollIntoView();
</script>
</body>
</html>
'''
os.makedirs(OUT, exist_ok=True)
PAGE = PAGE.replace(" — ", " - ").replace("—", "-")
open(os.path.join(OUT, "index.html"), "w", encoding="utf8").write(PAGE)
json.dump([f for f in feed], open(os.path.join(OUT, "feed.json"), "w", encoding="utf8"), ensure_ascii=False, separators=(",", ":"))
open(os.path.join(OUT, "sitemap.xml"), "w", encoding="utf8").write(
    f'<?xml version="1.0" encoding="UTF-8"?>\n<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">\n<url><loc>{URL}</loc><lastmod>{latest}</lastmod><changefreq>daily</changefreq><priority>1.0</priority></url>\n</urlset>\n')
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
print(f"built: items {len(items)} (live {len(live)}), latest {latest}, types {tcount}")
