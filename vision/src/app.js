// Main App Controller for GRIP / PRESSURE – Vision Voll-Baukasten

import {
  MODES,
  DIFFICULTIES,
  ROLE_PRESETS,
  ROLE_ORDER,
  DEFAULT_TUNING,
  getEnabledMoveIds,
  getEffectiveRoleStats
} from './config.js?v=20270102v1';
import { VisionEngine } from './engine.js?v=20270102v1';
import { VisionRenderer } from './renderer.js?v=20270102v1';
import { SceneFxRenderer } from './sceneFx.js?v=20270102v1';
import { WalkoutMinigame } from './walkout.js?v=20270102v1';
import { sound } from './sound.js?v=20270102v1';
import { NetClient, generateRoomCode } from './net.js?v=20270102v1';

const viewportEl = document.getElementById('viewportRoot');
const cameraRigEl = document.getElementById('cameraRig');
const bgScene = document.getElementById('bgScene');
const fxSceneCanvas = document.getElementById('fxSceneCanvas');
const stageCanvas = document.getElementById('stageCanvas');
const handCanvas = document.getElementById('handCanvas');
const walkoutCanvas = document.getElementById('walkoutCanvas');

const renderer = new VisionRenderer(stageCanvas, handCanvas);
const sceneFx = new SceneFxRenderer(fxSceneCanvas, cameraRigEl, bgScene);
const walkout = new WalkoutMinigame(walkoutCanvas);
const engine = new VisionEngine();

// HUD elements
const leftPortraitFrame = document.getElementById('leftPortraitFrame');
const rightPortraitFrame = document.getElementById('rightPortraitFrame');
const leftFighterName = document.getElementById('leftFighterName');
const rightFighterName = document.getElementById('rightFighterName');
const leftRoleTag = document.getElementById('leftRoleTag');
const rightOpponentTag = document.getElementById('rightOpponentTag');
const playerStaminaFill = document.getElementById('playerStaminaFill');
const aiStaminaFill = document.getElementById('aiStaminaFill');
const gaugeNeedle = document.getElementById('gaugeNeedle');
const angleBadge = document.getElementById('angleBadge');
const handBox = document.getElementById('handBox');
const pingBadge = document.getElementById('pingBadge');
const countdownOverlay = document.getElementById('countdownOverlay');
const countdownText = document.getElementById('countdownText');

// Blitz & Blind-Finte elements
const blitzTapWrap = document.getElementById('blitzTapWrap');
const blitzTapBtn = document.getElementById('blitzTapBtn');
const blitzBar = document.getElementById('blitzBar');
const blitzBanner = document.getElementById('blitzBanner');
const blitzBannerText = document.getElementById('blitzBannerText');
const blitzBannerSub = document.getElementById('blitzBannerSub');
const blindFeintBtn = document.getElementById('blindFeintBtn');

// Walkout elements
const walkoutOverlay = document.getElementById('walkoutOverlay');
const walkoutLeftTap = document.getElementById('walkoutLeftTap');
const walkoutRightTap = document.getElementById('walkoutRightTap');
const walkoutSkipBtn = document.getElementById('walkoutSkipBtn');

// Arc Buttons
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

// Overlays & Controls
const startOverlay = document.getElementById('startOverlay');
const resultOverlay = document.getElementById('resultOverlay');
const resultTitle = document.getElementById('resultTitle');
const resultSub = document.getElementById('resultSub');
const resultStats = document.getElementById('resultStats');
const startPlayBtn = document.getElementById('startPlayBtn');
const rematchBtn = document.getElementById('rematchBtn');
const switchModeResultBtn = document.getElementById('switchModeResultBtn');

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
const segRows = document.querySelectorAll('[data-seg-key]');
const roleSelects = document.querySelectorAll('[data-role-select]');
const menuRolePickers = document.getElementById('menuRolePickers');
const drawerRolePickers = document.getElementById('drawerRolePickers');
const roleStatsPreview = document.getElementById('roleStatsPreview');
const presetAllOnBtn = document.getElementById('presetAllOnBtn');
const presetBasisBtn = document.getElementById('presetBasisBtn');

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

// App State
let playTab = 'solo';
let currentMode = 'level2';
let currentDifficulty = 'normal';
let isPlaying = false;
let isPaused = false;
let isOnlineMatch = false;
let orientationPref = 'auto';
let tuning = { ...DEFAULT_TUNING };
let lastNetSendMs = 0;
let rematchWaitingLocal = false;
let rematchWaitingRemote = false;
let countdownTimer = null;
let pendingWalkoutBonus = null;

// Touch pointers with Touch-Lock
const pointers = {
  left: { id: null, active: false, isTouch: false, px: 0, py: 0, lastPx: 0, lastPy: 0, normX: 0, normY: 0, lastT: 0, flickSpeed: 0 },
  right: { id: null, active: false, isTouch: false, px: 0, py: 0, lastPx: 0, lastPy: 0, normX: 0, normY: 0, lastT: 0, flickSpeed: 0, lastTapMs: 0 }
};

const keys = new Set();
const kbLeft = { x: 0, y: 0 };

