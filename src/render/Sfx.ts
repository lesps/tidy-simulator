/**
 * Little sounds, made on the fly with Web Audio so there are no files to load. Browsers only
 * allow sound after the first tap, so nothing plays until unlock() is called from a tap.
 */
export class Sfx {
  private ctx: AudioContext | null = null;
  enabled = true;

  unlock(): void {
    if (this.ctx) {
      if (this.ctx.state === 'suspended') void this.ctx.resume();
      return;
    }
    const AC = window.AudioContext ?? (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
    if (!AC) return;
    try {
      this.ctx = new AC();
    } catch {
      this.ctx = null;
    }
  }

  private tone(freq: number, dur: number, opts: { type?: OscillatorType; vol?: number; slide?: number; delay?: number } = {}): void {
    const ac = this.ctx;
    if (!ac || !this.enabled || ac.state !== 'running') return;
    const t = ac.currentTime + (opts.delay ?? 0);
    const osc = ac.createOscillator();
    const gain = ac.createGain();
    osc.type = opts.type ?? 'triangle';
    osc.frequency.setValueAtTime(freq, t);
    if (opts.slide) osc.frequency.exponentialRampToValueAtTime(freq * opts.slide, t + dur);
    gain.gain.setValueAtTime(0.0001, t);
    gain.gain.exponentialRampToValueAtTime(opts.vol ?? 0.12, t + 0.01);
    gain.gain.exponentialRampToValueAtTime(0.0001, t + dur);
    osc.connect(gain).connect(ac.destination);
    osc.start(t);
    osc.stop(t + dur + 0.02);
  }

  /** An item landing in a basket; climbs in pitch through a combo. */
  pop(step = 0): void {
    this.tone(520 * 2 ** (Math.min(step, 12) / 12), 0.09, { slide: 1.4 });
  }

  park(): void {
    this.tone(300, 0.08, { type: 'sine', slide: 0.8, vol: 0.08 });
  }

  lid(): void {
    this.tone(150, 0.14, { type: 'square', slide: 0.6, vol: 0.05 });
    this.tone(660, 0.12, { delay: 0.05, vol: 0.06 });
  }

  spill(): void {
    this.tone(400, 0.3, { type: 'sawtooth', slide: 0.4, vol: 0.05 });
  }

  combo(n: number): void {
    [0, 4, 7].forEach((s, i) => this.tone(660 * 2 ** ((s + n) / 12), 0.12, { delay: i * 0.06, vol: 0.07 }));
  }

  coin(): void {
    this.tone(990, 0.07, { type: 'square', vol: 0.04 });
    this.tone(1320, 0.12, { type: 'square', vol: 0.04, delay: 0.06 });
  }

  win(): void {
    [0, 4, 7, 12].forEach((s, i) => this.tone(523 * 2 ** (s / 12), 0.22, { delay: i * 0.1, vol: 0.09 }));
  }

  lose(): void {
    [0, -3, -7].forEach((s, i) => this.tone(330 * 2 ** (s / 12), 0.25, { delay: i * 0.14, type: 'sine', vol: 0.08 }));
  }

  blocked(): void {
    this.tone(180, 0.06, { type: 'sine', vol: 0.06 });
  }

  find(): void {
    [7, 12, 16].forEach((s, i) => this.tone(523 * 2 ** (s / 12), 0.1, { delay: i * 0.05, vol: 0.05 }));
  }
}
