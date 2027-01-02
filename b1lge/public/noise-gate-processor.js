class NoiseGateProcessor extends AudioWorkletProcessor {
  constructor() {
    super();
    this.hp = 0;
    this.prev = 0;
    this.envelope = 0;
    this.noise = 0.01;
    this.gain = 1;
  }

  process(inputs, outputs) {
    const input = inputs[0] && inputs[0][0];
    const output = outputs[0] && outputs[0][0];
    if (!input || !output) return true;
    const rc = 1 / (2 * Math.PI * 120);
    const dt = 1 / sampleRate;
    const alpha = rc / (rc + dt);
    for (let i = 0; i < input.length; i += 1) {
      const x = input[i];
      this.hp = alpha * (this.hp + x - this.prev);
      this.prev = x;
      const level = Math.abs(this.hp);
      this.envelope = this.envelope * 0.95 + level * 0.05;
      if (this.envelope < this.noise * 1.8) {
        this.noise = this.noise * 0.995 + this.envelope * 0.005;
      }
      const open = this.envelope > Math.max(0.012, this.noise * 2.4);
      const target = open ? 1 : 0.08;
      this.gain += (target - this.gain) * 0.08;
      output[i] = this.hp * this.gain;
    }
    return true;
  }
}

registerProcessor("noise-gate-processor", NoiseGateProcessor);
