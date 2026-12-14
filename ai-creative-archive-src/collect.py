#!/usr/bin/env python3
"""AI 아카이브 자동 수집기 (GitHub Actions에서 실행, 표준 라이브러리만 사용).
- AI 기사: Google 뉴스 RSS 검색
- AI 영상: YouTube 검색 결과 페이지(공개)에서 AI로 만든 영상 찾기 -> 사이트에서는 YouTube 공식 임베드로 재생
- AI 공모전: 위비티 공개 검색 목록
각 출처는 실패해도 직전 데이터를 그대로 둔다.
"""
import json, os, re, sys, time, html, datetime, urllib.request, urllib.parse
import xml.etree.ElementTree as ET
from email.utils import parsedate_to_datetime
HERE = os.path.dirname(os.path.abspath(__file__))
KST = datetime.timezone(datetime.timedelta(hours=9))
NOW = datetime.datetime.now(KST)
TODAY = NOW.date()
UA = "Mozilla/5.0 (Macintosh; Intel Mac OS X 14_0) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0 Safari/537.36"

BOT_UA = "ai-archive-bot/1.0 (+https://leetaeyun27.github.io/ai-creative-archive/)"
def get(url, lang="ko-KR,ko;q=0.9,en;q=0.6", ua=None):
    req = urllib.request.Request(url, headers={"User-Agent": ua or UA, "Accept-Language": lang, "Cookie": "CONSENT=YES+cb; SOCS=CAI"})
    with urllib.request.urlopen(req, timeout=30) as r:
        return r.read().decode("utf-8", "replace")

def load(name, default):
    p = os.path.join(HERE, name)
    try: return json.load(open(p, encoding="utf8"))
    except Exception: return default
def save(name, data):
    json.dump(data, open(os.path.join(HERE, name), "w", encoding="utf8"), ensure_ascii=False, indent=0)

def norm(t): return re.sub(r"[\W_]+", "", (t or "").lower())[:40]

# ---------------- AI 기사 ----------------
NEWS_Q = [  # (검색어, 구분, 언어)
    ("생성형 AI", "국내", "ko"), ("AI 서비스 출시", "국내", "ko"), ("AI 스타트업 투자", "국내", "ko"),
    ("AI 에이전트", "국내", "ko"), ("인공지능 활용 사례", "국내", "ko"), ("AI 반도체", "국내", "ko"),
    ("generative AI launch", "해외", "en"), ("AI startup funding", "해외", "en"), ("OpenAI OR Anthropic OR Google Gemini", "해외", "en"),
]
def news():
    old = load("news.json", [])
    seen = {norm(n["t"]) for n in old}
    got = 0
    for q, grp, lang in NEWS_Q:
        hl, gl, ceid = ("ko", "KR", "KR:ko") if lang == "ko" else ("en-US", "US", "US:en")
        url = "https://news.google.com/rss/search?" + urllib.parse.urlencode({"q": q + " when:2d", "hl": hl, "gl": gl, "ceid": ceid})
        try:
            root = ET.fromstring(get(url))
        except Exception as ex:
            print("news fail", q, ex, file=sys.stderr); continue
        for it in root.iter("item"):
            title = (it.findtext("title") or "").strip()
            src = (it.findtext("source") or "").strip()
            if src and title.endswith(" - " + src): title = title[: -len(src) - 3].strip()
            if not title or norm(title) in seen: continue
            try: dt = parsedate_to_datetime(it.findtext("pubDate")).astimezone(KST)
            except Exception: dt = NOW
            if (NOW - dt).days > 3: continue
            seen.add(norm(title)); got += 1
            old.append({"t": title, "u": (it.findtext("link") or "").strip(), "src": src, "g": grp, "q": q, "at": dt.isoformat(timespec="minutes")})
        time.sleep(1)
    old = [n for n in old if (NOW - datetime.datetime.fromisoformat(n["at"])).days <= 7]
    old.sort(key=lambda n: n["at"], reverse=True)
    save("news.json", old[:300])
    print(f"news +{got}, total {len(old[:300])}")

