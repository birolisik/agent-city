// Kural tabanlı davranışlar (generator'lar): CEO, asistan, çalışanlar, tesisler, toplantılar.
const PI = Math.PI;
const clamp = (x, a, b) => Math.min(b, Math.max(a, x));
const SPOT_Y = { treadmill: 0.125, sofa: 0.04, lounger: 0.0 };

export class Rally {
  constructor(sim, m) {
    this.sim = sim; this.m = m; this.t = 0; this.turn = 0; this.pause = 0.6; this.done = false; this.flight = false;
    this.tennis = m.kind === 'tennis'; this.dur = this.tennis ? 1.15 : 0.62; this.ball = sim.hooks.createBall?.(m.kind) || null;
    this.sA = m.spotA; this.sB = m.spotB;
  }
  update(dt) {
    const { sim, m } = this;
    if (m.over) { this.ball?.hide(); this.ball?.dispose?.(); this.done = true; return; }
    const A = m.a, B = m.b, k = sim.sec;
    A.x += (this.sA.x + Math.sin(k * 1.4) * (this.tennis ? 0.9 : 0.25) - A.x) * Math.min(1, dt * 3);
    B.x += (this.sB.x + Math.sin(k * 1.3 + 2) * (this.tennis ? 0.9 : 0.25) - B.x) * Math.min(1, dt * 3);
    if (this.pause > 0) { this.pause -= dt; this.ball?.hide(); if (this.pause <= 0) { this.flight = true; this.t = 0; this.hit(this.turn === 0 ? A : B); } return; }
    this.t += dt; const u = clamp(this.t / this.dur, 0, 1);
    const h = this.turn === 0 ? A : B, r = this.turn === 0 ? B : A, dir = this.turn === 0 ? 1 : -1;
    const sx = h.x, sz = h.z + 0.4 * dir, ex = r.x + Math.sin(k * 3) * 0.2, ez = r.z - 0.35 * dir;
    const y = 0.62 + Math.sin(PI * u) * (this.tennis ? 1.5 : 0.38) - u * 0.1;
    this.ball?.set(sx + (ex - sx) * u, y, sz + (ez - sz) * u);
    if (u >= 1) {
      if (sim.rng.chance(this.tennis ? 0.16 : 0.2)) {
        if (this.turn === 0) m.scoreA++; else m.scoreB++;
        this.pause = 1.1; this.flight = false; this.turn = sim.rng.chance(0.5) ? 0 : 1;
        sim.hooks.sound?.('hit', r.x, r.z, r.id);
      } else { this.turn = 1 - this.turn; this.t = 0; this.hit(r); }
    }
  }
  hit(who) { who.swingCount = (who.swingCount || 0) + 1; this.sim.hooks.sound?.(this.tennis ? 'tennis' : 'pingpong', who.x, who.z, who.id); }
}

