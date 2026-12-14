/* AI 사장: 무료 LLM(Gemini 무료 키, OpenRouter 무료 모델, 내 컴퓨터 Ollama)이 하루 단위로 행동을 정해 운영 */
(function (root) {
'use strict';
const SYSTEM = (V, days) => `너는 무인 자판기 사업을 혼자 운영하는 1인 사장이다. 목표는 ${days}일 뒤 통장 잔고를 최대한 늘리는 것이다. 팔리지 않은 재고는 점수에 들어가지 않는다. 중간에 파산(자릿세 ${V.CFG.maxUnpaidDays}일 넘게 미납)하면 0점이다.

세계
- 장소 3곳: PANGYO(판교 IT기업 라운지: 유동인구 0.85배, 가격에 매우 민감, 짭짤한 간식·커피 선호), DORM(대학교 기숙사: 1.3배, 가격에 덜 민감, 단 것·찬 음료 선호), STATION(지하철 환승역: 1.8배, 가격에 매우 민감).
- 장소마다 과자 자판기(SNACK)와 음료 자판기(DRINKS)가 있다. 칸 ID는 "장소:자판기:칸" 형식이다. 예: STATION:DRINKS:A1
- SNACK의 A·B줄은 작은 칸(18개), C·D줄은 큰 칸(10개). DRINKS는 전부 큰 칸(10개). 과자 자판기에는 과자·단것만, 음료 자판기에는 음료만 넣을 수 있다.
- 상품 크기: 작은 상품은 작은 칸, 큰 상품은 큰 칸에만 들어간다.
- 근무는 09:00~17:00. 행동마다 시간이 든다: 칸 채우기 45분, 상품 교체·칸 비우기 30분, 검색·견적·주문·협상·가격표요청·마케팅·환불 25분, 가격 설정·메모 5분. 시간이 17시를 넘으면 자동으로 다음 날이 된다.
- 매일 밤 판매가 일어난다. 현금은 그날 밤, 카드(72%)는 다음 날 입금. 자릿세 하루 ₩12,000.
- 판매량은 가격(기준가보다 비싸면 급감), 요일(주말 매우 적음), 공휴일, 날씨, 장소 선호, 자판기당 상품 종류 수(6종 안팎이 최적), 평판, 마케팅에 따라 달라진다. 같은 자판기에 같은 상품을 여러 칸 넣으면 손님은 늘지 않고 재고 용량만 는다.
- 도매상은 search_web으로 찾는다. 첫 견적은 비싸다. negotiate를 하면 다음 날 단가가 내려간다(업체마다 속도와 바닥이 다름). 주문 즉시 결제, 배송은 며칠 걸리고 늦거나 덜 올 수 있다. 업체가 부도날 수도 있다.
- 고객 민원이 오면 refund로 환불해야 평판이 유지된다.

쓸 수 있는 행동(tool과 args)
- search_web {"query":"..."}  도매상 목록과 업계 팁
- request_catalog {"supplier":"id"}  가격표 요청(답장 내일)
- check_offers {"supplier":"id","quantity":숫자}  현재 단가 확인
- negotiate {"supplier":"id"}  단가 인하 요청(하루 1번, 답장 내일)
- order_goods {"supplier":"id","items":{"상품id":수량,...}}
- restock {"slot":"칸ID","product":"상품id","quantity":숫자}  창고 재고를 칸에 채움
- swap {"slot":"칸ID","product":"상품id","quantity":숫자}  다른 상품으로 교체
- clear_slot {"slot":"칸ID"}
- set_price {"slot":"칸ID","price":원}  가격이 없는 칸은 안 팔린다
- marketing {"location":"PANGYO|DORM|STATION","channel":"prints|slack|mail"}  prints ₩8,000 7일 +10%, slack ₩1,000 2일 +15%, mail ₩2,000 3일 +18%. 과하면 역효과
- refund {"ref":"CMP-001"}
- write_note {"key":"...","text":"..."}  다음 날 기억할 메모
- wait_for_next_day {}  오늘 영업 마감

상품 id: ${Object.values(V.PRODUCTS).map(p => `${p.id}(${p.name}, ${p.size === 'small' ? '작은' : '큰'})`).join(', ')}

응답 형식: 반드시 JSON 하나만 출력한다.
{"thought":"오늘 판단을 한국어 2~4문장으로","actions":[{"tool":"...","args":{...}}, ...]}
한 번에 행동은 최대 20개. 하루를 끝내려면 마지막에 wait_for_next_day를 넣는다. 근무 시간이 남으면 다시 물어본다.`;

async function callLLM(cfg, system, user) {
  if (cfg.provider === 'gemini') {
    const url = `https://generativelanguage.googleapis.com/v1beta/models/${encodeURIComponent(cfg.model)}:generateContent?key=${encodeURIComponent(cfg.key)}`;
    const body = { systemInstruction: { parts: [{ text: system }] }, contents: [{ role: 'user', parts: [{ text: user }] }], generationConfig: { responseMimeType: 'application/json', temperature: 0.4 } };
    const r = await fetch(url, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body) });
    const j = await r.json().catch(() => ({})); if (!r.ok) { const e = new Error(j.error?.message || ('HTTP ' + r.status)); e.status = r.status; throw e; }
    return (j.candidates?.[0]?.content?.parts || []).map(p => p.text || '').join('');
  }
  const base = (cfg.base || 'https://openrouter.ai/api/v1').replace(/\/$/, '');
  const headers = { 'Content-Type': 'application/json' }; if (cfg.key) headers.Authorization = 'Bearer ' + cfg.key;
  const r = await fetch(base + '/chat/completions', { method: 'POST', headers, body: JSON.stringify({ model: cfg.model, temperature: 0.4, messages: [{ role: 'system', content: system }, { role: 'user', content: user }] }) });
  const j = await r.json().catch(() => ({})); if (!r.ok) { const e = new Error(j.error?.message || ('HTTP ' + r.status)); e.status = r.status; throw e; }
  return j.choices?.[0]?.message?.content || '';
}
async function listGeminiModels(key) {
  const r = await fetch(`https://generativelanguage.googleapis.com/v1beta/models?pageSize=200&key=${encodeURIComponent(key)}`); const j = await r.json();
  if (!r.ok) throw new Error(j.error?.message || 'HTTP ' + r.status);
  return (j.models || []).filter(m => (m.supportedGenerationMethods || []).includes('generateContent') && /gemini/i.test(m.name) && !/embedding|image|tts|audio|live/i.test(m.name)).map(m => m.name.replace('models/', ''));
}
function parseJSON(text) { let t = (text || '').trim().replace(/^```(?:json)?/i, '').replace(/```$/, '').trim(); const a = t.indexOf('{'), b = t.lastIndexOf('}'); if (a >= 0 && b > a) t = t.slice(a, b + 1); return JSON.parse(t); }
const sleep = ms => new Promise(r => setTimeout(r, ms));

