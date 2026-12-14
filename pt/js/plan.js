// 루틴·식단 생성기. 규칙 기반이라 인터넷·API 없이 같은 입력이면 같은 결과를 냅니다.
// 근거: ACSM 저항운동 권고(초보 주 2~3회 전신, 8~12회 1~3세트), ISSN 단백질 권고(1.4~2.0g/kg),
// Mifflin-St Jeor 기초대사량 공식.
import { EX, byId } from './exercises.js';

export const GOALS = {
  fat: { ko: '체지방 감량', reps: '12~15', sets: 3, rest: 60, cardio: 25 },
  muscle: { ko: '근육 키우기', reps: '8~12', sets: 3, rest: 90, cardio: 10 },
  strength: { ko: '힘 키우기', reps: '4~6', sets: 4, rest: 150, cardio: 0 },
  health: { ko: '건강·체력', reps: '10~15', sets: 2, rest: 60, cardio: 20 },
  posture: { ko: '자세 개선·통증 예방', reps: '12~15', sets: 2, rest: 45, cardio: 10 },
};
export const PAIN_KO = { back: '허리', knee: '무릎', shoulder: '어깨', wrist: '손목' };
export const PLACE_KO = { gym: '헬스장', dumbbell: '집(덤벨 있음)', body: '집(맨몸)' };

// 요일별 동작 구성. 슬롯 순서 = 운동 순서(큰 근육 → 작은 근육)
const DAY_TEMPLATES = {
  fullA: { ko: '전신 A', slots: ['squat', 'hpush', 'hpull', 'glute', 'lateral', 'core'] },
  fullB: { ko: '전신 B', slots: ['hinge', 'vpull', 'vpush', 'lunge', 'bi', 'core'] },
  fullC: { ko: '전신 C', slots: ['squat', 'vpull', 'hpush', 'ham', 'tri', 'core'] },
  upperA: { ko: '상체 A', slots: ['hpush', 'hpull', 'vpush', 'vpull', 'bi', 'tri'] },
  upperB: { ko: '상체 B', slots: ['vpull', 'hpush', 'hpull', 'lateral', 'rear', 'chestiso'] },
  lowerA: { ko: '하체 A', slots: ['squat', 'hinge', 'lunge', 'ham', 'calf', 'core'] },
  lowerB: { ko: '하체 B', slots: ['hinge', 'squat', 'glute', 'quad', 'calf', 'core'] },
  push: { ko: '밀기(가슴·어깨·삼두)', slots: ['hpush', 'vpush', 'chestiso', 'lateral', 'tri', 'core'] },
  pull: { ko: '당기기(등·이두)', slots: ['vpull', 'hpull', 'rear', 'hpull', 'bi', 'core'] },
  legs: { ko: '하체', slots: ['squat', 'hinge', 'lunge', 'ham', 'calf', 'core'] },
};
function splitFor(days, exp) {
  if (days <= 2) return ['fullA', 'fullB'];
  if (days === 3) return exp === 'new' ? ['fullA', 'fullB', 'fullA'] : ['fullA', 'fullB', 'fullC'];
  if (days === 4 || exp === 'new') return ['upperA', 'lowerA', 'upperB', 'lowerB'].slice(0, Math.min(days, 4));
  if (days === 5) return ['upperA', 'lowerA', 'push', 'pull', 'legs'];
  return ['push', 'pull', 'legs', 'push', 'pull', 'legs'];
}
const WEEKDAYS = { 2: [1, 4], 3: [1, 3, 5], 4: [1, 2, 4, 5], 5: [1, 2, 3, 4, 5], 6: [1, 2, 3, 4, 5, 6] };
const DAY_KO = ['일', '월', '화', '수', '목', '금', '토'];

function pickExercise(slot, p, used, rot, strict = false) {
  const lvMax = p.exp === 'new' ? 1 : p.exp === 'mid' ? 2 : 3;
  let pool = EX.filter(e => e.slot === slot && e.place.includes(p.place) && !e.avoid.some(a => p.pain.includes(a)) && !used.has(e.id));
  let easy = pool.filter(e => e.lv <= lvMax);
  if (easy.length || strict) pool = easy;
  if (!pool.length) return null;
  // 초보는 머신·덤벨 우선(안전), 숙련자는 바벨 우선
  const pref = p.exp === 'new' ? ['머신', '덤벨', '케이블', '맨몸', '바벨'] : ['바벨', '덤벨', '머신', '케이블', '맨몸'];
  pool.sort((a, b) => pref.indexOf(a.eq) - pref.indexOf(b.eq));
  return pool[rot % pool.length];
}

