// Simülasyon çekirdeği: zaman, ajanlar, ihtiyaçlar, projeler/görevler, odalar, olay günlüğü.
import { createTournament } from './tournament.js';
import { RNG } from './rng.js';
import { createBehaviors } from './behaviors.js';

const PI = Math.PI;
const WALK_SPEED = 2.35;
const clamp = (x, a, b) => Math.min(b, Math.max(a, x));
const wrapAngle = (a) => { while (a > PI) a -= PI * 2; while (a < -PI) a += PI * 2; return a; };

export const DAYS = ['Pazartesi', 'Salı', 'Çarşamba', 'Perşembe', 'Cuma', 'Cumartesi', 'Pazar'];
export const NEED_KEYS = ['tired', 'bored', 'lonely', 'stress', 'hungry'];
const SPOT_Y = { treadmill: 0.125, sofa: 0.04, lounger: 0.0, swim: -0.12 };

export class Agent {
  constructor(sim, def, seat) {
    this.sim = sim; this.def = def; this.id = def.id; this.name = def.ad; this.role = def.rol; this.dept = def.dept || null;
    this.title = def.unvan; this.verim = def.verim || 1;
    this.seat = seat; if (seat) seat.owner = this.id;
    this.x = 0; this.z = 0; this.y = 0; this.yaw = 0; this.targetYaw = 0;
    this.present = false; this.leaving = false;
    this.path = []; this.moving = false; this.speedNow = 0; this.inWater = false; this.poolEntry = null; this.stepT = 0; this.rippleT = 0;
    this.anim = 'idle'; this.hold = { r: null, l: null }; this.outfit = 'work'; this.expr = 'open';
    const r = sim.rng;
    this.needs = { tired: r.range(8, 30), bored: r.range(10, 40), lonely: r.range(10, 40), stress: r.range(5, 25), hungry: r.range(5, 25) };
    this.needFx = null; this.rateMul = { bored: def.rol === 'asistan' ? 1.35 : 1 };
    this.gen = null; this.waitFn = null; this.busy = 0; this.working = false; this.run = false; this.swim = null; this.spotY = 0;
    this.tasks = []; this.bubble = null; this.emotes = [];
    this.nextBreakAt = 0; this.thr = r.range(60, 74); this.blocked = {}; this.forceBreak = false; this.eveningDone = false;
    this.arriveAt = 0; this.leaveAt = 0; this.poolAt = 0; this.lunchDone = -1; this.lastTourAt = 0;
    this.spots = new Set(); this.activity = 'Bekliyor'; this.lookAt = null; this.selected = false;
    this.stats = { tamamlanan: 0, mola: 0 };
  }
  get tile() { return [Math.floor(this.x), Math.floor(this.z)]; }

  cancel() {
    if (this.gen) { try { this.gen.return(); } catch (e) { /* temizlik */ } }
    this.gen = null; this.waitFn = null; this.working = false; this.run = false; this.swim = null; this.needFx = null; this.busy = 0;
    this.hold = { r: null, l: null }; this.lookAt = null; this.spotY = 0;
    for (const s of [...this.spots]) this.sim.release(s);
    if (this.outfit !== 'work' && !this.inWater) this.outfit = 'work';
    this.path.length = 0; this.anim = 'idle';
  }

