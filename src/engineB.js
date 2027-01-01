import { clamp, clampToCircle, DIFFICULTIES } from './config.js';
import { sound } from './sound.js';

// Version B: Antigravity's Pure Flow (Zero-Button Arm Wrestling)
// Design Philosophy:
// - ZERO buttons during the match: both thumbs stay glued to the glass 100% of the time.
// - Left Well (Offense): Calm center "Atem-Kern" regenerates stamina; fast flick to the rim fires a Pressure Surge!
// - Right Well (Defense): Viscous Liquid-Glass ring tracks the red enemy dot.
//   - Staying tightly locked charges "Grip Heat" (amber glow) -> steadily overpowers the opponent.
//   - Quick flick while trailing triggers automatic elastic Rubberband-Dash (uses stamina).
//   - When opponent charges a Surge (closing pulse ring), staying locked or tapping/flicking in the flash window = PERFECT PARRY (hitstop + spark explosion + arm slam)!
export class EngineB {
  constructor() {
    this.version = 'B';
    this.reset('normal');
  }

  reset(difficultyId = 'normal') {
    this.diff = DIFFICULTIES[difficultyId] || DIFFICULTIES.normal;
    this.time = 0;
    this.finished = false;
    this.winner = null;

    this.armAngle = 0;
    this.armVel = 0;

    this.playerStamina = 1.0;
    this.aiStamina = 1.0;

    // Left well
    this.atkTarget = { x: 0, y: 0 };
    this.prevAtkTarget = { x: 0, y: 0 };
    this.atkPos = { x: 0, y: 0 };
    this.atkVel = { x: 0, y: 0 };

    this.aiDefPos = { x: 0, y: 0 };
    this.aiDefVel = { x: 0, y: 0 };

    // Right well
    this.aiAtkTarget = { x: 0, y: 0 };
    this.aiAtkPos = { x: 0, y: 0 };
    this.aiAtkVel = { x: 0, y: 0 };
    this.aiWaypointTimer = 0.7;

    this.defTarget = { x: 0, y: 0 };
    this.prevDefTarget = { x: 0, y: 0 };
    this.defPos = { x: 0, y: 0 };
    this.defVel = { x: 0, y: 0 };

    // Version B signature mechanics
    this.gripHeat = 0; // 0..1 builds while locked tightly onto red dot
    this.playerBoostTimer = 0;
    this.playerGlueTimer = 0;
    this.aiGlueTimer = 0;
    this.playerExhaustTimer = 0;

    this.surgeCooldown = 0;
    this.dashCooldown = 0;
    this.aiNextMoveTimer = this._randRange(this.diff.aiMoveInterval[0], this.diff.aiMoveInterval[1]);
    this.incomingMove = null;
    this.outgoingMove = null;

    // Juice
    this.hitstop = 0;
    this.shake = 0;
    this.flashRight = 0;
    this.flashLeft = 0;
    this.particles = [];
    this.ripples = [];
    this.callouts = [];

    this.myTrackQuality = 1;
    this.aiTrackQuality = 1;
    this.inSweetSpot = true;
    this.underdogActive = false;

    this.stats = {
      countersLanded: 0,
      movesLanded: 0,
      boostsUsed: 0
    };
  }

  _randRange(min, max) {
    return min + Math.random() * (max - min);
  }

  setInput({ leftTarget, rightTarget, leftFlickSpeed = 0, rightFlickSpeed = 0 }, tuning) {
    if (leftTarget) {
      this.atkTarget = clampToCircle(leftTarget.x, leftTarget.y, 0.88);
    }
    if (rightTarget) {
      this.defTarget = clampToCircle(rightTarget.x, rightTarget.y, 0.88);
    }

    // Gesture 1: Left fast flick toward outer rim -> Pressure Surge!
    if (leftFlickSpeed > 4.2 && this.surgeCooldown <= 0 && !this.finished && tuning) {
      this.triggerSurge(tuning);
    }

    // Gesture 2: Right sharp flick -> Parry if QTE active, else Elastic Catch-up Dash if trailing!
    if (rightFlickSpeed > 4.0 && !this.finished && tuning) {
      if (this.incomingMove) {
        this.triggerDefenseAction(tuning, true);
      } else {
        const lag = Math.hypot(this.defTarget.x - this.defPos.x, this.defTarget.y - this.defPos.y);
        if (lag > 0.24 && this.dashCooldown <= 0) {
          this.triggerDefenseAction(tuning, false);
        }
      }
    }
  }

