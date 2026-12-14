import { EX, byId, GROUPS, CAM_TITLE, MUSCLE_KO, EQUIP_KO, imgUrl, ytUrl, ytPick } from './exercises.js';
import { GOALS, PAIN_KO, PLACE_KO, makeRoutine, energy, makeMeals, warnings, bmi } from './plan.js';
import { RULES } from './pose-rules.js';
import { dayStats, streak, GRADE, repsMin } from './progress.js';
import { celebrate, audio, playTick, playBell } from './celebrate.js';

const $ = (s, r = document) => r.querySelector(s);
const view = $('#view');
const esc = s => String(s ?? '').replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
const store = {
  get: (k, d) => { try { return JSON.parse(localStorage.getItem('pt.' + k)) ?? d; } catch { return d; } },
  set: (k, v) => localStorage.setItem('pt.' + k, JSON.stringify(v)),
};
const todayKey = (d = new Date()) => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
const DAY_KO = ['일', '월', '화', '수', '목', '금', '토'];
const exName = id => byId[id]?.ko || fullName(id);
let FULL = null;
const fullName = id => FULL?.find(x => x.id === id)?.n || id.replace(/_/g, ' ');

function profile() { return store.get('profile', null); }
function routine() { const p = profile(); return p ? makeRoutine(p) : null; }

// ───────── 라우터
const routes = { today, plan, start, diet, library, ex: exDetail, coach, log, about };
let cleanup = null;
function go() {
  cleanup?.(); cleanup = null;
  const [name, arg] = location.hash.slice(1).split('/');
  const r = routes[name] || (profile() ? today : start);
  document.querySelectorAll('#nav a').forEach(a => a.classList.toggle('on', a.dataset.v === (name === 'ex' ? 'library' : name === 'start' ? 'plan' : name || 'today')));
  view.innerHTML = '';
  r(decodeURIComponent(arg || ''));
  window.scrollTo(0, 0);
}
addEventListener('hashchange', go);

// ───────── 처음 입력
function start() {
  const p = profile() || { sex: 'm', age: 30, height: 172, weight: 72, goal: 'muscle', exp: 'new', days: 3, minutes: 60, place: 'gym', pain: [], activity: 'low', avoidFood: [], cond: false };
  const radio = (name, opts, cur) => `<div class="opts">${Object.entries(opts).map(([v, t]) => `<label><input type="radio" name="${name}" value="${v}" ${String(cur) === v ? 'checked' : ''}>${t}</label>`).join('')}</div>`;
  const check = (name, opts, cur) => `<div class="opts">${Object.entries(opts).map(([v, t]) => `<label><input type="checkbox" name="${name}" value="${v}" ${cur.includes(v) ? 'checked' : ''}>${t}</label>`).join('')}</div>`;
  view.innerHTML = `
  <h1>${profile() ? '내 정보 고치기' : '나에게 맞는 운동부터 정합니다'}</h1>
  <p class="lead">몇 가지만 알려 주시면 운동 루틴과 하루 식단을 바로 짜 드립니다. 입력한 정보는 이 기기에만 저장됩니다.</p>
  <form id="pf">
    <div class="f"><label class="t">운동 목표</label>${radio('goal', Object.fromEntries(Object.entries(GOALS).map(([k, v]) => [k, v.ko])), p.goal)}</div>
    <div class="f"><label class="t">신체 정보</label>
      <div class="opts" style="margin-bottom:10px">${['m', 'f'].map(v => `<label><input type="radio" name="sex" value="${v}" ${p.sex === v ? 'checked' : ''}>${v === 'm' ? '남성' : '여성'}</label>`).join('')}</div>
      <div class="nums">
        <label>나이<input type="number" name="age" min="12" max="90" value="${p.age}" required></label>
        <label>키(cm)<input type="number" name="height" min="120" max="220" value="${p.height}" required></label>
        <label>몸무게(kg)<input type="number" name="weight" min="30" max="250" step="0.1" value="${p.weight}" required></label>
        <label>체지방률(%, 선택)<input type="number" name="bf" min="3" max="60" step="0.1" value="${p.bf ?? ''}" placeholder="모르면 비움"></label>
      </div></div>
    <div class="f"><label class="t">운동 경험</label>${radio('exp', { new: '처음이거나 6개월 미만', mid: '6개월~2년', adv: '2년 이상' }, p.exp)}</div>
    <div class="f"><label class="t">일주일에 운동할 수 있는 날</label>${radio('days', { 2: '2일', 3: '3일', 4: '4일', 5: '5일', 6: '6일' }, p.days)}</div>
    <div class="f"><label class="t">한 번에 쓸 수 있는 시간</label>${radio('minutes', { 30: '30분', 45: '45분', 60: '1시간', 90: '1시간 30분' }, p.minutes)}</div>
    <div class="f"><label class="t">운동하는 곳</label>${radio('place', PLACE_KO, p.place)}</div>
    <div class="f"><label class="t">불편하거나 다친 적 있는 부위</label>${check('pain', PAIN_KO, p.pain)}<div class="hint">고르면 그 부위에 부담이 큰 운동을 빼고 루틴을 짭니다.</div></div>
    <div class="f"><label class="t">운동 말고 평소 활동량</label>${radio('activity', { low: '대부분 앉아서 지냄', mid: '하루 걷기 1시간 정도', high: '서서 일하거나 몸 쓰는 일' }, p.activity)}</div>
    <div class="f"><label class="t">먹지 않는 음식</label>${check('avoidFood', { dairy: '우유·유제품', egg: '달걀', fish: '생선', meat: '고기 전체', pork: '돼지고기', beef: '소고기', soy: '콩·두부', nut: '견과류', gluten: '밀가루' }, p.avoidFood)}</div>
    <div class="f"><div class="opts"><label><input type="checkbox" name="cond" ${p.cond ? 'checked' : ''}>고혈압·당뇨·심장 질환이 있거나 임신 중입니다</label></div></div>
    <p style="margin-top:20px"><button class="btn acc" type="submit">루틴과 식단 만들기</button></p>
  </form>`;
  $('#pf').onsubmit = e => {
    e.preventDefault();
    const f = new FormData(e.target);
    const np = {
      sex: f.get('sex'), age: +f.get('age'), height: +f.get('height'), weight: +f.get('weight'), bf: f.get('bf') ? +f.get('bf') : null,
      goal: f.get('goal'), exp: f.get('exp'), days: +f.get('days'), minutes: +f.get('minutes'), place: f.get('place'),
      pain: f.getAll('pain'), activity: f.get('activity'), avoidFood: f.getAll('avoidFood'), cond: !!f.get('cond'), since: profile()?.since || todayKey(),
    };
    store.set('profile', np);
    location.hash = '#plan';
  };
}