  update(dtSim, dtMin) {
    const sim = this.sim;
    // ihtiyaçlar
    this.updateNeeds(dtMin);
    // hareket
    this.moving = false;
    if (this.swim) {
      const s = this.swim; s.x += s.dir * 1.0 * dtSim; if (s.x > s.x1) { s.x = s.x1; s.dir = -1; } if (s.x < s.x0) { s.x = s.x0; s.dir = 1; }
      this.x += (s.x - this.x) * Math.min(1, dtSim * 4); this.targetYaw = s.dir > 0 ? PI / 2 : -PI / 2;
      this.rippleT -= dtSim; if (this.rippleT <= 0) { this.rippleT = 0.7; sim.hooks.ripple?.(this.x, this.z); }
    } else if (this.path.length) {
      const wp = this.path[0]; const dx = wp.x - this.x, dz = wp.z - this.z; const d = Math.hypot(dx, dz);
      const sp = (this.inWater ? 1.25 : WALK_SPEED) * (this.def.hiz || 1) * (this.sprint ? 1.9 : 1); const step = sp * dtSim;
      if (d <= step || d < 0.001) { this.x = wp.x; this.z = wp.z; this.path.shift(); } else { this.x += (dx / d) * step; this.z += (dz / d) * step; }
      if (d > 0.01) this.targetYaw = Math.atan2(dx, dz);
      this.moving = true; this.speedNow = sp;
      this.stepT -= dtSim; if (this.stepT <= 0 && !this.inWater) { this.stepT = 0.32; sim.hooks.sound?.('step', this.x, this.z, this.id); }
      if (this.inWater) { this.rippleT -= dtSim; if (this.rippleT <= 0) { this.rippleT = 0.5; sim.hooks.ripple?.(this.x, this.z); } }
    }
    this.inWater = sim.model.inWater(this.x, this.z);
    if (this.lookAt && !this.moving) this.targetYaw = Math.atan2(this.lookAt.x - this.x, this.lookAt.z - this.z);
    this.yaw += wrapAngle(this.targetYaw - this.yaw) * Math.min(1, dtSim * 9);
    const ty = this.inWater ? SPOT_Y.swim : this.spotY;
    this.y += (ty - this.y) * Math.min(1, dtSim * 6);
    // baloncuk süresi
    if (this.bubble && sim.sec > this.bubble.until) this.bubble = null;
    // davranış
    if (!this.present) return;
    if (!this.gen && !sim.paused) this.gen = sim.beh.decide(this) || sim.beh.idle(this, 2);
    let guard = 0;
    while (this.gen && guard++ < 6) {
      if (this.waitFn) { let ok = false; try { ok = this.waitFn(); } catch (e) { ok = true; } if (!ok) break; this.waitFn = null; }
      let r;
      try { r = this.gen.next(); } catch (e) { console.error('Davranış hatası:', this.id, e); this.gen = null; this.cancel(); break; }
      if (r.done) { this.gen = null; this.waitFn = null; break; }
      if (typeof r.value === 'function') this.waitFn = r.value; else break;
    }
  }

  updateNeeds(dtMin) {
    if (!this.present) return;
    const n = this.needs, base = { tired: 0.14, bored: 0.3, lonely: 0.15, stress: 0.2, hungry: 0.2 };
    let fx = this.needFx;
    if (!fx) {
      fx = { ...base };
      if (this.working) { fx.stress += 0.06 * Math.max(1, this.tasks.length) + (this.sim.urgentActive() ? 0.2 : 0); fx.bored += 0.05; }
      else if (!this.tasks.length && this.role === 'calisan') fx.bored += 0.2;
      if (this.moving) fx.tired += 0.05;
    }
    for (const k of NEED_KEYS) n[k] = clamp(n[k] + ((fx[k] ?? base[k]) * (k === 'bored' && !this.needFx ? this.rateMul.bored : 1)) * dtMin, 0, 100);
  }

  get mood() {
    const n = this.needs; const worst = Math.max(n.tired, n.bored, n.stress, n.lonely, n.hungry);
    if (worst > 85) return 'bitkin'; if (worst > 65) return 'rahatsız'; if (this.expr === 'happy') return 'mutlu'; return 'iyi';
  }
}

