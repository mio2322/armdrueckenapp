import {
  Engine16x9,
  MODES_16X9,
  DIFFICULTIES_16X9,
  DEFAULT_TUNING_16X9
} from './engine16x9.js';
import { Renderer16x9 } from './renderer16x9.js';
import { sound16x9 } from './sound16x9.js';

const stageCanvas = document.getElementById('stageCanvas');
const handCanvas = document.getElementById('handCanvas');
const bgScene = document.getElementById('bgScene');

const renderer = new Renderer16x9(stageCanvas, handCanvas);
const engine = new Engine16x9();

// HUD elements
const playerStaminaFill = document.getElementById('playerStaminaFill');
const aiStaminaFill = document.getElementById('aiStaminaFill');
const gaugeNeedle = document.getElementById('gaugeNeedle');
const angleBadge = document.getElementById('angleBadge');
const handBox = document.getElementById('handBox');

// Arc buttons container (Ebene 2 only)
const arcLayer = document.getElementById('arcLayer');
const attackBtns = [
  document.getElementById('atkToproll'),
  document.getElementById('atkHook'),
  document.getElementById('atkHit')
];
const counterBtns = [
  document.getElementById('cntToproll'),
  document.getElementById('cntHook'),
  document.getElementById('cntHit')
];

// Overlays & controls
const rotateOverlay = document.getElementById('rotateOverlay');
const rotateOverrideBtn = document.getElementById('rotateOverrideBtn');
const startOverlay = document.getElementById('startOverlay');
const resultOverlay = document.getElementById('resultOverlay');
const resultTitle = document.getElementById('resultTitle');
const resultSub = document.getElementById('resultSub');
const resultStats = document.getElementById('resultStats');
const startPlayBtn = document.getElementById('startPlayBtn');
const rematchBtn = document.getElementById('rematchBtn');
const switchModeResultBtn = document.getElementById('switchModeResultBtn');

const modeQuickBtns = document.querySelectorAll('[data-mode-quick]');
const modeCards = document.querySelectorAll('[data-mode-card]');
const diffBtns = document.querySelectorAll('[data-diff]');
const padModeBtns = document.querySelectorAll('[data-pad-mode]');

const soundBtn = document.getElementById('soundBtn');
const vibBtn = document.getElementById('vibBtn');
const tuningBtn = document.getElementById('tuningBtn');
const menuBtn = document.getElementById('menuBtn');
const tuningDrawer = document.getElementById('tuningDrawer');
const tuningCloseBtn = document.getElementById('tuningCloseBtn');
const tuningResetBtn = document.getElementById('tuningResetBtn');
const dangerGlowToggle = document.getElementById('tuneDangerGlow');

// App state
let currentMode = 'level2';
let currentDifficulty = 'normal';
let isPlaying = false;
let ignorePortraitWarning = false;
let tuning = { ...DEFAULT_TUNING_16X9 };

// Multi-Touch pointer state with strict Touch-Lock!
// Outer pads steer the finger-free center sight circles (either 1:1 absolute mirror or relative touchpad).
const pointers = {
  left: { id: null, active: false, isTouch: false, px: 0, py: 0, lastPx: 0, lastPy: 0, normX: 0, normY: 0, lastT: 0, flickSpeed: 0 },
  right: { id: null, active: false, isTouch: false, px: 0, py: 0, lastPx: 0, lastPy: 0, normX: 0, normY: 0, lastT: 0, flickSpeed: 0, lastTapMs: 0 }
};

// Desktop keyboard fallback
const keys = new Set();
const kbLeft = { x: 0, y: 0 };

function clamp(v, min, max) {
  return Math.max(min, Math.min(max, v));
}

function positionArcButtons() {
  const { leftBtns, rightBtns, btnSize } = renderer.getArcButtonPositions();
  attackBtns.forEach((btn, idx) => {
    const pos = leftBtns[idx];
    btn.style.width = `${btnSize}px`;
    btn.style.height = `${btnSize}px`;
    btn.style.left = `${pos.x - btnSize / 2}px`;
    btn.style.top = `${pos.y - btnSize / 2}px`;
  });
  counterBtns.forEach((btn, idx) => {
    const pos = rightBtns[idx];
    btn.style.width = `${btnSize}px`;
    btn.style.height = `${btnSize}px`;
    btn.style.left = `${pos.x - btnSize / 2}px`;
    btn.style.top = `${pos.y - btnSize / 2}px`;
  });
}

