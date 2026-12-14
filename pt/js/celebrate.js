// 운동 완료 도장 효과와 효과음 (외부 파일 없이 브라우저에서 직접 만듭니다)
import { GRADE } from './progress.js';

let ac = null;
export function audio() {
  try { ac = ac || new (window.AudioContext || window.webkitAudioContext)(); if (ac.state === 'suspended') ac.resume(); } catch {}
  return ac;
}
function tone(a, f, t0, dur, type = 'triangle', vol = 0.18) {
  const o = a.createOscillator(), g = a.createGain();
  o.type = type; o.frequency.value = f;
  g.gain.setValueAtTime(0.0001, t0); g.gain.exponentialRampToValueAtTime(vol, t0 + 0.015); g.gain.exponentialRampToValueAtTime(0.0001, t0 + dur);
  o.connect(g).connect(a.destination); o.start(t0); o.stop(t0 + dur + 0.05);
}
function thump(a, t0) {
  // 도장 찍는 소리: 짧은 저음 + 잡음
  const len = 0.12, buf = a.createBuffer(1, a.sampleRate * len, a.sampleRate), d = buf.getChannelData(0);
  for (let i = 0; i < d.length; i++) d[i] = (Math.random() * 2 - 1) * Math.pow(1 - i / d.length, 3);
  const n = a.createBufferSource(), f = a.createBiquadFilter(), g = a.createGain();
  n.buffer = buf; f.type = 'lowpass'; f.frequency.value = 900; g.gain.value = 0.9;
  n.connect(f).connect(g).connect(a.destination); n.start(t0);
  tone(a, 90, t0, 0.18, 'sine', 0.5);
}
export function playFanfare(level = 'perfect') {
  const a = audio(); if (!a) return;
  const t = a.currentTime + 0.05;
  thump(a, t + 0.42);
  const notes = level === 'perfect' ? [523.25, 659.25, 783.99, 1046.5, 1318.5] : level === 'done' ? [523.25, 659.25, 783.99, 1046.5] : [523.25, 659.25, 783.99];
  notes.forEach((f, i) => tone(a, f, t + 0.62 + i * 0.09, 0.5 + (i === notes.length - 1 ? 0.6 : 0)));
  if (level === 'perfect') [1046.5, 1318.5, 1567.98].forEach(f => tone(a, f, t + 0.62 + notes.length * 0.09 + 0.05, 1.1, 'sine', 0.08));
}
export function playTick() { const a = audio(); if (a) tone(a, 1200, a.currentTime, 0.06, 'square', 0.05); }
export function playBell() { const a = audio(); if (!a) return; const t = a.currentTime; tone(a, 880, t, 0.35, 'sine', 0.25); tone(a, 1320, t + 0.18, 0.5, 'sine', 0.2); }

export function celebrate({ grade, stats, dateText, streak, onClose }) {
  const G = GRADE[grade];
  const big = grade === 'perfect' || grade === 'done';
  const el = document.createElement('div');
  el.className = 'cele ' + grade;
  el.innerHTML = `
    <canvas class="cele-fx"></canvas>
    <div class="cele-box" role="dialog" aria-label="오늘의 운동 결과">
      <p class="cele-date">${dateText}</p>
      <div class="stamp"><svg viewBox="0 0 200 200" aria-hidden="true">
        <defs><path id="arcT" d="M 38 100 A 62 62 0 0 1 162 100"/><path id="arcB" d="M 32 104 A 68 68 0 0 0 168 104"/>
        <filter id="ink"><feTurbulence type="fractalNoise" baseFrequency=".9" numOctaves="2" seed="3"/><feDisplacementMap in="SourceGraphic" scale="3.2"/></filter></defs>
        <g filter="url(#ink)">
          <circle cx="100" cy="100" r="92" fill="none" stroke="currentColor" stroke-width="7"/>
          <circle cx="100" cy="100" r="80" fill="none" stroke="currentColor" stroke-width="2"/>
          <text class="st-top"><textPath href="#arcT" startOffset="50%" text-anchor="middle">오늘의 운동</textPath></text>
          <text x="100" y="${G.stamp.length > 5 ? 112 : 116}" text-anchor="middle" class="st-main" style="font-size:${G.stamp.length > 5 ? 30 : 38}px">${G.stamp}</text>
          <text class="st-bot"><textPath href="#arcB" startOffset="50%" text-anchor="middle">${big ? '완 료' : '기 록'}</textPath></text>
        </g></svg></div>
      <h2 class="cele-title">${big ? '오늘의 운동 완료' : '오늘도 움직였어요'}</h2>
      <p class="cele-desc">${G.desc}.</p>
      <div class="cele-stats">
        <div><span>완료 세트</span><b>${stats.done}${stats.planned ? ' / ' + stats.planned : ''}</b></div>
        ${stats.volume ? `<div><span>들어 올린 무게</span><b>${stats.volume.toLocaleString()}kg</b></div>` : ''}
        ${stats.minutes ? `<div><span>운동 시간</span><b>${stats.minutes}분</b></div>` : ''}
        <div><span>연속 기록</span><b>${streak}일</b></div>
      </div>
      <div class="cele-btns"><a class="btn acc" href="#log">달력에서 보기</a><button class="btn line" data-x>닫기</button></div>
    </div>`;
  document.body.appendChild(el);
  requestAnimationFrame(() => el.classList.add('show'));
  playFanfare(grade);
  setTimeout(() => navigator.vibrate?.([30, 60, 120]), 450);
  if (big) confetti(el.querySelector('.cele-fx'), grade === 'perfect' ? 170 : 90);
  const close = () => { el.classList.remove('show'); setTimeout(() => el.remove(), 300); onClose?.(); };
  el.querySelector('[data-x]').onclick = close;
  el.querySelector('a').onclick = () => setTimeout(close, 0);
  el.addEventListener('click', e => { if (e.target === el) close(); });
}

function confetti(cv, n) {
  const g = cv.getContext('2d'); const W = (cv.width = innerWidth * devicePixelRatio), H = (cv.height = innerHeight * devicePixelRatio);
  const colors = ['#d9481c', '#f2a541', '#17191e', '#ffffff', '#c0392b'];
  const ps = Array.from({ length: n }, () => ({ x: W / 2 + (Math.random() - 0.5) * W * 0.2, y: H * 0.42, vx: (Math.random() - 0.5) * W * 0.022, vy: -Math.random() * H * 0.022 - H * 0.006, r: (Math.random() * 6 + 4) * devicePixelRatio, a: Math.random() * 6, va: (Math.random() - 0.5) * 0.3, c: colors[(Math.random() * colors.length) | 0], life: 0 }));
  const t0 = performance.now() + 450;
  const step = now => {
    if (!cv.isConnected) return;
    g.clearRect(0, 0, W, H);
    if (now < t0) return requestAnimationFrame(step);
    let alive = 0;
    for (const p of ps) {
      p.life++; p.vy += H * 0.0006; p.vx *= 0.99; p.x += p.vx; p.y += p.vy; p.a += p.va;
      if (p.y < H + 40) alive++;
      g.save(); g.translate(p.x, p.y); g.rotate(p.a); g.fillStyle = p.c; g.globalAlpha = Math.max(0, 1 - p.life / 220);
      g.fillRect(-p.r / 2, -p.r / 4, p.r, p.r / 2); g.restore();
    }
    if (alive) requestAnimationFrame(step);
  };
  requestAnimationFrame(step);
}
