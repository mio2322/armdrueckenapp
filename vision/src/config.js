// Central configuration & Alpha-Module presets for GRIP / PRESSURE – Vision Build

export const VISION_VERSION = '20270102v1';

export const MODES = {
  level1: {
    id: 'level1',
    shortName: 'Ebene 1 · Clean',
    title: 'Ebene 1 – Clean (0 Buttons)',
    badge: 'Pur',
    desc: '100 % pures 2-Daumen-Verfolgen ohne Moves, Extras oder Baukasten-Module.',
    hasArcButtons: false
  },
  level2: {
    id: 'level2',
    shortName: 'Ebene 2 · Vision',
    title: 'Ebene 2 – Voll-Vision Baukasten',
    badge: 'Alle Module',
    desc: 'Alle offenen Alpha-Module einzeln an-/abschaltbar: 3+3 Moves, Sonar-Pop, Walkout, Blitz-Event & Hook-Kurbeln, Mittel-Tor, Ring-Out & Rollen-Stats.',
    hasArcButtons: true
  }
};

export const MOVES = {
  toproll: {
    id: 'toproll',
    key: '1',
    counterKey: 'J',
    name: 'Wegstoß',
    sub: 'Toproll',
    counterName: 'Schock-Schild',
    color: '#38bdf8',
    glow: 'rgba(56, 189, 248, 0.55)',
    cost: 0.28,
    telegraph: 0.44,
    symbol: 'wave'
  },
  hook: {
    id: 'hook',
    key: '2',
    counterKey: 'K',
    name: 'Klebrig',
    sub: 'Hook',
    counterName: 'Griff-Lösen',
    color: '#c084fc',
    glow: 'rgba(192, 132, 252, 0.55)',
    cost: 0.24,
    telegraph: 0.42,
    symbol: 'magnet'
  },
  hit: {
    id: 'hit',
    key: '3',
    counterKey: 'L',
    name: 'Arm-Ruck',
    sub: 'The Hit',
    counterName: 'Gegen-Block',
    color: '#fbbf24',
    accentGreen: '#22c55e',
    glow: 'rgba(251, 191, 36, 0.6)',
    cost: 0.34,
    telegraph: 0.40,
    symbol: 'bolt'
  }
};

export const DIFFICULTIES = {
  easy: {
    id: 'easy',
    label: 'Leicht',
    aiAttackSpeed: 0.72,
    aiTrackSkill: 0.66,
    aiMoveInterval: [4.8, 7.2],
    aiCounterChance: 0.14,
    aiBlitzMeanMs: 560,
    aiBlitzSpreadMs: 180,
    aiCrankSkill: 0.62
  },
  normal: {
    id: 'normal',
    label: 'Mittel',
    aiAttackSpeed: 1.0,
    aiTrackSkill: 0.90,
    aiMoveInterval: [3.4, 5.4],
    aiCounterChance: 0.24,
    aiBlitzMeanMs: 410,
    aiBlitzSpreadMs: 135,
    aiCrankSkill: 0.88
  },
  hard: {
    id: 'hard',
    label: 'Hart',
    aiAttackSpeed: 1.28,
    aiTrackSkill: 1.15,
    aiMoveInterval: [2.4, 3.9],
    aiCounterChance: 0.35,
    aiBlitzMeanMs: 300,
    aiBlitzSpreadMs: 95,
    aiCrankSkill: 1.16
  }
};

// 5 Character Role Presets (+ Fair 50/50 mode when disabled)
export const ROLE_PRESETS = {
  normalo: {
    id: 'normalo',
    name: 'Normalo',
    badge: 'Allrounder',
    accent: '#38bdf8',
    tagline: '50/50 Basis – ehrlicher Kampf.',
    staminaMult: 1.0,      // Ausdauer-Regen & -Pool-Effizienz
    toughnessMult: 1.0,    // Zähigkeit / Druck-Widerstand
    movePowerMult: 1.0,    // Move-Kraft (Winkel & Wegstoß)
    counterWinMult: 1.0,   // Konter-Fenster-Multiplikator
    counterPushMult: 1.0,  // Konter-Rückschlag
    bars: { sta: 3, tgh: 3, pwr: 3, cnt: 3 }
  },
  panzer: {
    id: 'panzer',
    name: 'Panzer',
    badge: 'Kraft-Wand',
    accent: '#ef4444',
    tagline: 'Enorme Zähigkeit & Wucht, etwas langsamer.',
    staminaMult: 0.90,
    toughnessMult: 1.24,
    movePowerMult: 1.25,
    counterWinMult: 0.88,
    counterPushMult: 1.05,
    bars: { sta: 2, tgh: 5, pwr: 5, cnt: 2 }
  },
  legende: {
    id: 'legende',
    name: 'Legende',
    badge: 'Stahlsehnen',
    accent: '#22c55e',
    tagline: 'Unendliche Kondition & eiserner King’s Move.',
    staminaMult: 1.32,
    toughnessMult: 1.16,
    movePowerMult: 0.92,
    counterWinMult: 1.06,
    counterPushMult: 1.0,
    bars: { sta: 5, tgh: 4, pwr: 2, cnt: 3 }
  },
  turbo: {
    id: 'turbo',
    name: 'Turbo',
    badge: 'Sprinter',
    accent: '#fbbf24',
    tagline: 'Explosiver Antritt & starke Moves, schneller leer.',
    staminaMult: 0.82,
    toughnessMult: 0.84,
    movePowerMult: 1.18,
    counterWinMult: 1.10,
    counterPushMult: 1.08,
    bars: { sta: 2, tgh: 2, pwr: 5, cnt: 4 }
  },
  schlitzohr: {
    id: 'schlitzohr',
    name: 'Schlitzohr',
    badge: 'Konter-Fuchs',
    accent: '#c084fc',
    tagline: 'Riesiges Konter-Fenster & freche Gegen-Rucks.',
    staminaMult: 1.04,
    toughnessMult: 0.90,
    movePowerMult: 1.04,
    counterWinMult: 1.28,
    counterPushMult: 1.20,
    bars: { sta: 3, tgh: 2, pwr: 3, cnt: 5 }
  }
};