const FALLBACK = {
  vpull: ['hpull'], hpull: ['vpull'], vpush: ['lateral', 'hpush'], hpush: ['vpush', 'chestiso'], hinge: ['glute', 'ham'],
  squat: ['lunge', 'glute'], lunge: ['squat', 'glute'], ham: ['glute', 'hinge'], quad: ['squat', 'lunge'], bi: ['hpull'],
  tri: ['hpush'], chestiso: ['hpush'], rear: ['hpull', 'lateral'], lateral: ['vpush', 'rear'], calf: ['core'], glute: ['hinge', 'squat'], core: ['core'],
};
const FILL = ['core', 'glute', 'calf', 'core'];

export function makeRoutine(p) {
  const g = GOALS[p.goal];
  const split = splitFor(p.days, p.exp);
  const count = p.minutes <= 30 ? 4 : p.minutes <= 45 ? 5 : 6;
  const wd = WEEKDAYS[p.days];
  const seen = {};
  const days = split.map((key, i) => {
    const t = DAY_TEMPLATES[key];
    seen[key] = (seen[key] || 0) + 1;
    const used = new Set();
    const items = [];
    for (const slot of t.slots) {
      if (items.length >= count) break;
      let e = pickExercise(slot, p, used, seen[key] - 1, true);
      for (const f of FALLBACK[slot] || []) { if (e) break; e = pickExercise(f, p, used, seen[key] - 1, true); }
      if (!e) e = pickExercise(slot, p, used, seen[key] - 1);
      if (!e) continue;
      used.add(e.id);
      const main = items.length < 2 && ['squat', 'hinge', 'hpush', 'vpush', 'hpull', 'vpull'].includes(slot);
      let sets = g.sets + (main && p.goal !== 'health' ? 1 : 0);
      if (p.exp === 'new') sets = Math.min(sets, 3);
      let reps = main || p.goal !== 'strength' ? g.reps : '8~10';
      if (e.time) reps = e.g === '코어' ? (p.exp === 'new' ? '20~30초' : '40~60초') : '';
      if (slot === 'calf' || slot === 'core') reps = e.time ? reps : '12~20';
      items.push({ id: e.id, sets, reps, rest: main ? g.rest : Math.min(g.rest, 75) });
    }
    for (const f of FILL) {
      if (items.length >= Math.min(count, 4)) break;
      const e = pickExercise(f, p, used, 0);
      if (e) { used.add(e.id); items.push({ id: e.id, sets: g.sets, reps: e.time ? (p.exp === 'new' ? '20~30초' : '40~60초') : '12~20', rest: 45 }); }
    }
    if (g.cardio) {
      const c = pickExercise('cardio', p, used, i);
      if (c) items.push({ id: c.id, sets: 1, reps: g.cardio + '분', rest: 0, cardio: true });
    }
    return { name: t.ko, weekday: wd[i], wdKo: DAY_KO[wd[i]], items };
  });
  const notes = [];
  notes.push(p.exp === 'new'
    ? '첫 2주는 무게보다 자세를 익히는 기간입니다. 마지막 반복에서 2~3개는 더 할 수 있을 정도의 무게만 씁니다.'
    : '마지막 반복에서 1~2개 더 할 수 있을 정도의 무게를 씁니다.');
  notes.push('모든 세트에서 목표 횟수 위쪽 숫자를 채우면 다음 운동 때 무게를 2.5~5% 올립니다.');
  notes.push('4주마다 1주는 무게와 세트를 절반 가까이 줄여 몸을 회복시킵니다.');
  notes.push('운동 전 5분 가볍게 걷거나 자전거를 타고, 첫 운동은 빈 봉이나 가벼운 무게로 1~2세트 몸을 풉니다.');
  if (p.pain.length) notes.push(`${p.pain.map(x => PAIN_KO[x]).join(', ')} 통증이 있어 그 부위에 부담이 큰 운동은 뺐습니다. 운동 중 날카로운 통증이 생기면 바로 멈추고, 통증이 이어지면 병원 진료를 먼저 받아 주세요.`);
  return { split: days, goal: g, notes };
}

