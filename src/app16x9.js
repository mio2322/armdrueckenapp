import {
  Engine16x9,
  MODES_16X9,
  DIFFICULTIES_16X9,
  DEFAULT_TUNING_16X9,
  getEnabledMoveIds
} from './engine16x9.js?v=20270102f';
import { Renderer16x9 } from './renderer16x9.js?v=20270102f';
import { sound16x9 } from './sound16x9.js?v=20270102f';
import { NetClient16x9, generateRoomCode } from './net16x9.js?v=20270102f';

const viewportEl = document.getElementById('viewportRoot');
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
const rightOpponentTag = document.getElementById('rightOpponentTag');
const pingBadge = document.getElementById('pingBadge');
const countdownOverlay = document.getElementById('countdownOverlay');
const countdownText = document.getElementById('countdownText');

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
const startOverlay = document.getElementById('startOverlay');
const resultOverlay = document.getElementById('resultOverlay');
const resultTitle = document.getElementById('resultTitle');
const resultSub = document.getElementById('resultSub');
const resultStats = document.getElementById('resultStats');
const startPlayBtn = document.getElementById('startPlayBtn');
const rematchBtn = document.getElementById('rematchBtn');
const switchModeResultBtn = document.getElementById('switchModeResultBtn');

// Online 1v1 Lobby elements
const tabBtns = document.querySelectorAll('[data-play-tab]');
const soloPanel = document.getElementById('soloPanel');
const onlinePanel = document.getElementById('onlinePanel');
const createRoomBtn = document.getElementById('createRoomBtn');
const joinRoomInput = document.getElementById('joinRoomInput');
const joinRoomBtn = document.getElementById('joinRoomBtn');
const roomActiveBox = document.getElementById('roomActiveBox');
const roomSetupBox = document.getElementById('roomSetupBox');
const roomCodeDisplay = document.getElementById('roomCodeDisplay');
const roomStatusText = document.getElementById('roomStatusText');
const shareInviteBtn = document.getElementById('shareInviteBtn');
const leaveRoomBtn = document.getElementById('leaveRoomBtn');

const modeCards = document.querySelectorAll('[data-mode-card]');
const diffBtns = document.querySelectorAll('[data-diff]');
const padModeBtns = document.querySelectorAll('[data-pad-mode]');
const orientBtns = document.querySelectorAll('[data-orient-mode]');
const menuModulesBox = document.getElementById('menuModulesBox');
const drawerModulesBox = document.getElementById('drawerModulesBox');
const moduleCheckboxes = document.querySelectorAll('[data-mod-key]');

const pauseBtn = document.getElementById('pauseBtn');
const pauseOverlay = document.getElementById('pauseOverlay');
const pauseSub = document.getElementById('pauseSub');
const resumeBtn = document.getElementById('resumeBtn');
const pauseRestartBtn = document.getElementById('pauseRestartBtn');
const pauseMenuBtn = document.getElementById('pauseMenuBtn');
const tuningBtn = document.getElementById('tuningBtn');
const tuningDrawer = document.getElementById('tuningDrawer');
const tuningCloseBtn = document.getElementById('tuningCloseBtn');
const tuningResetBtn = document.getElementById('tuningResetBtn');
const tuneSoundToggle = document.getElementById('tuneSound');
const tuneVibToggle = document.getElementById('tuneVib');
const vibLabel = document.getElementById('vibLabel');

// App state
let playTab = 'solo'; // 'solo' | 'online'
let currentMode = 'level2';
let currentDifficulty = 'normal';
let isPlaying = false;
let isPaused = false;
let isOnlineMatch = false;
let orientationPref = 'auto'; // 'auto' | 'portrait' | 'landscape'
let tuning = { ...DEFAULT_TUNING_16X9 };
let lastNetSendMs = 0;
let rematchWaitingLocal = false;
let rematchWaitingRemote = false;