export const ROLE_ORDER = ['normalo', 'panzer', 'legende', 'turbo', 'schlitzohr'];

export const DEFAULT_TUNING = {
  // Physics sliders
  viscosity: 1.0,        // 0.5 .. 2.0
  counterWindow: 0.85,   // 0.45 .. 1.40 s
  armSpeed: 1.0,         // 0.6 .. 1.8
  staminaCost: 1.0,      // 0.5 .. 1.8
  padMode: 'absolute',   // 'absolute' | 'relative'

  // Existing Ebene 2 toggles
  moveToproll: true,
  moveHook: true,
  moveHit: true,
  slipBoostEnabled: true,
  kingsMoveEnabled: true,
  dangerRimGlow: true,

  // NEW Alpha-Vision Modules (all OFF in Ebene 1 Clean!)
  sonarMode: 'off',          // 'off' | 'persistent' | 'move'
  walkoutMode: 'off',        // 'off' | 'easy' | 'hard'
  blitzMode: 'off',          // 'off' | 'skill' | 'surprise'
  centerGateEnabled: false,  // Mittel-Tor
  ringOutEnabled: false,     // Aus-Grenze (Ring-Out)
  roleStatsEnabled: false,   // false = Aus (Fair 50/50)
  playerRole: 'normalo',
  aiRole: 'panzer',

  // Living Fight Scene visual layer (purely visual, toggleable to compare against static image!)
  livingSceneEnabled: true
};

// Geometric normalized constants
export const KINGS_POCKET = { x: 0, y: 0.58, r: 0.30 };
export const CENTER_GATE = { r: 0.28, blockDist: 0.30, openDist: 0.34, bonusPushDegPerSec: 17 };
export const RING_OUT = { warnR: 0.72, outR: 0.78, staminaDrainPerSec: 0.30, anglePenaltyPerSec: 16 };
export const BLIND_FEINT = { duration: 2.3, cost: 0.20, cooldown: 4.8 };
export const SONAR_CYCLE = { period: 1.95, visibleDur: 0.46, fadeDur: 0.42 }; // rest = ghostly dim
export const BLITZ_CONFIG = {
  firstDelay: 7.2,
  intervalMin: 11.5,
  intervalMax: 15.0,
  windowDuration: 2.6,
  hookCrankDuration: 3.5,
  surpriseDeltaMs: 185,
  surpriseChance: 0.20
};

// Image-space anchor points (0..1) matching exact artwork coordinates in ../design/
export const SCENE_ANCHORS = {
  portrait: {
    natW: 756,
    natH: 1344,
    posX: 0.5,
    posY: 0.22,
    leftHead: { x: 0.26, y: 0.355 },
    leftArm: { x: 0.37, y: 0.445 },
    rightHead: { x: 0.70, y: 0.33 },
    rightArm: { x: 0.64, y: 0.43 },
    hands: { x: 0.495, y: 0.39 }
  },
  landscape: {
    natW: 1344,
    natH: 756,
    posX: 0.5,
    posY: 0.42,
    leftHead: { x: 0.305, y: 0.325 },
    leftArm: { x: 0.38, y: 0.52 },
    rightHead: { x: 0.67, y: 0.285 },
    rightArm: { x: 0.675, y: 0.48 },
    hands: { x: 0.495, y: 0.46 }
  }
};

export function getEnabledMoveIds(mode, tuning) {
  if (mode !== 'level2') return [];
  const ids = [];
  if (tuning.moveToproll) ids.push('toproll');
  if (tuning.moveHook) ids.push('hook');
  if (tuning.moveHit) ids.push('hit');
  return ids;
}

export function getEffectiveRoleStats(mode, tuning, side = 'player') {
  if (mode !== 'level2' || !tuning.roleStatsEnabled) {
    return ROLE_PRESETS.normalo;
  }
  const key = side === 'ai' ? tuning.aiRole : tuning.playerRole;
  return ROLE_PRESETS[key] || ROLE_PRESETS.normalo;
}
