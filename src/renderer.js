import { clamp } from './config.js';

export class GameRenderer {
  constructor(canvas) {
    this.canvas = canvas;
    this.ctx = canvas.getContext('2d');
    this.width = 400;
    this.height = 600;
    this.dpr = Math.min(window.devicePixelRatio || 1, 2);
    this.layout = {
      left: { cx: 100, cy: 400, r: 80 },
      right: { cx: 300, cy: 400, r: 80 },
      arm: { cx: 200, cy: 110, r: 68 }
    };
  }

  resize() {
    const rect = this.canvas.getBoundingClientRect();
    this.width = Math.max(280, Math.floor(rect.width));
    this.height = Math.max(300, Math.floor(rect.height));
    this.dpr = Math.min(window.devicePixelRatio || 1, 2);
    this.canvas.width = Math.floor(this.width * this.dpr);
    this.canvas.height = Math.floor(this.height * this.dpr);
    this.ctx.setTransform(this.dpr, 0, 0, this.dpr, 0, 0);
    this._computeLayout();
  }

  _computeLayout() {
    const w = this.width;
    const h = this.height;
    const isPortrait = h > w * 1.05;

    // Top section: Arm-wrestling rig
    const armH = clamp(h * (isPortrait ? 0.30 : 0.34), 115, 195);
    const armR = clamp(Math.min(w * 0.24, armH * 0.52), 48, 86);
    const armCy = armH * 0.62;

    // Bottom section: Dual side-by-side circular thumb wells
    const playTop = armH + 10;
    const playH = h - playTop - 14;
    const padX = clamp(w * 0.035, 10, 26);
    const gap = clamp(w * 0.035, 10, 28);
    const maxRByW = (w - padX * 2 - gap) / 4;
    const maxRByH = (playH - 28) / 2;
    const arenaR = clamp(Math.min(maxRByW, maxRByH), 58, 175);

    const centerY = playTop + playH * 0.52;
    const halfSpan = arenaR + gap * 0.5;

    this.layout = {
      arm: { cx: w / 2, cy: armCy, r: armR },
      left: { cx: w / 2 - halfSpan, cy: centerY, r: arenaR },
      right: { cx: w / 2 + halfSpan, cy: centerY, r: arenaR }
    };
  }

  // Convert screen point (relative to canvas) to normalized arena coordinates (-1..1)
  screenToArena(side, px, py, touchOffsetPx = 0) {
    const a = side === 'left' ? this.layout.left : this.layout.right;
    const nx = (px - a.cx) / a.r;
    const ny = (py - touchOffsetPx - a.cy) / a.r;
    return { x: nx, y: ny };
  }

  render(engine, pointers) {
    const ctx = this.ctx;
    const w = this.width;
    const h = this.height;
    const t = engine.time;

    ctx.save();
    ctx.clearRect(0, 0, w, h);

    // Subtle ambient background glow reflecting match state
    const armFrac = engine.armAngle / 90; // -1..1
    const ambGrad = ctx.createRadialGradient(w / 2, h * 0.25, 20, w / 2, h * 0.45, Math.max(w, h) * 0.8);
    if (armFrac > 0.2) {
      ambGrad.addColorStop(0, `rgba(34, 197, 94, ${0.06 + armFrac * 0.10})`);
    } else if (armFrac < -0.2) {
      ambGrad.addColorStop(0, `rgba(239, 68, 68, ${0.06 + Math.abs(armFrac) * 0.12})`);
    } else {
      ambGrad.addColorStop(0, 'rgba(56, 189, 248, 0.08)');
    }
    ambGrad.addColorStop(1, 'rgba(6, 10, 20, 0)');
    ctx.fillStyle = ambGrad;
    ctx.fillRect(0, 0, w, h);

    // Screen shake on big hits / parries
    if (engine.shake > 0.2) {
      const sx = (Math.random() - 0.5) * engine.shake;
      const sy = (Math.random() - 0.5) * engine.shake;
      ctx.translate(sx, sy);
    }

    // 1. Draw Stylized Arm-Wrestling Tension Rig (Top)
    this._drawArmRig(engine, t);

    // 2. Draw Left Arena (Player Offense)
    this._drawLeftArena(engine, pointers.left, t);

    // 3. Draw Right Arena (Player Defense)
    this._drawRightArena(engine, pointers.right, t);

    // 4. Draw Ripples, Particles & Floating Callouts
    this._drawEffects(engine);

    ctx.restore();
  }

