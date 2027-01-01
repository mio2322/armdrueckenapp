// Procedural Web Audio sound effects + safe Android haptic vibration helper
class SoundEngine {
  constructor() {
    this.ctx = null;
    this.enabled = true;
  }

  unlock() {
    if (!this.enabled) return;
    if (!this.ctx) {
      const AudioCtx = window.AudioContext || window.webkitAudioContext;
      if (AudioCtx) {
        this.ctx = new AudioCtx();
      }
    }
    if (this.ctx && this.ctx.state === 'suspended') {
      this.ctx.resume().catch(() => {});
    }
  }

  setEnabled(flag) {
    this.enabled = flag;
  }

  vibrate(pattern) {
    try {
      if (navigator && typeof navigator.vibrate === 'function') {
        navigator.vibrate(pattern);
      }
    } catch (_) {
      // Ignored on iOS Safari / unsupported browsers
    }
  }

  playTone({ freqStart, freqEnd, duration = 0.16, type = 'sine', gain = 0.15, delay = 0 }) {
    if (!this.enabled) return;
    this.unlock();
    if (!this.ctx) return;

    const now = this.ctx.currentTime + delay;
    const osc = this.ctx.createOscillator();
    const g = this.ctx.createGain();
    osc.type = type;
    osc.frequency.setValueAtTime(freqStart, now);
    if (freqEnd !== undefined) {
      osc.frequency.exponentialRampToValueAtTime(Math.max(20, freqEnd), now + duration);
    }

    g.gain.setValueAtTime(0.0001, now);
    g.gain.linearRampToValueAtTime(gain, now + 0.012);
    g.gain.exponentialRampToValueAtTime(0.0001, now + duration);

    osc.connect(g);
    g.connect(this.ctx.destination);
    osc.start(now);
    osc.stop(now + duration + 0.02);
  }

  playMoveLaunch() {
    this.playTone({ freqStart: 190, freqEnd: 520, duration: 0.18, type: 'triangle', gain: 0.14 });
    this.vibrate(18);
  }

  playBoost() {
    this.playTone({ freqStart: 280, freqEnd: 690, duration: 0.14, type: 'sine', gain: 0.13 });
    this.vibrate(14);
  }

  playWarning() {
    this.playTone({ freqStart: 620, freqEnd: 460, duration: 0.11, type: 'sine', gain: 0.11 });
  }

  playCounter() {
    // Crisp metallic parry clang
    this.playTone({ freqStart: 540, freqEnd: 1180, duration: 0.18, type: 'triangle', gain: 0.19 });
    this.playTone({ freqStart: 920, freqEnd: 1480, duration: 0.24, type: 'sine', gain: 0.12, delay: 0.03 });
    this.vibrate([24, 30, 40]);
  }

  playHit() {
    // Deep heavy impact thud
    this.playTone({ freqStart: 155, freqEnd: 46, duration: 0.25, type: 'sawtooth', gain: 0.16 });
    this.vibrate(55);
  }

  playGlue() {
    this.playTone({ freqStart: 260, freqEnd: 120, duration: 0.24, type: 'sine', gain: 0.15 });
    this.vibrate(25);
  }

  playWin() {
    this.playTone({ freqStart: 440, freqEnd: 440, duration: 0.14, type: 'triangle', gain: 0.15, delay: 0 });
    this.playTone({ freqStart: 554, freqEnd: 554, duration: 0.14, type: 'triangle', gain: 0.15, delay: 0.11 });
    this.playTone({ freqStart: 659, freqEnd: 880, duration: 0.34, type: 'triangle', gain: 0.18, delay: 0.22 });
    this.vibrate([30, 40, 60]);
  }

  playLose() {
    this.playTone({ freqStart: 300, freqEnd: 220, duration: 0.18, type: 'sawtooth', gain: 0.12, delay: 0 });
    this.playTone({ freqStart: 210, freqEnd: 95, duration: 0.38, type: 'sawtooth', gain: 0.14, delay: 0.16 });
    this.vibrate([70, 30, 90]);
  }
}

export const sound = new SoundEngine();
