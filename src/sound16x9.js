// Sound & Haptics Engine for 16:9 Demo + Native Android APK (VibrationEffect)
// Automatically uses window.AndroidHaptics (continuous hardware amplitude) inside the Android APK,
// and gracefully falls back to browser navigator.vibrate on mobile Chrome.

class SoundHaptics16x9 {
  constructor() {
    this.ctx = null;
    this.soundEnabled = true;
    this.vibrateEnabled = true;
    this._lastTensionPulseMs = 0;
    this._impactHoldUntilMs = 0;
  }

  isNativeAndroid() {
    return !!(typeof window !== 'undefined' && window.AndroidHaptics && window.AndroidHaptics.isNative);
  }

  hasSmoothAmplitude() {
    if (!this.isNativeAndroid()) return false;
    try {
      return !!window.AndroidHaptics.hasAmplitudeControl();
    } catch (_) {
      return false;
    }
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
      this.stopTension();
    }
  }

  stopTension() {
    if (this.isNativeAndroid()) {
      try { window.AndroidHaptics.cancel(); } catch (_) {}
      return;
    }
    this._browserVibrate(0);
  }

  _browserVibrate(pattern) {
    if (!this.vibrateEnabled) return;
    if (navigator.userActivation && !navigator.userActivation.hasBeenActive) return;
    try {
      if (navigator && typeof navigator.vibrate === 'function') {
        navigator.vibrate(pattern);
      }
    } catch (_) {}
  }

  _nativePulse(durationMs, amplitude) {
    if (!this.vibrateEnabled) return;
    this._impactHoldUntilMs = performance.now() + durationMs + 55;
    if (this.isNativeAndroid()) {
      try { window.AndroidHaptics.pulse(durationMs, amplitude); } catch (_) {}
    } else {
      this._browserVibrate(durationMs);
    }
  }

  _nativePattern(durations, amplitudes) {
    if (!this.vibrateEnabled) return;
    const total = durations.reduce((a, b) => a + b, 0);
    this._impactHoldUntilMs = performance.now() + total + 65;
    if (this.isNativeAndroid()) {
      try {
        window.AndroidHaptics.pattern(durations.join(','), amplitudes.join(','));
      } catch (_) {}
    } else {
      this._browserVibrate(durations);
    }
  }

  // Distance tension haptic feedback:
  // - Inside Native APK: TRUE smooth continuous amplitude modulation (0.0 .. 1.0)!
  // - Inside Mobile Browser: cleanly throttled discrete pulses
  updateDistanceTension(errNormalized, nowMs) {
    if (!this.vibrateEnabled) return;
    if (nowMs < this._impactHoldUntilMs) return;

    if (this.isNativeAndroid()) {
      if (errNormalized < 0.22) {
        try { window.AndroidHaptics.setTension(0); } catch (_) {}
        return;
      }
      const level = Math.min(1, (errNormalized - 0.22) / 0.54);
      try { window.AndroidHaptics.setTension(level); } catch (_) {}
      return;
    }

    // Browser fallback (throttled for Android Chrome)
    if (errNormalized < 0.24) return;
    const intensity = Math.min(1, (errNormalized - 0.24) / 0.56);
    const intervalMs = 460 - intensity * 315;
    if (nowMs - this._lastTensionPulseMs >= intervalMs) {
      this._lastTensionPulseMs = nowMs;
      const pulseMs = Math.round(14 + intensity * 20);
      this._browserVibrate(pulseMs);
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

  // Own move launch / own hit: crisp 45ms tactile snap
  playMoveLaunch() {
    this._playTone({ freqStart: 210, freqEnd: 560, duration: 0.16, type: 'triangle', gain: 0.14 });
    this._nativePulse(45, 185);
  }

  playOwnMoveHit() {
    this._playTone({ freqStart: 320, freqEnd: 780, duration: 0.18, type: 'triangle', gain: 0.17 });
    this._playTone({ freqStart: 120, freqEnd: 58, duration: 0.18, type: 'sine', gain: 0.16 });
    this._nativePulse(50, 225);
  }

  playGlue() {
    this._playTone({ freqStart: 280, freqEnd: 115, duration: 0.24, type: 'sine', gain: 0.15 });
    this._nativePattern([35, 25, 45], [140, 0, 175]);
  }

  // Successful counter: crisp double impact [35, 30, 65] ramping up to max 255!
  playCounterSuccess() {
    this._playTone({ freqStart: 560, freqEnd: 1260, duration: 0.17, type: 'triangle', gain: 0.20 });
    this._playTone({ freqStart: 980, freqEnd: 1580, duration: 0.25, type: 'sine', gain: 0.13, delay: 0.035 });
    this._nativePattern([35, 30, 65], [175, 0, 255]);
  }

  // Wrong counter / got hit: heavy 115ms full-power impact
  playHitOrWrongCounter() {
    this._playTone({ freqStart: 150, freqEnd: 44, duration: 0.27, type: 'sawtooth', gain: 0.17 });
    this._playTone({ freqStart: 210, freqEnd: 90, duration: 0.18, type: 'square', gain: 0.08, delay: 0.02 });
    this._nativePulse(115, 255);
  }

  playWarning() {
    this._playTone({ freqStart: 680, freqEnd: 490, duration: 0.12, type: 'triangle', gain: 0.12 });
    if (this.isNativeAndroid()) {
      this._nativePulse(20, 95);
    }
  }

  playBoost() {
    this._playTone({ freqStart: 300, freqEnd: 740, duration: 0.14, type: 'sine', gain: 0.13 });
    this._nativePattern([20, 16, 30], [130, 0, 205]);
  }

  playWin() {
    this._playTone({ freqStart: 440, freqEnd: 440, duration: 0.13, type: 'triangle', gain: 0.16, delay: 0 });
    this._playTone({ freqStart: 554, freqEnd: 554, duration: 0.13, type: 'triangle', gain: 0.16, delay: 0.10 });
    this._playTone({ freqStart: 659, freqEnd: 880, duration: 0.36, type: 'triangle', gain: 0.20, delay: 0.20 });
    this._nativePattern([40, 35, 85], [165, 0, 255]);
  }

  playLose() {
    this._playTone({ freqStart: 290, freqEnd: 200, duration: 0.18, type: 'sawtooth', gain: 0.13, delay: 0 });
    this._playTone({ freqStart: 195, freqEnd: 88, duration: 0.40, type: 'sawtooth', gain: 0.15, delay: 0.16 });
    this._nativePattern([110, 45, 130], [230, 0, 255]);
  }
}

export const sound16x9 = new SoundHaptics16x9();
