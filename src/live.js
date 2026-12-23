// Canlı mod: server.js'in /api/live akışını dinler, gerçek Claude Code ajanlarını karakterlere bağlar.
const ACT = {
  read: ['Dosya okuyor 📖', '📖'], write: ['Dosya yazıyor ✍️', '✍️'], search: ['Araştırıyor 🔎', '🔎'],
  run: ['Komut çalıştırıyor ⚙️', '⚙️'], web: ['İnternete bakıyor 🌐', '🌐'], other: ['Çalışıyor 💻', '💻'],
};

export function createLive({ sim, ui, voices, chat }) {
  const jobs = new Map(); // ajan kimliği → { task, a }
  let project = null;
  const badge = document.createElement('button');
  badge.id = 'liveBadge'; document.getElementById('topbar').prepend(badge);
  const setBadge = (on, text) => { badge.className = on ? 'on' : ''; badge.textContent = text; };

  if (!sim.live) {
    setBadge(false, '🎮 Demo'); badge.title = 'Canlı moda geç';
    badge.onclick = () => { location.search = ''; };
    return { apply() {} };
  }
  if (voices) voices.isPrivate = (text) => sim.projects.some((p) => p.live && p.tasks.some((t) => text.includes(t.baslik)));
  document.body.classList.add('live');
  setBadge(false, '⚪ Claude bekleniyor'); badge.title = 'Demo moduna geç (Claude olmadan simülasyon)';
  badge.onclick = () => { location.search = '?demo'; };

  // Karakter adıyla eşleşen ajan o karaktere, diğerleri (Explore gibi) en boş çalışana gider
  function characterFor(type) {
    const own = sim.agents.get(type); if (own && own.role === 'calisan') return own;
    return sim.list().filter((a) => a.role === 'calisan').sort((a, b) => a.tasks.length - b.tasks.length || a.id.localeCompare(b.id))[0];
  }
  const elif = () => sim.assistant;
  function queue(item) {
    sim.liveQ.push(item);
    while (sim.liveQ.length > 4) { const i = sim.liveQ.findIndex((q) => q.type === 'collect'); sim.liveQ.splice(i >= 0 ? i : 0, 1); }
    const e = elif(); if (e.present && e.busy === 2) e.cancel(); // moladaysa işe döner
  }

  function start(ev) {
    if (jobs.has(ev.id)) return;
    if (sim.tournament) sim.tour.cancel(); // iş geldi, turnuva bitti
    const a = characterFor(ev.agent);
    if (!project || project.state !== 'aktif') { project = sim.createProject({ ad: 'Claude işi', ikon: '🟢', gorevler: [] }); project.live = true; }
    const task = { id: `${project.id}.${project.tasks.length}`, idx: project.tasks.length, pid: project.id, live: true, baslik: ev.title || 'Yeni iş', dept: a.dept, sure: 1, deps: [], state: 'yapiliyor', progress: 0, worker: a.id, claimed: true };
    project.tasks.push(task); a.tasks.push(task); jobs.set(ev.id, { task, a, shown: 0 });
    if (!a.present) sim.spawn(a);
    if (!a.liveBusy) a.cancel(); // molayı bırak, masaya koş
    sim.emit('gorev', `${elif().name} → ${a.name}: "${task.baslik}"`, a.id);
    queue({ type: 'assign', who: a.id, title: task.baslik });
  }
  function stop(ev, quiet = false) {
    const j = jobs.get(ev.id); if (!j) return; jobs.delete(ev.id);
    j.task.state = 'bitti'; j.task.progress = 1; j.a.tasks = j.a.tasks.filter((t) => t !== j.task);
    if (quiet) return;
    j.a.stats.tamamlanan++; j.a.emotes.push({ ch: '✅', dur: 2.5 });
    sim.emit('gorev', `✔ ${j.a.name} "${j.task.baslik}" işini bitirdi`, j.a.id);
    queue({ type: 'collect', who: j.a.id });
  }
  function tool(ev) {
    const [text, icon] = ACT[ev.act] || ACT.other; const j = ev.id ? jobs.get(ev.id) : null;
    const a = j ? j.a : ev.id ? null : elif(); if (!a) return;
    a.liveAct = text; if (a.working) a.activity = text;
    if (j && sim.sec - j.shown > 5) { j.shown = sim.sec; a.emotes.push({ ch: icon, dur: 2 }); if (a.working) a.bubble = { text, until: sim.sec + 3 }; }
  }
  function finish() {
    if (project && project.state === 'aktif' && !jobs.size) { project.state = 'tamamlandi'; project.end = sim.minutes; sim.history.push(project.id); queue({ type: 'report' }); sim.emit('proje', '🎉 Claude işi tamamlandı!', 'asistan'); }
  }

  function apply(ev) {
    if (ev.type === 'snapshot') {
      const now = new Set(ev.active.map((x) => x.id));
      for (const id of [...jobs.keys()]) if (!now.has(id)) stop({ id }, true);
      ev.active.forEach(start);
      setBadge(ev.seen, ev.seen ? '🟢 Claude bağlı' : '⚪ Claude bekleniyor'); return;
    }
    if (ev.type === 'chat') { chat?.fromClaude(ev); return; }
    setBadge(true, '🟢 Claude bağlı');
    if (ev.type === 'start') start(ev);
    else if (ev.type === 'stop') stop(ev);
    else if (ev.type === 'tool') tool(ev);
    else if (ev.type === 'finish') finish();
    else if (ev.type === 'prompt') { const e = elif(); if (e.present) e.bubble = { text: 'Yeni iş geldi, bakıyorum!', until: sim.sec + 4 }; sim.emit('mesaj', '📨 Claude\'a yeni bir iş yazıldı', 'asistan'); }
    else if (ev.type === 'waiting') { const e = elif(); if (e.present) e.bubble = { text: 'Patron, senden onay bekliyorum! 🙋', until: sim.sec + 12 }; ui.toast('🙋 Claude Code senden onay bekliyor', 'acil'); }
  }
  const es = new EventSource('api/live');
  es.onmessage = (m) => { try { apply(JSON.parse(m.data)); } catch (e) { console.error('canlı olay:', e); } };
  es.onerror = () => setBadge(false, '🔴 Sunucu kapalı');
  return { apply };
}