function checkOrientation() {
  const isPortrait = window.innerHeight > window.innerWidth * 1.04;
  rotateOverlay.classList.toggle('hidden', !isPortrait || ignorePortraitWarning);
}

function handleResize() {
  renderer.resize();
  positionArcButtons();
  checkOrientation();
}

function setMode(modeId, restartIfPlaying = false) {
  currentMode = MODES_16X9[modeId] ? modeId : 'level2';
  const meta = MODES_16X9[currentMode];

  modeQuickBtns.forEach((b) => b.classList.toggle('active', b.dataset.modeQuick === currentMode));
  modeCards.forEach((c) => c.classList.toggle('selected', c.dataset.modeCard === currentMode));

  arcLayer.classList.toggle('hidden', !meta.hasArcButtons);
  engine.reset(currentMode, currentDifficulty);

  if (restartIfPlaying) {
    startMatch();
  }
}

function setDifficulty(diffId) {
  currentDifficulty = DIFFICULTIES_16X9[diffId] ? diffId : 'normal';
  diffBtns.forEach((b) => b.classList.toggle('active', b.dataset.diff === currentDifficulty));
  engine.reset(currentMode, currentDifficulty);
}

function setPadMode(mode) {
  tuning.padMode = mode === 'relative' ? 'relative' : 'absolute';
  padModeBtns.forEach((b) => b.classList.toggle('active', b.dataset.padMode === tuning.padMode));
}

function startMatch() {
  sound16x9.unlock();
  engine.reset(currentMode, currentDifficulty);
  kbLeft.x = 0;
  kbLeft.y = 0;
  pointers.left.normX = 0;
  pointers.left.normY = 0;
  pointers.right.normX = 0;
  pointers.right.normY = 0;
  isPlaying = true;
  startOverlay.classList.add('hidden');
  resultOverlay.classList.add('hidden');
  handleResize();
}

function openMenu() {
  isPlaying = false;
  resultOverlay.classList.add('hidden');
  startOverlay.classList.remove('hidden');
}

function showResult() {
  isPlaying = false;
  const won = engine.winner === 'player';
  const meta = MODES_16X9[currentMode];
  const other = currentMode === 'level1' ? 'level2' : 'level1';

  resultTitle.textContent = won ? 'SIEG! ARM AUF DEM TISCH!' : 'NIEDERLAGE!';
  resultTitle.className = won ? 'result-title win' : 'result-title lose';
  resultSub.textContent = `${meta.shortName} · ${DIFFICULTIES_16X9[currentDifficulty].label} · ${engine.time.toFixed(1)}s`;
  resultStats.textContent =
    currentMode === 'level2'
      ? `Konter: ${engine.stats.countersLanded} · Fehl-Konter: ${engine.stats.wrongCounters} · Treffer: ${engine.stats.movesLanded} · Boosts: ${engine.stats.boostsUsed}`
      : `Match-Dauer: ${engine.time.toFixed(1)}s · Slip-Boosts: ${engine.stats.boostsUsed}`;
  switchModeResultBtn.textContent = `Zu ${MODES_16X9[other].shortName} wechseln`;
  resultOverlay.classList.remove('hidden');
}

// --- MULTI-TOUCH & MOUSE CONTROLS (Outer Pads -> Center Finger-Free Sight Circles!) ---
function getCanvasPos(e) {
  const rect = stageCanvas.getBoundingClientRect();
  return { x: e.clientX - rect.left, y: e.clientY - rect.top };
}

