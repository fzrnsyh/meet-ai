// Mengingat model yang kuotanya sedang habis supaya langsung pindah ke cadangan
const until = new Map();
export const isQuota = (msg) => /quota|exhausted|rate.?limit|\b429\b/i.test(msg ?? '');
// Kuota harian Google pulih tengah malam waktu Pasifik
export function nextReset(now = Date.now()) {
  const hour = (t) => +new Intl.DateTimeFormat('en-US', { timeZone: 'America/Los_Angeles', hour: 'numeric', hourCycle: 'h23' }).format(t);
  let t = Math.ceil((now + 1) / 3600000) * 3600000;
  while (hour(t) !== 0) t += 3600000;
  return t;
}
// Kuota suara dihitung per menit; hanya galat "per hari" yang menunggu sampai reset harian
export function markEmpty(model, msg, now = Date.now()) { until.set(model, /per.?day|daily/i.test(msg) ? nextReset(now) : now + 65000); }
export const isEmpty = (model, now = Date.now()) => (until.get(model) ?? 0) > now;
export const reset = () => { until.clear(); used.length = 0; };
export function emptyMessage(models, now = Date.now()) {
  const t = Math.min(...models.map((m) => until.get(m) ?? now));
  return t - now < 120000 ? 'Kuota gratis per menit sedang habis. Biasanya pulih dalam satu menit, coba lagi sebentar.' : `Kuota gratis hari ini habis. Biasanya pulih sekitar jam ${new Date(t).toLocaleTimeString('id-ID', { hour: '2-digit', minute: '2-digit' })}.`;
}

// Pemakaian token 60 detik terakhir, untuk memperkirakan sisa kuota
const used = []; // { model, at, tokens }
export const limit = () => Number(process.env.KUOTA_TOKEN_PER_MENIT) || 65000;
export function spend(model, tokens, entry, now = Date.now()) {
  if (entry) { entry.tokens = Math.max(entry.tokens, tokens); entry.at = now; return entry; }
  const e = { model, tokens, at: now };
  used.push(e);
  return e;
}
export function left(model, now = Date.now()) {
  while (used.length && used[0].at < now - 120000) used.shift();
  if (isEmpty(model, now)) return 0;
  const sum = used.filter((u) => u.model === model && u.at > now - 60000).reduce((a, u) => a + u.tokens, 0);
  return Math.round(Math.max(0, 1 - sum / limit()) * 100);
}

// Mencoba run(model) satu per satu; hanya pindah bila kuota habis atau model tidak tersedia
export async function withModels(models, run) {
  let error;
  for (const model of [...new Set(models)].filter((m) => !isEmpty(m))) {
    try { return await run(model); }
    catch (e) {
      error = e;
      const msg = String(e?.message ?? e);
      if (isQuota(msg)) { markEmpty(model, msg); console.log(`Kuota ${model} habis, pindah ke cadangan.`); }
      else if (!/\b404\b|not found|not supported|\b503\b|overloaded/i.test(msg)) throw e;
    }
  }
  if (!error || isQuota(error.message)) throw Object.assign(new Error(emptyMessage(models)), { quota: true });
  throw error;
}
