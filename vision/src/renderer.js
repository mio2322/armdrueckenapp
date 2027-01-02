// Interactive Liquid-Glass Renderer + Upgraded Dynamic Hand-Close-Up Cam for Vision Build

import {
  MOVES,
  KINGS_POCKET,
  CENTER_GATE,
  RING_OUT
} from './config.js?v=20270102v1';

function clamp(v, min, max) {
  return Math.max(min, Math.min(max, v));
}

export class VisionRenderer {
  constructor(stageCanvas, handCanvas) {
    this.stageCanvas = stageCanvas;
    this.sctx = stageCanvas.getContext('2d');
    this.handCanvas = handCanvas;
    this.hctx = handCanvas.getContext('2d');

    this.width = 960;
    this.height = 540;
    this.dpr = Math.min(window.devicePixelRatio || 1, 2);
    this.isPortrait = false;
    this.hasArcButtons = true;

    this.layout = {
      isPortrait: false,
      stageBottom: 0,
      deckTop: 0,
      leftPad: { cx: 100, cy: 400, r: 64 },
      rightPad: { cx: 860, cy: 400, r: 64 },
      leftView: { cx: 360, cy: 400, r: 78 },
      rightView: { cx: 600, cy: 400, r: 78 },
      btnSize: 44,
      gapPx: 14
    };
  }

  resize(forceOrientation = 'auto', hasArcButtons = true) {
    this.dpr = Math.min(window.devicePixelRatio || 1, 2);
    this.hasArcButtons = hasArcButtons;

    const sRect = this.stageCanvas.getBoundingClientRect();
    this.width = Math.max(280, Math.floor(sRect.width));
    this.height = Math.max(220, Math.floor(sRect.height));
    this.stageCanvas.width = Math.floor(this.width * this.dpr);
    this.stageCanvas.height = Math.floor(this.height * this.dpr);
    this.sctx.setTransform(this.dpr, 0, 0, this.dpr, 0, 0);

    const hRect = this.handCanvas.getBoundingClientRect();
    this.handW = Math.max(82, Math.floor(hRect.width));
    this.handH = Math.max(58, Math.floor(hRect.height));
    this.handCanvas.width = Math.floor(this.handW * this.dpr);
    this.handCanvas.height = Math.floor(this.handH * this.dpr);
    this.hctx.setTransform(this.dpr, 0, 0, this.dpr, 0, 0);

    if (forceOrientation === 'portrait') this.isPortrait = true;
    else if (forceOrientation === 'landscape') this.isPortrait = false;
    else this.isPortrait = this.height > this.width * 1.03;

    this._computeLayout();
    return this.layout;
  }

  _computeLayout() {
    const w = this.width;
    const h = this.height;

    if (this.isPortrait) {
      const bottomPad = clamp(h * 0.014, 10, 16);
      const padR = clamp(Math.min(w * 0.186, h * 0.088), 52, 74);
      const viewR = clamp(Math.min(w * 0.172, h * 0.082), 48, 68);
      const btnSize = clamp(Math.round(Math.min(w * 0.104, h * 0.049)), 37, 43);

      const leftX = w * 0.265;
      const rightX = w * 0.735;

      const padCy = h - bottomPad - padR;
      const padTop = padCy - padR;
      const viewCy = padTop - 12 - viewR;
      const deckTop = Math.max(h * 0.50, viewCy - viewR - 22);

      this.layout = {
        isPortrait: true,
        stageBottom: deckTop,
        deckTop,
        leftView: { cx: leftX, cy: viewCy, r: viewR },
        rightView: { cx: rightX, cy: viewCy, r: viewR },
        leftPad: { cx: leftX, cy: padCy, r: padR },
        rightPad: { cx: rightX, cy: padCy, r: padR },
        btnSize,
        gapPx: 10
      };
      return;
    }

    const minDim = Math.min(w, h);
    const edgePadX = clamp(w * 0.022, 10, 26);
    const bottomPadY = clamp(h * 0.042, 10, 24);
    const centerGap = clamp(w * 0.022, 12, 26);
    const sideGap = clamp(w * 0.026, 14, 34);

    const usableHalfW = w / 2 - edgePadX - centerGap / 2 - sideGap;
    const ratioViewToPad = 1.12;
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

    const btnSize = clamp(Math.round(minDim * 0.106), 40, 52);
    const gapPx = clamp(Math.round(minDim * 0.032), 14, 18);

    this.layout = {
      isPortrait: false,
      stageBottom: 0,
      deckTop: Math.min(padCy - padR, viewCy - viewR) - 24,
      leftPad: { cx: leftPadCx, cy: padCy, r: padR },
      rightPad: { cx: rightPadCx, cy: padCy, r: padR },
      leftView: { cx: leftViewCx, cy: viewCy, r: viewR },
      rightView: { cx: rightViewCx, cy: viewCy, r: viewR },
      btnSize,
      gapPx
    };
  }