// ───────── 내 루틴
function plan() {
  const p = profile(); if (!p) return start();
  const r = routine();
  const e = energy(p);
  const w = warnings(p);
  view.innerHTML = `
  <h1>주 ${p.days}일 루틴 · ${GOALS[p.goal].ko}</h1>
  <p class="lead">${p.sex === 'm' ? '남성' : '여성'} ${p.age}세, ${p.height}cm, ${p.weight}kg · ${PLACE_KO[p.place]} · 한 번에 ${p.minutes >= 60 ? p.minutes / 60 + '시간' : p.minutes + '분'}${p.pain.length ? ' · ' + p.pain.map(x => PAIN_KO[x]).join('·') + ' 주의' : ''} <button class="link" id="edit">정보 고치기</button></p>
  ${w.length ? `<div class="note">${w.map(x => `<p class="warn-t">${esc(x)}</p>`).join('')}</div>` : ''}
  ${r.split.map(d => `
    <h2>${d.wdKo}요일 · ${esc(d.name)}</h2>
    <table><thead><tr><th>운동</th><th class="r">세트</th><th class="r">횟수</th><th class="r">쉬는 시간</th></tr></thead><tbody>
    ${d.items.map(it => `<tr><td><a href="#ex/${it.id}">${esc(exName(it.id))}</a>${byId[it.id]?.cam ? '<span class="tag">카메라 판정 가능</span>' : ''}</td><td class="r num">${it.cardio ? '-' : it.sets}</td><td class="r num">${esc(it.reps)}</td><td class="r num">${it.rest ? (it.rest >= 120 ? (it.rest / 60).toFixed(1).replace('.0', '') + '분' : it.rest + '초') : '-'}</td></tr>`).join('')}
    </tbody></table>`).join('')}
  <h2>이렇게 진행합니다</h2>
  <ol class="pts">${r.notes.map(n => `<li>${esc(n)}</li>`).join('')}</ol>
  <h2>하루 영양 목표</h2>
  <div class="stats">
    <div><span>하루 열량</span><b class="num">${e.kcal.toLocaleString()} kcal</b></div>
    <div><span>단백질</span><b class="num">${e.protein}g</b></div>
    <div><span>탄수화물</span><b class="num">${e.carb}g</b></div>
    <div><span>지방</span><b class="num">${e.fat}g</b></div>
  </div>
  <p class="sub">기초대사량 ${e.bmr.toLocaleString()}kcal, 활동까지 더한 소모량 약 ${e.tdee.toLocaleString()}kcal 기준입니다. BMI ${bmi(p).toFixed(1)}. <a href="#diet">식단 예시 보기</a></p>
  <p style="margin-top:24px"><a class="btn" href="#today">오늘 운동 시작</a></p>`;
  $('#edit').onclick = () => (location.hash = '#start');
}

// ───────── 오늘 운동
const MARK = {
  perfect: '<svg viewBox="0 0 40 40"><circle cx="20" cy="20" r="17" fill="currentColor" opacity=".92"/><path d="M12 20.5l5.5 5.5L28.5 14" fill="none" stroke="#fff" stroke-width="3.4" stroke-linecap="round" stroke-linejoin="round"/></svg>',
  done: '<svg viewBox="0 0 40 40"><circle cx="20" cy="20" r="16" fill="none" stroke="currentColor" stroke-width="3.4"/><path d="M12.5 20.5l5 5L27.5 14.5" fill="none" stroke="currentColor" stroke-width="3.2" stroke-linecap="round" stroke-linejoin="round"/></svg>',
  half: '<svg viewBox="0 0 40 40"><circle cx="20" cy="20" r="16" fill="none" stroke="currentColor" stroke-width="3"/><path d="M20 4a16 16 0 0 1 0 32z" fill="currentColor"/></svg>',
  light: '<svg viewBox="0 0 40 40"><circle cx="20" cy="20" r="7" fill="currentColor"/></svg>',
};
function sessionFor(r, logs, key, wd) {
  const saved = logs[key]?.session;
  if (saved) return r.split.find(d => d.name === saved.name && d.weekday === saved.weekday) || r.split.find(d => d.name === saved.name) || null;
  return r.split.find(d => d.weekday === wd) || null;
}
function today() {
  const p = profile(); if (!p) return start();
  const r = routine();
  const now = new Date(); const wd = now.getDay();
  const key = todayKey();
  const logs = store.get('log', {});
  const cur = sessionFor(r, logs, key, wd);
  const next = r.split.find(d => d.weekday > wd) || r.split[0];
  const st = dayStats(logs[key]);
  view.innerHTML = `
  <h1>${now.getMonth() + 1}월 ${now.getDate()}일 ${DAY_KO[wd]}요일</h1>
  <div class="weekline">${[1, 2, 3, 4, 5, 6, 0].map(i => { const d = r.split.find(x => x.weekday === i); return `<div class="${i === wd ? 'today' : ''} ${d ? 'on' : ''}"><span class="wk">${DAY_KO[i]}</span>${d ? esc(d.name.split('(')[0]) : '휴식'}</div>`; }).join('')}</div>
  <div id="intro"></div>
  <div id="exs"></div>`;
  const intro = $('#intro');
  const pick = `<p class="mute" style="margin-top:16px">다른 운동을 하고 싶으면: ${r.split.map((d, i) => `<button class="link" data-alt="${i}">${d.wdKo} ${esc(d.name.split('(')[0])}</button>`).join(' · ')}</p>`;
  const showSession = d => {
    intro.innerHTML = `<p class="lead">${d.weekday === wd ? '오늘은' : '오늘은 ' + d.wdKo + '요일 운동인'} <b>${esc(d.name)}</b> 날입니다. 세트를 마칠 때마다 네모를 눌러 주세요. 쉬는 시간 타이머가 바로 돌아갑니다.</p>`;
    renderSession(d, key);
    $('#exs').insertAdjacentHTML('beforeend', pick);
    bindAlt();
  };
  const bindAlt = () => view.querySelectorAll('[data-alt]').forEach(b => (b.onclick = () => {
    const d = r.split[+b.dataset.alt];
    const lg = store.get('log', {});
    const has = Object.values(lg[key]?.items || {}).some(i => i.sets?.some(s => s.done));
    if (has && lg[key]?.session?.name !== d.name && !confirm('오늘 이미 체크한 세트가 있습니다. 다른 운동으로 바꾸면 달성도는 새 운동 기준으로 계산됩니다. 바꿀까요?')) return;
    showSession(d);
  }));
  if (cur) showSession(cur);
  else {
    intro.innerHTML = `<p class="lead">오늘은 쉬는 날입니다. 가볍게 20~30분 걷거나 스트레칭을 하면 회복에 도움이 됩니다. 다음 운동은 ${next.wdKo}요일 <b>${esc(next.name)}</b>입니다.</p>
    ${st?.grade ? `<p>오늘 기록: ${GRADE[st.grade].ko} (${st.done + st.extra}세트)</p>` : ''}
    <p class="row">${r.split.map((d, i) => `<button class="btn line small" data-alt="${i}">${d.wdKo} ${esc(d.name.split('(')[0])} 지금 하기</button>`).join('')}</p>`;
    bindAlt();
  }
}

