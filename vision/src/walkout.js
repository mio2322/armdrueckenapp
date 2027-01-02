// Box-Einlauf (Walkout) 2-Thumb Rhythm Minigame (~6.0 s)
// Easy: generous windows, small start bonus, NO harsh malus!
// Hard: tight windows, double-beats, strong start bonus OR funny stumble penalty!

import { sound } from './sound.js?v=20270102v1';

const BPM_EASY = 114;
const BPM_HARD = 136;

export class WalkoutMinigame {
  constructor(canvas) {
    this.canvas = canvas;
    this.ctx = canvas.getContext('2d');
    this.active = false;
    this.mode = 'easy'; // 'easy' | 'hard'
    this.time = 0;
    this.duration = 6.2;
    this.notes = [];
    this.beats = [];
    this.nextBeatIdx = 0;
    this.hits = 0;
    this.perfects = 0;
    this.misses = 0;
    this.combo = 0;
    this.maxCombo = 0;
    this.lastJudgement = null;
    this.laneFlash = { left: 0, right: 0 };
    this.beatPulse = 0;
    this.result = null;
    this.resultTimer = 0;
    this.onDone = null;
  }

  start(mode = 'easy', onDone = null) {
    this.mode = mode === 'hard' ? 'hard' : 'easy';
    this.active = true;
    this.time = 0;
    this.hits = 0;
    this.perfects = 0;
    this.misses = 0;
    this.combo = 0;
    this.maxCombo = 0;
    this.lastJudgement = null;
    this.laneFlash = { left: 0, right: 0 };
    this.beatPulse = 0;
    this.result = null;
    this.resultTimer = 0;
    this.onDone = onDone;

    const bpm = this.mode === 'hard' ? BPM_HARD : BPM_EASY;
    const spb = 60 / bpm; // seconds per beat
    const leadIn = 1.25;  // let player read the first note cleanly

    // Build energetic boxing entrance chart (~5.8-6.4s total)
    this.notes = [];
    this.beats = [];
    const totalBeats = this.mode === 'hard' ? 11 : 9;
    for (let i = 0; i < totalBeats; i++) {
      this.beats.push({ time: leadIn + i * spb, accent: i % 2 === 0 });
    }
    this.nextBeatIdx = 0;

    if (this.mode === 'easy') {
      // Friendly left-right walkout groove + final double hype clap!
      const pattern = ['left', 'right', 'left', 'right', 'left', 'right', 'both'];
      const beatOffsets = [0, 1, 2, 3, 4.5, 5.5, 7];
      beatOffsets.forEach((off, idx) => {
        const lane = pattern[idx];
        const t = leadIn + off * spb;
        if (lane === 'both') {
          this.notes.push({ time: t, lane: 'left', state: 'pending' });
          this.notes.push({ time: t, lane: 'right', state: 'pending' });
        } else {
          this.notes.push({ time: t, lane, state: 'pending' });
        }
      });
      this.duration = leadIn + 8.3 * spb;
    } else {
      // Punchy Hard walkout with syncopated doubles & triple finish!
      const chart = [
        [0, 'left'], [0.5, 'right'], [1.5, 'left'], [2.0, 'right'],
        [3.0, 'both'], [4.0, 'left'], [4.5, 'left'], [5.0, 'right'],
        [6.0, 'both'], [7.0, 'right'], [7.5, 'left'], [8.5, 'both']
      ];
      for (const [off, lane] of chart) {
        const t = leadIn + off * spb;
        if (lane === 'both') {
          this.notes.push({ time: t, lane: 'left', state: 'pending' });
          this.notes.push({ time: t, lane: 'right', state: 'pending' });
        } else {
          this.notes.push({ time: t, lane, state: 'pending' });
        }
      }
      this.duration = leadIn + 9.9 * spb;
    }

    this.resize();
  }

  resize() {
    if (!this.canvas) return;
    const rect = this.canvas.getBoundingClientRect();
    const dpr = Math.min(window.devicePixelRatio || 1, 2);
    this.w = Math.max(280, Math.floor(rect.width || window.innerWidth));
    this.h = Math.max(260, Math.floor(rect.height || window.innerHeight));
    this.canvas.width = Math.floor(this.w * dpr);
    this.canvas.height = Math.floor(this.h * dpr);
    this.ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
  }

  skip() {
    if (!this.active) return;
    this.active = false;
    const neutral = {
      score: 0.5,
      bonusAngle: 0,
      staminaStart: 1.0,
      hypeTimer: 0,
      hypePower: 1.0,
      stumbled: false,
      label: 'Übersprungen – fairer Start!',
      color: '#94a3b8'
    };
    const cb = this.onDone;
    this.onDone = null;
    if (cb) cb(neutral);
  }

