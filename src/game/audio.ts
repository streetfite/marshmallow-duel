/**
 * Pure Web Audio API retro arcade sound synthesizer.
 * Zero external files needed — crisp 90s DOS / arcade chiptune SFX!
 */
export class RetroAudio {
  private ctx: AudioContext | null = null;
  public muted = false;

  private ensureContext(): AudioContext | null {
    if (this.muted) return null;
    if (!this.ctx) {
      const AudioCtx =
        window.AudioContext ||
        (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
      if (!AudioCtx) return null;
      this.ctx = new AudioCtx();
    }
    if (this.ctx.state === 'suspended') {
      void this.ctx.resume();
    }
    return this.ctx;
  }

  public unlock(): void {
    this.ensureContext();
  }

  public toggleMute(): boolean {
    this.muted = !this.muted;
    return this.muted;
  }

  private playTone(
    type: OscillatorType,
    startFreq: number,
    endFreq: number,
    duration: number,
    volume = 0.12,
    delay = 0,
  ): void {
    const ctx = this.ensureContext();
    if (!ctx) return;
    const now = ctx.currentTime + delay;

    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = type;
    osc.frequency.setValueAtTime(Math.max(20, startFreq), now);
    osc.frequency.exponentialRampToValueAtTime(Math.max(20, endFreq), now + duration);

    gain.gain.setValueAtTime(volume, now);
    gain.gain.exponentialRampToValueAtTime(0.0008, now + duration);

    osc.connect(gain);
    gain.connect(ctx.destination);
    osc.start(now);
    osc.stop(now + duration + 0.01);
  }

  private playNoise(duration: number, volume = 0.14, lowpassHz = 1800, delay = 0): void {
    const ctx = this.ensureContext();
    if (!ctx) return;
    const now = ctx.currentTime + delay;

    const sampleCount = Math.max(1, Math.floor(ctx.sampleRate * duration));
    const buffer = ctx.createBuffer(1, sampleCount, ctx.sampleRate);
    const data = buffer.getChannelData(0);
    for (let i = 0; i < sampleCount; i++) {
      data[i] = Math.random() * 2 - 1;
    }

    const src = ctx.createBufferSource();
    src.buffer = buffer;

    const filter = ctx.createBiquadFilter();
    filter.type = 'lowpass';
    filter.frequency.setValueAtTime(lowpassHz, now);

    const gain = ctx.createGain();
    gain.gain.setValueAtTime(volume, now);
    gain.gain.exponentialRampToValueAtTime(0.001, now + duration);

    src.connect(filter);
    filter.connect(gain);
    gain.connect(ctx.destination);
    src.start(now);
    src.stop(now + duration + 0.01);
  }

  public jump(superJump = false): void {
    if (superJump) {
      this.playTone('square', 210, 740, 0.16, 0.1);
      this.playTone('triangle', 320, 960, 0.14, 0.08, 0.03);
    } else {
      this.playTone('square', 180, 440, 0.1, 0.09);
    }
  }

  public bump(heavy = false): void {
    this.playTone('triangle', heavy ? 220 : 170, 62, heavy ? 0.16 : 0.11, heavy ? 0.18 : 0.13);
    this.playTone('square', heavy ? 340 : 250, 95, 0.07, 0.07);
  }

  public shoot(): void {
    this.playNoise(0.09, 0.14, 2400);
    this.playTone('sawtooth', 620, 110, 0.09, 0.1);
  }

  public podRelease(): void {
    this.playTone('triangle', 280, 560, 0.09, 0.07);
    this.playTone('sine', 640, 480, 0.07, 0.05, 0.05);
  }

  public pickup(isBad = false): void {
    if (isBad) {
      this.playTone('sawtooth', 320, 82, 0.28, 0.15);
      this.playTone('square', 240, 65, 0.3, 0.1, 0.08);
      return;
    }
    this.playTone('square', 440, 660, 0.08, 0.09, 0);
    this.playTone('square', 660, 990, 0.1, 0.09, 0.07);
  }

  public mineDrop(): void {
    this.playTone('triangle', 260, 140, 0.09, 0.1);
  }

  public tntPlace(): void {
    this.playTone('sawtooth', 190, 120, 0.1, 0.11);
    this.playNoise(0.08, 0.07, 3200, 0.06);
  }

  public grenadeThrow(): void {
    this.playTone('triangle', 360, 520, 0.08, 0.08);
  }

  public grenadeBounce(): void {
    this.playTone('triangle', 240, 180, 0.05, 0.07);
  }

  public hookFire(): void {
    this.playTone('sawtooth', 420, 920, 0.1, 0.08);
  }

  public hookLatch(): void {
    this.playTone('square', 720, 520, 0.06, 0.09);
  }

  public puckLaunch(): void {
    this.playTone('sawtooth', 240, 520, 0.12, 0.09);
    this.playTone('square', 480, 260, 0.1, 0.07, 0.06);
  }

  public warp(): void {
    this.playTone('sine', 260, 1100, 0.16, 0.11);
    this.playTone('triangle', 980, 310, 0.14, 0.09, 0.06);
  }

  public zap(): void {
    this.playNoise(0.22, 0.16, 4200);
    this.playTone('sawtooth', 980, 180, 0.18, 0.12);
    this.playTone('square', 1320, 240, 0.15, 0.09, 0.04);
  }

  public explosion(big = false): void {
    this.playNoise(big ? 0.48 : 0.34, big ? 0.25 : 0.2, big ? 750 : 980);
    this.playTone('sawtooth', big ? 115 : 140, 28, big ? 0.46 : 0.34, big ? 0.22 : 0.18);
  }

  public splash(): void {
    this.playNoise(0.24, 0.14, 1100);
    this.playTone('sine', 340, 110, 0.18, 0.14);
    this.playTone('sine', 160, 420, 0.11, 0.08, 0.08);
  }

  public roundStart(): void {
    this.playTone('square', 330, 330, 0.07, 0.08, 0);
    this.playTone('square', 494, 494, 0.07, 0.08, 0.09);
    this.playTone('square', 659, 659, 0.12, 0.09, 0.18);
  }

  public roundWin(): void {
    this.playTone('square', 523, 523, 0.09, 0.09, 0);
    this.playTone('square', 659, 659, 0.09, 0.09, 0.09);
    this.playTone('square', 784, 784, 0.11, 0.09, 0.18);
    this.playTone('square', 1046, 1046, 0.22, 0.1, 0.28);
  }
}