function renderSession(d, key) {
  const logs = store.get('log', {});
  const day = logs[key] || { items: {} };
  // 오늘 고른 운동을 기록에 고정(새로고침해도 유지, 달성도 계산 기준)
  day.session = { name: d.name, weekday: d.weekday, items: d.items.map(it => ({ id: it.id, sets: it.cardio ? 1 : it.sets, reps: it.reps, cardio: !!it.cardio })) };
  day.start = day.start || Date.now();
  logs[key] = day; store.set('log', logs);
  const box = $('#exs');
  box.innerHTML = `<p class="doneln" id="doneLine">${doneLine(day)}</p><div class="prog"><div class="pt"><span>진행</span><span><b id="pg-n">0</b> / <span id="pg-t">0</span> 세트</span></div><div class="pb"><i id="pg-b" style="width:0"></i></div></div>` + d.items.map((it, i) => {
    const e = byId[it.id];
    const rec = day.items[it.id]?.sets || [];
    const sets = it.cardio ? 1 : it.sets;
    const timeEx = e.time && !it.cardio;
    return `<div class="ex" data-id="${it.id}">
      <div class="ex-h"><img src="${imgUrl(it.id, 0)}" alt="" loading="lazy"><div class="tx">
        <b>${i + 1}. ${esc(e.ko)}</b><div class="sub">${it.cardio ? esc(it.reps) : `${it.sets}세트 × ${esc(it.reps)}${timeEx ? '' : '회'}`}${it.rest ? ` · 쉬기 ${it.rest}초` : ''}</div>
        <div class="row" style="margin-top:6px"><a class="link" href="#ex/${it.id}">자세 보기</a>${e.cam ? `<a class="link" href="#coach/${e.cam}?${it.id}">카메라로 하기</a>` : ''}</div>
      </div></div>
      ${it.cardio ? `<div class="sets"><span></span><span class="h">${esc(it.reps)} 하기</span><span></span><button class="chk ${rec[0]?.done ? 'done' : ''}" data-s="0" aria-label="완료">${rec[0]?.done ? '✓' : ''}</button></div>` : `
      <div class="sets"><span class="h">세트</span><span class="h">무게(kg)</span><span class="h">${timeEx ? '초' : '횟수'}</span><span></span>
      ${Array.from({ length: sets }, (_, s) => `<span class="num">${s + 1}</span><input type="number" inputmode="decimal" min="0" max="500" step="0.5" data-kg="${s}" value="${esc(rec[s]?.kg ?? '')}" placeholder="${e.eq === '맨몸' ? '맨몸' : esc(lastKg(it.id) ?? '-')}"><input type="number" inputmode="numeric" min="0" max="300" data-reps="${s}" value="${esc(rec[s]?.reps ?? '')}" placeholder="${esc(String(it.reps).replace(/[^0-9~]/g, ''))}"><button class="chk ${rec[s]?.done ? 'done' : ''}" data-s="${s}" aria-label="${s + 1}세트 완료">${rec[s]?.done ? '✓' : ''}</button>`).join('')}</div>`}
    </div>`;
  }).join('') + `<div class="finish"><button class="btn" id="fin">오늘 운동 마치기</button><span class="mute">다 못 했어도 여기까지 한 만큼 기록됩니다.</span></div>`;
  bindDoneLine(key);

  const refresh = () => {
    const s = dayStats(store.get('log', {})[key]);
    $('#pg-n').textContent = s?.done || 0; $('#pg-t').textContent = s?.planned || 0;
    $('#pg-b').style.width = (s ? Math.min(100, s.ratio * 100) : 0) + '%';
    box.querySelectorAll('.ex').forEach(el => el.classList.toggle('allset', [...el.querySelectorAll('.chk')].every(b => b.classList.contains('done'))));
    return s;
  };
  refresh();
  box.querySelectorAll('.ex').forEach(el => {
    const id = el.dataset.id; const it = d.items.find(x => x.id === id);
    const save = () => {
      const lg = store.get('log', {});
      const dd = lg[key] || { items: {} };
      const old = dd.items[id]?.sets || [];
      const sets = [...el.querySelectorAll('.chk')].map(b => {
        const s = +b.dataset.s;
        const kg = el.querySelector(`[data-kg="${s}"]`)?.value, reps = el.querySelector(`[data-reps="${s}"]`)?.value;
        return { ...(old[s] || {}), done: b.classList.contains('done'), kg: kg === '' || kg == null ? null : Math.max(0, +kg), reps: reps === '' || reps == null ? null : Math.max(0, Math.round(+reps)) };
      });
      dd.items[id] = { ...(dd.items[id] || {}), sets: sets.concat(old.slice(sets.length)) };
      lg[key] = dd; store.set('log', lg);
    };
    el.querySelectorAll('input').forEach(i => (i.onchange = () => { if (+i.value < 0) i.value = 0; save(); }));
    el.querySelectorAll('.chk').forEach(b => (b.onclick = () => {
      audio();
      b.classList.toggle('done'); const on = b.classList.contains('done'); b.textContent = on ? '✓' : '';
      const s = +b.dataset.s;
      const repIn = el.querySelector(`[data-reps="${s}"]`), kgIn = el.querySelector(`[data-kg="${s}"]`);
      if (on && repIn && !repIn.value) repIn.value = el.querySelector(`[data-reps="${s - 1}"]`)?.value || repsMin(it.reps) || '';
      if (on && kgIn && !kgIn.value) { const prev = el.querySelector(`[data-kg="${s - 1}"]`)?.value; if (prev) kgIn.value = prev; }
      save(); playTick();
      const stt = refresh();
      if (on && stt && stt.ratio >= 1) return finishDay(key, true);
      if (on && it.rest) restTimer(it.rest);
    }));
  });
  $('#fin').onclick = () => {
    const s = dayStats(store.get('log', {})[key]);
    if (!s?.grade) { alert('아직 체크한 세트가 없습니다. 세트를 마칠 때마다 네모를 눌러 주세요.'); return; }
    finishDay(key, false);
  };
}