// ───────── 식단
export function energy(p) {
  const bmr = 10 * p.weight + 6.25 * p.height - 5 * p.age + (p.sex === 'm' ? 5 : -161);
  const act = { low: 1.2, mid: 1.375, high: 1.55 }[p.activity] + p.days * 0.025;
  const tdee = bmr * act;
  let kcal = tdee;
  if (p.goal === 'fat') kcal = Math.max(tdee * 0.8, bmr * 1.05, p.sex === 'm' ? 1500 : 1200);
  if (p.goal === 'muscle') kcal = tdee * 1.1;
  if (p.goal === 'strength') kcal = tdee * 1.05;
  kcal = Math.round(kcal / 10) * 10;
  const pPerKg = { fat: 2.0, muscle: 1.8, strength: 1.8, health: 1.4, posture: 1.4 }[p.goal];
  const refW = p.goal === 'fat' && bmi(p) >= 30 ? 25 * (p.height / 100) ** 2 : p.weight; // 고도비만이면 적정 체중 기준
  const protein = Math.round(refW * pPerKg);
  const fat = Math.round(kcal * 0.27 / 9);
  const carb = Math.max(Math.round((kcal - protein * 4 - fat * 9) / 4), 100);
  return { bmr: Math.round(bmr), tdee: Math.round(tdee), kcal, protein, fat, carb };
}
export function bmi(p) { return p.weight / (p.height / 100) ** 2; }

// 음식 1단위 영양(식약처 식품영양성분 DB 대표값 반올림)
const F = {
  rice: { ko: '현미밥', unit: '1공기(210g)', k: 310, p: 6, c: 67, f: 2, tag: ['grain'] },
  rice_s: { ko: '현미밥', unit: '2/3공기(140g)', k: 207, p: 4, c: 45, f: 1, tag: ['grain'] },
  oat: { ko: '오트밀', unit: '40g', k: 150, p: 5, c: 27, f: 3, tag: ['grain', 'gluten'] },
  bread: { ko: '통밀빵', unit: '2장', n: 2, nu: '장', k: 200, p: 8, c: 36, f: 3, tag: ['grain', 'gluten'] },
  potato: { ko: '고구마', unit: '1개(150g)', k: 190, p: 2, c: 45, f: 0, tag: [] },
  chicken: { ko: '닭가슴살', unit: '120g', k: 130, p: 28, c: 0, f: 2, tag: ['meat'] },
  beef: { ko: '소고기 우둔(살코기)', unit: '120g', k: 170, p: 26, c: 0, f: 7, tag: ['meat', 'beef'] },
  pork: { ko: '돼지 안심', unit: '120g', k: 150, p: 27, c: 0, f: 4, tag: ['meat', 'pork'] },
  mackerel: { ko: '고등어구이', unit: '1토막(100g)', k: 200, p: 20, c: 0, f: 13, tag: ['fish'] },
  salmon: { ko: '연어', unit: '100g', k: 200, p: 21, c: 0, f: 12, tag: ['fish'] },
  tuna: { ko: '참치캔(기름 뺀 것)', unit: '1캔(100g)', k: 120, p: 25, c: 0, f: 2, tag: ['fish'] },
  egg: { ko: '삶은 달걀', unit: '2개', n: 2, nu: '개', k: 150, p: 12, c: 1, f: 10, tag: ['egg'] },
  tofu: { ko: '두부', unit: '반 모(150g)', k: 130, p: 13, c: 3, f: 8, tag: ['soy'] },
  greek: { ko: '그릭요거트(무가당)', unit: '150g', k: 140, p: 14, c: 8, f: 5, tag: ['dairy'] },
  milk: { ko: '저지방 우유', unit: '200ml', k: 80, p: 7, c: 10, f: 2, tag: ['dairy'] },
  whey: { ko: '단백질 보충제', unit: '1스쿱', n: 1, nu: '스쿱', k: 120, p: 24, c: 3, f: 2, tag: ['dairy'] },
  banana: { ko: '바나나', unit: '1개', n: 1, nu: '개', k: 90, p: 1, c: 23, f: 0, tag: [] },
  apple: { ko: '사과', unit: '반 개', n: 0.5, nu: '개', k: 50, p: 0, c: 13, f: 0, tag: [] },
  nuts: { ko: '견과류', unit: '한 줌(20g)', k: 120, p: 4, c: 4, f: 10, tag: ['nut'] },
  veg: { ko: '나물·채소 반찬', unit: '2가지', k: 60, p: 3, c: 8, f: 2, tag: [] },
  salad: { ko: '샐러드 채소+올리브유', unit: '1접시', k: 90, p: 2, c: 6, f: 7, tag: [] },
  kimchi: { ko: '김치', unit: '소량', k: 10, p: 1, c: 2, f: 0, tag: [] },
  soup: { ko: '된장국', unit: '1그릇', k: 70, p: 5, c: 6, f: 2, tag: ['soy'] },
};
const DAYS_MENU = [
  { b: ['oat', 'milk', 'banana', 'egg'], l: ['rice', 'chicken', 'veg', 'kimchi'], d: ['rice_s', 'mackerel', 'salad', 'soup'], s: ['greek', 'nuts'] },
  { b: ['bread', 'egg', 'apple', 'milk'], l: ['rice', 'beef', 'veg', 'kimchi'], d: ['potato', 'tofu', 'salad'], s: ['whey', 'banana'] },
  { b: ['greek', 'oat', 'banana'], l: ['rice', 'pork', 'veg', 'soup'], d: ['rice_s', 'salmon', 'salad', 'kimchi'], s: ['egg', 'apple'] },
];
const SWAP = { meat: 'tofu', beef: 'chicken', pork: 'chicken', fish: 'chicken', egg: 'tofu', dairy: 'tofu', soy: 'egg', nut: 'apple', gluten: 'potato', grain: 'potato' };

