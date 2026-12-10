// Foto profil karakter: wajah rekaan dari AI, disimpan di data/foto
import fs from 'node:fs';
import path from 'node:path';
import crypto from 'node:crypto';
import { umur } from './age.js';

export function hash(key) { let h = 2166136261; for (const ch of String(key)) { h ^= ch.codePointAt(0); h = Math.imul(h, 16777619); } h ^= h >>> 15; h = Math.imul(h, 2246822507); h ^= h >>> 13; return (h >>> 0) / 4294967296; }

// [pola peran, pakaian, latar]
const OUTFIT = [
  [/Bayi/, 'soft baby clothes', 'a cozy village home'], [/Siswa SD/, 'neat white and red Indonesian elementary school uniform', 'a school yard'], [/Siswa SMA/, 'neat white and grey Indonesian high school uniform', 'a school corridor'], [/Siswa|Anak/, 'a plain clean t-shirt', 'a village street'],
  [/Mantan|Pensiun/, 'a simple batik shirt', 'a wooden house porch'], [/Kepala Desa|kecamatan|Staf balai|Penyuluh/, 'khaki Indonesian civil servant uniform', 'a village office'], [/Kepala sekolah|Guru olahraga|Guru senam|Pelatih/, 'a sporty polo shirt', 'a school field'], [/Guru ngaji/, 'a white koko shirt and black peci cap', 'a mosque veranda'], [/Guru|Dosen/, 'a neat batik teacher outfit', 'a classroom'],
  [/Dokter/, 'a white doctor coat', 'a small clinic'], [/Perawat|Bidan|Apoteker/, 'a clean medical uniform', 'a small clinic'], [/Polisi/, 'a plain dark work jacket', 'a village office'], [/Pendeta/, 'a modest formal blouse', 'a church garden'],
  [/Petani|Buruh kebun|Peternak/, 'worn farmer clothes', 'a green coffee plantation'], [/Nelayan|kapal|Syahbandar|ikan/, 'a faded work shirt', 'a fishing harbor'], [/Pemandu selam|Penyelam|pantai/, 'a casual beach shirt', 'a tropical beach'], [/bengkel|Montir|las|kayu/i, 'a mechanic work shirt with light stains', 'a motorcycle workshop'],
  [/DJ|diskotik|orkes|Penyanyi/, 'a stylish dark jacket', 'a small music venue with warm lights'], [/Selebgram/, 'a trendy pastel outfit', 'a bright seaside cafe'], [/rias/, 'an elegant blouse with neat makeup', 'a bridal makeup studio'], [/Barista|warkop/i, 'an apron over a casual shirt', 'an Indonesian coffee stall'],
  [/Akuntan|Kasir|Resepsionis|penginapan/, 'smart office clothes', 'a tidy front desk'], [/Mahasisw/, 'casual campus clothes with a backpack', 'a leafy campus'], [/Penjual|Pemilik|Juragan|kios|jamu|Penjahit|cukur|pulsa/, 'everyday trader clothes', 'a busy traditional market'], [/Sopir|Kurir/, 'a light jacket', 'a roadside'], [/Preman/, 'a worn leather jacket', 'a market alley'],
];
const MOOD = [
  [/senyum|menular|ekspresif|cerewet/, 'a warm wide smile, expressive eyes'], [/tajam|galak|curiga/, 'a sharp guarded gaze, no smile'], [/capek/, 'a tired but kind smile'], [/pemalu|menunduk|canggung/, 'a shy small smile, slightly lowered gaze'], [/pikiran/, 'a thoughtful distant look'], [/tenang|berwibawa/, 'a calm dignified expression'], [/rapi/, 'a confident composed smile, well groomed'], [/santai|ceplas/, 'a relaxed playful grin'],
];
const one = (list, key) => list[Math.floor(hash(key) * list.length)];