// Multi-Touch pointer state with strict Touch-Lock
const pointers = {
  left: { id: null, active: false, isTouch: false, px: 0, py: 0, lastPx: 0, lastPy: 0, normX: 0, normY: 0, lastT: 0, flickSpeed: 0 },
  right: { id: null, active: false, isTouch: false, px: 0, py: 0, lastPx: 0, lastPy: 0, normX: 0, normY: 0, lastT: 0, flickSpeed: 0, lastTapMs: 0 }
};

const keys = new Set();
const kbLeft = { x: 0, y: 0 };

function clamp(v, min, max) {
  return Math.max(min, Math.min(max, v));
}

// --- REALTIME 1v1 NETWORKING (CLOUDFLARE DURABLE OBJECTS) ---
const net = new NetClient16x9({
  onJoined(msg) {
    roomSetupBox.classList.add('hidden');
    roomActiveBox.classList.remove('hidden');
    roomCodeDisplay.textContent = msg.room;
    pingBadge.classList.remove('hidden');

    if (msg.role === 'p2') {
      // Guest automatically adopts Host's chosen mode
      setMode(msg.mode || 'level2', false);
      roomStatusText.textContent = 'Verbunden! Warte auf Match-Start…';
      roomStatusText.className = 'room-status ready';
    } else {
      roomStatusText.textContent = msg.players >= 2
        ? 'Gegner verbunden! Match startet…'
        : 'Warte auf Freund… (1/2)';
      roomStatusText.className = msg.players >= 2 ? 'room-status ready' : 'room-status waiting';
      if (msg.players >= 2) {
        hostLaunchOnlineMatch();
      }
    }
  },

  onPeerJoined() {
    if (net.role === 'p1') {
      roomStatusText.textContent = 'Freund ist beigetreten! Match startet…';
      roomStatusText.className = 'room-status ready';
      hostLaunchOnlineMatch();
    }
  },

  onPeerLeft() {
    const wasActive = isPlaying || !resultOverlay.classList.contains('hidden');
    isPlaying = false;
    sound16x9.stopTension();
    countdownOverlay.classList.add('hidden');
    if (wasActive) {
      resultTitle.textContent = 'GEGNER GETRENNT';
      resultTitle.className = 'result-title lose';
      resultSub.textContent = 'Die Verbindung zum Freund wurde unterbrochen.';
      resultStats.textContent = 'Raum bleibt offen – oder starte ein neues Match.';
      rematchBtn.textContent = 'ZURÜCK ZUM MENÜ';
      resultOverlay.classList.remove('hidden');
    } else {
      roomStatusText.textContent = 'Gegner hat verlassen – warte auf neuen Spieler… (1/2)';
      roomStatusText.className = 'room-status waiting';
    }
  },

  onRoomFull() {
    roomStatusText.textContent = 'Raum ist bereits voll (2/2)! Erstelle einen neuen Raum.';
    roomStatusText.className = 'room-status error';
    roomActiveBox.classList.add('hidden');
    roomSetupBox.classList.remove('hidden');
  },

  onRtt(ms) {
    pingBadge.textContent = `${ms} ms`;
  },

  onError() {
    roomStatusText.textContent = 'Verbindungsfehler zum 1v1-Server – bitte kurz erneut versuchen.';
    roomStatusText.className = 'room-status error';
  },

  onClose() {
    pingBadge.classList.add('hidden');
  },

  onMessage(msg) {
    // Messages received by Host (p1) from Guest (p2)
    if (net.role === 'p1') {
      if (msg.type === 'g_in' && isPlaying) {
        engine.setRemoteInput(msg);
      } else if (msg.type === 'g_atk' && isPlaying) {
        engine.triggerRemoteAttack(msg.move, tuning);
      } else if (msg.type === 'g_cnt' && isPlaying) {
        engine.triggerRemoteCounter(msg.move, tuning);
      } else if (msg.type === 'g_boost' && isPlaying) {
        engine.triggerRemoteBoost(tuning);
      } else if (msg.type === 'rematch_req') {
        rematchWaitingRemote = true;
        if (rematchWaitingLocal) {
          hostLaunchOnlineMatch();
        } else {
          rematchBtn.textContent = '🔥 FREUND WILL REMATCH – ANNEHMEN!';
        }
      }
      return;
    }

    // Messages received by Guest (p2) from Host (p1)
    if (net.role === 'p2') {
      if (msg.type === 'start_countdown') {
        setMode(msg.mode || 'level2', false);
        if (msg.tuning) {
          tuning.viscosity = msg.tuning.viscosity ?? tuning.viscosity;
          tuning.counterWindow = msg.tuning.counterWindow ?? tuning.counterWindow;
          tuning.armSpeed = msg.tuning.armSpeed ?? tuning.armSpeed;
          tuning.staminaCost = msg.tuning.staminaCost ?? tuning.staminaCost;
          for (const mk of ['moveToproll', 'moveHook', 'moveHit', 'slipBoostEnabled', 'kingsMoveEnabled', 'dangerRimGlow']) {
            if (typeof msg.tuning[mk] === 'boolean') tuning[mk] = msg.tuning[mk];
          }
          syncSliders();
          syncVisibleMoveButtons();
        }
        beginMatchWithCountdown('p2');
      } else if (msg.type === 'snap') {
        const wasFin = engine.finished;
        engine.applyGuestSnapshot(msg.s, msg.ev, performance.now());
        if (!wasFin && engine.finished) {
          setTimeout(showResult, 500);
        }
      } else if (msg.type === 'rematch_req') {
        rematchWaitingRemote = true;
        if (!rematchWaitingLocal) {
          rematchBtn.textContent = '🔥 FREUND WILL REMATCH – ANNEHMEN!';
        }
      }
    }
  }
});

