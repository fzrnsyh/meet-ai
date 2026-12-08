export function floatTo16(f) {
  return Int16Array.from(f, (x) => { const s = Math.max(-1, Math.min(1, x)); return Math.round(s < 0 ? s * 32768 : s * 32767); });
}

// onChunk(base64, kerasnyaSuara)
export async function startMic(onChunk) {
  const stream = await navigator.mediaDevices.getUserMedia({ audio: { echoCancellation: true, noiseSuppression: true, autoGainControl: true } });
  const ctx = new AudioContext({ sampleRate: 16000 });
  const stop = () => { stream.getTracks().forEach((t) => t.stop()); if (ctx.state !== 'closed') ctx.close(); };
  try {
    await ctx.audioWorklet.addModule('mic-worklet.js');
    const node = new AudioWorkletNode(ctx, 'mic');
    ctx.createMediaStreamSource(stream).connect(node);
    node.port.onmessage = ({ data }) => {
      const rms = Math.sqrt(data.reduce((a, x) => a + x * x, 0) / data.length);
      onChunk(btoa(String.fromCharCode(...new Uint8Array(floatTo16(data).buffer))), rms);
    };
  } catch (e) { stop(); throw e; }
  return { setMuted: (m) => stream.getAudioTracks().forEach((t) => { t.enabled = !m; }), stop };
}

// Nada sambung telepon di Indonesia: 425 Hz, bunyi 1 detik, jeda 4 detik. Mengembalikan fungsi untuk berhenti.
export function ringback() {
  const ctx = new AudioContext(), gain = ctx.createGain(), osc = ctx.createOscillator();
  osc.frequency.value = 425; gain.gain.value = 0;
  osc.connect(gain).connect(ctx.destination); osc.start();
  const t = ctx.currentTime + 0.2;
  for (let i = 0; i < 12; i++) { gain.gain.setValueAtTime(0.1, t + i * 5); gain.gain.setValueAtTime(0, t + i * 5 + 1); }
  return () => { if (ctx.state !== 'closed') ctx.close(); };
}

export function createPlayer() {
  const ctx = new AudioContext({ sampleRate: 24000 });
  const gain = ctx.createGain(), meter = ctx.createAnalyser();
  meter.fftSize = 512;
  gain.connect(meter).connect(ctx.destination);
  const wave = new Float32Array(512);
  let next = 0, sources = new Set();
  return {
    push(b64, id, rate = 1) {
      const bytes = Uint8Array.from(atob(b64), (c) => c.charCodeAt(0));
      const pcm = new Int16Array(bytes.buffer, 0, bytes.length >> 1);
      if (!pcm.length) return;
      const buf = ctx.createBuffer(1, pcm.length, 24000);
      buf.copyToChannel(Float32Array.from(pcm, (x) => x / 32768), 0);
      const src = ctx.createBufferSource();
      src.buffer = buf; src.playbackRate.value = rate;
      const length = buf.duration / rate; src.connect(gain);
      next = Math.max(next, ctx.currentTime + 0.06);
      src.start(next); next += length;
      src.who = id; src.from = next - length; sources.add(src); src.onended = () => sources.delete(src);
    },
    duck: (on) => gain.gain.setTargetAtTime(on ? 0.15 : 1, ctx.currentTime, on ? 0.02 : 0.08),
    flush() { sources.forEach((s) => s.stop()); sources.clear(); next = 0; },
    isPlaying: () => sources.size > 0,
    speaker() { for (const s of sources) if (s.from <= ctx.currentTime) return s.who; return null; },
    level() { meter.getFloatTimeDomainData(wave); return Math.sqrt(wave.reduce((a, x) => a + x * x, 0) / 512); },
    close() { this.flush(); ctx.close(); },
  };
}