// Hanya ciri umum yang dikirim, tanpa nama atau data pengguna
export function portrait(p, now = Date.now()) {
  const age = umur(p.birth, now) ?? 26, man = p.gender === 'L', k = (x) => `${p.id}${p.name}${x}`, t = p.traits ?? {}, about = `${p.role ?? ''} ${p.look ?? ''}`;
  // model gratis lebih patuh pada sebutan tahap umur daripada angka saja
  const her = man ? 'his' : 'her', sex = age > 18 ? (man ? 'man' : 'woman') : man ? 'boy' : 'girl';
  const who = age < 2 ? `baby ${sex}` : age < 13 ? `cheerful ${age} year old schoolchild, a ${sex}` : age <= 18 ? `${age} year old high school ${sex}` : age < 30 ? `adult ${sex} in ${her} late twenties` : age < 40 ? `mature ${sex} in ${her} late thirties, ${age} years old` : age < 62 ? `middle-aged ${sex}, ${age} years old, ${man ? 'rugged weathered face, receding hairline, ' : ''}${age > 52 ? 'some grey hair, ' : ''}visible crow's feet and smile lines` : `elderly ${sex}, ${age} years old, grandparent, deep wrinkles, age spots`;
  const [, wear, place] = OUTFIT.find(([re]) => re.test(p.role ?? '')) ?? [0, age > 18 ? one(['a casual shirt', 'a batik shirt', 'a plain polo shirt'], k('b')) : 'a plain clean t-shirt', one(['a village street', 'a tropical garden', 'a wooden house porch'], k('l'))];
  const mood = (MOOD.find(([re]) => re.test(p.look ?? '')) ?? [0, age < 13 ? 'a cheerful natural smile' : /marah/i.test(p.temper ?? '') || (t.ramah ?? 50) < 30 ? 'a firm serious expression' : (t.supel ?? 50) > 65 ? 'a warm open smile' : (t.cemas ?? 50) > 70 ? 'a slightly anxious gentle look' : 'a soft natural smile'])[1];
  const veil = !man && age > 5 && (/hijab|jilbab|kerudung/i.test(about) || (p.faith === 'masjid' && !/diskotik|orkes|DJ/.test(p.role ?? '') && hash(k('h')) < 0.55));
  const hair = age < 2 ? 'thin baby hair' : veil ? `a neatly worn ${one(['cream', 'navy', 'dusty pink', 'olive', 'grey'], k('w'))} hijab` : man ? (age > 58 ? 'short grey hair' : one(['short black hair', 'wavy black hair', 'neat side-parted black hair', 'messy black hair', 'buzz cut'], k('r'))) : age > 58 ? 'grey hair in a bun' : one(['long straight black hair', 'shoulder-length wavy dark hair', 'black hair in a ponytail', 'short bob dark hair'], k('r'));
  const extra = [`${one(['light brown', 'tan', 'medium brown', 'deep tan'], k('s'))} skin`, `${one(['round', 'oval', 'square', 'heart-shaped', 'slim'], k('f'))} face`, man && age > 24 && hash(k('j')) < 0.4 ? one(['a light stubble', 'a thin mustache', 'a short beard'], k('m')) : '', age > 12 && hash(k('g')) < (age > 50 ? 0.4 : 0.15) ? 'glasses' : ''].filter(Boolean).join(', ');
  return `Close-up photo portrait of a fictional Indonesian ${who}. ${mood[0].toUpperCase()}${mood.slice(1)}, ${extra}, ${hair}, modestly dressed in ${wear}. Face centered and in sharp focus, both eyes clear, looking at camera. Blurred background of ${place}. Documentary photography, natural daylight, real skin pores, unretouched, photorealistic. The subject is a ${age < 2 ? 'baby' : `${Math.max(age, age > 18 ? 26 : 0)} year old`} ${age > 18 && man ? 'masculine ' : ''}${sex}.`;
}

// foto unggahan pengguna: data URL JPEG/PNG/WEBP, paling besar sekitar 6 MB
export function fromDataUrl(s) {
  const m = /^data:image\/(jpeg|png|webp);base64,([A-Za-z0-9+/=]+)$/.exec(typeof s === 'string' ? s : '');
  const b = m && m[2].length < 8e6 ? Buffer.from(m[2], 'base64') : null;
  if (!b || !isImage(b)) throw Object.assign(new Error('Foto tidak bisa dipakai. Coba foto lain.'), { status: 400 });
  return b;
}

const isImage = (b) => b.length > 4000 && ((b[0] === 0xff && b[1] === 0xd8) || (b[0] === 0x89 && b[1] === 0x50) || b.subarray(8, 12).toString() === 'WEBP');

// Pembuat gambar gratis: Pollinations tanpa kunci, atau Cloudflare kalau diisi di .env
export function createPainter(env = process.env, get = fetch) {
  const acc = env.CLOUDFLARE_ACCOUNT_ID?.trim(), token = env.CLOUDFLARE_API_TOKEN?.trim(), signal = () => AbortSignal.timeout(120000);
  const fail = (status) => { throw Object.assign(new Error(`status ${status}`), { status }); };
  return async (prompt, seed) => {
    if (acc && token) {
      const r = await get(`https://api.cloudflare.com/client/v4/accounts/${encodeURIComponent(acc)}/ai/run/@cf/black-forest-labs/flux-1-schnell`, { method: 'POST', headers: { authorization: `Bearer ${token}`, 'content-type': 'application/json' }, body: JSON.stringify({ prompt, seed, steps: 6 }), signal: signal() });
      if (!r.ok) fail(r.status);
      return Buffer.from((await r.json())?.result?.image ?? '', 'base64');
    }
    const r = await get(`https://image.pollinations.ai/prompt/${encodeURIComponent(prompt)}?width=768&height=768&seed=${seed}&model=flux&private=true&safe=true`, { signal: signal() });
    if (!r.ok) {
      // layanan gratis membatasi satu foto per 45 detik dan memberi tahu kapan boleh mencoba lagi
      const retry = +/retry after (\d+)s/i.exec(await r.text?.().catch(() => '') ?? '')?.[1];
      throw Object.assign(new Error(`status ${r.status}`), { status: r.status, ...(retry && { retry: Math.min(600, retry) }) });
    }
    return Buffer.from(await r.arrayBuffer());
  };
}

