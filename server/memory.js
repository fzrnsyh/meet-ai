// Ingatan: satu file per panggilan di data/panggilan. Karakter hanya ingat panggilan yang ia ikuti.
import fs from 'node:fs';
import path from 'node:path';
import { randomUUID } from 'node:crypto';

const BUDGET = 12000; // huruf ingatan yang dibawa ke panggilan baru
const UMUM = new Set('yang dan atau ini itu untuk dengan dari pada tadi kemarin waktu soal tentang apa kita kami kamu aku saya pernah bilang obrolan ngobrol bahas dulu'.split(' '));
export const tanggal = (t) => new Date(t).toLocaleString('id-ID', { dateStyle: 'full', timeStyle: 'short' });
// [dari, sampai] = bagian percakapan yang didengar karakter; tanpa catatan berarti semuanya
const isFull = (m, c) => !m.ranges || m.ranges.some(([a, b]) => a === 0 && (b === null || b >= c.lines.length));
const heard = (m, c) => (isFull(m, c) ? c.lines : c.lines.filter((_, i) => m.ranges.some(([a, b]) => i >= a && (b === null || i < b))));
const spoke = (lines) => lines.some((l) => l.who === 'Pengguna');
const day = (t) => new Date(t).setHours(12, 0, 0, 0);
export function kapan(t, now = Date.now()) {
  const d = Math.round((day(now) - day(t)) / 86400000);
  return d <= 0 ? 'hari ini, sebut "tadi"' : d === 1 ? 'kemarin' : d < 7 ? `${d} hari lalu` : d < 14 ? 'seminggu lalu' : d < 60 ? `${Math.floor(d / 7)} minggu lalu` : `${Math.floor(d / 30)} bulan lalu`;
}
// Notulen rapat dari analisis: keputusan, tugas, dan yang masih terbuka
const points = (v) => (Array.isArray(v) ? v : []).map((x) => (x && typeof x === 'object' ? Object.values(x).join(': ') : String(x ?? '')).replace(/\s+/g, ' ').trim().slice(0, 240)).filter(Boolean).slice(0, 15);
export function cleanNotes(n) {
  const out = { keputusan: points(n?.keputusan), tugas: points(n?.tugas), terbuka: points(n?.terbuka) };
  return Object.values(out).some((x) => x.length) ? out : null;
}
const transcript = (c) => c.lines.map((l) => `${l.who}: ${l.text}`).join('\n');

