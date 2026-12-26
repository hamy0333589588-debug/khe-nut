/**
 * Bộ tổng hợp âm thanh Web Audio API nguyên bản cho "Khe Nứt".
 * Chỉ mở khóa AudioContext sau lần chạm đầu tiên của người chơi theo đúng quy định Safari iOS.
 */
export class GameAudio {
  private ctx: AudioContext | null = null;
  private enabled = true;

  public setEnabled(enabled: boolean): void {
    this.enabled = enabled;
  }

  public isEnabled(): boolean {
    return this.enabled;
  }

  public unlock(): void {
    if (!this.enabled) return;
    try {
      const AudioCtor =
        window.AudioContext ||
        (window as Window & { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
      if (!AudioCtor) return;
      if (!this.ctx) {
        this.ctx = new AudioCtor();
      }
      if (this.ctx.state === 'suspended') {
        void this.ctx.resume();
      }
    } catch {
      // Bỏ qua nếu thiết bị chặn AudioContext
    }
  }

  private playTone(
    startFreq: number,
    endFreq: number,
    durationSec: number,
    type: OscillatorType,
    volume: number
  ): void {
    if (!this.enabled || !this.ctx || this.ctx.state !== 'running') {
      return;
    }
    try {
      const now = this.ctx.currentTime;
      const osc = this.ctx.createOscillator();
      const gain = this.ctx.createGain();
      osc.type = type;
      osc.frequency.setValueAtTime(startFreq, now);
      osc.frequency.exponentialRampToValueAtTime(Math.max(30, endFreq), now + durationSec);

      gain.gain.setValueAtTime(volume, now);
      gain.gain.exponentialRampToValueAtTime(0.001, now + durationSec);

      osc.connect(gain);
      gain.connect(this.ctx.destination);
      osc.start(now);
      osc.stop(now + durationSec);
    } catch {
      // An toàn trên iOS
    }
  }

  public playAttack(comboStep: number): void {
    const base = 360 + comboStep * 95;
    this.playTone(base, base * 0.45, 0.09, 'triangle', 0.12);
  }

  public playHit(): void {
    this.playTone(210, 75, 0.08, 'sawtooth', 0.11);
  }

  public playDodge(): void {
    this.playTone(540, 220, 0.12, 'sine', 0.1);
  }

  public playLightningSkill(strong = false): void {
    this.playTone(strong ? 920 : 740, 140, strong ? 0.28 : 0.18, 'sawtooth', strong ? 0.14 : 0.11);
  }

  public playPlayerHurt(): void {
    this.playTone(165, 65, 0.16, 'square', 0.12);
  }

  public playQuestComplete(): void {
    this.playTone(523.25, 659.25, 0.18, 'triangle', 0.13);
    window.setTimeout(() => this.playTone(783.99, 1046.5, 0.28, 'triangle', 0.13), 130);
  }
}