  _drawArmRig(engine, t) {
    const ctx = this.ctx;
    const { cx, cy, r } = this.layout.arm;
    const frac = clamp(engine.armAngle / 90, -1, 1);
    const danger = Math.abs(frac);

    ctx.save();
    ctx.translate(cx, cy);

    // Subtle trembling under intense pressure
    const tremor = (danger > 0.45 ? (danger - 0.45) * 4.5 : 0.4) + Math.min(2.2, Math.abs(engine.armVel) * 0.04);
    const jx = Math.sin(t * 58) * tremor;
    const jy = Math.cos(t * 49) * tremor * 0.6;

    // Base semicircle track (-90 deg left to +90 deg right)
    ctx.beginPath();
    ctx.arc(0, 14, r, Math.PI, 0);
    ctx.strokeStyle = 'rgba(255, 255, 255, 0.10)';
    ctx.lineWidth = 8;
    ctx.lineCap = 'round';
    ctx.stroke();

    // Danger zones on both ends
    ctx.beginPath();
    ctx.arc(0, 14, r, Math.PI, Math.PI * 1.18);
    ctx.strokeStyle = 'rgba(239, 68, 68, 0.45)';
    ctx.lineWidth = 8;
    ctx.stroke();

    ctx.beginPath();
    ctx.arc(0, 14, r, -Math.PI * 0.18, 0);
    ctx.strokeStyle = 'rgba(34, 197, 94, 0.45)';
    ctx.lineWidth = 8;
    ctx.stroke();

    // Active progress arc from top (-PI/2) to current angle
    const currentRad = -Math.PI / 2 + frac * (Math.PI / 2);
    const statusColor = frac > 0.12 ? '#22c55e' : frac < -0.12 ? '#ef4444' : '#38bdf8';
    ctx.beginPath();
    if (frac >= 0) {
      ctx.arc(0, 14, r, -Math.PI / 2, currentRad);
    } else {
      ctx.arc(0, 14, r, currentRad, -Math.PI / 2);
    }
    ctx.strokeStyle = statusColor;
    ctx.lineWidth = 8;
    ctx.lineCap = 'round';
    ctx.stroke();

    // Center tick
    ctx.beginPath();
    ctx.moveTo(0, 14 - r - 6);
    ctx.lineTo(0, 14 - r + 6);
    ctx.strokeStyle = 'rgba(255,255,255,0.35)';
    ctx.lineWidth = 2;
    ctx.stroke();

    // Stylized interlocking forearms lever!
    const elbowY = 14;
    const fistX = Math.cos(currentRad) * (r * 0.86) + jx;
    const fistY = elbowY + Math.sin(currentRad) * (r * 0.86) + jy;

    // Shadow glow behind locked fists
    const claspGlow = ctx.createRadialGradient(fistX, fistY, 3, fistX, fistY, 26);
    claspGlow.addColorStop(0, frac > 0 ? 'rgba(34,197,94,0.55)' : frac < -0.1 ? 'rgba(239,68,68,0.6)' : 'rgba(56,189,248,0.5)');
    claspGlow.addColorStop(1, 'rgba(0,0,0,0)');
    ctx.fillStyle = claspGlow;
    ctx.beginPath();
    ctx.arc(fistX, fistY, 26, 0, Math.PI * 2);
    ctx.fill();

    // Opponent forearm (reddish left elbow to clasp)
    ctx.beginPath();
    ctx.moveTo(-14, elbowY);
    ctx.lineTo(fistX, fistY);
    ctx.strokeStyle = 'rgba(248, 113, 113, 0.85)';
    ctx.lineWidth = 7;
    ctx.lineCap = 'round';
    ctx.stroke();

    // Player forearm (cyan right elbow to clasp)
    ctx.beginPath();
    ctx.moveTo(14, elbowY);
    ctx.lineTo(fistX, fistY);
    ctx.strokeStyle = 'rgba(56, 189, 248, 0.92)';
    ctx.lineWidth = 7;
    ctx.lineCap = 'round';
    ctx.stroke();

    // Locked hands orb (Liquid-Glass clasp)
    ctx.beginPath();
    ctx.arc(fistX, fistY, 10, 0, Math.PI * 2);
    ctx.fillStyle = '#f8fafc';
    ctx.fill();
    ctx.lineWidth = 2.5;
    ctx.strokeStyle = statusColor;
    ctx.stroke();

    // Table pad base
    ctx.beginPath();
    ctx.roundRect(-28, elbowY - 2, 56, 8, 4);
    ctx.fillStyle = 'rgba(255,255,255,0.16)';
    ctx.fill();

    // Stamina Bar cleanly below elbow pad
    const stW = Math.min(200, this.width * 0.46);
    const stY = elbowY + 18;
    ctx.beginPath();
    ctx.roundRect(-stW / 2, stY, stW, 7, 3.5);
    ctx.fillStyle = 'rgba(255,255,255,0.09)';
    ctx.fill();

    const stCol = engine.playerExhaustTimer > 0
      ? '#f59e0b'
      : engine.playerStamina < 0.25
        ? '#ef4444'
        : engine.inSweetSpot
          ? '#34d399'
          : '#38bdf8';
    ctx.beginPath();
    ctx.roundRect(-stW / 2, stY, Math.max(6, stW * engine.playerStamina), 7, 3.5);
    ctx.fillStyle = stCol;
    ctx.fill();

    // Crisp side labels + angle
    ctx.font = '600 11px system-ui, -apple-system, sans-serif';
    ctx.fillStyle = 'rgba(248,113,113,0.85)';
    ctx.textAlign = 'right';
    ctx.fillText('GEGNER', -r - 10, elbowY + 4);

    ctx.fillStyle = 'rgba(52,211,153,0.9)';
    ctx.textAlign = 'left';
    ctx.fillText('SIEG', r + 10, elbowY + 4);

    ctx.font = '700 11px ui-monospace, SFMono-Regular, monospace';
    ctx.fillStyle = 'rgba(255,255,255,0.58)';
    ctx.textAlign = 'center';
    const deg = Math.round(engine.armAngle);
    const labelText = engine.underdogActive
      ? `${deg > 0 ? '+' : ''}${deg}° · ADRENALIN!`
      : `${deg > 0 ? '+' : ''}${deg}° · AUSDAUER ${Math.round(engine.playerStamina * 100)}%`;
    ctx.fillText(labelText, 0, stY + 21);

    ctx.restore();
  }