export function createMemory(dir, { analyze, apply, after } = {}) {
  const file = (id) => path.join(dir, `${id}.json`);
  const valid = (id) => /^[\w-]{1,80}$/.test(id ?? '');
  const active = new Set();
  let busy = Promise.resolve();
  const write = (c) => { fs.mkdirSync(dir, { recursive: true }); fs.writeFileSync(`${file(c.id)}.tmp`, JSON.stringify(c, null, 2)); fs.renameSync(`${file(c.id)}.tmp`, file(c.id)); };
  function load(id) {
    try {
      const c = JSON.parse(fs.readFileSync(file(id), 'utf8'));
      return c.id === id && Array.isArray(c.lines) && Array.isArray(c.members) && c.start ? c : null;
    } catch { return null; }
  }
  const all = () => (fs.existsSync(dir) ? fs.readdirSync(dir) : []).filter((f) => f.endsWith('.json')).map((f) => load(f.slice(0, -5))).filter((c) => c && !active.has(c.id)).sort((a, b) => b.start - a.start);
  // Panggilan dari sudut pandang satu karakter
  const list = (charId) => all().flatMap((c) => {
    const m = c.members.find((x) => x.id === charId);
    if (!m) return [];
    const lines = heard(m, c);
    return spoke(lines) ? [{ ...c, lines, summary: isFull(m, c) ? c.summary : m.summary }] : [];
  });

  function forget(callId, charId) {
    const c = valid(callId) ? load(callId) : null;
    if (!c || active.has(callId)) return;
    c.members = c.members.filter((m) => m.id !== charId);
    if (c.members.length) write(c); else fs.rmSync(file(callId), { force: true });
  }
  // Memproses panggilan yang belum dicerna: satu permintaan AI untuk semua karakter yang mendengar hal yang sama
  function tidy() {
    if (analyze) busy = busy.then(async () => {
      const jobs = all().reverse().flatMap((c) => {
        const groups = new Map();
        for (const m of c.members) {
          const lines = heard(m, c), full = isFull(m, c);
          if (!spoke(lines) || (m.felt && (full ? c.summary : m.summary))) continue;
          const key = full ? 'semua' : JSON.stringify(m.ranges);
          groups.set(key, { c, full, lines, ids: [...(groups.get(key)?.ids ?? []), m.id] });
        }
        return [...groups.values()];
      });
      for (const { c, full, lines, ids } of jobs.slice(-6)) {
        try {
          const said = lines.filter((l) => l.who === 'Pengguna').map((l) => l.text).join(' ');
          // obrolan sangat singkat tidak perlu menghabiskan kuota
          const tiny = said.split(/\s+/).length < 4;
          const d = tiny ? { summary: `Obrolan singkat. ${transcript({ lines }).slice(0, 300)}`, people: {} } : await analyze(ids, `Panggilan ${tanggal(c.start)}\n\n${transcript({ lines }).slice(-40000)}`, c.start, { meeting: c.meeting === true });
          const fresh = load(c.id); // mungkin sudah dihapus pengguna
          if (!fresh) continue;
          const text = String(d?.summary ?? '').trim().slice(0, 2500) || `(cuplikan akhir) ${transcript({ lines }).slice(-1500)}`;
          const changed = fresh.members.filter((m) => ids.includes(m.id));
          if (full) fresh.summary ??= text;
          if (fresh.meeting && !fresh.notes) { const notes = cleanNotes(d?.notes); if (notes) fresh.notes = notes; }
          const todo = changed.filter((m) => !m.felt);
          for (const m of changed) { if (!full) m.summary ??= text; m.felt = true; }
          write(fresh);
          if (todo.length) after?.(d);
          for (const m of todo) if (d?.people?.[m.id]) apply?.(m.id, d.people[m.id], c.start);
        } catch (e) { console.error('Ingatan belum dicerna:', e.message); return; }
      }
    });
    return busy;
  }

  return {
    list, forget, tidy,
    forgetAll: (charId) => list(charId).forEach((c) => forget(c.id, charId)),
    begin() {
      const id = `${Date.now()}-${randomUUID().slice(0, 8)}`, start = Date.now();
      active.add(id);
      // extra: { meeting: true } kalau panggilan ini pernah jadi rapat
      const save = (members, lines, extra = {}) => { if (lines.some((l) => l.who === 'Pengguna' && l.text.trim())) write({ id, start, ...(extra.meeting && { meeting: true }), members, lines: lines.map((l) => ({ who: l.who, text: l.text.trim() })) }); };
      return { save, finish(members, lines, extra) { try { save(members, lines, extra); } finally { active.delete(id); } return tidy(); } };
    },
    // Teks ingatan untuk dibawa ke panggilan baru, yang terbaru didahulukan
    context(charId) {
      let left = BUDGET;
      const out = [];
      for (const c of list(charId)) {
        const others = c.members.filter((m) => m.id !== charId).map((m) => m.name);
        const body = c.summary || `(cuplikan akhir) ${transcript(c).slice(-2500)}`;
        const t = `## ${tanggal(c.start)} (${kapan(c.start)})${others.length ? `, bersama ${others.join(', ')}` : ''}\n${body}`;
        if (t.length > left) break;
        left -= t.length; out.push(t);
      }
      return out.reverse().join('\n\n');
    },
    // Mencari detail di semua percakapan lama karakter ini
    search(charId, query) {
      const words = [...new Set(String(query ?? '').toLowerCase().match(/[\p{L}\p{N}]{2,}/gu) ?? [])].filter((w) => !UMUM.has(w));
      const hits = [];
      for (const c of list(charId)) c.lines.forEach((l, i) => {
        const t = l.text.toLowerCase(), score = words.filter((w) => t.includes(w)).length;
        if (score) hits.push({ score, start: c.start, text: `[${tanggal(c.start)}, ${kapan(c.start)}] ${c.lines.slice(i, i + 2).map((x) => `${x.who}: ${x.text.slice(0, 400)}`).join(' / ')}` });
      });
      hits.sort((a, b) => b.score - a.score || b.start - a.start);
      return hits.slice(0, 6).map((h) => h.text).join('\n') || 'Tidak ada catatan soal itu. Bilang jujur kamu nggak ingat.';
    },
  };
}