function doneLine(day) {
  if (!day?.finished || !day.grade) return '';
  return `오늘 운동 기록 완료 - <b>${GRADE[day.grade].ko}</b> <button class="link" data-replay>도장 다시 보기</button>`;
}
function bindDoneLine(key) {
  const el = document.getElementById('doneLine'); if (!el) return;
  el.innerHTML = doneLine(store.get('log', {})[key]);
  const b = el.querySelector('[data-replay]'); if (b) b.onclick = () => finishDay(key, false, true);
}

function finishDay(key, auto, replay) {
  stopTimer();
  const logs = store.get('log', {});
  const day = logs[key];
  const s = dayStats(day);
  if (!s?.grade) return;
  day.finished = true; if (!replay) day.end = Date.now(); day.grade = s.grade;
  store.set('log', logs);
  bindDoneLine(key);
  const vol = Object.values(day.items).reduce((a, i) => a + (i.sets || []).filter(x => x.done).reduce((b, x) => b + (+x.kg || 0) * (+x.reps || 0), 0), 0);
  const minutes = day.start ? Math.max(1, Math.round((day.end - day.start) / 60000)) : 0;
  const r = routine();
  const now = new Date();
  celebrate({
    grade: s.grade, dateText: `${now.getMonth() + 1}월 ${now.getDate()}일 ${DAY_KO[now.getDay()]}요일`,
    stats: { done: s.done + s.extra, planned: s.planned, volume: Math.round(vol), minutes: minutes <= 240 ? minutes : 0 },
    streak: streak(logs, r ? r.split.map(d => d.weekday) : []),
  });
}

function lastKg(id) {
  const logs = store.get('log', {});
  for (const k of Object.keys(logs).sort().reverse()) { const s = logs[k].items?.[id]?.sets?.find(x => x.kg); if (s) return s.kg; }
  return null;
}

// 휴식 타이머: 화면이 꺼졌다 켜져도 맞도록 끝나는 시각 기준으로 계산
let timerInt = null, timerEnd = 0;
function stopTimer() { clearInterval(timerInt); $('#timer').hidden = true; document.body.classList.remove('timer-on'); }
function restTimer(sec) {
  const el = $('#timer'); clearInterval(timerInt);
  timerEnd = Date.now() + sec * 1000; el.hidden = false; document.body.classList.add('timer-on');
  const draw = () => { const left = Math.max(0, Math.ceil((timerEnd - Date.now()) / 1000)); el.innerHTML = `<span>쉬는 시간</span><b>${Math.floor(left / 60)}:${String(left % 60).padStart(2, '0')}</b><button id="t15">+15초</button><button id="tx">건너뛰기</button>`; return left; };
  draw();
  el.onclick = e => { if (e.target.id === 't15') { timerEnd += 15000; draw(); } if (e.target.id === 'tx') stopTimer(); };
  timerInt = setInterval(() => { if (draw() <= 0) { stopTimer(); playBell(); navigator.vibrate?.([200, 100, 200]); } }, 250);
}

// ───────── 식단
function diet() {
  const p = profile(); if (!p) return start();
  const e = energy(p);
  const days = makeMeals(p, e);
  view.innerHTML = `
  <h1>하루 ${e.kcal.toLocaleString()}kcal, 단백질 ${e.protein}g 식단</h1>
  <p class="lead">${GOALS[p.goal].ko} 목표에 맞춘 한식 위주 예시입니다. 세 가지 날을 돌아가며 드시거나, 같은 칸끼리 바꿔 드셔도 됩니다.</p>
  <div class="tabs" id="dt">${days.map((_, i) => `<button data-i="${i}" class="${i ? '' : 'on'}">${i + 1}일차</button>`).join('')}</div>
  <div id="dm"></div>
  <h2>먹는 요령</h2>
  <ol class="pts">
    <li>단백질은 한 번에 몰아 먹기보다 세 끼와 간식에 나눠 드세요(끼니마다 손바닥 한두 개 크기).</li>
    <li>${p.goal === 'fat' ? '일주일에 체중의 0.5~1%씩 줄어드는 속도가 근육을 지키며 빼는 적정 속도입니다. 2주 동안 체중이 그대로면 밥을 반 공기씩 줄입니다.' : p.goal === 'muscle' ? '한 달에 체중이 0.5~1kg씩 느는 속도가 적정합니다. 2주 동안 그대로면 밥이나 고구마를 조금 늘립니다.' : '체중이 크게 변하지 않는지 2주마다 확인합니다.'}</li>
    <li>운동 1~2시간 전에는 소화가 쉬운 탄수화물(바나나, 고구마)을, 운동 후에는 단백질이 들어간 식사를 합니다.</li>
    <li>물은 하루 ${(p.weight * 0.033).toFixed(1)}L 이상 마십니다.</li>
  </ol>
  <p class="mute">음식 열량은 식품의약품안전처 식품영양성분 데이터베이스의 대표값을 반올림해 썼습니다. 조리법에 따라 차이가 있습니다.</p>`;
  const show = i => {
    const d = days[i];
    $('#dm').innerHTML = `<table><thead><tr><th>끼니</th><th>음식</th><th>양</th><th class="r">kcal</th><th class="r">단백질</th></tr></thead><tbody>
    ${d.rows.map((r, j) => `<tr><td>${j && d.rows[j - 1].meal === r.meal ? '' : r.meal}</td><td>${esc(r.name)}</td><td>${esc(r.amount)}</td><td class="r num">${r.kcal}</td><td class="r num">${r.p}g</td></tr>`).join('')}
    <tr><td></td><td><b>합계</b></td><td class="sub">탄 ${d.total.c}g · 지 ${d.total.f}g</td><td class="r num"><b>${d.total.k.toLocaleString()}</b></td><td class="r num"><b>${d.total.p}g</b></td></tr></tbody></table>`;
  };
  show(0);
  $('#dt').onclick = ev => { const b = ev.target.closest('button'); if (!b) return; $('#dt').querySelectorAll('button').forEach(x => x.classList.toggle('on', x === b)); show(+b.dataset.i); };
}

