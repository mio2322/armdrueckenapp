import { MOVES_16X9 } from './engine16x9.js';

function clamp(v, min, max) {
  return Math.max(min, Math.min(max, v));
}

export class Renderer16x9 {
  constructor(stageCanvas, handCanvas) {
    this.stageCanvas = stageCanvas;
    this.sctx = stageCanvas.getContext('2d');
    this.handCanvas = handCanvas;
    this.hctx = handCanvas.getContext('2d');

    this.width = 960;
    this.height = 540;
    this.dpr = Math.min(window.devicePixelRatio || 1, 2);

    this.layout = {
      leftPad: { cx: 100, cy: 400, r: 64 },
      rightPad: { cx: 860, cy: 400, r: 64 },
      leftView: { cx: 360, cy: 400, r: 78 },
      rightView: { cx: 600, cy: 400, r: 78 },
      btnSize: 44,
      gapPx: 14
    };
  }

  resize() {
    this.dpr = Math.min(window.devicePixelRatio || 1, 2);

    const sRect = this.stageCanvas.getBoundingClientRect();
    this.width = Math.max(320, Math.floor(sRect.width));
    this.height = Math.max(220, Math.floor(sRect.height));
    this.stageCanvas.width = Math.floor(this.width * this.dpr);
    this.stageCanvas.height = Math.floor(this.height * this.dpr);
    this.sctx.setTransform(this.dpr, 0, 0, this.dpr, 0, 0);

    const hRect = this.handCanvas.getBoundingClientRect();
    this.handW = Math.max(96, Math.floor(hRect.width));
    this.handH = Math.max(72, Math.floor(hRect.height));
    this.handCanvas.width = Math.floor(this.handW * this.dpr);
    this.handCanvas.height = Math.floor(this.handH * this.dpr);
    this.hctx.setTransform(this.dpr, 0, 0, this.dpr, 0, 0);

    this._computeLayout();
    return this.layout;
  }

  _computeLayout() {
    const w = this.width;
    const h = this.height;
    const minDim = Math.min(w, h);

    // 4-circle landscape layout:
    // [Outer Left Thumb Pad] --- [Center-Left Sight] [Center-Right Sight] --- [Outer Right Thumb Pad]
    // Outer pads are compact for blind thumb steering; center sight circles are larger & 100% finger-free!
    const edgePadX = clamp(w * 0.022, 10, 26);
    const bottomPadY = clamp(h * 0.042, 10, 24);
    const centerGap = clamp(w * 0.022, 12, 26);
    const sideGap = clamp(w * 0.026, 14, 34);

    // Solve radii so 2*padR + 2*viewR + gaps fit comfortably across width
    const usableHalfW = w / 2 - edgePadX - centerGap / 2 - sideGap;
    const ratioViewToPad = 1.12; // center sight circles slightly bigger than outer pads!
    const maxPadRByW = usableHalfW / (2 * (1 + ratioViewToPad));
    const maxPadRByH = h * 0.195;
    const padR = clamp(Math.min(maxPadRByW, maxPadRByH), 46, 86);
    const viewR = clamp(Math.min(padR * ratioViewToPad, h * 0.225), 52, 98);

    const leftPadCx = edgePadX + padR;
    const rightPadCx = w - edgePadX - padR;
    const padCy = h - bottomPadY - padR;

    const leftViewCx = w / 2 - centerGap / 2 - viewR;
    const rightViewCx = w / 2 + centerGap / 2 + viewR;
    const viewCy = h - bottomPadY - viewR;

    // 3+3 buttons tightly arched ABOVE the outer pads (taking ZERO center space!)
    const btnSize = clamp(Math.round(minDim * 0.106), 40, 52);
    const gapPx = clamp(Math.round(minDim * 0.032), 14, 18);

    this.layout = {
      leftPad: { cx: leftPadCx, cy: padCy, r: padR },
      rightPad: { cx: rightPadCx, cy: padCy, r: padR },
      leftView: { cx: leftViewCx, cy: viewCy, r: viewR },
      rightView: { cx: rightViewCx, cy: viewCy, r: viewR },
      btnSize,
      gapPx
    };
  }

