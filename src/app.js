import { VERSIONS, DIFFICULTIES, DEFAULT_TUNING, clamp } from './config.js';
import { EngineA } from './engineA.js';
import { EngineB } from './engineB.js';
import { GameRenderer } from './renderer.js';
import { sound } from './sound.js';

const canvas = document.getElementById('gameCanvas');
const renderer = new GameRenderer(canvas);

// UI elements
const versionBtns = document.querySelectorAll('[data-version-switch]');
const startOverlay = document.getElementById('startOverlay');
const resultOverlay = document.getElementById('resultOverlay');
const resultTitle = document.getElementById('resultTitle');
const resultSub = document.getElementById('resultSub');
const resultStats = document.getElementById('resultStats');
const actionBarA = document.getElementById('actionBarA');
const hintBar = document.getElementById('hintBar');
const defActionBtn = document.getElementById('defActionBtn');
const moveBtns = document.querySelectorAll('[data-move]');
const tuningDrawer = document.getElementById('tuningDrawer');
const tuningToggleBtn = document.getElementById('tuningToggleBtn');
const tuningCloseBtn = document.getElementById('tuningCloseBtn');
const tuningResetBtn = document.getElementById('tuningResetBtn');
const soundToggleBtn = document.getElementById('soundToggleBtn');
const menuBtn = document.getElementById('menuBtn');
const startPlayBtn = document.getElementById('startPlayBtn');
const rematchBtn = document.getElementById('rematchBtn');
const switchAbBtn = document.getElementById('switchAbBtn');
const diffBtns = document.querySelectorAll('[data-diff]');
const menuVersionCards = document.querySelectorAll('[data-menu-version]');

// App state
let currentVersion = 'A';
let currentDifficulty = 'normal';
let isPlaying = false;
let tuning = { ...DEFAULT_TUNING };
let engine = new EngineA();

// Multi-touch pointer tracking (left & right thumbs completely independent!)
const pointers = {
  left: { id: null, active: false, isTouch: false, px: 0, py: 0, normX: 0, normY: 0, lastT: 0, flickSpeed: 0 },
  right: { id: null, active: false, isTouch: false, px: 0, py: 0, normX: 0, normY: 0, lastT: 0, flickSpeed: 0 }
};

// Desktop keyboard fallback for Left Attack (WASD / Arrows)
const keys = new Set();
const kbLeft = { x: 0, y: 0 };

function createEngine(versionId) {
  const next = versionId === 'B' ? new EngineB() : new EngineA();
  next.reset(currentDifficulty);
  return next;
}

function setVersion(versionId, restartImmediately = false) {
  currentVersion = versionId === 'B' ? 'B' : 'A';
  const meta = VERSIONS[currentVersion];

  // Update top A/B switcher buttons
  versionBtns.forEach((btn) => {
    btn.classList.toggle('active', btn.dataset.versionSwitch === currentVersion);
  });

  // Update menu cards
  menuVersionCards.forEach((card) => {
    card.classList.toggle('selected', card.dataset.menuVersion === currentVersion);
  });

  // Show/hide Version A bottom action bar (Version B = Zero Buttons!)
  actionBarA.classList.toggle('hidden', !meta.hasActionBar);
  const isTouchDevice = 'ontouchstart' in window || navigator.maxTouchPoints > 0;
  hintBar.textContent = isTouchDevice ? meta.tipsMobile : meta.tipsDesktop;

  // Rebuild engine & relayout canvas
  engine = createEngine(currentVersion);
  requestAnimationFrame(() => renderer.resize());

  if (restartImmediately) {
    startMatch();
  }
}

function setDifficulty(diffId) {
  currentDifficulty = DIFFICULTIES[diffId] ? diffId : 'normal';
  diffBtns.forEach((btn) => {
    btn.classList.toggle('active', btn.dataset.diff === currentDifficulty);
  });
  engine.reset(currentDifficulty);
}

function startMatch() {
  sound.unlock();
  engine.reset(currentDifficulty);
  kbLeft.x = 0;
  kbLeft.y = 0;
  isPlaying = true;
  startOverlay.classList.add('hidden');
  resultOverlay.classList.add('hidden');
  renderer.resize();
}

function openMenu() {
  isPlaying = false;
  resultOverlay.classList.add('hidden');
  startOverlay.classList.remove('hidden');
}

function showResult() {
  isPlaying = false;
  const won = engine.winner === 'player';
  const meta = VERSIONS[currentVersion];
  const otherVersion = currentVersion === 'A' ? 'B' : 'A';

  resultTitle.textContent = won ? '🏆 DU HAST GEWONNEN!' : '💥 ARM AUF DEM TISCH!';
  resultTitle.className = won ? 'result-title win' : 'result-title lose';
  resultSub.textContent = `${meta.shortName} (${meta.title}) · ${DIFFICULTIES[currentDifficulty].label} · ${engine.time.toFixed(1)}s`;
  resultStats.textContent = `Konter: ${engine.stats.countersLanded} · Treffer: ${engine.stats.movesLanded} · Boosts: ${engine.stats.boostsUsed}`;
  switchAbBtn.textContent = `Direkt mit ${VERSIONS[otherVersion].shortName} vergleichen`;
  resultOverlay.classList.remove('hidden');
}