// ───────── 운동 도감
async function library(q0) {
  let group = '전체', q = q0 || '', all = false;
  view.innerHTML = `
  <h1>운동 도감</h1>
  <p class="lead">헬스장에서 많이 하는 운동 ${EX.length}가지는 한국어 설명과 핵심 포인트를, 나머지 ${887 - EX.length}가지는 사진과 영문 설명을 볼 수 있습니다.</p>
  <input type="search" id="q" placeholder="운동 이름이나 부위로 찾기 (예: 스쿼트, 어깨)" value="${esc(q)}">
  <div class="tabs" id="gt">${['전체', ...GROUPS, '카메라 코치'].map(g => `<button class="${g === group ? 'on' : ''}">${g}</button>`).join('')}</div>
  <div class="list" id="ll"></div>
  <p style="margin-top:16px"><button class="btn line small" id="more">전체 887가지 보기</button></p>`;
  const draw = () => {
    const ql = q.trim().toLowerCase();
    let rows = EX.filter(e => (group === '전체' || e.g === group || (group === '카메라 코치' && e.cam)) && (!ql || (e.ko + e.muscles + e.g + e.eq + e.id).toLowerCase().includes(ql)));
    let html = rows.map(e => `<a class="item" href="#ex/${e.id}"><img src="${imgUrl(e.id, 0)}" alt="" loading="lazy"><span class="tx"><b>${esc(e.ko)}</b><small>${esc(e.muscles)} · ${e.eq}${e.cam ? ' · 카메라 코치' : ''}</small></span><span class="go">보기</span></a>`).join('');
    if (all && FULL) {
      const extra = FULL.filter(x => !byId[x.id] && (group === '전체' || groupOf(x) === group) && group !== '카메라 코치' && (!ql || (x.n + ' ' + x.m.map(m => MUSCLE_KO[m]).join(' ') + ' ' + EQUIP_KO[x.e]).toLowerCase().includes(ql))).slice(0, 300);
      html += extra.map(x => `<a class="item" href="#ex/${x.id}"><img src="${x.k ? imgUrl(x.id, 0) : ''}" alt="" loading="lazy"><span class="tx"><b>${esc(x.n)}</b><small>${x.m.map(m => MUSCLE_KO[m] || m).join(', ')} · ${EQUIP_KO[x.e] || x.e}</small></span><span class="go">보기</span></a>`).join('');
    }
    $('#ll').innerHTML = html || '<p class="sub" style="padding:14px 0">찾는 운동이 없습니다. 「전체 887가지 보기」를 눌러 다시 찾아보세요.</p>';
  };
  $('#q').oninput = e => { q = e.target.value; draw(); };
  $('#gt').onclick = e => { const b = e.target.closest('button'); if (!b) return; group = b.textContent; $('#gt').querySelectorAll('button').forEach(x => x.classList.toggle('on', x === b)); draw(); };
  $('#more').onclick = async () => { await loadFull(); all = true; $('#more').remove(); draw(); };
  draw();
}
async function loadFull() { if (!FULL) FULL = await (await fetch('data/exercises.json')).json(); return FULL; }
function groupOf(x) {
  const m = x.m[0];
  if (x.c === 'cardio') return '유산소';
  if (['quadriceps', 'hamstrings', 'glutes', 'calves', 'adductors', 'abductors'].includes(m)) return '하체';
  if (m === 'chest') return '가슴';
  if (['lats', 'middle back', 'lower back', 'traps'].includes(m)) return '등';
  if (m === 'shoulders') return '어깨';
  if (['biceps', 'triceps', 'forearms'].includes(m)) return '팔';
  if (m === 'abdominals') return '코어';
  return '전체';
}

