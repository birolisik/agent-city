// Sohbet paneli: kullanıcı CEO'ya (veya asistana / seçili kişiye) yazar; kural tabanlı anlama + istenirse LLM.
import { animate } from 'motion';

const norm = (s) => s.toLocaleLowerCase('tr-TR').replace(/[.,!?;:]/g, ' ').replace(/\s+/g, ' ').trim();
const has = (t, ...ws) => ws.some((w) => t.includes(w));

export function createChat({ sim, scene, ui, voices, llmOn }) {
  const root = document.getElementById('chat');
  root.innerHTML = `<div class="chHead"><span>💬 Sohbet</span><select id="chTo"></select><button id="chMin" title="Küçült">▾</button></div>
    <div id="chLog"></div>
    <form id="chForm"><input id="chIn" autocomplete="off" placeholder="CEO'ya yaz… (ör. ${sim.live ? '' : 'yeni proje başlat, '}durum ne, herkes molaya)"><button class="primary">Gönder</button></form>`;
  const log = root.querySelector('#chLog'), input = root.querySelector('#chIn'), to = root.querySelector('#chTo');
  let open = true;
  root.querySelector('#chMin').onclick = () => { open = !open; root.classList.toggle('min', !open); root.querySelector('#chMin').textContent = open ? '▾' : '▴'; };

  function fillTo() {
    const sel = ui.state.selected; const cur = to.value || 'ceo';
    const opts = [['ceo', `👔 ${sim.ceo?.name || 'CEO'}`], ['asistan', `📋 ${sim.assistant?.name || 'Asistan'}`]];
    if (sel && sel !== 'ceo' && sel !== 'asistan') opts.push([sel, `🙂 ${sim.agents.get(sel).name}`]);
    const sig = opts.map((o) => o[0]).join(); if (to.dataset.sig === sig) return; to.dataset.sig = sig;
    to.innerHTML = opts.map(([v, n]) => `<option value="${v}">${n}</option>`).join(''); to.value = opts.some((o) => o[0] === cur) ? cur : 'ceo';
  }
  setInterval(fillTo, 500); fillTo();

  function add(who, text, mine = false) {
    const row = document.createElement('div'); row.className = 'chMsg' + (mine ? ' me' : '');
    row.innerHTML = `<b>${who}</b><span></span>`; row.lastChild.textContent = text; log.appendChild(row); log.scrollTop = log.scrollHeight;
    animate(row, { opacity: [0, 1], y: [8, 0] }, { duration: 0.25 });
    while (log.children.length > 40) log.firstChild.remove();
  }
  function reply(a, text) {
    add(a.name, text);
    if (a.present) { a.bubble = { text, until: sim.sec + Math.min(7, 2 + text.length * 0.06) }; voices?.speak(a, text, { selected: true, near: true }); }
    sim.emit('mesaj', `💬 ${a.name}: ${text}`, a.id);
  }

  const proj = () => sim.projects.filter((p) => p.state === 'aktif' || p.state === 'rapor');
  function statusText() {
    const ps = proj(); const pres = sim.present(); const onBreak = pres.filter((a) => a.busy === 2).length;
    const p = ps.length ? ps.map((p) => `${p.ad} %${Math.round(sim.progressOf(p) * 100)}`).join(', ') : 'aktif proje yok';
    return `Durum şöyle: ${p}. Ofiste ${pres.length} kişi var, ${onBreak} kişi molada.${sim.tournament ? ' Arenada da turnuva sürüyor.' : ''}`;
  }

  // mesajda adı geçen projeyi bul (ör. "mobil" → "Yeni mobil uygulama")
  const STOP = new Set(['yeni', 'proje', 'projesi', 'projeyi']);
  function findProject(t) {
    const words = t.split(' ').filter((w) => w.length >= 4);
    const tpls = [...sim.projectTpls.projeler, ...sim.projectTpls.acil];
    for (const tp of tpls) {
      const keys = norm(tp.ad).split(' ').filter((w) => w.length >= 4 && !STOP.has(w));
      if (keys.some((k) => words.some((w) => w.slice(0, 5) === k.slice(0, 5)))) {
        const inst = [...sim.projects].reverse().find((p) => p.ad === tp.ad);
        return { ad: tp.ad, p: inst || null };
      }
    }
    return null;
  }
  function projectReport(f) {
    const p = f.p;
    if (!p) return `${f.ad} projesine henüz başlamadık efendim. İsterseniz hemen başlatalım.`;
    if (p.state === 'tamamlandi') return `${f.ad} projesi bitti efendim! Bütün görevler teslim edildi.`;
    if (p.state === 'rapor') return `${f.ad} projesi bitti efendim, raporu size getiriyordum.`;
    const pct = Math.round(sim.progressOf(p) * 100); const left = p.tasks.filter((t) => t.state !== 'bitti');
    return `${f.ad} yüzde ${pct}${pct >= 75 ? ', bitmek üzere' : ''}. Kalan işler: ${left.map((t) => t.baslik).join(', ')}.`;
  }
  const waitVoice = (fn, minMs) => { const t0 = performance.now(); const tick = () => { const now = performance.now(); if (now - t0 >= minMs && (!voices || now >= voices.busyUntil + 250)) fn(); else setTimeout(tick, 200); }; setTimeout(tick, 200); };

  // CEO / asistan / çalışan için kurallar. Dönüş: cevap metni ya da null (anlaşılmadı)
  function rules(a, t) {
    const isCeo = a.role === 'ceo', isAsst = a.role === 'asistan';
    if (sim.live && has(t, 'proje', 'yeni iş', 'iş başlat', 'görev ver', 'acil')) {
      const p = proj()[0]; return p ? projectReport({ ad: p.ad, p }) : 'Şu an iş yok, herkes kaytarıyor. Claude Code\'a bir iş yazarsan hemen dağıtırız!';
    }
    const fp = sim.live ? null : findProject(t);
    if (fp && has(t, 'başlat', 'başla', 'aç')) {
      if (!isCeo && !isAsst) return 'Bunu Alp Bey\'e iletirim.';
      const tpl = [...sim.projectTpls.projeler, ...sim.projectTpls.acil].find((x) => x.ad === fp.ad);
      if (fp.p && fp.p.state === 'aktif') return `${fp.ad} zaten devam ediyor.`;
      sim.startProjectNow(false, { tpl }); return `Tamam, ${fp.ad} projesini başlatıyoruz!`;
    }
    if (fp) {
      const asst = sim.assistant;
      if (isCeo && asst && sim.ceoPool && a.present && asst.present && a.busy < 3) {
        const ctx = { arrived: false, done: false };
        return { text: `Hemen ${asst.name}'e soralım!`, act: () => {
          sim.summon(asst, sim.beh.asstWait(asst, ctx), 2);
          a.cancel(); a.gen = sim.beh.ceoGoAsk(a, ctx); a.waitFn = null;
          const t0 = performance.now();
          const go = () => {
            if (!ctx.arrived && performance.now() - t0 < 45000) { setTimeout(go, 250); return; }
            reply(a, `${asst.name}, ${fp.ad} ne oldu?`);
            waitVoice(() => {
              reply(asst, projectReport(fp));
              const st = fp.p ? fp.p.state : 'yok';
              const tail = st === 'yok' ? 'Peki, öncelik verelim o zaman. Ben havuza dönüyorum!' : st === 'aktif' ? 'Tamam, biraz hızlandıralım. Ben havuza dönüyorum!' : 'Harika! Ekibi tebrik ederim. Ben havuza dönüyorum!';
              waitVoice(() => { reply(a, tail); waitVoice(() => { ctx.done = true; }, 1200); }, 1500);
            }, 1200);
          };
          go();
        } };
      }
      if (isCeo && asst) {
        const gues = !fp.p ? 'ben de emin değilim' : (fp.p.state !== 'aktif' || sim.progressOf(fp.p) > 0.5) ? 'bitmeye yakındı diye biliyorum' : 'en son üzerinde çalışılıyordu';
        return { text: `${asst.name}'e soralım, ${gues}. ${asst.name}, ${fp.ad} ne durumda?`, after: () => {
          const r = projectReport(fp);
          if (!asst.present) { reply(a, `${asst.name} şu an ofiste değil ama sistemde gördüğüm: ${r}`); return; }
          asst.lookAt = { x: a.x, z: a.z }; reply(asst, r);
          if (fp.p && fp.p.state !== 'aktif') waitVoice(() => reply(a, 'Harika! Ekibi tebrik ederim, ellerinize sağlık.'), 1500);
        } };
      }
      if (isAsst) return projectReport(fp);
      return `${fp.ad} için en doğru bilgiyi ${asst?.name || 'asistan'} verir, ama bildiğim kadarıyla: ${projectReport(fp)}`;
    }
    if (has(t, 'merhaba', 'selam', 'günaydın', 'iyi akşam', 'naber')) return isCeo ? 'Merhaba! Şirkette her şey yolunda, ne yapalım?' : 'Merhaba! Buyurun, nasıl yardımcı olabilirim?';
    if (has(t, 'teşekkür', 'sağ ol', 'eyvallah', 'harika', 'süper')) return 'Rica ederim, her zaman!';
    if (has(t, 'acil')) { if (!isCeo && !isAsst) return 'Acil işleri Alp Bey başlatıyor, ona iletirim.'; sim.startProjectNow(true); return isCeo ? `Tamam, acil iş açıyorum! ${sim.assistant?.name || 'Asistan'} hemen ekibe dağıtacak.` : 'Acil işi aldım, ekibe hemen dağıtıyorum!'; }
    if (has(t, 'proje', 'yeni iş', 'iş başlat', 'görev ver')) { if (!isCeo && !isAsst) return 'Proje kararlarını CEO veriyor, ona söylerim.'; sim.startProjectNow(false); return isCeo ? `Güzel fikir! Yeni proje planlıyorum, ${sim.assistant?.name || 'asistan'} brif için yanıma gelsin.` : 'Tamam, Alp Bey\'le konuşup yeni projeyi başlatıyorum.'; }
    if (has(t, 'turnuva', 'arena', 'savaş', 'yaratık', 'pokemon', 'maç yap')) { if (sim.tournament) return 'Turnuva zaten sürüyor, arenaya bak!'; return sim.tour?.start(true) ? 'Haydi, herkes arenaya! Yaratık turnuvası başlıyor! ⚔️' : 'Turnuva için yeterli kişi yok şu an.'; }
    if (has(t, 'mola', 'dinlen', 'eğlen', 'rahatla')) {
      if (isCeo || isAsst || has(t, 'herkes', 'hepsi', 'ekip')) { sim.forceBreakAll(); return 'Herkes molaya! Havuz, kortlar ve arena sizin.'; }
      a.needs.bored = 90; a.nextBreakAt = 0; a.forceBreak = true; if (a.busy <= 1) a.cancel(); return 'Oh, çok iyi gelir. Biraz mola veriyorum!';
    }
    if (has(t, 'havuz', 'yüz')) {
      if (isCeo) { sim.summon(a, sim.beh.ceoPool(a), 2); return 'Ben de tam bunu düşünüyordum, havuza gidiyorum! 🏊'; }
      sim.summon(a, sim.beh.massBreak(a, 'havuz', null), 2); return 'Havuza gidiyorum!';
    }
    if (has(t, 'tenis')) { sim.summon(a, sim.beh.massBreak(a, 'tenis', null), 2); return 'Kim oynamak ister? Korta gidiyorum! 🎾'; }
    if (has(t, 'toplantı', 'retro')) { const p = proj()[0]; if (!p) return 'Şu an toplantı yapacak aktif proje yok.'; sim.beh.startRetro(p); return sim.meeting ? 'Toplantı odasına geçiyoruz!' : 'Şu an herkes müsait değil, biraz sonra toplanalım.'; }
    if (has(t, 'durum', 'ne alemde', 'nasıl gidiyor', 'ilerleme', 'rapor', 'yüzde')) return statusText();
    if (has(t, 'ne yapıyorsun', 'napıyorsun', 'neredesin', 'meşgul')) return a.present ? `Şu an: ${a.activity}.` : 'Şu an ofiste değilim.';
    if (has(t, 'kim', 'ekip', 'çalışan', 'kaç kişi')) { const p = sim.present(); return `Ofiste ${p.length} kişi var: ${p.slice(0, 6).map((x) => x.name).join(', ')}${p.length > 6 ? ' ve diğerleri' : ''}.`; }
    if (has(t, 'nasılsın', 'iyi misin', 'keyfin')) return a.mood === 'iyi' || a.mood === 'mutlu' ? 'Çok iyiyim, teşekkürler!' : a.mood === 'bitkin' ? 'Biraz yorgunum açıkçası, bir mola iyi gelir.' : 'Fena değil, biraz sıkıldım ama idare eder.';
    if (has(t, 'eve git', 'paydos', 'gün bitti')) return 'Mesai bitince herkes eve gidecek, merak etme.';
    return null;
  }

  // ---------- gerçek iş: sohbet → server.js → Claude Code (yalnız setup.mjs ile açıldıysa) ----------
  const WHY = {
    off: 'Sohbetten iş verme kapalı. Açmak için terminalde: node setup.mjs --chat on. İstersen işi Claude Code\'a da yazabilirsin.',
    busy: 'Ekip hâlâ önceki işte. Bitince haber veririm; durdurmak için "dur" yaz.',
    missing: 'Bu bilgisayarda Claude Code komut satırı bulunamadı. Kurduktan sonra tekrar yaz.',
    login: 'Claude Code\'a giriş yapılmamış. Terminalde "claude auth login" yaz, girişten sonra tekrar dene.',
    timeout: 'İş 20 dakikayı geçti, durdurdum.', stopped: 'Tamam, işi durdurdum.', start: 'Claude Code başlatılamadı.',
  };
  const elif = () => sim.assistant;
  let working = false, enabled = false;
  const post = (body) => fetch('api/chat', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body) });
  async function askClaude(text) {
    try {
      const r = await post({ text }); if (r.ok) { enabled = true; return; }
      const j = await r.json().catch(() => ({})); reply(elif(), WHY[j.error] || 'İş başlatılamadı.');
    } catch { reply(elif(), 'Şehrin sunucusu kapalı. start.bat ile yeniden aç.'); }
  }
  function fromClaude(ev) {
    working = ev.state === 'start'; const e = elif();
    if (ev.state === 'start') { reply(e, 'Aldım, hemen bakıyorum!'); return; }
    if (ev.state === 'error') { reply(e, WHY[ev.reason] || 'İş tamamlanamadı. Aynı işi Claude Code\'da deneyebilirsin.'); return; }
    add(e.name, ev.text); // cevap yalnız yazılı: tarayıcının çevrimiçi sesine gitmez
    if (e.present) e.bubble = { text: 'Cevabım sohbette 💬', until: sim.sec + 5 };
  }

  async function send(text) {
    const id = to.value; const a = sim.agents.get(id); if (!a || !text.trim()) return;
    add('Sen', text, true);
    if (!a.present && !(a.role === 'ceo' || a.role === 'asistan')) { add('Sistem', `${a.name} şu an ofiste değil.`); return; }
    const t = norm(text);
    if (sim.live && (a.role === 'ceo' || a.role === 'asistan')) {
      if (working && ['dur', 'durdur', 'iptal'].includes(t)) { post({ stop: true }).catch(() => {}); return; }
      const play = t.split(' ').length <= 3 && !(enabled && has(t, 'yap', 'yaz', 'hazırla', 'tasarla', 'oluştur', 'proje', 'acil', 'iş')) && rules(a, t); // kısa şehir komutları şehirde kalır
      if (!play) { askClaude(text.trim()); return; }
      setTimeout(() => reply(a, play), 500); return;
    }
    const r = rules(a, t);
    if (r && typeof r === 'object') { setTimeout(() => { reply(a, r.text); if (r.act) r.act(); if (r.after) waitVoice(r.after, 2500); }, 500); return; }
    if (r) { setTimeout(() => reply(a, r), 500); return; }
    if (llmOn) {
      try {
        const ctx = statusText();
        const res = await fetch('api/llm', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ istem: `Sen ${a.name}, ${a.title}. Ofis durumu: ${ctx}. Biri sana şunu yazdı: "${text}". Karakterine uygun, samimi, kısa bir Türkçe cevap ver.` }) });
        const j = await res.json(); if (j.metin) { reply(a, j.metin.slice(0, 200)); return; }
      } catch { /* şablona düş */ }
    }
    if (sim.live) { reply(a, 'İş vermek için yukarıdan Elif\'i ya da Alp Bey\'i seç.'); return; }
    reply(a, a.role === 'ceo' ? 'Not aldım. Şunları hemen yapabilirim: yeni proje, acil iş, durum, toplantı, herkes molaya, turnuva, havuz.' : 'Anladım, not aldım! İstersen "durum", "mola", "tenis" gibi şeyler söyleyebilirsin.');
  }
  root.querySelector('#chForm').addEventListener('submit', (e) => { e.preventDefault(); const v = input.value; input.value = ''; send(v); });
  input.addEventListener('keydown', (e) => e.stopPropagation());
  add('Sistem', `CEO ${sim.ceo?.name || ''} ile buradan konuşabilirsin. Örnek: ${sim.live ? '' : '"yeni proje başlat", '}"durum ne?", "herkes molaya", "turnuva yapalım".${sim.live ? ' İş vermek için ne istediğini yaz.' : ''}`);
  if (sim.live) fetch('api/chat').then((r) => r.json()).then((s) => { working = !!s.busy; enabled = !!s.on; if (!s.on) add('Sistem', WHY.off); }).catch(() => {});
  return { send, fromClaude };
}
