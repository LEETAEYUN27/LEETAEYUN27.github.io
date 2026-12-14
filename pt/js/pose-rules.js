// 자세 판정 엔진. 구조(상태 기계 + 자세 경고 + 반복 점수)는 yakupzengin/fitness-trainer-pose-estimation(MIT)의
// BaseExercise 를 브라우저용으로 옮긴 것이고, 각도 기준과 경고 문구는 한국어 코칭에 맞게 다시 정했습니다.
// 입력: MediaPipe Pose Landmarker 의 이미지 좌표(lm, 0~1)와 월드 좌표(wl, 미터).

const P = { nose: 0, lear: 7, rear: 8, ls: 11, rs: 12, le: 13, re: 14, lw: 15, rw: 16, lh: 23, rh: 24, lk: 25, rk: 26, la: 27, ra: 28, lheel: 29, rheel: 30, lt: 31, rt: 32 };
const SIDE = {
  L: { sh: P.ls, el: P.le, wr: P.lw, hip: P.lh, kn: P.lk, an: P.la, heel: P.lheel, toe: P.lt, ear: P.lear },
  R: { sh: P.rs, el: P.re, wr: P.rw, hip: P.rh, kn: P.rk, an: P.ra, heel: P.rheel, toe: P.rt, ear: P.rear },
};

export function angle3(a, b, c) {
  const v1 = [a.x - b.x, a.y - b.y, (a.z || 0) - (b.z || 0)];
  const v2 = [c.x - b.x, c.y - b.y, (c.z || 0) - (b.z || 0)];
  const d = v1[0] * v2[0] + v1[1] * v2[1] + v1[2] * v2[2];
  const n = Math.hypot(...v1) * Math.hypot(...v2) || 1e-9;
  return (Math.acos(Math.max(-1, Math.min(1, d / n))) * 180) / Math.PI;
}
// 벡터 a→b 가 수직(위쪽)과 이루는 각도. y 는 아래로 증가.
export function leanFromVertical(a, b) {
  const v = [b.x - a.x, b.y - a.y, (b.z || 0) - (a.z || 0)];
  const n = Math.hypot(...v) || 1e-9;
  return (Math.acos(Math.max(-1, Math.min(1, -v[1] / n))) * 180) / Math.PI;
}
const dist2 = (a, b) => Math.hypot(a.x - b.x, a.y - b.y);

// 한 프레임에서 쓰는 값 묶음
export function frameContext(lm, wl, aspect = 1) {
  // 이미지 좌표를 가로세로 비율 보정 (x 를 화면 비율만큼 늘림)
  const img = lm.map(p => ({ x: p.x * aspect, y: p.y, z: 0, v: p.visibility ?? 1 }));
  const w = wl && wl.length ? wl.map(p => ({ x: p.x, y: p.y, z: p.z })) : img;
  const vis = i => img[i].v;
  const sideScore = s => ['sh', 'el', 'wr', 'hip', 'kn', 'an'].reduce((a, k) => a + vis(SIDE[s][k]), 0);
  const side = sideScore('L') >= sideScore('R') ? 'L' : 'R';
  const torso = (dist2(img[P.ls], img[P.lh]) + dist2(img[P.rs], img[P.rh])) / 2 || 1e-6;
  // 어깨선이 카메라 깊이 방향으로 얼마나 돌아가 있는지(월드 좌표)로 정면·측면 판단
  const sv = [w[P.rs].x - w[P.ls].x, w[P.rs].z - w[P.ls].z];
  const yaw = (Math.atan2(Math.abs(sv[1]), Math.abs(sv[0])) * 180) / Math.PI;
  const view = yaw > 55 ? 'side' : yaw < 35 ? 'front' : 'angled';
  return { img, w, side, S: SIDE[side], O: SIDE[side === 'L' ? 'R' : 'L'], vis, torso, view };
}

const A = (c, s, k1, k2, k3) => angle3(c.w[s[k1]], c.w[s[k2]], c.w[s[k3]]);
const bothVisible = (c, keys) => keys.every(k => c.vis(SIDE.L[k]) > 0.5 && c.vis(SIDE.R[k]) > 0.5);