async function exDetail(id) {
  const e = byId[id];
  let x = null;
  if (!e) { await loadFull(); x = FULL.find(y => y.id === id); if (!x) { view.innerHTML = '<p>운동을 찾을 수 없습니다.</p>'; return; } }
  const name = e ? e.ko : x.n;
  const hasImg = e || x.k >= 2;
  const yt = ytPick(id);
  view.innerHTML = `
  <p class="mute"><a href="#library">운동 도감</a> / ${esc(e ? e.g : groupOf(x))}</p>
  <h1>${esc(name)}</h1>
  <p class="sub">${esc(e ? e.muscles : x.m.map(m => MUSCLE_KO[m] || m).join(', '))} · ${esc(e ? e.eq : EQUIP_KO[x.e] || x.e)}${e ? ' · ' + ['', '처음 하는 분도 가능', '기본 자세를 익힌 뒤', '숙련자용'][e.lv] : ''}</p>
  ${hasImg ? `<div class="demo"><img src="${imgUrl(id, 0)}" alt="${esc(name)} 시작 자세"><img class="b" src="${imgUrl(id, 1)}" alt="${esc(name)} 끝 자세"><span class="cap">시작 자세와 끝 자세를 번갈아 보여 줍니다</span></div>` : ''}
  <div class="row" style="margin:14px 0">
    ${yt ? `<button class="btn" id="ytPlay">시범 영상 보기${yt.short ? ' (쇼츠)' : ''}</button>` : `<a class="btn" href="${ytUrl(name)}" target="_blank" rel="noopener">유튜브에서 시범 영상 찾기</a>`}
    ${e?.cam ? `<a class="btn acc" href="#coach/${e.cam}?${id}">카메라로 자세 확인</a>` : ''}
  </div>
  <div id="ytBox"></div>
  ${e ? `
  <h2>준비</h2><p>${esc(e.setup)}</p>
  <h2>핵심 포인트</h2><ol class="pts">${e.points.map(t => `<li>${esc(t)}</li>`).join('')}</ol>
  <h2>자주 하는 실수</h2><ul class="bad">${e.mistakes.map(t => `<li>${esc(t)}</li>`).join('')}</ul>
  ${e.cam ? `<h2>카메라 코치 촬영 위치</h2><p>${esc(RULES[e.cam].guide)}</p>` : ''}` : `
  <h2>방법 (영문 원문)</h2><ol class="pts">${x.i.map(t => `<li>${esc(t)}</li>`).join('')}</ol>
  <p class="mute">이 운동은 아직 한국어 설명이 없어 원문을 보여 드립니다.</p>`}`;
  const pb = document.getElementById('ytPlay');
  if (pb) pb.onclick = () => {
    const box = document.getElementById('ytBox');
    if (box.firstChild) { box.innerHTML = ''; pb.textContent = '시범 영상 보기' + (yt.short ? ' (쇼츠)' : ''); return; }
    box.innerHTML = `<div class="yt${yt.short ? ' v' : ''}"><iframe src="${yt.embed}" title="${esc(name)} 시범 영상" allow="autoplay; encrypted-media; picture-in-picture" allowfullscreen></iframe></div>
      <p class="mute">재생이 안 되면 <a href="${yt.watch}" target="_blank" rel="noopener">유튜브에서 바로 보기</a></p>`;
    pb.textContent = '영상 닫기';
  };
}

