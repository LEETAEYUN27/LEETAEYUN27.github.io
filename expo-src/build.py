"""전시회 모아보기 - 페이지 생성기
raw/domestic.json + raw/overseas.json → expo/index.html, expo/data.json, expo/sitemap.xml, expo/rss.xml
"""
import datetime as dt, html, json, re
from pathlib import Path
from urllib.parse import quote

ROOT = Path(__file__).resolve().parent.parent
SRC = ROOT / "expo-src"
OUT = ROOT / "expo"
OUT.mkdir(exist_ok=True)
SITE = "https://leetaeyun27.github.io/expo/"
TITLE = "전시회 모아보기"
DESC = "국내·해외 전시회와 박람회 일정을 분야별로 한곳에서. 한국전시산업진흥회와 KOTRA 공개 자료를 매일 모아 정리합니다."
KST = dt.timezone(dt.timedelta(hours=9))
NOW = dt.datetime.now(KST)
TODAY = NOW.date()

CATS = ["농수축산·식음료", "에너지·환경", "섬유·의류·주얼리", "금속·기계·장비", "전기·전자·정보통신",
        "보건·의료·바이오", "건설·건축·인테리어", "운송·자동차·물류", "생활용품·선물", "뷰티·화장품",
        "창업·금융·서비스", "공공·국방·안전", "교육·출판", "임신·출산·육아", "웨딩", "문화·예술", "레저·관광·스포츠", "종합·기타"]

# 해외 전시회 이름 → 분야 (KOTRA 자료는 분야가 대부분 비어 있음)
KW = [
    (12, r"도서|출판|교육|에듀"),
    (13, r"육아|유아|베이비|아동|키즈|완구|장난감"),
    (9, r"뷰티|화장품|미용|코스메|헤어|네일|향수"),
    (11, r"방산|방위|군사|국방|보안장비|치안|경찰|소방|안전|재난|항공우주 ?방위"),
    (5, r"의료|제약|바이오|헬스|치과|병원|광학|안경|실험|분석|진단|재활|의약"),
    (1, r"에너지|환경|태양|신재생|풍력|수소|전력|석유|가스|오일|원자력|수처리|물산업|폐기물|재활용|배터리|이차전지|스마트그리드|탄소"),
    (0, r"농업|농기계|식품|음료|와인|주류|커피|차 |수산|축산|낚시|식음료|제과|베이커리|외식|호텔.?레스토랑|할랄|과일|유제품|육류|곡물|향신|비건|푸드|Food"),
    (2, r"섬유|의류|패션|신발|가죽|보석|주얼리|원단|란제리|니트|직물|봉제|가방|시계"),
    (7, r"자동차|조선|해양|선박|항공|물류|철도|오토바이|이륜|부품|운송|타이어|모빌리티|드론|트럭|버스|항만|마리타임|Maritime"),
    (6, r"건축|건설|인테리어|가구|조명|건자재|목재|타일|세라믹|창호|욕실|주택|부동산|HVAC|냉난방|공조"),
    (4, r"전자|\bIT\b|ICT|정보통신|통신|방송|반도체|소프트웨어|디지털|\bAI\b|인공지능|컴퓨터|모바일|스마트|가전|디스플레이|LED|보안|사이버|게임|로봇|전기|5G|클라우드|핀테크"),
    (3, r"기계|금속|공작|금형|자동화|산업|플라스틱|포장|용접|공구|파스너|화학|고무|펌프|밸브|제조|철강|주조|베어링|레이저|인쇄|하드웨어|소재|광업|광산|마이닝"),
    (8, r"생활|소비재|선물|주방|가정용품|문구|홈|리빙|생활용품|반려|펫|잡화|캔들|원예|정원"),
    (10, r"프랜차이즈|창업|금융|투자|스타트업|무역|수출|비즈니스|서비스|라이선싱|브랜드"),
    (14, r"웨딩|결혼|혼수"),
    (15, r"예술|아트|미술|공예|디자인|문화|음악|영화|콘텐츠|만화|애니"),
    (16, r"관광|여행|레저|스포츠|골프|캠핑|자전거|피트니스|아웃도어|마린|보트|요트|스키"),
]
KW = [(i, re.compile(p)) for i, p in KW]
AKEI_CAT = {f"{i+1:02d}": i for i in range(17)}