// ───────── 운동별 규칙
// metric: 반복을 세는 값. dir 'down' = 값이 줄어드는 쪽이 목표(스쿼트 무릎 각도), 'up' = 늘어나는 쪽이 목표
// start/mid/target: 시작 구간, 움직임 인정 구간, 목표 구간 경계
// need: 보여야 하는 관절, view: 권장 촬영 방향
// stats: 반복 중 최대·최소를 모을 값, frame: 프레임 경고(지속되면 기록), rep: 반복이 끝났을 때 평가
export const RULES = {
  squat: {
    view: 'side', need: ['sh', 'hip', 'kn', 'an'], dir: 'down', start: 155, mid: 135, target: 102, minDur: 0.7,
    guide: '휴대폰을 옆쪽 2~3m 거리, 무릎 높이에 두고 몸 전체가 나오게 서 주세요.',
    metric: c => A(c, c.S, 'hip', 'kn', 'an'),
    stats: c => ({ lean: leanFromVertical(c.w[c.S.hip], c.w[c.S.sh]), heel: c.img[c.S.heel].y, valg: valgus(c) }),
    rep: (st, base, c) => {
      const out = [];
      if (st.min.m > 102) out.push(['depth', '조금 더 앉아 주세요. 허벅지가 바닥과 평행할 때까지 내려갑니다.']);
      if (c.view !== 'front' && st.max.lean > 58) out.push(['lean', '상체가 많이 숙여졌어요. 가슴을 세우고 엉덩이와 무릎을 함께 굽혀 주세요.']);
      if (base.heel != null && base.heel - st.min.heel > 0.09 * base.torso) out.push(['heel', '뒤꿈치가 들려요. 체중을 발바닥 가운데에 두세요.']);
      if (c.view === 'front' && st.min.valg < 0.8) out.push(['valgus', '무릎이 안으로 모여요. 무릎을 발끝 방향으로 밀어 주세요.']);
      return out;
    },
  },
  deadlift: {
    view: 'side', need: ['sh', 'hip', 'kn', 'an', 'wr'], dir: 'down', start: 155, mid: 140, target: 125, minDur: 0.9,
    guide: '휴대폰을 옆쪽 2~3m 거리에 두고 머리부터 발끝, 바벨까지 모두 나오게 해 주세요.',
    metric: c => A(c, c.S, 'sh', 'hip', 'kn'),
    stats: c => ({
      bar: Math.abs(c.img[c.S.wr].x - (c.img[c.S.an].x + c.img[c.S.toe].x) / 2) / c.torso,
      back: backLean(c),
      knee: A(c, c.S, 'hip', 'kn', 'an'),
    }),
    rep: (st, base) => {
      const out = [];
      if (st.max.bar > 0.45) out.push(['bar', '바가 몸에서 멀어져요. 바를 다리에 붙여 끌어올려 주세요.']);
      if (st.min.back < -0.2) out.push(['hyper', '맨 위에서 허리를 뒤로 젖히지 마세요. 엉덩이를 조이며 똑바로 서면 끝입니다.']);
      return out;
    },
  },
  lunge: {
    view: 'side', need: ['hip', 'kn', 'an'], dir: 'down', start: 150, mid: 130, target: 105, minDur: 0.7, both: true,
    guide: '휴대폰을 옆쪽 2~3m 거리에 두고 몸 전체가 나오게 서 주세요.',
    metric: c => Math.min(A(c, SIDE.L, 'hip', 'kn', 'an'), A(c, SIDE.R, 'hip', 'kn', 'an')),
    stats: c => ({ lean: leanFromVertical(c.w[c.S.hip], c.w[c.S.sh]) }),
    rep: st => {
      const out = [];
      if (st.min.m > 105) out.push(['depth', '조금 더 내려가 주세요. 뒷무릎이 바닥에 닿기 직전까지입니다.']);
      if (st.max.lean > 30) out.push(['lean', '상체가 앞으로 쏠려요. 몸통을 세운 채 수직으로 내려가 주세요.']);
      return out;
    },
  },
  pushup: {
    view: 'side', need: ['sh', 'el', 'wr', 'hip', 'an'], dir: 'down', start: 150, mid: 130, target: 100, minDur: 0.6,
    guide: '휴대폰을 옆쪽 바닥에 1.5~2m 거리로 세워 머리부터 발끝까지 나오게 해 주세요.',
    ready: c => leanFromVertical(c.w[c.S.hip], c.w[c.S.sh]) > 55 || '엎드려 푸시업 자세를 잡아 주세요.',
    metric: c => A(c, c.S, 'sh', 'el', 'wr'),
    stats: c => ({ line: A(c, c.S, 'sh', 'hip', 'an'), sag: hipOffset(c) }),
    frame: [
      { id: 'sag', test: c => A(c, c.S, 'sh', 'hip', 'an') < 160 && hipOffset(c) > 0, msg: '엉덩이가 처져요. 배와 엉덩이에 힘을 주세요.' },
      { id: 'pike', test: c => A(c, c.S, 'sh', 'hip', 'an') < 160 && hipOffset(c) < 0, msg: '엉덩이가 너무 들렸어요. 몸을 일직선으로 만들어 주세요.' },
    ],
    rep: st => (st.min.m > 100 ? [['depth', '가슴을 바닥 가까이까지 내려 주세요.']] : []),
  },
  press: {
    view: 'front', need: ['sh', 'el', 'wr', 'hip'], dir: 'up', start: 100, mid: 120, target: 142, minDur: 0.6,
    guide: '휴대폰을 정면 2~3m 거리에 두고 상체와 머리 위 공간까지 나오게 해 주세요.',
    metric: c => armAngle(c, 'sh', 'el', 'wr'),
    stats: c => ({ back: backLean(c), knee: c.vis(c.S.kn) > 0.5 && c.vis(c.S.an) > 0.5 ? A(c, c.S, 'hip', 'kn', 'an') : 90, uneven: bothVisible(c, ['wr']) ? Math.abs(c.img[P.lw].y - c.img[P.rw].y) / c.torso : 0, wr: Math.min(c.img[P.lw].y, c.img[P.rw].y) - c.img[P.nose].y }),
    rep: st => {
      const out = [];
      if (st.min.wr > 0) out.push(['top', '머리 위까지 팔을 끝까지 뻗어 주세요.']);
      if (st.min.knee > 140 && st.min.back < -0.26) out.push(['lean', '허리를 뒤로 젖히지 마세요. 배와 엉덩이에 힘을 주세요.']);
      if (st.max.uneven > 0.25) out.push(['uneven', '양팔 높이를 맞춰 주세요.']);
      return out;
    },
  },
  lateral: {
    view: 'front', need: ['sh', 'el', 'hip'], dir: 'up', start: 30, mid: 50, target: 72, minDur: 1.0,
    guide: '휴대폰을 정면 2~3m 거리에 두고 양팔을 벌려도 화면에 다 나오게 서 주세요.',
    metric: c => armAngle(c, 'hip', 'sh', 'el'),
    stats: c => ({ lean: leanFromVertical(c.w[c.S.hip], c.w[c.S.sh]), shrug: (dist2(c.img[P.lear], c.img[P.ls]) + dist2(c.img[P.rear], c.img[P.rs])) / 2 / c.torso }),
    rep: (st, base, c, dur) => {
      const out = [];
      if (st.max.m > 112) out.push(['high', '어깨 높이까지만 올려 주세요. 더 올리면 승모근으로 들게 됩니다.']);
      if (base.shrug && st.min.shrug < base.shrug * 0.62) out.push(['shrug', '어깨를 으쓱하지 마세요. 어깨를 귀에서 멀리 내립니다.']);
      if (st.max.lean - st.min.lean > 10) out.push(['swing', '몸을 흔들어 반동을 쓰지 마세요. 무게를 줄여도 괜찮습니다.']);
      if (dur < 1.4) out.push(['tempo', '조금 더 천천히, 특히 내릴 때 2초에 걸쳐 내려 주세요.']);
      return out;
    },
  },
  curl: {
    view: 'side', need: ['sh', 'el', 'wr'], dir: 'down', start: 135, mid: 115, target: 85, minDur: 0.7,
    guide: '휴대폰을 옆쪽 또는 정면 2m 거리에 두고 상체가 모두 나오게 서 주세요.',
    metric: c => Math.min(...['L', 'R'].filter(s => c.vis(SIDE[s].el) > 0.5 && c.vis(SIDE[s].wr) > 0.5).map(s => Math.min(A(c, SIDE[s], 'sh', 'el', 'wr'), angle3(c.img[SIDE[s].sh], c.img[SIDE[s].el], c.img[SIDE[s].wr]))).concat([180])),
    stats: c => ({ arm: leanFromVertical(c.w[c.S.el], c.w[c.S.sh]), lean: leanFromVertical(c.w[c.S.hip], c.w[c.S.sh]) }),
    rep: (st, base, c, dur) => {
      const out = [];
      if (st.max.arm > 35) out.push(['elbow', '팔꿈치가 앞으로 나가요. 팔꿈치를 옆구리에 고정해 주세요.']);
      if (st.max.lean - st.min.lean > 12) out.push(['swing', '상체 반동을 쓰지 마세요. 무게를 줄여도 괜찮습니다.']);
      if (st.min.m > 85) out.push(['top', '끝까지 감아올려 주세요.']);
      if (dur < 1.2) out.push(['tempo', '내릴 때 천천히 버텨 주세요.']);
      return out;
    },
  },
  row: {
    view: 'side', need: ['sh', 'el', 'wr', 'hip'], dir: 'down', start: 145, mid: 125, target: 110, minDur: 0.6,
    guide: '휴대폰을 옆쪽 2~3m 거리에 두고 몸 전체가 나오게 해 주세요.',
    ready: c => { const l = leanFromVertical(c.w[c.S.hip], c.w[c.S.sh]); return (l > 25 && l < 105) || '엉덩이를 뒤로 빼서 상체를 45도 정도 숙여 주세요.'; },
    metric: c => A(c, c.S, 'sh', 'el', 'wr'),
    stats: c => ({ lean: leanFromVertical(c.w[c.S.hip], c.w[c.S.sh]) }),
    rep: st => {
      const out = [];
      if (st.max.lean - st.min.lean > 15) out.push(['rise', '당길 때 상체가 들려요. 상체 각도를 고정해 주세요.']);
      if (st.min.m > 110) out.push(['range', '팔꿈치를 더 뒤로 보내 끝까지 당겨 주세요.']);
      return out;
    },
  },
  bridge: {
    view: 'side', need: ['sh', 'hip', 'kn'], dir: 'up', start: 145, mid: 155, target: 166, minDur: 0.6,
    guide: '휴대폰을 옆쪽 바닥에 2m 거리로 세워 어깨부터 발까지 나오게 해 주세요.',
    metric: c => A(c, c.S, 'sh', 'hip', 'kn'),
    rep: st => (st.max.m < 166 ? [['top', '엉덩이를 끝까지 들어 어깨-엉덩이-무릎을 일직선으로 만들어 주세요.']] : []),
  },
  calf: {
    view: 'side', need: ['kn', 'an', 'heel'], dir: 'up', start: 0.02, mid: 0.035, target: 0.055, minDur: 0.6, baseline: true,
    guide: '휴대폰을 옆쪽 바닥 가까이 2m 거리에 두고 무릎부터 발끝까지 잘 보이게 해 주세요. 처음 1초는 가만히 서 있어 주세요.',
    metric: (c, base) => (base.an != null ? (base.an - c.img[c.S.an].y) / base.leg : 0),
    stats: c => ({ knee: A(c, c.S, 'hip', 'kn', 'an') }),
    rep: st => {
      const out = [];
      if (st.min.knee < 155) out.push(['knee', '무릎을 굽혀 반동 쓰지 마세요. 다리를 편 채 뒤꿈치만 들어 올립니다.']);
      return out;
    },
  },
  plank: {
    view: 'side', need: ['sh', 'hip', 'an'], hold: true,
    guide: '휴대폰을 옆쪽 바닥에 1.5~2m 거리로 세워 머리부터 발끝까지 나오게 해 주세요.',
    ready: c => leanFromVertical(c.w[c.S.hip], c.w[c.S.sh]) > 55 || '엎드려 플랭크 자세를 잡아 주세요.',
    metric: c => A(c, c.S, 'sh', 'hip', 'an'),
    frame: [
      { id: 'sag', test: c => A(c, c.S, 'sh', 'hip', 'an') < 162 && hipOffset(c) > 0, msg: '엉덩이가 처져요. 배꼽을 등 쪽으로 당겨 주세요.' },
      { id: 'pike', test: c => A(c, c.S, 'sh', 'hip', 'an') < 162 && hipOffset(c) < 0, msg: '엉덩이를 조금 내려 몸을 일직선으로 만들어 주세요.' },
    ],
  },
};