  getArcButtonPositions() {
    const { isPortrait, leftPad, rightPad, leftView, rightView, btnSize, gapPx } = this.layout;
    const halfBtn = btnSize * 0.5 + 4;

    if (isPortrait) {
      const btnY = leftView.cy - leftView.r - 22 - btnSize * 0.5;
      const dxSpread = clamp(btnSize * 1.15, 42, 52);
      const archLift = clamp(btnSize * 0.12, 4, 6);

      const leftBtns = [
        { x: clamp(leftView.cx - dxSpread, halfBtn, this.width / 2 - halfBtn), y: btnY + archLift },
        { x: clamp(leftView.cx, halfBtn, this.width / 2 - halfBtn), y: btnY - archLift },
        { x: clamp(leftView.cx + dxSpread, halfBtn, this.width / 2 - halfBtn), y: btnY + archLift }
      ];
      const rightBtns = [
        { x: clamp(rightView.cx - dxSpread, this.width / 2 + halfBtn, this.width - halfBtn), y: btnY + archLift },
        { x: clamp(rightView.cx, this.width / 2 + halfBtn, this.width - halfBtn), y: btnY - archLift },
        { x: clamp(rightView.cx + dxSpread, this.width / 2 + halfBtn, this.width - halfBtn), y: btnY + archLift }
      ];
      return {
        leftBtns,
        rightBtns,
        btnSize,
        blindBtn: {
          x: clamp(leftView.cx, 44, this.width / 2 - 44),
          y: Math.max(106, btnY - btnSize * 1.18)
        }
      };
    }

    const orbitR = leftPad.r + gapPx + btnSize * 0.5;
    const topSafeY = Math.max(76, this.height * 0.22);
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

    return {
      leftBtns,
      rightBtns,
      btnSize,
      blindBtn: {
        x: clamp(leftBtns[1].x, 54, this.width / 2 - 140),
        y: Math.max(94, leftBtns[1].y - btnSize * 0.92)
      }
    };
  }

  hitTestPad(px, py) {
    const { leftPad, rightPad } = this.layout;
    if (Math.hypot(px - leftPad.cx, py - leftPad.cy) <= leftPad.r * 1.28) return 'left';
    if (Math.hypot(px - rightPad.cx, py - rightPad.cy) <= rightPad.r * 1.28) return 'right';
    return null;
  }

  screenToPad(side, px, py) {
    const pad = side === 'left' ? this.layout.leftPad : this.layout.rightPad;
    return { x: (px - pad.cx) / pad.r, y: (py - pad.cy) / pad.r };
  }

  screenToView(side, px, py) {
    const view = side === 'left' ? this.layout.leftView : this.layout.rightView;
    return { x: (px - view.cx) / view.r, y: (py - view.cy) / view.r };
  }

  render(engine, pointers, tuning) {
    this._renderStage(engine, pointers, tuning);
    this._renderHandPanel(engine, tuning);
  }

  _renderStage(engine, pointers, tuning) {
    const ctx = this.sctx;
    const w = this.width;
    const h = this.height;
    const t = engine.time;

    ctx.save();
    ctx.clearRect(0, 0, w, h);

    if (engine.shake > 0.2) {
      ctx.translate((Math.random() - 0.5) * engine.shake * 0.7, (Math.random() - 0.5) * engine.shake * 0.7);
    }

    if (engine.speedlinesTimer > 0) {
      this._drawMangaSpeedlines(ctx, w, h, engine.speedlinesTimer, engine.speedlinesColor);
    }

    this._drawPadToViewLinks(ctx);

    this._drawOuterPad(ctx, 'left', pointers.left, engine, tuning);
    this._drawOuterPad(ctx, 'right', pointers.right, engine, tuning);

    this._drawLeftSightCircle(ctx, engine, t, tuning);
    this._drawRightSightCircle(ctx, engine, t, tuning);

    this._drawEffects(ctx, engine);

    ctx.restore();
  }

  _drawPadToViewLinks(ctx) {
    const { isPortrait, leftPad, rightPad, leftView, rightView } = this.layout;
    ctx.save();
    ctx.strokeStyle = 'rgba(148, 163, 184, 0.24)';
    ctx.lineWidth = 1.4;
    ctx.setLineDash([4, 4]);

    if (isPortrait) {
      ctx.beginPath();
      ctx.moveTo(leftPad.cx, leftPad.cy - leftPad.r - 4);
      ctx.lineTo(leftView.cx, leftView.cy + leftView.r + 4);
      ctx.moveTo(rightPad.cx, rightPad.cy - rightPad.r - 4);
      ctx.lineTo(rightView.cx, rightView.cy + rightView.r + 4);
      ctx.stroke();
    } else {
      ctx.beginPath();
      ctx.moveTo(leftPad.cx + leftPad.r + 3, leftPad.cy);
      ctx.lineTo(leftView.cx - leftView.r - 3, leftView.cy);
      ctx.moveTo(rightPad.cx - rightPad.r - 3, rightPad.cy);
      ctx.lineTo(rightView.cx + rightView.r + 3, rightView.cy);
      ctx.stroke();
    }
    ctx.setLineDash([]);
    ctx.restore();
  }