  // Exact pixel positions for the 3+3 mirrored buttons tightly ABOVE the outer thumb pads!
  // Zero intrusion into the center space between pads!
  getArcButtonPositions() {
    const { leftPad, rightPad, btnSize, gapPx } = this.layout;
    const orbitR = leftPad.r + gapPx + btnSize * 0.5;
    const halfBtn = btnSize * 0.5 + 6;
    const topSafeY = Math.max(70, this.height * 0.19);

    // Compact fan tightly above each outer pad:
    // Left pad: angled from top-left (-114 deg) across top (-82 deg) to slight top-inner (-50 deg)
    // Right pad: exact mirror from top-right (-66 deg) across top (-98 deg) to slight top-inner (-130 deg)
    const leftAnglesDeg = [-112, -80, -48];
    const rightAnglesDeg = [-68, -100, -132];

    const leftBtns = leftAnglesDeg.map((deg) => {
      const rad = (deg * Math.PI) / 180;
      return {
        x: clamp(leftPad.cx + Math.cos(rad) * orbitR, halfBtn, this.width / 2 - halfBtn),
        y: clamp(leftPad.cy + Math.sin(rad) * orbitR, topSafeY, this.height - halfBtn)
      };
    });

    const rightBtns = rightAnglesDeg.map((deg) => {
      const rad = (deg * Math.PI) / 180;
      return {
        x: clamp(rightPad.cx + Math.cos(rad) * orbitR, this.width / 2 + halfBtn, this.width - halfBtn),
        y: clamp(rightPad.cy + Math.sin(rad) * orbitR, topSafeY, this.height - halfBtn)
      };
    });

    return { leftBtns, rightBtns, btnSize };
  }

  // Hit-test outer steering pads (with generous forgiving radius)
  hitTestPad(px, py) {
    const { leftPad, rightPad } = this.layout;
    if (Math.hypot(px - leftPad.cx, py - leftPad.cy) <= leftPad.r * 1.25) return 'left';
    if (Math.hypot(px - rightPad.cx, py - rightPad.cy) <= rightPad.r * 1.25) return 'right';
    return null;
  }

  // Convert outer pad screen coordinates to normalized -1..1 coordinates
  screenToPad(side, px, py) {
    const pad = side === 'left' ? this.layout.leftPad : this.layout.rightPad;
    return {
      x: (px - pad.cx) / pad.r,
      y: (py - pad.cy) / pad.r
    };
  }

  // Desktop convenience: allow steering directly on center view circle with mouse too
  screenToView(side, px, py) {
    const view = side === 'left' ? this.layout.leftView : this.layout.rightView;
    return {
      x: (px - view.cx) / view.r,
      y: (py - view.cy) / view.r
    };
  }

  render(engine, pointers, tuning) {
    this._renderStage(engine, pointers, tuning);
    this._renderHandPanel(engine);
  }

  // --- MAIN STAGE CANVAS ---
  _renderStage(engine, pointers, tuning) {
    const ctx = this.sctx;
    const w = this.width;
    const h = this.height;
    const t = engine.time;

    ctx.save();
    ctx.clearRect(0, 0, w, h);

    if (engine.shake > 0.2) {
      ctx.translate((Math.random() - 0.5) * engine.shake, (Math.random() - 0.5) * engine.shake);
    }

    // 1. Manga Speedlines on big impacts / finishes
    if (engine.speedlinesTimer > 0) {
      this._drawMangaSpeedlines(ctx, w, h, engine.speedlinesTimer, engine.speedlinesColor);
    }

    // 2. Subtle link bridges from outer steering pads -> finger-free center sight circles
    this._drawPadToViewLinks(ctx);

    // 3. Outer Thumb Steering Pads (minimal, clean, blind-friendly)
    this._drawOuterPad(ctx, 'left', pointers.left, engine, tuning);
    this._drawOuterPad(ctx, 'right', pointers.right, engine, tuning);

    // 4. Center Finger-Free Sight Circles (100% clear visibility!)
    this._drawLeftSightCircle(ctx, engine, t);
    this._drawRightSightCircle(ctx, engine, t, tuning);

    // 5. Ripples, Particles & Floating Callouts (anchored on sight circles!)
    this._drawEffects(ctx, engine);

    ctx.restore();
  }

  _drawPadToViewLinks(ctx) {
    const { leftPad, rightPad, leftView, rightView } = this.layout;
    ctx.save();
    ctx.strokeStyle = 'rgba(148, 163, 184, 0.28)';
    ctx.lineWidth = 1.5;
    ctx.setLineDash([4, 4]);

    // Left Pad -> Left View
    ctx.beginPath();
    ctx.moveTo(leftPad.cx + leftPad.r + 3, leftPad.cy);
    ctx.lineTo(leftView.cx - leftView.r - 3, leftView.cy);
    ctx.stroke();

    // Right Pad -> Right View
    ctx.beginPath();
    ctx.moveTo(rightPad.cx - rightPad.r - 3, rightPad.cy);
    ctx.lineTo(rightView.cx + rightView.r + 3, rightView.cy);
    ctx.stroke();

    ctx.setLineDash([]);
    ctx.restore();
  }