// --- MULTI-TOUCH & MOUSE INPUT HANDLING ---
function getCanvasPos(e) {
  const rect = canvas.getBoundingClientRect();
  return { x: e.clientX - rect.left, y: e.clientY - rect.top };
}

function updatePointerSide(side, e, isDown = false) {
  const p = pointers[side];
  const { x, y } = getCanvasPos(e);
  const isTouch = e.pointerType === 'touch';
  const offset = isTouch ? tuning.thumbOffset : 0;
  const norm = renderer.screenToArena(side, x, y, offset);

  const now = performance.now() / 1000;
  const dt = Math.max(0.008, now - (p.lastT || now - 0.016));
  const speed = isDown ? 0 : Math.hypot(norm.x - p.normX, norm.y - p.normY) / dt;

  p.active = true;
  p.isTouch = isTouch;
  p.px = x;
  p.py = y;
  p.normX = clamp(norm.x, -1.1, 1.1);
  p.normY = clamp(norm.y, -1.1, 1.1);
  p.lastT = now;
  p.flickSpeed = speed;
}

canvas.addEventListener('pointerdown', (e) => {
  e.preventDefault();
  sound.unlock();
  if (!isPlaying) return;

  const { x } = getCanvasPos(e);
  const side = x < renderer.width / 2 ? 'left' : 'right';

  // Assign pointer to side if free (or overwrite if mouse)
  if (pointers[side].id === null || e.pointerType === 'mouse') {
    pointers[side].id = e.pointerId;
    try { canvas.setPointerCapture(e.pointerId); } catch (_) {}
    updatePointerSide(side, e, true);
  }

  // Instant Counter / Parry when tapping the right side during an incoming enemy move!
  if (side === 'right' && engine.incomingMove) {
    engine.triggerDefenseAction(tuning, true);
  }
});