REGION = [
    ("서울", r"코엑스(?! ?마곡)|COEX(?! ?Magok)|세텍|SETEC|aT ?센터|aT Center|DDP|동대문|서울|마곡|여의도|잠실|그랜드|롯데호텔|신라호텔|aT"),
    ("경기", r"킨텍스|KINTEX|수원|SCC|일산|고양|성남|안산|부천|화성|용인|안양|평택|시흥|광명|하남|파주|경기"),
    ("인천", r"송도|컨벤시아|ConvensiA|인천"),
    ("부산", r"벡스코|BEXCO|부산"),
    ("대구", r"엑스코|EXCO|대구"),
    ("광주", r"김대중|KDJ|광주"),
    ("대전·세종·충청", r"대전|DCC|세종|청주|오스코|OSCO|천안|충남|충북|논산|아산|공주|당진|보령|오송|계룡"),
    ("경상", r"창원|CECO|경주|HICO|구미|포항|울산|UECO|김해|진주|경남|경북|안동|거제|통영|영주|상주"),
    ("전라", r"전주|군산|GSCO|여수|순천|목포|광양|전남|전북|나주|익산|해남"),
    ("강원", r"강원|춘천|원주|강릉|평창|속초|삼척|동해"),
    ("제주", r"제주|ICC ?JEJU|서귀포"),
]
REGION = [(n, re.compile(p, re.I)) for n, p in REGION]
WD = "월화수목금토일"


def esc(s):
    return html.escape(s or "", quote=True)


def norm_key(name, start):
    return re.sub(r"[\W_]+|제?\d+회|20\d\d", "", (name or "").lower()) + "|" + start


def classify_overseas(e):
    t = f"{e['name']} {e.get('name_en','')} {e.get('cat','')}"
    for i, rx in KW:
        if rx.search(t):
            return i
    return 17


def classify_domestic(e):
    m = re.match(r"(\d\d)", e.get("cat", ""))
    if m and m.group(1) in AKEI_CAT:
        return AKEI_CAT[m.group(1)]
    t = f"{e['name']} {e.get('name_en','')}"
    for i, rx in KW:
        if rx.search(t):
            return i
    return 17


def region_of(venue):
    for n, rx in REGION:
        if rx.search(venue or ""):
            return n
    return "기타 지역"


def clean_url(u):
    u = (u or "").strip()
    u = re.sub(r"[?&]utm_[^&]+", "", u).rstrip("?&")
    if u and not re.match(r"https?://", u):
        u = "http://" + u
    return u


def load(name):
    p = SRC / "raw" / f"{name}.json"
    return json.loads(p.read_text(encoding="utf-8")) if p.exists() else []


def build_events():
    events, keys = [], {}
    for e in load("domestic"):
        k = norm_key(e["name"], e["start"])
        if k in keys:  # 중복 등록: 홈페이지가 있는 쪽을 남김
            old = keys[k]
            if not old["url"] and e.get("url"):
                old["url"] = clean_url(e["url"])
            continue
        ev = {"k": k, "scope": "국내", "name": e["name"].strip(), "en": e.get("name_en", "").strip(),
              "s": e["start"], "e": e["end"], "approx": False, "venue": e.get("venue", "").strip(),
              "place": region_of(e.get("venue")), "org": e.get("org", ""), "cat": classify_domestic(e),
              "url": clean_url(e.get("url")), "detail": e.get("detail", ""), "src": "한국전시산업진흥회"}
        keys[k] = ev
        events.append(ev)
    for e in load("overseas"):
        k = norm_key(e["name"], e["start"])
        if k in keys:
            continue
        s, en = e["start"], e["end"]
        approx = s.endswith("-01") and en[:7] == s[:7] and en[-2:] in ("28", "29", "30", "31")
        q = f"{e.get('name_en') or e['name']} {s[:4]} official"
        ev = {"k": k, "scope": "해외", "name": re.sub(r"^20\d\d\s+", "", e["name"]), "en": e.get("name_en", ""),
              "s": s, "e": en, "approx": approx, "venue": e.get("venue", ""), "place": e.get("country") or "기타",
              "city": e.get("city", ""), "org": "", "cat": classify_overseas(e), "cycle": e.get("cycle", ""),
              "url": "https://www.google.com/search?q=" + quote(q), "detail": "", "src": "KOTRA"}
        keys[k] = ev
        events.append(ev)
    # 지난 전시 제외(종료일 기준)
    events = [ev for ev in events if ev["e"] >= str(TODAY)]
    events.sort(key=lambda x: (x["s"], x["scope"], x["name"]))
    # 처음 본 날짜 기록 → '새로 올라온 전시'
    seen_p = SRC / "raw" / "seen.json"
    seen = json.loads(seen_p.read_text(encoding="utf-8")) if seen_p.exists() else {}
    first_run = not seen
    for ev in events:
        if ev["k"] not in seen:
            seen[ev["k"]] = "0000-00-00" if first_run else str(TODAY)
        ev["added"] = seen[ev["k"]]
    seen_p.write_text(json.dumps(seen, ensure_ascii=False, indent=0, sort_keys=True), encoding="utf-8")
    return events


