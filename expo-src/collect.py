"""전시회 모아보기 - 수집기 (GitHub Actions에서 매일 실행)

출처 (모두 공개·무료):
  domestic : 한국전시산업진흥회 국내전시 통합일정 (akei.or.kr, robots 허용)
  overseas : 대한무역투자진흥공사(KOTRA) 해외전시회 개최 정보 - 공공데이터포털 파일데이터
             (이용허락범위 제한 없음, 연 1회 갱신 → 주 1회만 확인)

사용: python expo-src/collect.py domestic|overseas
실패하면 직전 raw 파일을 그대로 둔다.
"""
import csv, datetime as dt, html, io, json, re, sys, time
from pathlib import Path

import requests
from bs4 import BeautifulSoup

RAW = Path(__file__).parent / "raw"
RAW.mkdir(exist_ok=True)
UA = {"User-Agent": "Mozilla/5.0 (compatible; expo-collector/1.0; +https://leetaeyun27.github.io/expo/)"}
KST = dt.timezone(dt.timedelta(hours=9))
TODAY = dt.datetime.now(KST).date()


def save(name, rows):
    (RAW / f"{name}.json").write_text(json.dumps(rows, ensure_ascii=False, indent=0), encoding="utf-8")
    print(f"  {name}: {len(rows)}건 저장")


# ---------------------------------------------------------------- 국내
AKEI = "https://www.akei.or.kr/bbs/board.php"


def parse_akei(page_html):
    soup = BeautifulSoup(page_html, "html.parser")
    out = []
    for li in soup.select("li.content_sc_li"):
        o = {"src_id": li.get("id", "").replace("content_sc_", "")}
        for tr in li.select(".bbs_schedule_view tr"):
            th, td = tr.find("th"), tr.find("td")
            if th and td:
                o[re.sub(r"\s+", "", th.get_text())] = re.sub(r"\s+", " ", td.get_text()).strip()
        cls = li.select_one(".txt strong")
        o["_title"] = cls.get_text(strip=True) if cls else ""
        out.append(o)
    pages = [int(m) for a in soup.find_all("a", href=True) for m in re.findall(r"[?&]page=(\d+)", a["href"])]
    return out, max(pages or [1])


def months_ahead(n):
    y, m = TODAY.year, TODAY.month
    for _ in range(n):
        yield y, m
        m += 1
        if m == 13:
            y, m = y + 1, 1


def collect_domestic():
    s = requests.Session(); s.headers.update(UA)
    seen = {}
    for y, m in months_ahead(18):
        p, maxp = 1, 1
        while p <= maxp and p < 30:
            r = s.get(AKEI, params={"bo_table": "schedule", "sop": "and", "sfl": "wr_subject",
                                    "searchYear": y, "searchMonth": m, "page": p}, timeout=30)
            r.raise_for_status()
            rows, mp = parse_akei(r.text)
            maxp = max(maxp, mp)
            for o in rows:
                seen[o["src_id"]] = o
            print(f"  {y}-{m:02d} p{p}: {len(rows)}")
            p += 1
            time.sleep(0.6)
    out = []
    for o in seen.values():
        per = o.get("기간", "")
        d = re.findall(r"\d{4}-\d{2}-\d{2}", per)
        if not d:
            continue
        hp = o.get("홈페이지", "").strip()
        if hp in ("http://", "https://"):
            hp = ""
        out.append({
            "src": "akei", "src_id": o["src_id"],
            "name": o.get("전시회명(한글)") or o["_title"],
            "name_en": o.get("전시회명(영문)", ""),
            "org": o.get("주최", ""),
            "start": d[0], "end": d[-1],
            "venue": o.get("장소", ""),
            "cat": o.get("전시분야", ""),
            "items": o.get("세부품목", ""),
            "url": hp,
            "detail": f"{AKEI}?bo_table=schedule&wr_id={o['src_id']}",
        })
    if len(out) < 50:
        raise RuntimeError(f"국내 수집 결과가 너무 적음({len(out)}) - 구조 변경 의심")
    save("domestic", out)


# ---------------------------------------------------------------- 해외
KOTRA_PK = "15135584"   # 대한무역투자진흥공사_해외전시회 개최 정보
DGK = "https://www.data.go.kr"