  _drawLeftArena(engine, leftPointer, t) {
    const ctx = this.ctx;
    const { cx, cy, r } = this.layout.left;
    const isB = engine.version === 'B';

    ctx.save();

    // Arena background (Liquid Glass well)
    const bg = ctx.createRadialGradient(cx, cy - r * 0.25, r * 0.1, cx, cy, r);
    bg.addColorStop(0, engine.flashLeft > 0 ? 'rgba(239,68,68,0.22)' : 'rgba(56, 189, 248, 0.09)');
    bg.addColorStop(1, 'rgba(15, 23, 42, 0.58)');
    ctx.beginPath();
    ctx.arc(cx, cy, r, 0, Math.PI * 2);
    ctx.fillStyle = bg;
    ctx.fill();

    // Outer Tension Rim (Version B highlight)
    ctx.lineWidth = isB ? 2.5 : 1.6;
    ctx.strokeStyle = engine.aiGlueTimer > 0
      ? 'rgba(192, 132, 252, 0.7)'
      : isB && Math.hypot(engine.atkPos.x, engine.atkPos.y) > 0.58
        ? 'rgba(56, 189, 248, 0.75)'
        : 'rgba(255, 255, 255, 0.16)';
    ctx.stroke();

    // Center Sweet-Spot / Atem-Kern (Stamina recovery zone)
    const sweetR = r * (isB ? 0.34 : 0.32);
    ctx.beginPath();
    ctx.arc(cx, cy, sweetR, 0, Math.PI * 2);
    ctx.fillStyle = engine.inSweetSpot ? 'rgba(52, 211, 153, 0.14)' : 'rgba(255, 255, 255, 0.03)';
    ctx.fill();
    ctx.setLineDash([4, 4]);
    ctx.strokeStyle = engine.inSweetSpot ? 'rgba(52, 211, 153, 0.55)' : 'rgba(255, 255, 255, 0.12)';
    ctx.lineWidth = 1.2;
    ctx.stroke();
    ctx.setLineDash([]);

    // Arena title above circle
    ctx.font = '600 11px system-ui, -apple-system, sans-serif';
    ctx.fillStyle = 'rgba(186, 230, 253, 0.78)';
    ctx.textAlign = 'center';
    ctx.fillText(isB ? 'ANGRIFF · FLICK = STOSS' : 'DEIN ANGRIFF (LINKS)', cx, cy - r - 10);

    // Positions in pixels
    const ax = cx + engine.atkPos.x * r;
    const ay = cy + engine.atkPos.y * r;
    const edx = cx + engine.aiDefPos.x * r;
    const edy = cy + engine.aiDefPos.y * r;

    // Subtle tether to physical touch thumb if offset is active
    if (leftPointer && leftPointer.active && leftPointer.isTouch) {
      this._drawThumbAnchor(leftPointer.px, leftPointer.py, ax, ay, 'rgba(56, 189, 248, 0.35)');
    }

    // Outgoing move telegraph ring
    if (engine.outgoingMove) {
      const f = engine.outgoingMove.timer / engine.outgoingMove.duration;
      ctx.beginPath();
      ctx.arc(ax, ay, 18 + (1 - f) * 34, 0, Math.PI * 2);
      ctx.strokeStyle = engine.outgoingMove.type === 'glue' ? '#c084fc' : '#38bdf8';
      ctx.lineWidth = 3;
      ctx.stroke();
    }

    // Player Attack Core (bright cyan orb)
    const orbGlow = ctx.createRadialGradient(ax, ay, 2, ax, ay, 22);
    orbGlow.addColorStop(0, 'rgba(125, 211, 252, 0.95)');
    orbGlow.addColorStop(0.5, 'rgba(56, 189, 248, 0.4)');
    orbGlow.addColorStop(1, 'rgba(56, 189, 248, 0)');
    ctx.fillStyle = orbGlow;
    ctx.beginPath();
    ctx.arc(ax, ay, 22, 0, Math.PI * 2);
    ctx.fill();

    ctx.beginPath();
    ctx.arc(ax, ay, 9, 0, Math.PI * 2);
    ctx.fillStyle = '#e0f2fe';
    ctx.fill();
    ctx.lineWidth = 2;
    ctx.strokeStyle = '#38bdf8';
    ctx.stroke();

    // Opponent's defender Liquid-Glass Blob trying to stay on our attack orb
    const aiMode = engine.aiGlueTimer > 0 ? 'glue' : 'enemy';
    this._drawLiquidBlob(edx, edy, clamp(r * 0.23, 18, 28), engine.aiDefVel.x * 5, engine.aiDefVel.y * 5, t, aiMode);

    ctx.restore();
  }

