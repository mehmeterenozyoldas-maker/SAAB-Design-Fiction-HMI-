import type { TacticalAudioEvent } from '../scene/tacticalSim';

/**
 * Procedural Web Audio synthesizer for SAAB Gripen E RWR alerts,
 * lock tones, Fox-3 launches, flare bursts, and cockpit chimes.
 * Zero external audio files required.
 */
export class AvionicsAudio {
  private ctx: AudioContext | null = null;
  private muted = false;
  private lastPlayed = new Map<string, number>();

  public isMuted(): boolean {
    return this.muted;
  }

  public setMuted(muted: boolean): void {
    this.muted = muted;
  }

  public toggleMute(): boolean {
    this.muted = !this.muted;
    if (!this.muted) {
      this.unlock();
      this.play('ui_click');
    }
    return this.muted;
  }

  public unlock(): void {
    if (typeof window === 'undefined') return;
    if (!this.ctx) {
      const AudioCtx =
        window.AudioContext ||
        (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
      if (!AudioCtx) return;
      try {
        this.ctx = new AudioCtx();
      } catch {
        return;
      }
    }
    if (this.ctx.state === 'suspended') {
      this.ctx.resume().catch(() => {});
    }
  }

  public play(kind: TacticalAudioEvent['kind']): void {
    if (this.muted || !this.ctx || this.ctx.state !== 'running') return;

    const nowMs = performance.now();
    const minGap = kind === 'ui_click' ? 50 : 180;
    const prev = this.lastPlayed.get(kind) ?? 0;
    if (nowMs - prev < minGap) return;
    this.lastPlayed.set(kind, nowMs);

    const t = this.ctx.currentTime;
    switch (kind) {
      case 'rwr_alert':
        this.tone(1320, 1020, 0.08, 0.07, 'square', t);
        this.tone(1320, 1020, 0.08, 0.06, 'square', t + 0.11);
        break;
      case 'lock':
        this.tone(1540, 1880, 0.09, 0.06, 'triangle', t);
        break;
      case 'consent':
        this.tone(880, 880, 0.07, 0.065, 'triangle', t);
        this.tone(1175, 1175, 0.11, 0.07, 'triangle', t + 0.1);
        break;
      case 'fox3':
        this.noiseBurst(0.24, 1600, 0.065, t);
        this.tone(520, 210, 0.16, 0.04, 'sawtooth', t);
        break;
      case 'flare':
        this.noiseBurst(0.16, 2800, 0.055, t);
        break;
      case 'splash':
        this.tone(660, 880, 0.09, 0.06, 'sine', t);
        this.tone(990, 1320, 0.13, 0.065, 'sine', t + 0.08);
        break;
      case 'rtb':
        this.tone(740, 560, 0.14, 0.055, 'triangle', t);
        break;
      case 'ui_click':
        this.tone(1100, 920, 0.028, 0.03, 'triangle', t);
        break;
    }
  }

  private tone(
    freqStart: number,
    freqEnd: number,
    dur: number,
    vol: number,
    type: OscillatorType,
    startTime: number
  ): void {
    if (!this.ctx) return;
    const osc = this.ctx.createOscillator();
    const gain = this.ctx.createGain();
    osc.type = type;
    osc.frequency.setValueAtTime(freqStart, startTime);
    osc.frequency.exponentialRampToValueAtTime(Math.max(40, freqEnd), startTime + dur);

    gain.gain.setValueAtTime(0.0001, startTime);
    gain.gain.linearRampToValueAtTime(vol, startTime + 0.01);
    gain.gain.exponentialRampToValueAtTime(0.0001, startTime + dur);

    osc.connect(gain);
    gain.connect(this.ctx.destination);
    osc.start(startTime);
    osc.stop(startTime + dur + 0.02);
  }

  private noiseBurst(dur: number, filterFreq: number, vol: number, startTime: number): void {
    if (!this.ctx) return;
    const len = Math.floor(this.ctx.sampleRate * dur);
    const buffer = this.ctx.createBuffer(1, len, this.ctx.sampleRate);
    const data = buffer.getChannelData(0);
    for (let i = 0; i < len; i++) {
      data[i] = Math.random() * 2 - 1;
    }
    const src = this.ctx.createBufferSource();
    src.buffer = buffer;

    const filter = this.ctx.createBiquadFilter();
    filter.type = 'bandpass';
    filter.frequency.setValueAtTime(filterFreq, startTime);
    filter.Q.setValueAtTime(1.4, startTime);

    const gain = this.ctx.createGain();
    gain.gain.setValueAtTime(vol, startTime);
    gain.gain.exponentialRampToValueAtTime(0.0001, startTime + dur);

    src.connect(filter);
    filter.connect(gain);
    gain.connect(this.ctx.destination);
    src.start(startTime);
    src.stop(startTime + dur + 0.02);
  }

  public dispose(): void {
    if (this.ctx) {
      this.ctx.close().catch(() => {});
      this.ctx = null;
    }
  }
}