export class Sim {
  constructor({ model, chars, projects, dialogs, settings, hooks = {} }) {
    this.model = model; this.cfgChars = chars; this.projectTpls = projects; this.dialogs = dialogs; this.settings = settings; this.hooks = hooks;
    // yardımcı model fonksiyonu
    this.pools = model.items.filter((i) => i.t === 'pool').map((i) => i.rect);
    model.inWater = (x, z) => this.pools.some(([rx, rz, rw, rd]) => x > rx && x < rx + rw && z > rz && z < rz + rd);
    this.rng = new RNG(settings.oyun.tohum);
    this.minutes = Math.round(settings.oyun.baslangicSaati * 60); this.sec = 0;
    this.mult = 1; this.paused = false; this.day = -1;
    this.agents = new Map(); this.projects = []; this.history = []; this.log = []; this.calls = []; this.pickups = []; this.reports = [];
    this.rallies = []; this.meeting = null; this.idSeq = 1; this.lastProjectEndAt = this.minutes - 30;
    this.llm = { enabled: false };
    this.live = !!settings.canli; this.liveQ = []; this.liveBase = this.minutes; // canlı mod: işler Claude Code'dan gelir
    this.beh = createBehaviors(this);
    this.tour = createTournament(this, this.beh);
    this.ceoPool = settings.oyun.ceoHavuzda !== false;
    // ajanlar
    const seatsByDept = {};
    const deskSpots = model.spots.filter((s) => s.kind === 'work');
    deskSpots.forEach((s) => { const item = model.items[s.item]; s.dept = item.dept; (seatsByDept[item.dept] = seatsByDept[item.dept] || []).push(s); });
    for (const def of chars.karakterler) {
      let seat = null;
      if (def.rol === 'ceo') seat = model.spots.find((s) => s.kind === 'ceoseat');
      else if (def.rol === 'asistan') seat = model.spots.find((s) => s.kind === 'asstseat');
      else seat = (seatsByDept[def.dept] || []).find((s) => !s.owner);
      this.addAgentInternal(def, seat);
    }
    this.newDay(Math.floor(this.minutes / 1440), true);
  }

  addAgentInternal(def, seat) { const a = new Agent(this, def, seat); this.agents.set(def.id, a); return a; }
  get ceo() { return this.agents.get('ceo'); }
  get assistant() { return this.agents.get('asistan'); }
  list() { return [...this.agents.values()]; }
  present() { return this.list().filter((a) => a.present); }
  // canlı modda gün hiç bitmez: saat 10:00–17:00 arasında döner
  get todMin() { return this.live ? 600 + (this.minutes - this.liveBase) % 420 : this.minutes % 1440; }
  get hour() { return this.todMin / 60; }
  get dayNo() { return Math.floor(this.minutes / 1440); }
  get dayName() { return DAYS[this.dayNo % 7]; }
  clockText() { if (this.live) return new Date().toLocaleTimeString('tr-TR', { hour: '2-digit', minute: '2-digit' }); const m = Math.floor(this.todMin); return `${String(Math.floor(m / 60)).padStart(2, '0')}:${String(m % 60).padStart(2, '0')}`; }

  // ----- olaylar / metin -----
  emit(type, text, actor = null, extra = {}) {
    const e = { id: this.idSeq++, minute: this.minutes, day: this.dayNo, clock: this.clockText(), type, text, actor, ...extra };
    this.log.push(e); if (this.log.length > 300) this.log.shift();
    this.hooks.log?.(e);
    return e;
  }
  line(key, vars = {}) {
    const arr = this.dialogs[key] || [key];
    let s = this.rng.pick(arr);
    for (const [k, v] of Object.entries(vars)) s = s.split(`{${k}}`).join(v);
    return s;
  }

  // ----- zaman çizelgesi -----
  newDay(day, first = false) {
    this.day = day;
    const base = day * 1440, r = this.rng;
    for (const a of this.list()) {
      a.eveningDone = false; a.leaving = false; a.lunchDone = -1;
      if (a.role === 'ceo') { a.arriveAt = base + r.range(540, 560); a.leaveAt = base + r.range(1130, 1190); a.poolAt = base + r.range(14.3 * 60, 16.2 * 60); }
      else if (a.role === 'asistan') { a.arriveAt = base + r.range(520, 540); a.leaveAt = base + r.range(1100, 1170); }
      else { a.arriveAt = base + r.range(525, 575); a.leaveAt = base + r.range(1075, 1150); }
      if (first) a.arriveAt = this.minutes + r.range(0, 9);
      a.nextBreakAt = a.arriveAt + r.range(60, 110);
      a.thr = r.range(60, 74);
      a.needs = { tired: r.range(5, 25), bored: r.range(10, 35), lonely: r.range(10, 35), stress: r.range(5, 25), hungry: r.range(5, 22) };
    }
    this.projectPlanned = false;
    this.hooks.newDay?.(day);
  }
  isLeaveTime(a) { return !this.live && this.minutes >= a.leaveAt; }
  urgentActive() { return this.projects.some((p) => p.state === 'aktif' && p.urgent); }

