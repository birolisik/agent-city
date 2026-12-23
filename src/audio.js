// WebAudio ile kodla üretilen sesler (ses dosyası yok).
export class Sfx {
  constructor() { this.ctx = null; this.enabled = true; this.master = null; this.last = {}; this.listener = { x: 25, z: 17 }; this.birdT = 0; }
  init() {
    if (this.ctx) { if (this.ctx.state === 'suspended') this.ctx.resume(); return; }
    try {
      this.ctx = new (window.AudioContext || window.webkitAudioContext)();
      this.master = this.ctx.createGain(); this.master.gain.value = 0.9; this.master.connect(this.ctx.destination);
      const len = this.ctx.sampleRate * 0.6; this.noiseBuf = this.ctx.createBuffer(1, len, this.ctx.sampleRate);
      const d = this.noiseBuf.getChannelData(0); for (let i = 0; i < len; i++) d[i] = Math.random() * 2 - 1;
    } catch (e) { this.ctx = null; }
  }
  setEnabled(on) { this.enabled = on; if (this.master) this.master.gain.value = on ? 0.9 : 0; }
  vol(x, z, maxD = 26) {
    if (x === undefined) return 1;
    const d = Math.hypot(x - this.listener.x, z - this.listener.z); const k = Math.max(0, 1 - d / maxD); return k * k;
  }
  tone(freq, dur, type = 'sine', gain = 0.08, t0 = 0, freqEnd = null) {
    const c = this.ctx, t = c.currentTime + t0; const o = c.createOscillator(), g = c.createGain();
    o.type = type; o.frequency.setValueAtTime(freq, t); if (freqEnd) o.frequency.exponentialRampToValueAtTime(freqEnd, t + dur);
    g.gain.setValueAtTime(0.0001, t); g.gain.exponentialRampToValueAtTime(gain, t + 0.008); g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
    o.connect(g); g.connect(this.master); o.start(t); o.stop(t + dur + 0.02);
  }
  noise(dur, freq, q, gain, t0 = 0, type = 'bandpass') {
    const c = this.ctx, t = c.currentTime + t0; const s = c.createBufferSource(); s.buffer = this.noiseBuf;
    const f = c.createBiquadFilter(); f.type = type; f.frequency.value = freq; f.Q.value = q; const g = c.createGain();
    g.gain.setValueAtTime(gain, t); g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
    s.connect(f); f.connect(g); g.connect(this.master); s.start(t); s.stop(t + dur + 0.02);
  }
  play(name, x, z, selected = false) {
    if (!this.ctx || !this.enabled) return;
    const now = performance.now(); const gapMin = { step: 120, talk: 90, tennis: 60, pingpong: 40 }[name] || 40;
    if (this.last[name] && now - this.last[name] < gapMin) return; this.last[name] = now;
    let v = this.vol(x, z); if (selected) v = Math.max(v, 0.5); if (v < 0.02) return;
    switch (name) {
      case 'step': this.noise(0.05, 500 + Math.random() * 200, 0.8, 0.07 * v, 0, 'lowpass'); break;
      case 'door': this.tone(660, 0.12, 'sine', 0.07 * v); this.tone(880, 0.16, 'sine', 0.06 * v, 0.1); break;
      case 'ding': this.tone(1046, 0.35, 'sine', 0.09 * v); this.tone(1568, 0.4, 'sine', 0.05 * v, 0.07); break;
      case 'talk': this.tone(280 + Math.random() * 260, 0.07, 'triangle', 0.045 * v); break;
      case 'tennis': this.tone(520, 0.08, 'sine', 0.12 * v, 0, 280); this.noise(0.04, 1500, 1, 0.05 * v); break;
      case 'pingpong': this.tone(1500, 0.04, 'sine', 0.08 * v, 0, 900); break;
      case 'hit': this.tone(160, 0.12, 'sine', 0.1 * v, 0, 80); break;
      case 'splash': this.noise(0.5, 900, 0.7, 0.14 * v); this.noise(0.3, 2200, 1, 0.05 * v, 0.05); break;
      case 'fanfare': [523, 659, 784, 1046].forEach((f, i) => this.tone(f, 0.22, 'triangle', 0.1 * Math.max(v, 0.5), i * 0.11)); this.tone(1046, 0.6, 'triangle', 0.08, 0.5); break;
      case 'zapcharge': this.tone(300, 0.4, 'sawtooth', 0.05 * v, 0, 1400); break;
      case 'firecharge': this.noise(0.5, 400, 0.6, 0.12 * v, 0, 'lowpass'); this.tone(120, 0.4, 'sawtooth', 0.04 * v, 0, 260); break;
      case 'zap': this.noise(0.25, 3200, 1.2, 0.14 * v); this.tone(900, 0.2, 'square', 0.06 * v, 0, 120); break;
      case 'fire': this.noise(0.45, 600, 0.5, 0.2 * v, 0, 'lowpass'); this.tone(90, 0.3, 'triangle', 0.1 * v, 0, 50); break;
      case 'ko': this.tone(520, 0.5, 'triangle', 0.1 * v, 0, 120); this.noise(0.3, 300, 0.5, 0.1 * v, 0.1, 'lowpass'); break;
      case 'click': this.tone(900, 0.04, 'square', 0.03); break;
      case 'bird': { const f = 2200 + Math.random() * 1200; this.tone(f, 0.09, 'sine', 0.025 * v, 0, f * 1.25); this.tone(f * 1.1, 0.1, 'sine', 0.02 * v, 0.12, f * 0.9); break; }
    }
  }
  ambient(dt, isDay, x, z) {
    if (!this.ctx || !this.enabled || !isDay) return; this.birdT -= dt;
    if (this.birdT <= 0) { this.birdT = 3 + Math.random() * 7; this.play('bird', this.listener.x + (Math.random() - 0.5) * 20, this.listener.z + (Math.random() - 0.5) * 10); }
  }
}