  tap(lane) {
    if (!this.active || this.result) return;
    this.laneFlash[lane] = 1.0;

    const perfWin = this.mode === 'hard' ? 0.095 : 0.145;
    const goodWin = this.mode === 'hard' ? 0.185 : 0.255;

    let best = null;
    let bestAbs = Infinity;
    for (const n of this.notes) {
      if (n.lane !== lane || n.state !== 'pending') continue;
      const diff = Math.abs(n.time - this.time);
      if (diff <= goodWin && diff < bestAbs) {
        best = n;
        bestAbs = diff;
      }
    }

    if (best) {
      const isPerf = bestAbs <= perfWin;
      best.state = isPerf ? 'perfect' : 'good';
      this.hits += 1;
      if (isPerf) this.perfects += 1;
      this.combo += 1;
      if (this.combo > this.maxCombo) this.maxCombo = this.combo;
      sound.playWalkoutHit(isPerf);
      this.lastJudgement = {
        text: isPerf ? 'PERFEKT! 🔥' : 'GUT!',
        color: isPerf ? '#fde047' : '#34d399',
        lane,
        life: 0.52
      };
    } else {
      this.combo = 0;
      sound.playWalkoutMiss();
      this.lastJudgement = {
        text: 'DANEBEN!',
        color: '#f87171',
        lane,
        life: 0.42
      };
    }
  }

  _computeResult() {
    const total = Math.max(1, this.notes.length);
    const weighted = (this.perfects * 1.0 + (this.hits - this.perfects) * 0.72) / total;
    const score = Math.max(0, Math.min(1, weighted));

    if (this.mode === 'easy') {
      if (score >= 0.80) {
        return {
          score,
          bonusAngle: 11,
          staminaStart: 1.0,
          hypeTimer: 3.2,
          hypePower: 1.12,
          stumbled: false,
          label: 'STARKER EINLAUF! +11° & HYPE!',
          color: '#fde047'
        };
      }
      if (score >= 0.45) {
        return {
          score,
          bonusAngle: 6,
          staminaStart: 1.0,
          hypeTimer: 2.0,
          hypePower: 1.07,
          stumbled: false,
          label: 'SAUBERER EINLAUF! +6° Start-Bonus',
          color: '#34d399'
        };
      }
      return {
        score,
        bonusAngle: 0,
        staminaStart: 1.0,
        hypeTimer: 0,
        hypePower: 1.0,
        stumbled: false,
        label: 'ENTSPANNTER START · kein Abzug!',
        color: '#bae6fd'
      };
    }

    // Hard mode: big reward vs funny stumble penalty!
    if (score >= 0.74) {
      return {
        score,
        bonusAngle: 15,
        staminaStart: 1.0,
        hypeTimer: 4.2,
        hypePower: 1.18,
        stumbled: false,
        label: 'LEGENDEN-WALKOUT! +15° & BEAST-MODUS!',
        color: '#fde047'
      };
    }
    if (score >= 0.44) {
      return {
        score,
        bonusAngle: 4,
        staminaStart: 1.0,
        hypeTimer: 1.5,
        hypePower: 1.06,
        stumbled: false,
        label: 'SOLIDER EINLAUF! +4° Start-Bonus',
        color: '#34d399'
      };
    }

    const funnyStumbles = [
      'STOLPERER AM KABEL! -12° 😅',
      'GRIFF VERGESSEN! -12° 😂',
      'SCHNÜRSENKEL OFFEN! -12° 🤦'
    ];
    return {
      score,
      bonusAngle: -12,
      staminaStart: 0.78,
      hypeTimer: 0,
      hypePower: 1.0,
      stumbled: true,
      label: funnyStumbles[Math.floor(Math.random() * funnyStumbles.length)],
      color: '#ef4444'
    };
  }