  _drawOuterPad(ctx, side, ptr, engine, tuning) {
    const pad = side === 'left' ? this.layout.leftPad : this.layout.rightPad;
    const isLeft = side === 'left';
    const accent = engine.hookCrankActive ? '#c084fc' : isLeft ? '#38bdf8' : '#f87171';

    ctx.save();
    const bg = ctx.createRadialGradient(pad.cx, pad.cy, 4, pad.cx, pad.cy, pad.r);
    bg.addColorStop(0, ptr.active ? (isLeft ? 'rgba(56,189,248,0.20)' : 'rgba(248,113,113,0.20)') : 'rgba(15,23,42,0.48)');
    bg.addColorStop(1, 'rgba(7,11,20,0.74)');
    ctx.beginPath();
    ctx.arc(pad.cx, pad.cy, pad.r, 0, Math.PI * 2);
    ctx.fillStyle = bg;
    ctx.fill();

    ctx.lineWidth = ptr.active || engine.hookCrankActive ? 2.4 : 1.5;
    ctx.strokeStyle = ptr.active || engine.hookCrankActive ? accent : 'rgba(255, 255, 255, 0.24)';
    ctx.stroke();

    // During Hook Grip Change, show rotating crank guide on the outer thumb pads too!
    if (engine.hookCrankActive) {
      this._drawRotatingArrows(ctx, pad.cx, pad.cy, pad.r * 0.72, isLeft ? 1 : -1, engine.time, isLeft ? '#38bdf8' : '#fbbf24', 0.85);
    }

    ctx.beginPath();
    ctx.moveTo(pad.cx - pad.r * 0.32, pad.cy);
    ctx.lineTo(pad.cx + pad.r * 0.32, pad.cy);
    ctx.moveTo(pad.cx, pad.cy - pad.r * 0.32);
    ctx.lineTo(pad.cx, pad.cy + pad.r * 0.32);
    ctx.strokeStyle = 'rgba(255,255,255,0.13)';
    ctx.lineWidth = 1.2;
    ctx.stroke();

    const targetPos = isLeft ? engine.atkTarget : engine.defTarget;
    const tx = pad.cx + targetPos.x * (pad.r * 0.82);
    const ty = pad.cy + targetPos.y * (pad.r * 0.82);

    ctx.beginPath();
    ctx.arc(tx, ty, clamp(pad.r * 0.26, 12, 20), 0, Math.PI * 2);
    ctx.fillStyle = ptr.active ? (isLeft ? 'rgba(56,189,248,0.36)' : 'rgba(248,113,113,0.36)') : 'rgba(255,255,255,0.10)';
    ctx.fill();
    ctx.lineWidth = 1.5;
    ctx.strokeStyle = ptr.active ? accent : 'rgba(255,255,255,0.30)';
    ctx.stroke();

    ctx.font = '800 8.5px system-ui, sans-serif';
    ctx.fillStyle = engine.hookCrankActive ? '#fef08a' : 'rgba(226, 232, 240, 0.68)';
    ctx.textAlign = 'center';
    const modeTag = engine.hookCrankActive
      ? (isLeft ? '↻ CW KURBELN' : '↺ CCW KURBELN')
      : tuning.padMode === 'relative'
        ? (isLeft ? 'LINKS TOUCH' : 'RECHTS TOUCH')
        : (isLeft ? 'LINKS PAD' : 'RECHTS PAD');
    ctx.fillText(modeTag, pad.cx, pad.cy + pad.r - 13);

    ctx.restore();
  }

  _drawRotatingArrows(ctx, cx, cy, radius, dir, t, color, alpha = 0.9) {
    // dir = +1 (clockwise ↻), -1 (counter-clockwise ↺)
    ctx.save();
    ctx.translate(cx, cy);
    ctx.rotate(dir * t * 3.6);
    ctx.globalAlpha = alpha;
    ctx.strokeStyle = color;
    ctx.fillStyle = color;
    ctx.lineWidth = 3.2;
    ctx.lineCap = 'round';

    for (let i = 0; i < 2; i++) {
      ctx.rotate(Math.PI);
      const startA = -0.75;
      const endA = 0.75;
      ctx.beginPath();
      ctx.arc(0, 0, radius, startA, endA);
      ctx.stroke();

      // Arrowhead pointing in rotation direction
      const tipA = dir > 0 ? endA : startA;
      const tx = Math.cos(tipA) * radius;
      const ty = Math.sin(tipA) * radius;
      const tanX = -Math.sin(tipA) * dir;
      const tanY = Math.cos(tipA) * dir;
      const nx = Math.cos(tipA);
      const ny = Math.sin(tipA);

      ctx.beginPath();
      ctx.moveTo(tx + tanX * 6, ty + tanY * 6);
      ctx.lineTo(tx - tanX * 5 + nx * 6, ty - tanY * 5 + ny * 6);
      ctx.lineTo(tx - tanX * 5 - nx * 6, ty - tanY * 5 - ny * 6);
      ctx.closePath();
      ctx.fill();
    }
    ctx.restore();
  }