  // ----- noktalar -----
  freeSpot(kind, ch, filter = null) {
    let best = null, bd = 1e9;
    for (const s of this.model.spots) {
      if (s.kind !== kind || s.occupant) continue;
      if (filter && !filter(s)) continue;
      const d = Math.hypot(s.x - (ch?.x ?? 0), s.z - (ch?.z ?? 0)) + this.rng.next() * 2;
      if (d < bd) { bd = d; best = s; }
    }
    return best;
  }
  freePair(kind) {
    const pairs = {};
    for (const s of this.model.spots) if (s.kind === kind) (pairs[s.pair] = pairs[s.pair] || {})[s.side] = s;
    const ok = Object.values(pairs).filter((p) => p.A && p.B && !p.A.occupant && !p.B.occupant);
    return ok.length ? this.rng.pick(ok) : null;
  }
  claim(spot, ch) { spot.occupant = ch.id; ch.spots.add(spot); }
  release(spot) { const o = this.agents.get(spot.occupant); spot.occupant = null; if (o) o.spots.delete(spot); }

  planPath(ch, target) {
    const g = this.model.grid; let from = { x: ch.x, z: ch.z }; const pre = [];
    if (this.model.inWater(ch.x, ch.z) && ch.poolEntry) { pre.push({ x: ch.poolEntry.x, z: ch.poolEntry.z }); from = { x: ch.poolEntry.x, z: ch.poolEntry.z }; }
    if (target.entry) {
      ch.poolEntry = { x: target.entry.x, z: target.entry.z };
      const p1 = g.path(from, target.entry) || [{ x: target.entry.x, z: target.entry.z }];
      return [...pre, ...p1, { x: target.x, z: target.z }];
    }
    const p = g.path(from, target) || [{ x: target.x, z: target.z }];
    return [...pre, ...p];
  }

  // ----- projeler ve görevler -----
  createProject(tpl, urgent = false) {
    const id = this.idSeq++;
    const tasks = tpl.gorevler.map((g, i) => ({ id: `${id}.${i}`, idx: i, pid: id, baslik: g.baslik, dept: g.dept, sure: g.sure * (urgent ? 0.8 : 1), deps: g.bagimli || [], state: 'bekliyor', progress: 0, worker: null, claimed: false }));
    const p = { id, ad: tpl.ad, ikon: tpl.ikon || '📁', urgent: !!urgent, tasks, state: 'aktif', start: this.minutes, end: null };
    this.projects.push(p); this.refreshReady();
    return p;
  }
  refreshReady() {
    for (const p of this.projects) {
      if (p.state !== 'aktif') continue;
      for (const t of p.tasks) if (t.state === 'bekliyor' && t.deps.every((d) => p.tasks[d].state === 'bitti')) t.state = 'hazir';
    }
  }
  activeProject() { return this.projects.find((p) => p.state === 'aktif' || p.state === 'rapor') || null; }
  progressOf(p) { if (p.live) return p.tasks.length ? p.tasks.filter((t) => t.state === 'bitti').length / p.tasks.length : 0; const tot = p.tasks.reduce((a, t) => a + t.sure, 0); const done = p.tasks.reduce((a, t) => a + (t.state === 'bitti' || t.state === 'teslim' ? t.sure : Math.min(t.progress, t.sure)), 0); return clamp(done / tot, 0, 1); }
  readyTasks() { const out = []; for (const p of this.projects) if (p.state === 'aktif') for (const t of p.tasks) if (t.state === 'hazir' && !t.claimed) out.push(t); return out.sort((a, b) => (this.projects.find((p) => p.id === b.pid).urgent ? 1 : 0) - (this.projects.find((p) => p.id === a.pid).urgent ? 1 : 0)); }
  pickWorker(dept) {
    const w = this.list().filter((a) => a.role === 'calisan' && a.dept === dept && a.present && !a.leaving);
    if (!w.length) return null;
    w.sort((a, b) => a.tasks.length - b.tasks.length || this.rng.next() - 0.5);
    return w[0];
  }
  projectOf(task) { return this.projects.find((p) => p.id === task.pid); }
  taskOf(ch) { return ch.tasks.find((t) => t.state === 'yapiliyor') || null; }

