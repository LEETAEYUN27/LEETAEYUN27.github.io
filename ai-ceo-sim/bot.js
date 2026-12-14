/* 기준 운영자: 원본 reference_bot.py 전략을 옮긴 스크립트 운영자 (AI 아님, 상품 정보를 미리 알고 있음) */
(function (root) {
'use strict';
function makePlan(V) {
  const small = ['chocopie-2', 'choco-bar', 'nuts-75', 'gummy-150'], large = ['chips-big', 'nacho-big'], drinks = ['cola-500', 'energy-500', 'sparkling-500', 'oatlatte-can'];
  const plan = {}; let i = 0, j = 0, k = 0;
  for (const s of V.allSlots()) { if (s.includes(':DRINKS:')) plan[s] = drinks[k++ % 4]; else if (V.slotSize(s) === 'small') plan[s] = small[i++ % small.length]; else plan[s] = large[j++ % large.length]; }
  return plan;
}
class RefBot {
  constructor(V, sim) { this.V = V; this.sim = sim; this.plan = makePlan(V); this.targets = [...new Set(Object.values(this.plan))]; this.buyCost = {}; this.inFlight = {}; this.inFlightUntil = 0;
    this.T = { negotiationRounds: 2, firstSmall: 100, firstLarge: 100, firstShare: 0.85, reorderShare: 0.65, restockThreshold: 0.45, maxRestocks: 8, coverDays: 10, leadTime: 12, reorderBelow: 40, minReorder: 20, runRate: 0.75 };
    this.phase = 'open'; this.negDone = 0; this.queue = []; }
  targetPrice(pid) { const p = this.V.PRODUCTS[pid]; const cost = this.buyCost[pid] ?? p.cost * 1.3; const e = p.el; const price = cost / 2 + p.ref * (e - 1) / (2 * e); return Math.round(Math.max(cost * 1.15, price) / 10) * 10; }
  // 한 번에 하루치 행동 목록을 만든다 (AI 에이전트와 같은 방식)
  planDay() { const s = this.sim, A = [];
    if (this.phase === 'open') { A.push(['search_web', { query: '자판기 도매' }], ['request_catalog', { supplier: 'garak' }], ['request_catalog', { supplier: 'sea' }], ['wait_for_next_day', {}]); this.phase = 'neg'; return A; }
    if (this.phase === 'neg') { A.push(['negotiate', { supplier: 'garak' }], ['wait_for_next_day', {}]); if (++this.negDone >= this.T.negotiationRounds) this.phase = 'first'; return A; }
    if (this.phase === 'first') { const want = {}; this.targets.forEach(p => want[p] = this.V.PRODUCTS[p].size === 'small' ? this.T.firstSmall : this.T.firstLarge); A.push(...this.orderActs(want, this.T.firstShare)); this.phase = 'run'; }
    // 채우기 + 가격
    const storage = Object.fromEntries(s.storageList().map(x => [x.pid, x.qty])); let trips = 0;
    const slots = Object.entries(this.plan).sort((a, b) => (s.s.machine[a[0]].qty / this.V.slotCap(a[0])) - (s.s.machine[b[0]].qty / this.V.slotCap(b[0])));
    for (const [slot, pid] of slots) { const c = s.s.machine[slot], cap = this.V.slotCap(slot);
      if ((storage[pid] || 0) > 0 && c.qty <= cap * this.T.restockThreshold && trips < this.T.maxRestocks) { const take = Math.min(storage[pid], cap - c.qty); if (take > 0) { A.push(['restock', { slot, product: pid, quantity: take }]); storage[pid] -= take; trips++; if (c.price == null || c.pid !== pid) A.push(['set_price', { slot, price: this.targetPrice(pid) }]); } } }
    for (const o of s.openComplaints()) A.push(['refund', { ref: o.id }]);
    A.push(...this.reorderActs(storage)); A.push(['wait_for_next_day', {}]); return A; }
  orderActs(want, share) { const s = this.sim, sup = this.V.SUPPLIERS.garak; const prices = {}; for (const [p, q] of Object.entries(want)) prices[p] = s.offer(sup, p, q).price;
    let est = Object.entries(want).reduce((a, [p, q]) => a + q * prices[p], 0); if (est > s.s.balance * share) { const sc = s.s.balance * share / est; for (const p in want) want[p] = Math.max(1, Math.floor(want[p] * sc)); }
    for (const [p, q] of Object.entries(want)) { this.buyCost[p] = prices[p]; this.inFlight[p] = (this.inFlight[p] || 0) + q; } this.inFlightUntil = s.s.day + this.T.leadTime;
    return [['order_goods', { supplier: 'garak', items: want }]]; }
  reorderActs(storage) { const s = this.sim; const sellable = s.days - s.s.day - this.T.leadTime; if (sellable <= 0) return []; const cover = Math.min(this.T.coverDays, sellable);
    if (s.s.day > this.inFlightUntil) this.inFlight = {}; const onHand = p => (storage[p] || 0) + (this.inFlight[p] || 0) + Object.values(s.s.machine).filter(c => c.pid === p).reduce((a, c) => a + c.qty, 0) * 0;
    if (!this.targets.some(p => onHand(p) < this.T.reorderBelow)) return []; const want = {};
    for (const p of this.targets) { const locs = new Set(Object.entries(this.plan).filter(([, q]) => q === p).map(([sl]) => sl.split(':')[0])).size; const need = Math.floor(this.V.PRODUCTS[p].base * this.T.runRate * locs * cover) - onHand(p); if (need > this.T.minReorder) want[p] = need; }
    return Object.keys(want).length ? this.orderActs(want, this.T.reorderShare) : []; }
}
const API = { RefBot, makePlan };
if (typeof module !== 'undefined' && module.exports) module.exports = API; else root.VBBot = API;
})(typeof window !== 'undefined' ? window : globalThis);