function hostLaunchOnlineMatch() {
  if (net.role !== 'p1' || !net.peerConnected) return;
  rematchWaitingLocal = false;
  rematchWaitingRemote = false;
  net.send({
    type: 'start_countdown',
    mode: currentMode,
    tuning: {
      viscosity: tuning.viscosity,
      counterWindow: tuning.counterWindow,
      armSpeed: tuning.armSpeed,
      staminaCost: tuning.staminaCost,
      moveToproll: tuning.moveToproll,
      moveHook: tuning.moveHook,
      moveHit: tuning.moveHit,
      slipBoostEnabled: tuning.slipBoostEnabled,
      kingsMoveEnabled: tuning.kingsMoveEnabled,
      dangerRimGlow: tuning.dangerRimGlow
    }
  });
  beginMatchWithCountdown('p1');
}

function beginMatchWithCountdown(role) {
  sound16x9.unlock();
  isOnlineMatch = role === 'p1' || role === 'p2';
  rightOpponentTag.textContent = isOnlineMatch ? 'FREUND' : 'KI';

  engine.reset(currentMode, currentDifficulty, role);
  kbLeft.x = 0;
  kbLeft.y = 0;
  pointers.left.normX = 0;
  pointers.left.normY = 0;
  pointers.right.normX = 0;
  pointers.right.normY = 0;
  rematchWaitingLocal = false;
  rematchWaitingRemote = false;
  rematchBtn.textContent = 'NOCHMAL';

  startOverlay.classList.add('hidden');
  resultOverlay.classList.add('hidden');
  pauseOverlay.classList.add('hidden');
  tuningDrawer.classList.add('hidden');
  isPaused = false;
  isPlaying = false;
  handleResize();

  // Crisp 3-2-1-LOS countdown for fair simultaneous online start!
  const steps = ['3', '2', '1', 'LOS!'];
  let i = 0;
  countdownOverlay.classList.remove('hidden');
  countdownText.textContent = steps[0];
  sound16x9.playWarning();

  const timer = setInterval(() => {
    i += 1;
    if (i < steps.length - 1) {
      countdownText.textContent = steps[i];
      sound16x9.playWarning();
    } else if (i === steps.length - 1) {
      countdownText.textContent = 'LOS!';
      sound16x9.playCounterSuccess();
      isPlaying = true;
    } else {
      clearInterval(timer);
      countdownOverlay.classList.add('hidden');
    }
  }, 620);
}