  _drawRightArena(engine, rightPointer, t) {
    const ctx = this.ctx;
    const { cx, cy, r } = this.layout.right;
    const isB = engine.version === 'B';

    ctx.save();

    // Arena background
    const bg = ctx.createRadialGradient(cx, cy - r * 0.25, r * 0.1, cx, cy, r);
    bg.addColorStop(
      0,
      engine.flashRight > 0
        ? 'rgba(239, 68, 68, 0.28)'
        : engine.incomingMove
          ? 'rgba(239, 68, 68, 0.16)'
          : 'rgba(248, 113, 113, 0.06)'
    );
    bg.addColorStop(1, 'rgba(15, 23, 42, 0.58)');
    ctx.beginPath();
    ctx.arc(cx, cy, r, 0, Math.PI * 2);
    ctx.fillStyle = bg;
    ctx.fill();

    // Border reacts strongly to QTE / Glue / Grip Heat
    ctx.lineWidth = engine.incomingMove ? 3 : 1.6;
    ctx.strokeStyle = engine.incomingMove
      ? '#ef4444'
      : engine.playerGlueTimer > 0
        ? 'rgba(192, 132, 252, 0.78)'
        : engine.gripHeat > 0.45
          ? `rgba(251, 191, 36, ${0.4 + engine.gripHeat * 0.5})`
          : 'rgba(255, 255, 255, 0.16)';
    ctx.stroke();

    // Label above right circle
    ctx.font = '600 11px system-ui, -apple-system, sans-serif';
    ctx.fillStyle = engine.incomingMove ? '#f87171' : 'rgba(254, 202, 202, 0.78)';
    ctx.textAlign = 'center';
    const topLabel = engine.incomingMove
      ? engine.incomingMove.label
      : isB
        ? 'VERTEIDIGUNG · DRANBLEIBEN!'
        : 'GEGNER VERFOLGEN (RECHTS)';
    ctx.fillText(topLabel, cx, cy - r - 10);

    // Positions
    const rx = cx + engine.aiAtkPos.x * r;
    const ry = cy + engine.aiAtkPos.y * r;
    const dx = cx + engine.defPos.x * r;
    const dy = cy + engine.defPos.y * r;

    // Danger elastic line if player blob falls far behind the red dot!
    const dist = Math.hypot(dx - rx, dy - ry);
    if (dist > r * 0.36) {
      ctx.beginPath();
      ctx.moveTo(dx, dy);
      ctx.lineTo(rx, ry);
      ctx.strokeStyle = engine.playerBoostTimer > 0 ? 'rgba(251,191,36,0.75)' : 'rgba(239,68,68,0.45)';
      ctx.lineWidth = engine.playerBoostTimer > 0 ? 3 : 1.6;
      ctx.setLineDash(engine.playerBoostTimer > 0 ? [] : [5, 5]);
      ctx.stroke();
      ctx.setLineDash([]);
    }

    // Closing QTE Counter Ring around the RED dot!
    if (engine.incomingMove) {
      const frac = clamp(engine.incomingMove.timer / engine.incomingMove.duration, 0, 1);
      const ringR = 14 + frac * (r * 0.62);
      ctx.beginPath();
      ctx.arc(rx, ry, ringR, 0, Math.PI * 2);
      ctx.strokeStyle = frac < 0.55 ? '#fbbf24' : '#ef4444';
      ctx.lineWidth = 3.5;
      ctx.stroke();
    }

    // RED Opponent Dot BEHIND the translucent Liquid-Glass blob!
    const redGlow = ctx.createRadialGradient(rx, ry, 2, rx, ry, 24);
    redGlow.addColorStop(0, 'rgba(239, 68, 68, 1)');
    redGlow.addColorStop(0.45, 'rgba(239, 68, 68, 0.45)');
    redGlow.addColorStop(1, 'rgba(239, 68, 68, 0)');
    ctx.fillStyle = redGlow;
    ctx.beginPath();
    ctx.arc(rx, ry, 24, 0, Math.PI * 2);
    ctx.fill();

    ctx.beginPath();
    ctx.arc(rx, ry, 9.5, 0, Math.PI * 2);
    ctx.fillStyle = '#ef4444';
    ctx.fill();
    ctx.beginPath();
    ctx.arc(rx - 2.5, ry - 2.5, 3, 0, Math.PI * 2);
    ctx.fillStyle = 'rgba(255, 220, 220, 0.85)';
    ctx.fill();

    // Thumb Anchor below blob (shows offset cleanly on touch)
    if (rightPointer && rightPointer.active && rightPointer.isTouch) {
      this._drawThumbAnchor(rightPointer.px, rightPointer.py, dx, dy, 'rgba(186, 230, 253, 0.35)');
    }

    // Player's Translucent Liquid-Glass Blob ON TOP of red dot!
    const blobR = clamp(r * 0.27, 22, 34);
    const mode = engine.playerBoostTimer > 0
      ? 'boost'
      : engine.playerGlueTimer > 0
        ? 'glue'
        : engine.gripHeat > 0.55
          ? 'heat'
          : 'glass';
    this._drawLiquidBlob(dx, dy, blobR, engine.defVel.x * 5.5, engine.defVel.y * 5.5, t, mode, engine.gripHeat);

    // Version B Grip Heat radial progress ring around defense blob
    if (isB && engine.gripHeat > 0.08) {
      ctx.beginPath();
      ctx.arc(dx, dy, blobR + 6, -Math.PI / 2, -Math.PI / 2 + engine.gripHeat * Math.PI * 2);
      ctx.strokeStyle = '#fbbf24';
      ctx.lineWidth = 2.6;
      ctx.lineCap = 'round';
      ctx.stroke();
    }

    ctx.restore();
  }