  step(dt) {
    if (!this.active) return;

    this.beatPulse = Math.max(0, this.beatPulse - dt * 4.5);
    this.laneFlash.left = Math.max(0, this.laneFlash.left - dt * 5.2);
    this.laneFlash.right = Math.max(0, this.laneFlash.right - dt * 5.2);
    if (this.lastJudgement) {
      this.lastJudgement.life -= dt;
      if (this.lastJudgement.life <= 0) this.lastJudgement = null;
    }

    if (this.result) {
      this.resultTimer -= dt;
      this.render();
      if (this.resultTimer <= 0) {
        this.active = false;
        const r = this.result;
        const cb = this.onDone;
        this.onDone = null;
        if (cb) cb(r);
      }
      return;
    }

    this.time += dt;

    while (this.nextBeatIdx < this.beats.length && this.time >= this.beats[this.nextBeatIdx].time) {
      const b = this.beats[this.nextBeatIdx];
      this.nextBeatIdx += 1;
      this.beatPulse = b.accent ? 1.0 : 0.65;
      sound.playWalkoutBeat(b.accent);
    }

    const missWin = this.mode === 'hard' ? 0.19 : 0.26;
    for (const n of this.notes) {
      if (n.state === 'pending' && this.time > n.time + missWin) {
        n.state = 'miss';
        this.misses += 1;
        this.combo = 0;
        this.lastJudgement = { text: 'VERPASST!', color: '#f87171', lane: n.lane, life: 0.40 };
      }
    }

    if (this.time >= this.duration) {
      this.result = this._computeResult();
      this.resultTimer = 1.45;
      if (this.result.stumbled) sound.playWalkoutStumble();
      else sound.playWalkoutHype();
    }

    this.render();
  }

