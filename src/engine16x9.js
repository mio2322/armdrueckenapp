import { sound16x9 } from './sound16x9.js?v=20270102f';

export const MODES_16X9 = {
  level1: {
    id: 'level1',
    shortName: 'Ebene 1 · Clean',
    title: 'Ebene 1 – Clean (0 Buttons)',
    badge: 'Einstieg',
    desc: 'Pures 2-Daumen-Duell ohne Move-Buttons: Verfolgen, zähe Masse auf beiden Seiten, Atem-Kern & Armwinkel. Schneller Flick rechts = Aufhol-Boost.',
    hasArcButtons: false
  },
  level2: {
    id: 'level2',
    shortName: 'Ebene 2 · Turnier',
    title: 'Ebene 2 – Turnier (3 + 3 Moves)',
    badge: 'Volles System',
    desc: '3 aktive Angriffe links (Wegstoß, Klebrig, Arm-Ruck) ↔ 3 passende Konter rechts. Falscher Konter = sofortiger Treffer!',
    hasArcButtons: true
  }
};

export const MOVES_16X9 = {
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

export const DIFFICULTIES_16X9 = {
  easy: {
    id: 'easy',
    label: 'Leicht',
    aiAttackSpeed: 0.72,
    aiTrackSkill: 0.66,
    aiMoveInterval: [4.8, 7.2],
    aiCounterChance: 0.14
  },
  normal: {
    id: 'normal',
    label: 'Mittel',
    aiAttackSpeed: 1.0,
    aiTrackSkill: 0.90,
    aiMoveInterval: [3.4, 5.4],
    aiCounterChance: 0.24
  },
  hard: {
    id: 'hard',
    label: 'Hart',
    aiAttackSpeed: 1.28,
    aiTrackSkill: 1.15,
    aiMoveInterval: [2.4, 3.9],
    aiCounterChance: 0.35
  }
};

export const DEFAULT_TUNING_16X9 = {
  viscosity: 1.0,        // 0.5 .. 2.0
  counterWindow: 0.85,   // 0.45 .. 1.40 s
  armSpeed: 1.0,         // 0.6 .. 1.8
  staminaCost: 1.0,      // 0.5 .. 1.8
  padMode: 'absolute',   // 'absolute' (1:1 Spiegelpad) | 'relative' (Touchpad)
  // Ebene 2 individual Alpha-Module toggles (all OFF in Ebene 1 Clean!)
  moveToproll: true,     // Wegstoß (Cyan)
  moveHook: true,        // Klebrig (Lila)
  moveHit: true,         // Arm-Ruck (Gold)
  slipBoostEnabled: true,// Aufhol-Boost per Flick / Doppeltip
  kingsMoveEnabled: true,// Verteidigungs-Tasche ab -45°
  dangerRimGlow: true    // Rotes Richtungs-Glühen bei Gefahr
};

export function getEnabledMoveIds(mode, tuning) {
  if (mode !== 'level2') return [];
  const ids = [];
  if (tuning.moveToproll) ids.push('toproll');
  if (tuning.moveHook) ids.push('hook');
  if (tuning.moveHit) ids.push('hit');
  return ids;
}

// Fixed normalized location of the King's Move defensive pocket at the bottom rim of right view circle
export const KINGS_POCKET = { x: 0, y: 0.58, r: 0.30 };

function clamp(v, min, max) {
  return Math.max(min, Math.min(max, v));
}

function clampToCircle(x, y, maxR = 0.88) {
  const d = Math.hypot(x, y);
  if (d > maxR && d > 0.0001) {
    const s = maxR / d;
    return { x: x * s, y: y * s };
  }
  return { x, y };
}

export class Engine16x9 {
  constructor() {
    this.mode = 'level2';
    this.difficultyId = 'normal';
    this.onlineRole = 'solo'; // 'solo' | 'p1' (online host) | 'p2' (online guest)
    this.reset('level2', 'normal', 'solo');
  }

  reset(modeId = this.mode, difficultyId = this.difficultyId, onlineRole = this.onlineRole) {
    this.mode = MODES_16X9[modeId] ? modeId : 'level2';
    this.difficultyId = DIFFICULTIES_16X9[difficultyId] ? difficultyId : 'normal';
    this.diff = DIFFICULTIES_16X9[this.difficultyId];
    this.onlineRole = onlineRole || 'solo';

    this.time = 0;
    this.finished = false;
    this.winner = null; // 'player' | 'ai' (from local viewer's perspective!)

    // -90 (opponent win / left) .. 0 .. +90 (local player win / right)
    this.armAngle = 0;
    this.armVel = 0;

    // Stamina 0..1
    this.playerStamina = 1.0;
    this.aiStamina = 1.0;

    // Left arena: Player 1 attack (cyan) vs Player 2 / AI defender
    this.atkTarget = { x: 0, y: 0 };
    this.atkPos = { x: 0, y: 0 };
    this.atkVel = { x: 0, y: 0 };

    this.aiDefTarget = { x: 0, y: 0 };
    this.aiDefPos = { x: 0, y: 0 };
    this.aiDefVel = { x: 0, y: 0 };

    // Right arena: Player 2 / AI attack (bright red) vs Player 1 defender
    this.aiAtkTarget = { x: 0, y: 0 };
    this.aiAtkPos = { x: 0, y: 0 };
    this.aiAtkVel = { x: 0, y: 0 };
    this.aiWaypointTimer = 0.8;

    this.defTarget = { x: 0, y: 0 };
    this.defPos = { x: 0, y: 0 };
    this.defVel = { x: 0, y: 0 };

    // Status effects (P1 = local on host; P2 = remote/AI on host)
    this.playerBoostTimer = 0;
    this.boostCooldown = 0;
    this.playerGlueTimer = 0;
    this.playerExhaustTimer = 0;
    this.playerMoveCooldown = 0;
    this.wrongCounterLockTimer = 0;

    this.aiBoostTimer = 0;
    this.aiBoostCooldown = 0;
    this.aiGlueTimer = 0;
    this.aiExhaustTimer = 0;
    this.aiMoveCooldown = 0;
    this.aiWrongCounterLockTimer = 0;

    // Moves & QTE
    // In Solo: outgoingMove = P1 move resolving against AI; incomingMove = AI move P1 must counter
    // In Online Host ('p1'):
    //   - p2IncomingMove = P1's move that P2 must counter on P2's phone (also shown as outgoingMove for P1!)
    //   - incomingMove   = P2's move that P1 must counter on P1's phone
    this.outgoingMove = null;
    this.incomingMove = null;
    this.p2IncomingMove = null;
    this.aiNextMoveTimer = this._rand(this.diff.aiMoveInterval[0], this.diff.aiMoveInterval[1]);

    // Manga Impact Juice
    this.hitstop = 0;
    this.speedlinesTimer = 0;
    this.speedlinesColor = '#ffffff';
    this.bwFlashTimer = 0;
    this.shake = 0;
    this.handImpactType = null;
    this.handImpactTimer = 0;

    this.particles = [];
    this.ripples = [];
    this.callouts = [];

    // Live tracking & panic metrics
    this.myTrackErr = 0;
    this.myTrackQuality = 1;
    this.aiTrackErr = 0;
    this.aiTrackQuality = 1;
    this.dangerAngle = 0;
    this.dangerIntensity = 0;
    this.inAtemKern = true;
    this.aiInAtemKern = true;
    this.underdogActive = false;
    this.aiUnderdogActive = false;

    // Schritt 2: King's Move defensive pocket state
    this.kingsPocketAvailable = false; // true when arm <= -45° & stamina sufficient
    this.kingsMoveActive = false;      // true while player holds defense blob inside pocket
    this.aiKingsMoveActive = false;
    this._wasKingsMoveActive = false;

    // Event queue sent from Host ('p1') -> Guest ('p2')
    this._guestEventQueue = [];

    this.stats = {
      countersLanded: 0,
      wrongCounters: 0,
      movesLanded: 0,
      boostsUsed: 0
    };
    this.p2Stats = {
      countersLanded: 0,
      wrongCounters: 0,
      movesLanded: 0,
      boostsUsed: 0
    };
  }

  _rand(min, max) {
    return min + Math.random() * (max - min);
  }

  _emitGuestEvent(evt) {
    if (this.onlineRole === 'p1') {
      this._guestEventQueue.push(evt);
    }
  }

  drainGuestEvents() {
    if (this._guestEventQueue.length === 0) return [];
    const copy = this._guestEventQueue;
    this._guestEventQueue = [];
    return copy;
  }

  // Local input (used by Solo & Host; Guest uses local targets for visual pad feedback only)
  setInput({ leftTarget, rightTarget, rightFlickSpeed = 0 }, tuning) {
    if (leftTarget) {
      this.atkTarget = clampToCircle(leftTarget.x, leftTarget.y, 0.86);
    }
    if (rightTarget) {
      this.defTarget = clampToCircle(rightTarget.x, rightTarget.y, 0.86);
    }

    // Aufhol-Boost (Slip) on right flick: Ebene 2 + slipBoostEnabled only!
    if (
      this.mode === 'level2' &&
      tuning &&
      tuning.slipBoostEnabled &&
      this.onlineRole !== 'p2' &&
      rightFlickSpeed > 3.9 &&
      !this.incomingMove &&
      !this.finished
    ) {
      const lag = Math.hypot(this.defTarget.x - this.defPos.x, this.defTarget.y - this.defPos.y);
      const err = Math.hypot(this.aiAtkPos.x - this.defPos.x, this.aiAtkPos.y - this.defPos.y);
      if ((lag > 0.22 || err > 0.30) && this.boostCooldown <= 0) {
        this.triggerBoost(tuning);
      }
    }
  }

  // Host receives Guest (P2) normalized targets
  setRemoteInput({ ax, ay, dx, dy }) {
    if (this.onlineRole !== 'p1') return;
    if (typeof ax === 'number' && typeof ay === 'number') {
      this.aiAtkTarget = clampToCircle(ax, ay, 0.86);
    }
    if (typeof dx === 'number' && typeof dy === 'number') {
      this.aiDefTarget = clampToCircle(dx, dy, 0.86);
    }
  }

  // --- PLAYER 1 (LOCAL / HOST) ACTIONS ---
  triggerPlayerAttack(moveId, tuning) {
    if (this.finished || this.mode !== 'level2' || this.onlineRole === 'p2') return false;
    if (!getEnabledMoveIds(this.mode, tuning).includes(moveId)) return false;
    const def = MOVES_16X9[moveId];
    if (!def) return false;
    if (this.playerMoveCooldown > 0 || this.outgoingMove || this.p2IncomingMove) return false;
    if (this.playerExhaustTimer > 0) {
      this._callout('ERSCHÖPFT!', 'left', '#f59e0b');
      return false;
    }

    const cost = def.cost * tuning.staminaCost;
    if (this.playerStamina < cost) {
      this._callout('ZU WENIG AUSDAUER', 'left', '#f59e0b');
      return false;
    }

    this.playerStamina = Math.max(0, this.playerStamina - cost);
    this.playerMoveCooldown = 0.85;
    sound16x9.playMoveLaunch();
    this._ripple('left', this.atkPos.x, this.atkPos.y, def.color);

    if (this.onlineRole === 'p1') {
      // Online 1v1: Guest (P2) gets the real QTE counter window (+0.10s online grace)!
      const grace = (this.aiUnderdogActive ? 0.10 : 0) + 0.10;
      const dur = clamp(tuning.counterWindow + grace, 0.50, 1.50);
      this.p2IncomingMove = { type: moveId, timer: dur, duration: dur };
      this.outgoingMove = this.p2IncomingMove;
      this._emitGuestEvent({ kind: 'sound', name: 'warning' });
    } else {
      this.outgoingMove = { type: moveId, timer: def.telegraph, duration: def.telegraph };
    }
    return true;
  }

  triggerCounter(counterMoveId, tuning) {
    if (this.finished || this.mode !== 'level2' || this.onlineRole === 'p2') return false;

    if (this.incomingMove) {
      if (this.incomingMove.type === counterMoveId) {
        const def = MOVES_16X9[counterMoveId];
        this.incomingMove = null;
        this.stats.countersLanded += 1;
        this.aiStamina = Math.max(0, this.aiStamina - 0.26);

        const gripScale = 0.60 + 0.40 * this.myTrackQuality;
        const pushGain = 17 * gripScale * tuning.armSpeed;
        this.armAngle = clamp(this.armAngle + pushGain, -90, 90);
        this.armVel += 22 * gripScale;

        this.hitstop = 0.08;
        this.speedlinesTimer = 0.24;
        this.speedlinesColor = def.color;
        this.bwFlashTimer = 0.15;
        this.shake = 13;
        this.handImpactType = 'counter';
        this.handImpactTimer = 0.45;

        sound16x9.playCounterSuccess();
        this._burst('right', this.defPos.x, this.defPos.y, '#fbbf24', 22);
        this._burst('center', 0, 0, def.color, 18);
        this._ripple('right', this.defPos.x, this.defPos.y, '#22c55e');
        const pct = Math.round(gripScale * 100);
        this._callout(`KONTER! (${pct}%)`, 'right', '#22c55e');

        // Mirror feedback to Guest (their attack just got countered!)
        this._emitGuestEvent({ kind: 'impact', sound: 'hit', shake: 12, speedColor: '#ef4444', callout: 'GEKONTERT!', side: 'left', color: '#ef4444' });
        return 'success';
      } else {
        const hitMove = this.incomingMove;
        this.incomingMove = null;
        this.stats.wrongCounters += 1;
        this._callout('FALSCHER KONTER!', 'right', '#ef4444');
        this._resolveIncomingHitForP1(hitMove, tuning, true);
        return 'wrong';
      }
    }

    if (this.wrongCounterLockTimer <= 0) {
      this.wrongCounterLockTimer = 0.45;
      this.playerStamina = Math.max(0, this.playerStamina - 0.05 * tuning.staminaCost);
      this._callout('KEIN MOVE!', 'right', '#94a3b8');
    }
    return false;
  }

  triggerBoost(tuning) {
    if (this.finished || this.mode !== 'level2' || !tuning.slipBoostEnabled || this.incomingMove || this.onlineRole === 'p2') return false;
    if (this.boostCooldown > 0 || this.playerExhaustTimer > 0) return false;

    const cost = 0.22 * tuning.staminaCost;
    if (this.playerStamina < cost) {
      this._callout('ZU WENIG AUSDAUER', 'right', '#f59e0b');
      return false;
    }

    this.playerStamina = Math.max(0, this.playerStamina - cost);
    this.playerBoostTimer = 0.42;
    this.boostCooldown = 0.72;
    this.stats.boostsUsed += 1;
    sound16x9.playBoost();
    this._ripple('right', this.defPos.x, this.defPos.y, '#fbbf24');
    this._callout('SLIP-BOOST!', 'right', '#fbbf24');
    return true;
  }

  // --- PLAYER 2 (ONLINE GUEST) ACTIONS EXECUTED ON HOST ---
  triggerRemoteAttack(moveId, tuning) {
    if (this.finished || this.mode !== 'level2' || this.onlineRole !== 'p1') return false;
    if (!getEnabledMoveIds(this.mode, tuning).includes(moveId)) return false;
    const def = MOVES_16X9[moveId];
    if (!def) return false;
    if (this.aiMoveCooldown > 0 || this.incomingMove) return false;
    if (this.aiExhaustTimer > 0) {
      this._emitGuestEvent({ kind: 'callout', text: 'ERSCHÖPFT!', side: 'left', color: '#f59e0b' });
      return false;
    }

    const cost = def.cost * tuning.staminaCost;
    if (this.aiStamina < cost) {
      this._emitGuestEvent({ kind: 'callout', text: 'ZU WENIG AUSDAUER', side: 'left', color: '#f59e0b' });
      return false;
    }

    this.aiStamina = Math.max(0, this.aiStamina - cost);
    this.aiMoveCooldown = 0.85;
    const grace = (this.underdogActive ? 0.10 : 0) + 0.10;
    const dur = clamp(tuning.counterWindow + grace, 0.50, 1.50);
    this.incomingMove = { type: moveId, timer: dur, duration: dur };
    sound16x9.playWarning();
    this._emitGuestEvent({ kind: 'sound', name: 'moveLaunch' });
    this._emitGuestEvent({ kind: 'ripple', side: 'left', color: def.color });
    return true;
  }

  triggerRemoteCounter(counterMoveId, tuning) {
    if (this.finished || this.mode !== 'level2' || this.onlineRole !== 'p1') return false;

    if (this.p2IncomingMove) {
      if (this.p2IncomingMove.type === counterMoveId) {
        // Guest (P2) landed the CORRECT counter!
        const def = MOVES_16X9[counterMoveId];
        this.p2IncomingMove = null;
        this.outgoingMove = null;
        this.p2Stats.countersLanded += 1;
        this.playerStamina = Math.max(0, this.playerStamina - 0.26);

        const gripScale = 0.60 + 0.40 * this.aiTrackQuality;
        const pushGain = 17 * gripScale * tuning.armSpeed;
        this.armAngle = clamp(this.armAngle - pushGain, -90, 90);
        this.armVel -= 22 * gripScale;

        this.hitstop = 0.08;
        this.speedlinesTimer = 0.24;
        this.speedlinesColor = '#ef4444';
        this.bwFlashTimer = 0.15;
        this.shake = 13;
        this.handImpactType = 'counter';
        this.handImpactTimer = 0.45;

        sound16x9.playHitOrWrongCounter();
        this._burst('left', this.aiDefPos.x, this.aiDefPos.y, '#ef4444', 18);
        this._callout('GEKONTERT!', 'left', '#ef4444');

        const pct = Math.round(gripScale * 100);
        this._emitGuestEvent({
          kind: 'impact',
          sound: 'counter',
          shake: 13,
          speedColor: def.color,
          callout: `KONTER! (${pct}%)`,
          side: 'right',
          color: '#22c55e'
        });
        return 'success';
      } else {
        // Guest pressed WRONG counter -> immediate full hit for P1!
        const hitMove = this.p2IncomingMove;
        this.p2IncomingMove = null;
        this.outgoingMove = null;
        this.p2Stats.wrongCounters += 1;
        this._emitGuestEvent({ kind: 'callout', text: 'FALSCHER KONTER!', side: 'right', color: '#ef4444' });
        this._resolveHitOnP2(hitMove, tuning, true);
        return 'wrong';
      }
    }

    if (this.aiWrongCounterLockTimer <= 0) {
      this.aiWrongCounterLockTimer = 0.45;
      this.aiStamina = Math.max(0, this.aiStamina - 0.05 * tuning.staminaCost);
      this._emitGuestEvent({ kind: 'callout', text: 'KEIN MOVE!', side: 'right', color: '#94a3b8' });
    }
    return false;
  }

  triggerRemoteBoost(tuning) {
    if (this.finished || this.mode !== 'level2' || !tuning.slipBoostEnabled || this.p2IncomingMove || this.onlineRole !== 'p1') return false;
    if (this.aiBoostCooldown > 0 || this.aiExhaustTimer > 0) return false;

    const cost = 0.22 * tuning.staminaCost;
    if (this.aiStamina < cost) {
      this._emitGuestEvent({ kind: 'callout', text: 'ZU WENIG AUSDAUER', side: 'right', color: '#f59e0b' });
      return false;
    }

    this.aiStamina = Math.max(0, this.aiStamina - cost);
    this.aiBoostTimer = 0.42;
    this.aiBoostCooldown = 0.72;
    this.p2Stats.boostsUsed += 1;
    this._emitGuestEvent({ kind: 'sound', name: 'boost' });
    this._emitGuestEvent({ kind: 'ripple', side: 'right', color: '#fbbf24' });
    this._emitGuestEvent({ kind: 'callout', text: 'SLIP-BOOST!', side: 'right', color: '#fbbf24' });
    return true;
  }

  // Resolve P1's move hitting P2 (or AI in Solo)
  _resolveHitOnP2(move, tuning, fromWrongCounter = false) {
    const def = MOVES_16X9[move.type];
    this.stats.movesLanded += 1;
    this.handImpactType = move.type;
    this.handImpactTimer = 0.48;

    if (move.type === 'toproll') {
      const dirX = this.atkPos.x >= 0 ? -1 : 1;
      const dirY = this.atkPos.y >= 0 ? -1 : 1;
      this.aiDefVel.x += dirX * 5.8;
      this.aiDefVel.y += dirY * 5.2;
      this.armAngle = clamp(this.armAngle + 6 * tuning.armSpeed, -90, 90);
      this.hitstop = 0.065;
      this.speedlinesTimer = 0.22;
      this.speedlinesColor = def.color;
      this.bwFlashTimer = 0.14;
      this.shake = 10;
      sound16x9.playOwnMoveHit();
      this._burst('left', this.aiDefPos.x, this.aiDefPos.y, def.color, 18);
      this._callout('WEGSTOSS!', 'left', def.color);
      this._emitGuestEvent({
        kind: 'impact',
        sound: 'hit',
        shake: 12,
        speedColor: '#ef4444',
        callout: fromWrongCounter ? null : 'WEGGESTOSSEN!',
        side: 'right',
        color: '#ef4444'
      });
    } else if (move.type === 'hook') {
      this.aiGlueTimer = 2.8;
      this.shake = 6;
      sound16x9.playGlue();
      this._ripple('left', this.aiDefPos.x, this.aiDefPos.y, def.color);
      this._burst('left', this.aiDefPos.x, this.aiDefPos.y, def.color, 14);
      this._callout('KLEBRIG (2.8s)!', 'left', def.color);
      this._emitGuestEvent({
        kind: 'impact',
        sound: 'hit',
        shake: 8,
        speedColor: def.color,
        callout: fromWrongCounter ? null : 'KLEBRIG!',
        side: 'right',
        color: def.color
      });
    } else if (move.type === 'hit') {
      this.armAngle = clamp(this.armAngle + 18 * tuning.armSpeed, -90, 90);
      this.armVel += 20;
      this.hitstop = 0.08;
      this.speedlinesTimer = 0.26;
      this.speedlinesColor = def.color;
      this.bwFlashTimer = 0.16;
      this.shake = 14;
      sound16x9.playOwnMoveHit();
      this._burst('left', this.atkPos.x, this.atkPos.y, def.color, 22);
      this._burst('center', 0, 0, '#fbbf24', 18);
      this._callout('THE HIT! +18°', 'left', '#22c55e');
      this._emitGuestEvent({
        kind: 'impact',
        sound: 'hit',
        shake: 14,
        speedColor: '#ef4444',
        callout: fromWrongCounter ? null : 'THE HIT! -18°',
        side: 'right',
        color: '#ef4444'
      });
    }
  }

  _resolveSoloOutgoingMove(move, tuning) {
    const aiCounterChance = move.type === 'hit' ? this.diff.aiCounterChance * 1.15 : this.diff.aiCounterChance;
    const aiCounters = this.aiStamina > 0.16 && Math.random() < aiCounterChance;
    if (aiCounters) {
      const penalty = move.type === 'hit' ? 15 : 10;
      this.armAngle = clamp(this.armAngle - penalty * tuning.armSpeed, -90, 90);
      this.shake = 10;
      this.hitstop = 0.06;
      this.bwFlashTimer = 0.13;
      this.speedlinesTimer = 0.20;
      this.speedlinesColor = '#ef4444';
      sound16x9.playHitOrWrongCounter();
      this._burst('left', this.aiDefPos.x, this.aiDefPos.y, '#ef4444', 16);
      this._callout('GEKONTERT!', 'left', '#ef4444');
      return;
    }
    this._resolveHitOnP2(move, tuning, false);
  }

  _triggerAiMove(tuning) {
    if (this.mode !== 'level2' || this.incomingMove || this.aiStamina < 0.25) return;
    const pool = getEnabledMoveIds(this.mode, tuning);
    if (pool.length === 0) return;
    const chosenId = pool[Math.floor(Math.random() * pool.length)];
    const def = MOVES_16X9[chosenId];

    this.aiStamina = Math.max(0, this.aiStamina - def.cost);
    const grace = this.underdogActive ? 0.10 : 0;
    const dur = clamp(tuning.counterWindow + grace, 0.45, 1.45);
    this.incomingMove = { type: chosenId, timer: dur, duration: dur };
    sound16x9.playWarning();
  }

  // Resolve AI or P2's move hitting P1
  _resolveIncomingHitForP1(hit, tuning, fromWrongCounter = false) {
    const def = MOVES_16X9[hit.type];
    this.p2Stats.movesLanded += 1;
    this.shake = 13;
    this.hitstop = 0.07;
    this.bwFlashTimer = 0.15;
    this.speedlinesTimer = 0.22;
    this.speedlinesColor = '#ef4444';
    this.handImpactType = hit.type;
    this.handImpactTimer = 0.45;
    sound16x9.playHitOrWrongCounter();

    if (hit.type === 'toproll') {
      const dirX = this.aiAtkPos.x >= 0 ? -1 : 1;
      const dirY = this.aiAtkPos.y >= 0 ? -1 : 1;
      this.defVel.x += dirX * 5.8;
      this.defVel.y += dirY * 5.0;
      this.armAngle = clamp(this.armAngle - 6 * tuning.armSpeed, -90, 90);
      this._burst('right', this.defPos.x, this.defPos.y, def.color, 18);
      if (!fromWrongCounter) this._callout('WEGGESTOSSEN!', 'right', '#ef4444');
      this._emitGuestEvent({ kind: 'impact', sound: 'ownHit', shake: 9, speedColor: def.color, callout: 'WEGSTOSS!', side: 'left', color: def.color });
    } else if (hit.type === 'hook') {
      this.playerGlueTimer = 2.8;
      this._ripple('right', this.defPos.x, this.defPos.y, def.color);
      this._burst('right', this.defPos.x, this.defPos.y, def.color, 14);
      if (!fromWrongCounter) this._callout('KLEBRIG!', 'right', def.color);
      this._emitGuestEvent({ kind: 'impact', sound: 'glue', shake: 6, speedColor: def.color, callout: 'KLEBRIG (2.8s)!', side: 'left', color: def.color });
    } else {
      this.armAngle = clamp(this.armAngle - 18 * tuning.armSpeed, -90, 90);
      this.armVel -= 18;
      this._burst('right', this.aiAtkPos.x, this.aiAtkPos.y, '#ef4444', 20);
      this._burst('center', 0, 0, '#ef4444', 18);
      if (!fromWrongCounter) this._callout('THE HIT! -18°', 'right', '#ef4444');
      this._emitGuestEvent({ kind: 'impact', sound: 'ownHit', shake: 13, speedColor: def.color, callout: 'THE HIT! +18°', side: 'left', color: '#22c55e' });
    }
  }

  // --- HOST SNAPSHOT & GUEST MIRRORING (Online 1v1!) ---
  getHostSnapshot() {
    const r3 = (n) => Math.round(n * 1000) / 1000;
    return {
      t: r3(this.time),
      ang: r3(this.armAngle),
      av: r3(this.armVel),
      p1s: r3(this.playerStamina),
      p2s: r3(this.aiStamina),
      // P1 attack (becomes P2's red dot!)
      p1ax: r3(this.atkPos.x),
      p1ay: r3(this.atkPos.y),
      // P1 defense (becomes P2's AI-like opponent blob on P2's left!)
      p1dx: r3(this.defPos.x),
      p1dy: r3(this.defPos.y),
      p1dvx: r3(this.defVel.x),
      p1dvy: r3(this.defVel.y),
      // P2 attack (becomes P2's cyan attack orb on P2's left!)
      p2ax: r3(this.aiAtkPos.x),
      p2ay: r3(this.aiAtkPos.y),
      // P2 defense (becomes P2's liquid-glass defense blob on P2's right!)
      p2dx: r3(this.aiDefPos.x),
      p2dy: r3(this.aiDefPos.y),
      p2dvx: r3(this.aiDefVel.x),
      p2dvy: r3(this.aiDefVel.y),
      // Timers & states
      p1g: r3(this.playerGlueTimer),
      p2g: r3(this.aiGlueTimer),
      p2b: r3(this.aiBoostTimer),
      p2ex: r3(this.aiExhaustTimer),
      p2cd: r3(this.aiMoveCooldown),
      p2at: this.aiInAtemKern ? 1 : 0,
      p2km: this.aiKingsMoveActive ? 1 : 0,
      p2ka: (this.armAngle >= 45 && this.aiStamina > 0.08 && this.aiExhaustTimer <= 0) ? 1 : 0,
      p2in: this.p2IncomingMove ? { type: this.p2IncomingMove.type, t: r3(this.p2IncomingMove.timer), d: r3(this.p2IncomingMove.duration) } : null,
      p2out: this.incomingMove ? { type: this.incomingMove.type, t: r3(this.incomingMove.timer), d: r3(this.incomingMove.duration) } : null,
      hi: this.handImpactType,
      hit: r3(this.handImpactTimer),
      fin: this.finished ? (this.winner === 'player' ? 'p1' : 'p2') : null,
      st: this.p2Stats
    };
  }

  applyGuestSnapshot(snap, events, nowMs) {
    if (this.onlineRole !== 'p2' || !snap) return;

    // Mirror everything cleanly so Guest plays left -> right (+90° = Guest victory)!
    this.time = snap.t;
    this.armAngle = -snap.ang;
    this.armVel = -snap.av;
    this.playerStamina = snap.p2s;
    this.aiStamina = snap.p1s;

    // Smoothly mirror positions (no harsh jitter!)
    const lerp = 0.55;
    this.atkPos.x += (snap.p2ax - this.atkPos.x) * lerp;
    this.atkPos.y += (snap.p2ay - this.atkPos.y) * lerp;
    this.aiDefPos.x += (snap.p1dx - this.aiDefPos.x) * lerp;
    this.aiDefPos.y += (snap.p1dy - this.aiDefPos.y) * lerp;
    this.aiDefVel.x = snap.p1dvx;
    this.aiDefVel.y = snap.p1dvy;

    this.aiAtkPos.x += (snap.p1ax - this.aiAtkPos.x) * lerp;
    this.aiAtkPos.y += (snap.p1ay - this.aiAtkPos.y) * lerp;
    this.defPos.x += (snap.p2dx - this.defPos.x) * lerp;
    this.defPos.y += (snap.p2dy - this.defPos.y) * lerp;
    this.defVel.x = snap.p2dvx;
    this.defVel.y = snap.p2dvy;

    this.playerGlueTimer = snap.p2g;
    this.aiGlueTimer = snap.p1g;
    this.playerBoostTimer = snap.p2b;
    this.playerExhaustTimer = snap.p2ex;
    this.playerMoveCooldown = snap.p2cd;
    this.inAtemKern = !!snap.p2at;
    this.kingsMoveActive = !!snap.p2km;
    this.kingsPocketAvailable = !!snap.p2ka;
    this.underdogActive = this.armAngle <= -52;

    this.incomingMove = snap.p2in ? { type: snap.p2in.type, timer: snap.p2in.t, duration: snap.p2in.d } : null;
    this.outgoingMove = snap.p2out ? { type: snap.p2out.type, timer: snap.p2out.t, duration: snap.p2out.d } : null;
    this.handImpactType = snap.hi;
    this.handImpactTimer = snap.hit;

    // Local Guest tracking danger + Android haptics!
    const dxErr = this.aiAtkPos.x - this.defPos.x;
    const dyErr = this.aiAtkPos.y - this.defPos.y;
    this.myTrackErr = Math.hypot(dxErr, dyErr);
    this.myTrackQuality = clamp(1 - this.myTrackErr / 0.85, 0, 1);
    this.dangerAngle = Math.atan2(dyErr, dxErr);
    this.dangerIntensity = clamp((this.myTrackErr - 0.30) / 0.50, 0, 1);
    if (!this.finished) {
      sound16x9.updateDistanceTension(this.myTrackErr, nowMs);
    }

    if (snap.st) {
      this.stats = { ...snap.st };
    }

    // Process one-shot FX & sound events from Host
    if (Array.isArray(events)) {
      for (const ev of events) {
        if (ev.kind === 'sound') {
          this._playSoundByName(ev.name);
        } else if (ev.kind === 'callout' && ev.text) {
          this._callout(ev.text, ev.side || 'right', ev.color || '#f8fafc');
        } else if (ev.kind === 'ripple') {
          const p = ev.side === 'left' ? this.atkPos : this.defPos;
          this._ripple(ev.side || 'right', p.x, p.y, ev.color || '#38bdf8');
        } else if (ev.kind === 'impact') {
          this._playSoundByName(ev.sound);
          this.shake = Math.max(this.shake, ev.shake || 10);
          this.speedlinesTimer = 0.24;
          this.speedlinesColor = ev.speedColor || '#fbbf24';
          this.bwFlashTimer = 0.15;
          const p = ev.side === 'left' ? this.atkPos : this.defPos;
          this._burst(ev.side || 'right', p.x, p.y, ev.color || '#fbbf24', 18);
          if (ev.callout) this._callout(ev.callout, ev.side || 'right', ev.color || '#fbbf24');
        }
      }
    }

    // Match finish sync
    if (!this.finished && snap.fin) {
      this.finished = true;
      this.winner = snap.fin === 'p2' ? 'player' : 'ai';
      this.speedlinesTimer = 0.45;
      this.speedlinesColor = this.winner === 'player' ? '#22c55e' : '#ef4444';
      this.bwFlashTimer = 0.18;
      this.shake = 16;
      if (this.winner === 'player') sound16x9.playWin();
      else sound16x9.playLose();
      this._burst('center', 0, 0, this.speedlinesColor, 28);
    }
  }

  _playSoundByName(name) {
    if (name === 'warning') sound16x9.playWarning();
    else if (name === 'moveLaunch') sound16x9.playMoveLaunch();
    else if (name === 'ownHit') sound16x9.playOwnMoveHit();
    else if (name === 'glue') sound16x9.playGlue();
    else if (name === 'counter') sound16x9.playCounterSuccess();
    else if (name === 'hit') sound16x9.playHitOrWrongCounter();
    else if (name === 'boost') sound16x9.playBoost();
  }

  // --- MAIN PHYSICS STEP ---
  step(dt, tuning, nowMs) {
    // Guest ('p2') only animates local particle/FX decay between host snapshots
    if (this.onlineRole === 'p2') {
      this._updateEffects(dt);
      return;
    }

    if (this.finished) {
      this._updateEffects(dt);
      return;
    }

    if (this.hitstop > 0) {
      this.hitstop = Math.max(0, this.hitstop - dt);
      this._updateEffects(dt * 0.35);
      return;
    }

    this.time += dt;
    this.underdogActive = this.armAngle <= -52;
    this.aiUnderdogActive = this.armAngle >= 52;

    // P1 & P2 timers
    if (this.playerBoostTimer > 0) this.playerBoostTimer = Math.max(0, this.playerBoostTimer - dt);
    if (this.boostCooldown > 0) this.boostCooldown = Math.max(0, this.boostCooldown - dt);
    if (this.playerGlueTimer > 0) this.playerGlueTimer = Math.max(0, this.playerGlueTimer - dt);
    if (this.playerMoveCooldown > 0) this.playerMoveCooldown = Math.max(0, this.playerMoveCooldown - dt);
    if (this.playerExhaustTimer > 0) this.playerExhaustTimer = Math.max(0, this.playerExhaustTimer - dt);
    if (this.wrongCounterLockTimer > 0) this.wrongCounterLockTimer = Math.max(0, this.wrongCounterLockTimer - dt);

    if (this.aiBoostTimer > 0) this.aiBoostTimer = Math.max(0, this.aiBoostTimer - dt);
    if (this.aiBoostCooldown > 0) this.aiBoostCooldown = Math.max(0, this.aiBoostCooldown - dt);
    if (this.aiGlueTimer > 0) this.aiGlueTimer = Math.max(0, this.aiGlueTimer - dt);
    if (this.aiMoveCooldown > 0) this.aiMoveCooldown = Math.max(0, this.aiMoveCooldown - dt);
    if (this.aiExhaustTimer > 0) this.aiExhaustTimer = Math.max(0, this.aiExhaustTimer - dt);
    if (this.aiWrongCounterLockTimer > 0) this.aiWrongCounterLockTimer = Math.max(0, this.aiWrongCounterLockTimer - dt);

    // Move timers (Solo vs Online Host)
    if (this.onlineRole === 'p1') {
      if (this.p2IncomingMove) {
        this.p2IncomingMove.timer -= dt;
        if (this.p2IncomingMove.timer <= 0) {
          const m = this.p2IncomingMove;
          this.p2IncomingMove = null;
          this.outgoingMove = null;
          this._resolveHitOnP2(m, tuning, false);
        }
      }
      if (this.incomingMove) {
        this.incomingMove.timer -= dt;
        if (this.incomingMove.timer <= 0) {
          const hit = this.incomingMove;
          this.incomingMove = null;
          this._resolveIncomingHitForP1(hit, tuning, false);
        }
      }
    } else {
      // Solo vs AI
      if (this.outgoingMove) {
        this.outgoingMove.timer -= dt;
        if (this.outgoingMove.timer <= 0) {
          const m = this.outgoingMove;
          this.outgoingMove = null;
          this._resolveSoloOutgoingMove(m, tuning);
        }
      }
      if (this.mode === 'level2') {
        if (this.incomingMove) {
          this.incomingMove.timer -= dt;
          if (this.incomingMove.timer <= 0) {
            const hit = this.incomingMove;
            this.incomingMove = null;
            this._resolveIncomingHitForP1(hit, tuning, false);
          }
        } else {
          this.aiNextMoveTimer -= dt;
          if (this.aiNextMoveTimer <= 0) {
            this._triggerAiMove(tuning);
            this.aiNextMoveTimer = this._rand(this.diff.aiMoveInterval[0], this.diff.aiMoveInterval[1]);
          }
        }
      }
    }

    const visc = clamp(tuning.viscosity, 0.45, 2.2);
    const p1ExhaustMult = this.playerExhaustTimer > 0 ? 0.54 : 1.0;
    const p2ExhaustMult = this.aiExhaustTimer > 0 ? 0.54 : 1.0;

    // 1. Player 1 Attack (Left - viscous)
    const atkPull = (16.5 / visc) * p1ExhaustMult;
    this.atkVel.x += ((this.atkTarget.x - this.atkPos.x) * atkPull - this.atkVel.x * 5.4) * dt;
    this.atkVel.y += ((this.atkTarget.y - this.atkPos.y) * atkPull - this.atkVel.y * 5.4) * dt;
    this.atkPos.x += this.atkVel.x * dt;
    this.atkPos.y += this.atkVel.y * dt;
    const cAtk = clampToCircle(this.atkPos.x, this.atkPos.y, 0.88);
    this.atkPos.x = cAtk.x;
    this.atkPos.y = cAtk.y;

    // 2. Player 2 / AI Defense (Left arena - tracking P1 attack!)
    const p2GlueMult = this.aiGlueTimer > 0 ? 0.30 : 1.0;
    if (this.onlineRole === 'p1') {
      const p2BoostMult = this.aiBoostTimer > 0 ? 3.3 : 1.0;
      const p2DefPull = (17.8 / visc) * p2BoostMult * p2GlueMult * p2ExhaustMult;
      const p2DefDamp = this.aiBoostTimer > 0 ? 6.4 : 5.2;
      this.aiDefVel.x += ((this.aiDefTarget.x - this.aiDefPos.x) * p2DefPull - this.aiDefVel.x * p2DefDamp) * dt;
      this.aiDefVel.y += ((this.aiDefTarget.y - this.aiDefPos.y) * p2DefPull - this.aiDefVel.y * p2DefDamp) * dt;
    } else {
      const aiDefPull = (13.8 / visc) * this.diff.aiTrackSkill * p2GlueMult;
      const wobX = Math.sin(this.time * 2.8) * 0.08;
      const wobY = Math.cos(this.time * 2.2) * 0.08;
      this.aiDefVel.x += (((this.atkPos.x + wobX) - this.aiDefPos.x) * aiDefPull - this.aiDefVel.x * 5.0) * dt;
      this.aiDefVel.y += (((this.atkPos.y + wobY) - this.aiDefPos.y) * aiDefPull - this.aiDefVel.y * 5.0) * dt;
    }
    this.aiDefPos.x += this.aiDefVel.x * dt;
    this.aiDefPos.y += this.aiDefVel.y * dt;
    const cAiDef = clampToCircle(this.aiDefPos.x, this.aiDefPos.y, 0.90);
    this.aiDefPos.x = cAiDef.x;
    this.aiDefPos.y = cAiDef.y;

    // 3. Player 2 / AI Attack (Right arena red dot!)
    if (this.onlineRole === 'p1') {
      const p2AtkPull = (16.5 / visc) * p2ExhaustMult;
      this.aiAtkVel.x += ((this.aiAtkTarget.x - this.aiAtkPos.x) * p2AtkPull - this.aiAtkVel.x * 5.4) * dt;
      this.aiAtkVel.y += ((this.aiAtkTarget.y - this.aiAtkPos.y) * p2AtkPull - this.aiAtkVel.y * 5.4) * dt;
    } else {
      this.aiWaypointTimer -= dt;
      if (this.aiWaypointTimer <= 0) {
        this.aiWaypointTimer = this._rand(0.75, 1.55) / this.diff.aiAttackSpeed;
        const a = Math.random() * Math.PI * 2;
        const r = 0.24 + Math.random() * 0.58;
        this.aiAtkTarget = { x: Math.cos(a) * r, y: Math.sin(a) * r };
      }
      const aiAtkPull = (12.8 / visc) * this.diff.aiAttackSpeed;
      this.aiAtkVel.x += ((this.aiAtkTarget.x - this.aiAtkPos.x) * aiAtkPull - this.aiAtkVel.x * 4.8) * dt;
      this.aiAtkVel.y += ((this.aiAtkTarget.y - this.aiAtkPos.y) * aiAtkPull - this.aiAtkVel.y * 4.8) * dt;
    }
    this.aiAtkPos.x += this.aiAtkVel.x * dt;
    this.aiAtkPos.y += this.aiAtkVel.y * dt;
    const cAiAtk = clampToCircle(this.aiAtkPos.x, this.aiAtkPos.y, 0.88);
    this.aiAtkPos.x = cAiAtk.x;
    this.aiAtkPos.y = cAiAtk.y;

    // 4. Player 1 Defense Blob (Right arena)
    const p1BoostMult = this.playerBoostTimer > 0 ? 3.3 : 1.0;
    const p1GlueMult = this.playerGlueTimer > 0 ? 0.30 : 1.0;
    const defPull = (17.8 / visc) * p1BoostMult * p1GlueMult * p1ExhaustMult;
    const defDamp = this.playerBoostTimer > 0 ? 6.4 : 5.2;
    this.defVel.x += ((this.defTarget.x - this.defPos.x) * defPull - this.defVel.x * defDamp) * dt;
    this.defVel.y += ((this.defTarget.y - this.defPos.y) * defPull - this.defVel.y * defDamp) * dt;
    this.defPos.x += this.defVel.x * dt;
    this.defPos.y += this.defVel.y * dt;
    const cDef = clampToCircle(this.defPos.x, this.defPos.y, 0.90);
    this.defPos.x = cDef.x;
    this.defPos.y = cDef.y;

    // 5. Stamina & Atem-Kern (symmetrical for both players in online 1v1!)
    this.inAtemKern = Math.hypot(this.atkPos.x, this.atkPos.y) < 0.33;
    const p1Effort = (Math.hypot(this.atkVel.x, this.atkVel.y) * 0.082 + Math.hypot(this.defVel.x, this.defVel.y) * 0.042) * tuning.staminaCost;
    const p1Regen = (this.inAtemKern ? 0.21 : 0.105) * (this.underdogActive ? 1.32 : 1.0);
    this.playerStamina = clamp(this.playerStamina + (p1Regen - p1Effort) * dt, 0, 1);

    if (this.playerStamina <= 0.02 && this.playerExhaustTimer <= 0) {
      this.playerExhaustTimer = 1.6;
      this._callout('ERSCHÖPFT!', 'left', '#f59e0b');
    }

    if (this.onlineRole === 'p1') {
      this.aiInAtemKern = Math.hypot(this.aiAtkPos.x, this.aiAtkPos.y) < 0.33;
      const p2Effort = (Math.hypot(this.aiAtkVel.x, this.aiAtkVel.y) * 0.082 + Math.hypot(this.aiDefVel.x, this.aiDefVel.y) * 0.042) * tuning.staminaCost;
      const p2Regen = (this.aiInAtemKern ? 0.21 : 0.105) * (this.aiUnderdogActive ? 1.32 : 1.0);
      this.aiStamina = clamp(this.aiStamina + (p2Regen - p2Effort) * dt, 0, 1);
      if (this.aiStamina <= 0.02 && this.aiExhaustTimer <= 0) {
        this.aiExhaustTimer = 1.6;
        this._emitGuestEvent({ kind: 'callout', text: 'ERSCHÖPFT!', side: 'left', color: '#f59e0b' });
      }
    } else {
      this.aiStamina = clamp(this.aiStamina + 0.125 * dt, 0, 1);
    }

    // 6. Schritt 2: Verteidigungs-Tasche ("King's Move") — ONLY active in Ebene 2 when toggled ON!
    const kmOn = this.mode === 'level2' && !!tuning.kingsMoveEnabled;
    this.kingsPocketAvailable = kmOn && this.armAngle <= -45 && this.playerExhaustTimer <= 0 && this.playerStamina > 0.06;
    const distPocketP1 = Math.hypot(this.defPos.x - KINGS_POCKET.x, this.defPos.y - KINGS_POCKET.y);
    this.kingsMoveActive = this.kingsPocketAvailable && distPocketP1 <= KINGS_POCKET.r;

    if (this.kingsMoveActive) {
      this.playerStamina = clamp(this.playerStamina - 0.21 * tuning.staminaCost * dt, 0, 1);
      if (!this._wasKingsMoveActive) {
        sound16x9.playBoost();
        this._ripple('right', KINGS_POCKET.x, KINGS_POCKET.y, '#fbbf24');
        this._callout("KING'S MOVE!", 'right', '#fbbf24');
      }
      // Golden lock sparks while anchoring in the pocket
      if (Math.random() < 0.30) {
        this.particles.push({
          side: 'right',
          x: this.defPos.x + (Math.random() - 0.5) * 0.14,
          y: this.defPos.y + (Math.random() - 0.5) * 0.14,
          vx: (Math.random() - 0.5) * 1.4,
          vy: -0.8 - Math.random() * 1.0,
          color: '#fbbf24',
          size: 2.4,
          life: 0.32,
          maxLife: 0.32
        });
      }
    }
    this._wasKingsMoveActive = this.kingsMoveActive;

    // Online P2 symmetrical King's Move pocket check
    this.aiKingsMoveActive = false;
    if (this.onlineRole === 'p1' && kmOn && this.armAngle >= 45 && this.aiExhaustTimer <= 0 && this.aiStamina > 0.06) {
      const distPocketP2 = Math.hypot(this.aiDefPos.x - KINGS_POCKET.x, this.aiDefPos.y - KINGS_POCKET.y);
      if (distPocketP2 <= KINGS_POCKET.r) {
        this.aiKingsMoveActive = true;
        this.aiStamina = clamp(this.aiStamina - 0.21 * tuning.staminaCost * dt, 0, 1);
      }
    }

    // 7. Tracking Difference -> Arm Angle + Haptics!
    const dxErr = this.aiAtkPos.x - this.defPos.x;
    const dyErr = this.aiAtkPos.y - this.defPos.y;
    const myErr = Math.hypot(dxErr, dyErr);
    const aiErr = Math.hypot(this.aiDefPos.x - this.atkPos.x, this.aiDefPos.y - this.atkPos.y);

    this.myTrackErr = myErr;
    this.myTrackQuality = clamp(1 - myErr / 0.85, 0, 1);
    this.aiTrackErr = aiErr;
    this.aiTrackQuality = clamp(1 - aiErr / 0.85, 0, 1);

    this.dangerAngle = Math.atan2(dyErr, dxErr);
    this.dangerIntensity = this.kingsMoveActive ? 0.25 : clamp((myErr - 0.30) / 0.50, 0, 1);

    sound16x9.updateDistanceTension(this.kingsMoveActive ? 0.36 : myErr, nowMs);

    const myPenalty = myErr * myErr * 1.38 + myErr * 0.55;
    const aiPenalty = aiErr * aiErr * 1.38 + aiErr * 0.55;
    let netPush = (aiPenalty - myPenalty) * 34 * tuning.armSpeed;

    // Apply King's Move bone-lock emergency brake (72% reduction of incoming negative push!)
    if (this.kingsMoveActive && netPush < 0) {
      netPush *= 0.28;
    }
    if (this.aiKingsMoveActive && netPush > 0) {
      netPush *= 0.28;
    }

    this.armVel += (netPush - this.armVel * 3.8) * dt;
    this.armAngle = clamp(this.armAngle + this.armVel * dt, -90, 90);

    if (Math.abs(this.armAngle) > 52 && Math.random() < 0.22) {
      this.particles.push({
        side: 'center',
        x: (Math.random() - 0.5) * 0.3,
        y: (Math.random() - 0.5) * 0.3,
        vx: (Math.random() - 0.5) * 1.6,
        vy: -0.9 - Math.random() * 1.2,
        color: this.armAngle > 0 ? '#bae6fd' : '#fecaca',
        size: 2.2,
        life: 0.36,
        maxLife: 0.36
      });
    }

    if (this.armAngle >= 89.5) {
      this.armAngle = 90;
      this.finished = true;
      this.winner = 'player';
      this.speedlinesTimer = 0.45;
      this.speedlinesColor = '#22c55e';
      this.bwFlashTimer = 0.18;
      this.shake = 16;
      sound16x9.playWin();
      this._burst('center', 0, 0, '#22c55e', 30);
    } else if (this.armAngle <= -89.5) {
      this.armAngle = -90;
      this.finished = true;
      this.winner = 'ai';
      this.speedlinesTimer = 0.45;
      this.speedlinesColor = '#ef4444';
      this.bwFlashTimer = 0.18;
      this.shake = 16;
      sound16x9.playLose();
      this._burst('center', 0, 0, '#ef4444', 30);
    }

    this._updateEffects(dt);
  }

  _updateEffects(dt) {
    this.shake = Math.max(0, this.shake - dt * 30);
    this.speedlinesTimer = Math.max(0, this.speedlinesTimer - dt);
    this.bwFlashTimer = Math.max(0, this.bwFlashTimer - dt);
    this.handImpactTimer = Math.max(0, this.handImpactTimer - dt);
    if (this.handImpactTimer <= 0) this.handImpactType = null;

    for (let i = this.particles.length - 1; i >= 0; i--) {
      const p = this.particles[i];
      p.life -= dt;
      p.x += p.vx * dt;
      p.y += p.vy * dt;
      p.vx *= 0.93;
      p.vy *= 0.93;
      if (p.life <= 0) this.particles.splice(i, 1);
    }
    for (let i = this.ripples.length - 1; i >= 0; i--) {
      const r = this.ripples[i];
      r.life -= dt;
      r.radius += dt * 1.9;
      if (r.life <= 0) this.ripples.splice(i, 1);
    }
    for (let i = this.callouts.length - 1; i >= 0; i--) {
      const c = this.callouts[i];
      c.life -= dt;
      c.yOffset -= dt * 28;
      if (c.life <= 0) this.callouts.splice(i, 1);
    }
  }

  _burst(side, x, y, color, count = 16) {
    for (let i = 0; i < count; i++) {
      const a = Math.random() * Math.PI * 2;
      const sp = 0.65 + Math.random() * 2.1;
      this.particles.push({
        side,
        x,
        y,
        vx: Math.cos(a) * sp,
        vy: Math.sin(a) * sp,
        color,
        size: 2.2 + Math.random() * 3.4,
        life: 0.42 + Math.random() * 0.35,
        maxLife: 0.77
      });
    }
  }

  _ripple(side, x, y, color) {
    this.ripples.push({ side, x, y, color, radius: 0.14, life: 0.52, maxLife: 0.52 });
  }

  _callout(text, side, color) {
    this.callouts.push({ text, side, color, yOffset: 0, life: 1.05, maxLife: 1.05 });
  }
}