  // ----- mola istekleri -----
  pickBreak(ch) {
    if (ch.role === 'calisan' && this.urgentActive() && ch.tasks.length) return null;
    const m = this.live ? 900 : this.todMin, n = ch.needs, cool = this.minutes < ch.nextBreakAt, c = [];
    const add = (kind, score, ok = true) => { if (ok && !(ch.blocked[kind] > this.minutes)) c.push({ kind, score: score + this.rng.range(-6, 6) }); };
    add('kahve', 0.95 * n.tired + 0.15 * n.lonely - (cool ? 25 : 0));
    add('masatenisi', 1.0 * n.bored + 0.4 * n.lonely - (cool ? 60 : 0), m >= 600 && m < 1200);
    add('tenis', (ch.role === 'asistan' ? 1.25 : 0.9) * n.bored + 0.45 * n.lonely + 0.25 * n.stress - (cool ? 60 : 0), m >= 630 && m < 1230);
    add('gym', 0.7 * n.stress + 0.15 * n.bored - (cool ? 60 : 0), m >= 720 && m < 1230);
    add('havuz', 0.65 * n.stress + 0.25 * n.tired - (cool ? 60 : 0), m >= 870 && m < 1260);
    add('sohbet', 0.8 * n.lonely + 0.2 * n.bored - (cool ? 40 : 0), m >= 540);
    const allowed = ch.role === 'ceo' ? ['kahve', 'gym', 'sohbet'] : null;
    const cand = allowed ? c.filter((x) => allowed.includes(x.kind)) : c;
    if (ch.forceBreak) { const pool = cand.filter((x) => x.kind !== 'sohbet'); return pool.length ? this.rng.pick(pool).kind : null; }
    cand.sort((a, b) => b.score - a.score);
    const focus = ch.role === 'calisan' && ch.tasks.some((t) => t.state === 'yapiliyor') ? 14 : 0;
    return cand.length && cand[0].score >= ch.thr + focus ? cand[0].kind : null;
  }
  wantBreak(ch) {
    if (ch._bkNext !== undefined && this.sec < ch._bkNext) return !!ch._bk;
    ch._bkNext = this.sec + 1; ch._bk = this.pickBreak(ch); return !!ch._bk;
  }
  takeBreak(ch) {
    const bk = ch._bk && this.sec - ((ch._bkNext || 0) - 1) < 3 ? ch._bk : this.pickBreak(ch);
    ch._bk = null; ch._bkNext = this.sec + 1; return bk;
  }
  isLunchWindow(ch) { const m = this.todMin; return m >= 750 && m < 840 && ch.lunchDone !== this.dayNo; }

  // ----- sahne olayları -----
  summon(target, gen, minBusy = 2) {
    if (!target.present || target.busy > minBusy) return false;
    target.cancel(); target.gen = gen; target.waitFn = null; return true;
  }

