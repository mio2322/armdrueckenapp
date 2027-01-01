import { clamp, clampToCircle, DIFFICULTIES } from './config.js';
import { sound } from './sound.js';

// Version A: Bronko's 3-Move Tactical Liquid Glass
// - 2D Viscous Attack (left) & Viscous Defense (right)
// - 3 Explicit Attacker Moves: shock (Wegstoßen), glue (Klebrig), snap (Arm-Ruck)
// - Defense QTE Counter Window + Catch-Up Boost Button + Center Sweet-Spot Stamina Recovery
export class EngineA {
  constructor() {
    this.version = 'A';
    this.reset('normal');
  }

  reset(difficultyId = 'normal') {
    this.diff = DIFFICULTIES[difficultyId] || DIFFICULTIES.normal;
    this.time = 0;
    this.finished = false;
    this.winner = null; // 'player' | 'ai'

    // Arm angle in degrees: -90 (loss) .. 0 .. +90 (win)
    this.armAngle = 0;
    this.armVel = 0;

    // Stamina 0..1
    this.playerStamina = 1.0;
    this.aiStamina = 1.0;

    // Left arena: My attack orb (cyan) vs AI defender blob (reddish glass)
    this.atkTarget = { x: 0, y: 0 };
    this.atkPos = { x: 0, y: 0 };
    this.atkVel = { x: 0, y: 0 };

    this.aiDefPos = { x: 0, y: 0 };
    this.aiDefVel = { x: 0, y: 0 };

    // Right arena: AI attack dot (bright red) vs My defender blob (liquid glass)
    this.aiAtkTarget = { x: 0, y: 0 };
    this.aiAtkPos = { x: 0, y: 0 };
    this.aiAtkVel = { x: 0, y: 0 };
    this.aiWaypointTimer = 0.8;

    this.defTarget = { x: 0, y: 0 };
    this.defPos = { x: 0, y: 0 };
    this.defVel = { x: 0, y: 0 };

    // Status effects
    this.playerBoostTimer = 0;
    this.playerGlueTimer = 0;
    this.aiGlueTimer = 0;
    this.playerExhaustTimer = 0;

    // Move cooldowns & pending QTEs
    this.playerMoveCooldown = 0;
    this.aiNextMoveTimer = this._randRange(this.diff.aiMoveInterval[0], this.diff.aiMoveInterval[1]);
    this.incomingMove = null; // { type, label, timer, duration }
    this.outgoingMove = null; // { type, timer, duration }

    // Visual juice shared with renderer
    this.hitstop = 0;
    this.shake = 0;
    this.flashRight = 0;
    this.flashLeft = 0;
    this.particles = [];
    this.ripples = [];
    this.callouts = [];

    // Metrics for renderer & HUD
    this.myTrackQuality = 1;
    this.aiTrackQuality = 1;
    this.inSweetSpot = true;
    this.underdogActive = false;
    this.gripHeat = 0; // unused in A, kept for renderer compatibility
    this.stats = {
      countersLanded: 0,
      movesLanded: 0,
      boostsUsed: 0
    };
  }

  _randRange(min, max) {
    return min + Math.random() * (max - min);
  }

  setInput({ leftTarget, rightTarget }) {
    if (leftTarget) {
      this.atkTarget = clampToCircle(leftTarget.x, leftTarget.y, 0.86);
    }
    if (rightTarget) {
      this.defTarget = clampToCircle(rightTarget.x, rightTarget.y, 0.86);
    }
  }

  // Trigger one of Bronko's 3 attacker moves: 'shock' | 'glue' | 'snap'
  triggerPlayerMove(type, tuning) {
    if (this.finished) return false;
    if (this.playerMoveCooldown > 0 || this.outgoingMove) return false;
    if (this.playerExhaustTimer > 0) {
      this._callout('ERSCHÖPFT!', 'left', '#f59e0b');
      return false;
    }

    const baseCosts = { shock: 0.30, glue: 0.25, snap: 0.33 };
    const cost = (baseCosts[type] || 0.3) * tuning.staminaCost;
    if (this.playerStamina < cost) {
      this._callout('ZU WENIG AUSDAUER', 'left', '#f59e0b');
      return false;
    }

    this.playerStamina = Math.max(0, this.playerStamina - cost);
    this.playerMoveCooldown = 0.85;
    const telegraph = type === 'snap' ? 0.36 : 0.44;
    this.outgoingMove = { type, timer: telegraph, duration: telegraph };
    sound.playMoveLaunch();
    this._ripple('left', this.atkPos.x, this.atkPos.y, type === 'glue' ? '#a855f7' : '#38bdf8');
    return true;
  }