export function createBehaviors(sim) {
  const model = sim.model;
  const rng = () => sim.rng;
  const W = (sec) => { const t0 = sim.sec; return () => sim.sec - t0 >= sec; };
  const WM = (min) => { const t0 = sim.minutes; return () => sim.minutes - t0 >= min; };
  const U = (fn, maxMin = 0) => { const t0 = sim.minutes; return () => fn() || (maxMin > 0 && sim.minutes - t0 >= maxMin); };

  function tell(ch, text, secs) {
    secs = secs || clamp(1.8 + text.length * 0.06, 2.2, 6.5);
    ch.bubble = { text, until: sim.sec + secs }; if (!sim.hooks.speak?.(ch, text)) sim.hooks.sound?.('talk', ch.x, ch.z, ch.id);
    return secs;
  }
  function* say(ch, text, opts = {}) {
    const secs = tell(ch, text, opts.secs); if (opts.emote) ch.emotes.push({ ch: opts.emote, dur: 2.2 });
    yield W(secs * 0.8);
  }
  const face = (ch, o) => { ch.lookAt = { x: o.x, z: o.z }; };
  function restoreFacing(a) { a.lookAt = null; if (a.seat && a.anim !== 'walk') a.targetYaw = a.seat.yaw; }
  function* faceEach(a, b) { a.lookAt = { x: b.x, z: b.z }; b.lookAt = { x: a.x, z: a.z }; yield W(0.25); }

  function* walkTo(ch, target) {
    ch.lookAt = null; ch.anim = 'idle'; ch.spotY = 0; ch.run = false;
    ch.path = sim.planPath(ch, target);
    yield () => ch.path.length === 0;
    if (target.yaw !== undefined && target.id) {
      ch.targetYaw = target.yaw; ch.spotY = SPOT_Y[target.kind] || 0; yield W(0.2);
    }
  }
  function nearPoint(a) { // bir ajanın yanında durulabilecek nokta
    if (a.seat && a.role === 'calisan' && !a.moving) return { x: a.seat.x + 1.0, z: a.seat.z };
    const g = model.grid; const [tx, tz] = a.tile; let best = null, bd = 1e9;
    for (const [dx, dz] of [[1, 0], [-1, 0], [0, 1], [0, -1], [1, 1], [-1, 1], [1, -1], [-1, -1]]) {
      const x = tx + dx, z = tz + dz; if (g.isBlocked(x, z)) continue;
      const d = Math.hypot(x + 0.5 - sim.agentRef.x, z + 0.5 - sim.agentRef.z); if (d < bd) { bd = d; best = { x: x + 0.5, z: z + 0.5 }; }
    }
    if (!best) { const n = g.nearestWalkable(tx, tz); best = n ? { x: n[0] + 0.5, z: n[1] + 0.5 } : { x: a.x, z: a.z }; }
    return best;
  }
  const near = (ch, a) => { sim.agentRef = ch; return nearPoint(a); };

  function* goSeat(ch) {
    if (!ch.seat) return;
    const s = ch.seat; if (Math.hypot(ch.x - s.x, ch.z - s.z) > 0.15 || ch.anim === 'idle') yield* walkTo(ch, s);
    ch.anim = 'sit'; ch.spotY = 0; ch.targetYaw = s.yaw; ch.lookAt = null;
  }
  const doorOf = (roomId) => model.rooms.find((r) => r.id === roomId).doors[0];
  function* viaDoor(ch, roomId, outfit) {
    const d = doorOf(roomId); yield* walkTo(ch, { x: d.cx, z: d.cz });
    if (outfit) ch.outfit = outfit;
  }
  const mark = (ch, text, busy) => { ch.activity = text; if (busy !== undefined) ch.busy = busy; };
  const roomIdAt = (spot) => (spot.room >= 0 ? model.rooms[spot.room].id : null);

  // ---------- geliş / gidiş ----------
  function* arrive(ch) {
    ch.busy = 3; mark(ch, 'Ofise geliyor');
    if (rng().chance(0.7)) tell(ch, sim.line('gunaydin'));
    if (!(ch.role === 'ceo' && sim.ceoPool)) yield* goSeat(ch);
    ch.busy = 0;
  }
  function* leaveWork(ch) {
    ch.leaving = true; ch.busy = 3; mark(ch, 'Eve gidiyor');
    ch.hold = { r: null, l: null };
    if (rng().chance(0.7)) { tell(ch, sim.line('gunSonu')); yield W(1.2); }
    const gate = model.spots.find((s) => s.kind === 'gate');
    yield* walkTo(ch, { x: gate.x, z: gate.z });
    ch.present = false; ch.path = []; ch.busy = 0; ch.anim = 'idle'; ch.working = false;
    sim.hooks.sound?.('door', gate.x, gate.z);
  }
  function* idle(ch, sec = 2) { ch.busy = 0; yield W(sec); }

  // ---------- çalışma ----------
  function* workSession(ch) {
    yield* goSeat(ch);
    try {
      ch.busy = 1; ch.anim = 'type';
      const cur = sim.taskOf(ch); ch.working = !!cur;
      mark(ch, cur ? `Çalışıyor: ${cur.baslik}` : 'Masasında');
      yield U(() => sim.taskOf(ch) !== cur || sim.wantBreak(ch) || sim.isLeaveTime(ch) || (sim.isLunchWindow(ch) && ch.needs.hungry > 35) || ch.needs.hungry > 78, 180);
    } finally { ch.working = false; }
  }
  function* deskIdle(ch) {
    yield* goSeat(ch);
    ch.busy = 1; ch.working = false;
    ch.anim = rng().chance(0.5) ? 'type' : 'think'; mark(ch, 'Masasında (iş bekliyor)');
    if (rng().chance(0.4)) tell(ch, sim.line('bosluk'));
    yield U(() => ch.tasks.some((t) => t.state === 'yapiliyor') || sim.wantBreak(ch) || sim.isLeaveTime(ch) || (sim.isLunchWindow(ch) && ch.needs.hungry > 35), 25);
  }

  // ---------- kafe ----------
  function* coffee(ch) {
    const order = sim.freeSpot('order', ch); const seat = sim.freeSpot('cafeseat', ch);
    if (!order || !seat) { ch.blocked.kahve = sim.minutes + 20; return; }
    sim.claim(order, ch); sim.claim(seat, ch);
    try {
      ch.busy = 2; mark(ch, 'Kahve molası ☕'); ch.stats.mola++;
      if (rng().chance(0.7)) tell(ch, sim.line('kahve'));
      yield* viaDoor(ch, 'kafe');
      yield* walkTo(ch, order); ch.anim = 'idle'; yield W(2.2);
      ch.hold.r = 'cup'; sim.release(order);
      yield* walkTo(ch, seat); ch.anim = 'drink'; ch.needFx = { tired: -3.2, lonely: -0.3, bored: -0.4, stress: -0.6, hungry: 0.1 };
      yield WM(rng().range(11, 18));
    } finally { ch.hold.r = null; ch.nextBreakAt = sim.minutes + rng().range(70, 130); ch.needFx = null; }
  }
  function* lunch(ch) {
    const order = sim.freeSpot('order', ch); const seat = sim.freeSpot('cafeseat', ch);
    if (!order || !seat) { yield* idle(ch, 3); return; }
    sim.claim(order, ch); sim.claim(seat, ch);
    try {
      ch.busy = 2; mark(ch, 'Öğle yemeği 🍽️'); ch.stats.mola++; ch.lunchDone = sim.dayNo;
      tell(ch, sim.line('yemek'));
      yield* viaDoor(ch, 'kafe');
      yield* walkTo(ch, order); ch.anim = 'idle'; yield W(2.5);
      ch.hold.r = 'plate'; sim.release(order);
      yield* walkTo(ch, seat); ch.anim = 'drink'; ch.needFx = { hungry: -3.6, lonely: -0.8, tired: -0.7, bored: -0.3, stress: -0.5 };
      // yakındaki biriyle sohbet balonu
      const m = rng().range(24, 34), t0 = sim.minutes; let talked = false;
      yield U(() => { if (!talked && sim.minutes - t0 > m * 0.4) { talked = true; tell(ch, sim.line('sohbet')); } return false; }, m);
    } finally { ch.hold.r = null; ch.needFx = null; ch.lunchDone = sim.dayNo; ch.needs.hungry = Math.min(ch.needs.hungry, 8); }
  }

  // ---------- spor ----------
  function* workout(ch) {
    const opts = rng().shuffle(['treadmill', 'weights', 'mat']); let spot = null;
    for (const k of opts) { spot = sim.freeSpot(k, ch); if (spot) break; }
    if (!spot) { ch.blocked.gym = sim.minutes + 25; return; }
    sim.claim(spot, ch);
    try {
      ch.busy = 2; mark(ch, 'Gym 🏋️'); ch.stats.mola++;
      tell(ch, sim.line('spor'));
      yield* viaDoor(ch, 'gym', 'sport');
      yield* walkTo(ch, spot);
      if (spot.kind === 'treadmill') { ch.anim = 'run'; ch.run = true; }
      else if (spot.kind === 'weights') { ch.anim = 'weights'; ch.hold.r = 'dumbbell'; ch.hold.l = 'dumbbell'; }
      else ch.anim = 'stretch';
      ch.needFx = { stress: -2.6, bored: -1.2, tired: 0.6, lonely: -0.2, hungry: 0.4 };
      yield WM(rng().range(22, 38));
    } finally {
      ch.run = false; ch.hold = { r: null, l: null }; ch.needFx = null; ch.nextBreakAt = sim.minutes + rng().range(90, 150);
    }
    ch.spotY = 0; yield* viaDoor(ch, 'gym', 'work');
  }

  // ---------- havuz ----------
  function* poolDay(ch, { swimMin = 22, loungeMin = 40, ceoMode = false } = {}) {
    const lounger = sim.freeSpot('lounger', ch), swimSpot = sim.freeSpot('swim', ch);
    if (!lounger && !swimSpot) { ch.blocked.havuz = sim.minutes + 25; return; }
    if (swimSpot) sim.claim(swimSpot, ch);
    if (lounger) sim.claim(lounger, ch);
    try {
      ch.busy = 2; mark(ch, 'Havuzda 🏊'); ch.stats.mola++;
      if (ceoMode) tell(ch, sim.line('ceoHavuz')); else tell(ch, sim.line('yuzme'));
      yield* viaDoor(ch, 'havuz', 'swim');
      if (swimSpot && swimMin > 0) {
        yield* walkTo(ch, swimSpot); ch.anim = 'swim';
        ch.swim = { x: swimSpot.x, x0: swimSpot.lane.x0, x1: swimSpot.lane.x1, dir: swimSpot.yaw > 0 ? 1 : -1 };
        ch.needFx = { stress: -3.2, bored: -1.8, tired: -0.4, lonely: -0.2, hungry: 0.35 };
        sim.hooks.sound?.('splash', ch.x, ch.z, ch.id); ch.emotes.push({ ch: '🏊', dur: 2.5 });
        yield WM(swimMin);
        ch.swim = null; sim.release(swimSpot);
        yield* walkTo(ch, { x: swimSpot.entry.x, z: swimSpot.entry.z + 0.3 }); sim.hooks.sound?.('splash', ch.x, ch.z, ch.id);
      }
      if (lounger && loungeMin > 0) {
        yield* walkTo(ch, lounger); ch.anim = 'lounge'; ch.hold.r = 'cup'; ch.emotes.push({ ch: '😎', dur: 3 });
        ch.needFx = { stress: -2.4, tired: -1.8, bored: -0.8, lonely: 0.1, hungry: 0.3 };
        if (ceoMode) {
          const m = loungeMin, t0 = sim.minutes; let asked = false;
          yield U(() => {
            if (!asked && sim.minutes - t0 > m * 0.35) {
              asked = true; sim.askStatus(ch);
            }
            return false;
          }, m);
        } else yield WM(loungeMin);
      }
    } finally {
      ch.swim = null; ch.hold = { r: null, l: null }; ch.needFx = null; ch.nextBreakAt = sim.minutes + rng().range(100, 160); ch.spotY = 0;
    }
    yield* viaDoor(ch, 'havuz', 'work');
  }

  // ---------- raket maçları ----------
  function findPartner(ch) {
    const c = sim.present().filter((a) => a !== ch && a.role !== 'ceo' && a.busy <= 1 && !a.leaving && !a.moving && !(sim.urgentActive() && a.tasks.length));
    if (!c.length) return null;
    c.sort((a, b) => (a.tasks.length - b.tasks.length) * 8 - (b.needs.bored - a.needs.bored) * 0.2 + rng().range(-6, 6));
    return c[0];
  }
  function* matchHost(ch, kind, forced = null) {
    const pair = sim.freePair(kind === 'tennis' ? 'tennis' : 'pingpong');
    const partner = forced || findPartner(ch);
    if (!pair || !partner) { ch.blocked[kind === 'tennis' ? 'tenis' : 'masatenisi'] = sim.minutes + 30; return; }
    const tennis = kind === 'tennis';
    const sA = pair.A, sB = pair.B; sim.claim(sA, ch); sB.occupant = partner.id;
    const m = { kind, spotA: sA, spotB: sB, a: ch, b: partner, ready: { a: false, b: false }, over: false, scoreA: 0, scoreB: 0, endMin: 0 };
    try {
      ch.busy = 2; mark(ch, tennis ? 'Tenis oynuyor 🎾' : 'Masa tenisi 🏓'); ch.stats.mola++;
      if (tennis && ch.role === 'asistan' && ch.needs.bored > 50) yield* say(ch, sim.line('sikildim'));
      yield* say(ch, sim.line(tennis ? 'davetTenis' : 'davetMasaTenisi', { isim: partner.name }));
      if (!forced && !rng().chance(partner.tasks.length ? 0.72 : 0.9)) {
        yield* say(partner, sim.line('davetRed')); sB.occupant = null; ch.blocked[tennis ? 'tenis' : 'masatenisi'] = sim.minutes + 40; sim.release(sA); return;
      }
      yield* say(partner, sim.line('davetKabul'));
      if (!sim.summon(partner, matchPlayer(partner, m, 'b'), 2)) { sB.occupant = null; sim.release(sA); return; }
      yield* matchPlayer(ch, m, 'a');
    } finally { m.over = true; if (sB.occupant === partner.id) sB.occupant = null; ch.nextBreakAt = sim.minutes + rng().range(90, 140); }
  }
  function* matchPlayer(ch, m, side) {
    const spot = side === 'a' ? m.spotA : m.spotB; const tennis = m.kind === 'tennis';
    const other = side === 'a' ? m.b : m.a;
    try {
      sim.claim(spot, ch); ch.busy = 2; mark(ch, tennis ? 'Tenis oynuyor 🎾' : 'Masa tenisi 🏓');
      yield* viaDoor(ch, tennis ? 'tenis' : 'masatenisi', 'sport');
      ch.hold.r = tennis ? 'racket' : 'paddle';
      yield* walkTo(ch, spot); ch.anim = tennis ? 'tennis' : 'pingpong'; face(ch, other);
      m.ready[side] = true;
      yield U(() => (m.ready.a && m.ready.b) || m.over, 25);
      if (side === 'a' && m.ready.a && m.ready.b && !m.over) { m.endMin = sim.minutes + (tennis ? rng().range(26, 40) : rng().range(14, 22)); sim.rallies.push(new Rally(sim, m)); }
      ch.needFx = { bored: tennis ? -3.4 : -3.0, lonely: -2.4, stress: -1.4, tired: 0.5, hungry: 0.4 };
      yield U(() => m.over || (m.endMin > 0 && sim.minutes >= m.endMin), 60);
      m.over = true;
      if (side === 'a') {
        sim.emit('spor', `${m.a.name} ${m.scoreA}–${m.scoreB} ${m.b.name} (${tennis ? 'tenis' : 'masa tenisi'})`, m.a.id);
        ch.anim = 'idle'; ch.hold.r = null; yield* say(ch, sim.line('macBitti'));
      } else { ch.anim = 'idle'; ch.hold.r = null; yield W(1.2); }
    } finally {
      ch.hold.r = null; ch.needFx = null; ch.spotY = 0; m.over = true;
      ch.nextBreakAt = sim.minutes + rng().range(90, 140);
    }
    yield* viaDoor(ch, tennis ? 'tenis' : 'masatenisi', 'work');
  }

  // ---------- sohbet ----------
  function* chat(ch) {
    const c = sim.present().filter((a) => a !== ch && a.busy <= 1 && !a.leaving && !a.moving && (a.anim === 'type' || a.anim === 'think' || a.anim === 'sit') && (a.role === 'calisan' || a.role === 'asistan'));
    if (!c.length) { ch.blocked.sohbet = sim.minutes + 30; return; }
    const t = rng().pick(c);
    ch.busy = 2; mark(ch, `${t.name} ile sohbet ediyor 💬`);
    try {
      yield* walkTo(ch, near(ch, t)); face(ch, t); t.lookAt = { x: ch.x, z: ch.z };
      const prev = t.anim; t.anim = 'listen'; ch.anim = 'talk';
      ch.needFx = { lonely: -3.5, bored: -1.2, stress: -0.6 };
      yield* say(ch, sim.line('sohbet')); ch.anim = 'listen'; t.anim = 'talk';
      yield* say(t, sim.line('sohbetCevap')); ch.anim = 'talk'; t.anim = 'listen';
      if (rng().chance(0.6)) yield* say(ch, sim.line('sohbet'));
      t.anim = prev; t.lookAt = null; restoreFacing(t);
    } finally { ch.needFx = null; ch.nextBreakAt = sim.minutes + rng().range(60, 110); if (t) { t.lookAt = null; if (t.anim === 'listen' || t.anim === 'talk') t.anim = 'type'; restoreFacing(t); } }
    ch.lookAt = null;
  }

  function* doBreak(ch, kind) {
    ch.forceBreak = false;
    switch (kind) {
      case 'kahve': yield* coffee(ch); break;
      case 'masatenisi': yield* matchHost(ch, 'pingpong'); break;
      case 'tenis': yield* matchHost(ch, 'tennis'); break;
      case 'gym': yield* workout(ch); break;
      case 'havuz': yield* poolDay(ch, { swimMin: rng().range(14, 24), loungeMin: rng().range(10, 24) }); break;
      case 'sohbet': yield* chat(ch); break;
      default: yield* idle(ch, 2);
    }
    ch.busy = 0;
  }

  // ---------- toplu mola (Herkes molaya) ----------
  function* waitGen(ch, sec) { ch.busy = 2; ch.activity = 'Mola için bekliyor'; yield W(sec); ch.busy = 0; }
  function* massBreak(ch, kind, partner) {
    ch.busy = 2; ch.forceBreak = false;
    for (let round = 0; round < 5; round++) {
      if (kind === 'tenis') yield* matchHost(ch, 'tennis', partner);
      else if (kind === 'masatenisi') yield* matchHost(ch, 'pingpong', partner);
      else yield* doBreak(ch, kind);
      // turnuva sürerken tesisler boşalmasın: başka bir tesise geç
      if (!sim.tournament || sim.todMin > 1080) break;
      partner = null; const prev = kind; kind = rng().pick(['havuz', 'gym', 'kahve', 'sohbet'].filter((k) => k !== prev)); ch.busy = 2;
    }
    ch.busy = 0;
  }

  // ---------- CEO hep havuzda ----------
  const poolRoom = () => model.rooms.findIndex((r) => r.id === 'havuz');
  function* ceoPoolLife(ch) {
    const lounger = sim.freeSpot('lounger', ch); if (lounger) sim.claim(lounger, ch);
    try {
      ch.busy = 1; mark(ch, 'Havuzda keyif yapıyor 🏊');
      if (model.roomOf(ch.x, ch.z) !== poolRoom() && !model.inWater(ch.x, ch.z)) { if (rng().chance(0.6)) tell(ch, sim.line('ceoHavuz')); yield* viaDoor(ch, 'havuz', 'swim'); }
      ch.outfit = 'swim';
      while (!sim.isLeaveTime(ch)) {
        ceoPlan(ch);
        const sw = rng().chance(0.45) ? sim.freeSpot('swim', ch) : null;
        if (sw) {
          sim.claim(sw, ch); yield* walkTo(ch, sw); ch.anim = 'swim';
          ch.swim = { x: sw.x, x0: sw.lane.x0, x1: sw.lane.x1, dir: sw.yaw > 0 ? 1 : -1 };
          ch.needFx = { stress: -2, bored: -1.5, tired: -0.3, lonely: -0.2, hungry: -0.1 }; sim.hooks.sound?.('splash', ch.x, ch.z, ch.id);
          yield U(() => sim.isLeaveTime(ch), rng().range(6, 12));
          ch.swim = null; sim.release(sw); yield* walkTo(ch, { x: sw.entry.x, z: sw.entry.z + 0.3 });
        }
        if (lounger) {
          yield* walkTo(ch, lounger); ch.anim = 'lounge'; ch.hold.r = 'cup'; ch.busy = 1;
          ch.needFx = { stress: -2, tired: -1.5, bored: -0.4, lonely: -0.3, hungry: -0.1 };
          yield U(() => sim.isLeaveTime(ch), rng().range(20, 35)); ch.hold.r = null;
        } else yield WM(10);
      }
    } finally { ch.swim = null; ch.hold = { r: null, l: null }; ch.needFx = null; ch.spotY = 0; }
    yield* viaDoor(ch, 'havuz', 'work');
  }
  // sohbetten "X projesi ne oldu?" → CEO havuzdan çıkıp koşarak asistana gider
  function* ceoGoAsk(ch, ctx) {
    const asst = sim.assistant;
    try {
      ch.busy = 3; mark(ch, `${asst.name}'in yanına koşuyor 🏃`); ch.outfit = 'swim'; ch.hold = { r: null, l: null };
      ch.sprint = true; ch.run = true;
      for (let k = 0; k < 3; k++) {
        if (Math.hypot(ch.x - asst.x, ch.z - asst.z) < 1.8) break;
        ch.path = sim.planPath(ch, near(ch, asst)); ch.run = true;
        yield U(() => ch.path.length === 0, 20);
      }
      ch.sprint = false; ch.run = false; ch.anim = 'idle';
      yield* faceEach(ch, asst); ctx.arrived = true; ch.anim = 'talk';
      yield U(() => ctx.done, 12);
    } finally { ch.sprint = false; ch.run = false; ch.lookAt = null; ctx.arrived = true; ctx.done = true; }
  }
  function* asstWait(ch, ctx) {
    try {
      ch.busy = 3; mark(ch, `${sim.ceo.name} ile konuşuyor`); ch.anim = 'idle';
      yield U(() => ctx.arrived, 15);
      ch.lookAt = { x: sim.ceo.x, z: sim.ceo.z }; ch.hold.l = 'tablet'; ch.anim = 'tablet';
      yield U(() => ctx.done, 12);
    } finally { ch.hold.l = null; ch.lookAt = null; }
  }

  // ---------- Asistan ----------
  function* assistantDesk(ch) {
    yield* goSeat(ch);
    ch.busy = 1; ch.anim = 'type'; mark(ch, 'Masasında (planlama)');
    yield U(() => hasJob() || sim.wantBreak(ch) || sim.isLeaveTime(ch) || (sim.isLunchWindow(ch) && ch.needs.hungry > 35), 30);
  }
  const hasJob = () => sim.liveQ.length > 0 || sim.calls.some((c) => c.state === 'acik') || sim.pickups.length > 0 || sim.reports.length > 0 || (sim.readyTasks().length > 0 && sim.readyTasks().some((t) => !!sim.pickWorker(t.dept)));

  function* briefFlow(ch, call) {
    const ceo = sim.ceo;
    if (!ceo.present) return;
    call.state = 'alindi'; ch.busy = 3; mark(ch, 'CEO ile görüşüyor');
    ch.hold.l = 'tablet';
    try {
      tell(ceo, sim.line('ceoCagir', { asistan: ch.name })); ceo.emotes.push({ ch: '📞', dur: 2 });
      yield W(1.0);
      let p;
      if (model.roomOf(ceo.x, ceo.z) === model.rooms.findIndex((r) => r.id === 'ceo') && ceo.seat) {
        const v = model.spots.filter((s) => s.kind === 'visit').sort((a, b) => Math.hypot(a.x - ceo.x, a.z - ceo.z) - Math.hypot(b.x - ceo.x, b.z - ceo.z))[0];
        p = v;
      } else p = near(ch, ceo);
      yield* walkTo(ch, p);
      yield* faceEach(ch, ceo); ch.anim = 'tablet';
      const proj = call.tpl;
      yield* say(ceo, sim.line(call.urgent ? 'ceoBrifAcil' : 'ceoBrif', { proje: proj.ad }));
      yield* say(ch, sim.line('asistanKabul'));
      const pr = sim.createProject(proj, call.urgent);
      sim.emit(call.urgent ? 'acil' : 'proje', `${call.urgent ? '🚨' : proj.ikon || '📁'} Yeni proje: ${proj.ad} (${pr.tasks.length} görev)`, ch.id);
      sim.hooks.sound?.('ding', ch.x, ch.z, ch.id);
    } finally { call.state = 'bitti'; ch.hold.l = null; ceo.lookAt = null; if (ceo.seat && model.roomOf(ceo.x, ceo.z) >= 0 && ceo.anim !== 'walk') ceo.targetYaw = ceo.seat.yaw; ch.lookAt = null; }
    sim.calls = sim.calls.filter((c) => c !== call);
  }

  function* dispatch(ch, task) {
    const worker = sim.pickWorker(task.dept);
    if (!worker) return;
    task.claimed = true; const proj = sim.projectOf(task);
    ch.busy = 3; mark(ch, `${worker.name}'e görev veriyor`); ch.hold.l = 'tablet';
    try {
      yield* walkTo(ch, near(ch, worker));
      face(ch, worker); worker.lookAt = { x: ch.x, z: ch.z }; ch.anim = 'tablet';
      yield* say(ch, sim.line(proj.urgent ? 'asistanDagitAcil' : 'asistanDagit', { isim: worker.name, gorev: task.baslik }));
      yield* say(worker, sim.line('calisanKabul'));
      task.state = 'yapiliyor'; task.worker = worker.id; worker.tasks.push(task);
      sim.emit('gorev', `${ch.name} → ${worker.name}: "${task.baslik}" (${proj.ad})`, ch.id);
      sim.hooks.sound?.('ding', worker.x, worker.z, worker.id);
    } finally { task.claimed = false; worker.lookAt = null; restoreFacing(worker); ch.hold.l = null; ch.lookAt = null; }
  }

  function* collect(ch, task) {
    const worker = sim.agents.get(task.worker);
    sim.pickups = sim.pickups.filter((t) => t !== task);
    ch.busy = 3; mark(ch, 'Teslim alıyor');
    try {
      if (worker?.present) {
        yield* walkTo(ch, near(ch, worker)); face(ch, worker); worker.lookAt = { x: ch.x, z: ch.z };
        yield* say(ch, sim.line('asistanTeslim', { isim: worker.name }));
        worker.lookAt = null; restoreFacing(worker);
      }
      task.state = 'bitti'; if (worker) worker.tasks = worker.tasks.filter((t) => t !== task);
      sim.refreshReady();
      const p = sim.projectOf(task);
      sim.emit('gorev', `✔ "${task.baslik}" teslim alındı (%${Math.round(sim.progressOf(p) * 100)} — ${p.ad})`, ch.id);
      if (p.tasks.every((t) => t.state === 'bitti') && p.state === 'aktif') { p.state = 'rapor'; sim.reports.push(p); }
    } finally { ch.lookAt = null; }
  }

  function* reportToCEO(ch, p) {
    sim.reports = sim.reports.filter((x) => x !== p);
    const ceo = sim.ceo;
    if (!ceo.present) { p.state = 'tamamlandi'; p.end = sim.minutes; sim.history.push(p.id); sim.lastProjectEndAt = sim.minutes; return; }
    ch.busy = 3; mark(ch, 'CEO\'ya rapor veriyor'); ch.hold.l = 'tablet';
    try {
      const inOffice = model.roomOf(ceo.x, ceo.z) === model.rooms.findIndex((r) => r.id === 'ceo');
      const dest = inOffice ? model.spots.filter((s) => s.kind === 'visit').sort((a, b) => Math.hypot(a.x - ceo.x, a.z - ceo.z) - Math.hypot(b.x - ceo.x, b.z - ceo.z))[0] : near(ch, ceo);
      yield* walkTo(ch, dest); yield* faceEach(ch, ceo); ch.anim = 'tablet';
      yield* say(ch, sim.line('asistanRapor', { proje: p.ad }));
      ceo.anim = ceo.anim === 'sit' || ceo.anim === 'type' ? ceo.anim : 'talk';
      yield* say(ceo, sim.line('ceoTebrik'));
      ceo.happyUntil = ch.happyUntil = sim.sec + 5;
      sim.hooks.confetti?.(ceo.x, ceo.z); sim.hooks.sound?.('fanfare', ceo.x, ceo.z, ceo.id);
      for (const a of sim.present()) { if (a.role === 'calisan' && a.busy <= 1 && rng().chance(0.7)) { a.emotes.push({ ch: '🎉', dur: 2.5 }); a.happyUntil = sim.sec + 4; } }
      p.state = 'tamamlandi'; p.end = sim.minutes; sim.history.push(p.id); sim.lastProjectEndAt = sim.minutes;
      sim.emit('proje', `🎉 ${p.ad} tamamlandı! (${Math.round((p.end - p.start) / 60 * 10) / 10} saat)`, ch.id);
    } finally { ceo.lookAt = null; if (ceo.seat && ceo.anim !== 'walk') ceo.targetYaw = ceo.seat.yaw; ch.hold.l = null; ch.lookAt = null; }
    ch.busy = 0;
    if (rng().chance(0.7) && sim.todMin > 570 && sim.todMin < 990) startRetro(p);
  }

  // ---------- canlı mod: gerçek Claude Code ajanları ----------
  function* liveWork(ch) {
    const busy = () => ch.tasks.some((t) => t.live);
    try {
      ch.liveBusy = true; ch.busy = 3; mark(ch, 'İşe koşuyor 🏃');
      if (ch.seat && Math.hypot(ch.x - ch.seat.x, ch.z - ch.seat.z) > 0.3) {
        ch.path = sim.planPath(ch, ch.seat); ch.sprint = true; ch.run = true; yield () => ch.path.length === 0;
      }
      ch.sprint = false; ch.run = false; ch.outfit = 'work'; yield* goSeat(ch);
      ch.busy = 3; ch.anim = 'type'; ch.working = true; mark(ch, ch.liveAct || 'Çalışıyor 💻');
      yield () => !busy();
      ch.working = false; ch.anim = 'sit'; yield* say(ch, sim.line('canliBitti')); ch.nextBreakAt = 0;
    } finally { ch.liveBusy = false; ch.sprint = false; ch.run = false; ch.working = false; ch.liveAct = null; }
    ch.busy = 0;
  }
  function* liveAssistant(ch, item) {
    const w = item.who ? sim.agents.get(item.who) : sim.ceo; if (!w?.present) return;
    try {
      ch.busy = 3; ch.hold.l = 'tablet'; ch.sprint = sim.liveQ.length > 0;
      if (item.type === 'report') {
        mark(ch, `${w.name}'e haber veriyor`); yield* walkTo(ch, near(ch, w)); face(ch, w); ch.anim = 'tablet';
        yield* say(ch, sim.line('canliRapor')); yield* say(w, sim.line('canliTebrik'));
        ch.happyUntil = w.happyUntil = sim.sec + 5; sim.hooks.confetti?.(w.x, w.z); return;
      }
      mark(ch, item.type === 'assign' ? `İş veriyor: ${w.name}` : `Teslim alıyor: ${w.name}`);
      yield* walkTo(ch, w.seat ? { x: w.seat.x + 1, z: w.seat.z } : near(ch, w));
      yield U(() => !w.moving, 12); face(ch, w); ch.anim = 'tablet';
      yield* say(ch, sim.line(item.type === 'assign' ? 'canliDagit' : 'canliTeslim', { isim: w.name, gorev: item.title || '' }));
    } finally { ch.sprint = false; ch.hold.l = null; ch.lookAt = null; ch.busy = 0; }
  }

  // ---------- toplantı ----------
  function startRetro(p) {
    if (sim.meeting || sim.tournament) return;
    const ceo = sim.ceo, asst = sim.assistant;
    const workers = [...new Set(p.tasks.map((t) => sim.agents.get(t.worker)).filter((a) => a && a.present))].slice(0, 3);
    const host = sim.ceoPool ? asst : ceo;
    const parts = [...(sim.ceoPool ? [] : [ceo]), asst, ...workers].filter((a) => a && a.present && a.busy <= 2);
    const seats = sim.model.spots.filter((s) => s.kind === 'meet' && !s.occupant).sort((a, b) => a.id.localeCompare(b.id));
    if (parts.length < 3 || seats.length < parts.length) return;
    const m = { over: false, arrived: 0, total: parts.length, host, start: sim.minutes, dur: rng().range(18, 26) };
    sim.meeting = m;
    const order = [0, 5, 1, 6, 2, 7, 3, 8, 4, 9];
    const chosen = parts.map((a, i) => seats[order[i] % seats.length]);
    chosen.forEach((sp, i) => { sp.occupant = parts[i].id; });
    parts.forEach((a, i) => { sim.summon(a, attend(a, m, chosen[i], a === host), 3); });
    sim.emit('toplanti', `🤝 ${p.ad} değerlendirme toplantısı başladı`, host.id);
  }
  function* attend(ch, m, spot, host) {
    try {
      sim.claim(spot, ch); ch.busy = 2; mark(ch, 'Toplantıda 🤝');
      yield* viaDoor(ch, 'toplanti');
      yield* walkTo(ch, spot); ch.anim = 'sit'; m.arrived++;
      yield U(() => m.arrived >= m.total || sim.minutes - m.start > 14, 16);
      ch.needFx = { lonely: -1.2, bored: 0.2, stress: -0.2 };
      const t0 = sim.minutes; let nextLine = sim.sec + (host ? 1 : 4 + rng().range(0, 4));
      while (!m.over && sim.minutes - t0 < m.dur) {
        if (sim.sec >= nextLine) { tell(ch, sim.line('retro')); ch.anim = 'sitTalk'; nextLine = sim.sec + rng().range(6, 11); }
        else if (ch.bubble == null && ch.anim === 'sitTalk') ch.anim = 'sit';
        yield W(0.5);
      }
    } finally { ch.needFx = null; if (host) { m.over = true; if (sim.meeting === m) sim.meeting = null; } }
    ch.anim = 'idle';
  }

  // ---------- CEO ----------
  function ceoPlan(ch) {
    const m = sim.todMin;
    if (projectDue() && m >= 555 && m < 1000) { sim.startProjectNow(false, { auto: true }); return true; }
    return false;
  }
  function projectDue() {
    if (sim.live) return false;
    if (sim.calls.length || sim.minutes - sim.lastProjectEndAt <= 35) return false;
    const act = sim.projects.filter((p) => p.state === 'aktif');
    if (!act.length) return !sim.projects.some((p) => p.state === 'rapor') || true;
    return act.length < 3 && sim.progressOf(act[act.length - 1]) > 0.3 && sim.minutes - act[act.length - 1].start > 60;
  }
  function* ceoDesk(ch) {
    yield* goSeat(ch);
    ch.busy = 1; ch.anim = rng().chance(0.35) ? 'think' : 'type'; mark(ch, 'Ofisinde çalışıyor');
    yield U(() => sim.isLeaveTime(ch) || sim.wantBreak(ch) || poolDue(ch) || tourDue(ch) || (sim.isLunchWindow(ch) && ch.needs.hungry > 30) || (projectDue() && sim.todMin >= 555 && sim.todMin < 1000), 40);
  }
  const poolDue = (ch) => sim.minutes >= ch.poolAt && ch.poolDoneDay !== sim.dayNo && !sim.urgentActive() && sim.todMin < 1110;
  const tourDue = (ch) => sim.minutes - (ch.lastTourAt || 0) > 150 && sim.todMin > 600 && sim.todMin < 1000 && sim.present().filter((a) => a.role === 'calisan').length > 1 && ch.needs.lonely > 35;
  function* ceoPool(ch) {
    ch.poolDoneDay = sim.dayNo;
    yield* poolDay(ch, { swimMin: rng().range(18, 26), loungeMin: rng().range(40, 60), ceoMode: true });
  }
  function* officeTour(ch) {
    ch.lastTourAt = sim.minutes; ch.busy = 2; mark(ch, 'Ofis turu 🚶');
    tell(ch, sim.line('ceoTur'));
    try {
      const targets = rng().shuffle(sim.present().filter((a) => a.role === 'calisan' && a.busy <= 1)).slice(0, 2);
      for (const t of targets) {
        if (!t.present || t.moving) continue;
        yield* walkTo(ch, near(ch, t)); face(ch, t); t.lookAt = { x: ch.x, z: ch.z }; ch.anim = 'talk';
        yield* say(ch, sim.line('ceoTurSohbet')); yield* say(t, sim.line('turCevap'));
        ch.needs.lonely = Math.max(0, ch.needs.lonely - 25); t.lookAt = null; restoreFacing(t); ch.anim = 'idle'; ch.lookAt = null;
      }
    } finally { ch.lookAt = null; }
  }
  function* ceoSofa(ch) {
    const s = sim.freeSpot('sofa', ch); if (!s) return;
    sim.claim(s, ch);
    try {
      ch.busy = 2; mark(ch, 'Kanepede dinleniyor 🛋️');
      yield* walkTo(ch, s); ch.anim = 'drink'; ch.hold.r = 'cup'; ch.needFx = { tired: -2.6, stress: -1.8, bored: -0.6 };
      yield WM(rng().range(10, 16));
    } finally { ch.hold.r = null; ch.needFx = null; }
  }

  // ---------- karar ----------
  function* eveningActivity(ch) {
    const k = rng().pick(ch.role === 'ceo' ? ['kahve'] : ['gym', 'havuz', 'tenis', 'masatenisi', 'kahve']);
    ch.forceBreak = true; yield* doBreak(ch, k); ch.forceBreak = false;
  }

  function decide(ch) {
    if (ch.leaving) return leaveWork(ch);
    if (sim.isLeaveTime(ch)) {
      if (!ch.eveningDone && ch.role !== 'ceo' && rng().chance(0.45) && sim.todMin < 1180) { ch.eveningDone = true; return eveningActivity(ch); }
      ch.eveningDone = true; return leaveWork(ch);
    }
    if (sim.live && ch.tasks.some((t) => t.live)) return liveWork(ch);
    if (sim.live && ch.role === 'asistan' && sim.liveQ.length) return liveAssistant(ch, sim.liveQ.shift());
    if (sim.live && ch.role === 'calisan' && ch.needs.hungry <= 80 && !rng().chance(0.2)) { // iş yoksa kaytar
      ch.forceBreak = true; const k = sim.takeBreak(ch); if (k) return doBreak(ch, k); ch.forceBreak = false;
    }
    const hungry = ch.needs.hungry;
    if (ch.role === 'ceo' && sim.ceoPool) return ceoPoolLife(ch);
    if ((sim.isLunchWindow(ch) && hungry > 35) || hungry > 80) return lunch(ch);
    if (ch.role === 'asistan') {
      const call = sim.calls.find((c) => c.state === 'acik'); if (call) return briefFlow(ch, call);
      const task = sim.readyTasks().find((t) => sim.pickWorker(t.dept)); if (task) return dispatch(ch, task);
      if (sim.pickups.length) return collect(ch, sim.pickups[0]);
      if (sim.reports.length) return reportToCEO(ch, sim.reports[0]);
      const bk = sim.takeBreak(ch); if (bk) return doBreak(ch, bk);
      return assistantDesk(ch);
    }
    if (ch.role === 'ceo') {
      ceoPlan(ch);
      if (poolDue(ch)) return ceoPool(ch);
      if (tourDue(ch)) return officeTour(ch);
      const bk = sim.takeBreak(ch);
      if (bk === 'kahve' || bk === 'gym') return doBreak(ch, bk);
      if (bk === 'sohbet' || bk === 'masatenisi' || bk === 'tenis') return ceoSofa(ch);
      return ceoDesk(ch);
    }
    const bk = sim.takeBreak(ch); if (bk) return doBreak(ch, bk);
    if (ch.tasks.some((t) => t.state === 'yapiliyor')) return workSession(ch);
    return deskIdle(ch);
  }

  sim.askStatus = (ceo) => {
    const a = sim.assistant; const p = sim.activeProject();
    tell(ceo, sim.line('ceoDurum', { asistan: a.name }));
    sim.emit('mesaj', `💬 ${ceo.name} → ${a.name}: proje durumu sorusu`, ceo.id);
    sim.pendingReply = { at: sim.sec + 3.5, text: p ? sim.line('asistanDurum', { yuzde: Math.round(sim.progressOf(p) * 100) }) : 'Şu an aktif proje yok efendim, yeni proje bekliyoruz.' };
  };

  return { decide, arrive, idle, leaveWork, workSession, W, WM, U, say, tell, startRetro, massBreak, waitGen, ceoPool, ceoGoAsk, asstWait };
}
