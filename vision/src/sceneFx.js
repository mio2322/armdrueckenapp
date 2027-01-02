// Living Fight Scene Renderer ("Weg vom Standbild!")
// Drives camera tilt/zoom/breathing on #cameraRig AND paints image-locked sweat beads,
// throbbing manga veins, red face heat flush, rising steam puffs, clasped-hand clash sparks,
// spotlight sweeps, ambient arena dust, crowd camera flashes, comic impact stamps & finish slam!

import { SCENE_ANCHORS } from './config.js?v=20270102v1';

function clamp(v, min, max) {
  return Math.max(min, Math.min(max, v));
}

// Computes exact viewport pixel position of an image-normalized point (ix, iy) under CSS background-size: cover
function projectCoverPoint(ix, iy, vw, vh, anchor) {
  const imgRatio = anchor.natW / anchor.natH;
  const viewRatio = vw / vh;
  let drawW, drawH;
  if (viewRatio > imgRatio) {
    drawW = vw;
    drawH = vw / imgRatio;
  } else {
    drawH = vh;
    drawW = vh * imgRatio;
  }
  const offX = (vw - drawW) * anchor.posX;
  const offY = (vh - drawH) * anchor.posY;
  return { x: offX + ix * drawW, y: offY + iy * drawH, scale: drawW / anchor.natW };
}

export class SceneFxRenderer {
  constructor(canvas, cameraRigEl, bgSceneEl) {
    this.canvas = canvas;
    this.ctx = canvas.getContext('2d');
    this.cameraRig = cameraRigEl;
    this.bgScene = bgSceneEl;

    this.w = 390;
    this.h = 844;
    this.dpr = 1;
    this.isPortrait = true;

    this.sweat = [];
    this.steam = [];
    this.clashSparks = [];
    this.dust = [];
    this.crowdFlashes = [];
    this.shockwaves = [];
    this.stamps = [];

    this._time = 0;
    this._zoomCurrent = 1.06;
    this._tiltCurrent = 0;
    this._shiftXCurrent = 0;
    this._shiftYCurrent = 0;
    this._lastStampCount = 0;

    for (let i = 0; i < 24; i++) {
      this.dust.push({
        x: Math.random(),
        y: Math.random() * 0.68,
        r: 1.0 + Math.random() * 2.0,
        vx: (Math.random() - 0.5) * 0.012,
        vy: -0.008 - Math.random() * 0.012,
        a: 0.16 + Math.random() * 0.34,
        phase: Math.random() * Math.PI * 2
      });
    }
  }

  resize(isPortrait) {
    this.isPortrait = isPortrait;
    this.dpr = Math.min(window.devicePixelRatio || 1, 2);
    const rect = this.canvas.getBoundingClientRect();
    this.w = Math.max(280, Math.floor(rect.width || window.innerWidth));
    this.h = Math.max(240, Math.floor(rect.height || window.innerHeight));
    this.canvas.width = Math.floor(this.w * this.dpr);
    this.canvas.height = Math.floor(this.h * this.dpr);
    this.ctx.setTransform(this.dpr, 0, 0, this.dpr, 0, 0);
  }

  spawnStamp(text, color = '#fde047', sub = '') {
    // Keep only the newest manga stamp so simultaneous hits never stack unreadably
    this.stamps = [{
      text,
      sub,
      color,
      rot: (Math.random() - 0.5) * 0.24,
      life: 0.92,
      maxLife: 0.92
    }];
    this.shockwaves.push({
      r: 12,
      maxR: Math.min(this.w, this.h) * 0.42,
      color,
      life: 0.44,
      maxLife: 0.44
    });
  }