def fmt_range(ev):
    s = dt.date.fromisoformat(ev["s"]); e = dt.date.fromisoformat(ev["e"])
    if ev["approx"]:
        return f"{s.month}월 중", "날짜 미정"
    a = f"{s.month}. {s.day}.({WD[s.weekday()]})"
    if e == s:
        return a, ""
    b = f"{e.day}.({WD[e.weekday()]})" if e.month == s.month else f"{e.month}. {e.day}.({WD[e.weekday()]})"
    return a, b


def row_html(ev, i):
    a, b = fmt_range(ev)
    new = ev["added"] >= str(TODAY - dt.timedelta(days=7))
    where = ev["venue"] if ev["scope"] == "국내" else " · ".join(x for x in [ev["place"], ev.get("city"), ev["venue"]] if x)
    link = ev["url"] or ev["detail"]
    meta = [esc(where), esc(CATS[ev["cat"]])]
    if ev["org"]:
        meta.append("주최 " + esc(ev["org"]))
    if ev.get("cycle"):
        meta.append(esc(ev["cycle"]) + " 개최")
    link_label = "공식 홈페이지" if ev["scope"] == "국내" and ev["url"] else ("상세 정보" if ev["scope"] == "국내" else "공식 홈페이지 찾기")
    date_html = f'<span class="d1">{a}</span>' + (f'<span class="d2">- {b}</span>' if b and not ev["approx"] else (f'<span class="d2 dim">{b}</span>' if b else ""))
    return (f'<li class="ev" data-i="{i}" data-scope="{ev["scope"]}" data-cat="{ev["cat"]}" data-place="{esc(ev["place"])}" '
            f'data-s="{ev["s"]}" data-e="{ev["e"]}" data-new="{1 if new else 0}">'
            f'<div class="date">{date_html}</div>'
            f'<div class="body"><h3><a href="{esc(link)}" target="_blank" rel="noopener">{esc(ev["name"])}</a>'
            + ('<em class="new">새로 등록</em>' if new else "") + "</h3>"
            + (f'<p class="en">{esc(ev["en"])}</p>' if ev["en"] and ev["en"] != ev["name"] else "")
            + f'<p class="meta">{" <span>|</span> ".join(meta)}</p></div>'
            f'<div class="act"><a href="{esc(link)}" target="_blank" rel="noopener">{link_label}</a>'
            f'<button type="button" class="ics" data-i="{i}">내 일정에 추가</button></div></li>')


