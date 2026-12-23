// Ajan Şehri — giriş noktası: yapılandırmayı yükler, dünyayı/simülasyonu/arayüzü bağlar.
import { buildModel } from './worldmodel.js';
import { createWorldScene } from './scene.js';
import { Sim } from './sim.js';
import { createUI } from './ui.js';
import { Sfx, Voices } from './audio.js';
import { createCreatureStage } from './creatures.js';
import { createChat } from './chat.js';
import { createLive } from './live.js';
import { setOutfit, setHold, setExpression, showEmoji, swing, animateCharacter, currentFaceTexture } from './character.js';

const params = new URLSearchParams(location.search);
const RECORD = params.has('kayit');

async function getJSON(url) { const r = await fetch(url, { cache: 'no-store' }); if (!r.ok) throw new Error(url + ' ' + r.status); return r.json(); }

async function boot() {
  const [dunya, karakterler, projeler, diyaloglar] = await Promise.all(['world', 'characters', 'projects', 'dialogues'].map((n) => getJSON(`config/${n}.json`)));
  let ayarlar; try { ayarlar = await getJSON('api/settings'); } catch { ayarlar = await getJSON('config/settings.json'); }
  if (params.get('tohum')) ayarlar.oyun.tohum = Number(params.get('tohum'));
  if (params.get('saat')) ayarlar.oyun.baslangicSaati = Number(params.get('saat'));
  ayarlar.canli = ayarlar.canli !== false && !RECORD && !params.has('demo'); // canlı mod: gerçek Claude Code ajanları
  const model = buildModel(dunya);
  const host = document.getElementById('stage');
  const scene = createWorldScene(host, model, { ...(ayarlar.gorsel || {}), kayit: RECORD });
  const sfx = new Sfx(); sfx.enabled = ayarlar.ses !== false;
  const voices = new Voices(); voices.enabled = ayarlar.konusma !== false;
  const balls = [];

  const hooks = {
    log: () => {},
    sound: (name, x, z, id) => sfx.play(name, x, z, ui?.state.selected === id),
    speak: (a, text) => {
      if (RECORD || !sfx.enabled || !sfx.ctx || sim.mult > 2 || sim.fast) return false;
      const sel = ui?.state.selected === a.id; const L = sfx.listener; const cam = scene.camera.position.distanceTo(scene.controls.target);
      const near = Math.hypot(a.x - L.x, a.z - L.z) < 7 && cam < 30;
      return voices.speak(a, text, { near, selected: sel });
    },
    ripple: (x, z) => scene.ripple(x, z),
    confetti: (x, z) => { scene.confetti(x, z); sfx.play('fanfare', x, z); },
    createBall: (kind) => { const b = scene.createBall(kind); balls.push(b); const d = b.dispose; b.dispose = () => { d(); const i = balls.indexOf(b); if (i >= 0) balls.splice(i, 1); }; return b; },
    newDay: () => {},
    agentAdded: (a) => { scene.addCharacter(a.def); },
    restored: () => { resetVisuals(); },
  };
  const sim = new Sim({ model, chars: { karakterler: karakterler.karakterler }, projects: projeler, dialogs: diyaloglar, settings: ayarlar, hooks });
  sim.cfgChars = karakterler;
  for (const a of sim.list()) scene.addCharacter(a.def);
  let ui = null;
  const cfg = { chars: karakterler };

  // ---- LLM köprüsü (isteğe bağlı; kapalıyken hiçbir şey yapmaz) ----
  if (ayarlar.llm?.enabled) {
    const llmKeys = new Set(['sikildim', 'sohbet', 'ceoTebrik', 'ceoTur', 'retro']);
    const baseLine = sim.line.bind(sim); let inflight = 0;
    sim.line = (key, vars = {}) => {
      const text = baseLine(key, vars);
      if (llmKeys.has(key) && inflight < 2) {
        inflight++;
        fetch('api/llm', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ istem: `Durum: "${key}" anında ofis çalışanı söyleyecek. Şablon: "${text}". Aynı anlamda, daha doğal, tek kısa cümle.` }) })
          .then((r) => r.json()).then((j) => { if (j.metin) for (const a of sim.list()) if (a.bubble && a.bubble.text === text) a.bubble.text = j.metin.slice(0, 120); })
          .catch(() => {}).finally(() => { inflight--; });
      }
      return text;
    };
  }

  // ---- arayüz ----
  const actions = {
    addEmployee: (def) => { const a = sim.addEmployee(def); return a; },
    async save(ad) { try { const r = await fetch('api/save?name=' + encodeURIComponent(ad), { method: 'POST', body: JSON.stringify(sim.serialize()) }); return r.ok; } catch { return false; } },
    async listSaves() { try { return await getJSON('api/saves'); } catch { return []; } },
    async load(ad) { try { const s = await getJSON('api/load?name=' + encodeURIComponent(ad)); sim.restore(s); return true; } catch (e) { console.error(e); return false; } },
  };
  const stage = createCreatureStage(scene.scene);
  ui = createUI({ sim, scene, model, cfg, sfx, actions, stage, voices });
  sim.hooks.log = ui.addFeed; ui.setSpeed(2);
  const chat = createChat({ sim, scene, ui, voices, llmOn: !!ayarlar.llm?.enabled });
  const live = createLive({ sim, ui, voices, chat });

  const synced = new Map(); // id → {swing, emote ...}
  function resetVisuals() { for (const [, st] of synced) { st.sw = 0; } for (const c of scene.characters.values()) c.root.visible = false; }

  // ---- seçim ----
  const canvas = scene.renderer.domElement; let down = null;
  canvas.addEventListener('pointerdown', (e) => { down = { x: e.clientX, y: e.clientY, t: performance.now() }; sfx.init(); });
  canvas.addEventListener('pointerup', (e) => {
    if (!down) return; const moved = Math.hypot(e.clientX - down.x, e.clientY - down.y); down = null;
    if (moved > 5) return; const id = scene.pick(e); if (id) ui.select(id); else if (ui.state.selected) { ui.select(null); scene.followChar(null); }
  });
  addEventListener('keydown', (e) => {
    if (e.target.tagName === 'INPUT' || e.target.tagName === 'SELECT') return;
    if (e.code === 'Space') { e.preventDefault(); ui.setSpeed(sim.paused ? 1 : 0); }
    else if (e.key === 'h' || e.key === 'H') ui.toggleHidden();
    else if (e.key === 'm' || e.key === 'M') document.getElementById('bSes').click();
    else if (e.key === 'Escape') { ui.closeModal(); ui.select(null); scene.followChar(null); }
    else if (/^[1-9]$/.test(e.key)) { const ids = ['genel', 'ceo', 'asistan', 'yazilim', 'tasarim', 'pazarlama', 'toplanti', 'kafe', 'gym']; const v = scene.VIEWS[ids[Number(e.key) - 1]]; if (v) { scene.followChar(null); scene.flyTo(v.target, v.offset, 1.2); } }
    else if (e.key === '0') { const ids = ['masatenisi', 'havuz', 'tenis', 'avlu']; ids.forEach(() => {}); }
  });
  addEventListener('pointerdown', () => {
    sfx.init();
    setTimeout(() => { if (!voices.natural) ui.toast(voices.available ? '🔈 Daha doğal insan sesi için sayfayı Microsoft Edge\'de aç (Emel / Ahmet sesleri).' : '🔈 Bu tarayıcıda Türkçe ses yok. Sayfayı Microsoft Edge\'de aç.', 'info'); }, 800);
  }, { once: true });

  // ---- ajan → 3B senkronu ----
  function syncAgents(dt) {
    for (const a of sim.list()) {
      const c = scene.characters.get(a.id); if (!c) continue;
      let st = synced.get(a.id); if (!st) { st = { sw: a.swingCount || 0, mouth: 0 }; synced.set(a.id, st); }
      c.root.visible = a.present;
      if (!a.present) continue;
      c.root.position.set(a.x, a.y, a.z); c.root.rotation.y = a.yaw;
      setOutfit(c, a.outfit); setHold(c, a.hold.r, a.hold.l);
      let anim = a.anim;
      if (a.swim) anim = 'swim';
      else if (a.moving) anim = a.inWater ? 'swim' : a.run ? 'run' : 'walk';
      if (a.bubble && (anim === 'idle')) anim = 'talk';
      animateCharacter(c, dt, anim, a.speedNow || 1.6);
      // ifade
      let base = 'open';
      const talking = !!a.bubble;
      if (a.happyUntil && a.happyUntil > sim.sec) base = 'happy';
      else if (talking) { st.mouth += dt; base = Math.floor(st.mouth * 6) % 2 ? 'talk' : 'open'; }
      else if (a.needs.tired > 82 || anim === 'sleepy') base = 'sleepy';
      else if (a.needs.bored > 78 && !a.working) base = 'bored';
      else if (anim === 'cheer' || anim === 'tennis' || anim === 'pingpong' || anim === 'swim' || anim === 'lounge') base = 'happy';
      currentFaceTexture(c, base);
      while (a.emotes.length) { const e = a.emotes.shift(); showEmoji(c, e.ch, e.dur); }
      if ((a.swingCount || 0) !== st.sw) { st.sw = a.swingCount || 0; swing(c); }
    }
  }

  // ---- turnuva: olaylar ve skor tabelası ----
  function drainTour(dt) {
    while (sim.tourEvents && sim.tourEvents.length) {
      const e = sim.tourEvents.shift();
      if (e.type === 'setup') stage.setup(e.a, e.b, e.pa, e.pb);
      else if (e.type === 'hide') stage.hide();
      else { stage.event(e); if (e.type === 'hit') ui.damage(e.side, e.dmg, e.crit); }
    }
    stage.update(dt);
  }
  let sbT = 0; const sb = scene.ctx.scoreboard;
  const SP = { zapluk: ['#7fdcff', '⚡ Zapluk'], magmaka: ['#ff9a4d', '🔥 Magmaka'] };
  function drawScoreboard(dt) {
    sbT -= dt; if (sbT > 0 || !sb) return; sbT = 0.12;
    const c = sb.c2, W = sb.cv.width, H = sb.cv.height; const pub = sim.tournament ? sim.tourPub() : null;
    const g = c.createLinearGradient(0, 0, 0, H); g.addColorStop(0, '#1b2040'); g.addColorStop(1, '#2d2a5a'); c.fillStyle = g; c.fillRect(0, 0, W, H);
    c.textAlign = 'center'; c.textBaseline = 'middle';
    if (!pub || !pub.mac) {
      c.fillStyle = '#ffd166'; c.font = 'bold 76px "Segoe UI",sans-serif'; c.fillText('⚔️ YARATIK ARENASI', W / 2, 110);
      c.fillStyle = '#cfd6ff'; c.font = '44px "Segoe UI",sans-serif';
      c.fillText(pub ? (pub.state === 'ceremony' && pub.champion ? `👑 Şampiyon: ${pub.champion}` : 'Turnuva hazırlanıyor…') : 'Turnuva her gün öğleden sonra!', W / 2, 205);
      c.fillStyle = '#7fdcff'; c.fillText('⚡ Zapluk  vs  Magmaka 🔥', W / 2, 270);
    } else {
      const m = pub.mac; c.fillStyle = '#ffd166'; c.font = 'bold 50px "Segoe UI",sans-serif'; c.fillText(`🏆 ${m.tur}`, W / 2, 44);
      for (const [side, x] of [['a', 250], ['b', W - 250]]) {
        const p = m[side]; const [col, nm] = SP[p.species];
        c.fillStyle = '#fff'; c.font = 'bold 54px "Segoe UI",sans-serif'; c.fillText(p.ad, x, 118);
        c.fillStyle = col; c.font = '38px "Segoe UI",sans-serif'; c.fillText(nm, x, 168);
        c.fillStyle = 'rgba(255,255,255,0.16)'; c.fillRect(x - 200, 205, 400, 36);
        c.fillStyle = p.hp > 50 ? '#52e07a' : p.hp > 25 ? '#ffd24a' : '#ff5c5c'; c.fillRect(x - 200, 205, 4 * p.hp, 36);
        c.fillStyle = '#fff'; c.font = 'bold 30px "Segoe UI",sans-serif'; c.fillText(`${Math.round(p.hp)} HP`, x, 224);
      }
      c.fillStyle = '#ff7a45'; c.font = 'bold 80px "Segoe UI",sans-serif'; c.fillText('VS', W / 2, 150);
      c.fillStyle = '#cfd6ff'; c.font = '38px "Segoe UI",sans-serif'; c.fillText(m.son || '', W / 2, 290);
    }
    sb.tex.needsUpdate = true;
  }

  // ---- ana döngü ----
  let last = performance.now(); let frames = 0, fpsT = 0;
  function frame(now) {
    const dt = Math.min(0.1, (now - last) / 1000); last = now;
    if (!RECORD) { sim.step(dt); }
    syncAgents(dt); drainTour(dt); drawScoreboard(dt);
    scene.update(dt, sim.hour, sim.list());
    const sel = ui.state.selected ? sim.agents.get(ui.state.selected) : null;
    sfx.listener = sel?.present ? { x: sel.x, z: sel.z } : { x: scene.controls.target.x, z: scene.controls.target.z };
    sfx.ambient(dt, sim.hour > 6 && sim.hour < 19);
    ui.update(dt);
    scene.render();
    frames++; fpsT += dt; if (fpsT > 1) { window.__fps = Math.round(frames / fpsT); frames = 0; fpsT = 0; }
    requestAnimationFrame(frame);
  }
  requestAnimationFrame(frame);

  // ---- kayıt modu (sabit adımlı, kare kare) ----
  window.__ajan = {
    sim, scene, ui, model, stage, live,
    adim(dt) { sim.step(dt); syncAgents(dt); drainTour(dt); drawScoreboard(dt); scene.update(dt, sim.hour, sim.list()); ui.update(dt); scene.render(); },
    ilerle(sn, dt = 1 / 30) { const n = Math.round(sn / dt); for (let i = 0; i < n; i++) { sim.step(dt); syncAgents(dt); drainTour(dt); scene.update(dt, sim.hour, sim.list()); } drawScoreboard(1); ui.update(0.3); scene.render(); },
  };
  if (RECORD) document.getElementById('app').classList.add('uiHidden');
  document.getElementById('loading')?.remove();
  if (!RECORD) ui.toast('👋 Ajan Şehri açıldı — bir karaktere tıkla, kameraya fareyle hükmet!', 'proje');
}

boot().catch((e) => { console.error(e); const l = document.getElementById('loading'); if (l) l.textContent = 'Hata: ' + e.message; });