  _drawThumbAnchor(tx, ty, bx, by, color) {
    const ctx = this.ctx;
    ctx.save();
    ctx.beginPath();
    ctx.moveTo(tx, ty);
    ctx.lineTo(bx, by);
    ctx.strokeStyle = color;
    ctx.lineWidth = 1.2;
    ctx.setLineDash([3, 3]);
    ctx.stroke();
    ctx.setLineDash([]);

    ctx.beginPath();
    ctx.arc(tx, ty, 14, 0, Math.PI * 2);
    ctx.fillStyle = 'rgba(255,255,255,0.06)';
    ctx.fill();
    ctx.strokeStyle = color;
    ctx.lineWidth = 1.2;
    ctx.stroke();
    ctx.restore();
  }

  _drawLiquidBlob(x, y, radius, vx, vy, t, mode = 'glass', heat = 0) {
    const ctx = this.ctx;
    const speed = Math.hypot(vx, vy);
    const angle = Math.atan2(vy, vx);
    const stretch = clamp(speed * 0.025, 0, 0.34);

    ctx.save();
    ctx.translate(x, y);
    ctx.rotate(angle);
    ctx.scale(1 + stretch, 1 - stretch * 0.38);

    // Soft refraction outer glow
    const glow = ctx.createRadialGradient(0, 0, radius * 0.3, 0, 0, radius * 1.5);
    if (mode === 'boost' || mode === 'heat') {
      glow.addColorStop(0, `rgba(251, 191, 36, ${0.32 + heat * 0.2})`);
    } else if (mode === 'glue') {
      glow.addColorStop(0, 'rgba(192, 132, 252, 0.42)');
    } else if (mode === 'enemy') {
      glow.addColorStop(0, 'rgba(248, 113, 113, 0.28)');
    } else {
      glow.addColorStop(0, 'rgba(125, 211, 252, 0.30)');
    }
    glow.addColorStop(1, 'rgba(0, 0, 0, 0)');
    ctx.fillStyle = glow;
    ctx.beginPath();
    ctx.arc(0, 0, radius * 1.5, 0, Math.PI * 2);
    ctx.fill();

    // Organic animated metaball contour
    ctx.beginPath();
    const pts = 28;
    for (let i = 0; i <= pts; i++) {
      const a = (i / pts) * Math.PI * 2;
      const wob = Math.sin(a * 3 + t * 4.0) * 1.5 + Math.cos(a * 2 - t * 2.8) * 1.2;
      const rr = radius + wob;
      const px = Math.cos(a) * rr;
      const py = Math.sin(a) * rr;
      if (i === 0) ctx.moveTo(px, py);
      else ctx.lineTo(px, py);
    }
    ctx.closePath();

    // Translucent Liquid Glass body (lets red dot shine right through!)
    const fill = ctx.createRadialGradient(-radius * 0.32, -radius * 0.35, 2, 0, 0, radius * 1.15);
    let rimColor = 'rgba(224, 242, 254, 0.85)';
    if (mode === 'boost' || mode === 'heat') {
      fill.addColorStop(0, 'rgba(254, 243, 199, 0.52)');
      fill.addColorStop(0.6, 'rgba(245, 158, 11, 0.22)');
      fill.addColorStop(1, 'rgba(217, 119, 6, 0.14)');
      rimColor = '#fbbf24';
    } else if (mode === 'glue') {
      fill.addColorStop(0, 'rgba(243, 232, 255, 0.50)');
      fill.addColorStop(0.6, 'rgba(168, 85, 247, 0.28)');
      fill.addColorStop(1, 'rgba(126, 34, 206, 0.18)');
      rimColor = '#c084fc';
    } else if (mode === 'enemy') {
      fill.addColorStop(0, 'rgba(254, 226, 226, 0.34)');
      fill.addColorStop(0.6, 'rgba(239, 68, 68, 0.16)');
      fill.addColorStop(1, 'rgba(185, 28, 28, 0.12)');
      rimColor = 'rgba(252, 165, 165, 0.72)';
    } else {
      fill.addColorStop(0, 'rgba(240, 249, 255, 0.44)');
      fill.addColorStop(0.55, 'rgba(56, 189, 248, 0.18)');
      fill.addColorStop(1, 'rgba(14, 165, 233, 0.12)');
    }

    ctx.fillStyle = fill;
    ctx.fill();

    ctx.lineWidth = mode === 'boost' ? 2.6 : 1.9;
    ctx.strokeStyle = rimColor;
    ctx.stroke();

    // Inner chromatic glass rim + crisp top specular crescent
    ctx.beginPath();
    ctx.ellipse(-radius * 0.28, -radius * 0.34, radius * 0.38, radius * 0.17, -0.52, 0, Math.PI * 2);
    ctx.fillStyle = 'rgba(255, 255, 255, 0.52)';
    ctx.fill();

    ctx.beginPath();
    ctx.ellipse(radius * 0.26, radius * 0.36, radius * 0.16, radius * 0.08, -0.52, 0, Math.PI * 2);
    ctx.fillStyle = 'rgba(186, 230, 253, 0.34)';
    ctx.fill();

    ctx.restore();
  }