  // Triggered by Left Flick (mobile) or Q/Shift/1 (desktop)
  triggerSurge(tuning) {
    if (this.finished || this.surgeCooldown > 0 || this.outgoingMove || this.playerExhaustTimer > 0) return false;
    const cost = 0.28 * tuning.staminaCost;
    if (this.playerStamina < cost) {
      this._callout('ATMEN (MITTE)!', 'left', '#f59e0b');
      return false;
    }

    this.playerStamina = Math.max(0, this.playerStamina - cost);
    this.surgeCooldown = 1.1;
    this.outgoingMove = { type: 'surge', timer: 0.36, duration: 0.36 };
    sound.playMoveLaunch();
    this._ripple('left', this.atkPos.x, this.atkPos.y, '#38bdf8');
    this._callout('⚡ DRUCK-STOSS!', 'left', '#38bdf8');
    return true;
  }

  // Compatible hook for desktop Space / right tap
  triggerPlayerMove(_type, tuning) {
    return this.triggerSurge(tuning);
  }

  triggerDefenseAction(tuning, onlyIfCounter = false) {
    if (this.finished) return false;

    // 1. PERFECT PARRY during incoming enemy surge!
    if (this.incomingMove) {
      const frac = this.incomingMove.timer / this.incomingMove.duration;
      const isPerfect = frac < 0.65; // crisp timing reward
      this.incomingMove = null;
      this.stats.countersLanded += 1;
      this.aiStamina = Math.max(0, this.aiStamina - 0.26);
      this.gripHeat = clamp(this.gripHeat + 0.45, 0, 1);

      const gain = (isPerfect ? 23 : 16) * tuning.armSpeed;
      this.armAngle = clamp(this.armAngle + gain, -90, 90);
      this.armVel += isPerfect ? 28 : 18;
      this.hitstop = isPerfect ? 0.085 : 0.055;
      this.shake = isPerfect ? 14 : 9;
      this.flashRight = 0.45;

      sound.playCounter();
      this._burst('right', this.defPos.x, this.defPos.y, '#fbbf24', isPerfect ? 24 : 14);
      this._ripple('right', this.defPos.x, this.defPos.y, '#fbbf24');
      this._callout(isPerfect ? '🔥 PERFECT PARRY!' : '🛡️ PARRY!', 'right', '#fbbf24');
      return true;
    }

    if (onlyIfCounter) return false;

    // 2. Elastic Rubberband Dash (catch-up!)
    if (this.dashCooldown > 0 || this.playerExhaustTimer > 0) return false;
    const cost = 0.22 * tuning.staminaCost;
    if (this.playerStamina < cost) return false;

    this.playerStamina = Math.max(0, this.playerStamina - cost);
    this.playerBoostTimer = 0.38;
    this.dashCooldown = 0.75;
    this.stats.boostsUsed += 1;
    sound.playBoost();
    this._ripple('right', this.defPos.x, this.defPos.y, '#fbbf24');
    this._callout('⚡ SNAP-DASH!', 'right', '#fbbf24');
    return true;
  }

  _resolveOutgoingSurge(tuning) {
    const aiParried = this.aiStamina > 0.16 && Math.random() < this.diff.aiCounterChance;
    if (aiParried) {
      this.armAngle = clamp(this.armAngle - 13 * tuning.armSpeed, -90, 90);
      this.shake = 10;
      this.flashLeft = 0.38;
      sound.playHit();
      this._burst('left', this.aiDefPos.x, this.aiDefPos.y, '#ef4444', 16);
      this._callout('GEPARIERT!', 'left', '#ef4444');
      return;
    }

    this.stats.movesLanded += 1;
    // Knock AI off-balance + yank arm!
    const dirX = this.atkPos.x >= 0 ? -1 : 1;
    const dirY = this.atkPos.y >= 0 ? -1 : 1;
    this.aiDefVel.x += dirX * 5.0;
    this.aiDefVel.y += dirY * 4.5;
    this.armAngle = clamp(this.armAngle + (15 + this.gripHeat * 8) * tuning.armSpeed, -90, 90);
    this.armVel += 18;
    this.hitstop = 0.065;
    this.shake = 11;
    sound.playCounter();
    this._burst('left', this.aiDefPos.x, this.aiDefPos.y, '#38bdf8', 20);
    this._callout('💥 VOLLTREFFER!', 'left', '#38bdf8');
  }

