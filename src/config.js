export const VERSIONS = {
  A: {
    id: 'A',
    shortName: 'Version A',
    title: 'Bronko’s 3-Move Taktik',
    badge: 'Deine Vision',
    tagline: 'Liquid-Glass + 3 aktive Moves (Wegstoßen, Klebrig, Arm-Ruck) + Boost & Konter-Button.',
    tipsMobile: 'Links bewegen & 3 Moves zünden · Rechts roten Punkt verfolgen · Bei rotem Ring schnell KONTERN!',
    tipsDesktop: 'WASD = Links · Maus = Rechts · 1/2/3 = Moves · Leertaste = Boost / Konter',
    hasActionBar: true
  },
  B: {
    id: 'B',
    shortName: 'Version B',
    title: 'Antigravity’s Pure Flow',
    badge: 'Zero-Button',
    tagline: 'Null Buttons im Match – beide Daumen bleiben auf dem Glas. Flick = Stoß/Dash, eng dran = Grip-Hitze & Perfekt-Parry.',
    tipsMobile: 'Links schnell wischen = Druck-Stoß · Mitte = Ausdauer tanken · Rechts eng dranbleiben & bei Warn-Ring rucken/tippen = Parry!',
    tipsDesktop: 'WASD = Links · Q/Shift = Druck-Stoß · Maus = Rechts · Klick/Leertaste = Dash / Parry',
    hasActionBar: false
  }
};

export const DIFFICULTIES = {
  easy: {
    id: 'easy',
    label: 'Leicht',
    aiAttackSpeed: 0.72,
    aiTrackSkill: 0.65,
    aiMoveInterval: [4.6, 7.0],
    aiCounterChance: 0.14
  },
  normal: {
    id: 'normal',
    label: 'Mittel',
    aiAttackSpeed: 1.0,
    aiTrackSkill: 0.9,
    aiMoveInterval: [3.2, 5.2],
    aiCounterChance: 0.24
  },
  hard: {
    id: 'hard',
    label: 'Hart',
    aiAttackSpeed: 1.28,
    aiTrackSkill: 1.15,
    aiMoveInterval: [2.2, 3.8],
    aiCounterChance: 0.36
  }
};

export const DEFAULT_TUNING = {
  viscosity: 1.0,      // 0.5 (snappier) .. 2.0 (thicker honey)
  counterWindow: 0.72, // seconds
  armSpeed: 1.0,       // 0.6 .. 1.8
  staminaCost: 1.0,    // 0.5 .. 1.8
  thumbOffset: 44      // px upward visual offset on touch devices
};

export function clamp(v, min, max) {
  return Math.max(min, Math.min(max, v));
}

export function hypot(x, y) {
  return Math.hypot(x, y);
}

export function clampToCircle(x, y, maxR = 0.88) {
  const d = Math.hypot(x, y);
  if (d > maxR && d > 0.0001) {
    const s = maxR / d;
    return { x: x * s, y: y * s };
  }
  return { x, y };
}