  // Defense button or right-field tap during QTE
  triggerDefenseAction(tuning, onlyIfCounter = false) {
    if (this.finished) return false;

    // 1. If an enemy move is incoming -> COUNTER!
    if (this.incomingMove) {
      this.incomingMove = null;
      this.stats.countersLanded += 1;
      this.aiStamina = Math.max(0, this.aiStamina - 0.22);
      this.armAngle = clamp(this.armAngle + 19 * tuning.armSpeed, -90, 90);
      this.armVel += 22;
      this.hitstop = 0.075;
      this.shake = 11;
      this.flashRight = 0.4;
      sound.playCounter();
      this._burst('right', this.defPos.x, this.defPos.y, '#fbbf24', 18);
      this._ripple('right', this.defPos.x, this.defPos.y, '#22c55e');
      this._callout('🛡️ KONTER!', 'right', '#22c55e');
      return true;
    }

    if (onlyIfCounter) return false;

    // 2. Otherwise -> Aufhol-Boost!
    if (this.playerBoostTimer > 0.1 || this.playerExhaustTimer > 0) return false;
    const cost = 0.24 * tuning.staminaCost;
    if (this.playerStamina < cost) {
      this._callout('ZU WENIG AUSDAUER', 'right', '#f59e0b');
      return false;
    }

    this.playerStamina = Math.max(0, this.playerStamina - cost);
    this.playerBoostTimer = 0.44;
    this.stats.boostsUsed += 1;
    sound.playBoost();
    this._ripple('right', this.defPos.x, this.defPos.y, '#fbbf24');
    this._callout('⚡ AUFHOL-BOOST!', 'right', '#fbbf24');
    return true;
  }

  _resolveOutgoingMove(move, tuning) {
    // AI attempts to counter based on difficulty & remaining stamina
    const aiCanCounter = this.aiStamina > 0.15 && Math.random() < this.diff.aiCounterChance;
    if (aiCanCounter) {
      this.armAngle = clamp(this.armAngle - 14 * tuning.armSpeed, -90, 90);
      this.shake = 9;
      this.flashLeft = 0.35;
      sound.playHit();
      this._burst('left', this.aiDefPos.x, this.aiDefPos.y, '#ef4444', 14);
      this._callout('GEKONTERT!', 'left', '#ef4444');
      return;
    }

    this.stats.movesLanded += 1;
    if (move.type === 'shock') {
      // Blast AI defense blob away from player's attack point
      const dirX = this.atkPos.x >= 0 ? -1 : 1;
      const dirY = this.atkPos.y >= 0 ? -1 : 1;
      this.aiDefVel.x += dirX * 5.2;
      this.aiDefVel.y += dirY * 4.6;
      this.armAngle = clamp(this.armAngle + 12 * tuning.armSpeed, -90, 90);
      this.hitstop = 0.055;
      this.shake = 9;
      sound.playCounter();
      this._burst('left', this.aiDefPos.x, this.aiDefPos.y, '#38bdf8', 16);
      this._callout('💥 WEGGESTOSSEN!', 'left', '#38bdf8');
    } else if (move.type === 'glue') {
      this.aiGlueTimer = 2.7;
      sound.playGlue();
      this._ripple('left', this.aiDefPos.x, this.aiDefPos.y, '#a855f7');
      this._callout('🧲 KLEBRIG!', 'left', '#c084fc');
    } else if (move.type === 'snap') {
      this.armAngle = clamp(this.armAngle + 21 * tuning.armSpeed, -90, 90);
      this.armVel += 18;
      this.hitstop = 0.065;
      this.shake = 12;
      sound.playCounter();
      this._burst('left', this.atkPos.x, this.atkPos.y, '#22c55e', 18);
      this._callout('⚡ ARM-RUCK!', 'left', '#22c55e');
    }
  }

