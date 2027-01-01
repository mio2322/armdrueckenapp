import { sound16x9 } from './sound16x9.js';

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
  viscosity: 1.0,       // 0.5 .. 2.0
  counterWindow: 0.85,  // 0.45 .. 1.40 s (spec default: 0.85s for 3-of-3 choice)
  armSpeed: 1.0,        // 0.6 .. 1.8
  staminaCost: 1.0,     // 0.5 .. 1.8
  padMode: 'absolute',  // 'absolute' (1:1 Spiegelpad) | 'relative' (Touchpad)
  dangerRimGlow: true   // directional red panic rim glow on right view circle
};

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
    this.reset('level2', 'normal');
  }

  reset(modeId = this.mode, difficultyId = this.difficultyId) {
    this.mode = MODES_16X9[modeId] ? modeId : 'level2';
    this.difficultyId = DIFFICULTIES_16X9[difficultyId] ? difficultyId : 'normal';
    this.diff = DIFFICULTIES_16X9[this.difficultyId];

    this.time = 0;
    this.finished = false;
    this.winner = null; // 'player' | 'ai'

    // -90 (AI win / left) .. 0 .. +90 (Player win / right)
    this.armAngle = 0;
    this.armVel = 0;

    // Stamina 0..1
    this.playerStamina = 1.0;
    this.aiStamina = 1.0;

    // Left arena: Player attack (cyan) vs AI defender (reddish glass)
    this.atkTarget = { x: 0, y: 0 };
    this.atkPos = { x: 0, y: 0 };
    this.atkVel = { x: 0, y: 0 };

    this.aiDefPos = { x: 0, y: 0 };
    this.aiDefVel = { x: 0, y: 0 };

    // Right arena: AI red attack dot vs Player liquid-glass defense blob
    this.aiAtkTarget = { x: 0, y: 0 };
    this.aiAtkPos = { x: 0, y: 0 };
    this.aiAtkVel = { x: 0, y: 0 };
    this.aiWaypointTimer = 0.8;

    this.defTarget = { x: 0, y: 0 };
    this.defPos = { x: 0, y: 0 };
    this.defVel = { x: 0, y: 0 };

    // Status effects
    this.playerBoostTimer = 0;
    this.boostCooldown = 0;
    this.playerGlueTimer = 0;
    this.aiGlueTimer = 0;
    this.playerExhaustTimer = 0;
    this.playerMoveCooldown = 0;
    this.wrongCounterLockTimer = 0;

    // Moves & QTE
    this.outgoingMove = null; // { type, timer, duration }
    this.incomingMove = null; // { type, timer, duration }
    this.aiNextMoveTimer = this._rand(this.diff.aiMoveInterval[0], this.diff.aiMoveInterval[1]);

    // Manga Impact Juice
    this.hitstop = 0;
    this.speedlinesTimer = 0;
    this.speedlinesColor = '#ffffff';
    this.bwFlashTimer = 0;
    this.shake = 0;
    this.handImpactType = null; // 'toproll' | 'hook' | 'hit' | 'counter' | null
    this.handImpactTimer = 0;

    this.particles = [];
    this.ripples = [];
    this.callouts = [];

    // Live tracking & panic metrics
    this.myTrackErr = 0;
    this.myTrackQuality = 1; // 0 (far) .. 1 (spot on)
    this.aiTrackQuality = 1;
    this.dangerAngle = 0; // direction from defense blob to red dot
    this.dangerIntensity = 0; // 0 .. 1
    this.inAtemKern = true;
    this.underdogActive = false;

    this.stats = {
      countersLanded: 0,
      wrongCounters: 0,
      movesLanded: 0,
      boostsUsed: 0
    };
  }

  _rand(min, max) {
    return min + Math.random() * (max - min);
  }

  setInput({ leftTarget, rightTarget, rightFlickSpeed = 0 }, tuning) {
    if (leftTarget) {
      this.atkTarget = clampToCircle(leftTarget.x, leftTarget.y, 0.86);
    }
    if (rightTarget) {
      this.defTarget = clampToCircle(rightTarget.x, rightTarget.y, 0.86);
    }

    // Aufhol-Boost (Slip): fast flick on right circle when trailing & NO active counter window
    if (rightFlickSpeed > 3.9 && !this.incomingMove && !this.finished && tuning) {
      const lag = Math.hypot(this.defTarget.x - this.defPos.x, this.defTarget.y - this.defPos.y);
      const err = Math.hypot(this.aiAtkPos.x - this.defPos.x, this.aiAtkPos.y - this.defPos.y);
      if ((lag > 0.22 || err > 0.30) && this.boostCooldown <= 0) {
        this.triggerBoost(tuning);
      }
    }
  }

  // Trigger one of the 3 player attacks (Ebene 2 only): 'toproll' | 'hook' | 'hit'
  triggerPlayerAttack(moveId, tuning) {
    if (this.finished || this.mode !== 'level2') return false;
    const def = MOVES_16X9[moveId];
    if (!def) return false;
    if (this.playerMoveCooldown > 0 || this.outgoingMove) return false;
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
    this.outgoingMove = { type: moveId, timer: def.telegraph, duration: def.telegraph };
    sound16x9.playMoveLaunch();
    this._ripple('left', this.atkPos.x, this.atkPos.y, def.color);
    return true;
  }

  // Trigger one of the 3 counter buttons on the right arc: 'toproll' | 'hook' | 'hit'
  triggerCounter(counterMoveId, tuning) {
    if (this.finished || this.mode !== 'level2') return false;

    // Case 1: Active enemy move incoming!
    if (this.incomingMove) {
      if (this.incomingMove.type === counterMoveId) {
        // CORRECT COUNTER!
        const def = MOVES_16X9[counterMoveId];
        this.incomingMove = null;
        this.stats.countersLanded += 1;
        this.aiStamina = Math.max(0, this.aiStamina - 0.26);

        // Soft-Scaling (Griff-Kopplung): 60% when far behind .. 100% when close
        const gripScale = 0.60 + 0.40 * this.myTrackQuality;
        const pushGain = 17 * gripScale * tuning.armSpeed;
        this.armAngle = clamp(this.armAngle + pushGain, -90, 90);
        this.armVel += 22 * gripScale;

        // Manga Impact Juice!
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
        return 'success';
      } else {
        // WRONG COUNTER (Anti-Spam Penalty!): Immediate full hit!
        const hitMove = this.incomingMove;
        this.incomingMove = null;
        this.stats.wrongCounters += 1;
        this._callout('FALSCHER KONTER!', 'right', '#ef4444');
        this._resolveIncomingHit(hitMove, tuning, true);
        return 'wrong';
      }
    }

    // Case 2: Pressed when no move is incoming (small stamina penalty to discourage mashing)
    if (this.wrongCounterLockTimer <= 0) {
      this.wrongCounterLockTimer = 0.45;
      this.playerStamina = Math.max(0, this.playerStamina - 0.05 * tuning.staminaCost);
      this._callout('KEIN MOVE!', 'right', '#94a3b8');
    }
    return false;
  }

  // Aufhol-Boost (Slip): flick or double-tap in right circle (or Space) when no counter active
  triggerBoost(tuning) {
    if (this.finished || this.incomingMove) return false;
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

  _resolveOutgoingMove(move, tuning) {
    const def = MOVES_16X9[move.type];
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

    this.stats.movesLanded += 1;
    this.handImpactType = move.type;
    this.handImpactTimer = 0.48;

    if (move.type === 'toproll') {
      // Wegstoß (Toproll): blasts opponent defender far away + small +6° arm bonus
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
    } else if (move.type === 'hook') {
      // Klebrig (Hook): opponent 0.30x sticky for 2.8s, NO direct arm jump
      this.aiGlueTimer = 2.8;
      this.shake = 6;
      sound16x9.playGlue();
      this._ripple('left', this.aiDefPos.x, this.aiDefPos.y, def.color);
      this._burst('left', this.aiDefPos.x, this.aiDefPos.y, def.color, 14);
      this._callout('KLEBRIG (2.8s)!', 'left', def.color);
    } else if (move.type === 'hit') {
      // Arm-Ruck (The Hit): strong +18° direct arm jump!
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
    }
  }

  _triggerAiMove(tuning) {
    if (this.mode !== 'level2' || this.incomingMove || this.aiStamina < 0.25) return;
    const pool = ['toproll', 'hook', 'hit'];
    const chosenId = pool[Math.floor(Math.random() * pool.length)];
    const def = MOVES_16X9[chosenId];

    this.aiStamina = Math.max(0, this.aiStamina - def.cost);
    const grace = this.underdogActive ? 0.10 : 0;
    const dur = clamp(tuning.counterWindow + grace, 0.45, 1.45);
    this.incomingMove = {
      type: chosenId,
      timer: dur,
      duration: dur
    };
    sound16x9.playWarning();
  }

  _resolveIncomingHit(hit, tuning, fromWrongCounter = false) {
    const def = MOVES_16X9[hit.type];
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
    } else if (hit.type === 'hook') {
      this.playerGlueTimer = 2.8;
      this._ripple('right', this.defPos.x, this.defPos.y, def.color);
      this._burst('right', this.defPos.x, this.defPos.y, def.color, 14);
      if (!fromWrongCounter) this._callout('KLEBRIG!', 'right', def.color);
    } else {
      this.armAngle = clamp(this.armAngle - 18 * tuning.armSpeed, -90, 90);
      this.armVel -= 18;
      this._burst('right', this.aiAtkPos.x, this.aiAtkPos.y, '#ef4444', 20);
      this._burst('center', 0, 0, '#ef4444', 18);
      if (!fromWrongCounter) this._callout('THE HIT! -18°', 'right', '#ef4444');
    }
  }

  step(dt, tuning, nowMs) {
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

    // Cooldowns & timers
    if (this.playerBoostTimer > 0) this.playerBoostTimer = Math.max(0, this.playerBoostTimer - dt);
    if (this.boostCooldown > 0) this.boostCooldown = Math.max(0, this.boostCooldown - dt);
    if (this.playerGlueTimer > 0) this.playerGlueTimer = Math.max(0, this.playerGlueTimer - dt);
    if (this.aiGlueTimer > 0) this.aiGlueTimer = Math.max(0, this.aiGlueTimer - dt);
    if (this.playerMoveCooldown > 0) this.playerMoveCooldown = Math.max(0, this.playerMoveCooldown - dt);
    if (this.playerExhaustTimer > 0) this.playerExhaustTimer = Math.max(0, this.playerExhaustTimer - dt);
    if (this.wrongCounterLockTimer > 0) this.wrongCounterLockTimer = Math.max(0, this.wrongCounterLockTimer - dt);

    // Outgoing player move (Ebene 2)
    if (this.outgoingMove) {
      this.outgoingMove.timer -= dt;
      if (this.outgoingMove.timer <= 0) {
        const m = this.outgoingMove;
        this.outgoingMove = null;
        this._resolveOutgoingMove(m, tuning);
      }
    }

    // Incoming AI QTE move (Ebene 2 only)
    if (this.mode === 'level2') {
      if (this.incomingMove) {
        this.incomingMove.timer -= dt;
        if (this.incomingMove.timer <= 0) {
          const hit = this.incomingMove;
          this.incomingMove = null;
          this._resolveIncomingHit(hit, tuning, false);
        }
      } else {
        this.aiNextMoveTimer -= dt;
        if (this.aiNextMoveTimer <= 0) {
          this._triggerAiMove(tuning);
          this.aiNextMoveTimer = this._rand(this.diff.aiMoveInterval[0], this.diff.aiMoveInterval[1]);
        }
      }
    }

    const visc = clamp(tuning.viscosity, 0.45, 2.2);
    const exhaustMult = this.playerExhaustTimer > 0 ? 0.54 : 1.0;

    // 1. Player Attack (Left - viscous)
    const atkPull = (16.5 / visc) * exhaustMult;
    this.atkVel.x += ((this.atkTarget.x - this.atkPos.x) * atkPull - this.atkVel.x * 5.4) * dt;
    this.atkVel.y += ((this.atkTarget.y - this.atkPos.y) * atkPull - this.atkVel.y * 5.4) * dt;
    this.atkPos.x += this.atkVel.x * dt;
    this.atkPos.y += this.atkVel.y * dt;
    const cAtk = clampToCircle(this.atkPos.x, this.atkPos.y, 0.88);
    this.atkPos.x = cAtk.x;
    this.atkPos.y = cAtk.y;

    // 2. AI Defense (Left - viscous, 0.30x under Hook/Glue!)
    const aiDefMult = this.aiGlueTimer > 0 ? 0.30 : 1.0;
    const aiDefPull = (13.8 / visc) * this.diff.aiTrackSkill * aiDefMult;
    const wobX = Math.sin(this.time * 2.8) * 0.08;
    const wobY = Math.cos(this.time * 2.2) * 0.08;
    this.aiDefVel.x += (((this.atkPos.x + wobX) - this.aiDefPos.x) * aiDefPull - this.aiDefVel.x * 5.0) * dt;
    this.aiDefVel.y += (((this.atkPos.y + wobY) - this.aiDefPos.y) * aiDefPull - this.aiDefVel.y * 5.0) * dt;
    this.aiDefPos.x += this.aiDefVel.x * dt;
    this.aiDefPos.y += this.aiDefVel.y * dt;
    const cAiDef = clampToCircle(this.aiDefPos.x, this.aiDefPos.y, 0.90);
    this.aiDefPos.x = cAiDef.x;
    this.aiDefPos.y = cAiDef.y;

    // 3. AI Attack Dot (Right - smooth feints + stops)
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
    this.aiAtkPos.x += this.aiAtkVel.x * dt;
    this.aiAtkPos.y += this.aiAtkVel.y * dt;
    const cAiAtk = clampToCircle(this.aiAtkPos.x, this.aiAtkPos.y, 0.85);
    this.aiAtkPos.x = cAiAtk.x;
    this.aiAtkPos.y = cAiAtk.y;

    // 4. Player Defense Blob (Right - viscous, Boost = 3.3x, Hook/Glue = 0.30x)
    const boostMult = this.playerBoostTimer > 0 ? 3.3 : 1.0;
    const glueMult = this.playerGlueTimer > 0 ? 0.30 : 1.0;
    const defPull = (17.8 / visc) * boostMult * glueMult * exhaustMult;
    const defDamp = this.playerBoostTimer > 0 ? 6.4 : 5.2;
    this.defVel.x += ((this.defTarget.x - this.defPos.x) * defPull - this.defVel.x * defDamp) * dt;
    this.defVel.y += ((this.defTarget.y - this.defPos.y) * defPull - this.defVel.y * defDamp) * dt;
    this.defPos.x += this.defVel.x * dt;
    this.defPos.y += this.defVel.y * dt;
    const cDef = clampToCircle(this.defPos.x, this.defPos.y, 0.90);
    this.defPos.x = cDef.x;
    this.defPos.y = cDef.y;

    // 5. Stamina & Center Atem-Kern
    const atkCenterDist = Math.hypot(this.atkPos.x, this.atkPos.y);
    this.inAtemKern = atkCenterDist < 0.33;
    const effort = (Math.hypot(this.atkVel.x, this.atkVel.y) * 0.082 + Math.hypot(this.defVel.x, this.defVel.y) * 0.042) * tuning.staminaCost;
    const regen = (this.inAtemKern ? 0.21 : 0.105) * (this.underdogActive ? 1.32 : 1.0);
    this.playerStamina = clamp(this.playerStamina + (regen - effort) * dt, 0, 1);
    this.aiStamina = clamp(this.aiStamina + 0.125 * dt, 0, 1);

    if (this.playerStamina <= 0.02 && this.playerExhaustTimer <= 0) {
      this.playerExhaustTimer = 1.6;
      this._callout('ERSCHÖPFT!', 'left', '#f59e0b');
    }

    // 6. Tracking Difference -> Arm Angle + Directional Danger & Haptic Tension!
    const dxErr = this.aiAtkPos.x - this.defPos.x;
    const dyErr = this.aiAtkPos.y - this.defPos.y;
    const myErr = Math.hypot(dxErr, dyErr);
    const aiErr = Math.hypot(this.aiDefPos.x - this.atkPos.x, this.aiDefPos.y - this.atkPos.y);

    this.myTrackErr = myErr;
    this.myTrackQuality = clamp(1 - myErr / 0.85, 0, 1);
    this.aiTrackQuality = clamp(1 - aiErr / 0.85, 0, 1);

    this.dangerAngle = Math.atan2(dyErr, dxErr);
    this.dangerIntensity = clamp((myErr - 0.30) / 0.50, 0, 1);

    // Android Chrome throttled distance-tension haptics!
    sound16x9.updateDistanceTension(myErr, nowMs);

    // Tug-of-war (exponential penalty for larger gap, no double reward for perfect tracking)
    const myPenalty = myErr * myErr * 1.38 + myErr * 0.55;
    const aiPenalty = aiErr * aiErr * 1.38 + aiErr * 0.55;
    const netPush = (aiPenalty - myPenalty) * 34 * tuning.armSpeed;

    this.armVel += (netPush - this.armVel * 3.8) * dt;
    this.armAngle = clamp(this.armAngle + this.armVel * dt, -90, 90);

    // Occasional sweat/spark particles when under extreme strain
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

    // Win / Loss Check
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