  _drawOuterPad(ctx, side, ptr, engine, tuning) {
    const pad = side === 'left' ? this.layout.leftPad : this.layout.rightPad;
    const isLeft = side === 'left';
    const accent = isLeft ? '#38bdf8' : '#f87171';

    ctx.save();
    // Subtle translucent joystick pad
    const bg = ctx.createRadialGradient(pad.cx, pad.cy, 4, pad.cx, pad.cy, pad.r);
    bg.addColorStop(0, ptr.active ? (isLeft ? 'rgba(56,189,248,0.16)' : 'rgba(248,113,113,0.16)') : 'rgba(15,23,42,0.42)');
    bg.addColorStop(1, 'rgba(7,11,20,0.68)');
    ctx.beginPath();
    ctx.arc(pad.cx, pad.cy, pad.r, 0, Math.PI * 2);
    ctx.fillStyle = bg;
    ctx.fill();

    ctx.lineWidth = ptr.active ? 2.2 : 1.5;
    ctx.strokeStyle = ptr.active ? accent : 'rgba(255, 255, 255, 0.24)';
    ctx.stroke();

    // Crosshair guides inside pad so thumb feels center blind
    ctx.beginPath();
    ctx.moveTo(pad.cx - pad.r * 0.32, pad.cy);
    ctx.lineTo(pad.cx + pad.r * 0.32, pad.cy);
    ctx.moveTo(pad.cx, pad.cy - pad.r * 0.32);
    ctx.lineTo(pad.cx, pad.cy + pad.r * 0.32);
    ctx.strokeStyle = 'rgba(255,255,255,0.12)';
    ctx.lineWidth = 1.2;
    ctx.stroke();

    // Current thumb puck indicator inside outer pad
    const targetPos = isLeft ? engine.atkTarget : engine.defTarget;
    const tx = pad.cx + targetPos.x * (pad.r * 0.82);
    const ty = pad.cy + targetPos.y * (pad.r * 0.82);

    ctx.beginPath();
    ctx.arc(tx, ty, clamp(pad.r * 0.26, 12, 20), 0, Math.PI * 2);
    ctx.fillStyle = ptr.active
      ? (isLeft ? 'rgba(56,189,248,0.34)' : 'rgba(248,113,113,0.34)')
      : 'rgba(255,255,255,0.10)';
    ctx.fill();
    ctx.lineWidth = 1.5;
    ctx.strokeStyle = ptr.active ? accent : 'rgba(255,255,255,0.30)';
    ctx.stroke();

    // Subtle tiny label at bottom of pad
    ctx.font = '700 9.5px system-ui, sans-serif';
    ctx.fillStyle = 'rgba(226, 232, 240, 0.58)';
    ctx.textAlign = 'center';
    const modeTag = tuning.padMode === 'relative' ? 'TOUCHPAD' : 'PAD';
    ctx.fillText(isLeft ? `LINKS ${modeTag}` : `RECHTS ${modeTag}`, pad.cx, pad.cy + pad.r - 8);

    ctx.restore();
  }