function updatePointerSide(side, e, isDown = false, useViewDirect = false) {
  const p = pointers[side];
  const { x, y } = getCanvasPos(e);
  const isTouch = e.pointerType === 'touch';
  const now = performance.now() / 1000;
  const dt = Math.max(0.008, now - (p.lastT || now - 0.016));

  let nextNormX = p.normX;
  let nextNormY = p.normY;

  if (useViewDirect) {
    // Desktop mouse directly hovering/dragging over the center sight circle
    const norm = renderer.screenToView(side, x, y);
    nextNormX = clamp(norm.x, -1.0, 1.0);
    nextNormY = clamp(norm.y, -1.0, 1.0);
  } else if (tuning.padMode === 'relative') {
    // Laptop-style relative touchpad steering on outer pad
    const pad = side === 'left' ? renderer.layout.leftPad : renderer.layout.rightPad;
    if (!isDown) {
      const sensitivity = 1.45;
      const dx = ((x - p.lastPx) / pad.r) * sensitivity;
      const dy = ((y - p.lastPy) / pad.r) * sensitivity;
      nextNormX = clamp(p.normX + dx, -0.95, 0.95);
      nextNormY = clamp(p.normY + dy, -0.95, 0.95);
      // Keep inside unit circle smoothly
      const d = Math.hypot(nextNormX, nextNormY);
      if (d > 0.92) {
        nextNormX = (nextNormX / d) * 0.92;
        nextNormY = (nextNormY / d) * 0.92;
      }
    }
  } else {
    // 1:1 Absolute Mirror Pad (top-left in outer pad = top-left in center sight circle!)
    const norm = renderer.screenToPad(side, x, y);
    nextNormX = clamp(norm.x, -1.0, 1.0);
    nextNormY = clamp(norm.y, -1.0, 1.0);
  }

  const speed = isDown ? 0 : Math.hypot(nextNormX - p.normX, nextNormY - p.normY) / dt;

  p.active = true;
  p.isTouch = isTouch;
  p.lastPx = x;
  p.lastPy = y;
  p.px = x;
  p.py = y;
  p.normX = nextNormX;
  p.normY = nextNormY;
  p.lastT = now;
  p.flickSpeed = speed;
}

stageCanvas.addEventListener('pointerdown', (e) => {
  e.preventDefault();
  sound16x9.unlock();
  if (!isPlaying) return;

  const { x, y } = getCanvasPos(e);
  const padHit = renderer.hitTestPad(x, y);
  const side = padHit || (x < renderer.width / 2 ? 'left' : 'right');
  const useViewDirect = !padHit && e.pointerType === 'mouse';

  if (pointers[side].id === null || e.pointerType === 'mouse') {
    pointers[side].id = e.pointerId;
    try { stageCanvas.setPointerCapture(e.pointerId); } catch (_) {}
    updatePointerSide(side, e, true, useViewDirect);

    // Double-tap on right pad triggers Aufhol-Boost (Slip) when no counter active
    if (side === 'right' && !engine.incomingMove) {
      const nowMs = performance.now();
      if (nowMs - pointers.right.lastTapMs < 290) {
        engine.triggerBoost(tuning);
        pointers.right.lastTapMs = 0;
      } else {
        pointers.right.lastTapMs = nowMs;
      }
    }
  }
});

stageCanvas.addEventListener('pointermove', (e) => {
  if (!isPlaying) return;

  // Desktop mouse convenience: hovering over right half steers right defense smoothly
  if (e.pointerType === 'mouse' && pointers.right.id === null && pointers.left.id === null) {
    const { x, y } = getCanvasPos(e);
    if (x >= renderer.width / 2) {
      const padHit = renderer.hitTestPad(x, y) === 'right';
      updatePointerSide('right', e, false, !padHit);
    }
    return;
  }

  if (e.pointerId === pointers.left.id) {
    e.preventDefault();
    updatePointerSide('left', e, false, false);
  } else if (e.pointerId === pointers.right.id) {
    e.preventDefault();
    updatePointerSide('right', e, false, false);
  }
});

function releasePointer(e) {
  if (e.pointerId === pointers.left.id) {
    pointers.left.id = null;
    pointers.left.active = false;
    pointers.left.flickSpeed = 0;
  }
  if (e.pointerId === pointers.right.id) {
    pointers.right.id = null;
    pointers.right.active = false;
    pointers.right.flickSpeed = 0;
  }
}

stageCanvas.addEventListener('pointerup', releasePointer);
stageCanvas.addEventListener('pointercancel', releasePointer);

// --- STRICT TOUCH-LOCK FOR 3+3 ARC BUTTONS ---
attackBtns.forEach((btn) => {
  btn.addEventListener('pointerdown', (e) => {
    e.preventDefault();
    e.stopPropagation();
    sound16x9.unlock();
    if (!isPlaying) return;
    if (e.pointerId === pointers.left.id || e.pointerId === pointers.right.id) return;
    const ok = engine.triggerPlayerAttack(btn.dataset.attack, tuning);
    if (ok) {
      btn.classList.add('fired');
      setTimeout(() => btn.classList.remove('fired'), 180);
    }
  });
});