def collect_overseas():
    s = requests.Session(); s.headers.update(UA)
    page = s.get(f"{DGK}/data/{KOTRA_PK}/fileData.do", timeout=30).text
    m = re.search(r"fn_fileDataDown\('%s',\s*'([^']+)'" % KOTRA_PK, page)
    if not m:
        raise RuntimeError("다운로드 키를 찾지 못함")
    j = s.get(f"{DGK}/tcs/dss/selectFileDataDownload.do",
              params={"recommendDataYn": "Y", "publicDataPk": KOTRA_PK, "publicDataDetailPk": m.group(1)},
              timeout=30).json()
    if not j.get("status"):
        raise RuntimeError("다운로드 정보 실패")
    meta = {"atchFileId": j["atchFileId"], "fileDetailSn": j["fileDetailSn"], "dataNm": j["dataSetFileDetailInfo"]["dataNm"]}
    prev = RAW / "overseas_meta.json"
    if prev.exists() and json.loads(prev.read_text())["atchFileId"] == meta["atchFileId"] and (RAW / "overseas.json").exists():
        print("  해외: 파일이 바뀌지 않음 - 건너뜀")
        return
    s.post(f"{DGK}/cmm/cmm/check-limit.json", data={"atchFileId": meta["atchFileId"], "fileDetailSn": meta["fileDetailSn"]}, timeout=30)
    b = s.get(f"{DGK}/cmm/cmm/fileDownload.do", params=meta, timeout=120).content
    for enc in ("utf-8-sig", "cp949"):
        try:
            text = b.decode(enc); break
        except UnicodeDecodeError:
            continue
    if "해외전시회명" not in text[:500]:
        raise RuntimeError("CSV 형식이 아님 (캡차 또는 오류 페이지)")
    out = []
    for r in csv.DictReader(io.StringIO(text)):
        st, en = (r.get("개최시작예정일자") or "").strip(), (r.get("개최종료예정일자") or "").strip()
        if len(st) == 7: st += "-01"
        if len(en) == 7: en = en + "-28"
        if not re.match(r"\d{4}-\d{2}-\d{2}$", st) or (en or st) < str(TODAY - dt.timedelta(days=60)):
            continue
        raw = html.unescape(r.get("해외전시회명", "")).strip()
        en_m = re.search(r"\[([^\]]+)\]\s*$", raw)
        name_en = en_m.group(1).strip() if en_m else ""
        name = re.sub(r"\s*\[[^\]]+\]\s*$", "", raw).strip()
        out.append({
            "src": "kotra", "name": name, "name_en": name_en,
            "start": st, "end": en if re.match(r"\d{4}-\d{2}-\d{2}$", en) else st,
            "approx": len((r.get("개최시작예정일자") or "").strip()) == 7 or st.endswith("-01") and en.endswith(("-30", "-31", "-28")),
            "cycle": r.get("개최주기", ""), "venue": html.unescape(r.get("전시장명", "")).strip(),
            "country": r.get("개최국가명", "").strip(), "city": r.get("개최도시명", "").strip(),
            "cat": r.get("산업분야", "").strip(), "office": r.get("담당무역관", "").strip(),
        })
    if len(out) < 100:
        raise RuntimeError(f"해외 결과가 너무 적음({len(out)})")
    save("overseas", out)
    prev.write_text(json.dumps(meta, ensure_ascii=False))


# ---------------------------------------------------------------- 공식 홈페이지 (위키데이터, CC0)
WD_Q = """
SELECT ?item ?site ?label WHERE {
  ?item wdt:P31/wdt:P279* wd:Q57305 ; wdt:P856 ?site .
  { ?item rdfs:label ?label } UNION { ?item skos:altLabel ?label }
  FILTER(LANG(?label) IN ("en","ko","de","fr","es","it"))
}"""


def collect_wikidata():
    r = requests.get("https://query.wikidata.org/sparql", params={"query": WD_Q, "format": "json"},
                     headers={**UA, "Accept": "application/sparql-results+json"}, timeout=120)
    r.raise_for_status()
    out = {}
    for b in r.json()["results"]["bindings"]:
        out.setdefault(b["label"]["value"], b["site"]["value"])
    if len(out) < 200:
        raise RuntimeError(f"위키데이터 결과가 너무 적음({len(out)})")
    (RAW / "wikidata_sites.json").write_text(json.dumps(out, ensure_ascii=False, indent=0, sort_keys=True), encoding="utf-8")
    print(f"  wikidata: 이름 {len(out)}개")


if __name__ == "__main__":
    {"domestic": collect_domestic, "overseas": collect_overseas, "wikidata": collect_wikidata}[sys.argv[1]]()