  _drawLeftSightCircle(ctx, engine, t) {
    const { cx, cy, r } = this.layout.leftView;
    ctx.save();

    // High-contrast dark Liquid-Glass Sight Circle (100% finger-free!)
    const bg = ctx.createRadialGradient(cx - r * 0.2, cy - r * 0.25, r * 0.08, cx, cy, r);
    bg.addColorStop(0, 'rgba(24, 44, 72, 0.56)');
    bg.addColorStop(0.72, 'rgba(6, 12, 22, 0.82)');
    bg.addColorStop(1, 'rgba(4, 8, 16, 0.90)');
    ctx.beginPath();
    ctx.arc(cx, cy, r, 0, Math.PI * 2);
    ctx.fillStyle = bg;
    ctx.fill();

    // Crisp rim
    ctx.lineWidth = 2.2;
    ctx.strokeStyle = engine.aiGlueTimer > 0
      ? 'rgba(192, 132, 252, 0.90)'
      : 'rgba(125, 211, 252, 0.58)';
    ctx.stroke();

    // Specular glass highlight arc
    ctx.beginPath();
    ctx.arc(cx, cy, r - 3, Math.PI * 1.12, Math.PI * 1.48);
    ctx.strokeStyle = 'rgba(255, 255, 255, 0.28)';
    ctx.lineWidth = 2;
    ctx.lineCap = 'round';
    ctx.stroke();

    // Center Atem-Kern (Stamina recovery zone)
    const kernR = r * 0.33;
    ctx.beginPath();
    ctx.arc(cx, cy, kernR, 0, Math.PI * 2);
    ctx.fillStyle = engine.inAtemKern ? 'rgba(52, 211, 153, 0.18)' : 'rgba(255, 255, 255, 0.03)';
    ctx.fill();
    ctx.setLineDash([4, 4]);
    ctx.strokeStyle = engine.inAtemKern ? 'rgba(52, 211, 153, 0.70)' : 'rgba(255, 255, 255, 0.16)';
    ctx.lineWidth = 1.2;
    ctx.stroke();
    ctx.setLineDash([]);

    // Label above sight circle
    ctx.font = '800 10px system-ui, sans-serif';
    ctx.fillStyle = 'rgba(186, 230, 253, 0.90)';
    ctx.textAlign = 'center';
    ctx.fillText('ANGRIFF', cx, cy - r - 6);

    const ax = cx + engine.atkPos.x * r;
    const ay = cy + engine.atkPos.y * r;
    const edx = cx + engine.aiDefPos.x * r;
    const edy = cy + engine.aiDefPos.y * r;

    // Outgoing player move telegraph ring
    if (engine.outgoingMove) {
      const def = MOVES_16X9[engine.outgoingMove.type];
      const frac = clamp(engine.outgoingMove.timer / engine.outgoingMove.duration, 0, 1);
      ctx.beginPath();
      ctx.arc(ax, ay, 14 + (1 - frac) * 30, 0, Math.PI * 2);
      ctx.strokeStyle = def ? def.color : '#38bdf8';
      ctx.lineWidth = 3;
      ctx.stroke();
    }

    // Cyan Attack Orb
    const orbGlow = ctx.createRadialGradient(ax, ay, 2, ax, ay, r * 0.34);
    orbGlow.addColorStop(0, 'rgba(224, 242, 254, 1)');
    orbGlow.addColorStop(0.38, 'rgba(56, 189, 248, 0.74)');
    orbGlow.addColorStop(1, 'rgba(56, 189, 248, 0)');
    ctx.fillStyle = orbGlow;
    ctx.beginPath();
    ctx.arc(ax, ay, r * 0.34, 0, Math.PI * 2);
    ctx.fill();

    ctx.beginPath();
    ctx.arc(ax, ay, clamp(r * 0.13, 7, 12), 0, Math.PI * 2);
    ctx.fillStyle = '#e0f2fe';
    ctx.fill();

    // AI Defender Blob
    const aiMode = engine.aiGlueTimer > 0 ? 'glue' : 'enemy';
    this._drawLiquidBlob(ctx, edx, edy, clamp(r * 0.23, 15, 24), engine.aiDefVel.x * 5, engine.aiDefVel.y * 5, t, aiMode);

    ctx.restore();
  }

