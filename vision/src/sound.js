// Sound & Haptics Engine for Vision Build + Native Android APK (VibrationEffect)
// Preserves full window.AndroidHaptics continuous hardware amplitude support with browser fallback.

class SoundHapticsVision {
  constructor() {
    this.ctx = null;
    this.soundEnabled = true;
    this.vibrateEnabled = true;
    this._lastTensionPulseMs = 0;
    this._impactHoldUntilMs = 0;
    this._lastCrankTickMs = 0;
    this._lastRingOutBuzzMs = 0;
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

  updateDistanceTension(errNormalized, nowMs, sonarBoost = 0) {
    if (!this.vibrateEnabled) return;
    if (nowMs < this._impactHoldUntilMs) return;

    const effective = Math.min(1.15, errNormalized + sonarBoost * 0.14);
    if (this.isNativeAndroid()) {
      if (effective < 0.20) {
        try { window.AndroidHaptics.setTension(0); } catch (_) {}
        return;
      }
      const level = Math.min(1, (effective - 0.20) / 0.56);
      try { window.AndroidHaptics.setTension(level); } catch (_) {}
      return;
    }

    if (effective < 0.24) return;
    const intensity = Math.min(1, (effective - 0.24) / 0.56);
    const intervalMs = 450 - intensity * 310;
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
    osc.stop(now + duration + 0.03);
  }

  // Classic combat sounds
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

  playCounterSuccess() {
    this._playTone({ freqStart: 560, freqEnd: 1260, duration: 0.17, type: 'triangle', gain: 0.20 });
    this._playTone({ freqStart: 980, freqEnd: 1580, duration: 0.25, type: 'sine', gain: 0.13, delay: 0.035 });
    this._nativePattern([35, 30, 65], [175, 0, 255]);
  }

  playHitOrWrongCounter() {
    this._playTone({ freqStart: 150, freqEnd: 44, duration: 0.27, type: 'sawtooth', gain: 0.17 });
    this._playTone({ freqStart: 210, freqEnd: 90, duration: 0.18, type: 'square', gain: 0.08, delay: 0.02 });
    this._nativePulse(115, 255);
  }

  playWarning() {
    this._playTone({ freqStart: 680, freqEnd: 490, duration: 0.12, type: 'triangle', gain: 0.12 });
    if (this.isNativeAndroid()) this._nativePulse(20, 95);
  }

  playBoost() {
    this._playTone({ freqStart: 300, freqEnd: 740, duration: 0.14, type: 'sine', gain: 0.13 });
    this._nativePattern([20, 16, 30], [130, 0, 205]);
  }

  playWin() {
    this._playTone({ freqStart: 440, freqEnd: 440, duration: 0.13, type: 'triangle', gain: 0.16, delay: 0 });
    this._playTone({ freqStart: 554, freqEnd: 554, duration: 0.13, type: 'triangle', gain: 0.16, delay: 0.10 });
    this._playTone({ freqStart: 659, freqEnd: 880, duration: 0.42, type: 'triangle', gain: 0.22, delay: 0.20 });
    this._playTone({ freqStart: 110, freqEnd: 52, duration: 0.28, type: 'sine', gain: 0.22, delay: 0.16 });
    this._nativePattern([40, 35, 95], [170, 0, 255]);
  }

  playLose() {
    this._playTone({ freqStart: 290, freqEnd: 200, duration: 0.18, type: 'sawtooth', gain: 0.13, delay: 0 });
    this._playTone({ freqStart: 195, freqEnd: 82, duration: 0.46, type: 'sawtooth', gain: 0.16, delay: 0.16 });
    this._nativePattern([110, 45, 130], [230, 0, 255]);
  }

  // --- NEW VISION MODULE SOUNDS ---

  // Sonar Pop ping
  playSonarPop() {
    this._playTone({ freqStart: 1180, freqEnd: 920, duration: 0.11, type: 'sine', gain: 0.08 });
    if (this.isNativeAndroid()) this._nativePulse(16, 85);
  }

  // Blind-Finte activated
  playBlindFeint() {
    this._playTone({ freqStart: 880, freqEnd: 180, duration: 0.24, type: 'triangle', gain: 0.14 });
    this._playTone({ freqStart: 440, freqEnd: 260, duration: 0.16, type: 'sine', gain: 0.10, delay: 0.06 });
    this._nativePattern([22, 24, 38], [130, 0, 180]);
  }

  // Walkout rhythm beats
  playWalkoutBeat(accent = false) {
    this._playTone({
      freqStart: accent ? 165 : 122,
      freqEnd: accent ? 48 : 42,
      duration: 0.15,
      type: 'sine',
      gain: accent ? 0.20 : 0.14
    });
    if (accent) {
      this._playTone({ freqStart: 620, freqEnd: 320, duration: 0.06, type: 'triangle', gain: 0.08 });
    }
  }

  playWalkoutHit(perfect = false) {
    this._playTone({
      freqStart: perfect ? 660 : 480,
      freqEnd: perfect ? 1040 : 620,
      duration: 0.11,
      type: 'triangle',
      gain: perfect ? 0.17 : 0.12
    });
    this._nativePulse(perfect ? 28 : 18, perfect ? 190 : 125);
  }

  playWalkoutMiss() {
    this._playTone({ freqStart: 170, freqEnd: 95, duration: 0.12, type: 'sawtooth', gain: 0.09 });
  }

  playWalkoutStumble() {
    // Humorous comic slide-whistle + bonk!
    this._playTone({ freqStart: 780, freqEnd: 160, duration: 0.36, type: 'triangle', gain: 0.18 });
    this._playTone({ freqStart: 160, freqEnd: 65, duration: 0.18, type: 'sawtooth', gain: 0.16, delay: 0.32 });
    this._nativePattern([65, 35, 95], [180, 0, 240]);
  }

  playWalkoutHype() {
    this._playTone({ freqStart: 392, freqEnd: 523, duration: 0.12, type: 'triangle', gain: 0.17 });
    this._playTone({ freqStart: 523, freqEnd: 784, duration: 0.22, type: 'triangle', gain: 0.20, delay: 0.09 });
    this._nativePattern([30, 20, 50], [160, 0, 250]);
  }

  // Blitz-Event horn & Hook cranking ratchet tick
  playBlitzStart() {
    this._playTone({ freqStart: 440, freqEnd: 880, duration: 0.14, type: 'sawtooth', gain: 0.11 });
    this._playTone({ freqStart: 587, freqEnd: 1175, duration: 0.18, type: 'triangle', gain: 0.15, delay: 0.06 });
    this._nativePattern([26, 20, 42], [170, 0, 230]);
  }

  playBlitzSurprise() {
    this._playTone({ freqStart: 740, freqEnd: 1480, duration: 0.16, type: 'sine', gain: 0.15 });
    this._playTone({ freqStart: 988, freqEnd: 1760, duration: 0.20, type: 'triangle', gain: 0.14, delay: 0.07 });
    this._nativePattern([25, 22, 25, 22, 48], [150, 0, 190, 0, 255]);
  }

  playCrankTick(power, nowMs) {
    const minGap = Math.max(75, 190 - power * 105);
    if (nowMs - this._lastCrankTickMs < minGap) return;
    this._lastCrankTickMs = nowMs;
    this._playTone({ freqStart: 280 + power * 360, freqEnd: 340 + power * 420, duration: 0.045, type: 'square', gain: 0.05 });
    if (this.isNativeAndroid()) this._nativePulse(12, Math.round(70 + power * 105));
  }

  playGateBonus() {
    this._playTone({ freqStart: 520, freqEnd: 780, duration: 0.12, type: 'sine', gain: 0.10 });
  }

  playRingOutBuzz(nowMs) {
    if (nowMs - this._lastRingOutBuzzMs < 240) return;
    this._lastRingOutBuzzMs = nowMs;
    this._playTone({ freqStart: 130, freqEnd: 88, duration: 0.10, type: 'sawtooth', gain: 0.10 });
    this._nativePulse(34, 210);
  }
}

export const sound = new SoundHapticsVision();