function clamp(v, min, max) {
  return Math.max(min, Math.min(max, v));
}

// --- POPULATE ROLE SELECTS & PREVIEWS ---
function populateRoleSelects() {
  roleSelects.forEach((sel) => {
    sel.innerHTML = '';
    for (const id of ROLE_ORDER) {
      const r = ROLE_PRESETS[id];
      const opt = document.createElement('option');
      opt.value = id;
      opt.textContent = `${r.name} (${r.badge})`;
      sel.appendChild(opt);
    }
    sel.value = tuning[sel.dataset.roleSelect] || 'normalo';
  });
}

function renderPips(n, color) {
  let html = '';
  for (let i = 1; i <= 5; i++) {
    html += `<span class="stat-pip${i <= n ? ' on' : ''}" style="${i <= n ? `background:${color}` : ''}"></span>`;
  }
  return html;
}

function updateRoleUI() {
  const showPickers = currentMode === 'level2' && tuning.roleStatsEnabled;
  if (menuRolePickers) menuRolePickers.classList.toggle('hidden', !showPickers);
  if (drawerRolePickers) drawerRolePickers.classList.toggle('hidden', !showPickers);

  roleSelects.forEach((sel) => {
    const key = sel.dataset.roleSelect;
    sel.value = tuning[key];
  });

  const p1Role = getEffectiveRoleStats(currentMode, tuning, 'player');
  const p2Role = getEffectiveRoleStats(currentMode, tuning, 'ai');

  // Update Top HUD names, tags & accent borders cleanly (short tags prevent clipping at 390px!)
  if (showPickers) {
    leftFighterName.textContent = p1Role.name.toUpperCase();
    leftRoleTag.textContent = 'DU';
    leftPortraitFrame.style.borderColor = p1Role.accent;

    rightFighterName.textContent = p2Role.name.toUpperCase();
    rightOpponentTag.textContent = isOnlineMatch ? 'FREUND' : 'KI';
    rightPortraitFrame.style.borderColor = p2Role.accent;
  } else {
    leftFighterName.textContent = 'NORMALO';
    leftRoleTag.textContent = 'DU';
    leftPortraitFrame.style.borderColor = '#38bdf8';

    rightFighterName.textContent = 'PANZER';
    rightOpponentTag.textContent = isOnlineMatch ? 'FREUND' : 'KI';
    rightPortraitFrame.style.borderColor = '#ef4444';
  }

  if (roleStatsPreview && showPickers) {
    const makeCard = (role, label) => `
      <div class="role-card-mini" style="border-color:${role.accent}66;">
        <div class="role-card-mini-title" style="color:${role.accent};">${label}: ${role.name}</div>
        <div class="stat-mini-line"><span>Ausd.</span><div class="stat-pips">${renderPips(role.bars.sta, role.accent)}</div></div>
        <div class="stat-mini-line"><span>Zähig.</span><div class="stat-pips">${renderPips(role.bars.tgh, role.accent)}</div></div>
        <div class="stat-mini-line"><span>Kraft</span><div class="stat-pips">${renderPips(role.bars.pwr, role.accent)}</div></div>
        <div class="stat-mini-line"><span>Konter</span><div class="stat-pips">${renderPips(role.bars.cnt, role.accent)}</div></div>
      </div>
    `;
    roleStatsPreview.innerHTML = makeCard(p1Role, 'DU') + makeCard(p2Role, 'GEGNER');
  }
}