  _drawLeftSightCircle(ctx, engine, t, tuning) {
    const { cx, cy, r } = this.layout.leftView;
    ctx.save();

    const bg = ctx.createRadialGradient(cx - r * 0.2, cy - r * 0.25, r * 0.08, cx, cy, r);
    bg.addColorStop(0, engine.hookCrankActive ? 'rgba(62, 24, 92, 0.72)' : 'rgba(24, 44, 72, 0.58)');
    bg.addColorStop(0.72, 'rgba(6, 12, 22, 0.84)');
    bg.addColorStop(1, 'rgba(4, 8, 16, 0.92)');
    ctx.beginPath();
    ctx.arc(cx, cy, r, 0, Math.PI * 2);
    ctx.fillStyle = bg;
    ctx.fill();

    // Module 4: Ring-Out Danger Perimeter Zone (dashed outer warning ring at r=0.78!)
    if (engine.mode === 'level2' && tuning.ringOutEnabled && !engine.hookCrankActive) {
      const warnR = r * RING_OUT.outR;
      ctx.save();
      ctx.beginPath();
      ctx.arc(cx, cy, warnR, 0, Math.PI * 2);
      ctx.strokeStyle = engine.playerRingOutActive ? '#ef4444' : 'rgba(239, 68, 68, 0.45)';
      ctx.lineWidth = engine.playerRingOutActive ? 3.2 : 1.6;
      ctx.setLineDash([5, 4]);
      ctx.stroke();
      ctx.setLineDash([]);

      // Shaded outer hazard donut
      ctx.beginPath();
      ctx.arc(cx, cy, r - 1, 0, Math.PI * 2);
      ctx.arc(cx, cy, warnR, 0, Math.PI * 2, true);
      ctx.fillStyle = engine.playerRingOutActive ? 'rgba(239, 68, 68, 0.30)' : 'rgba(239, 68, 68, 0.09)';
      ctx.fill();

      if (engine.playerRingOutActive) {
        ctx.beginPath();
        ctx.arc(cx, cy, r - 2, engine.playerRingOutAngle - 0.65, engine.playerRingOutAngle + 0.65);
        ctx.strokeStyle = '#ef4444';
        ctx.lineWidth = 6;
        ctx.lineCap = 'round';
        ctx.shadowColor = '#ef4444';
        ctx.shadowBlur = 14;
        ctx.stroke();
      }
      ctx.restore();
    }

    ctx.lineWidth = engine.playerRingOutActive || engine.hookCrankActive ? 3 : 2.2;
    ctx.strokeStyle = engine.playerRingOutActive
      ? '#ef4444'
      : engine.hookCrankActive
        ? '#c084fc'
        : engine.aiGlueTimer > 0
          ? 'rgba(192, 132, 252, 0.90)'
          : 'rgba(125, 211, 252, 0.62)';
    ctx.stroke();

    ctx.beginPath();
    ctx.arc(cx, cy, r - 3, Math.PI * 1.12, Math.PI * 1.48);
    ctx.strokeStyle = 'rgba(255, 255, 255, 0.28)';
    ctx.lineWidth = 2;
    ctx.lineCap = 'round';
    ctx.stroke();

    // Atem-Kern
    const kernR = r * 0.33;
    ctx.beginPath();
    ctx.arc(cx, cy, kernR, 0, Math.PI * 2);
    ctx.fillStyle = engine.inAtemKern ? 'rgba(52, 211, 153, 0.16)' : 'rgba(255, 255, 255, 0.03)';
    ctx.fill();
    ctx.setLineDash([4, 4]);
    ctx.strokeStyle = engine.inAtemKern ? 'rgba(52, 211, 153, 0.68)' : 'rgba(255, 255, 255, 0.16)';
    ctx.lineWidth = 1.2;
    ctx.stroke();
    ctx.setLineDash([]);

    // Module 4: Mittel-Tor Target Gate (emerald-gold notched ring!)
    if (engine.mode === 'level2' && tuning.centerGateEnabled && !engine.hookCrankActive) {
      const gr = r * CENTER_GATE.r;
      ctx.save();
      ctx.translate(cx, cy);
      ctx.rotate(t * (engine.centerGatePlayerOpen ? 2.4 : 0.4));
      const gColor = engine.centerGatePlayerOpen
        ? '#34d399'
        : engine.centerGatePlayerBlocked
          ? '#fbbf24'
          : 'rgba(52, 211, 153, 0.85)';
      ctx.strokeStyle = gColor;
      ctx.lineWidth = engine.centerGatePlayerOpen ? 3.2 : 2.0;
      if (engine.centerGatePlayerOpen) {
        ctx.shadowColor = '#34d399';
        ctx.shadowBlur = 12;
      }
      for (let i = 0; i < 4; i++) {
        ctx.rotate(Math.PI / 2);
        ctx.beginPath();
        ctx.arc(0, 0, gr, -0.45, 0.45);
        ctx.stroke();
      }
      ctx.restore();

      ctx.font = '900 7.5px system-ui, sans-serif';
      ctx.fillStyle = engine.centerGatePlayerOpen ? '#a7f3d0' : engine.centerGatePlayerBlocked ? '#fde047' : 'rgba(167, 243, 208, 0.78)';
      ctx.textAlign = 'center';
      ctx.fillText(engine.centerGatePlayerOpen ? 'TOR-DRUCK!' : engine.centerGatePlayerBlocked ? 'TOR ZU' : 'MITTEL-TOR', cx, cy + gr + 9);
    }

    // Module 3: Hook Counter-Rotating CW Arrow overlay INSIDE left sight circle!
    if (engine.hookCrankActive) {
      this._drawRotatingArrows(ctx, cx, cy, r * 0.62, 1, t, engine.p1WrongCrank ? '#ef4444' : '#38bdf8', 0.92);
      ctx.font = '900 8.5px system-ui, sans-serif';
      ctx.fillStyle = '#e0f2fe';
      ctx.textAlign = 'center';
      ctx.fillText(`↻ ${engine.hookCrankTimer.toFixed(1)}s`, cx, cy + r * 0.88);
    }

    // Label above circle
    ctx.font = '800 10px system-ui, sans-serif';
    ctx.fillStyle = engine.playerRingOutActive
      ? '#f87171'
      : engine.hookCrankActive
        ? '#e879f9'
        : engine.centerGatePlayerOpen
          ? '#34d399'
          : 'rgba(186, 230, 253, 0.92)';
    ctx.textAlign = 'center';
    const topLabel = engine.hookCrankActive
      ? '↻ UHRZEIGERSINN'
      : engine.playerRingOutActive
        ? 'AUS! ZURÜCK!'
        : engine.aiBlindedTimer > 0
          ? 'GEGNER GEBLENDET!'
          : 'ANGRIFF';
    ctx.fillText(topLabel, cx, cy - r - 6);

    const ax = cx + engine.atkPos.x * r;
    const ay = cy + engine.atkPos.y * r;
    const edx = cx + engine.aiDefPos.x * r;
    const edy = cy + engine.aiDefPos.y * r;

    if (engine.outgoingMove) {
      const def = MOVES[engine.outgoingMove.type];
      const frac = clamp(engine.outgoingMove.timer / engine.outgoingMove.duration, 0, 1);
      ctx.beginPath();
      ctx.arc(ax, ay, 14 + (1 - frac) * 30, 0, Math.PI * 2);
      ctx.strokeStyle = def ? def.color : '#38bdf8';
      ctx.lineWidth = 3;
      ctx.stroke();
    }

    const orbGlow = ctx.createRadialGradient(ax, ay, 2, ax, ay, r * 0.34);
    orbGlow.addColorStop(0, 'rgba(224, 242, 254, 1)');
    orbGlow.addColorStop(0.38, engine.playerRingOutActive ? 'rgba(239,68,68,0.8)' : 'rgba(56, 189, 248, 0.74)');
    orbGlow.addColorStop(1, 'rgba(56, 189, 248, 0)');
    ctx.fillStyle = orbGlow;
    ctx.beginPath();
    ctx.arc(ax, ay, r * 0.34, 0, Math.PI * 2);
    ctx.fill();

    ctx.beginPath();
    ctx.arc(ax, ay, clamp(r * 0.13, 7, 12), 0, Math.PI * 2);
    ctx.fillStyle = engine.playerRingOutActive ? '#fecaca' : '#e0f2fe';
    ctx.fill();

    const aiMode = engine.aiGlueTimer > 0 ? 'glue' : 'enemy';
    this._drawLiquidBlob(ctx, edx, edy, clamp(r * 0.23, 15, 24), engine.aiDefVel.x * 5, engine.aiDefVel.y * 5, t, aiMode);

    ctx.restore();
  }