  _triggerAiSurge(tuning) {
    if (this.incomingMove || this.aiStamina < 0.25) return;
    this.aiStamina = Math.max(0, this.aiStamina - 0.26);
    const grace = this.underdogActive ? 0.14 : 0;
    const dur = clamp(tuning.counterWindow + grace, 0.38, 1.35);
    this.incomingMove = {
      type: 'surge',
      label: '⚡ GEGNER-STOSS! (TIPPEN / RUCKEN)',
      timer: dur,
      duration: dur
    };
    sound.playWarning();
  }

  _resolveIncomingSurge(tuning) {
    // Auto-Parry forgiveness in Version B: if player is dead-center locked onto the red dot at impact!
    const dist = Math.hypot(this.defPos.x - this.aiAtkPos.x, this.defPos.y - this.aiAtkPos.y);
    if (dist < 0.13) {
      this.stats.countersLanded += 1;
      this.armAngle = clamp(this.armAngle + 15 * tuning.armSpeed, -90, 90);
      this.hitstop = 0.06;
      this.shake = 10;
      sound.playCounter();
      this._burst('right', this.defPos.x, this.defPos.y, '#22c55e', 18);
      this._callout('🛡️ LOCK-PARRY!', 'right', '#22c55e');
      return;
    }

    // Missed parry -> heavy shove!
    this.gripHeat = 0;
    this.shake = 13;
    this.flashRight = 0.55;
    const dirX = this.aiAtkPos.x >= 0 ? -1 : 1;
    const dirY = this.aiAtkPos.y >= 0 ? -1 : 1;
    this.defVel.x += dirX * 5.2;
    this.defVel.y += dirY * 4.6;
    this.armAngle = clamp(this.armAngle - 18 * tuning.armSpeed, -90, 90);
    this.armVel -= 16;
    sound.playHit();
    this._burst('right', this.defPos.x, this.defPos.y, '#ef4444', 18);
    this._callout('💥 DURCHBROCHEN!', 'right', '#ef4444');
  }