// ───────── 카메라 코치
async function coach(arg) {
  const [ruleId, exId] = (arg || '').split('?');
  if (!RULES[ruleId]) {
    const list = Object.entries(CAM_TITLE);
    view.innerHTML = `<h1>카메라 코치</h1>
    <p class="lead">휴대폰을 세워 두고 운동하면 관절 33곳을 읽어 횟수를 세고, 자세가 무너지는 순간을 음성으로 알려 드립니다. 영상은 서버로 보내지 않고 이 기기 안에서만 분석합니다.</p>
    <div class="list">${list.map(([k, t]) => { const e = EX.find(x => x.cam === k); return `<a class="item" href="#coach/${k}?${e.id}"><img src="${imgUrl(e.id, 0)}" alt="" loading="lazy"><span class="tx"><b>${t}</b><small>${esc(RULES[k].guide)}</small></span><span class="go">시작</span></a>`; }).join('')}</div>
    <h2>잘 되게 하려면</h2><ol class="pts"><li>머리부터 발끝까지 화면에 다 들어오게 2~3m 떨어집니다.</li><li>밝은 곳에서, 몸에 붙는 옷을 입으면 더 정확합니다.</li><li>기구에 몸이 많이 가려지는 머신 운동은 판정하지 않습니다.</li><li>허리가 둥글게 말리는지 같은 척추 모양은 카메라로 정확히 보기 어렵습니다. 무거운 무게는 거울과 함께 확인하세요.</li></ol>`;
    return;
  }
  const r = RULES[ruleId];
  const e = byId[exId] || EX.find(x => x.cam === ruleId);
  const { loadModel, Session, setVoice, voiceOn } = await import('./coach.js');
  view.innerHTML = `
  <p class="mute"><a href="#coach">카메라 코치</a> / ${esc(CAM_TITLE[ruleId])}</p>
  <h1>${esc(e.ko)}</h1>
  <p class="sub">${esc(r.guide)}</p>
  <div class="stage" id="stage"><video id="vid" playsinline muted></video><canvas id="cv"></canvas>
    <div class="hud"><div class="reps" id="reps">0<small>${r.hold ? '좋은 자세 유지(초)' : '회'}</small></div><div class="score" id="score"></div></div>
    <div class="msg" id="msg"></div>
    <div class="idle" id="idle">아래 「카메라 켜기」를 누르면 시작합니다.</div>
  </div>
  <div class="row" style="margin-top:12px">
    <button class="btn acc" id="go">카메라 켜기</button>
    <button class="btn line" id="flip" disabled>앞뒤 카메라 바꾸기</button>
    <label class="btn line" for="file">찍어 둔 영상 분석</label><input id="file" type="file" accept="video/*" class="hide">
    <button class="btn line" id="snd">${voiceOn() ? '음성 끄기' : '음성 켜기'}</button>
    <button class="btn" id="end" disabled>끝내고 기록하기</button>
  </div>
  <div class="feed" id="feed"></div>
  <div id="sum"></div>`;
  const vid = $('#vid'), msg = $('#msg'), feed = $('#feed');
  let sess = null;
  const addFeed = (t, cls = '') => { feed.insertAdjacentHTML('afterbegin', `<div class="${cls}">${esc(t)}</div>`); };
  const ensure = async () => {
    if (sess) return sess;
    $('#idle').textContent = '자세 인식 모델을 불러오는 중입니다. 처음 한 번만 시간이 걸립니다.';
    await loadModel(t => ($('#idle').textContent = t));
    sess = new Session({
      rule: ruleId, video: vid, canvas: $('#cv'),
      onUpdate: o => {
        $('#reps').firstChild.nodeValue = r.hold ? Math.floor(o.holdGood || 0) : o.reps;
        if (o.phase === 'setup') msg.textContent = r.hold ? '자세를 잡으면 시간을 잽니다.' : '시작 자세로 서 주세요.';
        if (o.phase === 'none') msg.textContent = '사람이 보이지 않습니다.';
      },
      onEvent: ev => {
        if (ev.type === 'rep') { msg.textContent = ev.msg || `${ev.n}회 좋아요`; $('#score').textContent = `자세 점수 ${ev.score}`; addFeed(`${ev.n}회 · ${ev.score}점${ev.msg ? ' · ' + ev.msg : ''}`, ev.msg ? 'warn' : 'ok'); }
        else if (ev.type === 'partial') { msg.textContent = (ev.msg || '움직임이 작아 세지 않았어요.'); addFeed('세지 않음 · ' + (ev.msg || '움직임이 작아요'), 'warn'); }
        else if (ev.type === 'ended') { finish(); }
        else if (ev.msg) { msg.textContent = ev.msg; if (ev.type === 'cue') addFeed(ev.msg, 'warn'); }
      },
    });
    return sess;
  };
  $('#go').onclick = async () => {
    try {
      $('#go').disabled = true; await ensure(); await sess.startCamera();
      vid.classList.toggle('mirror', sess.mirror); $('#idle').remove(); $('#flip').disabled = false; $('#end').disabled = false;
    } catch (err) { $('#go').disabled = false; $('#idle').textContent = '카메라를 켜지 못했습니다. 브라우저 설정에서 카메라 권한을 허용해 주세요. (' + err.message + ')'; }
  };
  $('#flip').onclick = async () => { await sess.flip(); vid.classList.toggle('mirror', sess.mirror); };
  $('#file').onchange = async ev => {
    const f = ev.target.files[0]; if (!f) return;
    await ensure(); sess.reset(); feed.innerHTML = ''; $('#idle')?.remove(); vid.classList.remove('mirror');
    $('#end').disabled = false; await sess.startFile(f);
  };
  $('#snd').onclick = () => { setVoice(!voiceOn()); $('#snd').textContent = voiceOn() ? '음성 끄기' : '음성 켜기'; };
  const finish = () => {
    if (!sess) return;
    const s = sess.stop(); $('#end').disabled = true; $('#flip').disabled = true; $('#go').disabled = false; $('#go').textContent = '다시 시작';
    const good = r.hold ? `${s.holdGood}초` : `${s.reps}회`;
    $('#sum').innerHTML = `<h2>이번 세트 결과</h2>
      <div class="stats"><div><span>${r.hold ? '좋은 자세 유지' : '인정된 반복'}</span><b class="num">${good}</b></div>${r.hold ? `<div><span>전체 시간</span><b class="num">${s.hold}초</b></div>` : `<div><span>세지 않은 반쪽 반복</span><b class="num">${s.partial}회</b></div><div><span>평균 자세 점수</span><b class="num">${s.avg ?? '-'}</b></div>`}</div>
      ${s.top.length ? `<h3>다음 세트에서 고칠 점</h3><ol class="pts">${s.top.map(t => `<li>${esc(t.msg)} <span class="mute">(${t.n}번)</span></li>`).join('')}</ol>` : '<p>눈에 띄는 자세 문제가 없었습니다.</p>'}
      <p class="row"><button class="btn" id="save">오늘 기록에 넣기</button><span class="mute" id="saved"></span></p>`;
    $('#save').onclick = () => {
      const logs = store.get('log', {}); const key = todayKey();
      const dd = logs[key] || { items: {} };
      const it = dd.items[e.id] || { sets: [] };
      const rec = { done: true, reps: r.hold ? s.holdGood : s.reps, kg: null, cam: true, score: s.avg };
      const planned = dd.session?.items.find(x => x.id === e.id);
      let slot = it.sets.findIndex(x => !x?.done);
      if (slot < 0 && planned && it.sets.length < planned.sets) slot = it.sets.length;
      if (slot < 0) it.sets.push(rec); else it.sets[slot] = { ...(it.sets[slot] || {}), ...rec };
      dd.items[e.id] = it; logs[key] = dd; store.set('log', logs);
      const st = dayStats(dd);
      $('#saved').textContent = planned ? `저장했습니다. 오늘 운동 ${st.done}/${st.planned}세트` : '저장했습니다.'; $('#save').disabled = true;
      sess.reset(); feed.innerHTML = '';
      if (planned && st.ratio >= 1 && !dd.finished) finishDay(key, true);
    };
  };
  $('#end').onclick = finish;
  cleanup = () => { sess?.stop(); speechSynthesis?.cancel(); };
}