// İnsan sesiyle konuşma: tarayıcının/Windows'un yerleşik Türkçe sesleri (Web Speech API). İndirme yok.
export class Voices {
  constructor() {
    this.ok = typeof window !== 'undefined' && 'speechSynthesis' in window; this.enabled = true; this.list = []; this.f = null; this.m = null;
    this.busyUntil = 0; this.lastId = null;
    this.isPrivate = () => false; // gerçek iş başlığı geçen cümle çevrimiçi sese gönderilmez
    if (!this.ok) return;
    const load = () => {
      const all = speechSynthesis.getVoices().filter((v) => /^tr(-|_|$)/i.test(v.lang));
      const score = (v) => (/natural|online|neural/i.test(v.name) ? 10 : 0) + (/google/i.test(v.name) ? 3 : 0) + (v.localService ? 0 : 1);
      all.sort((a, b) => score(b) - score(a)); this.list = all;
      const fem = /emel|seda|filiz|yelda|zeynep|female|kadın/i, male = /ahmet|tolga|male|erkek/i;
      this.f = all.find((v) => fem.test(v.name)) || null; this.m = all.find((v) => male.test(v.name) && !fem.test(v.name)) || null;
      if (!this.f) this.f = all[0] || null; if (!this.m) this.m = all.find((v) => v !== this.f) || all[0] || null;
    };
    load(); speechSynthesis.onvoiceschanged = load;
  }
  get available() { return this.ok && this.list.length > 0; }
  get natural() { return [this.f, this.m].some((v) => v && /natural|online|neural/i.test(v.name)); }
  get names() { return this.list.map((v) => v.name); }
  pitchOf(id) { let h = 0; for (const c of id) h = (h * 31 + c.charCodeAt(0)) >>> 0; return h; }
  // true dönerse konuşuldu (bip çalınmaz)
  speak(agent, text, { near, selected }) {
    if (!this.available || !this.enabled) return false;
    if (!selected && !near) return false;
    const now = performance.now();
    if (now < this.busyUntil && !selected) return false; // aynı anda tek kişi konuşsun
    const clean = text.replace(/[\u{1F000}-\u{1FFFF}\u{2600}-\u{27BF}\u{FE0F}]/gu, '').replace(/\s+/g, ' ').trim();
    if (!clean) return false;
    const pick = agent.def.cinsiyet === 'k' ? this.f : this.m;
    if (!(pick?.localService && !/natural|online|neural/i.test(pick.name)) && this.isPrivate(text)) return false;
    if (selected || now >= this.busyUntil) speechSynthesis.cancel();
    const u = new SpeechSynthesisUtterance(clean);
    const female = agent.def.cinsiyet === 'k'; const v = female ? this.f : this.m; if (v) { u.voice = v; u.lang = v.lang; } else u.lang = 'tr-TR';
    const h = this.pitchOf(agent.id);
    const sameVoice = this.f === this.m; // tek ses varsa kadın/erkek farkını perdeyle ver
    let pitch = 0.92 + (h % 17) / 100; if (sameVoice) pitch += female ? 0.25 : -0.18;
    if (agent.role === 'ceo') pitch -= 0.08;
    const nat = v && /natural|online|neural/i.test(v.name);
    if (nat && !sameVoice) { u.pitch = 1; u.rate = 1; } else { u.pitch = Math.max(0.5, Math.min(1.8, pitch)); u.rate = 1.0 + ((h >> 5) % 9) / 100; }
    u.volume = selected ? 1 : 0.85;
    this.busyUntil = now + Math.min(6000, 700 + clean.length * 70);
    u.onend = () => { this.busyUntil = 0; };
    speechSynthesis.speak(u); this.lastId = agent.id;
    return true;
  }
  stop() { if (this.ok) speechSynthesis.cancel(); this.busyUntil = 0; }
}