# ---------------- AI 영상 ----------------
VID_Q = [  # (검색어, 분류)
    ("AI short film", "단편영화"), ("AI 단편영화", "단편영화"), ("AI film trailer", "단편영화"), ("AI 영화 예고편", "단편영화"),
    ("AI music video", "뮤직비디오"), ("AI 뮤직비디오", "뮤직비디오"),
    ("AI animated short film", "애니메이션"), ("AI 애니메이션 단편", "애니메이션"),
    ("AI commercial", "광고"), ("AI 광고 영상", "광고"),
    ("AI 숏드라마", "숏드라마"), ("AI short drama series", "숏드라마"),
]
# 작품이 아닌 것(강의·리뷰·도구 소개·뉴스·게임 캐릭터 Sora 등) 제외
BAD = re.compile(r"how to|tutorial|course|step by step|beginner|강의|강좌|만드는 법|만드는 방법|만들기|사용법|무료|free|공유|프롬프트|prompt|스킬|skill|workflow|워크플로|크레딧|credit|비용|is here|better than|\bvs\.?\b|tested|test|review|리뷰|news|뉴스|podcast|live|라이브|반응|reaction|explained|i built|i made \d|i uploaded|faceless|수익|부업|돈 버는|tips|팁|kingdom hearts|\bign\b|illegal|update|업데이트|출시|공개합니다|비교|tool|툴|generator|설정|guide|가이드|만드는법|make viral|deceiving|opens in|/ ?(SBS|KBS|MBC|YTN|JTBC|KNN|MBN|채널A|TV조선|연합뉴스)|리포트|놀랐|작업자|강사|수업|why |the truth", re.I)
WORK = re.compile(r"film|movie|trailer|short|MV|music video|뮤직비디오|단편|영화|예고편|애니|animation|animated|광고|commercial|\bad\b|드라마|drama|series|episode|에피소드|화\b", re.I)
AIW = re.compile(r"\bAI\b|인공지능|생성형|Sora|Veo|Kling|Runway|Midjourney|Higgsfield|Seedance|Hailuo|Luma|HappyWan|AI로|AI\s|AI\]|AI\||\[AI", re.I)
def good_video(t): return bool(AIW.search(t) and WORK.search(t) and not BAD.search(t))
def parse_views(s):
    s = (s or "").replace(",", "")
    m = re.search(r"([\d.]+)\s*(만|천|억|K|M|B)?", s)
    if not m: return 0
    n = float(m.group(1)); u = m.group(2)
    return int(n * {"천": 1e3, "만": 1e4, "억": 1e8, "K": 1e3, "M": 1e6, "B": 1e9}.get(u, 1))
def ago_days(s):
    s = s or ""
    m = re.search(r"(\d+)\s*(분|시간|일|주|개월|년|minute|hour|day|week|month|year)", s)
    if not m: return 999
    n = int(m.group(1)); u = m.group(2)
    return n * {"분": 0, "시간": 0, "일": 1, "주": 7, "개월": 30, "년": 365, "minute": 0, "hour": 0, "day": 1, "week": 7, "month": 30, "year": 365}[u]
def yt_search(q, sp):
    page = get("https://www.youtube.com/results?" + urllib.parse.urlencode({"search_query": q, "sp": sp}))
    m = re.search(r"var ytInitialData\s*=\s*(\{.*?\});\s*</script>", page, re.S)
    if not m: raise RuntimeError("no ytInitialData")
    data = json.loads(m.group(1)); out = []
    def walk(o):
        if isinstance(o, dict):
            v = o.get("videoRenderer")
            if v and v.get("videoId"):
                ow = (v.get("ownerText") or {}).get("runs") or [{}]
                out.append({"id": v["videoId"], "t": "".join(r.get("text", "") for r in (v.get("title") or {}).get("runs", [])),
                            "ch": ow[0].get("text", ""), "ago": (v.get("publishedTimeText") or {}).get("simpleText", ""),
                            "views": parse_views((v.get("viewCountText") or {}).get("simpleText", "")),
                            "len": (v.get("lengthText") or {}).get("simpleText", "")})
            for x in o.values(): walk(x)
        elif isinstance(o, list):
            for x in o: walk(x)
    walk(data); return out
