#!/usr/bin/env python3
"""AI 창의 사례 아카이브 공개판 빌드.
사용: python3 ai-creative-archive-src/build.py  (저장소 루트에서)
입력: ai-creative-archive-src/{page.html,cases.json,feed.json,verify.html(선택)}
출력: ai-creative-archive/{index.html,feed.json,sitemap.xml,rss.xml}
"""
import json,os,html,datetime
from email.utils import format_datetime
HERE=os.path.dirname(os.path.abspath(__file__))
OUT=os.path.join(os.path.dirname(HERE),"ai-creative-archive")
URL="https://leetaeyun27.github.io/ai-creative-archive/"
KIND={"github":"GitHub","hackathon":"해커톤","news":"사업·뉴스","insta":"인스타그램·숏폼"}
e=lambda x:html.escape(str(x or ""),quote=True)

page=open(os.path.join(HERE,"page.html"),encoding="utf8").read()
C=json.load(open(os.path.join(HERE,"cases.json"),encoding="utf8"))
D,METHODS=C["D"],C["METHODS"]
feed=[f for f in json.load(open(os.path.join(HERE,"feed.json"),encoding="utf8")) if f.get("t")]
# 중복 URL 제거, 최신순
seen=set();F=[]
for f in sorted(feed,key=lambda f:(f.get("d",""),f.get("at","")),reverse=True):
    if f.get("u") in seen: continue
    seen.add(f.get("u"));F.append(f)
F.sort(key=lambda f:(-int((f.get("d") or "0").replace("-","")), f.get("r",99)))

def md(d):
    try:
        y,m,dd=d.split("-");return f"{int(m)}월 {int(dd)}일"
    except Exception: return d or ""

# 1) 오늘의 신호 사전 렌더링 (JS가 곧바로 대체)
sig="".join(
  f'<li><a class="sig-row" href="{e(f.get("u"))}" target="_blank" rel="noopener noreferrer"><span class="sig-d">{e(md(f.get("d")))}</span><div><div class="sig-k">{e(KIND.get(f.get("k"),f.get("k")))} · {e(f.get("src"))}</div><div class="sig-t">{e(f["t"])}</div><p class="sig-s">{e(f.get("s"))}</p></div><span></span></a></li>'
  for f in F[:8])

# 2) 사례 전체 목록 (방법별)
parts=[]
for name,desc in METHODS:
    rows=[x for x in D if name in (x.get("m") or [])]
    if not rows: continue
    li="".join(f'<li><a href="{e(x.get("u"))}" target="_blank" rel="noopener noreferrer"><b>{e(x["n"])}</b></a> — {e(x.get("s"))}{(" · 성과: "+e(x.get("r"))) if x.get("r") else ""} <small>({e(x.get("src"))}, {e(x.get("d"))})</small></li>' for x in rows)
    parts.append(f'<h3>{e(name)} <small>({len(rows)}건)</small></h3><p>{e(desc)}</p><ol>{li}</ol>')
cases="\n".join(parts)

# 3) 신호 아카이브 (날짜별)
by={}
for f in F: by.setdefault(f.get("d",""),[]).append(f)
arch="\n".join(f'<h3>{e(d)} 신호 {len(v)}건</h3><ul>'+"".join(f'<li id="sig-{e(f.get("id") or "")}">[{e(KIND.get(f.get("k"),f.get("k")))}] <a href="{e(f.get("u"))}" target="_blank" rel="noopener noreferrer">{e(f["t"])}</a> — {e(f.get("s"))}</li>' for f in sorted(v,key=lambda f:f.get("r",99)))+'</ul>' for d,v in sorted(by.items(),reverse=True))

# 4) 구조화 데이터
latest=F[0]["d"] if F else datetime.date.today().isoformat()
ld={"@context":"https://schema.org","@graph":[
  {"@type":"WebSite","@id":URL+"#site","url":URL,"name":"AI 창의 사례 아카이브","inLanguage":"ko-KR"},
  {"@type":"CollectionPage","@id":URL+"#page","url":URL,"name":"AI 창의 사례 아카이브","isPartOf":{"@id":URL+"#site"},"inLanguage":"ko-KR","dateModified":latest,
   "description":"해커톤 수상작, AI 사업모델, 창의적 AI 활용 사례 128건과 매일 새로 모으는 AI 신호.",
   "mainEntity":{"@type":"ItemList","numberOfItems":len(D),"itemListElement":[{"@type":"ListItem","position":i+1,"name":x["n"],"url":x.get("u")} for i,x in enumerate(D)]}}]}
jsonld='<script type="application/ld+json">'+json.dumps(ld,ensure_ascii=False).replace("</","<\\/")+'</script>'

vf=os.path.join(HERE,"verify.html")
verify=open(vf,encoding="utf8").read().strip() if os.path.exists(vf) else ""

out=(page.replace("<!--SSR-SIG-->",sig).replace("<!--SSR-CASES-->",cases)
     .replace("<!--SSR-ARCH-->",arch).replace("<!--JSONLD-->",jsonld).replace("<!--VERIFY-->",verify))
os.makedirs(OUT,exist_ok=True)
open(os.path.join(OUT,"index.html"),"w",encoding="utf8").write(out)
json.dump(F,open(os.path.join(OUT,"feed.json"),"w",encoding="utf8"),ensure_ascii=False,separators=(",",":"))

open(os.path.join(OUT,"sitemap.xml"),"w",encoding="utf8").write(
 f'<?xml version="1.0" encoding="UTF-8"?>\n<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">\n<url><loc>{URL}</loc><lastmod>{latest}</lastmod><changefreq>daily</changefreq><priority>1.0</priority></url>\n</urlset>\n')

def rfc(f):
    try: dt=datetime.datetime.fromisoformat((f.get("at") or f["d"]+"T00:00:00").replace("Z","+00:00"))
    except Exception: dt=datetime.datetime.now(datetime.timezone.utc)
    if dt.tzinfo is None: dt=dt.replace(tzinfo=datetime.timezone.utc)
    return format_datetime(dt)
items="".join(f'<item><title>{e(f["t"])}</title><link>{URL}#sig-{e(f.get("id") or "")}</link><source url="{URL}rss.xml">AI 창의 사례 아카이브</source><guid isPermaLink="false">{e(f.get("id") or f.get("u"))}</guid><category>{e(KIND.get(f.get("k"),f.get("k")))}</category><pubDate>{rfc(f)}</pubDate><description>{e(f.get("s"))} 원문: {e(f.get("u"))}</description></item>' for f in F[:60])
open(os.path.join(OUT,"rss.xml"),"w",encoding="utf8").write(
 f'<?xml version="1.0" encoding="UTF-8"?>\n<rss version="2.0" xmlns:atom="http://www.w3.org/2005/Atom"><channel><title>AI 창의 사례 아카이브 — 오늘의 신호</title><link>{URL}</link><atom:link href="{URL}rss.xml" rel="self" type="application/rss+xml"/><description>매일 아침 모으는 AI 프로젝트·해커톤 수상작·AI 사업 소식</description><language>ko</language><lastBuildDate>{format_datetime(datetime.datetime.now(datetime.timezone.utc))}</lastBuildDate>{items}</channel></rss>\n')
print(f"built: cases {len(D)}, signals {len(F)}, latest {latest}")
