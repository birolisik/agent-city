// Arayüz: üst çubuk, olay akışı, görev panosu, karakter kartı, mini harita, etiketler/baloncuklar, pencereler.
import { animate } from 'motion';
import { faceTexture } from './character.js';
import { TILE } from './worldmodel.js';

const $ = (s, r = document) => r.querySelector(s);
const el = (tag, cls, html) => { const e = document.createElement(tag); if (cls) e.className = cls; if (html !== undefined) e.innerHTML = html; return e; };
const clamp = (x, a, b) => Math.min(b, Math.max(a, x));
const ICON = { olay: 'ℹ️', proje: '📁', gorev: '📌', acil: '🚨', spor: '🏅', toplanti: '🤝', mesaj: '💬' };
const DEPT_ICON = { yazilim: '💻', tasarim: '🎨', pazarlama: '📣' };
const NEEDS = [['tired', 'Enerji', '⚡'], ['bored', 'Eğlence', '🎈'], ['lonely', 'Sosyal', '💬'], ['stress', 'Huzur', '🧘'], ['hungry', 'Tokluk', '🍽️']];

export function createUI({ sim, scene, model, cfg, sfx, actions, stage, voices }) {
  const root = $('#app'); const overlay = $('#overlay');
  const state = { selected: null, showTags: true, showBubbles: true, hidden: false, feedCount: 0 };
  const deptColor = (d) => cfg.chars.departmanlar[d]?.renk || '#888';
  const roleColor = (a) => (a.role === 'ceo' ? '#e04f5f' : a.role === 'asistan' ? '#7e57c2' : deptColor(a.dept));

  // ---------- üst çubuk ----------
  const top = $('#topbar');
  top.innerHTML = `
    <div class="logo">🏙️ <b>Ajan Şehri</b></div>
    <div class="chip" id="clock"><span id="sun">☀️</span> <b id="clockText">--:--</b> <span id="dayText"></span> <span id="fast" class="fast" hidden>⏩ gece</span></div>
    <div class="group" id="speedGroup">
      <button data-sp="0" title="Duraklat (Boşluk)">⏸</button><button data-sp="1" class="on">1×</button><button data-sp="2">2×</button><button data-sp="5">5×</button>
    </div>
    <div class="group">
      <button id="bProje" title="CEO yeni bir proje başlatsın">📁 Yeni proje</button>
      <button id="bAcil" class="danger" title="Acil iş: moladakiler işe döner">🚨 Acil iş</button>
      <button id="bMola" title="Herkes mola versin">☕ Herkes molaya</button>
      <button id="bTur" title="Yaratık turnuvasını şimdi başlat">🏆 Turnuva</button>
    </div>
    <div class="group">
      <button id="bEkle" title="Yeni çalışan ekle">➕ Karakter</button>
      <button id="bKaydet" title="Kaydet">💾</button><button id="bYukle" title="Yükle">📂</button>
      <button id="bSes" title="Ses (M)">🔊</button><button id="bAyar" title="Ayarlar">⚙️</button><button id="bGizle" title="Arayüzü gizle (H)">🎬</button>
    </div>`;
  const settingsPop = el('div', 'panel pop', `
    <label><input type="checkbox" id="sBloom" checked> Parlama (bloom)</label>
    <label><input type="checkbox" id="sShadow" checked> Gölgeler</label>
    <label><input type="checkbox" id="sOutline" checked> Karakter konturu</label>
    <label><input type="checkbox" id="sTags" checked> İsim etiketleri</label>
    <label><input type="checkbox" id="sBubbles" checked> Konuşma baloncukları</label>
    <label><input type="checkbox" id="sVoice" checked> Sesli konuşma (insan sesi)</label>
    <div id="voiceInfo" class="muted" style="max-width:240px"></div>`);
  settingsPop.hidden = true; root.appendChild(settingsPop);

  // ---------- olay akışı ----------
  const feed = $('#feed');
  feed.innerHTML = `<div class="ptitle">📜 Olay akışı</div><div id="feedList"></div>`;
  const feedList = $('#feedList');
  function addFeed(e) {
    const row = el('div', `feedRow t-${e.type}`, `<span class="ft">${e.clock}</span><span class="fi">${e.text.startsWith(ICON[e.type]) ? '' : (ICON[e.type] || '•')}</span><span class="fx">${e.text}</span>`);
    if (e.actor) { row.dataset.actor = e.actor; row.title = 'Karaktere git'; }
    feedList.prepend(row);
    animate(row, { opacity: [0, 1], x: [-18, 0] }, { duration: 0.35 });
    while (feedList.children.length > 60) feedList.lastChild.remove();
    if (['acil', 'proje', 'toplanti'].includes(e.type)) toast(e.text.startsWith(ICON[e.type]) ? e.text : `${ICON[e.type]} ${e.text}`, e.type);
  }
  feedList.addEventListener('click', (ev) => { const r = ev.target.closest('.feedRow'); if (r?.dataset.actor) select(r.dataset.actor, true); });

  // ---------- toast ----------
  const toasts = $('#toasts');
  function toast(text, kind = 'info') {
    const t = el('div', `toast ${kind}`, text); toasts.appendChild(t);
    animate(t, { opacity: [0, 1], y: [-14, 0], scale: [0.96, 1] }, { duration: 0.35 });
    setTimeout(() => { animate(t, { opacity: 0, y: -10 }, { duration: 0.3 }).finished.then(() => t.remove()); }, 4200);
    while (toasts.children.length > 4) toasts.firstChild.remove();
  }

  // ---------- görev panosu ----------
  const board = $('#board');
  board.innerHTML = `<div class="ptitle">🗂️ Görev panosu <span id="histCount" class="muted"></span></div><div id="boardBody"></div>`;
  const boardBody = $('#boardBody'); let boardSig = '';
  function updateBoard() {
    const cur = sim.projects.find((p) => p.state === 'aktif' || p.state === 'rapor') || sim.projects[sim.projects.length - 1];
    $('#histCount').textContent = sim.history.length ? `· ${sim.history.length} tamamlandı` : '';
    if (!cur) { const s = 'bos'; if (s !== boardSig) { boardSig = s; boardBody.innerHTML = sim.live ? '<div class="empty">Şu an iş yok, herkes kaytarıyor.<br><b>Claude Code</b>\'a bir iş yaz, buraya düşsün.</div>' : '<div class="empty">Henüz proje yok.<br>CEO yakında yeni bir proje başlatacak ya da <b>📁 Yeni proje</b> düğmesine bas.</div>'; } return; }
    const sig = cur.id + cur.state + cur.tasks.map((t) => t.state + Math.round((t.progress / t.sure) * 20) + (t.worker || '')).join('|');
    if (sig === boardSig) return; boardSig = sig;
    const pct = Math.round(sim.progressOf(cur) * 100);
    const col = { bekle: [], yap: [], bit: [] };
    for (const t of cur.tasks) { if (t.state === 'bekliyor' || t.state === 'hazir') col.bekle.push(t); else if (t.state === 'bitti') col.bit.push(t); else col.yap.push(t); }
    const card = (t) => {
      const w = t.worker ? sim.agents.get(t.worker) : null; const p = clamp(t.progress / t.sure, 0, 1);
      return `<div class="task" style="--c:${deptColor(t.dept)}"><div class="tt">${DEPT_ICON[t.dept] || ''} ${t.baslik}</div><div class="tw">${w ? w.name : t.state === 'hazir' ? 'atama bekliyor' : 'önceki iş bekleniyor'}</div>${!t.live && (t.state === 'yapiliyor' || t.state === 'teslim_bekliyor') ? `<div class="pbar"><i style="width:${Math.round(p * 100)}%"></i></div>` : ''}</div>`;
    };
    boardBody.innerHTML = `
      <div class="projHead ${cur.urgent ? 'urgent' : ''}"><span>${cur.ikon} ${cur.ad}</span><b>%${pct}</b></div>
      <div class="pbar big"><i style="width:${pct}%"></i></div>
      <div class="cols">
        <div class="col"><h4>⏳ Bekliyor</h4>${col.bekle.map(card).join('') || '<div class="none">—</div>'}</div>
        <div class="col"><h4>🛠️ Yapılıyor</h4>${col.yap.map(card).join('') || '<div class="none">—</div>'}</div>
        <div class="col"><h4>✅ Bitti</h4>${col.bit.map(card).join('') || '<div class="none">—</div>'}</div>
      </div>${cur.state === 'tamamlandi' ? '<div class="done">🎉 Proje tamamlandı</div>' : cur.state === 'rapor' ? '<div class="done">📣 CEO\'ya rapor veriliyor…</div>' : ''}`;
  }

  // ---------- karakter kartı ----------
  const card = $('#card');
  function avatar(a) {
    const cv = el('canvas'); cv.width = cv.height = 64; const c = cv.getContext('2d');
    c.fillStyle = a.def.cilt; c.beginPath(); c.arc(32, 34, 28, 0, 7); c.fill();
    c.fillStyle = a.def.sac; c.beginPath(); c.arc(32, 30, 29, Math.PI * 1.02, Math.PI * 1.98); c.lineTo(60, 34); c.lineTo(4, 34); c.fill();
    const brow = '#' + new (scene.THREE.Color)(a.def.sac).multiplyScalar(0.55).getHexString();
    const img = faceTexture(a.def.goz, brow, 'open').image; c.drawImage(img, 7, 22, 50, 33);
    return cv;
  }
  let cardSig = '';
  function updateCard() {
    const a = state.selected ? sim.agents.get(state.selected) : null;
    if (!a) { if (cardSig !== 'x') { cardSig = 'x'; card.innerHTML = '<div class="ptitle">🙂 Karakter</div><div class="empty">Bir karaktere tıkla ya da olay akışından seç.</div>'; } return; }
    const task = sim.taskOf(a);
    const head = `${a.id}|${a.present}|${a.activity}|${a.mood}|${task?.id || ''}|${scene.isFollowing() ? 1 : 0}`;
    if (cardSig.split('#')[0] !== head) {
      cardSig = head + '#';
      card.innerHTML = `<div class="ptitle">🙂 Karakter</div><div class="who"><div class="av"></div><div><div class="wn">${a.name}</div><div class="wt">${a.title}</div><div class="wa">${a.present ? a.activity : '🏠 Şu an ofiste değil'}</div></div></div>
        ${task ? `<div class="wtask">📌 ${task.baslik} <b>%${Math.round((task.progress / task.sure) * 100)}</b></div>` : a.tasks.length ? `<div class="wtask">📌 ${a.tasks.length} görev bekliyor</div>` : ''}
        <div class="needs">${NEEDS.map(([k, n, ic]) => `<div class="need" data-k="${k}"><span>${ic} ${n}</span><div class="nbar"><i></i></div></div>`).join('')}</div>
        <div class="cbtns"><button id="bFollow" class="${scene.isFollowing() ? 'on' : ''}">🎥 ${scene.isFollowing() ? 'Takibi bırak' : 'Takip et'}</button><button id="bGo">📍 Git</button></div>`;
      $('.av', card).appendChild(avatar(a));
      $('#bFollow', card).onclick = () => { if (scene.isFollowing()) scene.followChar(null); else scene.followChar(scene.characters.get(a.id)); cardSig = ''; };
      $('#bGo', card).onclick = () => focusAgent(a);
    }
    card.querySelectorAll('.need').forEach((n) => { const v = 100 - a.needs[n.dataset.k]; const i = n.querySelector('i'); i.style.width = v + '%'; i.style.background = `hsl(${Math.round(clamp(v, 0, 100) * 1.2)},75%,52%)`; });
  }
  function focusAgent(a) { scene.followChar(null); const p = scene.characters.get(a.id).root.position; scene.flyTo(p.clone(), new scene.THREE.Vector3(0, 7, 9), 1.0); }
  function select(id, fly = false) {
    state.selected = id; cardSig = '';
    for (const a of sim.list()) a.selected = a.id === id;
    if (fly && id) focusAgent(sim.agents.get(id));
    sfx.play('click');
  }

  // ---------- etiketler, baloncuklar, oda sayaçları ----------
  const tags = new Map();
  const pills = model.doors.map((d) => { const p = el('div', 'pill'); overlay.appendChild(p); return { d, p, last: -1 }; });
  function ensureTag(a) {
    let t = tags.get(a.id); if (t) return t;
    const root = el('div', 'tag'); const bubble = el('div', 'bubble'); const name = el('div', 'nm', `<i style="background:${roleColor(a)}"></i>${a.name}`); const bar = el('div', 'tbar', '<i></i>');
    root.append(bubble, name, bar); overlay.appendChild(root);
    t = { root, bubble, name, bar, lastText: null }; tags.set(a.id, t); return t;
  }
  function updateOverlays() {
    for (const a of sim.list()) {
      const t = ensureTag(a); const c = scene.characters.get(a.id);
      if (!a.present || !c) { t.root.style.display = 'none'; continue; }
      const pr = scene.project(a.x, a.y + 1.28, a.z);
      if (pr.z > 1 || pr.x < -80 || pr.x > innerWidth + 80 || pr.y < -80 || pr.y > innerHeight + 80) { t.root.style.display = 'none'; continue; }
      const dist = scene.camera.position.distanceTo(c.root.position); const sc = clamp(34 / dist, 0.62, 1.15);
      t.root.style.display = ''; t.root.style.transform = `translate(${pr.x.toFixed(1)}px,${pr.y.toFixed(1)}px) translate(-50%,-100%) scale(${sc.toFixed(3)})`;
      t.root.classList.toggle('sel', a.selected);
      t.name.style.display = state.showTags ? '' : 'none';
      const task = sim.taskOf(a);
      t.bar.style.display = state.showTags && task && a.working ? '' : 'none';
      if (task) t.bar.firstChild.style.width = Math.round((task.progress / task.sure) * 100) + '%';
      const txt = state.showBubbles && a.bubble ? a.bubble.text : null;
      if (txt !== t.lastText) {
        t.lastText = txt;
        if (txt) { t.bubble.textContent = txt; t.bubble.style.display = 'block'; animate(t.bubble, { opacity: [0, 1], scale: [0.6, 1], y: [8, 0] }, { duration: 0.28, ease: [0.34, 1.56, 0.64, 1] }); }
        else t.bubble.style.display = 'none';
      }
    }
    for (const q of pills) {
      const room = model.rooms[q.d.room]; const n = room.count;
      const pr = scene.project(q.d.cx, 1.75, q.d.cz);
      if (pr.z > 1 || !state.showTags) { q.p.style.display = 'none'; continue; }
      q.p.style.display = n > 0 ? '' : 'none';
      q.p.style.transform = `translate(${pr.x.toFixed(1)}px,${pr.y.toFixed(1)}px) translate(-50%,-100%)`;
      if (n !== q.last) { q.p.innerHTML = `👥 ${n}`; if (q.last >= 0 && n > 0) animate(q.p, { scale: [1.35, 1] }, { duration: 0.3 }); q.last = n; }
    }
  }

  // ---------- turnuva paneli ve yaratık etiketleri ----------
  const tourEl = $('#tour'); let tourSig = '';
  const SPN = { zapluk: '⚡ Zapluk', magmaka: '🔥 Magmaka' }; const SPC = { zapluk: '#7fdcff', magmaka: '#ff9a4d' };
  function updateTour() {
    const p = sim.tournament ? sim.tourPub() : null;
    if (!p) { if (!tourEl.hidden) tourEl.hidden = true; tourSig = ''; return; }
    tourEl.hidden = false;
    const sig = JSON.stringify([p.state, p.champion, p.mac && [p.mac.a.hp, p.mac.b.hp, p.mac.son], p.rounds.map((r) => r.maclar.map((m) => m.kazanan || m.a + m.b))]);
    if (sig === tourSig) return; tourSig = sig;
    const m = p.mac;
    const cur = m ? `<div class="tmatch"><div class="vs"><span style="color:${SPC[m.a.species]}">${m.a.ad}</span><span>${m.tur}</span><span style="color:${SPC[m.b.species]}">${m.b.ad}</span></div>
      <div style="display:flex;gap:8px"><div class="hpbar" style="flex:1"><i style="width:${m.a.hp}%;background:${m.a.hp > 50 ? '#52e07a' : m.a.hp > 25 ? '#ffd24a' : '#ff5c5c'}"></i></div><div class="hpbar" style="flex:1"><i style="width:${m.b.hp}%;background:${m.b.hp > 50 ? '#52e07a' : m.b.hp > 25 ? '#ffd24a' : '#ff5c5c'}"></i></div></div>
      <div class="muted" style="margin-top:3px">${m.son || ''}</div></div>` : (p.champion ? `<div class="tmatch">👑 Şampiyon: <b>${p.champion}</b></div>` : '<div class="tmatch">Oyuncular tribüne geçiyor…</div>');
    tourEl.innerHTML = `<div class="ptitle">🏆 Yaratık Turnuvası</div>${cur}${p.rounds.map((r) => `<div class="trnd">${r.ad}</div>${r.maclar.map((x) => `<div class="tm"><span>${x.a} – ${x.b}</span>${x.kazanan ? `<b>✓ ${x.kazanan}</b>` : ''}</div>`).join('')}`).join('')}`;
  }
  const cTags = {};
  for (const sd of ['a', 'b']) { const r = el('div', 'ctag', '<div class="cn"></div><div class="hpbar"><i></i></div>'); r.style.display = 'none'; overlay.appendChild(r); cTags[sd] = r; }
  function updateCTags() {
    const p = sim.tournament ? sim.tourPub() : null; const m = p?.mac; const inFight = m && ['intro', 'fight', 'ko'].includes(m.durum);
    for (const sd of ['a', 'b']) {
      const r = cTags[sd]; const pos = stage?.pos(sd);
      if (!inFight || !pos) { r.style.display = 'none'; continue; }
      const pr = scene.project(pos.x, 1.75, pos.z); if (pr.z > 1) { r.style.display = 'none'; continue; }
      const q = m[sd]; r.style.display = ''; r.style.transform = `translate(${pr.x.toFixed(1)}px,${pr.y.toFixed(1)}px) translate(-50%,-100%)`;
      r.firstChild.textContent = `${SPN[q.species]} · ${q.ad}`; const i = r.lastChild.firstChild; i.style.width = q.hp + '%'; i.style.background = q.hp > 50 ? '#52e07a' : q.hp > 25 ? '#ffd24a' : '#ff5c5c';
    }
  }
  function damage(side, dmg, crit) {
    const pos = stage?.pos(side); if (!pos) return;
    const pr = scene.project(pos.x, 1.4, pos.z); const d = el('div', 'dmgf' + (crit ? ' crit' : ''), (crit ? '💥 ' : '') + '−' + dmg); overlay.appendChild(d);
    d.style.left = (pr.x - 28).toFixed(0) + 'px'; d.style.top = (pr.y - 14).toFixed(0) + 'px';
    animate(d, { opacity: [1, 0], y: [0, -60], scale: [0.6, 1.3] }, { duration: 1.1 }).finished.then(() => d.remove());
  }

  // ---------- mini harita ----------
  const mm = $('#minimap'); const mctx = mm.getContext('2d'); const S = mm.width / model.W; mm.height = model.H * S;
  const base = document.createElement('canvas'); base.width = mm.width; base.height = mm.height;
  { const c = base.getContext('2d'); for (let z = 0; z < model.H; z++) for (let x = 0; x < model.W; x++) {
      const t = model.tiles[z * model.W + x]; let col = '#9fdc92';
      if (t === TILE.PAVE || t === TILE.DOOR) col = '#e9e3d8'; else if (t === TILE.FLOOR) col = model.rooms[model.tileRoom[z * model.W + x]].zemin; else if (t === TILE.WALL) col = '#6b6580'; else if (t === TILE.FENCE) col = '#9aa7b8';
      c.fillStyle = col; c.fillRect(x * S, z * S, S + 0.5, S + 0.5);
    }
    for (const it of model.items) if (it.rect && (it.t === 'pool' || it.t === 'pond')) { c.fillStyle = '#4cc9f0'; c.fillRect(it.rect[0] * S, it.rect[1] * S, it.rect[2] * S, it.rect[3] * S); }
    for (const d of model.doors) { c.fillStyle = '#ff6b6b'; c.fillRect((d.cx - 1) * S, (d.cz - 0.3) * S, 2 * S, 0.6 * S); } }
  mm.addEventListener('pointerdown', (ev) => {
    const r = mm.getBoundingClientRect(); const x = ((ev.clientX - r.left) / r.width) * model.W, z = ((ev.clientY - r.top) / r.height) * model.H;
    const off = scene.camera.position.clone().sub(scene.controls.target); scene.followChar(null); scene.flyTo(new scene.THREE.Vector3(x, 0, z), off, 0.9);
  });
  let mmT = 0;
  function drawMinimap(dt) {
    mmT -= dt; if (mmT > 0) return; mmT = 0.12;
    mctx.drawImage(base, 0, 0);
    for (const a of sim.list()) { if (!a.present) continue; mctx.fillStyle = roleColor(a); mctx.strokeStyle = a.selected ? '#fff' : '#2a1d3a'; mctx.lineWidth = a.selected ? 2.4 : 1.2; mctx.beginPath(); mctx.arc(a.x * S, a.z * S, a.selected ? 4.5 : 3.4, 0, 7); mctx.fill(); mctx.stroke(); }
    const tg = scene.controls.target; mctx.strokeStyle = 'rgba(255,255,255,0.9)'; mctx.lineWidth = 1.5; mctx.strokeRect(tg.x * S - 12, tg.z * S - 8, 24, 16);
  }

  // ---------- görünüm düğmeleri ----------
  const views = $('#views');
  const VIEW_BTNS = [['genel', '🌍', 'Genel'], ['ceo', '👔', 'CEO'], ['asistan', '📋', 'Asistan'], ['yazilim', '💻', 'Yazılım'], ['tasarim', '🎨', 'Tasarım'], ['pazarlama', '📣', 'Pazarlama'], ['toplanti', '🤝', 'Toplantı'], ['kafe', '☕', 'Kafe'], ['gym', '🏋️', 'Gym'], ['masatenisi', '🏓', 'Masa tenisi'], ['havuz', '🏊', 'Havuz'], ['tenis', '🎾', 'Tenis'], ['arena', '⚔️', 'Arena'], ['avlu', '⛲', 'Avlu']];
  views.innerHTML = VIEW_BTNS.map(([k, i, n]) => `<button data-v="${k}" title="${n}">${i}<span>${n}</span></button>`).join('');
  views.addEventListener('click', (ev) => { const b = ev.target.closest('button'); if (!b) return; const v = scene.VIEWS[b.dataset.v]; if (v) { scene.followChar(null); scene.flyTo(v.target, v.offset, 1.4); sfx.play('click'); } });

  // ---------- üst çubuk olayları ----------
  function setSpeed(n) {
    sim.paused = n === 0; if (n > 0) sim.mult = n;
    top.querySelectorAll('#speedGroup button').forEach((b) => b.classList.toggle('on', Number(b.dataset.sp) === (n === 0 ? 0 : n)));
    sfx.play('click');
  }
  $('#speedGroup').addEventListener('click', (ev) => { const b = ev.target.closest('button'); if (b) setSpeed(Number(b.dataset.sp)); });
  $('#bProje').onclick = () => { sim.startProjectNow(false); sfx.play('click'); };
  $('#bAcil').onclick = () => { sim.startProjectNow(true); sfx.play('click'); };
  $('#bMola').onclick = () => { sim.forceBreakAll(); sfx.play('click'); const v = scene.VIEWS.genel; scene.followChar(null); scene.flyTo(v.target, v.offset, 1.6); toast('☕ Mola! Herkes havuza, kortlara, salona ve arenaya dağılıyor.', 'proje'); };
  $('#bTur').onclick = () => {
    sfx.play('click');
    if (sim.tournament) { const v = scene.VIEWS.arena; scene.followChar(null); scene.flyTo(v.target, v.offset, 1.3); return; }
    if (sim.tour?.start(true)) { const v = scene.VIEWS.arena; scene.followChar(null); scene.flyTo(v.target, v.offset, 1.6); }
    else toast('🏆 Turnuva için en az 4 kişinin ofiste ve boşta olması gerekiyor.', 'info');
  };
  $('#bSes').onclick = (e) => { sfx.init(); const on = !sfx.enabled; sfx.setEnabled(on); if (!on) voices?.stop(); e.target.textContent = on ? '🔊' : '🔇'; };
  $('#bAyar').onclick = () => {
    if (voices) $('#voiceInfo').textContent = voices.available ? `Ses: ${voices.f?.name || '-'} / ${voices.m?.name || '-'}` : 'Bu tarayıcıda Türkçe ses bulunamadı. En doğal sesler için Microsoft Edge kullan.';
    settingsPop.hidden = !settingsPop.hidden; if (!settingsPop.hidden) animate(settingsPop, { opacity: [0, 1], y: [-8, 0] }, { duration: 0.2 }); };
  $('#bGizle').onclick = () => toggleHidden();
  function toggleHidden() { state.hidden = !state.hidden; root.classList.toggle('uiHidden', state.hidden); }
  settingsPop.addEventListener('change', () => {
    scene.setBloom($('#sBloom').checked); scene.setShadows($('#sShadow').checked); scene.setOutline($('#sOutline').checked);
    state.showTags = $('#sTags').checked; state.showBubbles = $('#sBubbles').checked;
    if (voices) { voices.enabled = $('#sVoice').checked; if (!voices.enabled) voices.stop(); }
  });

  // ---------- pencereler ----------
  const modal = $('#modal');
  function openModal(html, onMount) {
    modal.innerHTML = `<div class="dlg panel">${html}</div>`; modal.hidden = false;
    animate($('.dlg', modal), { opacity: [0, 1], scale: [0.92, 1], y: [14, 0] }, { duration: 0.25, ease: [0.34, 1.3, 0.64, 1] });
    onMount?.($('.dlg', modal)); modal.onclick = (e) => { if (e.target === modal) closeModal(); };
  }
  function closeModal() { modal.hidden = true; modal.innerHTML = ''; }
  $('#bEkle').onclick = () => {
    const depts = Object.entries(cfg.chars.departmanlar);
    const free = (d) => model.spots.filter((s) => s.kind === 'work' && s.dept === d && !s.owner).length;
    openModal(`<h3>➕ Yeni çalışan</h3>
      <label>Ad<input id="nAd" value="Yeni Kişi" maxlength="14"></label>
      <label>Departman<select id="nDept">${depts.map(([k, v]) => `<option value="${k}" ${free(k) ? '' : 'disabled'}>${v.ikon} ${v.ad} (${free(k)} boş masa)</option>`).join('')}</select></label>
      <div class="row2"><label>Saç rengi<input type="color" id="nSac" value="#ff6fb5"></label><label>Göz rengi<input type="color" id="nGoz" value="#7c5cff"></label><label>Üst rengi<input type="color" id="nUst" value="#5ac8fa"></label></div>
      <div class="row2"><label>Saç stili<select id="nStil"><option value="kisa">Kısa</option><option value="kuyruk">At kuyruğu</option><option value="uzun">Uzun</option><option value="bob">Küt</option><option value="dikenli">Dikenli</option></select></label>
      <label>Aksesuar<select id="nAks"><option value="">Yok</option><option value="gozluk">Gözlük</option><option value="kulaklik">Kulaklık</option><option value="bere">Bere</option><option value="toka">Toka</option></select></label></div>
      <div class="dbtns"><button id="nOk" class="primary">Ekle</button><button id="nCancel">Vazgeç</button></div><div id="nErr" class="err"></div>`, (d) => {
      $('#nCancel', d).onclick = closeModal;
      $('#nOk', d).onclick = () => {
        const dept = $('#nDept', d).value; const def = { ad: $('#nAd', d).value.trim() || 'Yeni', rol: 'calisan', dept, unvan: cfg.chars.departmanlar[dept].ad + ' Çalışanı', sac: $('#nSac', d).value, sacStil: $('#nStil', d).value, cilt: '#ffe0c8', goz: $('#nGoz', d).value, ust: $('#nUst', d).value, alt: '#3b4252', aksesuar: $('#nAks', d).value || null, verim: 1 };
        def.id = 'yeni' + Date.now() % 100000;
        const a = actions.addEmployee(def); if (!a) { $('#nErr', d).textContent = 'Bu departmanda boş masa kalmadı.'; return; }
        closeModal(); toast(`➕ ${a.name} aramıza katıldı!`, 'proje'); select(a.id, true);
      };
    });
  };
  $('#bKaydet').onclick = () => openModal(`<h3>💾 Kaydet</h3><label>Kayıt adı<input id="kAd" value="kayit1" maxlength="30"></label><div class="dbtns"><button id="kOk" class="primary">Kaydet</button><button id="kCancel">Vazgeç</button></div><div id="kMsg" class="err"></div>`, (d) => {
    $('#kCancel', d).onclick = closeModal;
    $('#kOk', d).onclick = async () => { const ok = await actions.save($('#kAd', d).value); if (ok) { closeModal(); toast('💾 Kaydedildi', 'proje'); } else $('#kMsg', d).textContent = 'Kaydedilemedi.'; };
  });
  $('#bYukle').onclick = async () => {
    const list = await actions.listSaves();
    openModal(`<h3>📂 Yükle</h3>${list.length ? list.map((s) => `<button class="saveRow" data-ad="${s.ad}">📁 ${s.ad} <small>${new Date(s.zaman).toLocaleString('tr-TR')}</small></button>`).join('') : '<div class="empty">Henüz kayıt yok.</div>'}<div class="dbtns"><button id="yCancel">Kapat</button></div>`, (d) => {
      $('#yCancel', d).onclick = closeModal;
      d.querySelectorAll('.saveRow').forEach((b) => { b.onclick = async () => { const ok = await actions.load(b.dataset.ad); closeModal(); toast(ok ? '📂 Yüklendi' : 'Yüklenemedi', ok ? 'proje' : 'acil'); }; });
    });
  };

  // ---------- genel ----------
  sim.hooks.log = addFeed;
  const clockText = $('#clockText'), dayText = $('#dayText'), sun = $('#sun'), fastEl = $('#fast');
  let uiT = 0;
  function update(dt) {
    uiT -= dt;
    if (uiT <= 0) {
      uiT = 0.25;
      clockText.textContent = sim.clockText(); dayText.textContent = `${sim.live ? 'Canlı' : `${sim.dayName} · Gün ${sim.dayNo + 1}`}`;
      const h = sim.hour; sun.textContent = h < 6 || h >= 20 ? '🌙' : h < 8 || h >= 18 ? '🌇' : '☀️';
      fastEl.hidden = !sim.fast; updateBoard(); updateCard(); updateTour();
    }
    updateOverlays(); updateCTags(); drawMinimap(dt);
  }
  return { update, select, damage, toast, setSpeed, toggleHidden, state, addFeed, closeModal };
}