// 상체가 발끝 방향(+)으로 기울었는지 뒤(-)로 젖혀졌는지, 월드 좌표 몸통 길이 대비
function backLean(c) {
  const w = c.w, S = c.S;
  const f = [w[S.toe].x - w[S.heel].x, w[S.toe].z - w[S.heel].z];
  const fn = Math.hypot(...f) || 1e-6;
  const t = [w[S.sh].x - w[S.hip].x, w[S.sh].z - w[S.hip].z];
  const len = Math.hypot(w[S.sh].x - w[S.hip].x, w[S.sh].y - w[S.hip].y, w[S.sh].z - w[S.hip].z) || 1e-6;
  return (t[0] * f[0] + t[1] * f[1]) / fn / len;
}
// 엉덩이가 어깨-발목 선보다 아래(+)인지 위(-)인지, 몸통 길이 대비
function hipOffset(c) {
  const a = c.img[c.S.sh], b = c.img[c.S.an], h = c.img[c.S.hip];
  const t = (h.x - a.x) / ((b.x - a.x) || 1e-6);
  const yLine = a.y + t * (b.y - a.y);
  return (h.y - yLine) / c.torso;
}
// 정면에서 무릎 사이 거리 / 발목 사이 거리 (1보다 작으면 무릎이 모임)
function valgus(c) {
  const k = Math.abs(c.img[P.lk].x - c.img[P.rk].x), a = Math.abs(c.img[P.la].x - c.img[P.ra].x);
  return a > 0.02 ? k / a : 1;
}
// 양팔이 보이면 평균, 아니면 잘 보이는 쪽
function armAngle(c, k1, k2, k3) {
  if (bothVisible(c, [k1, k2, k3])) return (A(c, SIDE.L, k1, k2, k3) + A(c, SIDE.R, k1, k2, k3)) / 2;
  return A(c, c.S, k1, k2, k3);
}