  step(dt, tuning) {
    if (this.finished) {
      this._updateEffects(dt);
      return;
    }

    if (this.hitstop > 0) {
      this.hitstop = Math.max(0, this.hitstop - dt);
      this._updateEffects(dt * 0.25);
      return;
    }

    this.time += dt;
    this.underdogActive = this.armAngle <= -52;

    if (this.playerBoostTimer > 0) this.playerBoostTimer = Math.max(0, this.playerBoostTimer - dt);
    if (this.surgeCooldown > 0) this.surgeCooldown = Math.max(0, this.surgeCooldown - dt);
    if (this.dashCooldown > 0) this.dashCooldown = Math.max(0, this.dashCooldown - dt);
    if (this.playerExhaustTimer > 0) this.playerExhaustTimer = Math.max(0, this.playerExhaustTimer - dt);

    // Outgoing surge
    if (this.outgoingMove) {
      this.outgoingMove.timer -= dt;
      if (this.outgoingMove.timer <= 0) {
        this.outgoingMove = null;
        this._resolveOutgoingSurge(tuning);
      }
    }

    // Incoming AI surge
    if (this.incomingMove) {
      this.incomingMove.timer -= dt;
      if (this.incomingMove.timer <= 0) {
        this.incomingMove = null;
        this._resolveIncomingSurge(tuning);
      }
    } else {
      this.aiNextMoveTimer -= dt;
      if (this.aiNextMoveTimer <= 0) {
        this._triggerAiSurge(tuning);
        this.aiNextMoveTimer = this._randRange(this.diff.aiMoveInterval[0], this.diff.aiMoveInterval[1]);
      }
    }

    const visc = clamp(tuning.viscosity, 0.45, 2.2);
    const exhaustMult = this.playerExhaustTimer > 0 ? 0.55 : 1.0;

    // 1. Left Attack Physics (slightly silkier flow feel)
    const atkPull = (18 / visc) * exhaustMult;
    this.atkVel.x += ((this.atkTarget.x - this.atkPos.x) * atkPull - this.atkVel.x * 5.6) * dt;
    this.atkVel.y += ((this.atkTarget.y - this.atkPos.y) * atkPull - this.atkVel.y * 5.6) * dt;
    this.atkPos.x += this.atkVel.x * dt;
    this.atkPos.y += this.atkVel.y * dt;
    const cAtk = clampToCircle(this.atkPos.x, this.atkPos.y, 0.88);
    this.atkPos.x = cAtk.x;
    this.atkPos.y = cAtk.y;

    // 2. AI Defense tracking
    const aiDefPull = (14 / visc) * this.diff.aiTrackSkill;
    const wobbleX = Math.sin(this.time * 3.1) * 0.085;
    const wobbleY = Math.cos(this.time * 2.4) * 0.085;
    this.aiDefVel.x += (((this.atkPos.x + wobbleX) - this.aiDefPos.x) * aiDefPull - this.aiDefVel.x * 5.0) * dt;
    this.aiDefVel.y += (((this.atkPos.y + wobbleY) - this.aiDefPos.y) * aiDefPull - this.aiDefVel.y * 5.0) * dt;
    this.aiDefPos.x += this.aiDefVel.x * dt;
    this.aiDefPos.y += this.aiDefVel.y * dt;
    const cAiDef = clampToCircle(this.aiDefPos.x, this.aiDefPos.y, 0.90);
    this.aiDefPos.x = cAiDef.x;
    this.aiDefPos.y = cAiDef.y;

    // 3. AI Attack Movement (smooth organic curves + sudden feint stops)
    this.aiWaypointTimer -= dt;
    if (this.aiWaypointTimer <= 0) {
      this.aiWaypointTimer = this._randRange(0.7, 1.45) / this.diff.aiAttackSpeed;
      const a = Math.random() * Math.PI * 2;
      const r = 0.28 + Math.random() * 0.56;
      this.aiAtkTarget = { x: Math.cos(a) * r, y: Math.sin(a) * r };
    }
    const aiAtkPull = (13.2 / visc) * this.diff.aiAttackSpeed;
    this.aiAtkVel.x += ((this.aiAtkTarget.x - this.aiAtkPos.x) * aiAtkPull - this.aiAtkVel.x * 4.8) * dt;
    this.aiAtkVel.y += ((this.aiAtkTarget.y - this.aiAtkPos.y) * aiAtkPull - this.aiAtkVel.y * 4.8) * dt;
    this.aiAtkPos.x += this.aiAtkVel.x * dt;
    this.aiAtkPos.y += this.aiAtkVel.y * dt;
    const cAiAtk = clampToCircle(this.aiAtkPos.x, this.aiAtkPos.y, 0.85);
    this.aiAtkPos.x = cAiAtk.x;
    this.aiAtkPos.y = cAiAtk.y;

    // 4. Player Defense Physics (viscous + elastic Snap-Dash)
    const boostMult = this.playerBoostTimer > 0 ? 3.5 : 1.0;
    const defPull = (18.5 / visc) * boostMult * exhaustMult;
    const defDamp = this.playerBoostTimer > 0 ? 6.6 : 5.4;
    this.defVel.x += ((this.defTarget.x - this.defPos.x) * defPull - this.defVel.x * defDamp) * dt;
    this.defVel.y += ((this.defTarget.y - this.defPos.y) * defPull - this.defVel.y * defDamp) * dt;
    this.defPos.x += this.defVel.x * dt;
    this.defPos.y += this.defVel.y * dt;
    const cDef = clampToCircle(this.defPos.x, this.defPos.y, 0.90);
    this.defPos.x = cDef.x;
    this.defPos.y = cDef.y;

    // 5. Center Atem-Kern (Stamina) + Outer Pressure Rim
    const atkRadius = Math.hypot(this.atkPos.x, this.atkPos.y);
    this.inSweetSpot = atkRadius < 0.34;
    const rimDrain = atkRadius > 0.62 ? 0.08 * tuning.staminaCost : 0;
    const speedDrain = (Math.hypot(this.atkVel.x, this.atkVel.y) * 0.075 + Math.hypot(this.defVel.x, this.defVel.y) * 0.04) * tuning.staminaCost;
    const regen = (this.inSweetSpot ? 0.24 : 0.10) * (this.underdogActive ? 1.35 : 1.0);
    this.playerStamina = clamp(this.playerStamina + (regen - speedDrain - rimDrain) * dt, 0, 1);
    this.aiStamina = clamp(this.aiStamina + 0.13 * dt, 0, 1);

    if (this.playerStamina <= 0.02 && this.playerExhaustTimer <= 0) {
      this.playerExhaustTimer = 1.4;
      this._callout('ATMEN!', 'left', '#f59e0b');
    }

    // 6. Grip Heat + Tug-of-War Arm Pressure
    const myErr = Math.hypot(this.defPos.x - this.aiAtkPos.x, this.defPos.y - this.aiAtkPos.y);
    const aiErr = Math.hypot(this.aiDefPos.x - this.atkPos.x, this.aiDefPos.y - this.atkPos.y);

    this.myTrackQuality = clamp(1 - myErr / 0.85, 0, 1);
    this.aiTrackQuality = clamp(1 - aiErr / 0.85, 0, 1);

    if (myErr < 0.20) {
      this.gripHeat = clamp(this.gripHeat + dt * 0.48, 0, 1);
    } else {
      this.gripHeat = clamp(this.gripHeat - dt * 0.55, 0, 1);
    }

    // Rim leverage: attacking near the outer ring amplifies AI's error!
    const rimBonus = atkRadius > 0.58 ? 1.25 : 1.0;
    const myPenalty = myErr * myErr * 1.4 + myErr * 0.55;
    const aiPenalty = (aiErr * aiErr * 1.35 + aiErr * 0.55) * rimBonus;
    const gripPush = this.gripHeat * 0.28;
    const netPush = (aiPenalty + gripPush - myPenalty) * 35 * tuning.armSpeed;

    this.armVel += (netPush - this.armVel * 3.8) * dt;
    this.armAngle = clamp(this.armAngle + this.armVel * dt, -90, 90);

    // Emit micro-sparks when arm is near victory/defeat or Grip Heat is maxed
    if (this.gripHeat > 0.78 && Math.random() < 0.28) {
      this.particles.push({
        side: 'right',
        x: this.defPos.x + (Math.random() - 0.5) * 0.12,
        y: this.defPos.y + (Math.random() - 0.5) * 0.12,
        vx: (Math.random() - 0.5) * 1.2,
        vy: -0.6 - Math.random() * 1.0,
        color: '#fbbf24',
        size: 2.2,
        life: 0.32,
        maxLife: 0.32
      });
    }

    if (this.armAngle >= 89.5) {
      this.armAngle = 90;
      this.finished = true;
      this.winner = 'player';
      sound.playWin();
      this._burst('right', 0, 0, '#22c55e', 30);
    } else if (this.armAngle <= -89.5) {
      this.armAngle = -90;
      this.finished = true;
      this.winner = 'ai';
      sound.playLose();
      this._burst('right', 0, 0, '#ef4444', 30);
    }

    this._updateEffects(dt);
  }

  _updateEffects(dt) {
    this.shake = Math.max(0, this.shake - dt * 28);
    this.flashRight = Math.max(0, this.flashRight - dt * 1.8);
    this.flashLeft = Math.max(0, this.flashLeft - dt * 1.8);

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
      c.yOffset -= dt * 26;
      if (c.life <= 0) this.callouts.splice(i, 1);
    }
  }

  _burst(side, x, y, color, count = 16) {
    for (let i = 0; i < count; i++) {
      const a = Math.random() * Math.PI * 2;
      const sp = 0.7 + Math.random() * 2.1;
      this.particles.push({
        side,
        x,
        y,
        vx: Math.cos(a) * sp,
        vy: Math.sin(a) * sp,
        color,
        size: 2.5 + Math.random() * 3.5,
        life: 0.45 + Math.random() * 0.35,
        maxLife: 0.8
      });
    }
  }

  _ripple(side, x, y, color) {
    this.ripples.push({ side, x, y, color, radius: 0.12, life: 0.55, maxLife: 0.55 });
  }

  _callout(text, side, color) {
    this.callouts.push({ text, side, color, yOffset: 0, life: 1.05, maxLife: 1.05 });
  }
}