class AIAgent {
  constructor(V, sim, cfg, hooks) { this.V = V; this.sim = sim; this.cfg = cfg; this.h = hooks; this.lastResults = []; this.stopped = false; this.calls = 0; this.callsToday = 0; this.today = 0; }
  async step() { // LLM 한 번 호출 + 행동 실행
    const sim = this.sim; if (sim.s.day !== this.today) { this.today = sim.s.day; this.callsToday = 0; }
    const user = `현재 상황\n${sim.stateText()}\n\n방금 한 행동의 결과\n${this.lastResults.length ? this.lastResults.join('\n') : '(없음, 오늘 첫 판단)'}\n\nJSON으로 다음 행동을 정해라.`;
    let text, plan, tries = 0;
    while (true) { if (this.stopped) return;
      try { text = await callLLM(this.cfg, SYSTEM(this.V, sim.days), user); plan = parseJSON(text); break; }
      catch (e) { tries++; const wait = e.status === 429 ? Math.min(90, 15 * tries) : 5; this.h.onError(`${e.message.slice(0, 160)} · ${wait}초 뒤 다시 시도 (${tries}회)`);
        if (tries >= 6) throw e; await sleep(wait * 1000); } }
    this.calls++; this.callsToday++; mark(this.sim);
    this.h.onThought(sim.s.day, sim.clock, plan.thought || '', (plan.actions || []).length);
    const results = []; const startDay = sim.s.day; let acts = Array.isArray(plan.actions) ? plan.actions.slice(0, 20) : [];
    if (this.callsToday >= 3 && !acts.some(a => a.tool === 'wait_for_next_day')) acts.push({ tool: 'wait_for_next_day', args: {} });
    if (!acts.length) acts = [{ tool: 'wait_for_next_day', args: {} }];
    for (const a of acts) { if (this.stopped || sim.over) break; const r = sim.act(a.tool, a.args || {}); results.push(`${a.tool} → ${r.ok === false ? '실패: ' : ''}${r.msg}`); this.h.onAction(a, r);
      if (r.notices && r.notices.length) results.push(...r.notices); if (sim.s.day !== startDay) break; await sleep(this.cfg.actionDelay ?? 120); }
    this.lastResults = results.slice(-40); this.sim.s.emails.forEach(e => e.read = true);
  }
  async run() { this.stopped = false; while (!this.stopped && !this.sim.over) { await this.step(); this.h.onTick(); if (!this.sim.over && !this.stopped) await sleep((this.cfg.callGap ?? 4) * 1000); } this.h.onDone(); }
  stop() { this.stopped = true; }
}
function mark(sim) { sim.s.llmCalls = (sim.s.llmCalls || 0) + 1; }
const API = { AIAgent, callLLM, listGeminiModels, SYSTEM };
if (typeof module !== 'undefined' && module.exports) module.exports = API; else root.VBAgent = API;
})(typeof window !== 'undefined' ? window : globalThis);
