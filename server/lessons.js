// Jati diri karakter yang dibentuk pengguna lewat obrolan
import fs from 'node:fs';
import path from 'node:path';
import { randomUUID } from 'node:crypto';

export const KINDS = ['pengetahuan', 'sikap', 'gaya bicara', 'peran', 'latar', 'hubungan'];
const LEVEL = ['', 'baru dengar', 'mulai paham', 'paham', 'lancar', 'mahir'];
const line = (v, n) => (typeof v === 'string' ? v.replace(/\s+/g, ' ').trim().slice(0, n) : '');

export function stage(list) {
  const score = list.reduce((a, l) => a + l.level, 0);
  return score === 0 ? 'Masih polos' : score < 10 ? 'Mulai terbentuk' : score < 40 ? 'Berkembang' : score < 120 ? 'Berkarakter' : 'Matang';
}

export function createLessons(file) {
  const read = () => { try { return JSON.parse(fs.readFileSync(file, 'utf8')) ?? {}; } catch { return {}; } };
  const write = (all) => { fs.mkdirSync(path.dirname(file), { recursive: true }); fs.writeFileSync(`${file}.tmp`, JSON.stringify(all, null, 2)); fs.renameSync(`${file}.tmp`, file); };
  const list = (id) => read()[id] ?? [];
  return {
    list,
    role: (id) => list(id).find((l) => l.kind === 'peran')?.topic,
    // items dari AI: pelajaran baru, atau yang lama (pakai id) yang diulang atau diluruskan
    merge(id, items, at = Date.now()) {
      const mine = [...list(id)];
      let n = 0;
      for (const x of (Array.isArray(items) ? items : []).slice(0, 30)) {
        const fact = line(x?.fact, 400), topic = line(x?.topic, 60) || 'Umum', kind = KINDS.includes(x?.kind) ? x.kind : 'pengetahuan';
        if (!fact) continue;
        const i = mine.findIndex((l) => l.id === x.id || l.fact.toLowerCase() === fact.toLowerCase());
        if (i >= 0) mine[i] = { ...mine[i], topic, kind, fact, level: Math.min(5, mine[i].level + 1), at };
        else if (kind === 'peran' && mine.some((l) => l.kind === 'peran')) mine[mine.findIndex((l) => l.kind === 'peran')] = { id: randomUUID().slice(0, 8), topic, kind, fact, level: 1, at }; // peran terbaru menang
        else mine.push({ id: randomUUID().slice(0, 8), topic, kind, fact, level: Math.min(2, Math.max(1, Math.round(+x.level) || 1)), at });
        n++;
      }
      if (n) write({ ...read(), [id]: mine.slice(-300) });
      return n;
    },
    remove(id, lessonId) { const all = read(); if (all[id]) { all[id] = all[id].filter((l) => l.id !== lessonId); write(all); } },
    clear(id) { const all = read(); delete all[id]; write(all); },
    describe(id) {
      let left = 9000;
      const rows = [...list(id)].sort((a, b) => (a.kind === 'pengetahuan') - (b.kind === 'pengetahuan') || b.level - a.level || b.at - a.at).map((l) => `- [${l.kind}${l.kind === 'pengetahuan' ? `; ${LEVEL[l.level]}` : ''}] ${l.topic}: ${l.fact}`).filter((t) => (left -= t.length) > 0);
      return rows.join('\n');
    },
  };
}