  updateAndRender(dt, engine, livingEnabled, walkoutBeatPulse = 0) {
    this._time += dt;
    const t = this._time;

    if (!livingEnabled) {
      if (this.cameraRig) {
        this.cameraRig.style.transform = 'translate3d(0,0,0) scale(1) rotate(0deg)';
      }
      this.ctx.clearRect(0, 0, this.w, this.h);
      return;
    }

    const anchor = this.isPortrait ? SCENE_ANCHORS.portrait : SCENE_ANCHORS.landscape;
    const leftHead = projectCoverPoint(anchor.leftHead.x, anchor.leftHead.y, this.w, this.h, anchor);
    const leftArm = projectCoverPoint(anchor.leftArm.x, anchor.leftArm.y, this.w, this.h, anchor);
    const rightHead = projectCoverPoint(anchor.rightHead.x, anchor.rightHead.y, this.w, this.h, anchor);
    const rightArm = projectCoverPoint(anchor.rightArm.x, anchor.rightArm.y, this.w, this.h, anchor);
    const hands = projectCoverPoint(anchor.hands.x, anchor.hands.y, this.w, this.h, anchor);

    // Pull pending comic stamps from engine queue
    while (engine.sceneStampQueue && engine.sceneStampQueue.length > 0) {
      const s = engine.sceneStampQueue.shift();
      this.spawnStamp(s.text, s.color, s.sub);
    }

    // 1. Dynamic Camera Rig (zoom, lean tilt, breathing, impact punch, walkout beat bounce!)
    const angNorm = clamp(engine.armAngle / 90, -1, 1);
    const absAng = Math.abs(angNorm);
    const strain = clamp(Math.max(1 - engine.playerStamina, 1 - engine.aiStamina, absAng * 0.8), 0, 1);

    const breathe = Math.sin(t * (2.0 + strain * 2.2)) * (0.008 + strain * 0.008);
    const impactZoom = engine.speedlinesTimer > 0 ? 0.048 * (engine.speedlinesTimer / 0.28) : 0;
    const finishZoom = engine.finished ? 0.10 : 0;
    const walkoutKick = walkoutBeatPulse * 0.036;

    const targetZoom = 1.07 + absAng * 0.085 + breathe + impactZoom + finishZoom + walkoutKick;
    const targetTilt = -angNorm * 3.8 + Math.sin(t * 1.4) * 0.35 + (engine.hookCrankActive ? Math.sin(t * 11) * 1.1 : 0);
    const targetShiftX = -angNorm * (this.isPortrait ? 18 : 26);
    const targetShiftY = (this.isPortrait ? -4 : 0) + (walkoutBeatPulse * -6);

    const smooth = Math.min(1, dt * 8.5);
    this._zoomCurrent += (targetZoom - this._zoomCurrent) * smooth;
    this._tiltCurrent += (targetTilt - this._tiltCurrent) * smooth;
    this._shiftXCurrent += (targetShiftX - this._shiftXCurrent) * smooth;
    this._shiftYCurrent += (targetShiftY - this._shiftYCurrent) * smooth;

    const sx = engine.shake > 0.2 ? (Math.random() - 0.5) * engine.shake * 0.9 : 0;
    const sy = engine.shake > 0.2 ? (Math.random() - 0.5) * engine.shake * 0.9 : 0;

    if (this.cameraRig) {
      this.cameraRig.style.transform = `translate3d(${(this._shiftXCurrent + sx).toFixed(1)}px, ${(this._shiftYCurrent + sy).toFixed(1)}px, 0) scale(${this._zoomCurrent.toFixed(4)}) rotate(${this._tiltCurrent.toFixed(2)}deg)`;
    }

    // 2. Spawn fighter diegetic particles (sweat, steam, sparks, crowd flashes)
    const p1Fatigue = clamp(1 - engine.playerStamina + (angNorm < -0.35 ? 0.25 : 0), 0, 1);
    const p2Fatigue = clamp(1 - engine.aiStamina + (angNorm > 0.35 ? 0.25 : 0), 0, 1);

    if (Math.random() < (0.04 + p1Fatigue * 0.34)) {
      this.sweat.push({
        x: leftHead.x + (Math.random() - 0.5) * 44 * leftHead.scale,
        y: leftHead.y + (Math.random() - 0.6) * 32 * leftHead.scale,
        vx: -24 - Math.random() * 68,
        vy: -40 - Math.random() * 62,
        r: 2.0 + Math.random() * 2.4,
        life: 0.58 + Math.random() * 0.35,
        maxLife: 0.93
      });
    }
    if (Math.random() < (0.04 + p2Fatigue * 0.34)) {
      this.sweat.push({
        x: rightHead.x + (Math.random() - 0.5) * 44 * rightHead.scale,
        y: rightHead.y + (Math.random() - 0.6) * 32 * rightHead.scale,
        vx: 24 + Math.random() * 68,
        vy: -40 - Math.random() * 62,
        r: 2.0 + Math.random() * 2.4,
        life: 0.58 + Math.random() * 0.35,
        maxLife: 0.93
      });
    }

    if (p1Fatigue > 0.42 && Math.random() < p1Fatigue * 0.16) {
      this.steam.push({
        x: leftHead.x + (Math.random() - 0.5) * 32,
        y: leftHead.y - 18,
        vx: (Math.random() - 0.5) * 14,
        vy: -24 - Math.random() * 22,
        r: 7 + Math.random() * 8,
        life: 0.95,
        maxLife: 0.95
      });
    }
    if (p2Fatigue > 0.42 && Math.random() < p2Fatigue * 0.16) {
      this.steam.push({
        x: rightHead.x + (Math.random() - 0.5) * 32,
        y: rightHead.y - 18,
        vx: (Math.random() - 0.5) * 14,
        vy: -24 - Math.random() * 22,
        r: 7 + Math.random() * 8,
        life: 0.95,
        maxLife: 0.95
      });
    }

    const sparkRate = engine.hookCrankActive ? 0.65 : engine.centerGatePressure !== 0 ? 0.5 : 0.14 + absAng * 0.36;
    if (Math.random() < sparkRate) {
      const a = Math.random() * Math.PI * 2;
      const spd = 48 + Math.random() * 140;
      const col = engine.hookCrankActive
        ? '#c084fc'
        : engine.kingsMoveActive
          ? '#fde047'
          : angNorm > 0.18
            ? '#38bdf8'
            : angNorm < -0.18
              ? '#ef4444'
              : '#fde047';
      this.clashSparks.push({
        x: hands.x + (Math.random() - 0.5) * 18,
        y: hands.y + (Math.random() - 0.5) * 16,
        vx: Math.cos(a) * spd,
        vy: Math.sin(a) * spd - 16,
        color: col,
        life: 0.24 + Math.random() * 0.20,
        maxLife: 0.44
      });
    }

    if (Math.random() < (0.045 + walkoutBeatPulse * 0.25 + (engine.finished ? 0.3 : 0))) {
      this.crowdFlashes.push({
        x: (0.05 + Math.random() * 0.90) * this.w,
        y: (this.isPortrait ? 0.31 + Math.random() * 0.14 : 0.26 + Math.random() * 0.32) * this.h,
        r: 12 + Math.random() * 20,
        life: 0.24,
        maxLife: 0.24
      });
    }

    // 3. Draw on #fxSceneCanvas
    const ctx = this.ctx;
    ctx.save();
    ctx.clearRect(0, 0, this.w, this.h);

    // Sweeping warm/cyan arena spotlights
    this._drawSpotlights(ctx, t, absAng, walkoutBeatPulse, engine);

    // Crowd camera flashes
    for (let i = this.crowdFlashes.length - 1; i >= 0; i--) {
      const f = this.crowdFlashes[i];
      f.life -= dt;
      if (f.life <= 0) {
        this.crowdFlashes.splice(i, 1);
        continue;
      }
      const a = clamp(f.life / f.maxLife, 0, 1);
      const fg = ctx.createRadialGradient(f.x, f.y, 1, f.x, f.y, f.r);
      fg.addColorStop(0, `rgba(255,255,255,${a * 0.85})`);
      fg.addColorStop(1, 'rgba(255,255,255,0)');
      ctx.fillStyle = fg;
      ctx.beginPath();
      ctx.arc(f.x, f.y, f.r, 0, Math.PI * 2);
      ctx.fill();
    }

    // Ambient floating dust motes
    for (const d of this.dust) {
      d.x = (d.x + d.vx * dt + 1) % 1;
      d.y = d.y + d.vy * dt;
      if (d.y < 0.02) d.y = 0.66;
      const tw = 0.6 + 0.4 * Math.sin(t * 2.4 + d.phase);
      ctx.fillStyle = `rgba(254, 240, 199, ${d.a * tw})`;
      ctx.beginPath();
      ctx.arc(d.x * this.w, d.y * this.h, d.r, 0, Math.PI * 2);
      ctx.fill();
    }

    // Red head heat flush & shimmering waves on fatigued fighters
    this._drawHeatFlush(ctx, leftHead, p1Fatigue, t, '#ef4444');
    this._drawHeatFlush(ctx, rightHead, p2Fatigue, t, '#f97316');

    // Steam puffs rising from hot heads
    for (let i = this.steam.length - 1; i >= 0; i--) {
      const s = this.steam[i];
      s.life -= dt;
      s.x += s.vx * dt;
      s.y += s.vy * dt;
      s.r += dt * 10;
      if (s.life <= 0) {
        this.steam.splice(i, 1);
        continue;
      }
      const a = clamp(s.life / s.maxLife, 0, 1) * 0.34;
      const sg = ctx.createRadialGradient(s.x, s.y, 1, s.x, s.y, s.r);
      sg.addColorStop(0, `rgba(255,255,255,${a})`);
      sg.addColorStop(1, 'rgba(255,255,255,0)');
      ctx.fillStyle = sg;
      ctx.beginPath();
      ctx.arc(s.x, s.y, s.r, 0, Math.PI * 2);
      ctx.fill();
    }

    // Throbbing manga veins (💢 + forearm vascular pulse!)
    if (p1Fatigue > 0.34 || angNorm < -0.25 || engine.hookCrankActive) {
      this._drawMangaVein(ctx, leftHead.x - 16 * leftHead.scale, leftHead.y - 34 * leftHead.scale, p1Fatigue, t, 1.0);
      this._drawArmVeinPulse(ctx, leftArm.x, leftArm.y, p1Fatigue, t);
    }
    if (p2Fatigue > 0.34 || angNorm > 0.25 || engine.hookCrankActive) {
      this._drawMangaVein(ctx, rightHead.x + 18 * rightHead.scale, rightHead.y - 40 * rightHead.scale, p2Fatigue, t + 1.1, 1.1);
      this._drawArmVeinPulse(ctx, rightArm.x, rightArm.y, p2Fatigue, t + 0.7);
    }

    // Sweat beads flying off faces
    for (let i = this.sweat.length - 1; i >= 0; i--) {
      const sw = this.sweat[i];
      sw.life -= dt;
      sw.vy += 240 * dt;
      sw.x += sw.vx * dt;
      sw.y += sw.vy * dt;
      if (sw.life <= 0) {
        this.sweat.splice(i, 1);
        continue;
      }
      const a = clamp(sw.life / sw.maxLife, 0, 1);
      ctx.save();
      ctx.globalAlpha = a * 0.88;
      ctx.translate(sw.x, sw.y);
      ctx.rotate(Math.atan2(sw.vy, sw.vx));
      ctx.fillStyle = '#e0f2fe';
      ctx.strokeStyle = '#38bdf8';
      ctx.lineWidth = 0.8;
      ctx.beginPath();
      ctx.ellipse(0, 0, sw.r * 1.65, sw.r * 0.78, 0, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();
      ctx.restore();
    }

    // Clasped-hands live pressure core glow + sparks
    const coreColor = engine.hookCrankActive
      ? 'rgba(192,132,252,0.75)'
      : engine.kingsMoveActive
        ? 'rgba(253,224,71,0.78)'
        : angNorm > 0.16
          ? 'rgba(56,189,248,0.68)'
          : angNorm < -0.16
            ? 'rgba(239,68,68,0.68)'
            : 'rgba(251,191,36,0.45)';
    const coreR = (26 + absAng * 32 + Math.sin(t * 22) * 6 + (engine.hookCrankActive ? 18 : 0)) * hands.scale;
    const cg = ctx.createRadialGradient(hands.x, hands.y, 2, hands.x, hands.y, coreR);
    cg.addColorStop(0, coreColor);
    cg.addColorStop(1, 'rgba(0,0,0,0)');
    ctx.fillStyle = cg;
    ctx.beginPath();
    ctx.arc(hands.x, hands.y, coreR, 0, Math.PI * 2);
    ctx.fill();

    for (let i = this.clashSparks.length - 1; i >= 0; i--) {
      const sp = this.clashSparks[i];
      sp.life -= dt;
      sp.x += sp.vx * dt;
      sp.y += sp.vy * dt;
      sp.vx *= 0.90;
      sp.vy *= 0.90;
      if (sp.life <= 0) {
        this.clashSparks.splice(i, 1);
        continue;
      }
      const a = clamp(sp.life / sp.maxLife, 0, 1);
      ctx.save();
      ctx.globalAlpha = a;
      ctx.strokeStyle = sp.color;
      ctx.lineWidth = 2.4;
      ctx.lineCap = 'round';
      ctx.beginPath();
      ctx.moveTo(sp.x, sp.y);
      ctx.lineTo(sp.x - sp.vx * 0.045, sp.y - sp.vy * 0.045);
      ctx.stroke();
      ctx.restore();
    }

    // Expanding shockwave rings from clasped hands
    for (let i = this.shockwaves.length - 1; i >= 0; i--) {
      const sw = this.shockwaves[i];
      sw.life -= dt;
      if (sw.life <= 0) {
        this.shockwaves.splice(i, 1);
        continue;
      }
      const prog = 1 - sw.life / sw.maxLife;
      const r = sw.r + prog * sw.maxR;
      ctx.save();
      ctx.globalAlpha = (1 - prog) * 0.85;
      ctx.strokeStyle = sw.color;
      ctx.lineWidth = 6 * (1 - prog) + 1.5;
      ctx.beginPath();
      ctx.arc(hands.x, hands.y, r, 0, Math.PI * 2);
      ctx.stroke();
      ctx.restore();
    }

    // Dramatic Finish Vignette & Comic Action Stamps
    if (engine.finished) {
      const col = engine.winner === 'player' ? 'rgba(34, 197, 94, 0.32)' : 'rgba(239, 68, 68, 0.36)';
      const vg = ctx.createRadialGradient(this.w / 2, hands.y, 40, this.w / 2, hands.y, Math.max(this.w, this.h) * 0.72);
      vg.addColorStop(0, 'rgba(0,0,0,0)');
      vg.addColorStop(1, col);
      ctx.fillStyle = vg;
      ctx.fillRect(0, 0, this.w, this.h);
    }

    for (let i = this.stamps.length - 1; i >= 0; i--) {
      const st = this.stamps[i];
      st.life -= dt;
      if (st.life <= 0) {
        this.stamps.splice(i, 1);
        continue;
      }
      const prog = 1 - st.life / st.maxLife;
      const pop = prog < 0.16 ? 1.55 - (prog / 0.16) * 0.55 : 1.0 + prog * 0.08;
      const alpha = prog > 0.65 ? 1 - (prog - 0.65) / 0.35 : 1;

      ctx.save();
      ctx.globalAlpha = clamp(alpha, 0, 1);
      ctx.translate(hands.x, hands.y - (this.isPortrait ? 86 : 64) - prog * 18);
      ctx.rotate(st.rot);
      ctx.scale(pop, pop);

      ctx.font = '900 32px system-ui, -apple-system, sans-serif';
      ctx.textAlign = 'center';
      ctx.lineJoin = 'round';
      ctx.strokeStyle = '#050810';
      ctx.lineWidth = 8;
      ctx.strokeText(st.text, 0, 0);
      ctx.fillStyle = st.color;
      ctx.fillText(st.text, 0, 0);
      if (st.sub) {
        ctx.font = '900 13px system-ui, sans-serif';
        ctx.lineWidth = 4;
        ctx.strokeText(st.sub, 0, 22);
        ctx.fillStyle = '#ffffff';
        ctx.fillText(st.sub, 0, 22);
      }
      ctx.restore();
    }

    ctx.restore();
  }

  _drawSpotlights(ctx, t, absAng, beatPulse, engine) {
    const beamAlpha = 0.055 + absAng * 0.055 + beatPulse * 0.09;
    const sweepL = Math.sin(t * 0.9) * 0.18;
    const sweepR = Math.cos(t * 0.8 + 1.0) * 0.18;

    ctx.save();
    ctx.globalCompositeOperation = 'screen';

    // Left cool spotlight beam
    const bl = ctx.createLinearGradient(0, 0, this.w * (0.45 + sweepL), this.h * 0.56);
    bl.addColorStop(0, engine.hookCrankActive ? `rgba(192,132,252,${beamAlpha * 1.4})` : `rgba(56,189,248,${beamAlpha})`);
    bl.addColorStop(1, 'rgba(56,189,248,0)');
    ctx.fillStyle = bl;
    ctx.beginPath();
    ctx.moveTo(this.w * 0.12, 0);
    ctx.lineTo(this.w * 0.24, 0);
    ctx.lineTo(this.w * (0.62 + sweepL), this.h * 0.62);
    ctx.lineTo(this.w * (0.28 + sweepL), this.h * 0.62);
    ctx.closePath();
    ctx.fill();

    // Right warm spotlight beam
    const br = ctx.createLinearGradient(this.w, 0, this.w * (0.55 + sweepR), this.h * 0.56);
    br.addColorStop(0, `rgba(251,191,36,${beamAlpha})`);
    br.addColorStop(1, 'rgba(251,191,36,0)');
    ctx.fillStyle = br;
    ctx.beginPath();
    ctx.moveTo(this.w * 0.76, 0);
    ctx.lineTo(this.w * 0.88, 0);
    ctx.lineTo(this.w * (0.72 + sweepR), this.h * 0.62);
    ctx.lineTo(this.w * (0.38 + sweepR), this.h * 0.62);
    ctx.closePath();
    ctx.fill();

    ctx.restore();
  }

  _drawHeatFlush(ctx, head, fatigue, t, color) {
    if (fatigue < 0.25) return;
    const pulse = 0.72 + 0.28 * Math.sin(t * (7 + fatigue * 8));
    const r = 46 * head.scale;
    ctx.save();
    const a = clamp((fatigue - 0.25) / 0.75, 0, 1) * 0.42 * pulse;
    const g = ctx.createRadialGradient(head.x, head.y, 4, head.x, head.y, r);
    g.addColorStop(0, color === '#ef4444' ? `rgba(239,68,68,${a})` : `rgba(249,115,22,${a})`);
    g.addColorStop(1, 'rgba(239,68,68,0)');
    ctx.fillStyle = g;
    ctx.beginPath();
    ctx.arc(head.x, head.y, r, 0, Math.PI * 2);
    ctx.fill();

    // Subtle rising heat shimmer lines above very exhausted fighter
    if (fatigue > 0.62) {
      ctx.strokeStyle = `rgba(254, 202, 202, ${a * 0.9})`;
      ctx.lineWidth = 1.6;
      for (let i = -1; i <= 1; i++) {
        ctx.beginPath();
        const bx = head.x + i * 16 * head.scale;
        const by = head.y - 28 * head.scale;
        ctx.moveTo(bx, by);
        ctx.quadraticCurveTo(bx + Math.sin(t * 14 + i) * 5, by - 14, bx - Math.sin(t * 14 + i) * 4, by - 26);
        ctx.stroke();
      }
    }
    ctx.restore();
  }

  _drawMangaVein(ctx, x, y, intensity, t, scale = 1) {
    const pulse = 0.85 + Math.sin(t * 15) * 0.22;
    const s = 9 * scale * pulse;
    ctx.save();
    ctx.translate(x, y);
    ctx.globalAlpha = clamp((intensity - 0.20) * 1.4, 0.35, 0.96);
    ctx.strokeStyle = '#ef4444';
    ctx.lineWidth = 2.6;
    ctx.lineCap = 'round';
    for (let i = 0; i < 4; i++) {
      ctx.rotate(Math.PI / 2);
      ctx.beginPath();
      ctx.moveTo(s * 0.35, -s * 0.95);
      ctx.quadraticCurveTo(s * 0.35, -s * 0.35, s * 0.95, -s * 0.35);
      ctx.stroke();
    }
    ctx.restore();
  }

  _drawArmVeinPulse(ctx, x, y, fatigue, t) {
    const pulse = 0.5 + 0.5 * Math.sin(t * 13);
    ctx.save();
    ctx.globalAlpha = clamp(fatigue * 0.55 * pulse, 0, 0.58);
    ctx.strokeStyle = '#dc2626';
    ctx.lineWidth = 2.0;
    ctx.lineCap = 'round';
    ctx.beginPath();
    ctx.moveTo(x - 16, y - 6);
    ctx.lineTo(x - 4, y + 1);
    ctx.lineTo(x + 8, y - 4);
    ctx.lineTo(x + 17, y + 5);
    ctx.moveTo(x - 4, y + 1);
    ctx.lineTo(x + 1, y + 11);
    ctx.stroke();
    ctx.restore();
  }
}