function buildInviteUrl(code) {
  // Inside native Android APK (appassets.androidplatform.net), always share the public GitHub Pages URL!
  if (sound16x9.isNativeAndroid() || window.location.hostname === 'appassets.androidplatform.net') {
    return `https://mio2322.github.io/armdrueckenapp/demo-16x9.html?room=${encodeURIComponent(code)}`;
  }
  const u = new URL(window.location.href);
  u.searchParams.set('room', code);
  return u.toString();
}

// --- LAYOUT & MODE CONTROLS ---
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

function applyOrientationLayout() {
  const autoPortrait = window.innerHeight > window.innerWidth * 1.03;
  const usePortrait =
    orientationPref === 'portrait' ? true : orientationPref === 'landscape' ? false : autoPortrait;

  viewportEl.classList.toggle('portrait-mode', usePortrait);
  viewportEl.classList.toggle('forced-portrait-frame', orientationPref === 'portrait' && window.innerWidth > 520);

  const hasArc = MODES_16X9[currentMode]?.hasArcButtons !== false;
  const layout = renderer.resize(usePortrait ? 'portrait' : 'landscape', hasArc);
  if (usePortrait && layout.deckTop > 0) {
    const dt = `${Math.round(layout.deckTop)}px`;
    viewportEl.style.setProperty('--deck-top', dt);
  } else {
    viewportEl.style.removeProperty('--deck-top');
  }
  bgScene.style.height = '';
  positionArcButtons();
}

function handleResize() {
  applyOrientationLayout();
}

function setOrientationPref(pref) {
  orientationPref = ['auto', 'portrait', 'landscape'].includes(pref) ? pref : 'auto';
  orientBtns.forEach((b) => b.classList.toggle('active', b.dataset.orientMode === orientationPref));
  applyOrientationLayout();
}

function setPlayTab(tab) {
  playTab = tab === 'online' ? 'online' : 'solo';
  tabBtns.forEach((b) => b.classList.toggle('active', b.dataset.playTab === playTab));
  soloPanel.classList.toggle('hidden', playTab !== 'solo');
  onlinePanel.classList.toggle('hidden', playTab !== 'online');
}

function syncVisibleMoveButtons() {
  const enabledIds = getEnabledMoveIds(currentMode, tuning);
  const showAny = enabledIds.length > 0;
  arcLayer.classList.toggle('hidden', !showAny);
  attackBtns.forEach((btn) => {
    btn.classList.toggle('hidden', !enabledIds.includes(btn.dataset.attack));
  });
  counterBtns.forEach((btn) => {
    btn.classList.toggle('hidden', !enabledIds.includes(btn.dataset.counter));
  });
  if (menuModulesBox) menuModulesBox.classList.toggle('hidden', currentMode !== 'level2');
  if (drawerModulesBox) drawerModulesBox.classList.toggle('hidden', currentMode !== 'level2');
}

function setMode(modeId, restartIfPlaying = false) {
  currentMode = MODES_16X9[modeId] ? modeId : 'level2';

  modeCards.forEach((c) => c.classList.toggle('selected', c.dataset.modeCard === currentMode));
  syncVisibleMoveButtons();
  applyOrientationLayout();

  if (net.connected && net.role === 'p1') {
    net.send({ type: 'mode_change', mode: currentMode });
  }

  if (!isOnlineMatch) {
    engine.reset(currentMode, currentDifficulty, 'solo');
    if (restartIfPlaying) startSoloMatch();
  }
}