// ───────── 기록
let calMonth = null, calSel = null;
function log() {
  const logs = store.get('log', {});
  const r = routine();
  const wds = r ? r.split.map(d => d.weekday) : [];
  const now = new Date();
  calMonth = calMonth || new Date(now.getFullYear(), now.getMonth(), 1);
  const keys = Object.keys(logs).filter(k => dayStats(logs[k])?.grade).sort();
  const since = new Date(); since.setDate(since.getDate() - 27);
  const recent = keys.filter(k => k >= todayKey(since));
  const mKey = todayKey(calMonth).slice(0, 7);
  const monthKeys = keys.filter(k => k.startsWith(mKey));
  const cnt = g => monthKeys.filter(k => dayStats(logs[k]).grade === g).length;
  view.innerHTML = `
  <h1>운동 기록</h1>
  <div class="stats"><div><span>연속 기록</span><b class="num">${streak(logs, wds)}일</b></div><div><span>최근 4주 운동한 날</span><b class="num">${recent.length}일</b></div><div><span>전체 운동한 날</span><b class="num">${keys.length}일</b></div></div>
  <div class="cal-h"><button id="pm" aria-label="이전 달">‹</button><h2>${calMonth.getFullYear()}년 ${calMonth.getMonth() + 1}월</h2><button id="nm" aria-label="다음 달">›</button></div>
  <div class="cal" id="cal"></div>
  <div class="legend">${Object.entries(GRADE).map(([g, v]) => `<span class="mk ${g}" style="color:${g === 'perfect' || g === 'done' ? '#c8321a' : '#b57a14'}">${MARK[g]}<span style="color:var(--sub)">${v.ko} ${cnt(g)}일</span></span>`).join('')}<span><span style="width:6px;height:6px;border-radius:50%;background:#c9c8c1;display:inline-block"></span>계획한 운동일</span></div>
  <div id="dayd"></div>
  <hr><p class="row"><button class="btn line small" id="exp">기록 파일로 내보내기</button><label class="btn line small" for="imp">기록 파일 불러오기</label><input type="file" id="imp" accept="application/json,.json" class="hide"><button class="link" id="wipe">모든 기록 지우기</button></p>
  <p class="mute">기록은 이 기기의 브라우저에만 저장됩니다. 폰을 바꾸거나 브라우저 데이터를 지우기 전에 파일로 내보내 두세요.</p>`;
  // 달력
  const y = calMonth.getFullYear(), m = calMonth.getMonth();
  const first = new Date(y, m, 1).getDay(), last = new Date(y, m + 1, 0).getDate();
  let html = ['일', '월', '화', '수', '목', '금', '토'].map((d, i) => `<div class="dw ${i ? '' : 'sun'}">${d}</div>`).join('');
  for (let i = 0; i < first; i++) html += '<div class="d out"></div>';
  for (let dd = 1; dd <= last; dd++) {
    const dt = new Date(y, m, dd), k = todayKey(dt), s = dayStats(logs[k]);
    const isToday = k === todayKey();
    const plan = !s?.grade && wds.includes(dt.getDay()) && k >= (profile()?.since || '9999');
    html += `<div class="d ${isToday ? 'today' : ''} ${plan ? 'plan' : ''} ${calSel === k ? 'sel' : ''}" data-k="${k}"><span>${dd}</span>${s?.grade ? `<span class="mk ${s.grade}">${MARK[s.grade]}</span>` : ''}</div>`;
  }
  const tail = (7 - ((first + last) % 7)) % 7;
  for (let i = 0; i < tail; i++) html += '<div class="d out"></div>';
  $('#cal').innerHTML = html;
  $('#cal').onclick = e => { const c = e.target.closest('.d[data-k]'); if (!c) return; calSel = c.dataset.k; log(); };
  $('#pm').onclick = () => { calMonth = new Date(y, m - 1, 1); calSel = null; log(); };
  $('#nm').onclick = () => { calMonth = new Date(y, m + 1, 1); calSel = null; log(); };
  // 고른 날 상세
  const sel = calSel || (monthKeys.length ? monthKeys[monthKeys.length - 1] : null);
  if (sel) {
    const d = logs[sel], s = dayStats(d);
    const [, mm, dd] = sel.split('-');
    $('#dayd').innerHTML = `<h2>${+mm}월 ${+dd}일${s?.grade ? ` · ${GRADE[s.grade].ko}` : ''}</h2>` + (s?.grade ? `
      <p class="sub">${d.session ? esc(d.session.name) + ' · ' : ''}${s.planned ? `계획 ${s.planned}세트 중 ${s.done}세트` : `${s.done + s.extra}세트`}${s.extra && s.planned ? `, 추가 ${s.extra}세트` : ''}${s.short ? ` · 목표 횟수에 못 미친 세트 ${s.short}개` : ''}</p>
      <table><thead><tr><th>운동</th><th>세트별 기록</th></tr></thead><tbody>
      ${Object.entries(d.items).filter(([, i]) => i.sets?.some(x => x.done)).map(([id, i]) => `<tr><td>${esc(exName(id))}</td><td class="num">${(byId[id]?.slot === 'cardio' && !i.sets.some(x => x.reps) ? ['완료'] : i.sets.filter(x => x.done).map(x => (x.kg ? x.kg + 'kg×' : '') + (x.reps ?? '완료') + (x.cam ? ` (카메라${x.score ? ' ' + x.score + '점' : ''})` : ''))).join(', ')}</td></tr>`).join('')}
      </tbody></table>` : '<p class="sub">이날은 기록이 없습니다.</p>');
  }
  $('#exp').onclick = () => {
    const blob = new Blob([JSON.stringify({ app: 'oneul-pt', v: 1, profile: profile(), log: logs }, null, 1)], { type: 'application/json' });
    const a = document.createElement('a'); a.href = URL.createObjectURL(blob); a.download = `오늘의PT-기록-${todayKey()}.json`; a.click();
  };
  $('#imp').onchange = async e => {
    try {
      const data = JSON.parse(await e.target.files[0].text());
      if (!data.log || typeof data.log !== 'object') throw new Error('형식');
      if (!confirm('불러온 기록을 지금 기록과 합칠까요? 같은 날짜는 불러온 파일 내용으로 바뀝니다.')) return;
      store.set('log', { ...store.get('log', {}), ...data.log });
      if (data.profile && !profile()) store.set('profile', data.profile);
      log();
    } catch { alert('오늘의 PT에서 내보낸 기록 파일이 아닙니다.'); }
  };
  $('#wipe').onclick = () => { if (confirm('운동 기록을 모두 지울까요? 되돌릴 수 없습니다.')) { store.set('log', {}); log(); } };
}

function about() {
  view.innerHTML = `<h1>만든 방법과 출처</h1>
  <p>오늘의 PT는 공개된 오픈소스와 공공 자료를 모아 무료로 만든 헬스 코치입니다. 입력한 정보와 운동 기록, 카메라 영상은 모두 이 기기 안에만 남고 어디에도 보내지 않습니다.</p>
  <table><tbody>
  <tr><td>자세 인식</td><td>Google MediaPipe Pose Landmarker (Apache-2.0)</td></tr>
  <tr><td>판정 엔진 구조</td><td>yakupzengin/fitness-trainer-pose-estimation (MIT)를 브라우저용으로 옮기고 기준을 다시 정함</td></tr>
  <tr><td>운동 사진·영문 설명</td><td>yuhonas/free-exercise-db (Unlicense, 887가지)</td></tr>
  <tr><td>루틴 기준</td><td>미국스포츠의학회(ACSM) 저항운동 권고</td></tr>
  <tr><td>열량·단백질</td><td>Mifflin-St Jeor 기초대사량 공식, 국제스포츠영양학회(ISSN) 단백질 권고, 식약처 식품영양성분 DB</td></tr>
  </tbody></table>
  <p class="mute" style="margin-top:14px">문의와 제안은 GitHub LEETAEYUN27로 남겨 주세요.</p>`;
}

// PWA
if ('serviceWorker' in navigator && location.protocol === 'https:') navigator.serviceWorker.register('sw.js');
go();