def videos():
    old = {v["id"]: v for v in load("videos.json", [])}
    got = 0
    for q, cat in VID_Q:
        for sp in ("EgIIBA%3D%3D", "EgQIBBAB"):  # 이번 달 / 이번 달·동영상
            try: res = yt_search(q, urllib.parse.unquote(sp))
            except Exception as ex:
                print("video fail", q, ex, file=sys.stderr); continue
            for v in res:
                if not good_video(v["t"]) or ago_days(v["ago"]) > 31 or v["views"] < 5000: continue
                pub = (TODAY - datetime.timedelta(days=ago_days(v["ago"]))).isoformat()
                if v["id"] in old:
                    old[v["id"]].update(views=v["views"]); continue
                got += 1
                old[v["id"]] = {"id": v["id"], "t": v["t"], "ch": v["ch"], "views": v["views"], "len": v["len"], "c": cat, "pub": pub, "seen": TODAY.isoformat()}
            time.sleep(1.5)
    keep = [v for v in old.values() if good_video(v["t"]) and v.get("c") in {c for _, c in VID_Q} and (TODAY - datetime.date.fromisoformat(v.get("pub") or v["seen"])).days <= 75]
    keep.sort(key=lambda v: (v.get("pub", ""), v["views"]), reverse=True)
    save("videos.json", keep[:240])
    print(f"videos +{got}, total {len(keep[:240])}")

# ---------------- AI 공모전 ----------------
AI_T = re.compile(r"\bAI\b|A\.I|인공지능|생성형|GPT|LLM|챗봇|에이전트|머신러닝|딥러닝|데이터\s*(분석|활용)|AX\b|바이브\s*코딩|해커톤", re.I)
def contests():
    old = {c["u"]: c for c in load("contests.json", [])}
    got = 0; ok = False
    for sw in ():  # 위비티는 GitHub 서버 접속을 막아 두어 사용하지 않음(403)
        for gp in (1, 2, 3):
            url = "https://www.wevity.com/?" + urllib.parse.urlencode({"c": "find", "s": "1", "sw": sw, "gp": gp})
            try: page = get(url, ua=BOT_UA)
            except Exception as ex:
                print("contest fail", sw, gp, ex, file=sys.stderr); continue
            ok = True
            for li in re.findall(r"<li[^>]*>(.*?)</li>", page, re.S):
                a = re.search(r'<div class="tit">\s*<a href="([^"]+)">(.*?)</a>', li, re.S)
                if not a: continue
                title = html.unescape(re.sub(r"<[^>]+>", "", a.group(2))).strip()
                title = re.sub(r"\s+(SPECIAL|NEW|IDEA|HOT)$", "", re.sub(r"\s+", " ", title)).strip()
                if not AI_T.search(title): continue
                ix = re.search(r"ix=(\d+)", a.group(1))
                if not ix: continue
                u = f"https://www.wevity.com/?c=find&s=1&gbn=view&ix={ix.group(1)}"
                organ = html.unescape(re.sub(r"<[^>]+>", "", (re.search(r'<div class="organ">(.*?)</div>', li, re.S) or [None, ""])[1])).strip()
                field = html.unescape(re.sub(r"<[^>]+>", "", (re.search(r'<div class="sub-tit">(.*?)</div>', li, re.S) or [None, ""])[1])).replace("분야 :", "").strip()
                day = re.sub(r"<[^>]+>", " ", (re.search(r'<div class="day">(.*?)</div>', li, re.S) or [None, ""])[1])
                dm = re.search(r"D-(\d+)", day)
                if "마감" in day and not dm and "임박" not in day: continue
                dl = (TODAY + datetime.timedelta(days=int(dm.group(1)))).isoformat() if dm else (TODAY.isoformat() if "D-day" in day or "오늘" in day else "")
                if u not in old: got += 1
                old[u] = {"t": title, "u": u, "org": organ, "fd": field, "dl": dl or old.get(u, {}).get("dl", ""), "src": "위비티", "seen": old.get(u, {}).get("seen", TODAY.isoformat())}
            time.sleep(1)
    for pg in range(1, 9):
        try: page = get(f"https://linkareer.com/list/contest?page={pg}", ua=BOT_UA)
        except Exception as ex:
            print("linkareer fail", pg, ex, file=sys.stderr); break
        m = re.search(r'<script id="__NEXT_DATA__"[^>]*>(.*?)</script>', page, re.S)
        if not m: print("linkareer no data", file=sys.stderr); break
        ok = True
        st = json.loads(m.group(1)).get("props", {}).get("pageProps", {}).get("__APOLLO_STATE__", {}) or {}
        for key, act in st.items():
            if not key.startswith("Activity:") or act.get("activityTypeID") != 3: continue
            title = (act.get("title") or "").strip()
            cats = [ (st.get(c.get("__ref"), {}) if isinstance(c, dict) else {}).get("name", "") for c in act.get("categories") or []]
            if not AI_T.search(title): continue
            u = f"https://linkareer.com/activity/{act['id']}"
            ms = act.get("recruitCloseAt")
            dl = datetime.datetime.fromtimestamp(ms / 1000, KST).date().isoformat() if ms else ""
            if dl and dl < TODAY.isoformat(): continue
            if u not in old: got += 1
            old[u] = {"t": title, "u": u, "org": act.get("organizationName") or "", "fd": ", ".join(c for c in cats if c), "dl": dl, "src": "링커리어", "seen": old.get(u, {}).get("seen", TODAY.isoformat())}
        time.sleep(1.5)
    if ok:
        keep = [c for c in old.values() if not c["dl"] or c["dl"] >= TODAY.isoformat()]
        keep.sort(key=lambda c: c["dl"] or "9999")
        save("contests.json", keep)
        print(f"contests +{got}, open {len(keep)}")