function setDifficulty(diffId) {
  currentDifficulty = DIFFICULTIES_16X9[diffId] ? diffId : 'normal';
  diffBtns.forEach((b) => b.classList.toggle('active', b.dataset.diff === currentDifficulty));
  if (!isOnlineMatch) {
    engine.reset(currentMode, currentDifficulty, 'solo');
  }
}

function setPadMode(mode) {
  tuning.padMode = mode === 'relative' ? 'relative' : 'absolute';
  padModeBtns.forEach((b) => b.classList.toggle('active', b.dataset.padMode === tuning.padMode));
}

function startSoloMatch() {
  sound16x9.unlock();
  net.disconnect();
  isOnlineMatch = false;
  rightOpponentTag.textContent = 'KI';
  pingBadge.classList.add('hidden');
  engine.reset(currentMode, currentDifficulty, 'solo');
  kbLeft.x = 0;
  kbLeft.y = 0;
  pointers.left.normX = 0;
  pointers.left.normY = 0;
  pointers.right.normX = 0;
  pointers.right.normY = 0;
  isPaused = false;
  isPlaying = true;
  startOverlay.classList.add('hidden');
  resultOverlay.classList.add('hidden');
  pauseOverlay.classList.add('hidden');
  tuningDrawer.classList.add('hidden');
  handleResize();
}

function openMenu() {
  isPlaying = false;
  isPaused = false;
  sound16x9.stopTension();
  pauseOverlay.classList.add('hidden');
  tuningDrawer.classList.add('hidden');
  countdownOverlay.classList.add('hidden');
  resultOverlay.classList.add('hidden');
  startOverlay.classList.remove('hidden');
}

function togglePause() {
  if (!isPlaying && !isPaused) {
    openMenu();
    return;
  }
  if (isPaused) {
    isPaused = false;
    pauseOverlay.classList.add('hidden');
  } else {
    isPaused = true;
    sound16x9.stopTension();
    tuningDrawer.classList.add('hidden');
    pauseSub.textContent = isOnlineMatch
      ? 'Hinweis: Im Online-1v1 läuft das Match beim Gegner weiter!'
      : 'Match pausiert';
    pauseRestartBtn.classList.toggle('hidden', isOnlineMatch);
    pauseOverlay.classList.remove('hidden');
  }
}

function showResult() {
  isPlaying = false;
  sound16x9.stopTension();
  const won = engine.winner === 'player';
  const meta = MODES_16X9[currentMode];
  const other = currentMode === 'level1' ? 'level2' : 'level1';

  resultTitle.textContent = won ? 'SIEG! ARM AUF DEM TISCH!' : 'NIEDERLAGE!';
  resultTitle.className = won ? 'result-title win' : 'result-title lose';
  resultSub.textContent = isOnlineMatch
    ? `Online-1v1 (${net.room || ''}) · ${meta.shortName} · ${engine.time.toFixed(1)}s`
    : `${meta.shortName} · ${DIFFICULTIES_16X9[currentDifficulty].label} · ${engine.time.toFixed(1)}s`;
  resultStats.textContent =
    currentMode === 'level2'
      ? `Konter: ${engine.stats.countersLanded} · Fehl-Konter: ${engine.stats.wrongCounters} · Treffer: ${engine.stats.movesLanded} · Boosts: ${engine.stats.boostsUsed}`
      : `Match-Dauer: ${engine.time.toFixed(1)}s · Slip-Boosts: ${engine.stats.boostsUsed}`;

  rematchBtn.textContent = isOnlineMatch ? 'REMATCH ANFRAGEN' : 'NOCHMAL';
  switchModeResultBtn.textContent = isOnlineMatch
    ? 'Zurück zum Menü'
    : `Zu ${MODES_16X9[other].shortName} wechseln`;
  resultOverlay.classList.remove('hidden');
}