// --- REALTIME 1v1 NETWORKING ---
const net = new NetClient({
  onJoined(msg) {
    roomSetupBox.classList.add('hidden');
    roomActiveBox.classList.remove('hidden');
    roomCodeDisplay.textContent = msg.room;
    pingBadge.classList.remove('hidden');

    if (msg.role === 'p2') {
      setMode(msg.mode || 'level2', false);
      roomStatusText.textContent = 'Verbunden! Warte auf Match-Start…';
      roomStatusText.className = 'room-status ready';
    } else {
      roomStatusText.textContent = msg.players >= 2 ? 'Gegner verbunden! Match startet…' : 'Warte auf Freund… (1/2)';
      roomStatusText.className = msg.players >= 2 ? 'room-status ready' : 'room-status waiting';
      if (msg.players >= 2) hostLaunchOnlineMatch();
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
    const wasActive = isPlaying || walkout.active || !resultOverlay.classList.contains('hidden');
    isPlaying = false;
    walkout.active = false;
    viewportEl.classList.remove('walkout-active');
    walkoutOverlay.classList.add('hidden');
    sound.stopTension();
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
    roomStatusText.textContent = 'Raum ist bereits voll (2/2)!';
    roomStatusText.className = 'room-status error';
    roomActiveBox.classList.add('hidden');
    roomSetupBox.classList.remove('hidden');
  },
  onRtt(ms) { pingBadge.textContent = `${ms} ms`; },
  onError() {
    roomStatusText.textContent = 'Verbindungsfehler zum 1v1-Server – bitte kurz erneut versuchen.';
    roomStatusText.className = 'room-status error';
  },
  onClose() { pingBadge.classList.add('hidden'); },
  onMessage(msg) {
    if (net.role === 'p1') {
      if (msg.type === 'g_in' && isPlaying) engine.setRemoteInput(msg);
      else if (msg.type === 'g_atk' && isPlaying) engine.triggerRemoteAttack(msg.move, tuning);
      else if (msg.type === 'g_cnt' && isPlaying) engine.triggerRemoteCounter(msg.move, tuning);
      else if (msg.type === 'g_boost' && isPlaying) engine.triggerRemoteBoost(tuning);
      else if (msg.type === 'g_blind' && isPlaying) engine.triggerRemoteBlindFeint(tuning);
      else if (msg.type === 'g_blitz' && isPlaying) engine.triggerRemoteBlitzTap(tuning, performance.now(), net.rttMs || msg.rtt || 0);
      else if (msg.type === 'g_walkout') engine.applyWalkoutResult(msg.result, 'ai');
      else if (msg.type === 'rematch_req') {
        rematchWaitingRemote = true;
        if (rematchWaitingLocal) hostLaunchOnlineMatch();
        else rematchBtn.textContent = '🔥 FREUND WILL REMATCH – ANNEHMEN!';
      }
      return;
    }

    if (net.role === 'p2') {
      if (msg.type === 'start_countdown') {
        setMode(msg.mode || 'level2', false);
        if (msg.tuning) {
          Object.assign(tuning, msg.tuning);
          syncAllBuilderUI();
        }
        startMatchSequence('p2');
      } else if (msg.type === 'snap') {
        const wasFin = engine.finished;
        engine.applyGuestSnapshot(msg.s, msg.ev, performance.now(), tuning);
        if (!wasFin && engine.finished) setTimeout(showResult, 850);
      } else if (msg.type === 'rematch_req') {
        rematchWaitingRemote = true;
        if (!rematchWaitingLocal) rematchBtn.textContent = '🔥 FREUND WILL REMATCH – ANNEHMEN!';
      }
    }
  }
});

function hostLaunchOnlineMatch() {
  if (net.role !== 'p1' || !net.peerConnected) return;
  rematchWaitingLocal = false;
  rematchWaitingRemote = false;
  // Swap roles for guest view if desired or pass exact config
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
      dangerRimGlow: tuning.dangerRimGlow,
      sonarMode: tuning.sonarMode,
      walkoutMode: tuning.walkoutMode,
      blitzMode: tuning.blitzMode,
      centerGateEnabled: tuning.centerGateEnabled,
      ringOutEnabled: tuning.ringOutEnabled,
      roleStatsEnabled: tuning.roleStatsEnabled,
      playerRole: tuning.aiRole,
      aiRole: tuning.playerRole
    }
  });
  startMatchSequence('p1');
}

function startMatchSequence(role) {
  sound.unlock();
  if (countdownTimer) {
    clearInterval(countdownTimer);
    countdownTimer = null;
  }
  isOnlineMatch = role === 'p1' || role === 'p2';
  engine.reset(currentMode, currentDifficulty, role);
  pendingWalkoutBonus = null;
  kbLeft.x = 0; kbLeft.y = 0;
  pointers.left.normX = 0; pointers.left.normY = 0;
  pointers.right.normX = 0; pointers.right.normY = 0;
  rematchWaitingLocal = false;
  rematchWaitingRemote = false;
  rematchBtn.textContent = 'NOCHMAL';

  startOverlay.classList.add('hidden');
  resultOverlay.classList.add('hidden');
  pauseOverlay.classList.add('hidden');
  tuningDrawer.classList.add('hidden');
  blitzTapWrap.classList.add('hidden');
  blitzBanner.classList.add('hidden');
  isPaused = false;
  isPlaying = false;
  handleResize();
  updateRoleUI();

  // Module 2: Box-Einlauf (Walkout) Rhythm Minigame directly before match!
  if (currentMode === 'level2' && tuning.walkoutMode !== 'off') {
    viewportEl.classList.add('walkout-active');
    walkoutOverlay.classList.remove('hidden');
    walkout.start(tuning.walkoutMode, (result) => {
      viewportEl.classList.remove('walkout-active');
      walkoutOverlay.classList.add('hidden');
      pendingWalkoutBonus = result;
      if (role === 'p2') {
        net.send({ type: 'g_walkout', result });
      } else {
        engine.applyWalkoutResult(result, 'player');
      }
      beginCountdown();
    });
    return;
  }

  beginCountdown();
}

function beginCountdown() {
  const steps = ['3', '2', '1', 'LOS!'];
  let i = 0;
  countdownOverlay.classList.remove('hidden');
  countdownText.textContent = steps[0];
  sound.playWarning();

  countdownTimer = setInterval(() => {
    i += 1;
    if (i < steps.length - 1) {
      countdownText.textContent = steps[i];
      sound.playWarning();
    } else if (i === steps.length - 1) {
      countdownText.textContent = 'LOS!';
      sound.playCounterSuccess();
      isPlaying = true;
    } else {
      clearInterval(countdownTimer);
      countdownTimer = null;
      countdownOverlay.classList.add('hidden');
    }
  }, 560);
}