# ---------------- AI로 만든 앱·게임·프로그램 ----------------
def og_image(url):
    try:
        page = get(url)[:200000]
        m = re.search(r'<meta[^>]+(?:property|name)=["\'](?:og:image|twitter:image)["\'][^>]+content=["\']([^"\']+)', page, re.I) or \
            re.search(r'<meta[^>]+content=["\']([^"\']+)["\'][^>]+(?:property|name)=["\'](?:og:image|twitter:image)', page, re.I)
        if m:
            u = html.unescape(m.group(1))
            return urllib.parse.urljoin(url, u) if u.startswith(("http", "/")) else ""
    except Exception: pass
    return ""
AIX = re.compile(r"\bAI\b|\bLLM|GPT|Claude|Gemini|agent|에이전트|인공지능|생성형|vibe.?cod|Copilot|diffusion|neural", re.I)
JUNK = re.compile(r"crack|keygen|free api|unlimited|jailbreak|uncensor|nsfw|porn|casino|betting|signal|airdrop|awesome[- ]", re.I)
def ko(texts):
    """무료 구글 번역(키 없음)으로 한글 요약. 줄바꿈으로 여러 건을 한 번에 보냄."""
    q = "\n".join(t.replace("\n", " ")[:300] for t in texts)
    req = urllib.request.Request("https://translate.googleapis.com/translate_a/single?client=gtx&sl=auto&tl=ko&dt=t",
                                 data=urllib.parse.urlencode({"q": q}).encode(), headers={"User-Agent": BOT_UA})
    data = json.loads(urllib.request.urlopen(req, timeout=30).read())
    out = "".join(x[0] for x in data[0] if x and x[0]).split("\n")
    if len(out) != len(texts): raise ValueError(f"줄 수 불일치 {len(out)}/{len(texts)}")
    return [o.strip() for o in out]


