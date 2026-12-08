// Satu panggilan berisi 1-3 karakter. Hanya pemegang giliran yang mendengar mic dan terdengar pengguna.
export const MAX = 3;
const norm = (s) => ` ${s.toLowerCase().replace(/[^\p{L}\p{N}]+/gu, ' ').trim()} `;

// open(karakter, { others, history, onEvent }) -> sesi AI; send(pesan) -> browser
export function createRoom({ open, send, recall = () => '' }) {
  const members = []; // { c, live, seen, generating, staleAt }
  const log = [];     // { who, text }
  const joining = new Set(), ever = new Map(); // ever: semua yang pernah ikut
  let floor = null, heard = '', hops = 0, waiting = null, closed = false;
  let spoken = '', queue = [], timer = null; // ucapan AI giliran ini; antrean saat pengguna bertanya ke semua

  const about = (c) => `${c.name} (${[c.profession, ...c.skills].join(', ')})`;
  const isStale = (m) => m.staleAt && Date.now() - m.staleAt < 5000;
  const tellMembers = () => send({ type: 'members', list: members.map(({ c, live }) => ({ id: c.id, name: c.name, profession: c.profession, rate: c.rate, model: live?.model })) });
  function note(who, text) {
    const last = log.at(-1);
    // kalimat sambungan digabung, kecuali sudah ada yang membacanya sebagian
    if (last?.who === who && !members.some((m) => m !== floor && m.seen === log.length)) last.text += text;
    else log.push({ who, text });
    if (floor) floor.seen = log.length;
  }
  const missed = (m) => log.slice(Math.max(m.seen, log.length - 30)).map((l) => `${l.who}: ${l.text.trim()}`).join('\n');

  function give(m, prompt) {
    if (floor && floor !== m && floor.generating) floor.staleAt = Date.now();
    clearTimeout(timer); spoken = ''; queue = queue.filter((x) => x !== m);
    const context = missed(m);
    floor = m; m.seen = log.length; heard = ''; waiting = null;
    send({ type: 'floor', id: m.c.id });
    m.live?.sendText(`${context ? `[Obrolan yang belum kamu dengar]\n${context}\n\n` : ''}[${prompt}]`);
  }
  // Peserta lain yang namanya disebut, kalau pemegang giliran sendiri tidak disebut
  function addressed(text) {
    const t = norm(text), said = members.filter((m) => t.includes(norm(m.c.name)));
    return said.length === 1 && said[0] !== floor ? said[0] : null;
  }
  // Pengguna bicara ke beberapa orang: "kalian", "berdua", atau menyebut beberapa nama
  function setQueue(text) {
    const t = norm(text), named = members.filter((m) => t.includes(norm(m.c.name)));
    const all = / (kalian|berdua|bertiga|masing masing|(halo|hai) semua(nya)?) /.test(t);
    queue = (named.length > 1 ? named : all ? members : []).filter((m) => m !== floor);
  }
  // Peserta lain yang diajak bicara di akhir ucapan AI, misalnya "Kalau Rina gimana?"
  function invited() {
    const tail = (spoken.match(/[^.!?]+[.!?]*/g) ?? []).slice(-2).join(' ');
    if (!/\?| (coba|silakan|giliran|gimana|menurut|lanjut|dong) /.test(tail.includes('?') ? tail : norm(tail))) return null;
    const t = norm(tail), said = members.filter((m) => m !== floor && t.includes(norm(m.c.name)));
    return said.length === 1 ? said[0] : null;
  }
  // Dipanggil setelah AI selesai bicara: siapa berikutnya?
  function next() {
    if (closed || !floor || floor.generating) return;
    const guest = invited(), asked = guest && (queue.includes(guest) || hops < 2);
    if (asked) { if (!queue.includes(guest)) hops++; return give(guest, `${floor.c.name} baru saja mengajakmu bicara. Tanggapi langsung.`); }
    spoken = '';
    if (queue.length) give(queue[0], 'Pengguna tadi bicara ke kalian semua. Sekarang giliranmu menanggapi.');
  }
  // Kabar untuk peserta lain; tanggapan suaranya dibuang
  function inform(text, except) {
    for (const m of members) if (m !== except && m !== floor) { m.staleAt = Date.now(); m.live?.sendText(`[Info panggilan: ${text} Jangan ditanggapi.]`); }
  }

  function onEvent(m, e) {
    if (closed || !members.includes(m)) return;
    const mine = m === floor;
    switch (e.type) {
      case 'audio':
        if (!mine || isStale(m)) return;
        if (!m.generating) {
          m.generating = true; spoken = ''; clearTimeout(timer);
          if (heard) setQueue(heard);
          const other = addressed(heard);
          if (other) return give(other, 'Pengguna menyebut namamu. Sekarang giliranmu menjawab.');
        }
        return send({ ...e, id: m.c.id });
      case 'ai':
        if (!mine || isStale(m)) return;
        note(m.c.name, e.text); spoken += e.text;
        return send({ ...e, id: m.c.id });
      case 'user':
        if (!mine) return;
        hops = 0; heard += e.text; note('Pengguna', e.text);
        return send(e);
      case 'turnEnd':
      case 'interrupted':
        m.generating = false; m.staleAt = 0;
        // aturan yang ditahan selama ia bicara, dikirim setelah kalimatnya selesai
        if (m.later) { const t = m.later; m.later = ''; m.staleAt = Date.now(); m.live?.sendText(t); }
        if (!mine) return;
        heard = '';
        send(e);
        if (waiting) { const run = waiting; waiting = null; run(); return; }
        // tunggu sebentar, transkrip ucapan AI bisa telat
        clearTimeout(timer);
        if (e.type === 'turnEnd') timer = setTimeout(next, 400);
        return;
      case 'handoff': {
        const to = members.find((x) => x !== m && norm(x.c.name) === norm(String(e.to ?? '')));
        if (!mine || !to || hops >= 2) return m.live?.respond(e, mine ? 'Tidak bisa dialihkan. Jawab sendiri dengan singkat.' : 'Diam saja.');
        hops++;
        m.generating = true;
        give(to, `${m.c.name} mengalihkan giliran kepadamu. Tanggapi langsung.`);
        m.staleAt = Date.now();
        return m.live?.respond(e, 'Sudah dialihkan. Jangan bicara lagi.');
      }
      case 'recall': return m.live?.respond(e, recall(m.c, e.query));
      case 'error':
        if (e.quota && !m.retried) { rejoin(m, e); return; }
        drop(m);
        return members.length ? send({ type: 'notice', message: `${m.c.name} terputus dari panggilan.` }) : send({ type: 'error', message: e.message });
    }
  }

  // Kuota habis di tengah panggilan: sambung lagi dengan model cadangan
  async function rejoin(m, e) {
    m.retried = true; m.generating = false; m.staleAt = 0; m.live = null;
    send({ type: 'notice', message: `Kuota habis, ${m.c.name} pindah ke model cadangan…` });
    try {
      const live = await open(m.c, { others: members.filter((x) => x !== m).map((x) => about(x.c)), cancelled: () => closed, onEvent: (x) => onEvent(m, x) });
      if (closed || !members.includes(m)) return live.close();
      m.live = live;
      setTimeout(() => { m.retried = false; }, 60000).unref?.();
      m.seen = ever.get(m.c.id).ranges.at(-1)[0];
      tellMembers();
      if (m === floor) { send({ type: 'floor', id: m.c.id }); give(m, 'Sambungan sempat putus sebentar. Lanjutkan obrolan secara natural dari titik terakhir, jangan menyapa ulang.'); }
    } catch (err) { if (members.includes(m)) onEvent(m, { ...e, quota: false, message: err.message }); }
  }

  function drop(m) {
    const i = members.indexOf(m);
    if (i < 0) return;
    const mine = ever.get(m.c.id).ranges.at(-1); mine[1] = log.length; // setelah ini ia tidak mendengar lagi
    members.splice(i, 1); queue = queue.filter((x) => x !== m);
    m.live?.close();
    if (floor === m) { floor = members[0] ?? null; heard = ''; waiting = null; if (floor) { floor.staleAt = 0; send({ type: 'floor', id: floor.c.id }); } }
    if (!members.length) return;
    inform(`${m.c.name} keluar dari panggilan.`);
    if (floor) note('Info', `${m.c.name} keluar dari panggilan.`);
    tellMembers();
  }

  return {
    models: () => [...new Set(members.map((m) => m.live?.model).filter(Boolean))],
    record: () => [[...ever.values()], log],
    async add(c) {
      if (closed || joining.has(c.id) || members.some((m) => m.c.id === c.id)) return;
      if (members.length + joining.size >= MAX) return send({ type: 'notice', id: c.id, message: `Paling banyak ${MAX} karakter dalam satu panggilan.` });
      joining.add(c.id);
      const m = { c, live: null, seen: 0, generating: false, staleAt: 0 };
      try {
        m.live = await open(c, { others: members.map((x) => about(x.c)), cancelled: () => closed, onEvent: (e) => onEvent(m, e) });
      } catch (e) {
        if (!members.length) throw e;
        return send({ type: 'notice', id: c.id, message: `${c.name} belum bisa bergabung. (Detail: ${e.message})` });
      } finally { joining.delete(c.id); }
      if (closed) return m.live.close();
      // Yang baru datang tidak tahu obrolan sebelum ia masuk, seperti orang sungguhan
      if (members.length) log.push({ who: 'Info', text: `${c.name} bergabung.` });
      m.seen = log.length;
      const past = ever.get(c.id) ?? { id: c.id, name: c.name, ranges: [] };
      past.ranges.push([m.seen, null]); ever.set(c.id, past);
      members.push(m);
      tellMembers();
      if (members.length === 1) { send({ type: 'ready' }); return give(m, c.opening ?? 'Panggilan baru tersambung. Sapa pengguna dengan singkat. Kalau ada hal dari obrolan lama yang pas, boleh disinggung sedikit.'); }
      // pemegang giliran juga perlu tahu; ia diberi tahu setelah gilirannya pindah
      const news = `${about(c)} bergabung. Pakai alat serahkan jika pertanyaan ditujukan kepadanya atau lebih cocok untuk bidangnya.`;
      const welcome = () => {
        if (!members.includes(m)) return;
        hops = 0;
        give(m, 'Kamu baru bergabung ke panggilan yang sedang berjalan dan belum tahu mereka tadi membahas apa. Masuk seperti orang sungguhan yang baru gabung: satu kalimat pendek yang wajar dan sesuai suasana hatimu. Jangan kalimat sambutan baku dan jangan memperkenalkan diri panjang.');
        inform(news, m);
      };
      if (floor?.generating) waiting = welcome; else welcome();
    },
    remove(id) { const m = members.find((x) => x.c.id === id); if (m && members.length > 1) drop(m); },
    audio(data) { floor?.live?.sendAudio(data); },
    // gambar kamera hanya untuk pemegang giliran, seperti suara (hemat kuota)
    video(data) { floor?.live?.sendVideo?.(data); },
    text(text) {
      if (!floor) return;
      hops = 0; queue = []; heard = text; clearTimeout(timer);
      const other = addressed(text);
      note('Pengguna', text);
      if (other) give(other, 'Pengguna menyebut namamu. Sekarang giliranmu menjawab.'); else floor.live?.sendText(text);
    },
    // kabar adegan dan ajakan mengisi hening, hanya saat tidak ada yang bicara
    info(text) { if (!floor || floor.generating) return false; floor.live?.sendText(`[${text}]`); return true; },
    // mengganti nada; tanggapan suaranya dibuang
    mood(text) { for (const m of members) { m.staleAt = Date.now(); m.live?.sendText(`[Mulai sekarang nada bicaramu ${text}. Jangan ditanggapi, pakai di ucapan berikutnya.]`); } },
    // aturan baru untuk semua (misalnya mode rapat); tanggapan suaranya dibuang, yang sedang bicara tidak dipotong
    rule(text) {
      for (const m of members) {
        if (m.generating) { m.later = `[${text}]`; continue; }
        m.later = ''; m.staleAt = Date.now(); m.live?.sendText(`[${text}]`);
      }
    },
    // pengguna menyela: jangan lanjutkan ke pembicara berikutnya
    stopped() { queue = []; spoken = ''; clearTimeout(timer); },
    close() { closed = true; clearTimeout(timer); members.splice(0).forEach((m) => m.live?.close()); },
  };
}
