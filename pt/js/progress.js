// 하루 운동 달성도 계산. 화면과 시험 코드가 같이 씁니다.
export const GRADE = {
  perfect: { ko: '완벽', stamp: '참 잘했어요', desc: '계획한 세트와 횟수를 모두 채웠습니다' },
  done: { ko: '완료', stamp: '잘했어요', desc: '모든 세트를 마쳤고 몇 세트는 횟수가 조금 모자랐습니다' },
  half: { ko: '절반 이상', stamp: '조금만 더', desc: '계획한 세트의 절반 이상을 했습니다' },
  light: { ko: '맛보기', stamp: '시작이 반', desc: '조금이라도 움직였습니다' },
};

export function repsMin(reps) {
  const m = String(reps ?? '').match(/\d+/);
  return m ? +m[0] : null;
}

// day: { items: {id: {sets:[{done,reps}]}}, session: {items:[{id,sets,reps,cardio}]} }
export function dayStats(day) {
  if (!day) return null;
  const items = day.items || {};
  let planned = 0, done = 0, short = 0;
  const seen = new Set();
  for (const it of day.session?.items || []) {
    seen.add(it.id);
    const n = it.cardio ? 1 : it.sets;
    planned += n;
    const recs = (items[it.id]?.sets || []).filter(s => s.done);
    done += Math.min(recs.length, n);
    const min = it.cardio ? null : repsMin(it.reps);
    if (min != null && !String(it.reps).includes('초')) short += recs.slice(0, n).filter(s => s.reps !== '' && s.reps != null && +s.reps < min).length;
  }
  // 계획에 없던 운동(카메라 코치 등)
  let extra = 0;
  for (const [id, v] of Object.entries(items)) if (!seen.has(id)) extra += (v.sets || []).filter(s => s.done).length;
  if (!done && !extra) return { planned, done, short, extra, ratio: 0, grade: null };
  const ratio = planned ? done / planned : 0;
  let grade;
  if (planned && ratio >= 1) grade = short ? 'done' : 'perfect';
  else if (planned && ratio >= 0.5) grade = 'half';
  else grade = 'light';
  return { planned, done, short, extra, ratio, grade };
}

// 계획한 운동 요일 기준 연속 달성(절반 이상) 일수. 오늘은 아직 안 했으면 건너뜀
export function streak(logs, weekdays, today = new Date()) {
  let n = 0;
  const d = new Date(today);
  for (let i = 0; i < 400; i++) {
    const key = ymd(d);
    const st = dayStats(logs[key]);
    const planned = weekdays.includes(d.getDay());
    if (st?.grade && st.grade !== 'light') n++;
    else if (planned && !(i === 0)) break;
    d.setDate(d.getDate() - 1);
  }
  return n;
}
export const ymd = d => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