function buildInviteUrl(code) {
  if (sound.isNativeAndroid() || window.location.hostname === 'appassets.androidplatform.net') {
    return `https://mio2322.github.io/armdrueckenapp/vision/?room=${encodeURIComponent(code)}`;
  }
  const u = new URL(window.location.href);
  u.searchParams.set('room', code);
  return u.toString();
}

// --- LAYOUT & UI SYNC ---
function positionArcButtons() {
  const { leftBtns, rightBtns, btnSize, blindBtn } = renderer.getArcButtonPositions();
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
  if (blindFeintBtn && blindBtn) {
    blindFeintBtn.style.left = `${blindBtn.x}px`;
    blindFeintBtn.style.top = `${blindBtn.y}px`;
  }
}

function applyOrientationLayout() {
  const autoPortrait = window.innerHeight > window.innerWidth * 1.03;
  const usePortrait =
    orientationPref === 'portrait' ? true : orientationPref === 'landscape' ? false : autoPortrait;

  viewportEl.classList.toggle('portrait-mode', usePortrait);
  viewportEl.classList.toggle('forced-portrait-frame', orientationPref === 'portrait' && window.innerWidth > 520);

  const hasArc = MODES[currentMode]?.hasArcButtons !== false;
  const layout = renderer.resize(usePortrait ? 'portrait' : 'landscape', hasArc);
  sceneFx.resize(usePortrait);
  if (walkout.active) walkout.resize();

  if (usePortrait && layout.deckTop > 0) {
    viewportEl.style.setProperty('--deck-top', `${Math.round(layout.deckTop)}px`);
  } else {
    viewportEl.style.removeProperty('--deck-top');
  }
  positionArcButtons();
}

function handleResize() { applyOrientationLayout(); }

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
  arcLayer.classList.toggle('hidden', enabledIds.length === 0);
  attackBtns.forEach((btn) => btn.classList.toggle('hidden', !enabledIds.includes(btn.dataset.attack)));
  counterBtns.forEach((btn) => btn.classList.toggle('hidden', !enabledIds.includes(btn.dataset.counter)));

  const showBlindBtn = currentMode === 'level2' && tuning.sonarMode === 'move';
  blindFeintBtn.classList.toggle('hidden', !showBlindBtn);

  if (menuModulesBox) menuModulesBox.classList.toggle('hidden', currentMode !== 'level2');
  if (drawerModulesBox) drawerModulesBox.classList.toggle('hidden', currentMode !== 'level2');
}

function syncAllBuilderUI() {
  moduleCheckboxes.forEach((cb) => {
    const key = cb.dataset.modKey;
    if (key in tuning) cb.checked = !!tuning[key];
  });
  segRows.forEach((row) => {
    const key = row.dataset.segKey;
    const curStr = String(tuning[key]);
    row.querySelectorAll('.seg-btn').forEach((btn) => {
      btn.classList.toggle('active', btn.dataset.segVal === curStr);
    });
  });
  for (const s of sliderSpecs) {
    const el = document.getElementById(s.id);
    const out = document.getElementById(s.out);
    if (el && out) {
      el.value = tuning[s.key];
      out.textContent = s.fmt(tuning[s.key]);
    }
  }
  padModeBtns.forEach((b) => b.classList.toggle('active', b.dataset.padMode === tuning.padMode));
  syncVisibleMoveButtons();
  updateRoleUI();
}

function setMode(modeId, restartIfPlaying = false) {
  currentMode = MODES[modeId] ? modeId : 'level2';
  modeCards.forEach((c) => c.classList.toggle('selected', c.dataset.modeCard === currentMode));
  syncVisibleMoveButtons();
  updateRoleUI();
  applyOrientationLayout();

  if (!isOnlineMatch) {
    engine.reset(currentMode, currentDifficulty, 'solo');
    if (restartIfPlaying) startSoloMatch();
  }
}

function setDifficulty(diffId) {
  currentDifficulty = DIFFICULTIES[diffId] ? diffId : 'normal';
  diffBtns.forEach((b) => b.classList.toggle('active', b.dataset.diff === currentDifficulty));
  if (!isOnlineMatch) engine.reset(currentMode, currentDifficulty, 'solo');
}

function setPadMode(mode) {
  tuning.padMode = mode === 'relative' ? 'relative' : 'absolute';
  padModeBtns.forEach((b) => b.classList.toggle('active', b.dataset.padMode === tuning.padMode));
}

function startSoloMatch() {
  net.disconnect();
  isOnlineMatch = false;
  pingBadge.classList.add('hidden');
  startMatchSequence('solo');
}

function openMenu() {
  isPlaying = false;
  isPaused = false;
  walkout.active = false;
  viewportEl.classList.remove('walkout-active');
  if (countdownTimer) {
    clearInterval(countdownTimer);
    countdownTimer = null;
  }
  sound.stopTension();
  walkoutOverlay.classList.add('hidden');
  pauseOverlay.classList.add('hidden');
  tuningDrawer.classList.add('hidden');
  countdownOverlay.classList.add('hidden');
  resultOverlay.classList.add('hidden');
  blitzTapWrap.classList.add('hidden');
  blitzBanner.classList.add('hidden');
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
    sound.stopTension();
    tuningDrawer.classList.add('hidden');
    pauseSub.textContent = isOnlineMatch ? 'Hinweis: Online-1v1 läuft beim Gegner weiter!' : 'Match pausiert';
    pauseRestartBtn.classList.toggle('hidden', isOnlineMatch);
    pauseOverlay.classList.remove('hidden');
  }
}

