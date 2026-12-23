// Yaratık Turnuvası: elemeli turnuva (8 ya da 4 kişi), Zapluk ve Magmaka ile; tribün, skor tabelası, kupa töreni.
export const SPECIES = {
  zapluk: { ad: 'Zapluk', ikon: '⚡', beceri: ['Şimşek Dalgası', 'Kıvılcım Sarmalı', 'Voltaj Patlaması', 'Elektrikli Dokunuş'] },
  magmaka: { ad: 'Magmaka', ikon: '🔥', beceri: ['Lav Püskürtme', 'Kabuk Çarpması', 'Magma Yağmuru', 'Kızgın Nefes'] },
};
const ROUND_NAMES = { 8: ['Çeyrek final', 'Yarı final', 'Final'], 4: ['Yarı final', 'Final'] };

export function createTournament(sim, beh) {
  const model = sim.model;
  const fieldItem = model.items.find((i) => i.t === 'arenaField');
  const spotA = model.spots.find((s) => s.kind === 'arenaA'), spotB = model.spots.find((s) => s.kind === 'arenaB');
  const podium = model.spots.find((s) => s.kind === 'podium');
  if (!fieldItem || !spotA || !spotB || !podium) return null;
  const field = fieldItem.field;
  const seatsAll = model.spots.filter((s) => s.kind === 'tribunHi' || s.kind === 'tribunLo');
  const cer = { x: podium.x - 2.0, z: podium.z + 1.9, yaw: -0.5 };
  const cpos = { a: { x: field.cx - 1.5, z: field.cz }, b: { x: field.cx + 1.5, z: field.cz } };
  sim.tourEvents = []; sim.tournament = null;
  const rng = () => sim.rng;
  const W = beh.W, tell = beh.tell;
  let T = null; let plan = { day: -1, at: -1 }; let doneDay = -1;

  const eligible = () => sim.present().filter((a) => !a.leaving && a.busy <= 2 && !(a.role === 'ceo' && (sim.meeting || sim.ceoPool)));

  function roundName(m) { return ROUND_NAMES[T.size][m.round]; }
  function pub() { // arayüz için özet
    return {
      id: T.id, state: T.state, size: T.size, champion: T.champion ? T.champion.ch.name : null,
      rounds: T.rounds.map((r, ri) => ({ ad: ROUND_NAMES[T.size][ri], maclar: r.map((m) => ({ a: m.a ? m.a.ch.name : '?', b: m.b ? m.b.ch.name : '?', kazanan: m.winner ? m.winner.ch.name : null, aS: m.a ? m.a.species : null, bS: m.b ? m.b.species : null })) })),
      mac: T.match ? { tur: roundName(T.match), a: { ad: T.match.a.ch.name, id: T.match.a.ch.id, species: T.match.a.species, hp: Math.max(0, T.match.hp.a), tint: T.match.a.tint }, b: { ad: T.match.b.ch.name, id: T.match.b.ch.id, species: T.match.b.species, hp: Math.max(0, T.match.hp.b), tint: T.match.b.tint }, son: T.match.last, durum: T.state } : null,
    };
  }

  function start(force = false, opts = null) {
    if (T) return false;
    const el = opts ? [...opts.players, ...(opts.specs || [])] : eligible();
    const ceo = el.find((a) => a.role === 'ceo'), asst = el.find((a) => a.role === 'asistan');
    const workers = rng().shuffle(el.filter((a) => a.role === 'calisan'));
    const pool = [...(asst ? [asst] : []), ...(ceo ? [ceo] : []), ...workers];
    let size = pool.length >= 8 ? 8 : pool.length >= 4 ? 4 : 0;
    if (opts) size = opts.players.length >= 8 ? 8 : 4;
    if (!size) return false;
    const chosen = rng().shuffle(opts ? opts.players.slice(0, size) : pool.slice(0, size)); const rest = opts ? (opts.specs || []) : pool.slice(size);
    const players = chosen.map((ch) => ({ ch, role: 'player', species: 'zapluk', tint: ch.def.sac, seat: null, key: null, arrivedKey: null, gen: null, out: false }));
    const specs = rest.map((ch) => ({ ch, role: 'spec', seat: null, key: null, arrivedKey: null, gen: null }));
    players.forEach((p, i) => { p.species = i % 2 ? 'magmaka' : 'zapluk'; });
    const all = [...players, ...specs];
    // oturaklar: merkeze yakın olandan başla
    const seats = [...seatsAll].sort((a, b) => Math.abs(a.x - field.cx) - Math.abs(b.x - field.cx) || (a.kind === 'tribunLo' ? -1 : 1));
    all.forEach((p, i) => { p.seat = seats[i]; if (p.seat) p.seat.occupant = p.ch.id; });
    T = {
      id: sim.idSeq++, over: false, size, players, specs, all, state: 'gather', stateAt: sim.sec, match: null, champion: null, ko: null,
      rounds: [], round: 0, idx: 0, pending: [], nextAt: 0,
    };
    let n = size / 2; let prev = players.slice();
    for (let r = 0; r < ROUND_NAMES[size].length; r++) {
      const ms = []; for (let i = 0; i < n; i++) ms.push({ round: r, idx: i, a: r === 0 ? prev[i * 2] : null, b: r === 0 ? prev[i * 2 + 1] : null, winner: null });
      T.rounds.push(ms); n /= 2;
    }
    sim.tournament = T; sim.tourPub = pub;
    for (const p of all) {
      const gen = agentGen(p.ch, p); p.gen = gen;
      if (!sim.summon(p.ch, gen, 2)) { p.dead = true; if (p.seat) p.seat.occupant = null; }
    }
    sim.emit('spor', `🏆 Yaratık Turnuvası başlıyor! ${size} antrenör, Zapluk ⚡ ve Magmaka 🔥 ile arenada.`, ceoId());
    const host = sim.ceo?.present ? sim.ceo : sim.assistant;
    if (host?.present) tell(host, sim.line('turnuvaBasla'));
    sim.hooks.sound?.('fanfare', field.cx, field.cz);
    return true;
  }
  const ceoId = () => (sim.ceo ? sim.ceo.id : null);

  // ----- bir ajanın turnuva boyunca davranışı -----
  function wantOf(p) {
    const ch = p.ch;
    if (T.state === 'ceremony') {
      if (T.champion && p === T.champion) return { key: 'podium', x: podium.x, z: podium.z, yaw: 0, y: 0.62, anim: 'cheer' };
      if (ch.role === 'ceo') return { key: 'cer', x: cer.x, z: cer.z, yaw: Math.PI / 2 + 0.4, y: 0, anim: 'idle' };
    }
    const m = T.match;
    if (m && p.role === 'player' && (m.a === p || m.b === p) && ['callup', 'intro', 'fight', 'ko'].includes(T.state)) {
      const A = m.a === p; const sp = A ? spotA : spotB; const won = m.winner === p;
      let anim = 'tablet';
      if (T.state === 'ko') anim = won ? 'cheer' : 'idle';
      return { key: A ? 'A' : 'B', x: sp.x, z: sp.z, yaw: sp.yaw, y: 0, anim };
    }
    return { key: 'seat', x: p.seat.x, z: p.seat.z, yaw: p.seat.yaw, y: p.seat.kind === 'tribunHi' ? 0.4 : 0, anim: 'sit', seat: true };
  }
  function* agentGen(ch, p) {
    let key = null, arrived = false; const mine = T;
    try {
      ch.busy = 2; ch.activity = p.role === 'player' ? 'Turnuvada ⚔️' : 'Turnuvayı izliyor 🏟️'; ch.hold = { r: null, l: null };
      ch.needFx = { bored: -2.4, lonely: -2.0, stress: -1.2, tired: 0.1, hungry: 0.15 };
      while (T && T === mine && !T.over) {
        const w = wantOf(p);
        if (w.key !== key) { key = w.key; arrived = false; p.arrivedKey = null; ch.lookAt = null; ch.anim = 'idle'; ch.spotY = 0; ch.hold.l = null; ch.path = sim.planPath(ch, w); }
        if (!arrived && ch.path.length === 0 && !ch.moving) { arrived = true; p.arrivedKey = key; ch.targetYaw = w.yaw; ch.spotY = w.y; }
        if (arrived) {
          ch.anim = w.anim; ch.hold.l = w.anim === 'tablet' ? 'tablet' : null;
          if (key === 'A' || key === 'B') { ch.lookAt = { x: field.cx, z: field.cz }; } else ch.lookAt = null;
          if (w.seat && (key === 'seat')) ch.targetYaw = w.yaw;
          if (key === 'cer') ch.lookAt = { x: podium.x, z: podium.z };
        }
        yield W(0.25);
      }
    } finally { ch.hold = { r: null, l: null }; ch.needFx = null; ch.spotY = 0; ch.lookAt = null; if (p.seat) p.seat.occupant = null; }
    ch.anim = 'idle';
  }
  agentGen.__tour = true;

  const reactSpec = (emoji, n = 4) => {
    const specs = rng().shuffle(T.all.filter((p) => p.ch.present && p.arrivedKey === 'seat')).slice(0, n);
    specs.forEach((p) => { p.ch.emotes.push({ ch: emoji, dur: 2.2 }); });
    const talker = specs[0]; if (talker && rng().chance(0.5)) tell(talker.ch, sim.line('turnuvaSeyirci'));
  };
  const push = (e) => sim.tourEvents.push(e);
  const presentOk = (p) => p && p.ch.present && !p.dead;

  function nextMatch() {
    // sıradaki oynanmamış maç
    for (let r = 0; r < T.rounds.length; r++) for (const m of T.rounds[r]) {
      if (m.winner) continue;
      if (!m.a || !m.b) return null; // önceki tur bitmedi (olmamalı)
      return m;
    }
    return null;
  }
  function startMatch(m) {
    if (m.a && m.b && m.a.species === m.b.species) m.b.species = m.a.species === 'zapluk' ? 'magmaka' : 'zapluk';
    T.match = m; m.hp = { a: 100, b: 100 }; m.turn = rng().chance(0.5) ? 'a' : 'b'; m.last = ''; m.fightAt = 0; m.nextAtk = 0; m.hits = [];
    // rakip yoksa hükmen galibiyet
    if (!presentOk(m.a) || !presentOk(m.b)) { m.winner = presentOk(m.a) ? m.a : m.b; finishMatch(m, true); return; }
    T.state = 'callup'; T.stateAt = sim.sec;
    sim.emit('spor', `⚔️ ${ROUND_NAMES[T.size][m.round]}: ${m.a.ch.name} (${SPECIES[m.a.species].ikon}) vs ${m.b.ch.name} (${SPECIES[m.b.species].ikon})`, m.a.ch.id);
  }
  function finishMatch(m, forfeit = false) {
    const loser = m.winner === m.a ? m.b : m.a; loser.out = true;
    const next = T.rounds[m.round + 1]; if (next) { const slot = next[Math.floor(m.idx / 2)]; if (m.idx % 2 === 0) slot.a = m.winner; else slot.b = m.winner; }
    sim.emit('spor', `${forfeit ? '⏩' : '🥊'} ${ROUND_NAMES[T.size][m.round]}: ${m.winner.ch.name} ${SPECIES[m.winner.species].ikon}, ${loser.ch.name} adlı antrenörü yendi!`, m.winner.ch.id);
    if (!next) T.champion = m.winner;
    T.state = forfeit ? 'next' : 'ko'; T.stateAt = sim.sec; if (forfeit) T.match = null;
  }
  function end() {
    T.over = true; const t = T; doneDay = sim.dayNo;
    for (const p of t.all) { if (p.seat) p.seat.occupant = null; p.ch.needs.bored = Math.max(0, p.ch.needs.bored - 30); p.ch.needs.lonely = Math.max(0, p.ch.needs.lonely - 25); p.ch.needs.stress = Math.max(0, p.ch.needs.stress - 15); p.ch.nextBreakAt = sim.minutes + 120; }
    push({ type: 'hide' }); T = null; sim.tournament = null;
  }

  function step() {
    if (!T) {
      if (plan.day !== sim.dayNo) { plan = { day: sim.dayNo, at: rng().chance(0.8) ? rng().range(15.5 * 60, 16.5 * 60) : -1 }; }
      if (plan.at > 0 && doneDay !== sim.dayNo && sim.todMin >= plan.at && sim.todMin < 1000 && !sim.urgentActive() && !sim.meeting) { if (!start()) plan.at += 20; else plan.at = -1; }
      return;
    }
    const now = sim.sec, since = now - T.stateAt;
    // koparılan ajanları (başka davranış aldıysa) geri çağır
    if (!T.chk || now - T.chk > 2) {
      T.chk = now;
      for (const p of T.all) if (!p.dead && p.ch.present && p.ch.gen !== p.gen && !p.ch.leaving && p.ch.busy <= 3) { p.gen = agentGen(p.ch, p); p.ch.cancel(); p.ch.gen = p.gen; }
    }
    if (sim.todMin > 1110 && T.state !== 'ceremony') { T.state = 'ceremony'; T.stateAt = now; if (!T.champion) T.champion = T.players.find((p) => presentOk(p)) || null; }
    switch (T.state) {
      case 'gather':
        if (T.all.every((p) => p.dead || !p.ch.present || p.arrivedKey === 'seat') || since > 45) { T.state = 'next'; T.stateAt = now; }
        break;
      case 'next': {
        if (since < 1.5) break;
        const m = nextMatch();
        if (!m) { T.state = 'ceremony'; T.stateAt = now; break; }
        startMatch(m); break;
      }
      case 'callup': {
        const m = T.match;
        if (!presentOk(m.a) || !presentOk(m.b)) { m.winner = presentOk(m.a) ? m.a : m.b; finishMatch(m, true); break; }
        if ((m.a.arrivedKey === 'A' && m.b.arrivedKey === 'B') || since > 28) {
          T.state = 'intro'; T.stateAt = now;
          push({ type: 'setup', a: { species: m.a.species, tint: m.a.tint }, b: { species: m.b.species, tint: m.b.tint }, pa: cpos.a, pb: cpos.b });
          sim.hooks.sound?.('ding', field.cx, field.cz);
          tell(m.a.ch, sim.line('turnuvaHazir', { yaratik: SPECIES[m.a.species].ad }));
          m.introB = now + 1.6;
        }
        break;
      }
      case 'intro': {
        const m = T.match;
        if (m.introB && now >= m.introB) { m.introB = 0; tell(m.b.ch, sim.line('turnuvaHazir', { yaratik: SPECIES[m.b.species].ad })); }
        if (since > 4) { T.state = 'fight'; T.stateAt = now; m.nextAtk = now + 0.4; }
        break;
      }
      case 'fight': {
        const m = T.match;
        // bekleyen vuruşlar
        for (let i = m.hits.length - 1; i >= 0; i--) {
          const h = m.hits[i]; if (now < h.at) continue; m.hits.splice(i, 1);
          const tgt = h.side === 'a' ? 'b' : 'a';
          if (h.miss) { m.last = `${h.skill} ıskaladı!`; continue; }
          m.hp[tgt] -= h.dmg; push({ type: 'hit', side: tgt, dmg: h.dmg, crit: h.crit });
          sim.hooks.sound?.(h.species === 'zapluk' ? 'zap' : 'fire', field.cx, field.cz);
          m.last = `${h.skill}${h.crit ? ' (kritik!)' : ''} −${h.dmg}`;
          if (h.crit) reactSpec('😲', 5); else if (rng().chance(0.4)) reactSpec('👏', 3);
          if (m.hp[tgt] <= 0) {
            m.hp[tgt] = 0; m.winner = tgt === 'a' ? m.b : m.a;
            push({ type: 'faint', side: tgt }); push({ type: 'win', side: h.side });
            sim.hooks.sound?.('ko', field.cx, field.cz);
            m.hits.length = 0; finishMatch(m); return;
          }
        }
        if (now >= m.nextAtk) {
          const side = m.turn, p = side === 'a' ? m.a : m.b; const sp = SPECIES[p.species];
          const skill = rng().pick(sp.beceri); const crit = rng().chance(0.16); const miss = rng().chance(0.08);
          const dmg = Math.round(rng().range(11, 21) * (crit ? 1.7 : 1));
          push({ type: 'attack', side, skill });
          sim.hooks.sound?.(p.species === 'zapluk' ? 'zapcharge' : 'firecharge', field.cx, field.cz);
          m.hits.push({ at: now + 0.85, side, dmg, crit, miss, skill, species: p.species });
          m.last = `${p.ch.name}: ${skill}!`;
          m.turn = rng().chance(0.78) ? (side === 'a' ? 'b' : 'a') : side; m.nextAtk = now + 2.1;
        }
        if (since > 90) { // sonsuz maç olmasın
          m.winner = m.hp.a >= m.hp.b ? m.a : m.b; const l = m.winner === m.a ? 'b' : 'a'; push({ type: 'faint', side: l }); push({ type: 'win', side: l === 'a' ? 'b' : 'a' }); finishMatch(m);
        }
        break;
      }
      case 'ko': {
        const m = T.match;
        if (!m.koDone) {
          m.koDone = true; const w = m.winner, l = w === m.a ? m.b : m.a;
          l.ch.emotes.push({ ch: '😭', dur: 2.5 }); w.ch.emotes.push({ ch: '🎉', dur: 2.5 }); tell(w.ch, sim.line('turnuvaKazan'));
          m.koLine = now + 1.6; reactSpec('🎉', 6);
        }
        if (m.koLine && now >= m.koLine) { m.koLine = 0; const l = m.winner === m.a ? m.b : m.a; tell(l.ch, sim.line('turnuvaKaybet')); }
        if (since > 4.5) { push({ type: 'hide' }); T.match = null; T.state = 'next'; T.stateAt = now; }
        break;
      }
      case 'ceremony': {
        if (!T.cerStart) {
          T.cerStart = now; push({ type: 'hide' }); T.match = null;
          const c = T.champion; const ceo = sim.ceo;
          if (c) {
            sim.emit('spor', `👑 Turnuva şampiyonu: ${c.ch.name} ${SPECIES[c.species].ikon}!`, c.ch.id);
            sim.hooks.confetti?.(podium.x, podium.z); sim.hooks.sound?.('fanfare', podium.x, podium.z);
            c.ch.emotes.push({ ch: '👑', dur: 4 });
            if (ceo && ceo.present && ceo !== c.ch) { T.cerSay = now + 2.5; }
          }
        }
        if (T.cerSay && now >= T.cerSay) { T.cerSay = 0; const ceo = sim.ceo; if (ceo?.present && T.champion) tell(ceo, sim.line('turnuvaTebrik', { isim: T.champion.ch.name })); sim.hooks.confetti?.(podium.x - 1, podium.z); }
        if (now - T.cerStart > 4 && !T.cerCheer) { T.cerCheer = true; reactSpec('👏', 8); }
        if (now - T.cerStart > 14) end();
        break;
      }
    }
  }
  function cancel() { if (!T) return; T.over = true; for (const p of T.all) if (p.seat) p.seat.occupant = null; push({ type: 'hide' }); T = null; sim.tournament = null; }
  const members = () => new Set(T ? T.all.map((p) => p.ch.id) : []);
  return { start, step, cancel, members, get active() { return !!T; }, pub: () => (T ? pub() : null) };
}