counterBtns.forEach((btn) => {
  btn.addEventListener('pointerdown', (e) => {
    e.preventDefault();
    e.stopPropagation();
    sound16x9.unlock();
    if (!isPlaying) return;
    if (e.pointerId === pointers.left.id || e.pointerId === pointers.right.id) return;
    const res = engine.triggerCounter(btn.dataset.counter, tuning);
    if (res === 'success') {
      btn.classList.add('fired');
      setTimeout(() => btn.classList.remove('fired'), 220);
    } else if (res === 'wrong') {
      btn.classList.add('wrong');
      setTimeout(() => btn.classList.remove('wrong'), 300);
    }
  });
});

// --- DESKTOP KEYBOARD CONTROLS ---
window.addEventListener('keydown', (e) => {
  if (!isPlaying) return;
  const k = e.key.toLowerCase();
  if (['w', 'a', 's', 'd', 'arrowup', 'arrowdown', 'arrowleft', 'arrowright'].includes(k)) {
    keys.add(k);
  }
  if (k === '1') engine.triggerPlayerAttack('toproll', tuning);
  if (k === '2') engine.triggerPlayerAttack('hook', tuning);
  if (k === '3') engine.triggerPlayerAttack('hit', tuning);
  if (k === 'j') engine.triggerCounter('toproll', tuning);
  if (k === 'k') engine.triggerCounter('hook', tuning);
  if (k === 'l') engine.triggerCounter('hit', tuning);
  if (k === ' ') {
    e.preventDefault();
    engine.triggerBoost(tuning);
  }
});

window.addEventListener('keyup', (e) => {
  keys.delete(e.key.toLowerCase());
});

// --- UI BUTTONS & TUNING ---
rotateOverrideBtn.addEventListener('click', () => {
  ignorePortraitWarning = true;
  checkOrientation();
  handleResize();
});

modeQuickBtns.forEach((btn) => {
  btn.addEventListener('click', () => setMode(btn.dataset.modeQuick, isPlaying));
});
modeCards.forEach((card) => {
  card.addEventListener('click', () => setMode(card.dataset.modeCard, false));
});
diffBtns.forEach((btn) => {
  btn.addEventListener('click', () => setDifficulty(btn.dataset.diff));
});
padModeBtns.forEach((btn) => {
  btn.addEventListener('click', () => setPadMode(btn.dataset.padMode));
});

startPlayBtn.addEventListener('click', startMatch);
rematchBtn.addEventListener('click', startMatch);
menuBtn.addEventListener('click', openMenu);
switchModeResultBtn.addEventListener('click', () => {
  setMode(currentMode === 'level1' ? 'level2' : 'level1', true);
});

soundBtn.addEventListener('click', () => {
  sound16x9.setSoundEnabled(!sound16x9.soundEnabled);
  soundBtn.textContent = sound16x9.soundEnabled ? '🔊' : '🔇';
});

vibBtn.addEventListener('click', () => {
  sound16x9.setVibrateEnabled(!sound16x9.vibrateEnabled);
  vibBtn.classList.toggle('muted', !sound16x9.vibrateEnabled);
});

tuningBtn.addEventListener('click', () => tuningDrawer.classList.toggle('hidden'));
tuningCloseBtn.addEventListener('click', () => tuningDrawer.classList.add('hidden'));

const sliderSpecs = [
  { id: 'tuneViscosity', key: 'viscosity', out: 'valViscosity', fmt: (v) => `${v.toFixed(2)}x` },
  { id: 'tuneCounter', key: 'counterWindow', out: 'valCounter', fmt: (v) => `${v.toFixed(2)}s` },
  { id: 'tuneArmSpeed', key: 'armSpeed', out: 'valArmSpeed', fmt: (v) => `${v.toFixed(2)}x` },
  { id: 'tuneStamina', key: 'staminaCost', out: 'valStamina', fmt: (v) => `${v.toFixed(2)}x` }
];

function syncSliders() {
  for (const s of sliderSpecs) {
    const el = document.getElementById(s.id);
    const out = document.getElementById(s.out);
    if (el && out) {
      el.value = tuning[s.key];
      out.textContent = s.fmt(tuning[s.key]);
    }
  }
  dangerGlowToggle.checked = tuning.dangerRimGlow;
  setPadMode(tuning.padMode);
}