function showResult() {
  isPlaying = false;
  sound.stopTension();
  blitzTapWrap.classList.add('hidden');
  const won = engine.winner === 'player';
  const meta = MODES[currentMode];
  const other = currentMode === 'level1' ? 'level2' : 'level1';

  resultTitle.textContent = won ? 'SIEG! ARM AUF DEM TISCH!' : 'NIEDERLAGE!';
  resultTitle.className = won ? 'result-title win' : 'result-title lose';
  resultSub.textContent = isOnlineMatch
    ? `Online-1v1 (${net.room || ''}) · ${meta.shortName} · ${engine.time.toFixed(1)}s`
    : `${meta.shortName} · ${DIFFICULTIES[currentDifficulty].label} · ${engine.time.toFixed(1)}s`;

  if (currentMode === 'level2') {
    const parts = [
      `Konter: ${engine.stats.countersLanded}`,
      `Fehl-Konter: ${engine.stats.wrongCounters}`,
      `Treffer: ${engine.stats.movesLanded}`,
      `Boosts: ${engine.stats.boostsUsed}`
    ];
    if (tuning.sonarMode === 'move') parts.push(`Blind-Finten: ${engine.stats.blindFeintsUsed}`);
    if (tuning.blitzMode !== 'off') parts.push(`Blitz-Siege: ${engine.stats.blitzWon}`);
    if (tuning.centerGateEnabled) parts.push(`Tor-Zeit: ${engine.stats.gateBonusSec.toFixed(1)}s`);
    if (tuning.ringOutEnabled) parts.push(`Aus-Zeit: ${engine.stats.ringOutSec.toFixed(1)}s`);
    resultStats.textContent = parts.join(' · ');
  } else {
    resultStats.textContent = `Ebene 1 Clean · Match-Dauer: ${engine.time.toFixed(1)}s`;
  }

  rematchBtn.textContent = isOnlineMatch ? 'REMATCH ANFRAGEN' : 'NOCHMAL';
  switchModeResultBtn.textContent = isOnlineMatch ? 'Zurück zum Menü' : `Zu ${MODES[other].shortName} wechseln`;
  resultOverlay.classList.remove('hidden');
}

// --- INPUT & TOUCH-LOCK ---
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
      const sens = 1.45;
      nextNormX = clamp(p.normX + ((x - p.lastPx) / pad.r) * sens, -0.95, 0.95);
      nextNormY = clamp(p.normY + ((y - p.lastPy) / pad.r) * sens, -0.95, 0.95);
      const d = Math.hypot(nextNormX, nextNormY);
      if (d > 0.92) { nextNormX = (nextNormX / d) * 0.92; nextNormY = (nextNormY / d) * 0.92; }
    }
  } else {
    const norm = renderer.screenToPad(side, x, y);
    nextNormX = clamp(norm.x, -1.0, 1.0);
    nextNormY = clamp(norm.y, -1.0, 1.0);
  }

  const speed = isDown ? 0 : Math.hypot(nextNormX - p.normX, nextNormY - p.normY) / dt;
  p.active = true; p.isTouch = isTouch; p.lastPx = x; p.lastPy = y;
  p.px = x; p.py = y; p.normX = nextNormX; p.normY = nextNormY; p.lastT = now; p.flickSpeed = speed;
}

function fireBoostAction() {
  if (!isPlaying) return;
  if (engine.onlineRole === 'p2') net.send({ type: 'g_boost' });
  else engine.triggerBoost(tuning);
}

function fireAttackAction(moveId) {
  if (!isPlaying) return false;
  if (engine.onlineRole === 'p2') { net.send({ type: 'g_atk', move: moveId }); return true; }
  return engine.triggerPlayerAttack(moveId, tuning);
}

function fireCounterAction(moveId) {
  if (!isPlaying) return false;
  if (engine.onlineRole === 'p2') { net.send({ type: 'g_cnt', move: moveId }); return 'sent'; }
  return engine.triggerCounter(moveId, tuning);
}

function fireBlindFeintAction() {
  if (!isPlaying) return false;
  if (engine.onlineRole === 'p2') { net.send({ type: 'g_blind' }); return true; }
  return engine.triggerBlindFeint(tuning);
}

function fireBlitzTapAction() {
  if (!isPlaying || !engine.blitzEvent) return false;
  if (engine.onlineRole === 'p2') {
    net.send({ type: 'g_blitz', rtt: net.rttMs || 0 });
    return true;
  }
  return engine.triggerBlitzTap(tuning, performance.now(), net.rttMs || 0);
}