  _drawEffects(engine) {
    const ctx = this.ctx;

    // Ripples
    for (const rp of engine.ripples) {
      const a = rp.side === 'left' ? this.layout.left : this.layout.right;
      const alpha = clamp(rp.life / rp.maxLife, 0, 1);
      ctx.save();
      ctx.beginPath();
      ctx.arc(a.cx + rp.x * a.r, a.cy + rp.y * a.r, rp.radius * a.r, 0, Math.PI * 2);
      ctx.strokeStyle = rp.color;
      ctx.globalAlpha = alpha * 0.75;
      ctx.lineWidth = 2.5;
      ctx.stroke();
      ctx.restore();
    }

    // Particles
    for (const p of engine.particles) {
      const a = p.side === 'left' ? this.layout.left : this.layout.right;
      const alpha = clamp(p.life / p.maxLife, 0, 1);
      ctx.save();
      ctx.globalAlpha = alpha;
      ctx.fillStyle = p.color;
      ctx.beginPath();
      ctx.arc(a.cx + p.x * a.r, a.cy + p.y * a.r, p.size, 0, Math.PI * 2);
      ctx.fill();
      ctx.restore();
    }

    // Floating Callouts
    for (const c of engine.callouts) {
      const a = c.side === 'left' ? this.layout.left : this.layout.right;
      const alpha = clamp(c.life / c.maxLife, 0, 1);
      ctx.save();
      ctx.globalAlpha = alpha;
      ctx.font = '800 14px system-ui, -apple-system, sans-serif';
      ctx.textAlign = 'center';
      ctx.fillStyle = c.color;
      ctx.shadowColor = 'rgba(0,0,0,0.8)';
      ctx.shadowBlur = 8;
      ctx.fillText(c.text, a.cx, a.cy - a.r * 0.35 + c.yOffset);
      ctx.restore();
    }
  }
}