  _drawRightSightCircle(ctx, engine, t, tuning) {
    const { cx, cy, r } = this.layout.rightView;
    ctx.save();

    // High-contrast dark Liquid-Glass Sight Circle (100% finger-free red dot tracking!)
    const bg = ctx.createRadialGradient(cx - r * 0.2, cy - r * 0.25, r * 0.08, cx, cy, r);
    bg.addColorStop(0, engine.incomingMove ? 'rgba(68, 18, 28, 0.68)' : 'rgba(20, 26, 40, 0.62)');
    bg.addColorStop(0.72, 'rgba(6, 10, 18, 0.86)');
    bg.addColorStop(1, 'rgba(3, 6, 12, 0.92)');
    ctx.beginPath();
    ctx.arc(cx, cy, r, 0, Math.PI * 2);
    ctx.fillStyle = bg;
    ctx.fill();

    const incomingDef = engine.incomingMove ? MOVES_16X9[engine.incomingMove.type] : null;
    ctx.lineWidth = incomingDef ? 3 : 2.2;
    ctx.strokeStyle = incomingDef
      ? incomingDef.color
      : engine.playerGlueTimer > 0
        ? 'rgba(192, 132, 252, 0.90)'
        : 'rgba(248, 113, 113, 0.56)';
    ctx.stroke();

    // Directional Red Panic Rim Glow pointing toward red dot when gap grows!
    if (tuning.dangerRimGlow && engine.dangerIntensity > 0.06) {
      const span = 0.75 + engine.dangerIntensity * 0.55;
      const a0 = engine.dangerAngle - span;
      const a1 = engine.dangerAngle + span;
      const pulse = 0.75 + Math.sin(t * 18) * 0.25;
      ctx.save();
      ctx.beginPath();
      ctx.arc(cx, cy, r - 1, a0, a1);
      ctx.strokeStyle = `rgba(239, 68, 68, ${clamp(engine.dangerIntensity * 0.95 * pulse, 0, 1)})`;
      ctx.lineWidth = 6 + engine.dangerIntensity * 5;
      ctx.lineCap = 'round';
      ctx.shadowColor = '#ef4444';
      ctx.shadowBlur = 16;
      ctx.stroke();
      ctx.restore();
    }

    // Specular highlight
    ctx.beginPath();
    ctx.arc(cx, cy, r - 3, Math.PI * 1.12, Math.PI * 1.48);
    ctx.strokeStyle = 'rgba(255, 255, 255, 0.26)';
    ctx.lineWidth = 2;
    ctx.lineCap = 'round';
    ctx.stroke();

    // Label above sight circle
    ctx.font = '800 10px system-ui, sans-serif';
    ctx.fillStyle = incomingDef ? incomingDef.color : 'rgba(254, 202, 202, 0.92)';
    ctx.textAlign = 'center';
    ctx.fillText(incomingDef ? `KONTER: ${incomingDef.name.toUpperCase()}!` : 'VERFOLGEN', cx, cy - r - 6);

    const rx = cx + engine.aiAtkPos.x * r;
    const ry = cy + engine.aiAtkPos.y * r;
    const dx = cx + engine.defPos.x * r;
    const dy = cy + engine.defPos.y * r;

    // Tension line when trailing
    const dist = Math.hypot(dx - rx, dy - ry);
    if (dist > r * 0.34) {
      ctx.beginPath();
      ctx.moveTo(dx, dy);
      ctx.lineTo(rx, ry);
      ctx.strokeStyle = engine.playerBoostTimer > 0 ? 'rgba(251, 191, 36, 0.88)' : 'rgba(239, 68, 68, 0.58)';
      ctx.lineWidth = engine.playerBoostTimer > 0 ? 3 : 1.6;
      ctx.setLineDash(engine.playerBoostTimer > 0 ? [] : [5, 4]);
      ctx.stroke();
      ctx.setLineDash([]);
    }

    // Closing colored QTE Ring around red dot
    if (engine.incomingMove && incomingDef) {
      const frac = clamp(engine.incomingMove.timer / engine.incomingMove.duration, 0, 1);
      const ringR = 12 + frac * (r * 0.65);
      ctx.beginPath();
      ctx.arc(rx, ry, ringR, 0, Math.PI * 2);
      ctx.strokeStyle = incomingDef.color;
      ctx.lineWidth = 3.8;
      ctx.shadowColor = incomingDef.color;
      ctx.shadowBlur = 12;
      ctx.stroke();
      ctx.shadowBlur = 0;
    }

    // Glowing RED Enemy Dot BEHIND the translucent Liquid-Glass blob!
    const redGlow = ctx.createRadialGradient(rx, ry, 2, rx, ry, 22);
    redGlow.addColorStop(0, 'rgba(255, 90, 90, 1)');
    redGlow.addColorStop(0.45, 'rgba(239, 68, 68, 0.55)');
    redGlow.addColorStop(1, 'rgba(239, 68, 68, 0)');
    ctx.fillStyle = redGlow;
    ctx.beginPath();
    ctx.arc(rx, ry, 22, 0, Math.PI * 2);
    ctx.fill();

    ctx.beginPath();
    ctx.arc(rx, ry, clamp(r * 0.11, 7, 10.5), 0, Math.PI * 2);
    ctx.fillStyle = '#ef4444';
    ctx.fill();
    ctx.beginPath();
    ctx.arc(rx - 2, ry - 2, 2.8, 0, Math.PI * 2);
    ctx.fillStyle = 'rgba(255, 226, 226, 0.92)';
    ctx.fill();

    // Player's Translucent Liquid-Glass Defense Blob ON TOP (100% unobstructed!)
    const blobR = clamp(r * 0.27, 18, 29);
    const mode = engine.playerBoostTimer > 0
      ? 'boost'
      : engine.playerGlueTimer > 0
        ? 'glue'
        : 'glass';
    this._drawLiquidBlob(ctx, dx, dy, blobR, engine.defVel.x * 5.5, engine.defVel.y * 5.5, t, mode);

    ctx.restore();
  }

  _drawMangaSpeedlines(ctx, w, h, timer, accentColor) {
    const alpha = clamp(timer / 0.25, 0, 1);
    const cx = w / 2;
    const cy = h * 0.45;
    const maxR = Math.hypot(w, h) * 0.62;
    const innerR = Math.min(w, h) * 0.30;

    ctx.save();
    ctx.translate(cx, cy);
    const count = 48;
    for (let i = 0; i < count; i++) {
      const a = (i / count) * Math.PI * 2 + (i % 3) * 0.015;
      const r0 = innerR + ((i * 37) % 70);
      ctx.beginPath();
      ctx.moveTo(Math.cos(a) * r0, Math.sin(a) * r0);
      ctx.lineTo(Math.cos(a - 0.012) * maxR, Math.sin(a - 0.012) * maxR);
      ctx.lineTo(Math.cos(a + 0.012) * maxR, Math.sin(a + 0.012) * maxR);
      ctx.closePath();
      ctx.fillStyle = i % 5 === 0 ? accentColor : '#090d16';
      ctx.globalAlpha = alpha * (i % 5 === 0 ? 0.55 : 0.72);
      ctx.fill();
    }
    ctx.restore();
  }