stageCanvas.addEventListener('pointerdown', (e) => {
  e.preventDefault();
  sound.unlock();
  if (!isPlaying) return;

  const { x, y } = getCanvasPos(e);
  const padHit = renderer.hitTestPad(x, y);
  const side = padHit || (x < renderer.width / 2 ? 'left' : 'right');
  const useViewDirect = !padHit && e.pointerType === 'mouse';

  if (pointers[side].id === null || e.pointerType === 'mouse') {
    pointers[side].id = e.pointerId;
    try { stageCanvas.setPointerCapture(e.pointerId); } catch (_) {}
    updatePointerSide(side, e, true, useViewDirect);

    if (side === 'right' && !engine.incomingMove && !engine.hookCrankActive) {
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
  if (e.pointerId === pointers.left.id) { e.preventDefault(); updatePointerSide('left', e, false, false); }
  else if (e.pointerId === pointers.right.id) { e.preventDefault(); updatePointerSide('right', e, false, false); }
});

function releasePointer(e) {
  if (e.pointerId === pointers.left.id) { pointers.left.id = null; pointers.left.active = false; pointers.left.flickSpeed = 0; }
  if (e.pointerId === pointers.right.id) { pointers.right.id = null; pointers.right.active = false; pointers.right.flickSpeed = 0; }
}
stageCanvas.addEventListener('pointerup', releasePointer);
stageCanvas.addEventListener('pointercancel', releasePointer);

// Touch-Lock on Arc Buttons
attackBtns.forEach((btn) => {
  btn.addEventListener('pointerdown', (e) => {
    e.preventDefault(); e.stopPropagation(); sound.unlock();
    if (!isPlaying) return;
    if (e.pointerId === pointers.left.id || e.pointerId === pointers.right.id) return;
    if (fireAttackAction(btn.dataset.attack)) {
      btn.classList.add('fired');
      setTimeout(() => btn.classList.remove('fired'), 180);
    }
  });
});

counterBtns.forEach((btn) => {
  btn.addEventListener('pointerdown', (e) => {
    e.preventDefault(); e.stopPropagation(); sound.unlock();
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

blindFeintBtn.addEventListener('pointerdown', (e) => {
  e.preventDefault(); e.stopPropagation(); sound.unlock();
  if (!isPlaying) return;
  fireBlindFeintAction();
});

blitzTapBtn.addEventListener('pointerdown', (e) => {
  e.preventDefault(); e.stopPropagation(); sound.unlock();
  fireBlitzTapAction();
});

// Walkout Tap Zones
walkoutLeftTap.addEventListener('pointerdown', (e) => { e.preventDefault(); sound.unlock(); walkout.tap('left'); });
walkoutRightTap.addEventListener('pointerdown', (e) => { e.preventDefault(); sound.unlock(); walkout.tap('right'); });
walkoutSkipBtn.addEventListener('click', () => walkout.skip());

// Desktop Keyboard Controls (Walkout + Combat + New Modules!)
window.addEventListener('keydown', (e) => {
  const k = e.key.toLowerCase();

  if (walkout.active) {
    if (k === 'a' || k === 'arrowleft' || k === 'f') { e.preventDefault(); walkout.tap('left'); }
    if (k === 'd' || k === 'arrowright' || k === 'j') { e.preventDefault(); walkout.tap('right'); }
    return;
  }

  if (!isPlaying) return;
  if (['w', 'a', 's', 'd', 'arrowup', 'arrowdown', 'arrowleft', 'arrowright'].includes(k)) keys.add(k);
  if (k === '1') fireAttackAction('toproll');
  if (k === '2') fireAttackAction('hook');
  if (k === '3') fireAttackAction('hit');
  if (k === 'j') fireCounterAction('toproll');
  if (k === 'k') fireCounterAction('hook');
  if (k === 'l') fireCounterAction('hit');
  if (k === '4' || k === 'f') fireBlindFeintAction();
  if (k === 'e' || k === 'enter') fireBlitzTapAction();
  if (k === ' ') { e.preventDefault(); fireBoostAction(); }
});
window.addEventListener('keyup', (e) => keys.delete(e.key.toLowerCase()));

// --- LOBBY, MENU & BUILDER BINDINGS ---
tabBtns.forEach((b) => b.addEventListener('click', () => setPlayTab(b.dataset.playTab)));
modeCards.forEach((card) => card.addEventListener('click', () => setMode(card.dataset.modeCard, false)));
diffBtns.forEach((btn) => btn.addEventListener('click', () => setDifficulty(btn.dataset.diff)));
padModeBtns.forEach((btn) => btn.addEventListener('click', () => setPadMode(btn.dataset.padMode)));
orientBtns.forEach((btn) => btn.addEventListener('click', () => setOrientationPref(btn.dataset.orientMode)));

moduleCheckboxes.forEach((cb) => {
  cb.addEventListener('change', () => {
    const key = cb.dataset.modKey;
    tuning[key] = cb.checked;
    syncAllBuilderUI();
  });
});

segRows.forEach((row) => {
  const key = row.dataset.segKey;
  row.querySelectorAll('.seg-btn').forEach((btn) => {
    btn.addEventListener('click', () => {
      const raw = btn.dataset.segVal;
      tuning[key] = raw === 'true' ? true : raw === 'false' ? false : raw;
      syncAllBuilderUI();
    });
  });
});

roleSelects.forEach((sel) => {
  sel.addEventListener('change', () => {
    tuning[sel.dataset.roleSelect] = sel.value;
    syncAllBuilderUI();
  });
});

presetAllOnBtn.addEventListener('click', () => {
  tuning.moveToproll = true;
  tuning.moveHook = true;
  tuning.moveHit = true;
  tuning.slipBoostEnabled = true;
  tuning.kingsMoveEnabled = true;
  tuning.dangerRimGlow = true;
  tuning.sonarMode = 'move';
  tuning.walkoutMode = 'easy';
  tuning.blitzMode = 'surprise';
  tuning.centerGateEnabled = true;
  tuning.ringOutEnabled = true;
  tuning.roleStatsEnabled = true;
  tuning.livingSceneEnabled = true;
  syncAllBuilderUI();
});

presetBasisBtn.addEventListener('click', () => {
  tuning = { ...DEFAULT_TUNING };
  syncAllBuilderUI();
});

createRoomBtn.addEventListener('click', () => {
  sound.unlock();
  const code = generateRoomCode();
  roomStatusText.textContent = 'Verbinde mit 1v1-Server…';
  roomStatusText.className = 'room-status waiting';
  net.connect(code, currentMode);
});

joinRoomBtn.addEventListener('click', () => {
  sound.unlock();
  const code = joinRoomInput.value.trim().toUpperCase();
  if (code.length < 2) return;
  roomStatusText.textContent = `Trete Raum ${code} bei…`;
  roomStatusText.className = 'room-status waiting';
  net.connect(code, currentMode);
});

shareInviteBtn.addEventListener('click', async () => {
  if (!net.room) return;
  const inviteUrl = buildInviteUrl(net.room);
  const shareText = `Komm ins 1v1-Armdrücken (Vision)! Raum-Code: ${net.room}\n${inviteUrl}`;
  if (sound.isNativeAndroid() && typeof window.AndroidHaptics.shareInvite === 'function') {
    window.AndroidHaptics.shareInvite('GRIP / PRESSURE – Vision 1v1', shareText);
    return;
  }
  if (navigator.share) {
    try { await navigator.share({ title: 'GRIP / PRESSURE – Vision', text: shareText, url: inviteUrl }); return; } catch (_) {}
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
});

startPlayBtn.addEventListener('click', startSoloMatch);
pauseBtn.addEventListener('click', togglePause);
resumeBtn.addEventListener('click', togglePause);
pauseRestartBtn.addEventListener('click', () => { isPaused = false; pauseOverlay.classList.add('hidden'); startSoloMatch(); });
pauseMenuBtn.addEventListener('click', openMenu);

rematchBtn.addEventListener('click', () => {
  if (!isOnlineMatch) { startSoloMatch(); return; }
  if (!net.connected || !net.peerConnected) { openMenu(); return; }
  rematchWaitingLocal = true;
  net.send({ type: 'rematch_req' });
  if (net.role === 'p1' && rematchWaitingRemote) hostLaunchOnlineMatch();
  else rematchBtn.textContent = '⏳ Warte auf Gegner…';
});

switchModeResultBtn.addEventListener('click', () => {
  if (isOnlineMatch) openMenu();
  else setMode(currentMode === 'level1' ? 'level2' : 'level1', true);
});

tuneSoundToggle.addEventListener('change', () => sound.setSoundEnabled(tuneSoundToggle.checked));
tuneVibToggle.addEventListener('change', () => sound.setVibrateEnabled(tuneVibToggle.checked));

tuningBtn.addEventListener('click', () => {
  const willOpen = tuningDrawer.classList.contains('hidden');
  tuningDrawer.classList.toggle('hidden');
  if (willOpen && isPlaying && !isOnlineMatch) { isPaused = true; sound.stopTension(); }
  else if (!willOpen && isPaused && pauseOverlay.classList.contains('hidden')) isPaused = false;
});
tuningCloseBtn.addEventListener('click', () => {
  tuningDrawer.classList.add('hidden');
  if (isPaused && pauseOverlay.classList.contains('hidden')) isPaused = false;
});

const sliderSpecs = [
  { id: 'tuneViscosity', key: 'viscosity', out: 'valViscosity', fmt: (v) => `${v.toFixed(2)}x` },
  { id: 'tuneCounter', key: 'counterWindow', out: 'valCounter', fmt: (v) => `${v.toFixed(2)}s` },
  { id: 'tuneArmSpeed', key: 'armSpeed', out: 'valArmSpeed', fmt: (v) => `${v.toFixed(2)}x` },
  { id: 'tuneStamina', key: 'staminaCost', out: 'valStamina', fmt: (v) => `${v.toFixed(2)}x` }
];
for (const s of sliderSpecs) {
  const el = document.getElementById(s.id);
  const out = document.getElementById(s.out);
  el.addEventListener('input', () => {
    tuning[s.key] = parseFloat(el.value);
    out.textContent = s.fmt(tuning[s.key]);
  });
}

tuningResetBtn.addEventListener('click', () => {
  tuning = { ...DEFAULT_TUNING };
  syncAllBuilderUI();
});

// --- HUD SYNC + MAIN 60FPS LOOP ---
function updateHudDom(nowMs) {
  playerStaminaFill.style.width = `${Math.round(engine.playerStamina * 100)}%`;
  aiStaminaFill.style.width = `${Math.round(engine.aiStamina * 100)}%`;

  playerStaminaFill.classList.toggle('atem-glow', engine.inAtemKern && engine.playerExhaustTimer <= 0);
  playerStaminaFill.classList.toggle('exhausted', engine.playerExhaustTimer > 0 || engine.playerStamina < 0.22);

  const needleDeg = (engine.armAngle / 90) * 62;
  gaugeNeedle.style.transform = `translateX(-50%) rotate(${needleDeg.toFixed(1)}deg)`;
  const deg = Math.round(engine.armAngle);
  angleBadge.textContent = `${deg > 0 ? '+' : ''}${deg}°`;

  handBox.classList.toggle('qte-active', !!engine.incomingMove);
  handBox.classList.toggle('hook-active', !!engine.hookCrankActive);
  bgScene.classList.toggle('manga-flash', engine.bwFlashTimer > 0);

  if (currentMode === 'level2') {
    const costs = { toproll: 0.28, hook: 0.24, hit: 0.34 };
    attackBtns.forEach((btn) => {
      const c = (costs[btn.dataset.attack] || 0.28) * tuning.staminaCost;
      const disabled = engine.playerStamina < c || engine.playerMoveCooldown > 0 || engine.playerExhaustTimer > 0;
      btn.classList.toggle('dimmed', disabled);
    });
    if (tuning.sonarMode === 'move') {
      const bDis = engine.playerBlindCooldown > 0 || engine.playerStamina < 0.20 * tuning.staminaCost || engine.playerExhaustTimer > 0;
      blindFeintBtn.classList.toggle('dimmed', bDis);
    }
  }

  // Blitz Tap Pill UI
  if (engine.blitzEvent && isPlaying) {
    blitzTapWrap.classList.remove('hidden');
    const rem = engine.onlineRole === 'p2'
      ? (engine.blitzEvent.rem ?? 1)
      : Math.max(0, engine.blitzEvent.duration - (nowMs - engine.blitzEvent.startMs) / 1000);
    const frac = clamp(rem / engine.blitzEvent.duration, 0, 1);
    blitzBar.style.transform = `scaleX(${frac.toFixed(3)})`;
    const tapped = engine.blitzEvent.p1TapMs !== null;
    blitzTapBtn.classList.toggle('tapped', tapped);
    blitzTapBtn.querySelector('.blitz-tap-title').textContent = tapped ? '✓ GETIPPT!' : '⚡ BLITZ! GRIFF!';
  } else {
    blitzTapWrap.classList.add('hidden');
  }

  // Blitz Result / Hook Instruction Banner
  if (engine.blitzBanner) {
    blitzBanner.classList.remove('hidden');
    blitzBannerText.textContent = engine.blitzBanner.text;
    blitzBannerText.style.color = engine.blitzBanner.color;
    blitzBannerSub.textContent = engine.blitzBanner.sub || '';
  } else {
    blitzBanner.classList.add('hidden');
  }
}

let lastNow = performance.now();

function tick(now) {
  const dt = Math.min(0.05, (now - lastNow) / 1000);
  lastNow = now;

  if (walkout.active) {
    walkout.step(dt);
  }

  if (isPlaying && (!isPaused || isOnlineMatch)) {
    const kbSpeed = 2.4;
    let dx = 0; let dy = 0;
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

    if (engine.onlineRole === 'p2' && pointers.right.flickSpeed > 3.9 && !engine.incomingMove && !engine.hookCrankActive) {
      fireBoostAction();
    }

    engine.setInput({ leftTarget, rightTarget, rightFlickSpeed: pointers.right.flickSpeed }, tuning);
    pointers.right.flickSpeed *= 0.4;

    const wasFinished = engine.finished;
    engine.step(dt, tuning, now);

    // 25 Hz Online Sync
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
      if (engine.onlineRole === 'p1' && net.connected) {
        net.send({ type: 'snap', s: engine.getHostSnapshot(), ev: engine.drainGuestEvents() });
      }
      setTimeout(showResult, 850);
    }
  }

  // Living Fight Scene runs even on Start Menu / Walkout / Finish so the arena feels alive immediately!
  sceneFx.updateAndRender(dt, engine, !!tuning.livingSceneEnabled, walkout.active ? walkout.beatPulse : 0);
  updateHudDom(now);
  renderer.render(engine, pointers, tuning);
  requestAnimationFrame(tick);
}

// Init
if (sound.isNativeAndroid() && vibLabel) {
  vibLabel.textContent = sound.hasSmoothAmplitude() ? 'Haptik (Nativ ⚡)' : 'Haptik (Nativ)';
}
populateRoleSelects();
syncAllBuilderUI();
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