  _triggerAiMove(tuning) {
    if (this.incomingMove || this.aiStamina < 0.25) return;
    const pool = [
      { type: 'shock', label: '💥 WEGSTOSSEN!' },
      { type: 'glue', label: '🧲 KLEBRIG!' },
      { type: 'snap', label: '⚡ ARM-RUCK!' }
    ];
    const chosen = pool[Math.floor(Math.random() * pool.length)];
    this.aiStamina = Math.max(0, this.aiStamina - 0.28);

    const grace = this.underdogActive ? 0.12 : 0;
    const dur = clamp(tuning.counterWindow + grace, 0.35, 1.35);
    this.incomingMove = {
      type: chosen.type,
      label: chosen.label,
      timer: dur,
      duration: dur
    };
    sound.playWarning();
  }

  _resolveIncomingHit(hit, tuning) {
    this.shake = 12;
    this.flashRight = 0.55;
    if (hit.type === 'shock') {
      const dirX = this.aiAtkPos.x >= 0 ? -1 : 1;
      const dirY = this.aiAtkPos.y >= 0 ? -1 : 1;
      this.defVel.x += dirX * 5.6;
      this.defVel.y += dirY * 4.8;
      this.armAngle = clamp(this.armAngle - 13 * tuning.armSpeed, -90, 90);
      sound.playHit();
      this._burst('right', this.defPos.x, this.defPos.y, '#ef4444', 18);
      this._callout('💥 WEGGESTOSSEN!', 'right', '#ef4444');
    } else if (hit.type === 'glue') {
      this.playerGlueTimer = 2.5;
      sound.playGlue();
      this._ripple('right', this.defPos.x, this.defPos.y, '#a855f7');
      this._callout('🧲 KLEBRIG!', 'right', '#c084fc');
    } else {
      this.armAngle = clamp(this.armAngle - 20 * tuning.armSpeed, -90, 90);
      this.armVel -= 18;
      sound.playHit();
      this._burst('right', this.aiAtkPos.x, this.aiAtkPos.y, '#ef4444', 16);
      this._callout('⚡ GETROFFEN!', 'right', '#ef4444');
    }
  }