for (const s of sliderSpecs) {
  const el = document.getElementById(s.id);
  const out = document.getElementById(s.out);
  el.addEventListener('input', () => {
    tuning[s.key] = parseFloat(el.value);
    out.textContent = s.fmt(tuning[s.key]);
  });
}

dangerGlowToggle.addEventListener('change', () => {
  tuning.dangerRimGlow = dangerGlowToggle.checked;
});

tuningResetBtn.addEventListener('click', () => {
  tuning = { ...DEFAULT_TUNING_16X9 };
  syncSliders();
});

// --- HUD SYNC + 60FPS GAME LOOP ---
function updateHudDom() {
  playerStaminaFill.style.width = `${Math.round(engine.playerStamina * 100)}%`;
  aiStaminaFill.style.width = `${Math.round(engine.aiStamina * 100)}%`;

  playerStaminaFill.classList.toggle('atem-glow', engine.inAtemKern && engine.playerExhaustTimer <= 0);
  playerStaminaFill.classList.toggle('exhausted', engine.playerExhaustTimer > 0 || engine.playerStamina < 0.22);

  const needleDeg = (engine.armAngle / 90) * 62;
  gaugeNeedle.style.transform = `translateX(-50%) rotate(${needleDeg.toFixed(1)}deg)`;

  const deg = Math.round(engine.armAngle);
  angleBadge.textContent = `${deg > 0 ? '+' : ''}${deg}°`;

  handBox.classList.toggle('qte-active', !!engine.incomingMove);
  bgScene.classList.toggle('manga-flash', engine.bwFlashTimer > 0);

  if (currentMode === 'level2') {
    const costs = { toproll: 0.28, hook: 0.24, hit: 0.34 };
    attackBtns.forEach((btn) => {
      const c = (costs[btn.dataset.attack] || 0.28) * tuning.staminaCost;
      const disabled = engine.playerStamina < c || engine.playerMoveCooldown > 0 || engine.playerExhaustTimer > 0;
      btn.classList.toggle('dimmed', disabled);
    });
  }
}

let lastNow = performance.now();

function tick(now) {
  const dt = Math.min(0.05, (now - lastNow) / 1000);
  lastNow = now;

  if (isPlaying) {
    // Desktop WASD movement for left attack
    const kbSpeed = 2.4;
    let dx = 0;
    let dy = 0;
    if (keys.has('a') || keys.has('arrowleft')) dx -= 1;
    if (keys.has('d') || keys.has('arrowright')) dy += 1;
    if (keys.has('w') || keys.has('arrowup')) dy -= 1;
    if (keys.has('s') || keys.has('arrowdown')) dy += 1;
    if (dx !== 0 || dy !== 0) {
      const len = Math.hypot(dx, dy);
      kbLeft.x = clamp(kbLeft.x + (dx / len) * kbSpeed * dt, -0.88, 0.88);
      kbLeft.y = clamp(kbLeft.y + (dy / len) * kbSpeed * dt, -0.88, 0.88);
    }

    // In relative pad mode, keep last target even after lifting thumb!
    const leftTarget = pointers.left.active || tuning.padMode === 'relative'
      ? (pointers.left.active ? { x: pointers.left.normX, y: pointers.left.normY } : { x: kbLeft.x || pointers.left.normX, y: kbLeft.y || pointers.left.normY })
      : { x: kbLeft.x, y: kbLeft.y };

    const rightTarget = pointers.right.active || tuning.padMode === 'relative'
      ? { x: pointers.right.normX, y: pointers.right.normY }
      : null;

    engine.setInput(
      {
        leftTarget,
        rightTarget,
        rightFlickSpeed: pointers.right.flickSpeed
      },
      tuning
    );
    pointers.right.flickSpeed *= 0.4;

    const wasFinished = engine.finished;
    engine.step(dt, tuning, now);

    if (!wasFinished && engine.finished) {
      setTimeout(showResult, 500);
    }
  }

  updateHudDom();
  renderer.render(engine, pointers, tuning);
  requestAnimationFrame(tick);
}

// Init
syncSliders();
setMode('level2', false);
setDifficulty('normal');
handleResize();
window.addEventListener('resize', handleResize);
window.addEventListener('orientationchange', () => setTimeout(handleResize, 120));
requestAnimationFrame(tick);
