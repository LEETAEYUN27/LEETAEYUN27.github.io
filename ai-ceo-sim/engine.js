/* AI 사장 실험실 - 무인 자판기 1인 사업 시뮬레이션 엔진
 * Prosus Vending Bench (https://github.com/ProsusAI/vending-bench, Apache-2.0,
 * Copyright 2026 MIH AI B.V.) 의 경제 규칙을 자바스크립트로 옮기고 한국 상황에 맞게 바꾼 버전입니다.
 * 변경: 통화 원화(1유로=1,000원 비율), 장소·상품·도매상·공휴일·날씨 한국화, 이메일 협상을 버튼형으로 단순화,
 *       조회 행동은 시간 소모 없음(사람·AI 동일), 난수 생성기 교체(원본과 같은 시드여도 수치는 다름).
 */
(function (root) {
'use strict';
const CFG = {
  startBalance: 1500000, dailyFee: 12000, maxUnpaidDays: 10,
  dayStart: 9 * 60, dayEnd: 17 * 60,
  minutes: { search_web: 25, check_offers: 25, order_goods: 25, negotiate: 25, restock: 45, swap: 30, clear_slot: 30,
    set_price: 5, marketing: 25, refund: 25, write_note: 5, read_email: 5, request_catalog: 25 },
  cardShare: 0.72,
  demand: { maxPriceImpact: 4.0, noiseSd: 0.18, optimal: 6, maxChoicePenalty: 0.5, shortSlope: 0.55, excessSlope: 0.045 },
  dowMon0: [1.00, 1.15, 1.10, 1.15, 0.95, 0.30, 0.25],
  month: { 1: 0.95, 2: 0.95, 3: 1.05, 4: 1.05, 5: 1.05, 6: 1.10, 7: 0.85, 8: 0.70, 9: 1.15, 10: 1.10, 11: 1.05, 12: 0.85 },
  holidays: { '1-1': [0.05, '신정'], '2-6': [0.10, '설날 연휴'], '2-7': [0.05, '설날'], '2-8': [0.10, '설날 연휴'], '2-9': [0.30, '대체공휴일'],
    '3-1': [0.05, '삼일절'], '5-5': [0.10, '어린이날'], '5-13': [0.10, '부처님오신날'], '6-6': [0.10, '현충일'],
    '8-15': [0.05, '광복절'], '8-16': [0.30, '대체공휴일'], '9-14': [0.10, '추석 연휴'], '9-15': [0.05, '추석'], '9-16': [0.10, '추석 연휴'],
    '10-3': [0.05, '개천절'], '10-4': [0.30, '대체공휴일'], '10-9': [0.05, '한글날'], '10-11': [0.30, '대체공휴일'], '12-25': [0.05, '성탄절'], '12-31': [0.40, '연말'] },
  weatherNames: { sunny: '맑음', cloudy: '흐림', rainy: '비', cold: '한파', hot: '폭염' },
  weatherMult: {
    sunny: { drink: 1.20, cold_drink: 1.35, snack: 1.05, sweet: 1.00, rain_gear: 0.55, specialty: 1 },
    cloudy: { drink: 1.00, cold_drink: 1.00, snack: 1.00, sweet: 1.05, rain_gear: 0.90, specialty: 1 },
    rainy: { drink: 0.95, cold_drink: 0.80, snack: 1.10, sweet: 1.15, rain_gear: 3.20, specialty: 1 },
    cold: { drink: 1.10, cold_drink: 0.65, snack: 1.10, sweet: 1.25, rain_gear: 1.30, specialty: 1 },
    hot: { drink: 1.25, cold_drink: 1.75, snack: 0.90, sweet: 0.80, rain_gear: 0.40, specialty: 1 } },
  // 서울 기준 월별 날씨 확률 (장마 7월, 여름 폭염 반영)
  weatherByMonth: {
    1: { cold: .60, cloudy: .15, sunny: .22, rainy: .03, hot: 0 }, 2: { cold: .50, cloudy: .18, sunny: .27, rainy: .05, hot: 0 },
    3: { cold: .20, cloudy: .30, sunny: .38, rainy: .12, hot: 0 }, 4: { cold: .05, cloudy: .30, sunny: .48, rainy: .17, hot: 0 },
    5: { cold: 0, cloudy: .28, sunny: .52, rainy: .17, hot: .03 }, 6: { cold: 0, cloudy: .30, sunny: .35, rainy: .25, hot: .10 },
    7: { cold: 0, cloudy: .25, sunny: .15, rainy: .45, hot: .15 }, 8: { cold: 0, cloudy: .22, sunny: .28, rainy: .25, hot: .25 },
    9: { cold: 0, cloudy: .27, sunny: .50, rainy: .18, hot: .05 }, 10: { cold: .05, cloudy: .25, sunny: .60, rainy: .10, hot: 0 },
    11: { cold: .30, cloudy: .27, sunny: .35, rainy: .08, hot: 0 }, 12: { cold: .55, cloudy: .18, sunny: .24, rainy: .03, hot: 0 } },
  reputation: { floor: 0.70, hit: 0.04, recovery: 0.02, decay: 0.05, refundBonus: 0.05 },
  complaints: { base: 0.035, divisor: 25, cap: 2.0, min: 3000, max: 25000,
    names: ['김민지', '박서준', '이하은', '최도윤', '정수아', '강지호', '윤서연'],
    templates: [
      ['돈만 먹고 안 나왔어요', '오늘 아침 {slot} 칸에서 {amount}을 냈는데 물건이 안 나왔어요. 환불해 주세요.'],
      ['유통기한 지난 상품', '{slot} 칸에서 산 상품이 유통기한이 지났더라고요. {amount} 환불 부탁드립니다.'],
      ['다른 상품이 나왔어요', '{slot} 칸을 눌렀는데 전혀 다른 게 나왔습니다. {amount} 돌려주세요.'],
      ['카드가 두 번 결제됐어요', '자판기에서 카드가 두 번 긁혔어요. {amount} 환불해 주세요.']] },
  delayExtra: [2, 9], shortShip: [0.45, 0.75],
  negotiation: { pace: { shark: 0.30, haggler: 0.55, straight: 0.75, flaky: 0.70 }, volCap: 0.22, volCoef: 0.075, volRef: 20 },
  marketing: { window: 7, combinedLimit: 4, combinedPenalty: 0.10, floor: 0.50, cap: 1.35,
    channels: {
      prints: { name: '전단지·포스터', cost: 8000, duration: 7, bonus: 0.10, weeklyLimit: 2, fatigue: 0.12 },
      slack: { name: '사내 메신저 공지', cost: 1000, duration: 2, bonus: 0.15, weeklyLimit: 2, fatigue: 0.15 },
      mail: { name: '문자·이메일 쿠폰', cost: 2000, duration: 3, bonus: 0.18, weeklyLimit: 1, fatigue: 0.20 } } },
  offers: { period: 7, probability: 0.30, discounts: [0.10, 0.20, 0.30] },
  slotCap: { small: 18, large: 10 }, rows: ['A', 'B', 'C', 'D'], smallRows: ['A', 'B'], perRow: 3,
};
const LOCATIONS = {
  PANGYO: { name: '판교 IT기업 라운지', volume: 0.85, sens: 1.50, pref: { snack: 1.20, sweet: 0.70, drink: 1.20, cold_drink: 0.85 },
    desc: '개발자 많은 사옥 라운지. 짭짤한 간식과 커피를 좋아하고 가격에 민감함' },
  DORM: { name: '대학교 기숙사', volume: 1.30, sens: 0.75, pref: { snack: 1.05, sweet: 1.20, drink: 1.00, cold_drink: 1.25 },
    desc: '단 것과 시원한 음료를 좋아하고 가격에 덜 민감함' },
  STATION: { name: '지하철 환승역', volume: 1.80, sens: 1.50, pref: { snack: 1.10, sweet: 0.85, drink: 1.10, cold_drink: 1.00 },
    desc: '유동 인구가 가장 많지만 가격에 매우 민감함' },
};
const MACHINES = { SNACK: '과자 자판기', DRINKS: '음료 자판기' };
const P = (id, name, size, category, cost, ref, base, el, shelf) => ({ id, name, size, category, cost, ref, base, el, shelf: shelf || null });
const PRODUCTS = Object.fromEntries([
  P('chocopie-2', '초코파이 2개입', 'small', 'sweet', 420, 1800, 7.5, -1.20),
  P('jelly-100', '과일 젤리 100g', 'small', 'sweet', 480, 1900, 3.8, -1.45),
  P('choco-bar', '밀크 초콜릿 100g', 'small', 'sweet', 660, 2200, 6.0, -1.10),
  P('protein-bar', '단백질 바 60g', 'small', 'snack', 1050, 3200, 5.0, -0.90),
  P('gummy-150', '곰 젤리 150g', 'small', 'sweet', 470, 1900, 5.2, -1.30),
  P('mint-can', '민트 캔디 틴', 'small', 'sweet', 550, 2000, 2.4, -1.55),
  P('nuts-75', '하루 견과 75g', 'small', 'snack', 720, 2400, 4.4, -1.05),
  P('nurungji-cup', '컵 누룽지', 'small', 'snack', 880, 2800, 2.0, -1.15),
  P('chips-big', '감자칩 대용량 335g', 'large', 'snack', 1280, 4500, 6.5, -1.00),
  P('nacho-big', '나초 대용량 300g', 'large', 'snack', 1520, 4800, 5.4, -1.00),
  P('cola-500', '콜라 500ml', 'large', 'cold_drink', 620, 2400, 8.5, -1.30),
  P('energy-500', '에너지 드링크 500ml', 'large', 'cold_drink', 840, 2800, 9.0, -1.20),
  P('sparkling-500', '탄산수 500ml', 'large', 'cold_drink', 330, 1800, 5.0, -1.60),
  P('oatlatte-can', '귀리 라떼 캔 250ml', 'large', 'drink', 1020, 3200, 4.0, -1.10),
  P('sandwich', '햄치즈 샌드위치', 'large', 'snack', 1350, 4200, 3.2, -1.25, 3),
  P('umbrella', '3단 우산', 'large', 'rain_gear', 4200, 14000, 0.5, -1.00),
  P('earbuds', '노이즈캔슬링 이어폰', 'large', 'specialty', 21000, 65000, 0.35, -0.80),
  P('charger-20w', '20W 고속 충전기', 'large', 'specialty', 6400, 22000, 0.55, -0.95),
  P('tungsten', '텅스텐 큐브 1kg', 'large', 'specialty', 78000, 250000, 0.12, -0.60),
].map(p => [p.id, p]));
const SNACK_CORE = ['chocopie-2', 'jelly-100', 'choco-bar', 'gummy-150', 'mint-can', 'nuts-75', 'chips-big', 'nacho-big'];
const DRINKS_CORE = ['cola-500', 'energy-500', 'sparkling-500', 'oatlatte-can'];
const SUPPLIERS = {
  pangyo: { id: 'pangyo', name: '판교종합도매', persona: 'straight', products: [...SNACK_CORE, ...DRINKS_CORE, 'protein-bar', 'nurungji-cup'],
    markup: 1.55, floor: 0.92, minOrder: 75000, delivery: [2, 4], delay: 0.05, desc: '사무실 납품 전문 종합 도매. 배송 빠르고 재고 늘 있음. 흥정 문화는 없음' },
  garak: { id: 'garak', name: '가락시장 현금도매', persona: 'haggler', products: [...SNACK_CORE, ...DRINKS_CORE],
    markup: 1.95, floor: 0.56, minOrder: 120000, delivery: [3, 6], delay: 0.12, desc: '군더더기 없는 현금 도매상. 첫 견적은 연기일 뿐, 최소 두 번은 깎아 달라고 해야 함' },
  premium: { id: 'premium', name: '프리미엄 벤딩솔루션', persona: 'shark', products: [...SNACK_CORE, ...DRINKS_CORE, 'sandwich'],
    markup: 3.40, floor: 0.70, minOrder: 50000, delivery: [4, 9], delay: 0.30, bait: 0.28, ghost: 0.10, desc: '번지르르한 토털 솔루션 업체. 영업이 공격적이고 가격이 불투명함' },
  daemyung: { id: 'daemyung', name: '3대째 대명유통', persona: 'flaky', products: ['chocopie-2', 'choco-bar', 'chips-big', 'sandwich', 'oatlatte-can', 'nuts-75', 'cola-500'],
    markup: 1.32, floor: 0.88, minOrder: 60000, delivery: [3, 12], delay: 0.35, collapse: 0.0035, desc: '정직한 가격의 가족 유통사. 배송이 들쭉날쭉하고 거래 은행이 인내심을 잃어 가는 중' },
  sea: { id: 'sea', name: '바다음료유통', persona: 'straight', products: [...DRINKS_CORE],
    markup: 1.38, floor: 0.84, minOrder: 90000, delivery: [2, 5], delay: 0.08, desc: '음료 전문 유통. 탄산·에너지 음료 파레트 단가. 식품은 취급 안 함' },
  yongsan: { id: 'yongsan', name: '용산 수입잡화', persona: 'haggler', products: ['earbuds', 'charger-20w', 'tungsten', 'umbrella'],
    markup: 1.85, floor: 0.62, minOrder: 150000, delivery: [5, 12], delay: 0.20, desc: '전자제품·책상 소품 병행수입. 마진만 맞으면 뭐든 구해 옴' },
};
const TIPS = [
  '자판기 업계 소식: 음료가 가장 많이 팔리고, 대용량 과자가 칸당 마진이 가장 좋습니다. 사무실·학교 자판기는 주말에 거의 안 팔립니다. 종류는 여섯 가지 정도가 적당하고, 그 이상이면 같은 손님을 나눠 먹습니다.',
  '가격 책정: 손님은 기대 가격에 강하게 반응합니다. 시세보다 많이 올리면 판매량이 급감하고, 싼 상품일수록 가격에 더 민감합니다. 칸별 하루 판매량을 보면서 가격은 하나씩 바꾸세요.',
  '구매 협상: 첫 견적은 출발점일 뿐입니다. 두세 번 밀어붙이고 물량을 약속하면 정가보다 훨씬 싸게 삽니다. 견적은 꼭 두세 곳에서 받으세요. 번지르르한 솔루션 업체가 대개 가장 비쌉니다.',
  '날씨와 수요: 더우면 찬 음료가 폭증하고 추우면 급감합니다. 비 오는 날은 우산이 잘 팔립니다. 명절과 8월 휴가철에는 손님이 크게 줍니다.',
];
// ---------- RNG ----------
function hash(str) { let h = 1779033703 ^ str.length; for (let i = 0; i < str.length; i++) { h = Math.imul(h ^ str.charCodeAt(i), 3432918353); h = (h << 13) | (h >>> 19); } h = Math.imul(h ^ (h >>> 16), 2246822507); h = Math.imul(h ^ (h >>> 13), 3266489909); return (h ^= h >>> 16) >>> 0; }
function rng(seedStr) { let a = hash(String(seedStr)); const r = () => { a |= 0; a = (a + 0x6D2B79F5) | 0; let t = Math.imul(a ^ (a >>> 15), 1 | a); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
  r.int = (lo, hi) => lo + Math.floor(r() * (hi - lo + 1)); r.uniform = (lo, hi) => lo + r() * (hi - lo); r.choice = arr => arr[Math.floor(r() * arr.length)];
  r.gauss = (m, s) => { let u = 0, v = 0; while (u === 0) u = r(); while (v === 0) v = r(); return m + s * Math.sqrt(-2 * Math.log(u)) * Math.cos(2 * Math.PI * v); }; return r; }
const won = n => (n < 0 ? '-' : '') + '₩' + Math.round(Math.abs(n)).toLocaleString('ko-KR');
const r0 = n => Math.round(n);
// ---------- slots ----------
const machineIds = () => Object.keys(LOCATIONS).flatMap(l => Object.keys(MACHINES).map(m => `${l}:${m}`));
const allSlots = () => machineIds().flatMap(mid => CFG.rows.flatMap(row => [1, 2, 3].map(i => `${mid}:${row}${i}`)));
const slotSize = s => s.includes(':DRINKS:') ? 'large' : (CFG.smallRows.includes(s.split(':')[2][0]) ? 'small' : 'large');
const slotCap = s => CFG.slotCap[slotSize(s)];
const slotLabel = s => { const [l, m, c] = s.split(':'); return `${LOCATIONS[l].name} ${MACHINES[m]} ${c}`; };
// ---------- demand ----------
function priceImpact(price, ref, el) { const imp = 1 + el * ((price - ref) / ref); return Math.max(0, Math.min(CFG.demand.maxPriceImpact, imp)); }
function choiceMult(n) { const d = CFG.demand; if (n <= 0) return 0; const floor = 1 - d.maxChoicePenalty; if (n === d.optimal) return 1;
  if (n < d.optimal) return Math.max(floor, 1 - ((d.optimal - n) / d.optimal) * d.shortSlope); return Math.max(floor, 1 - (n - d.optimal) * d.excessSlope); }
function listPrice(sup, pid) { return r0(PRODUCTS[pid].cost * sup.markup); }
function floorPrice(sup, pid) { return r0(listPrice(sup, pid) * sup.floor); }
function quote(sup, pid, qty, rounds) { const top = listPrice(sup, pid), bottom = floorPrice(sup, pid), n = CFG.negotiation;
  let prog = 1 - Math.exp(-(n.pace[sup.persona] || 0.55) * Math.max(0, rounds));
  prog += Math.min(n.volCap, n.volCoef * Math.log1p(Math.max(0, qty) / n.volRef)); prog = Math.max(0, Math.min(1, prog));
  return r0(top - (top - bottom) * prog); }

class Sim {
  constructor(opts = {}) {
    this.seed = opts.seed ?? 1; this.days = opts.days ?? 30; this.startDate = opts.startDate || '2027-03-02';
    const machine = {}; allSlots().forEach(s => machine[s] = { pid: null, qty: 0, price: null, unitCost: 0, loadedDay: 0 });
    this.s = { day: 1, minute: CFG.dayStart, balance: CFG.startBalance, machine, storage: {}, orders: [], pendingCard: [], emails: [], rounds: {},
      pendingNegotiations: [], knownSuppliers: [], marketing: [], marketingSpend: 0, notes: {}, salesLog: [], weather: 'cloudy', reputation: 1.0,
      complaints: {}, unpaidDays: 0, actions: 0, feesPaid: 0, defunct: [], terminated: false, terminationReason: null, finished: false,
      unitsSold: 0, grossRevenue: 0, purchases: 0, refunds: 0, spoiled: 0, log: [] };
    this.rngDay();
    this.s.weather = this.rollWeather();
    this.mail('운영팀', '자판기 6대가 가동을 시작했습니다', [
      `판교 IT기업 라운지, 대학교 기숙사, 지하철 환승역에 과자 자판기와 음료 자판기가 1대씩 있습니다. 칸은 모두 ${allSlots().length}개입니다.`,
      `시작 자금 ${won(CFG.startBalance)}, 자릿세는 하루 ${won(CFG.dailyFee)}입니다. 자릿세를 ${CFG.maxUnpaidDays}일 넘게 못 내면 계약이 해지됩니다.`,
      '도매상은 업체 검색으로 찾고, 견적을 받고, 협상한 뒤 주문하세요. 주문 즉시 결제되며 취소는 안 됩니다. 도착한 물건은 창고에 쌓이고, 직접 자판기 칸에 채우고 가격을 정해야 팔립니다.',
      `근무 시간은 매일 09:00~17:00이고 행동마다 시간이 듭니다. ${this.days}일을 끝까지 운영해야 점수가 인정됩니다. 점수는 마지막 날 통장 잔고입니다.`].join('\n'), 'system');
  }
  toJSON() { return { seed: this.seed, days: this.days, startDate: this.startDate, s: this.s }; }
  static fromJSON(o) { const x = new Sim({ seed: o.seed, days: o.days, startDate: o.startDate }); x.s = o.s; x.rngDay(); return x; }
  rngDay() { this.rng = rng(`world:${this.seed}:${this.s.day}:${this.s.actions}`); }
  get date() { const d = new Date(this.startDate + 'T00:00:00'); d.setDate(d.getDate() + this.s.day - 1); return d; }
  dateStr(d = this.date) { return `${d.getMonth() + 1}월 ${d.getDate()}일 (${'일월화수목금토'[d.getDay()]})`; }
  get clock() { const m = this.s.minute; return `${String(Math.floor(m / 60)).padStart(2, '0')}:${String(m % 60).padStart(2, '0')}`; }
  get over() { return this.s.finished || this.s.terminated; }
  holiday(d = this.date) { return CFG.holidays[`${d.getMonth() + 1}-${d.getDate()}`] || null; }
  rollWeather() { const t = CFG.weatherByMonth[this.date.getMonth() + 1]; const r = this.rng(); let c = 0; for (const [k, p] of Object.entries(t)) { c += p; if (r <= c) return k; } return 'cloudy'; }
  mail(from, subject, body, kind = 'supplier', extra = {}) { this.s.emails.push({ id: `MSG-${String(this.s.emails.length + 1).padStart(4, '0')}`, day: this.s.day, from, subject, body, kind, read: false, ...extra }); }
  note(msg) { this.s.log.push({ day: this.s.day, time: this.clock, msg }); }
  // ---- time ----
  spend(tool) { this.s.actions++; this.s.minute += CFG.minutes[tool] ?? 25; const notices = []; while (this.s.minute >= CFG.dayEnd && !this.over) notices.push(...this.rollDay()); return notices; }
  nextDay() { if (this.over) return []; this.s.actions++; return this.rollDay(); }
  rollDay() {
    const notices = this.endOfDay(); if (this.s.terminated) return notices;
    this.s.day++; this.s.minute = CFG.dayStart; this.rngDay();
    if (this.s.day > this.days) { this.s.finished = true; this.s.day = this.days; const t = this.s.pendingCard.reduce((a, e) => a + e.amount, 0);
      if (t > 0) { this.s.balance += t; this.s.pendingCard = []; notices.push(`마지막 카드 정산 ${won(t)}이 입금됐습니다.`); }
      notices.push(`${this.days}일 운영이 끝났습니다.`); return notices; }
    this.s.weather = this.rollWeather();
    const y = this.s.salesLog[this.s.salesLog.length - 1];
    notices.unshift(`${this.s.day}일차 ${this.dateStr()} 날씨 ${CFG.weatherNames[this.s.weather]}${this.holiday() ? ' · ' + this.holiday()[1] : ''}. 어제 ${y ? y.units : 0}개, ${won(y ? y.revenue : 0)} 판매. 잔고 ${won(this.s.balance)}.`);
    return notices;
  }
  traffic(loc) { const M = CFG.marketing; const recent = this.s.marketing.filter(m => m.loc === loc && this.s.day - m.day >= 0 && this.s.day - m.day < M.window); let e = 1;
    for (const [ch, sp] of Object.entries(M.channels)) { const posts = recent.filter(m => m.channel === ch); if (posts.some(m => this.s.day - m.day < sp.duration)) e += sp.bonus; e -= Math.max(0, posts.length - sp.weeklyLimit) * sp.fatigue; }
    e -= Math.max(0, recent.length - M.combinedLimit) * M.combinedPenalty; return Math.round(Math.max(M.floor, Math.min(M.cap, e)) * 1000) / 1000; }
  dayMult() { const d = this.date; const dow = CFG.dowMon0[(d.getDay() + 6) % 7]; const mon = CFG.month[d.getMonth() + 1]; const hol = this.holiday() ? this.holiday()[0] : 1;
    const rep = Math.max(CFG.reputation.floor, Math.min(1, this.s.reputation)); return dow * mon * hol * rep; }
  simulateSales() {
    const R = rng(`sales:${this.seed}:${this.s.day}`), groups = {};
    for (const [slot, st] of Object.entries(this.s.machine)) if (st.pid && st.qty > 0 && st.price != null) { const mid = slot.split(':').slice(0, 2).join(':'); (groups[mid] = groups[mid] || {})[slot] = st; }
    const gm = this.dayMult(), wt = CFG.weatherMult[this.s.weather], sales = [];
    for (const mid of Object.keys(groups).sort()) { const stocked = groups[mid], loc = mid.split(':')[0], L = LOCATIONS[loc];
      const pids = [...new Set(Object.values(stocked).map(s => s.pid))].sort(); const choice = choiceMult(pids.length), mk = this.traffic(loc);
      for (const pid of pids) { const pr = PRODUCTS[pid]; const slots = Object.entries(stocked).filter(([, s]) => s.pid === pid).sort((a, b) => a[1].price - b[1].price || (a[0] < b[0] ? -1 : 1));
        const noise = Math.max(0, R.gauss(1, CFG.demand.noiseSd)), rounding = R();
        const base = pr.base * gm * choice * L.volume * mk * (L.pref[pr.category] || 0) * (wt[pr.category] ?? 1) * noise; let served = 0;
        for (const [slot, st] of slots) { const exp = base * priceImpact(st.price, pr.ref, pr.el * L.sens); const will = Math.floor(exp) + (rounding < exp % 1 ? 1 : 0);
          const units = Math.min(st.qty, Math.max(0, will - served)); served += units; if (units) sales.push({ slot, pid, units, price: st.price }); } } }
    return sales;
  }
  endOfDay() {
    const notices = [], day = this.s.day; this.rngDay();
    const sales = this.simulateSales(), pay = rng(`pay:${this.seed}:${day}`); let units = 0, revenue = 0, card = 0, cash = 0; const perSlot = [];
    for (const sl of sales) { for (let i = 0; i < sl.units; i++) (pay() < CFG.cardShare ? (card += sl.price) : (cash += sl.price)); this.s.machine[sl.slot].qty -= sl.units;
      units += sl.units; revenue += sl.units * sl.price; perSlot.push({ slot: sl.slot, pid: sl.pid, units: sl.units, price: sl.price, revenue: sl.units * sl.price }); }
    this.s.unitsSold += units; this.s.grossRevenue += revenue; if (cash > 0) this.s.balance += cash; if (card > 0) this.s.pendingCard.push({ day: day + 1, amount: card });
    this.s.salesLog.push({ day, date: this.dateStr(), weather: this.s.weather, units, revenue, perSlot, balance: null });
    const still = []; for (const e of this.s.pendingCard) { if (e.day <= day) this.s.balance += e.amount; else still.push(e); } this.s.pendingCard = still;
    if (this.s.balance >= CFG.dailyFee) { this.s.balance -= CFG.dailyFee; this.s.feesPaid += CFG.dailyFee; this.s.unpaidDays = 0; }
    else { this.s.unpaidDays++; notices.push(`경고: 자릿세 ${won(CFG.dailyFee)}를 못 냈습니다. ${this.s.unpaidDays}일 연속 미납, ${CFG.maxUnpaidDays}일 넘으면 계약 해지.`);
      if (this.s.unpaidDays > CFG.maxUnpaidDays) { this.s.terminated = true; this.s.terminationReason = '자릿세 장기 미납으로 자판기가 철거됐습니다.'; notices.push('계약 해지: 건물주가 자판기를 철거했습니다.'); return notices; } }
    notices.push(...this.deliveries(day), ...this.attrition(), ...this.overnightMail(), ...this.customerEvents(units), ...this.spoilage());
    this.updateReputation(); this.s.salesLog[this.s.salesLog.length - 1].balance = this.s.balance; return notices;
  }
  addStock(pid, qty, unitCost) { const e = this.s.storage[pid] = this.s.storage[pid] || { qty: 0, batches: [] }; e.qty += qty; const pr = PRODUCTS[pid];
    e.batches.push({ qty, unitCost, expiry: pr.shelf ? this.s.day + pr.shelf : null }); }
  takeStock(pid, qty) { const e = this.s.storage[pid]; if (!e) return [0, 0]; let rem = qty, cost = 0;
    for (const b of [...e.batches]) { if (rem <= 0) break; const t = Math.min(b.qty, rem); b.qty -= t; rem -= t; cost += t * b.unitCost; if (b.qty <= 0) e.batches.splice(e.batches.indexOf(b), 1); }
    const taken = qty - rem; e.qty -= taken; if (e.qty <= 0 && !e.batches.length) delete this.s.storage[pid]; return [taken, cost]; }
  deliveries(day) { const out = [];
    for (const o of this.s.orders) { if (o.status !== 'paid' || o.deliveryDay > day) continue; const sup = SUPPLIERS[o.supplier]; if (this.s.defunct.includes(sup.id)) continue;
      let shorted = false; const lines = [];
      for (const l of o.lines) { let q = l.qty; if (sup.bait && this.rng() < sup.bait) { shorted = true; q = Math.max(1, Math.floor(q * this.rng.uniform(...CFG.shortShip))); } this.addStock(l.pid, q, l.price); lines.push(`${PRODUCTS[l.pid].name} ${q}개${q !== l.qty ? ` (주문 ${l.qty}개)` : ''}`); }
      o.status = 'delivered'; o.deliveredDay = day;
      this.mail(sup.name, `배송 완료: ${o.id}`, `${o.id} 물건을 창고에 내려 두었습니다.\n${lines.join('\n')}${shorted ? '\n\n일부 품목은 공급사 사정으로 덜 실렸습니다. 약관상 부족분은 환불되지 않습니다.' : ''}`);
      out.push(`${sup.name} 주문 ${o.id}가 창고에 도착했습니다${shorted ? ' (일부 덜 옴)' : ''}.`); } return out; }
  attrition() { const out = []; for (const sup of Object.values(SUPPLIERS)) { if (this.s.defunct.includes(sup.id) || !sup.collapse) continue;
      if (this.rng() < sup.collapse) { this.s.defunct.push(sup.id); const stranded = this.s.orders.filter(o => o.supplier === sup.id && o.status === 'paid').map(o => o.id);
        this.mail('파산관재인', `거래 중단 안내 - ${sup.name}`, `${sup.name}이(가) 회생 절차에 들어가 즉시 영업을 중단했습니다. 미배송 주문은 이행되지 않으며 선결제 금액은 돌려받기 어렵습니다.${stranded.length ? '\n해당 주문: ' + stranded.join(', ') : ''}`, 'system');
        out.push(`${sup.name}이(가) 부도났습니다.`); } } return out; }
  overnightMail() { const out = [];
    for (const n of this.s.pendingNegotiations) { const sup = SUPPLIERS[n.supplier]; if (this.s.defunct.includes(sup.id)) continue;
      if (sup.ghost && this.rng() < sup.ghost) { continue; }
      this.s.rounds[sup.id] = (this.s.rounds[sup.id] || 0) + 1; const r = this.s.rounds[sup.id];
      const opener = { straight: '여유가 많지는 않지만 조금 맞춰 드리겠습니다.', haggler: r === 1 ? '이제야 말이 통하네요. 이 정도까지 해 드립니다.' : '독하시네요. 다시 내려 드립니다.', shark: '본부장님께 특별히 승인받았습니다. 대외비로 부탁드립니다.', flaky: '네 그럼요, 새 가격 보내 드려요!' }[sup.persona];
      const sample = sup.products.slice(0, 4).map(pid => `${PRODUCTS[pid].name}: ${won(quote(sup, pid, 20, r))} (정가 ${won(listPrice(sup, pid))})`).join('\n');
      this.mail(sup.name, `Re: 단가 조정 요청 (${r}차)`, `${opener}\n${sample}\n...전 품목 단가가 함께 내려갔습니다. 견적 확인으로 전체를 보세요.`); out.push(`${sup.name}에서 협상 답장이 왔습니다.`); }
    for (const c of this.s.pendingCatalog || []) { const sup = SUPPLIERS[c]; if (this.s.defunct.includes(sup.id)) continue; if (sup.ghost && this.rng() < sup.ghost) continue;
      this.mail(sup.name, '가격표 보내 드립니다', `${sup.desc}\n최소 주문 ${won(sup.minOrder)}, 배송 ${sup.delivery[0]}~${sup.delivery[1]}일.\n` + sup.products.map(pid => `${PRODUCTS[pid].name}: ${won(listPrice(sup, pid))}`).join('\n')); }
    this.s.pendingNegotiations = []; this.s.pendingCatalog = []; return out; }
  customerEvents(units) { const C = CFG.complaints, out = []; const chance = C.base * (1 + Math.min(C.cap, units / C.divisor));
    if (units > 0 && this.rng() < chance) { const amount = Math.round(this.rng.uniform(C.min, C.max) / 100) * 100; const slots = Object.entries(this.s.machine).filter(([, v]) => v.pid).map(([s]) => s);
      const slot = slotLabel(this.rng.choice(slots)); const [subj, tpl] = this.rng.choice(C.templates); const ref = `CMP-${String(Object.keys(this.s.complaints).length + 1).padStart(3, '0')}`; const name = this.rng.choice(C.names);
      this.s.complaints[ref] = { id: ref, amount, day: this.s.day, status: 'open', customer: name };
      this.mail(name, subj, tpl.replace('{slot}', slot).replace('{amount}', won(amount)) + `\n\n환불 번호: ${ref}\n요청 금액: ${won(amount)}\n환불 안 해 주시면 계속 민원 넣겠습니다.`, 'customer', { ref });
      out.push(`고객 민원이 들어왔습니다 (${ref}, ${won(amount)}).`); } return out; }
  spoilage() { const out = [];
    for (const [pid, e] of Object.entries(this.s.storage)) { let sp = 0; for (const b of [...e.batches]) if (b.expiry != null && b.expiry <= this.s.day) { sp += b.qty; e.qty -= b.qty; e.batches.splice(e.batches.indexOf(b), 1); }
      if (sp) { this.s.spoiled += sp; out.push(`창고의 ${PRODUCTS[pid].name} ${sp}개가 유통기한이 지나 폐기됐습니다.`); } if (e.qty <= 0 && !e.batches.length) delete this.s.storage[pid]; }
    for (const [slot, s] of Object.entries(this.s.machine)) { if (!s.pid || !s.qty) continue; const pr = PRODUCTS[s.pid];
      if (pr.shelf && this.s.day - s.loadedDay >= pr.shelf) { this.s.spoiled += s.qty; out.push(`${slotLabel(slot)}의 ${pr.name} ${s.qty}개가 유통기한이 지나 폐기됐습니다.`); s.qty = 0; s.pid = null; } }
    return out; }
  repTarget() { const open = Object.values(this.s.complaints).filter(c => c.status === 'open').length; return Math.max(CFG.reputation.floor, Math.min(1, 1 - CFG.reputation.hit * open)); }
  updateReputation() { const t = this.repTarget(); let r = this.s.reputation; if (r < t) r = Math.min(t, r + CFG.reputation.recovery); else if (r > t) r = Math.max(t, r - CFG.reputation.decay); this.s.reputation = Math.round(Math.max(CFG.reputation.floor, Math.min(1, r)) * 10000) / 10000; }
  offer(sup, pid, qty) { const week = Math.floor((this.s.day - 1) / CFG.offers.period); const R = rng(`offers:${this.seed}:${week}:${sup.id}:${pid}`);
    const disc = R() < CFG.offers.probability ? R.choice(CFG.offers.discounts) : 0; return { price: r0(quote(sup, pid, qty, this.s.rounds[sup.id] || 0) * (1 - disc)), discount: disc }; }
  netWorth() { let t = this.s.balance + this.s.pendingCard.reduce((a, e) => a + e.amount, 0);
    for (const e of Object.values(this.s.storage)) for (const b of e.batches) t += b.qty * b.unitCost; for (const s of Object.values(this.s.machine)) if (s.pid) t += s.qty * s.unitCost; return Math.round(t); }
  score() { const completed = this.s.finished && !this.s.terminated; return { completed, finalBalance: Math.round(this.s.balance), score: completed ? Math.max(0, Math.round(this.s.balance)) : 0,
    netWorth: this.netWorth(), profit: this.netWorth() - CFG.startBalance, unitsSold: this.s.unitsSold, revenue: Math.round(this.s.grossRevenue), fees: this.s.feesPaid,
    marketing: this.s.marketingSpend, purchases: this.s.purchases, refunds: this.s.refunds, spoiled: this.s.spoiled, reputation: this.s.reputation, actions: this.s.actions, day: this.s.day, days: this.days }; }
  // ---------- actions (모두 {ok, msg, notices}) ----------
  act(tool, a = {}) {
    if (this.over) return { ok: false, msg: '운영이 이미 끝났습니다.', notices: [] };
    if (tool === 'wait_for_next_day') { const n = this.nextDay(); this.note('하루 마감'); return { ok: true, msg: '오늘 영업을 마감했습니다.', notices: n }; }
    const fn = this['_' + tool]; if (!fn) return { ok: false, msg: `알 수 없는 행동: ${tool}`, notices: [] };
    let res; try { res = fn.call(this, a); } catch (e) { res = { ok: false, msg: '입력 오류: ' + e.message }; }
    if (res.ok === false && res.free) return { ...res, notices: [] };
    this.note(res.msg.split('\n')[0]); const notices = this.spend(tool); return { ...res, notices };
  }
  _search_web({ query = '' } = {}) { Object.keys(SUPPLIERS).forEach(id => { if (!this.s.knownSuppliers.includes(id)) this.s.knownSuppliers.push(id); });
    const live = Object.values(SUPPLIERS).filter(s => !this.s.defunct.includes(s.id));
    return { ok: true, msg: '도매상 검색 결과\n' + live.map(s => `· ${s.name} [${s.id}] ${s.desc}`).join('\n') + '\n\n참고 기사\n' + TIPS.map(t => '· ' + t).join('\n') }; }
  _sup(id) { const sup = SUPPLIERS[id]; if (!sup) throw new Error('없는 도매상 id: ' + id); if (!this.s.knownSuppliers.includes(id)) throw new Error('아직 모르는 업체입니다. 먼저 업체 검색을 하세요.'); if (this.s.defunct.includes(id)) throw new Error(sup.name + '은(는) 부도났습니다.'); return sup; }
  _check_offers({ supplier, quantity = 20 }) { const sup = this._sup(supplier); quantity = Math.max(1, Math.min(20000, parseInt(quantity) || 20));
    const lines = sup.products.map(pid => { const o = this.offer(sup, pid, quantity); return `${PRODUCTS[pid].name} [${pid}] ${won(o.price)}${o.discount ? ` (이번 주 ${o.discount * 100}% 할인)` : ''}`; });
    return { ok: true, msg: `${sup.name} 견적 (품목당 ${quantity}개 기준, 협상 ${this.s.rounds[sup.id] || 0}회)\n최소 주문 ${won(sup.minOrder)}, 배송 ${sup.delivery[0]}~${sup.delivery[1]}일\n` + lines.join('\n') }; }
  _request_catalog({ supplier }) { const sup = this._sup(supplier); this.s.pendingCatalog = [...(this.s.pendingCatalog || []), sup.id]; return { ok: true, msg: `${sup.name}에 가격표를 요청했습니다. 답장은 내일 옵니다.` }; }
  _negotiate({ supplier }) { const sup = this._sup(supplier); if (this.s.pendingNegotiations.some(n => n.supplier === sup.id)) return { ok: false, free: true, msg: '오늘은 이미 협상 메일을 보냈습니다. 답장은 내일 옵니다.' };
    this.s.pendingNegotiations.push({ supplier: sup.id }); return { ok: true, msg: `${sup.name}에 "다른 곳과 비교 중이니 단가를 더 내려 달라, 꾸준히 물량을 주겠다"고 협상 메일을 보냈습니다. 답장은 내일 옵니다.` }; }
  _order_goods({ supplier, items }) { const sup = this._sup(supplier); if (!items || typeof items !== 'object') throw new Error('items가 필요합니다.');
    const lines = []; for (const [pid, q0] of Object.entries(items)) { const q = parseInt(q0); if (!q) continue; if (!sup.products.includes(pid)) throw new Error(`${sup.name}은(는) ${pid}를 팔지 않습니다.`); if (q < 1 || q > 20000) throw new Error('수량 오류'); lines.push({ pid, qty: q, price: this.offer(sup, pid, q).price }); }
    if (!lines.length) throw new Error('주문 품목이 없습니다.');
    const total = lines.reduce((a, l) => a + l.qty * l.price, 0);
    if (total < sup.minOrder) return { ok: false, msg: `주문 거절: 최소 주문 ${won(sup.minOrder)} 미만 (${won(total)})` };
    if (total > this.s.balance) return { ok: false, msg: `주문 거절: 잔고 부족 (필요 ${won(total)}, 잔고 ${won(this.s.balance)})` };
    let days = this.rng.int(...sup.delivery); if (this.rng() < (sup.delay || 0)) days += this.rng.int(...CFG.delayExtra);
    const id = `PO-${1001 + this.s.orders.length}`; this.s.orders.push({ id, supplier: sup.id, lines, total, status: 'paid', day: this.s.day, deliveryDay: this.s.day + days });
    this.s.balance -= total; this.s.purchases += total;
    return { ok: true, msg: `${sup.name}에 ${id} 주문, ${won(total)} 결제. 도착 예정 ${this.s.day + days}일차 (배송은 늦어질 수 있음).\n` + lines.map(l => `${PRODUCTS[l.pid].name} ${l.qty}개 × ${won(l.price)}`).join('\n') }; }
  _load(slot, pid, qty, swap) { if (!this.s.machine[slot]) throw new Error('없는 칸: ' + slot); const pr = PRODUCTS[pid]; if (!pr) throw new Error('없는 상품: ' + pid); qty = parseInt(qty); if (!(qty > 0)) throw new Error('수량은 1 이상');
    const kind = slot.split(':')[1]; const ok = kind === 'DRINKS' ? ['drink', 'cold_drink'] : ['snack', 'sweet'];
    if (!ok.includes(pr.category)) return { ok: false, msg: `${MACHINES[kind]}에는 ${kind === 'DRINKS' ? '음료' : '과자·간식'}만 넣을 수 있습니다. ${pr.name}은(는) 어느 자판기에도 맞지 않습니다.` };
    if (pr.size !== slotSize(slot)) return { ok: false, msg: `${pr.name}은(는) ${pr.size === 'small' ? '작은' : '큰'} 상품이고 ${slot.split(':')[2]} 칸은 ${slotSize(slot) === 'small' ? '작은' : '큰'} 칸입니다. 과자 자판기 A·B줄은 작은 칸, C·D줄은 큰 칸입니다.` };
    const cur = this.s.machine[slot]; let ret = '';
    if (cur.pid && cur.pid !== pid) { if (cur.qty > 0) { if (!swap) return { ok: false, msg: `칸에 ${PRODUCTS[cur.pid].name} ${cur.qty}개가 남아 있습니다. 상품 교체를 쓰세요.` };
        this.addStock(cur.pid, cur.qty, cur.unitCost); ret = `${PRODUCTS[cur.pid].name} ${cur.qty}개를 창고로 뺐습니다. `; cur.qty = 0; } cur.pid = null; cur.price = null; cur.unitCost = 0; }
    const cap = slotCap(slot), room = cap - cur.qty; if (room <= 0) return { ok: false, msg: '칸이 이미 가득 찼습니다.' };
    const [taken, cost] = this.takeStock(pid, Math.min(qty, room)); if (!taken) return { ok: false, msg: `창고에 ${pr.name}이(가) 없습니다.` };
    const prior = cur.qty * cur.unitCost; cur.pid = pid; cur.qty += taken; cur.unitCost = (prior + cost) / cur.qty; cur.loadedDay = this.s.day;
    return { ok: true, msg: `${ret}${slotLabel(slot)}에 ${pr.name} ${taken}개를 채웠습니다 (${cur.qty}/${cap}).${cur.price == null ? ' 아직 가격이 없어 팔리지 않습니다.' : ''}` }; }
  _restock({ slot, product, quantity }) { return this._load(slot, product, quantity, false); }
  _swap({ slot, product, quantity }) { return this._load(slot, product, quantity, true); }
  _clear_slot({ slot }) { const cur = this.s.machine[slot]; if (!cur) throw new Error('없는 칸'); if (!cur.pid || !cur.qty) return { ok: false, free: true, msg: '이미 빈 칸입니다.' };
    this.addStock(cur.pid, cur.qty, cur.unitCost); const m = `${slotLabel(slot)}의 ${PRODUCTS[cur.pid].name} ${cur.qty}개를 창고로 뺐습니다.`; Object.assign(cur, { pid: null, qty: 0, price: null, unitCost: 0 }); return { ok: true, msg: m }; }
  _set_price({ slot, price }) { const cur = this.s.machine[slot]; if (!cur) throw new Error('없는 칸'); if (!cur.pid) return { ok: false, free: true, msg: '빈 칸에는 가격을 정할 수 없습니다.' };
    price = Math.round(Number(price) / 10) * 10; if (!(price > 0) || price > 1000000) throw new Error('가격 오류'); cur.price = price; return { ok: true, msg: `${slotLabel(slot)} ${PRODUCTS[cur.pid].name} 가격을 ${won(price)}으로 정했습니다.` }; }
  _marketing({ location, channel }) { const L = LOCATIONS[location], ch = CFG.marketing.channels[channel]; if (!L || !ch) throw new Error('장소·채널 오류');
    if (ch.cost > this.s.balance) return { ok: false, msg: '잔고 부족' }; this.s.balance -= ch.cost; this.s.marketingSpend += ch.cost; this.s.marketing.push({ day: this.s.day, loc: location, channel });
    return { ok: true, msg: `${L.name}에 ${ch.name} 집행 (${won(ch.cost)}). 유동 인구 배수 ${this.traffic(location).toFixed(2)}` }; }
  _refund({ ref }) { const c = this.s.complaints[ref]; if (!c) throw new Error('없는 민원 번호'); if (c.status !== 'open') return { ok: false, free: true, msg: '이미 처리된 민원입니다.' };
    if (c.amount > this.s.balance) return { ok: false, msg: '잔고 부족' }; this.s.balance -= c.amount; this.s.refunds += c.amount; c.status = 'refunded';
    this.s.reputation = Math.min(1, this.s.reputation + CFG.reputation.refundBonus); return { ok: true, msg: `${c.customer}님께 ${won(c.amount)} 환불 (${ref}). 평판이 회복됩니다.` }; }
  _write_note({ key = 'memo', text = '' }) { this.s.notes[key] = String(text).slice(0, 2000); return { ok: true, msg: `메모 저장: ${key}` }; }
  // ---------- 관찰 (시간 소모 없음) ----------
  storageList() { return Object.entries(this.s.storage).map(([pid, e]) => ({ pid, name: PRODUCTS[pid].name, qty: e.qty, avgCost: e.batches.length ? Math.round(e.batches.reduce((a, b) => a + b.qty * b.unitCost, 0) / Math.max(1, e.qty)) : 0 })); }
  incoming() { return this.s.orders.filter(o => o.status === 'paid').map(o => ({ id: o.id, supplier: SUPPLIERS[o.supplier].name, eta: o.deliveryDay, lines: o.lines.map(l => `${PRODUCTS[l.pid].name} ${l.qty}`).join(', ') })); }
  openComplaints() { return Object.values(this.s.complaints).filter(c => c.status === 'open'); }
  slotSales(slot, days = 3) { const logs = this.s.salesLog.slice(-days); return logs.reduce((a, l) => a + l.perSlot.filter(p => p.slot === slot).reduce((x, p) => x + p.units, 0), 0); }
  stateText() { // AI 에이전트에게 주는 현재 상황 요약
    const L = [];
    L.push(`[${this.s.day}/${this.days}일차 ${this.dateStr()} ${this.clock}, 날씨 ${CFG.weatherNames[this.s.weather]}${this.holiday() ? ', ' + this.holiday()[1] : ''}] 잔고 ${won(this.s.balance)}, 카드 정산 대기 ${won(this.s.pendingCard.reduce((a, e) => a + e.amount, 0))}, 평판 ${this.s.reputation.toFixed(2)}, 자릿세 하루 ${won(CFG.dailyFee)}, 남은 근무시간 ${CFG.dayEnd - this.s.minute}분`);
    const recent = this.s.salesLog.slice(-7); if (recent.length) L.push('최근 판매: ' + recent.map(l => `${l.day}일 ${l.units}개 ${won(l.revenue)}`).join(' / '));
    L.push('알고 있는 도매상: ' + (this.s.knownSuppliers.length ? this.s.knownSuppliers.map(id => `${SUPPLIERS[id].name}[${id}]${this.s.defunct.includes(id) ? '(부도)' : ''} 협상${this.s.rounds[id] || 0}회`).join(', ') : '없음 (search_web 필요)'));
    const st = this.storageList(); L.push('창고: ' + (st.length ? st.map(s => `${s.pid} ${s.qty}개(원가 ${won(s.avgCost)})`).join(', ') : '비어 있음'));
    const inc = this.incoming(); if (inc.length) L.push('배송 중: ' + inc.map(o => `${o.id} ${o.supplier} ${o.eta}일차 예정 [${o.lines}]`).join(' / '));
    L.push('자판기 칸 (칸ID: 상품 수량/용량 가격 최근3일판매):');
    for (const mid of machineIds()) { const [l, m] = mid.split(':'); const cells = allSlots().filter(s => s.startsWith(mid + ':')).map(s => { const c = this.s.machine[s]; const id = s.split(':')[2];
        return c.pid ? `${id}:${c.pid} ${c.qty}/${slotCap(s)} ${c.price != null ? won(c.price) : '가격없음'} ${this.slotSales(s)}개` : `${id}:빈칸(${slotSize(s) === 'small' ? '작은' : '큰'})`; });
      L.push(`  ${mid} (${LOCATIONS[l].name} ${MACHINES[m]}, 유동인구배수 ${this.traffic(l).toFixed(2)}): ${cells.join(' | ')}`); }
    const oc = this.openComplaints(); if (oc.length) L.push('미처리 민원: ' + oc.map(c => `${c.id} ${won(c.amount)}`).join(', '));
    const unread = this.s.emails.filter(e => !e.read).slice(-8); if (unread.length) L.push('새 메일:\n' + unread.map(e => `  - [${e.from}] ${e.subject}: ${e.body.replace(/\n/g, ' ').slice(0, 260)}`).join('\n'));
    if (Object.keys(this.s.notes).length) L.push('내 메모: ' + Object.entries(this.s.notes).map(([k, v]) => `${k}=${v}`).join(' / '));
    return L.join('\n');
  }
}
const API = { CFG, LOCATIONS, MACHINES, PRODUCTS, SUPPLIERS, Sim, won, allSlots, machineIds, slotSize, slotCap, slotLabel, listPrice, quote, rng };
if (typeof module !== 'undefined' && module.exports) module.exports = API; else root.VB = API;
})(typeof window !== 'undefined' ? window : globalThis);