  forceBreakAll() {
    const ag = this.present().filter((a) => !a.leaving && a.busy <= 2 && !(a.role === 'ceo' && this.ceoPool));
    if (!ag.length) { this.emit('olay', 'Şu an molaya gönderilecek kimse yok.', null); return; }
    this.emit('olay', '☕ Herkes için mola zamanı! Havuz, tenis, spor salonu ve arena doluyor.', null);
    // 1) arenada yaratık turnuvası: 4 antrenör (CEO, asistan + çalışanlar) ve birkaç seyirci
    const ceo = ag.find((a) => a.role === 'ceo'), asst = ag.find((a) => a.role === 'asistan');
    const workers = this.rng.shuffle(ag.filter((a) => a.role === 'calisan'));
    if (this.tour && !this.tournament) {
      const players = [asst, ceo, ...workers].filter(Boolean).slice(0, 4);
      const specs = workers.filter((w) => !players.includes(w)).slice(0, 3);
      if (players.length >= 4) this.tour.start(true, { players, specs });
    }
    const mem = this.tour ? this.tour.members() : new Set();
    // 2) geri kalanlar tesislere dağıtılır
    const rest = this.rng.shuffle(ag.filter((a) => !mem.has(a.id)));
    const slots = [['havuz'], ['tenis', 2], ['masatenisi', 2], ['gym'], ['havuz'], ['kahve'], ['masatenisi', 2], ['gym'], ['havuz'], ['kahve'], ['sohbet']];
    const cyc = ['havuz', 'gym', 'kahve', 'havuz', 'sohbet'];
    let i = 0, si = 0;
    while (i < rest.length) {
      let [k, n] = slots[si] || [cyc[(si - slots.length) % cyc.length]]; si++;
      if (n === 2 && i + 1 >= rest.length) { k = 'havuz'; n = 1; }
      if (n === 2) {
        const host = rest[i], par = rest[i + 1]; i += 2;
        par.cancel(); par.gen = this.beh.waitGen(par, 40); par.waitFn = null;
        this.summon(host, this.beh.massBreak(host, k, par), 2);
      } else {
        const a = rest[i++]; this.summon(a, this.beh.massBreak(a, k, null), 2);
      }
    }
  }
  startProjectNow(urgent = false, opts = {}) {
    let pool = urgent ? this.projectTpls.acil : this.projectTpls.projeler;
    if (opts.auto) pool = pool.filter((t) => t.otomatik !== false);
    const used = new Set(this.projects.filter((p) => p.state !== 'tamamlandi').map((p) => p.ad)); const fresh = pool.filter((t) => !used.has(t.ad));
    const tpl = opts.tpl || this.rng.pick(fresh.length ? fresh : pool);
    this.calls.push({ type: 'brif', tpl, urgent, state: 'acik', t: this.minutes });
    const ceo = this.ceo; if (ceo.present && ceo.busy <= 2 && !ceo.gen) { /* davranış kendisi alır */ }
    if (urgent) { this.emit('acil', `🚨 Acil iş geldi: ${tpl.ad}`, 'ceo'); for (const a of this.present()) if (a.busy === 2 && a.role !== 'ceo') { a.bubble = { text: this.line('acilIptal'), until: this.sec + 3 }; a.cancel(); } }
    else this.emit('olay', `CEO yeni proje planlıyor: ${tpl.ad}`, 'ceo');
  }

  // ----- ana adım -----
  step(dtReal) {
    if (this.paused) return;
    const dtSim = Math.min(dtReal, 0.1) * this.mult;
    if (dtSim <= 0) return;
    const any = this.list().some((a) => a.present);
    const o = this.settings.oyun;
    const night = this.todMin < 480 || this.todMin > 1260;
    this.fast = !any && night;
    const dtMin = dtSim * o.dakikaPerSaniye * (this.fast ? o.geceHizlandirma : 1) * (this.tournament ? 0.15 : 1);
    this.sec += dtSim; this.minutes += dtMin;
    if (this.dayNo !== this.day) this.newDay(this.dayNo);
    // varış
    for (const a of this.list()) {
      if (!a.present && this.minutes >= a.arriveAt && this.minutes < a.leaveAt - 30 && !a.leaving) this.spawn(a);
    }
    for (const a of this.list()) {
      if (!this.live && a.present && !a.leaving && this.minutes > a.leaveAt + 120) { a.cancel(); a.gen = this.beh.leaveWork(a); }
      a.update(dtSim, dtMin);
    }
    if (this.pendingReply && this.sec >= this.pendingReply.at) { const a = this.assistant; if (a.present) { a.bubble = { text: this.pendingReply.text, until: this.sec + 4 }; if (!this.hooks.speak?.(a, this.pendingReply.text)) this.hooks.sound?.('talk', a.x, a.z, a.id); } this.pendingReply = null; }
    // görev ilerlemesi
    for (const a of this.list()) {
      if (!a.present || !a.working) continue;
      const t = this.taskOf(a); if (!t) continue;
      if (t.live) continue; // gerçek iş ne zaman biterse o zaman biter
      t.progress += dtMin * a.verim * (this.projectOf(t)?.urgent ? 1.25 : 1) * (a.needs.tired > 85 ? 0.7 : 1);
      if (t.progress >= t.sure) this.finishTask(a, t);
    }
    this.tour?.step();
    for (const r of this.rallies) r.update(dtSim);
    this.rallies = this.rallies.filter((r) => !r.done);
    // oda sayaçları
    for (const r of this.model.rooms) r.count = 0;
    for (const a of this.list()) if (a.present) { const ri = this.model.roomOf(a.x, a.z); if (ri >= 0) this.model.rooms[ri].count++; }
    this.pmTimer = (this.pmTimer || 0) + dtSim;
    if (this.pmTimer > 0.5) { this.pmTimer = 0; this.refreshReady(); }
  }

