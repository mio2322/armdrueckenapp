// Sound & Android Haptics Engine for 16:9 Demo
// Separate from existing src/sound.js so the A/B prototype remains untouched.

class SoundHaptics16x9 {
  constructor() {
    this.ctx = null;
    this.soundEnabled = true;
    this.vibrateEnabled = true;
    this._lastTensionPulseMs = 0;
  }

  unlock() {
    if (!this.soundEnabled) return;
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

  setSoundEnabled(flag) {
    this.soundEnabled = !!flag;
  }

  setVibrateEnabled(flag) {
    this.vibrateEnabled = !!flag;
    if (!this.vibrateEnabled) {
      this._rawVibrate(0);
    }
  }

  _rawVibrate(pattern) {
    if (!this.vibrateEnabled) return;
    if (navigator.userActivation && !navigator.userActivation.hasBeenActive) return;
    try {
      if (navigator && typeof navigator.vibrate === 'function') {
        navigator.vibrate(pattern);
      }
    } catch (_) {
      // Silently ignored on iOS Safari / desktop browsers
    }
  }

  // Distance tension haptic pulse (throttled cleanly for Android Chrome!)
  // errNormalized: 0 (right on dot) .. 1+ (far behind)
  updateDistanceTension(errNormalized, nowMs) {
    if (!this.vibrateEnabled) return;
    if (errNormalized < 0.24) return; // Close to red dot = calm

    const intensity = Math.min(1, (errNormalized - 0.24) / 0.56);
    // Interval gets faster as gap grows: 460ms down to 145ms
    const intervalMs = 460 - intensity * 315;
    if (nowMs - this._lastTensionPulseMs >= intervalMs) {
      this._lastTensionPulseMs = nowMs;
      // Duration scales smoothly from 14ms to 34ms
      const pulseMs = Math.round(14 + intensity * 20);
      this._rawVibrate(pulseMs);
    }
  }

  _playTone({ freqStart, freqEnd, duration = 0.16, type = 'sine', gain = 0.15, delay = 0 }) {
    if (!this.soundEnabled) return;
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
    osc.stop(now + duration + 0.025);
  }

  // Own move launch / own hit: short sharp 45ms impulse
  playMoveLaunch() {
    this._playTone({ freqStart: 210, freqEnd: 560, duration: 0.16, type: 'triangle', gain: 0.14 });
    this._rawVibrate(45);
  }

  playOwnMoveHit() {
    this._playTone({ freqStart: 320, freqEnd: 780, duration: 0.18, type: 'triangle', gain: 0.17 });
    this._playTone({ freqStart: 120, freqEnd: 58, duration: 0.18, type: 'sine', gain: 0.16 });
    this._rawVibrate(45);
  }

  playGlue() {
    this._playTone({ freqStart: 280, freqEnd: 115, duration: 0.24, type: 'sine', gain: 0.15 });
    this._rawVibrate(45);
  }

  // Successful counter: crisp double pulse [35, 30, 65]
  playCounterSuccess() {
    this._playTone({ freqStart: 560, freqEnd: 1260, duration: 0.17, type: 'triangle', gain: 0.20 });
    this._playTone({ freqStart: 980, freqEnd: 1580, duration: 0.25, type: 'sine', gain: 0.13, delay: 0.035 });
    this._rawVibrate([35, 30, 65]);
  }

  // Wrong counter / self hit: heavy 110ms impact
  playHitOrWrongCounter() {
    this._playTone({ freqStart: 150, freqEnd: 44, duration: 0.27, type: 'sawtooth', gain: 0.17 });
    this._playTone({ freqStart: 210, freqEnd: 90, duration: 0.18, type: 'square', gain: 0.08, delay: 0.02 });
    this._rawVibrate(110);
  }

  playWarning() {
    this._playTone({ freqStart: 680, freqEnd: 490, duration: 0.12, type: 'triangle', gain: 0.12 });
  }

  playBoost() {
    this._playTone({ freqStart: 300, freqEnd: 740, duration: 0.14, type: 'sine', gain: 0.13 });
    this._rawVibrate(22);
  }

  playWin() {
    this._playTone({ freqStart: 440, freqEnd: 440, duration: 0.13, type: 'triangle', gain: 0.16, delay: 0 });
    this._playTone({ freqStart: 554, freqEnd: 554, duration: 0.13, type: 'triangle', gain: 0.16, delay: 0.10 });
    this._playTone({ freqStart: 659, freqEnd: 880, duration: 0.36, type: 'triangle', gain: 0.20, delay: 0.20 });
    this._rawVibrate([40, 35, 80]);
  }

  playLose() {
    this._playTone({ freqStart: 290, freqEnd: 200, duration: 0.18, type: 'sawtooth', gain: 0.13, delay: 0 });
    this._playTone({ freqStart: 195, freqEnd: 88, duration: 0.40, type: 'sawtooth', gain: 0.15, delay: 0.16 });
    this._rawVibrate([110, 40, 120]);
  }
}

export const sound16x9 = new SoundHaptics16x9();
