class Mic extends AudioWorkletProcessor {
  constructor() { super(); this.buf = new Float32Array(640); this.n = 0; }
  process([input]) {
    for (const s of input[0] ?? []) {
      this.buf[this.n++] = s;
      if (this.n === 640) { this.port.postMessage(this.buf.slice()); this.n = 0; }
    }
    return true;
  }
}
registerProcessor('mic', Mic);