  _drawLiquidBlob(ctx, x, y, radius, vx, vy, t, mode = 'glass') {
    const speed = Math.hypot(vx, vy);
    const angle = Math.atan2(vy, vx);
    const stretch = clamp(speed * 0.025, 0, 0.34);

    ctx.save();
    ctx.translate(x, y);
    ctx.rotate(angle);
    ctx.scale(1 + stretch, 1 - stretch * 0.38);

    ctx.beginPath();
    const pts = 26;
    for (let i = 0; i <= pts; i++) {
      const a = (i / pts) * Math.PI * 2;
      const wob = Math.sin(a * 3 + t * 4.2) * 1.4 + Math.cos(a * 2 - t * 2.8) * 1.1;
      const rr = radius + wob;
      const px = Math.cos(a) * rr;
      const py = Math.sin(a) * rr;
      if (i === 0) ctx.moveTo(px, py);
      else ctx.lineTo(px, py);
    }
    ctx.closePath();

    const fill = ctx.createRadialGradient(-radius * 0.3, -radius * 0.32, 2, 0, 0, radius * 1.12);
    let rim = 'rgba(240, 249, 255, 0.90)';
    if (mode === 'boost') {
      fill.addColorStop(0, 'rgba(254, 243, 199, 0.56)');
      fill.addColorStop(0.6, 'rgba(245, 158, 11, 0.24)');
      fill.addColorStop(1, 'rgba(217, 119, 6, 0.14)');
      rim = '#fbbf24';
    } else if (mode === 'glue') {
      fill.addColorStop(0, 'rgba(243, 232, 255, 0.54)');
      fill.addColorStop(0.6, 'rgba(168, 85, 247, 0.30)');
      fill.addColorStop(1, 'rgba(126, 34, 206, 0.18)');
      rim = '#c084fc';
    } else if (mode === 'enemy') {
      fill.addColorStop(0, 'rgba(254, 226, 226, 0.34)');
      fill.addColorStop(0.6, 'rgba(239, 68, 68, 0.18)');
      fill.addColorStop(1, 'rgba(185, 28, 28, 0.12)');
      rim = 'rgba(252, 165, 165, 0.80)';
    } else {
      fill.addColorStop(0, 'rgba(255, 255, 255, 0.42)');
      fill.addColorStop(0.55, 'rgba(148, 197, 235, 0.16)');
      fill.addColorStop(1, 'rgba(56, 189, 248, 0.10)');
    }

    ctx.fillStyle = fill;
    ctx.fill();
    ctx.lineWidth = mode === 'boost' ? 2.5 : 2.0;
    ctx.strokeStyle = rim;
    ctx.stroke();

    ctx.beginPath();
    ctx.ellipse(-radius * 0.28, -radius * 0.34, radius * 0.38, radius * 0.16, -0.5, 0, Math.PI * 2);
    ctx.fillStyle = 'rgba(255, 255, 255, 0.58)';
    ctx.fill();

    ctx.restore();
  }

  _drawEffects(ctx, engine) {
    const centerAnchor = { cx: this.width / 2, cy: this.height * 0.44, r: Math.min(this.width, this.height) * 0.24 };

    for (const rp of engine.ripples) {
      const a = rp.side === 'left' ? this.layout.leftView : rp.side === 'right' ? this.layout.rightView : centerAnchor;
      const alpha = clamp(rp.life / rp.maxLife, 0, 1);
      ctx.save();
      ctx.beginPath();
      ctx.arc(a.cx + rp.x * a.r, a.cy + rp.y * a.r, rp.radius * a.r, 0, Math.PI * 2);
      ctx.strokeStyle = rp.color;
      ctx.globalAlpha = alpha * 0.8;
      ctx.lineWidth = 2.6;
      ctx.stroke();
      ctx.restore();
    }

    for (const p of engine.particles) {
      const a = p.side === 'left' ? this.layout.leftView : p.side === 'right' ? this.layout.rightView : centerAnchor;
      const alpha = clamp(p.life / p.maxLife, 0, 1);
      ctx.save();
      ctx.globalAlpha = alpha;
      ctx.fillStyle = p.color;
      ctx.beginPath();
      ctx.arc(a.cx + p.x * a.r, a.cy + p.y * a.r, p.size, 0, Math.PI * 2);
      ctx.fill();
      ctx.restore();
    }

    for (const c of engine.callouts) {
      const a = c.side === 'left' ? this.layout.leftView : this.layout.rightView;
      const alpha = clamp(c.life / c.maxLife, 0, 1);
      ctx.save();
      ctx.globalAlpha = alpha;
      ctx.font = '900 14px system-ui, -apple-system, sans-serif';
      ctx.textAlign = 'center';
      ctx.strokeStyle = '#05080f';
      ctx.lineWidth = 4;
      ctx.strokeText(c.text, a.cx, a.cy - a.r - 18 + c.yOffset);
      ctx.fillStyle = c.color;
      ctx.fillText(c.text, a.cx, a.cy - a.r - 18 + c.yOffset);
      ctx.restore();
    }
  }

