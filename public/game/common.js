// Dùng chung cho màn người chơi và người dẫn
const WASTES = [
  { k: 'D', name: 'Lỗi', en: 'Defects', color: '#F25F5C', icon: '<circle cx="12" cy="12" r="9"/><path d="M9 9l6 6M15 9l-6 6"/>' },
  { k: 'O', name: 'Sản xuất thừa', en: 'Overproduction', color: '#FF9F1C', icon: '<rect x="3" y="13" width="8" height="8" rx="1"/><rect x="13" y="13" width="8" height="8" rx="1"/><rect x="8" y="3" width="8" height="8" rx="1"/>' },
  { k: 'W', name: 'Chờ đợi', en: 'Waiting', color: '#FFD23F', icon: '<circle cx="12" cy="12" r="9"/><path d="M12 7v5l3 2"/>' },
  { k: 'N', name: 'Không tận dụng năng lực', short: 'Năng lực', en: 'Non-utilized talent', color: '#A06CD5', icon: '<path d="M9 18h6M10 21h4"/><path d="M12 3a6 6 0 0 0-4 10.5c.7.7 1 1.5 1 2.5h6c0-1 .3-1.8 1-2.5A6 6 0 0 0 12 3z"/>' },
  { k: 'T', name: 'Vận chuyển', en: 'Transportation', color: '#3A86FF', icon: '<path d="M3 6h11v9H3z"/><path d="M14 9h4l3 3v3h-7"/><circle cx="7" cy="17.5" r="2"/><circle cx="17" cy="17.5" r="2"/>' },
  { k: 'I', name: 'Tồn kho', en: 'Inventory', color: '#8AC926', icon: '<path d="M3 21V9l9-5 9 5v12"/><path d="M7 21v-8h10v8M7 17h10"/>' },
  { k: 'M', name: 'Thao tác thừa', en: 'Motion', color: '#2EC4B6', icon: '<circle cx="13" cy="4" r="2"/><path d="M9 21l3-7 3 3v4"/><path d="M7 12l3-4h4l3 4"/><path d="M12 14l-1-6"/>' },
  { k: 'E', name: 'Công đoạn thừa', en: 'Extra-processing', color: '#FF70A6', icon: '<path d="M12 3l9 5-9 5-9-5 9-5z"/><path d="M3 12l9 5 9-5"/><path d="M3 16l9 5 9-5"/>' },
];
const W = Object.fromEntries(WASTES.map((w) => [w.k, w]));
const wasteLabel = (k) => (W[k] ? `${k} · ${W[k].name}` : '-');
const svgIcon = (k, size = 24) => `<svg width="${size}" height="${size}" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${W[k].icon}</svg>`;