  render() {
    const ctx = this.ctx;
    const w = this.w || 390;
    const h = this.h || 844;
    ctx.save();
    ctx.clearRect(0, 0, w, h);

    // Subtle dark beat backdrop (lets live arena & fighters pump behind!)
    const grad = ctx.createLinearGradient(0, 0, 0, h);
    grad.addColorStop(0, 'rgba(6, 10, 20, 0.28)');
    grad.addColorStop(0.55, 'rgba(6, 10, 20, 0.46)');
    grad.addColorStop(1, 'rgba(4, 7, 15, 0.80)');
    ctx.fillStyle = grad;
    ctx.fillRect(0, 0, w, h);

    // Top spotlight flash ring pulsing to beat
    if (this.beatPulse > 0.05) {
      const pulseR = Math.min(w, h) * (0.28 + this.beatPulse * 0.16);
      const pg = ctx.createRadialGradient(w / 2, h * 0.30, 8, w / 2, h * 0.30, pulseR);
      pg.addColorStop(0, `rgba(251, 191, 36, ${this.beatPulse * 0.26})`);
      pg.addColorStop(1, 'rgba(251, 191, 36, 0)');
      ctx.fillStyle = pg;
      ctx.fillRect(0, 0, w, h);
    }

    // Track geometry (2 crisp Guitar-Hero style vertical lanes)
    const laneTop = Math.max(96, h * 0.16);
    const hitY = h * 0.77;
    const laneSpan = hitY - laneTop;
    const lookAhead = 1.15; // seconds visible
    const laneOffset = Math.min(120, w * 0.23);
    const laneW = Math.min(82, w * 0.21);
    const lanes = {
      left: { x: w / 2 - laneOffset, color: '#38bdf8', label: 'LINKS', key: 'A / ←' },
      right: { x: w / 2 + laneOffset, color: '#fbbf24', label: 'RECHTS', key: 'D / →' }
    };

    // Draw lanes
    for (const [id, ln] of Object.entries(lanes)) {
      const flash = this.laneFlash[id];
      const lg = ctx.createLinearGradient(0, laneTop, 0, hitY + 26);
      lg.addColorStop(0, 'rgba(15, 23, 42, 0.12)');
      lg.addColorStop(0.85, flash > 0.05 ? (id === 'left' ? `rgba(56,189,248,${0.25 + flash * 0.3})` : `rgba(251,191,36,${0.25 + flash * 0.3})`) : 'rgba(15, 23, 42, 0.62)');
      lg.addColorStop(1, 'rgba(7, 11, 20, 0.85)');

      ctx.fillStyle = lg;
      ctx.beginPath();
      ctx.roundRect(ln.x - laneW / 2, laneTop, laneW, laneSpan + 28, 16);
      ctx.fill();

      ctx.strokeStyle = flash > 0.1 ? ln.color : 'rgba(255, 255, 255, 0.20)';
      ctx.lineWidth = flash > 0.1 ? 2.5 : 1.4;
      ctx.stroke();

      // Hit target circle
      const targetR = Math.min(28, laneW * 0.37) + flash * 4;
      ctx.beginPath();
      ctx.arc(ln.x, hitY, targetR, 0, Math.PI * 2);
      ctx.fillStyle = flash > 0.1 ? `${ln.color}55` : 'rgba(255, 255, 255, 0.08)';
      ctx.fill();
      ctx.lineWidth = 3;
      ctx.strokeStyle = ln.color;
      ctx.stroke();

      ctx.font = '800 10px system-ui, sans-serif';
      ctx.fillStyle = 'rgba(248, 250, 252, 0.84)';
      ctx.textAlign = 'center';
      ctx.fillText(ln.label, ln.x, hitY + targetR + 18);
      ctx.font = '700 9px ui-monospace, monospace';
      ctx.fillStyle = 'rgba(148, 163, 184, 0.82)';
      ctx.fillText(ln.key, ln.x, hitY + targetR + 30);
    }

    // Draw falling beat notes
    for (const n of this.notes) {
      if (n.state !== 'pending') continue;
      const dt = n.time - this.time;
      if (dt > lookAhead || dt < -0.22) continue;

      const ln = lanes[n.lane];
      const frac = 1 - dt / lookAhead; // 0 top .. 1 at hitY
      const ny = laneTop + frac * laneSpan;
      const r = 16 + Math.max(0, frac) * 11;
      const alpha = Math.max(0, Math.min(1, frac * 3.5));

      ctx.save();
      ctx.globalAlpha = alpha;
      ctx.shadowColor = ln.color;
      ctx.shadowBlur = 14;
      ctx.beginPath();
      ctx.arc(ln.x, ny, r, 0, Math.PI * 2);
      ctx.fillStyle = ln.color;
      ctx.fill();
      ctx.lineWidth = 2.5;
      ctx.strokeStyle = '#ffffff';
      ctx.stroke();

      // Inner punch icon (chevron)
      ctx.shadowBlur = 0;
      ctx.strokeStyle = '#07101c';
      ctx.lineWidth = 3;
      ctx.lineCap = 'round';
      ctx.beginPath();
      if (n.lane === 'left') {
        ctx.moveTo(ln.x + 5, ny - 6);
        ctx.lineTo(ln.x - 5, ny);
        ctx.lineTo(ln.x + 5, ny + 6);
      } else {
        ctx.moveTo(ln.x - 5, ny - 6);
        ctx.lineTo(ln.x + 5, ny);
        ctx.lineTo(ln.x - 5, ny + 6);
      }
      ctx.stroke();
      ctx.restore();
    }

    // Header badge
    ctx.textAlign = 'center';
    ctx.font = '900 18px system-ui, sans-serif';
    ctx.strokeStyle = '#050810';
    ctx.lineWidth = 4;
    const title = this.mode === 'hard' ? '🥊 WALKOUT · SCHWER' : '🥊 WALKOUT · LEICHT';
    ctx.strokeText(title, w / 2, laneTop - 32);
    ctx.fillStyle = '#fde047';
    ctx.fillText(title, w / 2, laneTop - 32);

    ctx.font = '700 12px system-ui, sans-serif';
    ctx.fillStyle = 'rgba(226, 232, 240, 0.92)';
    const sub = this.combo > 1 ? `🔥 COMBO ×${this.combo} · ${this.hits}/${this.notes.length}` : 'Im Takt links & rechts tippen!';
    ctx.fillText(sub, w / 2, laneTop - 13);

    // Floating judgement pop
    if (this.lastJudgement && !this.result) {
      const ln = lanes[this.lastJudgement.lane];
      const lift = (1 - this.lastJudgement.life / 0.52) * 32;
      ctx.globalAlpha = Math.max(0, Math.min(1, this.lastJudgement.life * 2.5));
      ctx.font = '900 15px system-ui, sans-serif';
      ctx.strokeStyle = '#050810';
      ctx.lineWidth = 4;
      ctx.strokeText(this.lastJudgement.text, ln.x, hitY - 40 - lift);
      ctx.fillStyle = this.lastJudgement.color;
      ctx.fillText(this.lastJudgement.text, ln.x, hitY - 40 - lift);
      ctx.globalAlpha = 1;
    }

    // End Result Card banner
    if (this.result) {
      ctx.save();
      ctx.translate(w / 2, h * 0.44);
      const scale = this.result.stumbled ? 1 + Math.sin(this.resultTimer * 28) * 0.04 : 1.05;
      ctx.scale(scale, scale);
      ctx.fillStyle = 'rgba(6, 11, 22, 0.92)';
      ctx.strokeStyle = this.result.color;
      ctx.lineWidth = 3;
      const bw = Math.min(w - 28, 360);
      ctx.beginPath();
      ctx.roundRect(-bw / 2, -48, bw, 96, 18);
      ctx.fill();
      ctx.stroke();

      ctx.font = '900 22px system-ui, sans-serif';
      ctx.fillStyle = this.result.color;
      ctx.fillText(
        this.result.stumbled ? 'UPS! STOLPER-PATZER!' : `${Math.round(this.result.score * 100)}% TREFFER!`,
        0,
        -10
      );
      ctx.font = '800 13px system-ui, sans-serif';
      ctx.fillStyle = '#f8fafc';
      ctx.fillText(this.result.label, 0, 18);
      ctx.restore();
    }

    ctx.restore();
  }
}