def made():
    old = {m["id"]: m for m in load("made.json", [])}
    got = {"게임": 0, "앱·서비스": 0, "프로그램": 0}
    def add(it):
        if it["id"] in old:
            old[it["id"]]["score"] = it.get("score", 0); return
        old[it["id"]] = it; got[it["k"]] += 1
    # 1) itch.io - AI Assisted 태그 새로 뜬 게임
    for feedurl in ("https://itch.io/games/new-and-popular/tag-ai-generated.xml", "https://itch.io/games/new-and-popular/tag-ai.xml"):
        try: root = ET.fromstring(get(feedurl, ua=BOT_UA))
        except Exception as ex: print("itch fail", ex, file=sys.stderr); time.sleep(8); continue
        for i, it in enumerate(root.iter("item")):
            link = (it.findtext("link") or "").strip()
            if not link: continue
            desc = html.unescape(re.sub(r"<[^>]+>", " ", it.findtext("description") or "")).strip()
            try: pub = parsedate_to_datetime(it.findtext("pubDate")).astimezone(KST).date().isoformat()
            except Exception: pub = TODAY.isoformat()
            tags = re.findall(r"\[([^\]]+)\]", it.findtext("title") or "")
            add({"id": "itch:" + link, "k": "게임", "t": (it.findtext("plainTitle") or "").strip(), "s": re.sub(r"\s+", " ", desc)[:160],
                 "u": link, "img": (it.findtext("imageurl") or "").strip(), "src": "itch.io", "meta": " · ".join(t for t in tags if t not in ("Free",))[:40] or "게임",
                 "free": "Free" in tags, "pub": pub, "seen": TODAY.isoformat(), "score": 100 - i})
        time.sleep(1)
    # 2) Hacker News - Show HN (AI로 만든 앱·서비스)
    since = int(time.time()) - 7 * 86400
    for q in ("AI", "LLM", "agent", "Claude", "GPT"):
        try: data = json.loads(get("https://hn.algolia.com/api/v1/search?" + urllib.parse.urlencode({"tags": "show_hn", "query": q, "numericFilters": f"created_at_i>{since},points>40", "hitsPerPage": 40}), ua=BOT_UA))
        except Exception as ex: print("hn fail", ex, file=sys.stderr); continue
        for h in data.get("hits", []):
            t = re.sub(r"^Show HN:\s*", "", h.get("title") or "")
            u = h.get("url") or f"https://news.ycombinator.com/item?id={h['objectID']}"
            if not AIX.search(t) or JUNK.search(t): continue
            k = "프로그램" if "github.com" in u else "앱·서비스"
            add({"id": "hn:" + h["objectID"], "k": k, "t": t, "s": "", "u": u, "img": "", "src": "Hacker News", "meta": f"추천 {h.get('points',0)}",
                 "hn": f"https://news.ycombinator.com/item?id={h['objectID']}", "pub": h.get("created_at", "")[:10], "seen": TODAY.isoformat(), "score": h.get("points", 0)})
        time.sleep(1)
    # 3) Product Hunt - 오늘의 신제품 (AI 관련만)
    try:
        root = ET.fromstring(get("https://www.producthunt.com/feed", ua=BOT_UA))
        ns = {"a": "http://www.w3.org/2005/Atom"}
        for en in root.findall("a:entry", ns):
            t = (en.findtext("a:title", "", ns) or "").strip()
            body = html.unescape(re.sub(r"<[^>]+>", " ", en.findtext("a:content", "", ns) or "")).strip()
            body = re.sub(r"\s+", " ", re.sub(r"Discussion\s*\|\s*Link", "", body)).strip()
            if not AIX.search(t + " " + body) or JUNK.search(t): continue
            ln = en.find("a:link", ns); u = ln.get("href") if ln is not None else ""
            add({"id": "ph:" + u, "k": "앱·서비스", "t": t, "s": body[:160], "u": u, "img": "", "src": "Product Hunt", "meta": "오늘의 신제품",
                 "pub": (en.findtext("a:published", "", ns) or TODAY.isoformat())[:10], "seen": TODAY.isoformat(), "score": 50})
    except Exception as ex: print("producthunt fail", ex, file=sys.stderr)
    # 별 조작 저장소·강의·자료 모음은 뺌
    GHBAD = re.compile(r"usdt|vcc|crypto|airdrop|cookbook|guide|tutorial|workshop|course|awesome|ebook|lab$|-lab|prompt|interview|roadmap|catalog|toolkit$", re.I)
    for k in [k for k, m in old.items() if k.startswith("gh:") and (m.get("score", 0) < 150 or GHBAD.search(k))]: del old[k]
    # 4) GitHub - 최근 1주일 새로 만든 AI 저장소 중 별이 빨리 는 것
    d7 = (TODAY - datetime.timedelta(days=7)).isoformat()
    tok = os.environ.get("GITHUB_TOKEN", "")
    owners = {m["src"].split(" · ")[-1].lower() for m in old.values() if m["id"].startswith("gh:")}
    for topic in ("ai", "llm", "ai-agents", "generative-ai", "agent"):
        url = "https://api.github.com/search/repositories?" + urllib.parse.urlencode({"q": f"topic:{topic} created:>{d7} stars:>150", "sort": "stars", "order": "desc", "per_page": 20})
        try:
            req = urllib.request.Request(url, headers={"User-Agent": BOT_UA, "Accept": "application/vnd.github+json", **({"Authorization": "Bearer " + tok} if tok else {})})
            data = json.loads(urllib.request.urlopen(req, timeout=30).read())
        except Exception as ex: print("github fail", topic, ex, file=sys.stderr); continue
        for r in data.get("items", []):
            fn = r["full_name"]
            own = r["owner"]["login"].lower()
            if JUNK.search(fn + " " + (r.get("description") or "")) or r.get("fork") or GHBAD.search(fn) or r.get("forks_count", 0) < 8 or own in owners: continue
            owners.add(own)
            add({"id": "gh:" + fn, "k": "프로그램", "t": r["name"], "s": (r.get("description") or "")[:160], "u": r["html_url"],
                 "img": f"https://opengraph.githubassets.com/1/{fn}", "src": "GitHub · " + r["owner"]["login"], "meta": f"별 {r['stargazers_count']:,}",
                 "pub": r["created_at"][:10], "seen": TODAY.isoformat(), "score": r["stargazers_count"]})
        time.sleep(2)
    # 한글 요약 (20건씩 묶어 번역, 실패하면 다음 수집 때 다시)
    todo = []
    for m in old.values():
        if m.get("ko") is not None: continue
        src = m.get("s") or ("" if m["k"] == "프로그램" else m["t"])
        if not src or re.search(r"[가-힣]", src): m["ko"] = ""; continue
        todo.append((m, src))
    for i in range(0, min(len(todo), 200), 20):
        part = todo[i:i + 20]
        try:
            for (m, _), k in zip(part, ko([t for _, t in part])): m["ko"] = k
        except Exception as ex: print("ko fail", ex, file=sys.stderr); break
        time.sleep(3)
    # 묶음 번역에서 언어 감지가 섞여 영어 그대로 남은 건은 한 건씩 다시 (최대 40건)
    left = [(m, src) for m, src in todo if m.get("ko") and not re.search(r"[가-힣]", m["ko"])][:40]
    for m, src in left:
        try: m["ko"] = ko([src])[0]; time.sleep(1)
        except Exception as ex: print("ko fail", ex, file=sys.stderr); break
    for m in old.values():
        if m.get("ko") and not re.search(r"[가-힣]", m["ko"]) and m.get("ko_try", 0) < 3: m["ko_try"] = m.get("ko_try", 0) + 1; m["ko"] = None
    # 대표 이미지 없는 앱은 원문 페이지의 og:image (하루 최대 40곳)
    n = 0
    for m in old.values():
        if not m.get("img") and not m.get("img_tried") and n < 40:
            m["img"] = og_image(m["u"]); m["img_tried"] = True; n += 1
    keep = [m for m in old.values() if (TODAY - datetime.date.fromisoformat((m.get("pub") or m["seen"])[:10])).days <= 45]
    keep.sort(key=lambda m: (m["seen"], m.get("score", 0)), reverse=True)
    save("made.json", keep[:400])
    print(f"made +{got}, total {len(keep[:400])}")

if __name__ == "__main__":
    for fn in (news, videos, contests, made):
        try: fn()
        except Exception as ex: print(fn.__name__, "error", ex, file=sys.stderr)