// people() -> karakter urut dari yang paling penting; gap = jeda antar foto
export function createPhotos(dir, { people, paint, gap = 47000, wait = (ms) => new Promise((r) => { setTimeout(r, ms).unref?.(); }) }) {
  const safe = (id) => /^[\w-]{1,80}$/.test(id), file = (id) => path.join(dir, `${id}.jpg`), extra = path.join(dir, 'foto.json');
  let info = {}; try { info = JSON.parse(fs.readFileSync(extra, 'utf8')); } catch { /* belum ada */ }
  let error = '', running = false, off = false, first = [];
  const miss = {}; // yang sering gagal menunggu di belakang
  const age = (id) => { try { return Math.round(fs.statSync(file(id)).mtimeMs); } catch { return 0; } };
  const save = () => { fs.mkdirSync(dir, { recursive: true }); fs.writeFileSync(`${extra}.tmp`, JSON.stringify(info)); fs.renameSync(`${extra}.tmp`, extra); };
  const todo = () => { const list = people(), urgent = first.map((id) => list.find((p) => p.id === id)).filter(Boolean); return [...urgent, ...list.filter((p) => !first.includes(p.id) && !age(p.id)).sort((a, b) => (miss[a.id] ?? 0) - (miss[b.id] ?? 0))]; };
  async function one(p) {
    const n = info[p.id]?.n ?? 0, img = await paint(portrait(p), 1 + Math.floor(hash(`${p.id}${p.name}foto${n}`) * 2e6));
    if (!isImage(img)) throw new Error('bukan gambar');
    if (info[p.id]?.own) return; // pengguna sudah mengunggah foto sendiri selagi foto AI dibuat
    // layanan yang sedang dibatasi kadang mengirim gambar pengganti yang sama untuk semua orang
    const sum = crypto.createHash('sha1').update(img).digest('hex');
    if (Object.entries(info).some(([id, x]) => id !== p.id && x.sum === sum)) throw Object.assign(new Error('gambar pengganti'), { status: 429 });
    fs.mkdirSync(dir, { recursive: true }); fs.writeFileSync(`${file(p.id)}.tmp`, img); fs.renameSync(`${file(p.id)}.tmp`, file(p.id));
    info[p.id] = { n, sum }; save();
  }
  async function run() {
    if (running) return;
    running = true;
    let bad = 0;
    for (let p; !off && (p = todo()[0]);) {
      try { await one(p); first = first.filter((id) => id !== p.id); error = ''; bad = 0; await wait(gap); }
      catch (e) {
        if (e.retry) { await wait((e.retry + 2) * 1000); continue; }
        bad++; miss[p.id] = (miss[p.id] ?? 0) + 1; first = first.filter((id) => id !== p.id); console.error('Foto gagal:', e.message);
        error = [401, 402, 403].includes(e.status) ? 'Layanan foto gratis menolak permintaan. Dicoba lagi nanti.' : e.status === 429 ? 'Layanan foto sedang ramai. Dicoba lagi sebentar.' : 'Foto belum bisa dibuat. Cek internet, nanti dicoba lagi.';
        await wait([401, 402, 403].includes(e.status) ? 30 * 60000 : Math.min(10, bad) * 60000);
      }
    }
    running = false;
  }
  return {
    run, stop: () => { off = true; },
    file: (id) => (safe(id) && age(id) ? file(id) : ''),
    status: () => { const list = people(); return { photos: Object.fromEntries(list.map((p) => [p.id, age(p.id)]).filter(([, v]) => v)), own: list.filter((p) => info[p.id]?.own && age(p.id)).map((p) => p.id), total: list.length, error, running }; },
    // foto pilihan pengguna; tidak ditimpa foto buatan AI kecuali pengguna meminta buat ulang
    put(id, img) {
      if (!safe(id)) return;
      fs.mkdirSync(dir, { recursive: true }); fs.writeFileSync(`${file(id)}.tmp`, img); fs.renameSync(`${file(id)}.tmp`, file(id));
      info[id] = { n: info[id]?.n ?? 0, own: true }; first = first.filter((x) => x !== id); save();
    },
    // kembali ke foto buatan AI
    reset(id) { if (!safe(id) || !info[id]?.own) return; fs.rmSync(file(id), { force: true }); info[id] = { n: info[id].n ?? 0 }; save(); first = [id, ...first.filter((x) => x !== id)]; run(); },
    again(id) { if (!safe(id) || !people().some((p) => p.id === id)) return false; if (age(id) || info[id]?.own) { info[id] = { sum: info[id]?.sum, n: (info[id]?.n ?? 0) + 1 }; save(); } first = [id, ...first.filter((x) => x !== id)]; run(); return true; },
    remove(id) { if (!safe(id)) return; fs.rmSync(file(id), { force: true }); delete info[id]; save(); },
  };
}