// ───────── 추적기
export class Tracker {
  constructor(ruleId) {
    this.id = ruleId;
    this.r = RULES[ruleId];
    this.reset();
  }
  reset() {
    this.reps = 0; this.partial = 0; this.scores = []; this.issues = {}; this.log = [];
    this.phase = 'setup'; this.inRep = false; this.reached = false; this.m = null;
    this.base = {}; this.baseBuf = []; this.readySince = null; this.lostSince = null;
    this.hold = 0; this.holdGood = 0; this.lastT = null; this.frameHits = {};
    this.lastMsg = null;
  }
  inStart(m) { return this.r.dir === 'down' ? m >= this.r.start : m <= this.r.start; }
  pastMid(m) { return this.r.dir === 'down' ? m <= this.r.mid : m >= this.r.mid; }
  inTarget(m) { return this.r.dir === 'down' ? m <= this.r.target : m >= this.r.target; }

  // 반환: { reps, phase, metric, events: [{type:'rep'|'partial'|'cue'|'ready'|'lost', msg, score}] }
  update(lm, wl, t, aspect = 1) {
    const ev = [];
    const c = frameContext(lm, wl, aspect);
    const r = this.r;
    const visible = r.need.every(k => c.vis(c.S[k]) > 0.5);
    const dt = this.lastT == null ? 0 : Math.min(t - this.lastT, 0.2);
    this.lastT = t;
    if (!visible) {
      if (this.lostSince == null) this.lostSince = t;
      if (t - this.lostSince > 0.8 && this.phase !== 'lost') { this.phase = 'lost'; ev.push({ type: 'lost', msg: '몸 전체가 화면에 나오도록 조금 뒤로 물러나 주세요.' }); }
      return { reps: this.reps, phase: this.phase, metric: this.m, ctx: c, events: ev };
    }
    this.lostSince = null;
    if (this.phase === 'lost') this.phase = this.readySince ? 'active' : 'setup';

    // 기준 자세(처음 정지 자세) 측정
    if (!this.base.done) {
      this.baseBuf.push({ heel: c.img[c.S.heel].y, an: c.img[c.S.an].y, leg: Math.abs(c.img[c.S.an].y - c.img[c.S.hip].y), torso: c.torso, shrug: (dist2(c.img[P.lear], c.img[P.ls]) + dist2(c.img[P.rear], c.img[P.rs])) / 2 / c.torso });
      if (this.baseBuf.length >= 15) {
        const med = k => { const a = this.baseBuf.map(x => x[k]).sort((p, q) => p - q); return a[a.length >> 1]; };
        this.base = { heel: med('heel'), an: med('an'), leg: med('leg') || 0.4, torso: med('torso'), shrug: med('shrug'), done: true };
      } else if (r.baseline) {
        return { reps: this.reps, phase: 'setup', metric: null, ctx: c, events: ev };
      }
    }
    const raw = r.metric(c, this.base);
    this.m = this.m == null ? raw : this.m * 0.5 + raw * 0.5;
    const m = this.m;

    if (r.ready) {
      const ok = r.ready(c);
      if (ok !== true) { if (this.phase !== 'active' || r.hold) { this.readyMsg(ev, ok, t); if (r.hold) this.holdBad(dt); } if (this.phase !== 'active') return this.out(c, ev); }
    }
    if (this.phase === 'setup') {
      if (r.hold || this.inStart(m)) {
        if (this.readySince == null) this.readySince = t;
        if (t - this.readySince > 0.6) { this.phase = 'active'; ev.push({ type: 'ready', msg: r.hold ? '좋아요, 시간을 잽니다.' : '준비됐어요. 시작하세요.' }); }
      } else this.readySince = null;
      return this.out(c, ev);
    }

    // 프레임 경고
    for (const f of r.frame || []) {
      if (f.test(c)) {
        this.frameHits[f.id] = (this.frameHits[f.id] || 0) + 1;
        if (this.frameHits[f.id] === 8) { ev.push({ type: 'cue', id: f.id, msg: f.msg }); if (this.inRep) this.curIssues.add(f.id); this.count(f.id, f.msg); }
      } else this.frameHits[f.id] = 0;
    }

    if (r.hold) {
      const bad = (r.frame || []).some(f => this.frameHits[f.id] >= 8);
      this.hold += dt; if (!bad) this.holdGood += dt;
      return this.out(c, ev);
    }

    // 반복 상태 기계
    if (!this.inRep) {
      if (!this.inStart(m)) {
        this.inRep = true; this.reached = false; this.repT0 = t; this.curIssues = new Set();
        this.st = { min: { m }, max: { m } };
      }
    }
    if (this.inRep) {
      const s = r.stats ? r.stats(c) : {};
      s.m = m;
      for (const [k, v] of Object.entries(s)) {
        if (this.st.min[k] == null || v < this.st.min[k]) this.st.min[k] = v;
        if (this.st.max[k] == null || v > this.st.max[k]) this.st.max[k] = v;
      }
      if (this.inTarget(m)) this.reached = true;
      if (this.inStart(m)) {
        const dur = t - this.repT0;
        this.inRep = false;
        const deep = this.reached || this.pastMid(r.dir === 'down' ? this.st.min.m : this.st.max.m);
        if (dur >= (r.minDur || 0.5) && deep) {
          const found = r.rep ? r.rep(this.st, this.base, c, dur) : [];
          for (const id of this.curIssues) found.push([id, (r.frame.find(f => f.id === id) || {}).msg]);
          const ids = [...new Set(found.map(x => x[0]))];
          const score = Math.max(40, 100 - 15 * ids.length);
          const counted = this.reached;
          if (counted) { this.reps++; this.scores.push(score); } else this.partial++;
          for (const [id, msg] of found) this.count(id, msg);
          const msg = found.length ? found[0][1] : null;
          this.log.push({ n: this.reps, counted, score, issues: ids, dur: +dur.toFixed(2) });
          ev.push({ type: counted ? 'rep' : 'partial', n: this.reps, score, msg });
        }
      }
    }
    return this.out(c, ev);
  }
  holdBad(dt) { this.hold += dt; }
  readyMsg(ev, msg, t) { if (this.lastMsg !== msg || t - (this.lastMsgT || 0) > 4) { ev.push({ type: 'cue', msg }); this.lastMsg = msg; this.lastMsgT = t; } }
  count(id, msg) { if (!this.issues[id]) this.issues[id] = { n: 0, msg }; this.issues[id].n++; }
  out(c, ev) { return { reps: this.reps, phase: this.phase, metric: this.m, ctx: c, events: ev, hold: this.hold, holdGood: this.holdGood }; }
  summary() {
    const avg = this.scores.length ? Math.round(this.scores.reduce((a, b) => a + b, 0) / this.scores.length) : null;
    const top = Object.values(this.issues).sort((a, b) => b.n - a.n).slice(0, 3);
    return { reps: this.reps, partial: this.partial, avg, top, hold: Math.round(this.hold), holdGood: Math.round(this.holdGood) };
  }
}