// --- MULTI-TOUCH & MOUSE CONTROLS ---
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
    const norm = renderer.screenToView(side, x, y);
    nextNormX = clamp(norm.x, -1.0, 1.0);
    nextNormY = clamp(norm.y, -1.0, 1.0);
  } else if (tuning.padMode === 'relative') {
    const pad = side === 'left' ? renderer.layout.leftPad : renderer.layout.rightPad;
    if (!isDown) {
      const sensitivity = 1.45;
      nextNormX = clamp(p.normX + ((x - p.lastPx) / pad.r) * sensitivity, -0.95, 0.95);
      nextNormY = clamp(p.normY + ((y - p.lastPy) / pad.r) * sensitivity, -0.95, 0.95);
      const d = Math.hypot(nextNormX, nextNormY);
      if (d > 0.92) {
        nextNormX = (nextNormX / d) * 0.92;
        nextNormY = (nextNormY / d) * 0.92;
      }
    }
  } else {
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

function fireBoostAction() {
  if (!isPlaying) return;
  if (engine.onlineRole === 'p2') {
    net.send({ type: 'g_boost' });
  } else {
    engine.triggerBoost(tuning);
  }
}

function fireAttackAction(moveId) {
  if (!isPlaying) return false;
  if (engine.onlineRole === 'p2') {
    net.send({ type: 'g_atk', move: moveId });
    return true;
  }
  return engine.triggerPlayerAttack(moveId, tuning);
}

function fireCounterAction(moveId) {
  if (!isPlaying) return false;
  if (engine.onlineRole === 'p2') {
    net.send({ type: 'g_cnt', move: moveId });
    return 'sent';
  }
  return engine.triggerCounter(moveId, tuning);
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

    if (side === 'right' && !engine.incomingMove) {
      const nowMs = performance.now();
      if (nowMs - pointers.right.lastTapMs < 290) {
        fireBoostAction();
        pointers.right.lastTapMs = 0;
      } else {
        pointers.right.lastTapMs = nowMs;
      }
    }
  }
});