function esc(s) {
  return String(s ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
}
const fmt = (n) => Number(n || 0).toLocaleString('vi-VN');
const $ = (sel, root = document) => root.querySelector(sel);

function store(key, value) {
  try {
    if (value === undefined) { const v = localStorage.getItem(key); return v ? JSON.parse(v) : null; }
    if (value === null) localStorage.removeItem(key); else localStorage.setItem(key, JSON.stringify(value));
  } catch (e) { return null; }
  return value;
}

async function api(path, body) {
  const opts = body ? { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify(body) } : { cache: 'no-store' };
  const res = await fetch(`/api/game/${path}`, opts);
  let data = {};
  try { data = await res.json(); } catch (e) { data = { error: 'Mất kết nối máy chủ.' }; }
  if (!res.ok) { const err = new Error(data.error || 'Lỗi kết nối.'); err.status = res.status; throw err; }
  return data;
}

// Đồng hồ máy chủ: bù lệch giờ giữa điện thoại và máy chủ để đếm ngược khớp nhau
const clock = {
  offset: 0,
  sync(serverNow) { if (serverNow) this.offset = serverNow - Date.now(); },
  now() { return Date.now() + this.offset; },
  left(startedAt, duration) { return Math.max(0, duration - (this.now() - startedAt) / 1000); },
};

// ---------- Âm thanh tổng hợp bằng Web Audio (không cần file nhạc) ----------
class Music {
  constructor() { this.ctx = null; this.master = null; this.loopTimer = null; this.volume = 0.9; }
  ensure() {
    const C = window.AudioContext || window.webkitAudioContext;
    if (!C) return null;
    if (!this.ctx) { try { this.ctx = new C(); } catch (e) { return null; } }
    if (this.ctx.state === 'suspended') this.ctx.resume();
    if (!this.master) {
      const ctx = this.ctx;
      // master -> gentle compressor (keeps the mix even on a projector's speakers)
      this.master = ctx.createGain(); this.master.gain.value = this.volume;
      const comp = ctx.createDynamicsCompressor(); comp.threshold.value = -18; comp.ratio.value = 3; comp.attack.value = 0.01; comp.release.value = 0.2;
      this.master.connect(comp); comp.connect(ctx.destination);
      // echo send: notes routed here get a soft, filtered echo that fills the room without more notes
      this.send = ctx.createGain(); this.send.gain.value = 1;
      const dl = ctx.createDelay(1); dl.delayTime.value = 0.32;
      const fb = ctx.createGain(); fb.gain.value = 0.28;
      const tone = ctx.createBiquadFilter(); tone.type = 'lowpass'; tone.frequency.value = 2200;
      const wet = ctx.createGain(); wet.gain.value = 0.35;
      this.send.connect(dl); dl.connect(tone); tone.connect(fb); fb.connect(dl); tone.connect(wet); wet.connect(this.master);
    }
    return this.ctx;
  }
  stop() {
    if (this.loopTimer) { clearInterval(this.loopTimer); this.loopTimer = null; }
    if (this.master) { const m = this.master; m.gain.setTargetAtTime(0, this.ctx.currentTime, 0.03); setTimeout(() => m.disconnect(), 300); this.master = null; }
  }
  hz(semi) { return 440 * Math.pow(2, semi / 12); }
  // one synth note: o = { lpf, echo (0..1 sent to the echo), attack }
  note(freq, t, dur, type = 'square', vol = 0.1, o = {}) {
    const ctx = this.ensure(); if (!ctx || !this.master) return;
    const osc = ctx.createOscillator(); const g = ctx.createGain();
    osc.type = type; osc.frequency.setValueAtTime(freq, t);
    const atk = o.attack || 0.01;
    g.gain.setValueAtTime(0.0001, t);
    g.gain.exponentialRampToValueAtTime(vol, t + atk);
    g.gain.exponentialRampToValueAtTime(0.0001, t + Math.max(dur, atk + 0.02));
    let out = osc;
    if (o.lpf) { const f = ctx.createBiquadFilter(); f.type = 'lowpass'; f.frequency.setValueAtTime(o.lpf, t); osc.connect(f); out = f; }
    out.connect(g); g.connect(this.master);
    if (o.echo && this.send) { const e = ctx.createGain(); e.gain.value = o.echo; g.connect(e); e.connect(this.send); }
    osc.start(t); osc.stop(t + dur + 0.05);
  }
  // ---- soft drums made from noise and a falling sine ----
  noiseBuf() {
    if (!this._noise) {
      const ctx = this.ctx; const b = ctx.createBuffer(1, ctx.sampleRate * 0.5, ctx.sampleRate); const d = b.getChannelData(0);
      for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1;
      this._noise = b;
    }
    return this._noise;
  }
  hit(t, dur, vol, type, freq) {
    const ctx = this.ensure(); if (!ctx || !this.master) return;
    const src = ctx.createBufferSource(); src.buffer = this.noiseBuf();
    const f = ctx.createBiquadFilter(); f.type = type; f.frequency.value = freq;
    const g = ctx.createGain(); g.gain.setValueAtTime(vol, t); g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
    src.connect(f); f.connect(g); g.connect(this.master); src.start(t); src.stop(t + dur + 0.02);
  }
  hat(t, vol = 0.05) { this.hit(t, 0.04, vol, 'highpass', 7000); }
  clap(t, vol = 0.07) { this.hit(t, 0.12, vol, 'bandpass', 1500); }
  kick(t, vol = 0.22) {
    const ctx = this.ensure(); if (!ctx || !this.master) return;
    const o = ctx.createOscillator(); const g = ctx.createGain();
    o.type = 'sine'; o.frequency.setValueAtTime(140, t); o.frequency.exponentialRampToValueAtTime(42, t + 0.14);
    g.gain.setValueAtTime(vol, t); g.gain.exponentialRampToValueAtTime(0.0001, t + 0.22);
    o.connect(g); g.connect(this.master); o.start(t); o.stop(t + 0.25);
  }
  // Bộ lặp có lookahead: fn(step, time) trả về độ dài bước (giây)
  loop(fn) {
    this.stop();
    const ctx = this.ensure(); if (!ctx) return;
    let next = ctx.currentTime + 0.08, step = 0;
    this.loopTimer = setInterval(() => {
      while (next < ctx.currentTime + 0.15) { const d = fn(step, next); next += d; step++; }
    }, 25);
  }
  // A groove that does not sound like a loop: an 8-bar chord progression, four melody phrases that rotate
  // against it (the pairing only repeats after 32 bars), notes built from the chord of the moment so nothing clashes,
  // a few random rests and a new octave each time round. cfg: { bpm, key, prog: [[semi, 'M'|'m'], ...], drums, lead }
  groove(cfg) {
    const step = 60 / cfg.bpm / 2; // eighth notes
    const PH = [
      [0, null, 1, 2, null, 1, 3, null],
      [2, null, 3, null, 2, 1, 0, null],
      [null, 0, 1, null, 2, null, 4, 3],
      [3, 2, null, 1, 2, null, 0, null],
    ];
    let lift = 0;
    this.loop((s, t) => {
      const bar = Math.floor(s / 8); const pos = s % 8;
      const [root, q] = cfg.prog[bar % cfg.prog.length];
      const r = cfg.key + root;
      const tones = [0, q === 'm' ? 3 : 4, 7, 12, q === 'm' ? 15 : 16];
      if (pos === 0 && bar % cfg.prog.length === 0) lift = [0, 12, 0, 7][Math.floor(bar / cfg.prog.length) % 4];
      // pad: the whole chord, slow attack, quiet
      if (pos === 0) [0, tones[1], 7].forEach((x) => this.note(this.hz(r + x - 12), t, step * 8, 'triangle', 0.022, { attack: 0.25, lpf: 1400, echo: 0.3 }));
      // bass: root with a little push on the off-beats
      if ([0, 3, 4, 6].includes(pos)) this.note(this.hz(r - 24 + (pos === 6 ? 7 : 0)), t, step * 0.9, 'triangle', 0.13, { lpf: 700 });
      // lead: the rotating phrase, from the current chord
      if (cfg.lead !== false) {
        const ph = PH[(bar + Math.floor(bar / cfg.prog.length)) % PH.length];
        const d = ph[pos];
        if (d !== null && Math.random() > 0.1) this.note(this.hz(r + tones[d] + lift), t, step * 0.9, 'square', 0.035, { lpf: 2600, echo: 0.45 });
      }
      // light drums
      if (cfg.drums) {
        if (pos === 0 || pos === 4) this.kick(t, 0.18);
        if (pos === 2 || pos === 6) this.clap(t, 0.05);
        if (pos % 2 === 1 && Math.random() > 0.15) this.hat(t, 0.035);
      }
      return step;
    });
  }
  // Nhạc chờ ở phòng chờ: vui, có trống nhẹ (C trưởng, I-V-vi-IV rồi ii-V-I)
  lobby() { this.groove({ bpm: 112, key: -9, drums: true, prog: [[0, 'M'], [7, 'M'], [9, 'm'], [5, 'M'], [2, 'm'], [7, 'M'], [0, 'M'], [7, 'M']] }); }
  // Nhạc nền bảng xếp hạng: sáng, thoải mái hơn (F trưởng)
  board() { this.groove({ bpm: 96, key: -4, drums: true, prog: [[0, 'M'], [9, 'm'], [5, 'M'], [7, 'M']] }); }
  // Nhạc hồi hộp khi phát câu hỏi: nhịp bass đều, bộ lọc mở dần theo thời gian, 5 giây cuối nhanh và dồn dập hơn.
  // Mỗi câu một giọng khác (variant = số câu) nên 8 câu không nghe giống hệt nhau.
  suspense(getLeft, variant = 0) {
    const key = [0, 3, -2, 5, 2, -4, 7, -5][variant % 8] - 12; // A minor shifted per question
    const prog = [[0, 'm'], [-4, 'M'], [-2, 'M'], [-5, 'M']]; // i - VI - VII - V
    const total = Math.max(1, getLeft());
    let s16 = 0;
    this.loop((s, t) => {
      const left = getLeft(); const fast = left <= 5;
      const bar = Math.floor(s16 / 8); const pos = s16 % 8; s16++;
      const [root, q] = prog[bar % prog.length];
      const r = key + root;
      const open = 500 + (1 - left / total) * 1800; // filter opens as time runs out
      this.note(this.hz(r - 12 + (pos % 2 ? 12 : 0)), t, 0.16, 'sawtooth', 0.05, { lpf: open });
      if (pos === 0) [0, q === 'm' ? 3 : 4, 7].forEach((x) => this.note(this.hz(r + x), t, 1.6, 'triangle', 0.02, { attack: 0.3, lpf: 1200, echo: 0.3 }));
      if (pos === 0 || pos === 4 || (fast && pos % 2 === 0)) this.kick(t, fast ? 0.2 : 0.14);
      this.hat(t, pos % 2 ? 0.02 : 0.035);
      // a small question motif every two bars, different each time round
      if (pos === 6 && bar % 2 === 1 && !fast) {
        const up = [[7, 12], [10, 7], [12, 15], [3, 7]][Math.floor(bar / 2) % 4];
        this.note(this.hz(r + up[0] + 12), t, 0.1, 'triangle', 0.05, { echo: 0.5 });
        this.note(this.hz(r + up[1] + 12), t + step2(fast) / 2, 0.14, 'triangle', 0.05, { echo: 0.5 });
      }
      if (fast && pos % 4 === 2) this.note(this.hz(r + 24), t, 0.05, 'square', 0.025, { lpf: 3000 });
      return step2(fast);
    });
    function step2(fast) { return fast ? 0.14 : 0.24; }
  }
  beep() { const c = this.ensure(); if (c) this.note(880, c.currentTime, 0.15, 'sine', 0.18); }
  buzzer() { this.stop(); const c = this.ensure(); if (!c) return; const t = c.currentTime; this.note(110, t, 0.9, 'sawtooth', 0.12); this.note(116, t, 0.9, 'sawtooth', 0.1); }
  fanfare() {
    this.stop(); const c = this.ensure(); if (!c) return; const t0 = c.currentTime + 0.03;
    [3, 7, 10, 15, 10, 15].forEach((s, k) => this.note(this.hz(s), t0 + k * 0.1, 0.12, 'square', 0.06));
    this.kick(t0 + 0.65, 0.22); this.clap(t0 + 0.65, 0.06);
    [3, 7, 10, 15].forEach((s) => this.note(this.hz(s), t0 + 0.65, 1.2, 'triangle', 0.08, { echo: 0.5 }));
    for (let k = 0; k < 12; k++) this.note(this.hz(24 + Math.floor(Math.random() * 12)), t0 + 0.7 + k * 0.06, 0.07, 'triangle', 0.04);
  }
  champion() {
    this.stop(); const c = this.ensure(); if (!c) return; const t0 = c.currentTime + 0.03;
    const seq = [[3, 0.15], [3, 0.15], [3, 0.15], [7, 0.45], [5, 0.15], [7, 0.15], [10, 0.6], [15, 1.2]];
    let t = t0;
    seq.forEach(([s, d]) => { this.note(this.hz(s), t, d * 0.95, 'square', 0.07); this.note(this.hz(s - 12), t, d * 0.95, 'triangle', 0.06); t += d; });
  }
  wah() {
    this.stop(); const ctx = this.ensure(); if (!ctx) return; const t0 = ctx.currentTime + 0.03;
    [196, 185, 175, 165].forEach((f, k) => {
      const t = t0 + k * 0.38; const dur = k === 3 ? 1.0 : 0.32;
      const o = ctx.createOscillator(); const flt = ctx.createBiquadFilter(); const g = ctx.createGain();
      o.type = 'sawtooth'; o.frequency.setValueAtTime(f, t);
      if (k === 3) { const l = ctx.createOscillator(); const lg = ctx.createGain(); l.frequency.value = 6; lg.gain.value = 5; l.connect(lg); lg.connect(o.frequency); l.start(t); l.stop(t + dur + 0.05); }
      flt.type = 'lowpass'; flt.frequency.setValueAtTime(400, t); flt.frequency.linearRampToValueAtTime(1400, t + 0.08); flt.frequency.linearRampToValueAtTime(500, t + dur);
      g.gain.setValueAtTime(0.0001, t); g.gain.exponentialRampToValueAtTime(0.15, t + 0.03); g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
      o.connect(flt); flt.connect(g); g.connect(this.master); o.start(t); o.stop(t + dur + 0.05);
    });
  }
  pop() { const c = this.ensure(); if (c) { this.note(660, c.currentTime, 0.06, 'triangle', 0.08); this.note(990, c.currentTime + 0.05, 0.08, 'triangle', 0.06); } }
}