  // --- TOP CENTER GRIP-CAM PREVIEW (shows hand/wrist grip state rather than just arm bar angle!) ---
  _renderHandPanel(engine) {
    const ctx = this.hctx;
    const w = this.handW;
    const h = this.handH;
    const t = engine.time;

    // Determine current visual grip state (proof-of-concept for future Grip-Cam mechanics)
    let gripLabel = 'GRIP: NEUTRAL';
    let gripAccent = '#e2e8f0';
    let wristTwist = 0;   // -0.35 (rolled open) .. +0.35 (hooked inward)
    let claspTight = 0;   // 0 = neutral, +1 = deep hook lock, -1 = fingers slipping

    if (engine.playerGlueTimer > 0 || engine.aiGlueTimer > 0 || engine.handImpactType === 'hook') {
      gripLabel = 'GRIP: HOOK';
      gripAccent = '#c084fc';
      wristTwist = 0.28;
      claspTight = 1;
    } else if (engine.handImpactType === 'toproll') {
      gripLabel = 'GRIP: TOPROLL';
      gripAccent = '#38bdf8';
      wristTwist = -0.32;
      claspTight = -0.6;
    } else if (engine.handImpactType === 'hit') {
      gripLabel = 'GRIP: THE HIT';
      gripAccent = '#fbbf24';
      wristTwist = 0.14;
    } else if (engine.handImpactType === 'counter') {
      gripLabel = 'GRIP: KONTER!';
      gripAccent = '#22c55e';
    } else if (engine.myTrackErr > 0.48) {
      gripLabel = 'GRIP: SLIP!';
      gripAccent = '#ef4444';
      claspTight = -1;
    }

    ctx.save();
    ctx.clearRect(0, 0, w, h);

    // Warm Manga radial backdrop
    const bg = ctx.createRadialGradient(w / 2, h * 0.45, 4, w / 2, h * 0.5, Math.max(w, h) * 0.72);
    bg.addColorStop(0, '#fff7ed');
    bg.addColorStop(0.58, '#fed7aa');
    bg.addColorStop(1, '#ea580c');
    ctx.fillStyle = bg;
    ctx.fillRect(0, 0, w, h);

    // Subtle manga lines
    ctx.save();
    ctx.translate(w / 2, h * 0.48);
    ctx.strokeStyle = 'rgba(154, 52, 18, 0.22)';
    ctx.lineWidth = 1.1;
    for (let i = 0; i < 16; i++) {
      const a = (i / 16) * Math.PI * 2;
      ctx.beginPath();
      ctx.moveTo(Math.cos(a) * 18, Math.sin(a) * 18);
      ctx.lineTo(Math.cos(a) * w, Math.sin(a) * w);
      ctx.stroke();
    }
    ctx.restore();

    // Subtle Grip-Cam Close-Up of two interlocked right hands (centered, showing wrist curl/roll)
    const cx = w / 2;
    const cy = h * 0.54;
    const tremor = (engine.myTrackErr > 0.35 || Math.abs(engine.armAngle) > 45) ? 1.4 : 0.4;
    const jx = Math.sin(t * 54) * tremor;
    const jy = Math.cos(t * 48) * tremor * 0.6;

    ctx.save();
    ctx.translate(cx + jx, cy + jy);
    ctx.rotate(wristTwist);

    const spread = claspTight < 0 ? 5 : claspTight > 0 ? -3 : 0;

    // Left forearm/wrist coming in from bottom-left (DE Normalo with white tape)
    ctx.fillStyle = '#f3c19d';
    ctx.strokeStyle = '#111827';
    ctx.lineWidth = 1.8;
    ctx.beginPath();
    ctx.roundRect(-w * 0.46, 2, w * 0.38, 16, 6);
    ctx.fill();
    ctx.stroke();
    // White wrist wrap
    ctx.fillStyle = '#f8fafc';
    ctx.fillRect(-26, 2, 10, 16);
    ctx.strokeRect(-26, 2, 10, 16);

    // Right forearm/wrist coming in from bottom-right (TR Panzer)
    ctx.fillStyle = '#d4946a';
    ctx.beginPath();
    ctx.roundRect(w * 0.08, 2, w * 0.38, 16, 6);
    ctx.fill();
    ctx.stroke();

    // Interlocked Hands / Knuckles in center (spreads slightly on Slip/Toproll, locks tight on Hook!)
    ctx.fillStyle = '#d4946a';
    ctx.beginPath();
    ctx.roundRect(-12 + spread * 0.5, -18, 26, 24, 8);
    ctx.fill();
    ctx.stroke();

    ctx.fillStyle = '#f5c7a3';
    ctx.beginPath();
    ctx.roundRect(-16 - spread * 0.5, -14, 24, 22, 7);
    ctx.fill();
    ctx.stroke();

    // Knuckle grip lines
    ctx.beginPath();
    ctx.moveTo(-10 - spread * 0.5, -7);
    ctx.lineTo(2 - spread * 0.5, -7);
    ctx.moveTo(-10 - spread * 0.5, -1);
    ctx.lineTo(2 - spread * 0.5, -1);
    ctx.strokeStyle = '#111827';
    ctx.lineWidth = 1.3;
    ctx.stroke();

    // Visual grip highlight lines (curved rotation arrow on Toproll / lock brackets on Hook)
    if (claspTight > 0) {
      ctx.strokeStyle = '#c084fc';
      ctx.lineWidth = 2.2;
      ctx.beginPath();
      ctx.arc(0, -4, 20, -0.5, 0.5);
      ctx.stroke();
      ctx.beginPath();
      ctx.arc(0, -4, 20, Math.PI - 0.5, Math.PI + 0.5);
      ctx.stroke();
    } else if (wristTwist < -0.15) {
      ctx.strokeStyle = '#38bdf8';
      ctx.lineWidth = 2.2;
      ctx.beginPath();
      ctx.arc(0, -6, 21, Math.PI * 1.15, Math.PI * 1.85);
      ctx.stroke();
    }

    ctx.restore();

    // Clean small Grip-Status pill at bottom of Grip-Cam
    ctx.fillStyle = 'rgba(9, 13, 22, 0.78)';
    ctx.fillRect(0, h - 16, w, 16);
    ctx.font = '800 9.5px system-ui, sans-serif';
    ctx.fillStyle = gripAccent;
    ctx.textAlign = 'center';
    ctx.fillText(gripLabel, w / 2, h - 4.5);

    // Clear QTE Telegraph Overlay when AI starts one of the 3 moves!
    if (engine.incomingMove) {
      const def = MOVES_16X9[engine.incomingMove.type];
      const rem = clamp(engine.incomingMove.timer / engine.incomingMove.duration, 0, 1);

      ctx.fillStyle = 'rgba(5, 8, 16, 0.62)';
      ctx.fillRect(0, 0, w, h);

      const ringR = 13 + rem * (Math.min(w, h) * 0.42);
      ctx.beginPath();
      ctx.arc(w / 2, h / 2 - 2, ringR, 0, Math.PI * 2);
      ctx.strokeStyle = def.color;
      ctx.lineWidth = 4;
      ctx.stroke();

      this._drawMoveGlyph(ctx, w / 2, h / 2 - 4, def.symbol, def.color, 17);

      ctx.font = '900 10px system-ui, sans-serif';
      ctx.fillStyle = def.color;
      ctx.textAlign = 'center';
      ctx.fillText(def.name.toUpperCase(), w / 2, h - 5);
    }

    ctx.restore();
  }