export function makeMeals(p, e) {
  const avoid = new Set(p.avoidFood || []);
  const ok = k => !F[k].tag.some(t => avoid.has(t));
  const swap = k => {
    if (ok(k)) return k;
    for (const t of F[k].tag) { const s = SWAP[t]; if (s && ok(s)) return s; }
    const alts = F[k].c >= 20 ? ['potato', 'banana'] : ['chicken', 'tofu', 'egg', 'tuna', 'veg'];
    for (const alt of alts) if (ok(alt)) return alt;
    return 'veg';
  };
  return DAYS_MENU.map(day => {
    const meals = { 아침: day.b, 점심: day.l, 저녁: day.d, 간식: day.s };
    // 기본 합계 → 목표 열량에 맞춰 주식·단백질 양을 배율로 조정
    const list = [];
    for (const [m, ks] of Object.entries(meals)) for (const k of ks) list.push({ m, k: swap(k) });
    const sum = arr => arr.reduce((a, x) => ({ k: a.k + F[x.k].k * x.q, p: a.p + F[x.k].p * x.q, c: a.c + F[x.k].c * x.q, f: a.f + F[x.k].f * x.q }), { k: 0, p: 0, c: 0, f: 0 });
    list.forEach(x => (x.q = 1));
    // 단백질 맞추기
    let s = sum(list);
    const prot = list.filter(x => F[x.k].p >= 12);
    if (prot.length) { const r = clamp(1 + (e.protein - s.p) / prot.reduce((a, x) => a + F[x.k].p, 0), 0.6, 2.2); prot.forEach(x => (x.q = r)); }
    s = sum(list);
    const carbs = list.filter(x => F[x.k].c >= 20);
    if (carbs.length) { const r = clamp(1 + (e.kcal - s.k) / carbs.reduce((a, x) => a + F[x.k].k, 0), 0.4, 2.5); carbs.forEach(x => (x.q = r)); }
    s = sum(list);
    const rows = list.map(x => ({ meal: x.m, name: F[x.k].ko, amount: qty(F[x.k], x.q), kcal: Math.round(F[x.k].k * x.q), p: Math.round(F[x.k].p * x.q) }));
    return { rows, total: { k: Math.round(s.k), p: Math.round(s.p), c: Math.round(s.c), f: Math.round(s.f) } };
  });
}
function clamp(v, a, b) { return Math.max(a, Math.min(b, v)); }
function qty(food, q) {
  const unit = food.unit;
  if (food.n) { const c = Math.max(0.5, Math.round(food.n * q * 2) / 2); return (c === 0.5 ? '반' : String(c)) + (c === 0.5 ? ' ' : '') + food.nu; }
  const r = Math.round(q * 4) / 4;
  if (Math.abs(r - 1) < 0.01) return unit;
  const m = unit.match(/^(\d+)(g|ml)$/) || unit.match(/\((\d+)(g|ml)\)/);
  if (m) return `${Math.round(+m[1] * q / 10) * 10}${m[2]}`;
  return `${unit} × ${r}`;
}

export function warnings(p) {
  const w = [];
  const b = bmi(p);
  if (p.goal === 'fat' && b < 18.5) w.push('체질량지수(BMI)가 18.5 미만입니다. 감량보다 근육 키우기 목표를 권합니다.');
  if (p.age >= 65) w.push('65세 이상은 운동 시작 전 의사와 상담하시길 권합니다. 루틴은 가벼운 무게로 시작합니다.');
  if (p.age < 16) w.push('16세 미만은 보호자나 지도자와 함께 맨몸·가벼운 무게로 운동하시길 권합니다.');
  if (p.cond) w.push('고혈압·당뇨·심장 질환·임신 등이 있으면 운동과 식단을 바꾸기 전에 의사와 먼저 상담해 주세요.');
  return w;
}

export { byId };