  _drawRightSightCircle(ctx, engine, t, tuning) {
    const { cx, cy, r } = this.layout.rightView;
    ctx.save();

    const bg = ctx.createRadialGradient(cx - r * 0.2, cy - r * 0.25, r * 0.08, cx, cy, r);
    bg.addColorStop(0, engine.hookCrankActive ? 'rgba(62, 24, 92, 0.72)' : engine.incomingMove ? 'rgba(68, 18, 28, 0.68)' : 'rgba(20, 26, 40, 0.64)');
    bg.addColorStop(0.72, 'rgba(6, 10, 18, 0.88)');
    bg.addColorStop(1, 'rgba(3, 6, 12, 0.94)');
    ctx.beginPath();
    ctx.arc(cx, cy, r, 0, Math.PI * 2);
    ctx.fillStyle = bg;
    ctx.fill();

    const incomingDef = engine.incomingMove ? MOVES[engine.incomingMove.type] : null;
    ctx.lineWidth = incomingDef || engine.hookCrankActive ? 3 : 2.2;
    ctx.strokeStyle = incomingDef
      ? incomingDef.color
      : engine.hookCrankActive
        ? '#c084fc'
        : engine.playerBlindedTimer > 0
          ? '#94a3b8'
          : engine.playerGlueTimer > 0
            ? 'rgba(192, 132, 252, 0.90)'
            : 'rgba(248, 113, 113, 0.58)';
    ctx.stroke();

    // Danger Rim Glow
    if (engine.mode === 'level2' && tuning.dangerRimGlow && engine.dangerIntensity > 0.06) {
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

    // Subtle enemy Mittel-Tor warning ring on right side
    if (engine.mode === 'level2' && tuning.centerGateEnabled && !engine.hookCrankActive) {
      const gr = r * CENTER_GATE.r;
      ctx.save();
      ctx.beginPath();
      ctx.arc(cx, cy, gr, 0, Math.PI * 2);
      ctx.setLineDash([4, 4]);
      ctx.strokeStyle = engine.centerGateAiOpen ? '#ef4444' : 'rgba(248, 113, 113, 0.28)';
      ctx.lineWidth = engine.centerGateAiOpen ? 2.6 : 1.2;
      ctx.stroke();
      ctx.restore();
    }

    // Hook Counter-Rotating CCW Arrow overlay INSIDE right sight circle!
    if (engine.hookCrankActive) {
      this._drawRotatingArrows(ctx, cx, cy, r * 0.62, -1, t, engine.p1WrongCrank ? '#ef4444' : '#fbbf24', 0.92);
      ctx.font = '900 8.5px system-ui, sans-serif';
      ctx.fillStyle = '#fef08a';
      ctx.textAlign = 'center';
      ctx.fillText(`↺ ${Math.round(engine.p1CrankPower * 100)}%`, cx, cy + r * 0.88);
    }

    ctx.beginPath();
    ctx.arc(cx, cy, r - 3, Math.PI * 1.12, Math.PI * 1.48);
    ctx.strokeStyle = 'rgba(255, 255, 255, 0.26)';
    ctx.lineWidth = 2;
    ctx.lineCap = 'round';
    ctx.stroke();

    ctx.font = '800 10px system-ui, sans-serif';
    ctx.fillStyle = incomingDef
      ? incomingDef.color
      : engine.hookCrankActive
        ? '#fde047'
        : engine.playerBlindedTimer > 0
          ? '#cbd5e1'
          : engine.centerGateAiOpen
            ? '#f87171'
            : 'rgba(254, 202, 202, 0.94)';
    ctx.textAlign = 'center';
    const rightLabel = incomingDef
      ? `KONTER: ${incomingDef.name.toUpperCase()}!`
      : engine.hookCrankActive
        ? '↺ GEGEN UHRZEIGER'
        : engine.playerBlindedTimer > 0
          ? '👁️ SONAR-FINTE!'
          : engine.centerGateAiOpen
            ? 'TOR OFFEN!'
            : 'VERFOLGEN';
    ctx.fillText(rightLabel, cx, cy - r - 6);

    const rx = cx + engine.aiAtkPos.x * r;
    const ry = cy + engine.aiAtkPos.y * r;
    const dx = cx + engine.defPos.x * r;
    const dy = cy + engine.defPos.y * r;

    // King's Move pocket
    if (engine.mode === 'level2' && tuning.kingsMoveEnabled && engine.kingsPocketAvailable) {
      const kx = cx + KINGS_POCKET.x * r;
      const ky = cy + KINGS_POCKET.y * r;
      const kr = KINGS_POCKET.r * r;
      const pulse = 0.72 + Math.sin(t * 10) * 0.28;
      ctx.save();
      ctx.beginPath();
      ctx.arc(kx, ky, kr, 0, Math.PI * 2);
      ctx.fillStyle = engine.kingsMoveActive ? 'rgba(251, 191, 36, 0.30)' : `rgba(251, 191, 36, ${0.12 * pulse})`;
      ctx.fill();
      ctx.lineWidth = engine.kingsMoveActive ? 2.6 : 1.6;
      ctx.setLineDash(engine.kingsMoveActive ? [] : [4, 3]);
      ctx.strokeStyle = engine.kingsMoveActive ? '#fde047' : `rgba(251, 191, 36, ${0.85 * pulse})`;
      ctx.stroke();
      ctx.setLineDash([]);
      ctx.font = '800 8px system-ui, sans-serif';
      ctx.fillStyle = engine.kingsMoveActive ? '#fef08a' : 'rgba(253, 224, 71, 0.88)';
      ctx.textAlign = 'center';
      ctx.fillText(engine.kingsMoveActive ? 'LOCK!' : "KING'S", kx, ky + 3);
      ctx.restore();
    }

    // Sonar echo ring at last popped position
    if (engine.sonarEcho) {
      const prog = 1 - engine.sonarEcho.life / engine.sonarEcho.maxLife;
      const ex = cx + engine.sonarEcho.x * r;
      const ey = cy + engine.sonarEcho.y * r;
      ctx.save();
      ctx.beginPath();
      ctx.arc(ex, ey, 8 + prog * r * 0.48, 0, Math.PI * 2);
      ctx.strokeStyle = `rgba(248, 113, 113, ${(1 - prog) * 0.78})`;
      ctx.lineWidth = 2.0;
      ctx.setLineDash([4, 3]);
      ctx.stroke();
      ctx.restore();
    }

    const dotAlpha = engine.redDotAlpha;
    const dist = Math.hypot(dx - rx, dy - ry);
    if (dist > r * 0.34 && dotAlpha > 0.25) {
      ctx.save();
      ctx.globalAlpha = dotAlpha;
      ctx.beginPath();
      ctx.moveTo(dx, dy);
      ctx.lineTo(rx, ry);
      ctx.strokeStyle = engine.playerBoostTimer > 0 ? 'rgba(251, 191, 36, 0.88)' : 'rgba(239, 68, 68, 0.58)';
      ctx.lineWidth = engine.playerBoostTimer > 0 ? 3 : 1.6;
      ctx.setLineDash(engine.playerBoostTimer > 0 ? [] : [5, 4]);
      ctx.stroke();
      ctx.restore();
    }

    if (engine.incomingMove && incomingDef) {
      const frac = clamp(engine.incomingMove.timer / engine.incomingMove.duration, 0, 1);
      ctx.beginPath();
      ctx.arc(rx, ry, 12 + frac * (r * 0.65), 0, Math.PI * 2);
      ctx.strokeStyle = incomingDef.color;
      ctx.lineWidth = 3.8;
      ctx.shadowColor = incomingDef.color;
      ctx.shadowBlur = 12;
      ctx.stroke();
      ctx.shadowBlur = 0;
    }

    // Bright red opponent dot (modulated by Sonar-Pop / Blind-Finte!)
    ctx.save();
    ctx.globalAlpha = dotAlpha;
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
    ctx.restore();

    const blobR = clamp(r * 0.27, 18, 29);
    const mode = (engine.playerBoostTimer > 0 || engine.kingsMoveActive)
      ? 'boost'
      : engine.playerGlueTimer > 0
        ? 'glue'
        : 'glass';
    this._drawLiquidBlob(ctx, dx, dy, blobR, engine.defVel.x * 5.5, engine.defVel.y * 5.5, t, mode);

    ctx.restore();
  }

  _drawMangaSpeedlines(ctx, w, h, timer, accentColor) {
    const alpha = clamp(timer / 0.26, 0, 1);
    const cx = w / 2;
    const cy = this.layout.isPortrait ? this.layout.stageBottom * 0.55 : h * 0.45;
    const maxR = Math.hypot(w, h) * 0.62;
    const innerR = Math.min(w, h) * 0.28;

    ctx.save();
    ctx.translate(cx, cy);
    const count = 44;
    for (let i = 0; i < count; i++) {
      const a = (i / count) * Math.PI * 2 + (i % 3) * 0.015;
      const r0 = innerR + ((i * 37) % 60);
      ctx.beginPath();
      ctx.moveTo(Math.cos(a) * r0, Math.sin(a) * r0);
      ctx.lineTo(Math.cos(a - 0.012) * maxR, Math.sin(a - 0.012) * maxR);
      ctx.lineTo(Math.cos(a + 0.012) * maxR, Math.sin(a + 0.012) * maxR);
      ctx.closePath();
      ctx.fillStyle = i % 5 === 0 ? accentColor : '#090d16';
      ctx.globalAlpha = alpha * (i % 5 === 0 ? 0.52 : 0.66);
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
    const centerAnchor = {
      cx: this.width / 2,
      cy: this.layout.isPortrait ? this.layout.stageBottom * 0.56 : this.height * 0.44,
      r: Math.min(this.width, this.height) * 0.22
    };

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
      const liftBase = this.layout.isPortrait && this.hasArcButtons ? 108 : 20;
      ctx.save();
      ctx.globalAlpha = alpha;
      ctx.font = '900 13.5px system-ui, -apple-system, sans-serif';
      ctx.textAlign = 'center';
      ctx.strokeStyle = '#05080f';
      ctx.lineWidth = 4;
      ctx.strokeText(c.text, a.cx, a.cy - a.r - liftBase + c.yOffset);
      ctx.fillStyle = c.color;
      ctx.fillText(c.text, a.cx, a.cy - a.r - liftBase + c.yOffset);
      ctx.restore();
    }
  }

  _renderHandPanel(engine) {
    const ctx = this.hctx;
    const w = this.handW;
    const h = this.handH;
    const t = engine.time;

    let gripLabel = 'GRIP: NEUTRAL';
    let gripAccent = '#e2e8f0';
    let wristTwist = 0;
    let claspTight = 0;

    if (engine.hookCrankActive) {
      gripLabel = `HOOK: ↻/↺ ${engine.hookCrankTimer.toFixed(1)}s`;
      gripAccent = '#e879f9';
      wristTwist = Math.sin(t * 14) * 0.25;
      claspTight = 1;
    } else if (engine.kingsMoveActive) {
      gripLabel = "GRIP: KING'S MOVE";
      gripAccent = '#fde047';
      wristTwist = -0.22;
      claspTight = 1;
    } else if (engine.playerGlueTimer > 0 || engine.aiGlueTimer > 0 || engine.handImpactType === 'hook') {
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
    } else if (engine.centerGatePlayerOpen) {
      gripLabel = 'MITTEL-TOR!';
      gripAccent = '#34d399';
    } else if (engine.playerRingOutActive) {
      gripLabel = 'RING-OUT!';
      gripAccent = '#ef4444';
    } else if (engine.myTrackErr > 0.48) {
      gripLabel = 'GRIP: SLIP!';
      gripAccent = '#ef4444';
      claspTight = -1;
    }

    ctx.save();
    ctx.clearRect(0, 0, w, h);

    const bg = ctx.createRadialGradient(w / 2, h * 0.45, 4, w / 2, h * 0.5, Math.max(w, h) * 0.72);
    if (engine.hookCrankActive) {
      bg.addColorStop(0, '#fae8ff');
      bg.addColorStop(0.6, '#c084fc');
      bg.addColorStop(1, '#581c87');
    } else {
      bg.addColorStop(0, '#fff7ed');
      bg.addColorStop(0.58, '#fed7aa');
      bg.addColorStop(1, '#ea580c');
    }
    ctx.fillStyle = bg;
    ctx.fillRect(0, 0, w, h);

    // Subtle red pin pads left & right inside Grip-Cam
    ctx.fillStyle = '#dc2626';
    ctx.fillRect(2, h - 28, 7, 13);
    ctx.fillRect(w - 9, h - 28, 7, 13);

    // Speed radial lines
    ctx.save();
    ctx.translate(w / 2, h * 0.48);
    ctx.strokeStyle = 'rgba(154, 52, 18, 0.20)';
    ctx.lineWidth = 1.1;
    for (let i = 0; i < 14; i++) {
      const a = (i / 14) * Math.PI * 2;
      ctx.beginPath();
      ctx.moveTo(Math.cos(a) * 14, Math.sin(a) * 14);
      ctx.lineTo(Math.cos(a) * w, Math.sin(a) * w);
      ctx.stroke();
    }
    ctx.restore();

    // Arms & Clasped Hands tilting physically with armAngle (-90°..+90° -> -28°..+28°)!
    const cx = w / 2;
    const cy = h * 0.52;
    const scale = Math.min(1, w / 118);
    const armTiltRad = (engine.armAngle / 90) * 0.48;
    const tremor = (engine.myTrackErr > 0.35 || Math.abs(engine.armAngle) > 45 || engine.hookCrankActive) ? 1.45 : 0.35;
    const jx = Math.sin(t * 54) * tremor;
    const jy = Math.cos(t * 48) * tremor * 0.6;

    ctx.save();
    ctx.translate(cx + jx, cy + jy);
    ctx.scale(scale, scale);
    ctx.rotate(armTiltRad * 0.72 + wristTwist * 0.6);

    const spread = claspTight < 0 ? 5 : claspTight > 0 ? -3 : 0;

    // Forearms
    ctx.fillStyle = '#f3c19d';
    ctx.strokeStyle = '#111827';
    ctx.lineWidth = 1.8;
    ctx.beginPath();
    ctx.roundRect(-52, 2, 42, 15, 6);
    ctx.fill(); ctx.stroke();
    ctx.fillStyle = '#f8fafc';
    ctx.fillRect(-25, 2, 9, 15);
    ctx.strokeRect(-25, 2, 9, 15);

    ctx.fillStyle = '#d4946a';
    ctx.beginPath();
    ctx.roundRect(10, 2, 42, 15, 6);
    ctx.fill(); ctx.stroke();

    // Throbbing forearm veins under strain
    if (Math.abs(engine.armAngle) > 35 || engine.playerStamina < 0.55) {
      ctx.strokeStyle = 'rgba(220, 38, 38, 0.72)';
      ctx.lineWidth = 1.2;
      ctx.beginPath();
      ctx.moveTo(-42, 8); ctx.lineTo(-32, 11); ctx.lineTo(-28, 7);
      ctx.moveTo(22, 10); ctx.lineTo(35, 7); ctx.lineTo(44, 11);
      ctx.stroke();
    }

    // Clasped fists
    ctx.fillStyle = '#d4946a';
    ctx.beginPath();
    ctx.roundRect(-12 + spread * 0.5, -17, 25, 23, 8);
    ctx.fill(); ctx.stroke();

    ctx.fillStyle = '#f5c7a3';
    ctx.beginPath();
    ctx.roundRect(-15 - spread * 0.5, -13, 23, 21, 7);
    ctx.fill(); ctx.stroke();

    ctx.beginPath();
    ctx.moveTo(-9 - spread * 0.5, -6); ctx.lineTo(2 - spread * 0.5, -6);
    ctx.moveTo(-9 - spread * 0.5, 0); ctx.lineTo(2 - spread * 0.5, 0);
    ctx.strokeStyle = '#111827';
    ctx.lineWidth = 1.3;
    ctx.stroke();

    if (claspTight > 0 && !engine.hookCrankActive) {
      ctx.strokeStyle = '#c084fc';
      ctx.lineWidth = 2.2;
      ctx.beginPath();
      ctx.arc(0, -4, 19, -0.5, 0.5); ctx.stroke();
      ctx.beginPath();
      ctx.arc(0, -4, 19, Math.PI - 0.5, Math.PI + 0.5); ctx.stroke();
    }

    ctx.restore();

    // Hook counter-rotating twin gears overlay inside Grip-Cam (flanking hands cleanly!)
    if (engine.hookCrankActive) {
      this._drawRotatingArrows(ctx, w * 0.19, h * 0.34, 9.5, 1, t, '#38bdf8', 0.95);
      this._drawRotatingArrows(ctx, w * 0.81, h * 0.34, 9.5, -1, t, '#fbbf24', 0.95);
      // Crank power balance bar at top of Grip-Cam
      const diff = clamp((engine.p1CrankPower - engine.p2CrankPower) * 0.5 + 0.5, 0.08, 0.92);
      ctx.fillStyle = 'rgba(5, 8, 16, 0.78)';
      ctx.fillRect(6, 3, w - 12, 5);
      ctx.fillStyle = '#38bdf8';
      ctx.fillRect(6, 3, (w - 12) * diff, 5);
      ctx.fillStyle = '#fbbf24';
      ctx.fillRect(6 + (w - 12) * diff, 3, (w - 12) * (1 - diff), 5);
    }

    // Blind-Finte eye slash badge inside Grip-Cam
    if (engine.playerBlindedTimer > 0) {
      ctx.fillStyle = 'rgba(15, 23, 42, 0.52)';
      ctx.fillRect(0, 0, w, h - 15);
      ctx.strokeStyle = '#cbd5e1';
      ctx.lineWidth = 2.2;
      ctx.beginPath();
      ctx.ellipse(w / 2, h / 2 - 4, 16, 9, 0, 0, Math.PI * 2);
      ctx.stroke();
      ctx.beginPath();
      ctx.moveTo(w / 2 - 14, h / 2 - 14);
      ctx.lineTo(w / 2 + 14, h / 2 + 6);
      ctx.strokeStyle = '#ef4444';
      ctx.stroke();
    }

    // Bottom status bar
    ctx.fillStyle = 'rgba(9, 13, 22, 0.82)';
    ctx.fillRect(0, h - 15, w, 15);
    ctx.font = '800 8.5px system-ui, sans-serif';
    ctx.fillStyle = gripAccent;
    ctx.textAlign = 'center';
    ctx.fillText(gripLabel, w / 2, h - 4);

    // Incoming move QTE ring override
    if (engine.incomingMove) {
      const def = MOVES[engine.incomingMove.type];
      const rem = clamp(engine.incomingMove.timer / engine.incomingMove.duration, 0, 1);

      ctx.fillStyle = 'rgba(5, 8, 16, 0.64)';
      ctx.fillRect(0, 0, w, h);

      const ringR = 11 + rem * (Math.min(w, h) * 0.42);
      ctx.beginPath();
      ctx.arc(w / 2, h / 2 - 2, ringR, 0, Math.PI * 2);
      ctx.strokeStyle = def.color;
      ctx.lineWidth = 3.5;
      ctx.stroke();

      this._drawMoveGlyph(ctx, w / 2, h / 2 - 4, def.symbol, def.color, Math.min(16, h * 0.24));

      ctx.font = '900 9px system-ui, sans-serif';
      ctx.fillStyle = def.color;
      ctx.textAlign = 'center';
      ctx.fillText(def.name.toUpperCase(), w / 2, h - 4);
    }

    ctx.restore();
  }

  _drawMoveGlyph(ctx, cx, cy, symbol, color, size) {
    ctx.save();
    ctx.translate(cx, cy);
    ctx.strokeStyle = color;
    ctx.fillStyle = color;
    ctx.lineWidth = 2.4;
    ctx.lineCap = 'round';
    ctx.lineJoin = 'round';

    if (symbol === 'wave') {
      ctx.beginPath(); ctx.arc(0, 0, 3, 0, Math.PI * 2); ctx.fill();
      for (const r of [size * 0.48, size * 0.82]) {
        ctx.beginPath(); ctx.arc(0, 0, r, -0.75, 0.75); ctx.stroke();
        ctx.beginPath(); ctx.arc(0, 0, r, Math.PI - 0.75, Math.PI + 0.75); ctx.stroke();
      }
    } else if (symbol === 'magnet') {
      const r = size * 0.52;
      ctx.beginPath(); ctx.arc(0, -2, r, Math.PI, 0, false);
      ctx.lineTo(r, size * 0.45); ctx.moveTo(-r, -2); ctx.lineTo(-r, size * 0.45); ctx.stroke();
      ctx.fillRect(-r - 2.5, size * 0.25, 5, 5);
      ctx.fillRect(r - 2.5, size * 0.25, 5, 5);
    } else {
      ctx.beginPath();
      ctx.moveTo(2, -size * 0.78); ctx.lineTo(-size * 0.45, 1); ctx.lineTo(1, 1);
      ctx.lineTo(-2, size * 0.78); ctx.lineTo(size * 0.48, -2); ctx.lineTo(-1, -2);
      ctx.closePath(); ctx.fill();
    }
    ctx.restore();
  }
}