  _drawMoveGlyph(ctx, cx, cy, symbol, color, size) {
    ctx.save();
    ctx.translate(cx, cy);
    ctx.strokeStyle = color;
    ctx.fillStyle = color;
    ctx.lineWidth = 2.6;
    ctx.lineCap = 'round';
    ctx.lineJoin = 'round';

    if (symbol === 'wave') {
      ctx.beginPath();
      ctx.arc(0, 0, 3.2, 0, Math.PI * 2);
      ctx.fill();
      for (const r of [size * 0.48, size * 0.82]) {
        ctx.beginPath();
        ctx.arc(0, 0, r, -0.75, 0.75);
        ctx.stroke();
        ctx.beginPath();
        ctx.arc(0, 0, r, Math.PI - 0.75, Math.PI + 0.75);
        ctx.stroke();
      }
    } else if (symbol === 'magnet') {
      const r = size * 0.52;
      ctx.beginPath();
      ctx.arc(0, -2, r, Math.PI, 0, false);
      ctx.lineTo(r, size * 0.45);
      ctx.moveTo(-r, -2);
      ctx.lineTo(-r, size * 0.45);
      ctx.stroke();
      ctx.fillRect(-r - 2.5, size * 0.25, 5, 5);
      ctx.fillRect(r - 2.5, size * 0.25, 5, 5);
    } else {
      ctx.beginPath();
      ctx.moveTo(2, -size * 0.78);
      ctx.lineTo(-size * 0.45, 1);
      ctx.lineTo(1, 1);
      ctx.lineTo(-2, size * 0.78);
      ctx.lineTo(size * 0.48, -2);
      ctx.lineTo(-1, -2);
      ctx.closePath();
      ctx.fill();
    }
    ctx.restore();
  }
}
