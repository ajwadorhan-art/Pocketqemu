/**
 * iOS AVAudioEngine sessiz PCM döngüsünün tarayıcı karşılığı.
 * VM çalışırken kullanıcı isterse sıfır genlikli Web Audio buffer çalıştırarak
 * tarayıcı sekmesi/arka plan davranışını test edebilir.
 */
class SilentAudioKeepAlive {
  private ctx: AudioContext | null = null;
  private source: AudioBufferSourceNode | null = null;
  private active = false;

  start(): boolean {
    if (this.active) return true;
    try {
      const AudioCtx = window.AudioContext || (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
      if (!AudioCtx) return false;
      this.ctx = new AudioCtx();
      const buffer = this.ctx.createBuffer(1, this.ctx.sampleRate, this.ctx.sampleRate);
      // Buffer defaults to all zeros (completely silent PCM)
      const source = this.ctx.createBufferSource();
      source.buffer = buffer;
      source.loop = true;
      source.connect(this.ctx.destination);
      source.start();
      this.source = source;
      this.active = true;
      return true;
    } catch {
      return false;
    }
  }

  stop(): void {
    try {
      this.source?.stop();
      this.source?.disconnect();
      this.ctx?.close();
    } catch {
      // ignore teardown errors
    } finally {
      this.source = null;
      this.ctx = null;
      this.active = false;
    }
  }

  isActive(): boolean {
    return this.active;
  }
}

export const silentKeepAlive = new SilentAudioKeepAlive();