canvas.addEventListener('pointermove', (e) => {
  if (!isPlaying) return;

  // On desktop mouse: hovering over the right half smoothly steers defense even without holding click!
  if (e.pointerType === 'mouse' && pointers.right.id === null && pointers.left.id === null) {
    const { x } = getCanvasPos(e);
    if (x >= renderer.width / 2) {
      updatePointerSide('right', e, false);
    }
    return;
  }

  if (e.pointerId === pointers.left.id) {
    e.preventDefault();
    updatePointerSide('left', e, false);
  } else if (e.pointerId === pointers.right.id) {
    e.preventDefault();
    updatePointerSide('right', e, false);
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

canvas.addEventListener('pointerup', releasePointer);
canvas.addEventListener('pointercancel', releasePointer);

// --- DESKTOP KEYBOARD CONTROLS ---
window.addEventListener('keydown', (e) => {
  if (!isPlaying) return;
  const k = e.key.toLowerCase();
  if (['w', 'a', 's', 'd', 'arrowup', 'arrowdown', 'arrowleft', 'arrowright'].includes(k)) {
    keys.add(k);
  }
  if (k === '1') engine.triggerPlayerMove('shock', tuning);
  if (k === '2') engine.triggerPlayerMove('glue', tuning);
  if (k === '3') engine.triggerPlayerMove('snap', tuning);
  if (k === 'q' || k === 'shift') engine.triggerPlayerMove('surge', tuning);
  if (k === ' ') {
    e.preventDefault();
    engine.triggerDefenseAction(tuning, false);
  }
});

window.addEventListener('keyup', (e) => {
  keys.delete(e.key.toLowerCase());
});

// --- VERSION A BOTTOM BUTTONS (pointerdown for zero touch latency!) ---
moveBtns.forEach((btn) => {
  btn.addEventListener('pointerdown', (e) => {
    e.preventDefault();
    e.stopPropagation();
    sound.unlock();
    if (isPlaying) {
      engine.triggerPlayerMove(btn.dataset.move, tuning);
    }
  });
});

defActionBtn.addEventListener('pointerdown', (e) => {
  e.preventDefault();
  e.stopPropagation();
  sound.unlock();
  if (isPlaying) {
    engine.triggerDefenseAction(tuning, false);
  }
});

// --- TOP BAR, MENU & TUNING WIRING ---
versionBtns.forEach((btn) => {
  btn.addEventListener('click', () => {
    setVersion(btn.dataset.versionSwitch, isPlaying);
  });
});

menuVersionCards.forEach((card) => {
  card.addEventListener('click', () => {
    setVersion(card.dataset.menuVersion, false);
  });
});

diffBtns.forEach((btn) => {
  btn.addEventListener('click', () => setDifficulty(btn.dataset.diff));
});

startPlayBtn.addEventListener('click', startMatch);
rematchBtn.addEventListener('click', startMatch);
menuBtn.addEventListener('click', openMenu);

switchAbBtn.addEventListener('click', () => {
  const other = currentVersion === 'A' ? 'B' : 'A';
  setVersion(other, true);
});

soundToggleBtn.addEventListener('click', () => {
  sound.setEnabled(!sound.enabled);
  soundToggleBtn.textContent = sound.enabled ? '🔊' : '🔇';
});

tuningToggleBtn.addEventListener('click', () => {
  tuningDrawer.classList.toggle('hidden');
});
tuningCloseBtn.addEventListener('click', () => {
  tuningDrawer.classList.add('hidden');
});

// Wire live tuning sliders
const sliderMap = [
  { id: 'tuneViscosity', key: 'viscosity', out: 'valViscosity', fmt: (v) => `${v.toFixed(2)}x` },
  { id: 'tuneCounter', key: 'counterWindow', out: 'valCounter', fmt: (v) => `${v.toFixed(2)}s` },
  { id: 'tuneArmSpeed', key: 'armSpeed', out: 'valArmSpeed', fmt: (v) => `${v.toFixed(2)}x` },
  { id: 'tuneStamina', key: 'staminaCost', out: 'valStamina', fmt: (v) => `${v.toFixed(2)}x` },
  { id: 'tuneOffset', key: 'thumbOffset', out: 'valOffset', fmt: (v) => `${Math.round(v)}px` }
];

function syncSlidersFromTuning() {
  for (const s of sliderMap) {
    const el = document.getElementById(s.id);
    const out = document.getElementById(s.out);
    if (el && out) {
      el.value = tuning[s.key];
      out.textContent = s.fmt(tuning[s.key]);
    }
  }
}

for (const s of sliderMap) {
  const el = document.getElementById(s.id);
  const out = document.getElementById(s.out);
  el.addEventListener('input', () => {
    tuning[s.key] = parseFloat(el.value);
    out.textContent = s.fmt(tuning[s.key]);
  });
}

tuningResetBtn.addEventListener('click', () => {
  tuning = { ...DEFAULT_TUNING };
  syncSlidersFromTuning();
});

// --- MAIN 60FPS LOOP ---
let lastTime = performance.now();

function tick(now) {
  const dt = Math.min(0.05, (now - lastTime) / 1000);
  lastTime = now;

  if (isPlaying) {
    // Desktop WASD smoothly moves left target
    const kbSpeed = 2.4;
    let dx = 0;
    let dy = 0;
    if (keys.has('a') || keys.has('arrowleft')) dx -= 1;
    if (keys.has('d') || keys.has('arrowright')) dx += 1;
    if (keys.has('w') || keys.has('arrowup')) dy -= 1;
    if (keys.has('s') || keys.has('arrowdown')) dy += 1;
    if (dx !== 0 || dy !== 0) {
      const len = Math.hypot(dx, dy);
      kbLeft.x = clamp(kbLeft.x + (dx / len) * kbSpeed * dt, -0.88, 0.88);
      kbLeft.y = clamp(kbLeft.y + (dy / len) * kbSpeed * dt, -0.88, 0.88);
    }

    const leftTarget = pointers.left.active
      ? { x: pointers.left.normX, y: pointers.left.normY }
      : { x: kbLeft.x, y: kbLeft.y };
    const rightTarget = pointers.right.active
      ? { x: pointers.right.normX, y: pointers.right.normY }
      : null;

    engine.setInput(
      {
        leftTarget,
        rightTarget,
        leftFlickSpeed: pointers.left.flickSpeed,
        rightFlickSpeed: pointers.right.flickSpeed
      },
      tuning
    );

    // Decay flick speed once consumed
    pointers.left.flickSpeed *= 0.4;
    pointers.right.flickSpeed *= 0.4;

    const wasFinished = engine.finished;
    engine.step(dt, tuning);

    // Update Version A dynamic Counter / Boost button state
    if (currentVersion === 'A') {
      if (engine.incomingMove) {
        defActionBtn.classList.add('counter-alert');
        defActionBtn.textContent = '🛡️ JETZT KONTERN!';
      } else {
        defActionBtn.classList.remove('counter-alert');
        defActionBtn.textContent = '⚡ Aufhol-Boost';
      }
    }

    if (!wasFinished && engine.finished) {
      setTimeout(showResult, 420);
    }
  }

  renderer.render(engine, pointers);
  requestAnimationFrame(tick);
}

// Init
syncSlidersFromTuning();
setVersion('A', false);
setDifficulty('normal');
renderer.resize();
window.addEventListener('resize', () => renderer.resize());
requestAnimationFrame(tick);