stageCanvas.addEventListener('pointermove', (e) => {
  if (!isPlaying) return;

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
    const ok = fireAttackAction(btn.dataset.attack);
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
    const res = fireCounterAction(btn.dataset.counter);
    if (res === 'success' || res === 'sent') {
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
  if (k === '1') fireAttackAction('toproll');
  if (k === '2') fireAttackAction('hook');
  if (k === '3') fireAttackAction('hit');
  if (k === 'j') fireCounterAction('toproll');
  if (k === 'k') fireCounterAction('hook');
  if (k === 'l') fireCounterAction('hit');
  if (k === ' ') {
    e.preventDefault();
    fireBoostAction();
  }
});

window.addEventListener('keyup', (e) => {
  keys.delete(e.key.toLowerCase());
});

// --- LOBBY & UI BUTTONS ---
tabBtns.forEach((b) => b.addEventListener('click', () => setPlayTab(b.dataset.playTab)));

createRoomBtn.addEventListener('click', () => {
  sound16x9.unlock();
  const code = generateRoomCode();
  roomStatusText.textContent = 'Verbinde mit 1v1-Server…';
  roomStatusText.className = 'room-status waiting';
  net.connect(code, currentMode);
});

joinRoomBtn.addEventListener('click', () => {
  sound16x9.unlock();
  const code = joinRoomInput.value.trim().toUpperCase();
  if (code.length < 2) return;
  roomStatusText.textContent = `Trete Raum ${code} bei…`;
  roomStatusText.className = 'room-status waiting';
  net.connect(code, currentMode);
});

shareInviteBtn.addEventListener('click', async () => {
  if (!net.room) return;
  const inviteUrl = buildInviteUrl(net.room);
  const shareText = `Komm ins 1v1-Armdrücken! Raum-Code: ${net.room}\n${inviteUrl}`;
  if (sound16x9.isNativeAndroid() && typeof window.AndroidHaptics.shareInvite === 'function') {
    window.AndroidHaptics.shareInvite('GRIP / PRESSURE – 1v1 Armdrücken', shareText);
    return;
  }
  if (navigator.share) {
    try {
      await navigator.share({
        title: 'GRIP / PRESSURE – 1v1 Armdrücken',
        text: `Komm ins 1v1-Armdrücken! Raum-Code: ${net.room}`,
        url: inviteUrl
      });
      return;
    } catch (_) {
      // Fall back to clipboard copy
    }
  }
  try {
    await navigator.clipboard.writeText(inviteUrl);
    shareInviteBtn.textContent = '✓ Einladungslink kopiert!';
    setTimeout(() => { shareInviteBtn.textContent = '🔗 Einladungslink teilen / kopieren'; }, 2000);
  } catch (_) {
    window.prompt('Einladungslink kopieren:', inviteUrl);
  }
});

leaveRoomBtn.addEventListener('click', () => {
  net.disconnect();
  isOnlineMatch = false;
  roomActiveBox.classList.add('hidden');
  roomSetupBox.classList.remove('hidden');
  // Clear ?room= from URL cleanly
  const u = new URL(window.location.href);
  if (u.searchParams.has('room')) {
    u.searchParams.delete('room');
    window.history.replaceState({}, '', u.toString());
  }
});

orientBtns.forEach((btn) => btn.addEventListener('click', () => setOrientationPref(btn.dataset.orientMode)));

modeCards.forEach((card) => card.addEventListener('click', () => setMode(card.dataset.modeCard, false)));
diffBtns.forEach((btn) => btn.addEventListener('click', () => setDifficulty(btn.dataset.diff)));
padModeBtns.forEach((btn) => btn.addEventListener('click', () => setPadMode(btn.dataset.padMode)));

// Sync all Ebene-2 module checkboxes (both in Start Menu & in ⚙️ Settings Drawer!)
moduleCheckboxes.forEach((cb) => {
  cb.addEventListener('change', () => {
    const key = cb.dataset.modKey;
    tuning[key] = cb.checked;
    moduleCheckboxes.forEach((other) => {
      if (other.dataset.modKey === key) other.checked = cb.checked;
    });
    syncVisibleMoveButtons();
  });
});

startPlayBtn.addEventListener('click', startSoloMatch);
pauseBtn.addEventListener('click', togglePause);
resumeBtn.addEventListener('click', togglePause);
pauseRestartBtn.addEventListener('click', () => {
  isPaused = false;
  pauseOverlay.classList.add('hidden');
  startSoloMatch();
});
pauseMenuBtn.addEventListener('click', openMenu);

rematchBtn.addEventListener('click', () => {
  if (!isOnlineMatch) {
    startSoloMatch();
    return;
  }
  if (!net.connected || !net.peerConnected) {
    openMenu();
    return;
  }
  rematchWaitingLocal = true;
  net.send({ type: 'rematch_req' });
  if (net.role === 'p1' && rematchWaitingRemote) {
    hostLaunchOnlineMatch();
  } else {
    rematchBtn.textContent = '⏳ Warte auf Gegner…';
  }
});

switchModeResultBtn.addEventListener('click', () => {
  if (isOnlineMatch) {
    openMenu();
  } else {
    setMode(currentMode === 'level1' ? 'level2' : 'level1', true);
  }
});

tuneSoundToggle.addEventListener('change', () => {
  sound16x9.setSoundEnabled(tuneSoundToggle.checked);
});

tuneVibToggle.addEventListener('change', () => {
  sound16x9.setVibrateEnabled(tuneVibToggle.checked);
});

tuningBtn.addEventListener('click', () => {
  const willOpen = tuningDrawer.classList.contains('hidden');
  tuningDrawer.classList.toggle('hidden');
  if (willOpen && isPlaying && !isOnlineMatch) {
    isPaused = true;
    sound16x9.stopTension();
  } else if (!willOpen && isPaused && pauseOverlay.classList.contains('hidden')) {
    isPaused = false;
  }
});
tuningCloseBtn.addEventListener('click', () => {
  tuningDrawer.classList.add('hidden');
  if (isPaused && pauseOverlay.classList.contains('hidden')) {
    isPaused = false;
  }
});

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
  moduleCheckboxes.forEach((cb) => {
    const key = cb.dataset.modKey;
    if (key in tuning) cb.checked = !!tuning[key];
  });
  syncVisibleMoveButtons();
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

tuningResetBtn.addEventListener('click', () => {
  tuning = { ...DEFAULT_TUNING_16X9 };
  syncSliders();
});

// --- HUD SYNC + 60FPS LOOP + 25Hz REALTIME SYNC ---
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

  if (isPlaying && (!isPaused || isOnlineMatch)) {
    // Desktop WASD movement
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

    const leftTarget = pointers.left.active || tuning.padMode === 'relative'
      ? (pointers.left.active ? { x: pointers.left.normX, y: pointers.left.normY } : { x: kbLeft.x || pointers.left.normX, y: kbLeft.y || pointers.left.normY })
      : { x: kbLeft.x, y: kbLeft.y };

    const rightTarget = pointers.right.active || tuning.padMode === 'relative'
      ? { x: pointers.right.normX, y: pointers.right.normY }
      : null;

    // Guest right-flick triggers remote Slip-Boost
    if (engine.onlineRole === 'p2' && pointers.right.flickSpeed > 3.9 && !engine.incomingMove) {
      fireBoostAction();
    }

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

    // 25 Hz Network Sync (every ~40ms)
    if (isOnlineMatch && net.connected && net.peerConnected && now - lastNetSendMs >= 38) {
      lastNetSendMs = now;
      if (engine.onlineRole === 'p1') {
        const events = engine.drainGuestEvents();
        net.send({ type: 'snap', s: engine.getHostSnapshot(), ev: events.length ? events : undefined });
      } else if (engine.onlineRole === 'p2') {
        const rt = rightTarget || { x: pointers.right.normX, y: pointers.right.normY };
        net.send({
          type: 'g_in',
          ax: Math.round(leftTarget.x * 1000) / 1000,
          ay: Math.round(leftTarget.y * 1000) / 1000,
          dx: Math.round(rt.x * 1000) / 1000,
          dy: Math.round(rt.y * 1000) / 1000
        });
      }
    }

    if (!wasFinished && engine.finished && engine.onlineRole !== 'p2') {
      // Flush final winning snapshot immediately to Guest!
      if (engine.onlineRole === 'p1' && net.connected) {
        net.send({ type: 'snap', s: engine.getHostSnapshot(), ev: engine.drainGuestEvents() });
      }
      setTimeout(showResult, 500);
    }
  }

  updateHudDom();
  renderer.render(engine, pointers, tuning);
  requestAnimationFrame(tick);
}

// Init + Auto-Join if ?room=XXXX is in the URL!
const apkDownloadLink = document.getElementById('apkDownloadLink');
if (sound16x9.isNativeAndroid()) {
  if (vibLabel) {
    vibLabel.textContent = sound16x9.hasSmoothAmplitude()
      ? 'Haptik (Nativ ⚡)'
      : 'Haptik (Nativ)';
  }
  if (apkDownloadLink) apkDownloadLink.classList.add('hidden');
}
syncSliders();
setMode('level2', false);
setDifficulty('normal');
handleResize();
window.addEventListener('resize', handleResize);
window.addEventListener('orientationchange', () => setTimeout(handleResize, 120));

const urlRoom = new URLSearchParams(window.location.search).get('room');
if (urlRoom && urlRoom.trim().length >= 2) {
  setPlayTab('online');
  const cleanRoom = urlRoom.trim().toUpperCase();
  joinRoomInput.value = cleanRoom;
  roomStatusText.textContent = `Trete Einladungs-Raum ${cleanRoom} bei…`;
  roomStatusText.className = 'room-status waiting';
  net.connect(cleanRoom, currentMode);
} else {
  setPlayTab('solo');
}

requestAnimationFrame(tick);
