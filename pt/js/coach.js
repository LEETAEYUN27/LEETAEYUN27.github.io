// 카메라 코치: MediaPipe Pose Landmarker(Apache-2.0)를 브라우저에서 바로 돌립니다. 영상은 기기 밖으로 나가지 않습니다.
import { Tracker, RULES } from './pose-rules.js';

let landmarker = null, loading = null;
const CONNECT = [[11, 12], [11, 13], [13, 15], [12, 14], [14, 16], [11, 23], [12, 24], [23, 24], [23, 25], [25, 27], [24, 26], [26, 28], [27, 29], [29, 31], [27, 31], [28, 30], [30, 32], [28, 32]];

export async function loadModel(onStatus) {
  if (landmarker) return landmarker;
  if (loading) return loading;
  loading = (async () => {
    onStatus?.('자세 인식 모델을 불러오는 중입니다(처음 한 번, 약 25MB).');
    const { FilesetResolver, PoseLandmarker } = await import('../vendor/mediapipe/vision_bundle.mjs');
    const fs = await FilesetResolver.forVisionTasks(new URL('../vendor/mediapipe/wasm', import.meta.url).href);
    const lite = /Android|iPhone|iPad/i.test(navigator.userAgent) && (navigator.hardwareConcurrency || 4) <= 4;
    const model = new URL(`../models/pose_landmarker_${lite ? 'lite' : 'full'}.task`, import.meta.url).href;
    const make = delegate => PoseLandmarker.createFromOptions(fs, { baseOptions: { modelAssetPath: model, delegate }, runningMode: 'VIDEO', numPoses: 1, minPoseDetectionConfidence: 0.5, minTrackingConfidence: 0.5 });
    try { landmarker = await make('GPU'); } catch { landmarker = await make('CPU'); }
    return landmarker;
  })();
  try { return await loading; } finally { loading = null; }
}

// 음성 안내
const voice = {
  on: localStorage.getItem('pt.voice') !== 'off',
  last: {},
  say(text, key = text, gap = 3500) {
    if (!this.on || !('speechSynthesis' in window)) return;
    const now = performance.now();
    if (this.last[key] && now - this.last[key] < gap) return;
    this.last[key] = now;
    const u = new SpeechSynthesisUtterance(text);
    u.lang = 'ko-KR'; u.rate = 1.08;
    speechSynthesis.speak(u);
  },
  count(n) { if (!this.on) return; speechSynthesis.cancel(); this.say(String(n), 'n' + n, 0); },
};
export function setVoice(on) { voice.on = on; localStorage.setItem('pt.voice', on ? 'on' : 'off'); if (!on) speechSynthesis?.cancel(); }
export function voiceOn() { return voice.on; }

export class Session {
  constructor({ rule, video, canvas, onUpdate, onEvent }) {
    this.rule = rule; this.video = video; this.canvas = canvas; this.ctx = canvas.getContext('2d');
    this.onUpdate = onUpdate; this.onEvent = onEvent;
    this.tracker = new Tracker(rule);
    this.running = false; this.stream = null; this.facing = 'user'; this.lastVideoTime = -1;
  }
  async startCamera() {
    this.stopStream();
    this.stream = await navigator.mediaDevices.getUserMedia({ video: { facingMode: this.facing, width: { ideal: 1280 }, height: { ideal: 720 } }, audio: false });
    this.video.srcObject = this.stream; this.video.muted = true; this.video.playsInline = true;
    this.mirror = this.facing === 'user';
    await this.video.play();
    this.loop();
  }
  async flip() { this.facing = this.facing === 'user' ? 'environment' : 'user'; await this.startCamera(); }
  async startFile(file) {
    this.stopStream();
    this.video.srcObject = null; this.video.src = URL.createObjectURL(file); this.video.muted = true; this.mirror = false;
    this.video.playbackRate = 1;
    await this.video.play();
    this.loop();
  }
  loop() {
    this.running = true;
    const step = () => {
      if (!this.running) return;
      const v = this.video;
      if (v.readyState >= 2 && v.currentTime !== this.lastVideoTime) {
        this.lastVideoTime = v.currentTime;
        const now = performance.now();
        const res = landmarker.detectForVideo(v, now);
        this.draw(res);
        const lm = res.landmarks?.[0];
        if (lm) {
          const t = v.srcObject ? now / 1000 : v.currentTime;
          const out = this.tracker.update(lm, res.worldLandmarks?.[0], t, v.videoWidth / v.videoHeight);
          for (const e of out.events) this.handle(e);
          this.onUpdate?.(out);
        } else this.onUpdate?.({ reps: this.tracker.reps, phase: 'none', events: [] });
      }
      if (!v.srcObject && v.ended) { this.running = false; this.onEvent?.({ type: 'ended' }); return; }
      this.raf = requestAnimationFrame(step);
    };
    this.raf = requestAnimationFrame(step);
  }
  handle(e) {
    if (e.type === 'rep') { voice.count(e.n); if (e.msg) setTimeout(() => voice.say(e.msg, e.msg, 6000), 650); }
    else if (e.type === 'partial') voice.say(e.msg || '조금 더 크게 움직여 주세요.', 'partial', 4000);
    else if (e.msg) voice.say(e.msg, e.msg, 5000);
    this.onEvent?.(e);
  }
  draw(res) {
    const v = this.video, c = this.canvas, g = this.ctx;
    if (c.width !== v.videoWidth) { c.width = v.videoWidth; c.height = v.videoHeight; }
    g.clearRect(0, 0, c.width, c.height);
    const lm = res.landmarks?.[0];
    if (!lm) return;
    const X = p => (this.mirror ? 1 - p.x : p.x) * c.width, Y = p => p.y * c.height;
    g.lineWidth = Math.max(3, c.width / 220); g.strokeStyle = 'rgba(255,255,255,.9)';
    for (const [a, b] of CONNECT) {
      if ((lm[a].visibility ?? 1) < 0.4 || (lm[b].visibility ?? 1) < 0.4) continue;
      g.beginPath(); g.moveTo(X(lm[a]), Y(lm[a])); g.lineTo(X(lm[b]), Y(lm[b])); g.stroke();
    }
    g.fillStyle = '#ff5a1f';
    for (let i = 11; i < 33; i++) { if ((lm[i].visibility ?? 1) < 0.4) continue; g.beginPath(); g.arc(X(lm[i]), Y(lm[i]), Math.max(4, c.width / 160), 0, 7); g.fill(); }
  }
  stopStream() {
    this.running = false; cancelAnimationFrame(this.raf);
    this.stream?.getTracks().forEach(t => t.stop()); this.stream = null;
  }
  stop() { this.stopStream(); this.video.pause(); return this.tracker.summary(); }
  reset() { this.tracker.reset(); }
}

export { RULES };