def build():
    events = build_events()
    dom = [e for e in events if e["scope"] == "국내"]
    ovs = [e for e in events if e["scope"] == "해외"]
    rows, cur = [], None
    for i, ev in enumerate(events):
        ym = ev["s"][:7]
        if ym != cur:
            if cur:
                rows.append("</ol></section>")
            y, m = ym.split("-")
            rows.append(f'<section class="month" data-ym="{ym}"><h2>{int(y)}년 {int(m)}월</h2><ol>')
            cur = ym
        rows.append(row_html(ev, i))
    if cur:
        rows.append("</ol></section>")
    places_dom = sorted({e["place"] for e in dom}, key=lambda p: [n for n, _ in REGION].index(p) if p in [n for n, _ in REGION] else 99)
    from collections import Counter
    pc = Counter(e["place"] for e in ovs)
    places_ovs = [p for p, _ in pc.most_common()]
    slim = [{"n": e["name"], "s": e["s"], "e": e["e"], "v": (e["venue"] if e["scope"] == "국내" else ", ".join(x for x in [e["venue"], e.get("city"), e["place"]] if x)),
             "u": e["url"] or e["detail"], "a": e["approx"]} for e in events]
    tpl = (SRC / "template.html").read_text(encoding="utf-8")
    ld = {"@context": "https://schema.org", "@type": "ItemList", "name": TITLE,
          "itemListElement": [{"@type": "ListItem", "position": i + 1, "item": {
              "@type": "ExhibitionEvent", "name": e["name"], "startDate": e["s"], "endDate": e["e"],
              "eventAttendanceMode": "https://schema.org/OfflineEventAttendanceMode",
              "location": {"@type": "Place", "name": e["venue"] or e["place"], "address": e["place"] if e["scope"] == "해외" else e["venue"]},
              **({"url": e["url"]} if e["scope"] == "국내" and e["url"] else {})}} for i, e in enumerate(dom[:200])]}
    rep = {
        "{{TITLE}}": TITLE, "{{DESC}}": DESC, "{{SITE}}": SITE,
        "{{UPDATED}}": f"{NOW.year}. {NOW.month}. {NOW.day}.",
        "{{UPDATED_ISO}}": NOW.isoformat(timespec="minutes"),
        "{{N_ALL}}": f"{len(events):,}", "{{N_DOM}}": f"{len(dom):,}", "{{N_OVS}}": f"{len(ovs):,}",
        "{{N_NEW}}": str(sum(1 for e in events if e["added"] >= str(TODAY - dt.timedelta(days=7)))),
        "{{CAT_OPTS}}": "".join(f'<option value="{i}">{c}</option>' for i, c in enumerate(CATS)),
        "{{PLACE_DOM}}": "".join(f'<option value="{esc(p)}">{esc(p)}</option>' for p in places_dom),
        "{{PLACE_OVS}}": "".join(f'<option value="{esc(p)}">{esc(p)} ({pc[p]})</option>' for p in places_ovs),
        "{{ROWS}}": "\n".join(rows),
        "{{DATA}}": json.dumps(slim, ensure_ascii=False, separators=(",", ":")),
        "{{LDJSON}}": json.dumps(ld, ensure_ascii=False, separators=(",", ":")),
    }
    page = tpl
    for k, v in rep.items():
        page = page.replace(k, v)
    page = page.replace("—", "-").replace("–", "-")
    (OUT / "index.html").write_text(page, encoding="utf-8")
    (OUT / "data.json").write_text(json.dumps(events, ensure_ascii=False, separators=(",", ":")), encoding="utf-8")
    (OUT / "sitemap.xml").write_text(
        f'<?xml version="1.0" encoding="UTF-8"?>\n<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">'
        f'<url><loc>{SITE}</loc><lastmod>{TODAY}</lastmod><changefreq>daily</changefreq></url></urlset>\n', encoding="utf-8")
    new = sorted([e for e in events if e["added"] != "0000-00-00"], key=lambda e: e["added"], reverse=True)[:60]
    items = "".join(
        f"<item><title>{esc(e['name'])} ({e['s']})</title><link>{SITE}#{quote(e['k'])}</link><guid isPermaLink=\"false\">{esc(e['k'])}</guid>"
        f"<description>{esc(e['scope'] + ' · ' + (e['venue'] or e['place']) + ' · ' + CATS[e['cat']])}</description>"
        f"<pubDate>{dt.datetime.fromisoformat(e['added']).strftime('%a, %d %b %Y 07:00:00 +0900')}</pubDate></item>" for e in new)
    (OUT / "rss.xml").write_text(
        f'<?xml version="1.0" encoding="UTF-8"?><rss version="2.0"><channel><title>{TITLE} - 새로 등록된 전시</title>'
        f"<link>{SITE}</link><description>{esc(DESC)}</description>{items}</channel></rss>\n", encoding="utf-8")
    print(f"전체 {len(events)} (국내 {len(dom)}, 해외 {len(ovs)})")
    from collections import Counter as C
    print("분야:", C(CATS[e['cat']] for e in ovs).most_common())


if __name__ == "__main__":
    build()