  step(dt, tuning) {
    if (this.finished) {
      this._updateEffects(dt);
      return;
    }

    if (this.hitstop > 0) {
      this.hitstop = Math.max(0, this.hitstop - dt);
      this._updateEffects(dt * 0.3);
      return;
    }

    this.time += dt;
    this.underdogActive = this.armAngle <= -52;

    // Timers
    if (this.playerBoostTimer > 0) this.playerBoostTimer = Math.max(0, this.playerBoostTimer - dt);
    if (this.playerGlueTimer > 0) this.playerGlueTimer = Math.max(0, this.playerGlueTimer - dt);
    if (this.aiGlueTimer > 0) this.aiGlueTimer = Math.max(0, this.aiGlueTimer - dt);
    if (this.playerMoveCooldown > 0) this.playerMoveCooldown = Math.max(0, this.playerMoveCooldown - dt);
    if (this.playerExhaustTimer > 0) this.playerExhaustTimer = Math.max(0, this.playerExhaustTimer - dt);

    // Outgoing player move timer
    if (this.outgoingMove) {
      this.outgoingMove.timer -= dt;
      if (this.outgoingMove.timer <= 0) {
        const m = this.outgoingMove;
        this.outgoingMove = null;
        this._resolveOutgoingMove(m, tuning);
      }
    }

    // Incoming AI QTE move timer
    if (this.incomingMove) {
      this.incomingMove.timer -= dt;
      if (this.incomingMove.timer <= 0) {
        const hit = this.incomingMove;
        this.incomingMove = null;
        this._resolveIncomingHit(hit, tuning);
      }
    } else {
      this.aiNextMoveTimer -= dt;
      if (this.aiNextMoveTimer <= 0) {
        this._triggerAiMove(tuning);
        this.aiNextMoveTimer = this._randRange(this.diff.aiMoveInterval[0], this.diff.aiMoveInterval[1]);
      }
    }

    // Viscous factor (higher viscosity = heavier / slower spring)
    const visc = clamp(tuning.viscosity, 0.45, 2.2);
    const exhaustMult = this.playerExhaustTimer > 0 ? 0.55 : 1.0;

    // 1. Player Attack Physics (Left arena - viscous mass!)
    const atkPull = (16 / visc) * exhaustMult;
    const atkDamp = 5.4;
    this.atkVel.x += ((this.atkTarget.x - this.atkPos.x) * atkPull - this.atkVel.x * atkDamp) * dt;
    this.atkVel.y += ((this.atkTarget.y - this.atkPos.y) * atkPull - this.atkVel.y * atkDamp) * dt;
    this.atkPos.x += this.atkVel.x * dt;
    this.atkPos.y += this.atkVel.y * dt;
    const clampedAtk = clampToCircle(this.atkPos.x, this.atkPos.y, 0.88);
    this.atkPos.x = clampedAtk.x;
    this.atkPos.y = clampedAtk.y;

    // 2. AI Defense tracking Player Attack (viscous, slowed by Glue!)
    const aiDefMult = this.aiGlueTimer > 0 ? 0.30 : 1.0;
    const aiDefPull = (13.5 / visc) * this.diff.aiTrackSkill * aiDefMult;
    const aiDefDamp = 5.0;
    // Slight human-like wobble on AI aim
    const wobbleX = Math.sin(this.time * 2.9) * 0.08;
    const wobbleY = Math.cos(this.time * 2.3) * 0.08;
    this.aiDefVel.x += (((this.atkPos.x + wobbleX) - this.aiDefPos.x) * aiDefPull - this.aiDefVel.x * aiDefDamp) * dt;
    this.aiDefVel.y += (((this.atkPos.y + wobbleY) - this.aiDefPos.y) * aiDefPull - this.aiDefVel.y * aiDefDamp) * dt;
    this.aiDefPos.x += this.aiDefVel.x * dt;
    this.aiDefPos.y += this.aiDefVel.y * dt;
    const cAiDef = clampToCircle(this.aiDefPos.x, this.aiDefPos.y, 0.90);
    this.aiDefPos.x = cAiDef.x;
    this.aiDefPos.y = cAiDef.y;

    // 3. AI Attack Movement (Right arena red dot - smooth feints + pauses)
    this.aiWaypointTimer -= dt;
    if (this.aiWaypointTimer <= 0) {
      this.aiWaypointTimer = this._randRange(0.75, 1.55) / this.diff.aiAttackSpeed;
      const angle = Math.random() * Math.PI * 2;
      const rad = 0.25 + Math.random() * 0.56;
      this.aiAtkTarget = { x: Math.cos(angle) * rad, y: Math.sin(angle) * rad };
    }
    const aiAtkPull = (12.5 / visc) * this.diff.aiAttackSpeed;
    this.aiAtkVel.x += ((this.aiAtkTarget.x - this.aiAtkPos.x) * aiAtkPull - this.aiAtkVel.x * 4.8) * dt;
    this.aiAtkVel.y += ((this.aiAtkTarget.y - this.aiAtkPos.y) * aiAtkPull - this.aiAtkVel.y * 4.8) * dt;
    this.aiAtkPos.x += this.aiAtkVel.x * dt;
    this.aiAtkPos.y += this.aiAtkVel.y * dt;
    const cAiAtk = clampToCircle(this.aiAtkPos.x, this.aiAtkPos.y, 0.85);
    this.aiAtkPos.x = cAiAtk.x;
    this.aiAtkPos.y = cAiAtk.y;

    // 4. Player Defense Physics (Right arena - viscous! Fast during Boost, heavy during Glue!)
    const boostMult = this.playerBoostTimer > 0 ? 3.2 : 1.0;
    const glueMult = this.playerGlueTimer > 0 ? 0.34 : 1.0;
    const defPull = (17.5 / visc) * boostMult * glueMult * exhaustMult;
    const defDamp = this.playerBoostTimer > 0 ? 6.4 : 5.2;
    this.defVel.x += ((this.defTarget.x - this.defPos.x) * defPull - this.defVel.x * defDamp) * dt;
    this.defVel.y += ((this.defTarget.y - this.defPos.y) * defPull - this.defVel.y * defDamp) * dt;
    this.defPos.x += this.defVel.x * dt;
    this.defPos.y += this.defVel.y * dt;
    const cDef = clampToCircle(this.defPos.x, this.defPos.y, 0.90);
    this.defPos.x = cDef.x;
    this.defPos.y = cDef.y;

    // 5. Stamina Economy + Center Sweet-Spot
    const atkDistCenter = Math.hypot(this.atkPos.x, this.atkPos.y);
    this.inSweetSpot = atkDistCenter < 0.32;
    const moveEffort = (Math.hypot(this.atkVel.x, this.atkVel.y) * 0.085 + Math.hypot(this.defVel.x, this.defVel.y) * 0.045) * tuning.staminaCost;
    const baseRegen = (this.inSweetSpot ? 0.19 : 0.11) * (this.underdogActive ? 1.35 : 1.0);
    this.playerStamina = clamp(this.playerStamina + (baseRegen - moveEffort) * dt, 0, 1);
    this.aiStamina = clamp(this.aiStamina + 0.13 * dt, 0, 1);

    if (this.playerStamina <= 0.02 && this.playerExhaustTimer <= 0) {
      this.playerExhaustTimer = 1.6;
      this._callout('ERSCHÖPFT!', 'left', '#f59e0b');
    }

    // 6. Tug-of-War Arm Angle Calculation (Difference between both players!)
    const myErr = Math.hypot(this.defPos.x - this.aiAtkPos.x, this.defPos.y - this.aiAtkPos.y);
    const aiErr = Math.hypot(this.aiDefPos.x - this.atkPos.x, this.aiDefPos.y - this.atkPos.y);

    this.myTrackQuality = clamp(1 - myErr / 0.85, 0, 1);
    this.aiTrackQuality = clamp(1 - aiErr / 0.85, 0, 1);

    // Bigger gap hurts exponentially more (Bronko's rule!)
    const myPenalty = myErr * myErr * 1.35 + myErr * 0.55;
    const aiPenalty = aiErr * aiErr * 1.35 + aiErr * 0.55;
    const netPush = (aiPenalty - myPenalty) * 34 * tuning.armSpeed;

    this.armVel += (netPush - this.armVel * 3.8) * dt;
    this.armAngle = clamp(this.armAngle + this.armVel * dt, -90, 90);

    // Check Win / Loss
    if (this.armAngle >= 89.5) {
      this.armAngle = 90;
      this.finished = true;
      this.winner = 'player';
      sound.playWin();
      this._burst('right', 0, 0, '#22c55e', 28);
    } else if (this.armAngle <= -89.5) {
      this.armAngle = -90;
      this.finished = true;
      this.winner = 'ai';
      sound.playLose();
      this._burst('right', 0, 0, '#ef4444', 28);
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
      p.vx *= 0.94;
      p.vy *= 0.94;
      if (p.life <= 0) this.particles.splice(i, 1);
    }
    for (let i = this.ripples.length - 1; i >= 0; i--) {
      const r = this.ripples[i];
      r.life -= dt;
      r.radius += dt * 1.8;
      if (r.life <= 0) this.ripples.splice(i, 1);
    }
    for (let i = this.callouts.length - 1; i >= 0; i--) {
      const c = this.callouts[i];
      c.life -= dt;
      c.yOffset -= dt * 26;
      if (c.life <= 0) this.callouts.splice(i, 1);
    }
  }

  _burst(side, x, y, color, count = 14) {
    for (let i = 0; i < count; i++) {
      const a = Math.random() * Math.PI * 2;
      const sp = 0.6 + Math.random() * 1.9;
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