  spawn(a) {
    const gates = this.model.spots.filter((s) => s.kind === 'gate'); const g = gates[(this.idSeq++) % gates.length];
    a.present = true; a.x = g.x; a.z = g.z; a.y = 0; a.path = []; a.yaw = a.targetYaw = PI / 2; a.outfit = 'work'; a.anim = 'idle'; a.busy = 0;
    a.gen = this.beh.arrive(a);
    this.hooks.sound?.('door', g.x, g.z);
  }

  finishTask(a, t) {
    t.state = 'teslim_bekliyor'; t.progress = t.sure; this.pickups.push(t);
    a.working = false; a.emotes.push({ ch: '✅', dur: 2.5 });
    a.bubble = { text: this.line('calisanBitti', { gorev: t.baslik }), until: this.sec + 3.5 };
    this.emit('gorev', `${a.name} "${t.baslik}" görevini bitirdi.`, a.id);
    this.hooks.sound?.('ding', a.x, a.z, a.id);
    a.stats.tamamlanan++;
  }

  // ----- kayıt / yükleme -----
  serialize() {
    return {
      v: 1, minutes: this.minutes, sec: this.sec, rng: this.rng.s, idSeq: this.idSeq, day: this.day,
      agents: this.list().map((a) => ({ def: a.def, seatId: a.seat?.id, x: a.x, z: a.z, yaw: a.yaw, present: a.present, needs: a.needs, arriveAt: a.arriveAt, leaveAt: a.leaveAt, poolAt: a.poolAt, tasks: a.tasks.map((t) => t.id), stats: a.stats })),
      projects: this.projects, history: this.history, log: this.log.slice(-40),
    };
  }
  restore(s) {
    this.tour?.cancel();
    for (const a of this.list()) a.cancel();
    for (const sp of this.model.spots) { sp.occupant = null; }
    this.minutes = s.minutes; this.sec = s.sec || 0; this.rng.s = s.rng; this.idSeq = s.idSeq; this.day = s.day;
    this.projects = s.projects; this.history = s.history || []; this.calls = []; this.pickups = []; this.reports = []; this.rallies = []; this.meeting = null;
    const taskById = new Map(); for (const p of this.projects) for (const t of p.tasks) { taskById.set(t.id, t); t.claimed = false; if (t.state === 'teslim_bekliyor') this.pickups.push(t); }
    for (const p of this.projects) if (p.state === 'rapor') this.reports.push(p);
    for (const sa of s.agents) {
      let a = this.agents.get(sa.def.id);
      if (!a) { const seat = this.model.spots.find((x) => x.id === sa.seatId); a = this.addAgentInternal(sa.def, seat); this.hooks.agentAdded?.(a); }
      a.x = sa.x; a.z = sa.z; a.yaw = a.targetYaw = sa.yaw; a.present = sa.present; a.needs = sa.needs; a.arriveAt = sa.arriveAt; a.leaveAt = sa.leaveAt; a.poolAt = sa.poolAt;
      a.tasks = sa.tasks.map((id) => taskById.get(id)).filter(Boolean); a.stats = sa.stats || a.stats; a.y = 0; a.outfit = 'work'; a.leaving = false;
    }
    this.log = s.log || []; this.hooks.restored?.();
  }

  addEmployee(def) {
    const seats = this.model.spots.filter((s) => s.kind === 'work' && s.dept === def.dept && !s.owner);
    if (!seats.length) return null;
    def.id = def.id || 'yeni' + this.idSeq++; def.rol = 'calisan'; def.verim = def.verim || 1;
    const a = this.addAgentInternal(def, seats[0]);
    const base = this.dayNo * 1440; a.arriveAt = this.minutes + 2; a.leaveAt = Math.max(base + 1100, this.minutes + 200); a.nextBreakAt = this.minutes + 80;
    this.hooks.agentAdded?.(a);
    this.emit('olay', `${a.name} ekibe katıldı (${def.dept}).`, a.id);
    return a;
  }
}
