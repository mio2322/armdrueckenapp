// Full Vision Simulation Engine for GRIP / PRESSURE
// Supports Ebene 1 (100% pure 2-thumb tracking) and Ebene 2 (all individual Alpha-Vision modules)
// Plus full Online-1v1 Host/Guest synchronization!

import {
  MODES,
  MOVES,
  DIFFICULTIES,
  KINGS_POCKET,
  CENTER_GATE,
  RING_OUT,
  BLIND_FEINT,
  SONAR_CYCLE,
  BLITZ_CONFIG,
  getEnabledMoveIds,
  getEffectiveRoleStats
} from './config.js?v=20270102v1';
import { sound } from './sound.js?v=20270102v1';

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

function signedAngleDelta(x0, y0, x1, y1) {
  const r0 = Math.hypot(x0, y0);
  const r1 = Math.hypot(x1, y1);
  if (r0 < 0.14 || r1 < 0.14) return 0;
  const cross = x0 * y1 - y0 * x1;
  const dot = x0 * x1 + y0 * y1;
  return Math.atan2(cross, dot);
}

export class VisionEngine {
  constructor() {
    this.mode = 'level2';
    this.difficultyId = 'normal';
    this.onlineRole = 'solo'; // 'solo' | 'p1' | 'p2'
    this.reset('level2', 'normal', 'solo');
  }

  reset(modeId = this.mode, difficultyId = this.difficultyId, onlineRole = this.onlineRole) {
    this.mode = MODES[modeId] ? modeId : 'level2';
    this.difficultyId = DIFFICULTIES[difficultyId] ? difficultyId : 'normal';
    this.diff = DIFFICULTIES[this.difficultyId];
    this.onlineRole = onlineRole || 'solo';

    this.time = 0;
    this.finished = false;
    this.winner = null; // 'player' | 'ai'

    // -90 (opponent win) .. 0 .. +90 (player win)
    this.armAngle = 0;
    this.armVel = 0;

    // Stamina 0..1
    this.playerStamina = 1.0;
    this.aiStamina = 1.0;

    // Left arena: P1 attack (cyan) vs P2/AI defender
    this.atkTarget = { x: 0, y: 0 };
    this.atkPos = { x: 0, y: 0 };
    this.atkVel = { x: 0, y: 0 };
    this.prevAtkPos = { x: 0, y: 0 };

    this.aiDefTarget = { x: 0, y: 0 };
    this.aiDefPos = { x: 0, y: 0 };
    this.aiDefVel = { x: 0, y: 0 };

    // Right arena: P2/AI attack (bright red) vs P1 defender
    this.aiAtkTarget = { x: 0, y: 0 };
    this.aiAtkPos = { x: 0, y: 0 };
    this.aiAtkVel = { x: 0, y: 0 };
    this.prevAiAtkPos = { x: 0, y: 0 };
    this.aiWaypointTimer = 0.8;

    this.defTarget = { x: 0, y: 0 };
    this.defPos = { x: 0, y: 0 };
    this.defVel = { x: 0, y: 0 };
    this.prevDefPos = { x: 0, y: 0 };
    this.prevAiDefPos = { x: 0, y: 0 };

    // Status timers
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
    this.outgoingMove = null;
    this.incomingMove = null;
    this.p2IncomingMove = null;
    this.aiNextMoveTimer = this._rand(this.diff.aiMoveInterval[0], this.diff.aiMoveInterval[1]);

    // --- Module 1: Sonar-Pop / Blind-Finte ---
    this.redDotAlpha = 1.0;        // 0.04 .. 1.0 visibility of P1's right-circle red dot
    this.sonarEcho = null;         // { x, y, life, maxLife } last popped position ring
    this._lastSonarCycleIdx = -1;
    this.playerBlindedTimer = 0;   // P1 is blinded (opponent fired Blind-Finte!)
    this.aiBlindedTimer = 0;       // P2/AI is blinded (P1 fired Blind-Finte!)
    this.playerBlindCooldown = 0;
    this.aiBlindCooldown = 0;
    this.aiNextBlindTimer = this._rand(5.2, 8.2);
    this._lastBlindPingT = 0;

    // --- Module 2: Walkout Hype Buff ---
    this.playerHypeTimer = 0;
    this.playerHypePower = 1.0;
    this.aiHypeTimer = 0;
    this.aiHypePower = 1.0;
    this.walkoutSummary = null;

    // --- Module 3: Ping-fair Blitz-Event & Hook-Griff-Wechsel (~3.5s counter-rotating!) ---
    this.blitzNextTimer = BLITZ_CONFIG.firstDelay;
    this.blitzEvent = null;        // { id, startMs, startTime, duration, p1TapMs, p2TapMs, p1Rtt, p2Rtt, resolved }
    this.blitzBanner = null;       // { text, sub, color, life, maxLife }
    this.hookCrankTimer = 0;
    this.hookCrankDuration = BLITZ_CONFIG.hookCrankDuration;
    this.hookCrankActive = false;
    this.hookCrankWinner = null;   // 'player' | 'ai' | 'tie'
    this.p1CrankPower = 0;         // 0..1 smoothed counter-rotating momentum
    this.p2CrankPower = 0;
    this.p1WrongCrank = false;
    this._aiBlitzTargetMs = 0;

    // --- Module 4: Mittel-Tor & Aus-Grenze (Ring-Out) ---
    this.centerGatePlayerOpen = false;    // P1 attacking unguarded inside Mittel-Tor
    this.centerGatePlayerBlocked = false; // P1 inside Mittel-Tor but blocked
    this.centerGateAiOpen = false;        // P2/AI attacking unguarded inside Mittel-Tor
    this.centerGatePressure = 0;          // -1 (against P1) .. 0 .. +1 (for P1)
    this.playerRingOutActive = false;
    this.aiRingOutActive = false;
    this.playerRingOutAngle = 0;
    this._wasCenterGateOpen = false;

    // Impact Juice & Living Scene FX queues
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
    this.sceneStampQueue = [];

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

    // King's Move
    this.kingsPocketAvailable = false;
    this.kingsMoveActive = false;
    this.aiKingsMoveActive = false;
    this._wasKingsMoveActive = false;

    // Guest events queue (Host -> Guest)
    this._guestEventQueue = [];

    // Match stats
    this.stats = {
      countersLanded: 0,
      wrongCounters: 0,
      movesLanded: 0,
      boostsUsed: 0,
      blindFeintsUsed: 0,
      blitzWon: 0,
      ringOutSec: 0,
      gateBonusSec: 0
    };
    this.p2Stats = {
      countersLanded: 0,
      wrongCounters: 0,
      movesLanded: 0,
      boostsUsed: 0,
      blindFeintsUsed: 0,
      blitzWon: 0,
      ringOutSec: 0,
      gateBonusSec: 0
    };
  }

  _rand(min, max) {
    return min + Math.random() * (max - min);
  }

  _pushStamp(text, color = '#fde047', sub = '') {
    this.sceneStampQueue.push({ text, color, sub });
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

  // Apply Walkout Minigame outcome right before match play starts
  applyWalkoutResult(result, side = 'player') {
    if (!result) return;
    if (side === 'ai') {
      this.armAngle = clamp(this.armAngle - (result.bonusAngle || 0), -45, 45);
      this.aiStamina = clamp(result.staminaStart ?? 1.0, 0.5, 1.0);
      this.aiHypeTimer = result.hypeTimer || 0;
      this.aiHypePower = result.hypePower || 1.0;
    } else {
      this.armAngle = clamp(this.armAngle + (result.bonusAngle || 0), -45, 45);
      this.playerStamina = clamp(result.staminaStart ?? 1.0, 0.5, 1.0);
      this.playerHypeTimer = result.hypeTimer || 0;
      this.playerHypePower = result.hypePower || 1.0;
      this.walkoutSummary = result;
      if (result.stumbled) {
        this._pushStamp('STOLPERER!', '#ef4444', `${result.bonusAngle}° Start`);
      } else if (result.bonusAngle > 0) {
        this._pushStamp(`HYPE +${result.bonusAngle}°!`, '#fde047', 'WALKOUT-BONUS');
      }
    }
  }

  // Local input
  setInput({ leftTarget, rightTarget, rightFlickSpeed = 0 }, tuning) {
    if (leftTarget) {
      this.atkTarget = clampToCircle(leftTarget.x, leftTarget.y, 0.88);
    }
    if (rightTarget) {
      this.defTarget = clampToCircle(rightTarget.x, rightTarget.y, 0.88);
    }

    if (
      this.mode === 'level2' &&
      tuning &&
      tuning.slipBoostEnabled &&
      this.onlineRole !== 'p2' &&
      !this.hookCrankActive &&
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

  setRemoteInput({ ax, ay, dx, dy }) {
    if (this.onlineRole !== 'p1') return;
    if (typeof ax === 'number' && typeof ay === 'number') {
      this.aiAtkTarget = clampToCircle(ax, ay, 0.88);
    }
    if (typeof dx === 'number' && typeof dy === 'number') {
      this.aiDefTarget = clampToCircle(dx, dy, 0.88);
    }
  }

  // --- BLIND-FINTE ACTION (when sonarMode === 'move') ---
  triggerBlindFeint(tuning) {
    if (this.finished || this.mode !== 'level2' || tuning.sonarMode !== 'move' || this.onlineRole === 'p2') return false;
    if (this.playerBlindCooldown > 0 || this.playerExhaustTimer > 0) return false;
    const cost = BLIND_FEINT.cost * tuning.staminaCost;
    if (this.playerStamina < cost) {
      this._callout('ZU WENIG AUSDAUER', 'left', '#f59e0b');
      return false;
    }

    this.playerStamina = Math.max(0, this.playerStamina - cost);
    this.playerBlindCooldown = BLIND_FEINT.cooldown;
    this.aiBlindedTimer = BLIND_FEINT.duration;
    this.stats.blindFeintsUsed += 1;

    sound.playBlindFeint();
    this._ripple('left', this.atkPos.x, this.atkPos.y, '#94a3b8');
    this._callout('BLIND-FINTE!', 'left', '#cbd5e1');
    this._pushStamp('BLIND!', '#94a3b8', 'SONAR-FINTE');
    this._emitGuestEvent({ kind: 'sound', name: 'blind' });
    this._emitGuestEvent({ kind: 'callout', text: 'GEBLENDET!', side: 'right', color: '#94a3b8' });
    return true;
  }

  triggerRemoteBlindFeint(tuning) {
    if (this.finished || this.mode !== 'level2' || tuning.sonarMode !== 'move' || this.onlineRole !== 'p1') return false;
    if (this.aiBlindCooldown > 0 || this.aiExhaustTimer > 0) return false;
    const cost = BLIND_FEINT.cost * tuning.staminaCost;
    if (this.aiStamina < cost) {
      this._emitGuestEvent({ kind: 'callout', text: 'ZU WENIG AUSDAUER', side: 'left', color: '#f59e0b' });
      return false;
    }

    this.aiStamina = Math.max(0, this.aiStamina - cost);
    this.aiBlindCooldown = BLIND_FEINT.cooldown;
    this.playerBlindedTimer = BLIND_FEINT.duration;
    this._lastBlindPingT = this.time;
    this.sonarEcho = { x: this.aiAtkPos.x, y: this.aiAtkPos.y, life: 0.65, maxLife: 0.65 };
    this.p2Stats.blindFeintsUsed += 1;

    sound.playBlindFeint();
    this._callout('GEBLENDET!', 'right', '#94a3b8');
    this._pushStamp('BLIND!', '#94a3b8', 'FINTE');
    this._emitGuestEvent({ kind: 'sound', name: 'blind' });
    this._emitGuestEvent({ kind: 'callout', text: 'BLIND-FINTE!', side: 'left', color: '#cbd5e1' });
    return true;
  }

  // --- BLITZ-EVENT (Ping-fair RTT/2 reaction battle -> Hook-Griff-Wechsel!) ---
  _startBlitzEvent(tuning, nowMs) {
    if (this.blitzEvent || this.hookCrankActive) return;
    this.blitzEvent = {
      id: Math.floor(this.time * 100),
      startMs: nowMs,
      startTime: this.time,
      duration: BLITZ_CONFIG.windowDuration,
      p1TapMs: null,
      p2TapMs: null,
      p1Rtt: 0,
      p2Rtt: 0,
      resolved: false
    };
    this._aiBlitzTargetMs = Math.max(180, this.diff.aiBlitzMeanMs + (Math.random() - 0.5) * this.diff.aiBlitzSpreadMs * 2);
    sound.playBlitzStart();
    this._pushStamp('BLITZ!', '#fbbf24', 'GRIFF-WECHSEL');
    this._emitGuestEvent({ kind: 'sound', name: 'blitzStart' });
    this._emitGuestEvent({ kind: 'stamp', text: 'BLITZ!', color: '#fbbf24', sub: 'GRIFF-WECHSEL' });
  }

  triggerBlitzTap(tuning, nowMs, rttMs = 0) {
    if (!this.blitzEvent || this.blitzEvent.resolved || this.finished) return false;
    if (this.onlineRole === 'p2') return false; // guest sends g_blitz to host
    if (this.blitzEvent.p1TapMs !== null) return false;

    const rawMs = Math.max(1, Math.round(nowMs - this.blitzEvent.startMs));
    this.blitzEvent.p1TapMs = rawMs;
    this.blitzEvent.p1Rtt = Math.max(0, Math.round(rttMs || 0));
    sound.playMoveLaunch();

    if (this.onlineRole === 'solo') {
      // Compare immediately once player taps in Solo (if AI hasn't tapped yet, AI taps at its scheduled reaction time)
      const aiMs = Math.round(this._aiBlitzTargetMs);
      this.blitzEvent.p2TapMs = aiMs;
      this._resolveBlitzEvent(tuning);
    } else if (this.blitzEvent.p2TapMs !== null) {
      this._resolveBlitzEvent(tuning);
    }
    return true;
  }

  triggerRemoteBlitzTap(tuning, nowMs, guestRttMs = 0) {
    if (!this.blitzEvent || this.blitzEvent.resolved || this.onlineRole !== 'p1') return false;
    if (this.blitzEvent.p2TapMs !== null) return false;
    this.blitzEvent.p2TapMs = Math.max(1, Math.round(nowMs - this.blitzEvent.startMs));
    this.blitzEvent.p2Rtt = Math.max(0, Math.round(guestRttMs || 0));
    if (this.blitzEvent.p1TapMs !== null) {
      this._resolveBlitzEvent(tuning);
    }
    return true;
  }

  _resolveBlitzEvent(tuning) {
    const ev = this.blitzEvent;
    if (!ev || ev.resolved) return;
    ev.resolved = true;

    const fallback = Math.round(ev.duration * 1000) + 120;
    const p1Raw = ev.p1TapMs ?? fallback;
    const p2Raw = ev.p2TapMs ?? fallback;

    // Ping-fair adjustment: subtract RTT/2 from each player's measured reaction time!
    const p1Adj = Math.max(1, Math.round(p1Raw - (ev.p1Rtt || 0) * 0.5));
    const p2Adj = Math.max(1, Math.round(p2Raw - (ev.p2Rtt || 0) * 0.5));
    const delta = Math.abs(p1Adj - p2Adj);

    let winner = p1Adj <= p2Adj ? 'player' : 'ai';
    let surpriseTriggered = false;

    // 20% Surprise Upsets ONLY on close outcomes when blitzMode === 'surprise'!
    if (tuning.blitzMode === 'surprise' && delta <= BLITZ_CONFIG.surpriseDeltaMs) {
      if (Math.random() < BLITZ_CONFIG.surpriseChance) {
        winner = winner === 'player' ? 'ai' : 'player';
        surpriseTriggered = true;
      }
    }

    if (winner === 'player') {
      this.stats.blitzWon += 1;
      this.armAngle = clamp(this.armAngle + 8 * tuning.armSpeed, -90, 90);
      this.p1CrankPower = 0.35; // momentum head-start into Hook crank!
      this.p2CrankPower = 0.08;
    } else {
      this.p2Stats.blitzWon += 1;
      this.armAngle = clamp(this.armAngle - 8 * tuning.armSpeed, -90, 90);
      this.p2CrankPower = 0.35;
      this.p1CrankPower = 0.08;
    }

    // Activate ~3.5s HOOK counter-rotating cranking phase!
    this.hookCrankActive = true;
    this.hookCrankDuration = BLITZ_CONFIG.hookCrankDuration;
    this.hookCrankTimer = BLITZ_CONFIG.hookCrankDuration;
    this.hookCrankWinner = winner;
    this.prevAtkPos = { ...this.atkPos };
    this.prevDefPos = { ...this.defPos };
    this.prevAiAtkPos = { ...this.aiAtkPos };
    this.prevAiDefPos = { ...this.aiDefPos };

    const fairNote = this.onlineRole === 'p1' ? ` (RTT/2 fair: ${Math.round((ev.p1Rtt || 0) / 2)}ms vs ${Math.round((ev.p2Rtt || 0) / 2)}ms)` : '';
    const subLine = `${p1Adj}ms vs ${p2Adj}ms${fairNote}`;

    if (surpriseTriggered) {
      sound.playBlitzSurprise();
      this.blitzBanner = {
        text: winner === 'player' ? '🍀 GLÜCKS-GRIFF! DU GEWINNST!' : '🍀 ÜBERRASCHUNG! GEGNER SCHNAPPT!',
        sub: `20% Überraschung bei knappem Duell · ${subLine}`,
        color: '#fde047',
        life: 2.3,
        maxLife: 2.3
      };
      this._pushStamp('GLÜCK!', '#fde047', '20% ÜBERRASCHUNG');
      this._emitGuestEvent({ kind: 'sound', name: 'blitzSurprise' });
      this._emitGuestEvent({
        kind: 'blitzBanner',
        text: winner === 'ai' ? '🍀 GLÜCKS-GRIFF! DU GEWINNST!' : '🍀 ÜBERRASCHUNG! GEGNER SCHNAPPT!',
        sub: subLine,
        color: '#fde047'
      });
    } else {
      sound.playCounterSuccess();
      this.blitzBanner = {
        text: winner === 'player' ? 'HOOK-WECHSEL! ↻ LINKS · ↺ RECHTS!' : 'GEGNER HOLT GRIFF! GEGENKURBELN!',
        sub: subLine,
        color: winner === 'player' ? '#c084fc' : '#f87171',
        life: 2.2,
        maxLife: 2.2
      };
      this._pushStamp('HOOK!', '#c084fc', '↻ LINKS / ↺ RECHTS');
      this._emitGuestEvent({ kind: 'sound', name: 'blitzStart' });
      this._emitGuestEvent({
        kind: 'blitzBanner',
        text: winner === 'ai' ? 'HOOK-WECHSEL! ↻ LINKS · ↺ RECHTS!' : 'GEGNER HOLT GRIFF! GEGENKURBELN!',
        sub: subLine,
        color: winner === 'ai' ? '#c084fc' : '#f87171'
      });
    }

    this.blitzEvent = null;
    this.blitzNextTimer = this._rand(BLITZ_CONFIG.intervalMin, BLITZ_CONFIG.intervalMax);
  }

  // --- PLAYER 1 (LOCAL / HOST) ACTIONS ---
  triggerPlayerAttack(moveId, tuning) {
    if (this.finished || this.mode !== 'level2' || this.onlineRole === 'p2') return false;
    if (!getEnabledMoveIds(this.mode, tuning).includes(moveId)) return false;
    const def = MOVES[moveId];
    if (!def) return false;
    if (this.playerMoveCooldown > 0 || this.outgoingMove || this.p2IncomingMove) return false;
    if (this.playerExhaustTimer > 0) {
      this._callout('ERSCHÖPFT!', 'left', '#f59e0b');
      return false;
    }

    const p1Role = getEffectiveRoleStats(this.mode, tuning, 'player');
    const cost = (def.cost * tuning.staminaCost) / Math.sqrt(p1Role.staminaMult);
    if (this.playerStamina < cost) {
      this._callout('ZU WENIG AUSDAUER', 'left', '#f59e0b');
      return false;
    }

    this.playerStamina = Math.max(0, this.playerStamina - cost);
    this.playerMoveCooldown = 0.85;
    sound.playMoveLaunch();
    this._ripple('left', this.atkPos.x, this.atkPos.y, def.color);

    if (this.onlineRole === 'p1') {
      const p2Role = getEffectiveRoleStats(this.mode, tuning, 'ai');
      const grace = (this.aiUnderdogActive ? 0.10 : 0) + 0.10;
      const dur = clamp(tuning.counterWindow * p2Role.counterWinMult + grace, 0.45, 1.65);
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
    const p1Role = getEffectiveRoleStats(this.mode, tuning, 'player');

    if (this.incomingMove) {
      if (this.incomingMove.type === counterMoveId) {
        const def = MOVES[counterMoveId];
        this.incomingMove = null;
        this.stats.countersLanded += 1;
        this.aiStamina = Math.max(0, this.aiStamina - 0.26);

        const gripScale = 0.60 + 0.40 * this.myTrackQuality;
        const pushGain = 17 * gripScale * tuning.armSpeed * p1Role.counterPushMult;
        this.armAngle = clamp(this.armAngle + pushGain, -90, 90);
        this.armVel += 22 * gripScale;

        this.hitstop = 0.08;
        this.speedlinesTimer = 0.25;
        this.speedlinesColor = def.color;
        this.bwFlashTimer = 0.15;
        this.shake = 13;
        this.handImpactType = 'counter';
        this.handImpactTimer = 0.48;

        sound.playCounterSuccess();
        this._burst('right', this.defPos.x, this.defPos.y, '#fbbf24', 22);
        this._burst('center', 0, 0, def.color, 18);
        this._ripple('right', this.defPos.x, this.defPos.y, '#22c55e');
        const pct = Math.round(gripScale * 100);
        this._callout(`KONTER! (${pct}%)`, 'right', '#22c55e');
        this._pushStamp('KONTER!', '#22c55e', `${pct}% GRIFF`);

        this._emitGuestEvent({ kind: 'impact', sound: 'hit', shake: 12, speedColor: '#ef4444', callout: 'GEKONTERT!', side: 'left', color: '#ef4444', stamp: 'GEKONTERT!' });
        return 'success';
      } else {
        const hitMove = this.incomingMove;
        this.incomingMove = null;
        this.stats.wrongCounters += 1;
        this._callout('FALSCHER KONTER!', 'right', '#ef4444');
        this._pushStamp('FEHL-KONTER!', '#ef4444');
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

    const p1Role = getEffectiveRoleStats(this.mode, tuning, 'player');
    const cost = (0.22 * tuning.staminaCost) / Math.sqrt(p1Role.staminaMult);
    if (this.playerStamina < cost) {
      this._callout('ZU WENIG AUSDAUER', 'right', '#f59e0b');
      return false;
    }

    this.playerStamina = Math.max(0, this.playerStamina - cost);
    this.playerBoostTimer = 0.42;
    this.boostCooldown = 0.72;
    this.stats.boostsUsed += 1;
    sound.playBoost();
    this._ripple('right', this.defPos.x, this.defPos.y, '#fbbf24');
    this._callout('SLIP-BOOST!', 'right', '#fbbf24');
    return true;
  }

  // --- PLAYER 2 (ONLINE GUEST) ACTIONS ---
  triggerRemoteAttack(moveId, tuning) {
    if (this.finished || this.mode !== 'level2' || this.onlineRole !== 'p1') return false;
    if (!getEnabledMoveIds(this.mode, tuning).includes(moveId)) return false;
    const def = MOVES[moveId];
    if (!def) return false;
    if (this.aiMoveCooldown > 0 || this.incomingMove) return false;
    if (this.aiExhaustTimer > 0) {
      this._emitGuestEvent({ kind: 'callout', text: 'ERSCHÖPFT!', side: 'left', color: '#f59e0b' });
      return false;
    }

    const p2Role = getEffectiveRoleStats(this.mode, tuning, 'ai');
    const p1Role = getEffectiveRoleStats(this.mode, tuning, 'player');
    const cost = (def.cost * tuning.staminaCost) / Math.sqrt(p2Role.staminaMult);
    if (this.aiStamina < cost) {
      this._emitGuestEvent({ kind: 'callout', text: 'ZU WENIG AUSDAUER', side: 'left', color: '#f59e0b' });
      return false;
    }

    this.aiStamina = Math.max(0, this.aiStamina - cost);
    this.aiMoveCooldown = 0.85;
    const grace = (this.underdogActive ? 0.10 : 0) + 0.10;
    const dur = clamp(tuning.counterWindow * p1Role.counterWinMult + grace, 0.45, 1.65);
    this.incomingMove = { type: moveId, timer: dur, duration: dur };
    sound.playWarning();
    this._emitGuestEvent({ kind: 'sound', name: 'moveLaunch' });
    this._emitGuestEvent({ kind: 'ripple', side: 'left', color: def.color });
    return true;
  }

  triggerRemoteCounter(counterMoveId, tuning) {
    if (this.finished || this.mode !== 'level2' || this.onlineRole !== 'p1') return false;
    const p2Role = getEffectiveRoleStats(this.mode, tuning, 'ai');

    if (this.p2IncomingMove) {
      if (this.p2IncomingMove.type === counterMoveId) {
        const def = MOVES[counterMoveId];
        this.p2IncomingMove = null;
        this.outgoingMove = null;
        this.p2Stats.countersLanded += 1;
        this.playerStamina = Math.max(0, this.playerStamina - 0.26);

        const gripScale = 0.60 + 0.40 * this.aiTrackQuality;
        const pushGain = 17 * gripScale * tuning.armSpeed * p2Role.counterPushMult;
        this.armAngle = clamp(this.armAngle - pushGain, -90, 90);
        this.armVel -= 22 * gripScale;

        this.hitstop = 0.08;
        this.speedlinesTimer = 0.24;
        this.speedlinesColor = '#ef4444';
        this.bwFlashTimer = 0.15;
        this.shake = 13;
        this.handImpactType = 'counter';
        this.handImpactTimer = 0.45;

        sound.playHitOrWrongCounter();
        this._burst('left', this.aiDefPos.x, this.aiDefPos.y, '#ef4444', 18);
        this._callout('GEKONTERT!', 'left', '#ef4444');
        this._pushStamp('GEKONTERT!', '#ef4444');

        const pct = Math.round(gripScale * 100);
        this._emitGuestEvent({
          kind: 'impact', sound: 'counter', shake: 13, speedColor: def.color,
          callout: `KONTER! (${pct}%)`, side: 'right', color: '#22c55e', stamp: 'KONTER!'
        });
        return 'success';
      } else {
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

  _resolveHitOnP2(move, tuning, fromWrongCounter = false) {
    const def = MOVES[move.type];
    const p1Role = getEffectiveRoleStats(this.mode, tuning, 'player');
    const p2Role = getEffectiveRoleStats(this.mode, tuning, 'ai');
    const pwrScale = p1Role.movePowerMult / Math.sqrt(p2Role.toughnessMult);

    this.stats.movesLanded += 1;
    this.handImpactType = move.type;
    this.handImpactTimer = 0.50;

    if (move.type === 'toproll') {
      const dirX = this.atkPos.x >= 0 ? -1 : 1;
      const dirY = this.atkPos.y >= 0 ? -1 : 1;
      this.aiDefVel.x += dirX * 5.8 * pwrScale;
      this.aiDefVel.y += dirY * 5.2 * pwrScale;
      this.armAngle = clamp(this.armAngle + 6 * tuning.armSpeed * pwrScale, -90, 90);
      this.hitstop = 0.065;
      this.speedlinesTimer = 0.22;
      this.speedlinesColor = def.color;
      this.bwFlashTimer = 0.14;
      this.shake = 10;
      sound.playOwnMoveHit();
      this._burst('left', this.aiDefPos.x, this.aiDefPos.y, def.color, 18);
      this._callout('WEGSTOSS!', 'left', def.color);
      this._pushStamp('WEG!', def.color, 'TOPROLL');
      this._emitGuestEvent({ kind: 'impact', sound: 'hit', shake: 12, speedColor: '#ef4444', callout: fromWrongCounter ? null : 'WEGGESTOSSEN!', side: 'right', color: '#ef4444', stamp: 'WEG!' });
    } else if (move.type === 'hook') {
      this.aiGlueTimer = 2.8 * (0.85 + 0.15 * p1Role.movePowerMult);
      this.shake = 6;
      sound.playGlue();
      this._ripple('left', this.aiDefPos.x, this.aiDefPos.y, def.color);
      this._burst('left', this.aiDefPos.x, this.aiDefPos.y, def.color, 14);
      this._callout('KLEBRIG!', 'left', def.color);
      this._pushStamp('HOOK!', def.color, 'KLEBRIG');
      this._emitGuestEvent({ kind: 'impact', sound: 'hit', shake: 8, speedColor: def.color, callout: fromWrongCounter ? null : 'KLEBRIG!', side: 'right', color: def.color, stamp: 'KLEBRIG!' });
    } else if (move.type === 'hit') {
      const degGain = Math.round(18 * tuning.armSpeed * pwrScale);
      this.armAngle = clamp(this.armAngle + degGain, -90, 90);
      this.armVel += 20 * pwrScale;
      this.hitstop = 0.08;
      this.speedlinesTimer = 0.27;
      this.speedlinesColor = def.color;
      this.bwFlashTimer = 0.16;
      this.shake = 15;
      sound.playOwnMoveHit();
      this._burst('left', this.atkPos.x, this.atkPos.y, def.color, 22);
      this._burst('center', 0, 0, '#fbbf24', 18);
      this._callout(`THE HIT! +${degGain}°`, 'left', '#22c55e');
      this._pushStamp('BAM!', '#fbbf24', `THE HIT +${degGain}°`);
      this._emitGuestEvent({ kind: 'impact', sound: 'hit', shake: 14, speedColor: '#ef4444', callout: fromWrongCounter ? null : `THE HIT! -${degGain}°`, side: 'right', color: '#ef4444', stamp: 'BAM!' });
    }
  }

  _resolveSoloOutgoingMove(move, tuning) {
    const aiCounterChance = move.type === 'hit' ? this.diff.aiCounterChance * 1.15 : this.diff.aiCounterChance;
    const aiCounters = this.aiStamina > 0.16 && Math.random() < aiCounterChance;
    if (aiCounters) {
      const p2Role = getEffectiveRoleStats(this.mode, tuning, 'ai');
      const penalty = (move.type === 'hit' ? 15 : 10) * p2Role.counterPushMult;
      this.armAngle = clamp(this.armAngle - penalty * tuning.armSpeed, -90, 90);
      this.shake = 10;
      this.hitstop = 0.06;
      this.bwFlashTimer = 0.13;
      this.speedlinesTimer = 0.20;
      this.speedlinesColor = '#ef4444';
      sound.playHitOrWrongCounter();
      this._burst('left', this.aiDefPos.x, this.aiDefPos.y, '#ef4444', 16);
      this._callout('GEKONTERT!', 'left', '#ef4444');
      this._pushStamp('BLOCK!', '#ef4444');
      return;
    }
    this._resolveHitOnP2(move, tuning, false);
  }

  _triggerAiMove(tuning) {
    if (this.mode !== 'level2' || this.incomingMove || this.aiStamina < 0.25) return;
    const pool = getEnabledMoveIds(this.mode, tuning);
    if (pool.length === 0) return;
    const chosenId = pool[Math.floor(Math.random() * pool.length)];
    const def = MOVES[chosenId];

    const p1Role = getEffectiveRoleStats(this.mode, tuning, 'player');
    this.aiStamina = Math.max(0, this.aiStamina - def.cost);
    const grace = this.underdogActive ? 0.10 : 0;
    const dur = clamp(tuning.counterWindow * p1Role.counterWinMult + grace, 0.45, 1.65);
    this.incomingMove = { type: chosenId, timer: dur, duration: dur };
    sound.playWarning();
  }

  _resolveIncomingHitForP1(hit, tuning, fromWrongCounter = false) {
    const def = MOVES[hit.type];
    const p2Role = getEffectiveRoleStats(this.mode, tuning, 'ai');
    const p1Role = getEffectiveRoleStats(this.mode, tuning, 'player');
    const pwrScale = p2Role.movePowerMult / Math.sqrt(p1Role.toughnessMult);

    this.p2Stats.movesLanded += 1;
    this.shake = 13;
    this.hitstop = 0.07;
    this.bwFlashTimer = 0.15;
    this.speedlinesTimer = 0.23;
    this.speedlinesColor = '#ef4444';
    this.handImpactType = hit.type;
    this.handImpactTimer = 0.46;
    sound.playHitOrWrongCounter();

    if (hit.type === 'toproll') {
      const dirX = this.aiAtkPos.x >= 0 ? -1 : 1;
      const dirY = this.aiAtkPos.y >= 0 ? -1 : 1;
      this.defVel.x += dirX * 5.8 * pwrScale;
      this.defVel.y += dirY * 5.0 * pwrScale;
      this.armAngle = clamp(this.armAngle - 6 * tuning.armSpeed * pwrScale, -90, 90);
      this._burst('right', this.defPos.x, this.defPos.y, def.color, 18);
      if (!fromWrongCounter) this._callout('WEGGESTOSSEN!', 'right', '#ef4444');
      this._pushStamp('WEG!', '#ef4444');
      this._emitGuestEvent({ kind: 'impact', sound: 'ownHit', shake: 9, speedColor: def.color, callout: 'WEGSTOSS!', side: 'left', color: def.color, stamp: 'WEG!' });
    } else if (hit.type === 'hook') {
      this.playerGlueTimer = 2.8 * (0.85 + 0.15 * p2Role.movePowerMult);
      this._ripple('right', this.defPos.x, this.defPos.y, def.color);
      this._burst('right', this.defPos.x, this.defPos.y, def.color, 14);
      if (!fromWrongCounter) this._callout('KLEBRIG!', 'right', def.color);
      this._pushStamp('KLEBRIG!', def.color);
      this._emitGuestEvent({ kind: 'impact', sound: 'glue', shake: 6, speedColor: def.color, callout: 'KLEBRIG!', side: 'left', color: def.color, stamp: 'HOOK!' });
    } else {
      const degLoss = Math.round(18 * tuning.armSpeed * pwrScale);
      this.armAngle = clamp(this.armAngle - degLoss, -90, 90);
      this.armVel -= 18 * pwrScale;
      this._burst('right', this.aiAtkPos.x, this.aiAtkPos.y, '#ef4444', 20);
      this._burst('center', 0, 0, '#ef4444', 18);
      if (!fromWrongCounter) this._callout(`THE HIT! -${degLoss}°`, 'right', '#ef4444');
      this._pushStamp('KNACK!', '#ef4444', `-${degLoss}°`);
      this._emitGuestEvent({ kind: 'impact', sound: 'ownHit', shake: 13, speedColor: def.color, callout: `THE HIT! +${degLoss}°`, side: 'left', color: '#22c55e', stamp: 'BAM!' });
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
      p1ax: r3(this.atkPos.x), p1ay: r3(this.atkPos.y),
      p1dx: r3(this.defPos.x), p1dy: r3(this.defPos.y), p1dvx: r3(this.defVel.x), p1dvy: r3(this.defVel.y),
      p2ax: r3(this.aiAtkPos.x), p2ay: r3(this.aiAtkPos.y),
      p2dx: r3(this.aiDefPos.x), p2dy: r3(this.aiDefPos.y), p2dvx: r3(this.aiDefVel.x), p2dvy: r3(this.aiDefVel.y),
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
      // Vision module sync
      p2bl: r3(this.aiBlindedTimer),
      p2bcd: r3(this.aiBlindCooldown),
      hc: this.hookCrankActive ? 1 : 0,
      hct: r3(this.hookCrankTimer),
      p1cp: r3(this.p1CrankPower),
      p2cp: r3(this.p2CrankPower),
      bz: this.blitzEvent ? { rem: r3(Math.max(0, this.blitzEvent.duration - (this.time - this.blitzEvent.startTime))), d: r3(this.blitzEvent.duration), tapped: this.blitzEvent.p2TapMs !== null ? 1 : 0 } : null,
      cgo: this.centerGateAiOpen ? 1 : 0,
      ro: this.aiRingOutActive ? 1 : 0,
      hi: this.handImpactType,
      hit: r3(this.handImpactTimer),
      fin: this.finished ? (this.winner === 'player' ? 'p1' : 'p2') : null,
      st: this.p2Stats
    };
  }

  applyGuestSnapshot(snap, events, nowMs, tuning) {
    if (this.onlineRole !== 'p2' || !snap) return;

    this.time = snap.t;
    this.armAngle = -snap.ang;
    this.armVel = -snap.av;
    this.playerStamina = snap.p2s;
    this.aiStamina = snap.p1s;

    const lerp = 0.58;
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
    this.playerBlindedTimer = snap.p2bl || 0;
    this.playerBlindCooldown = snap.p2bcd || 0;
    this.hookCrankActive = !!snap.hc;
    this.hookCrankTimer = snap.hct || 0;
    this.p1CrankPower = snap.p2cp || 0;
    this.p2CrankPower = snap.p1cp || 0;
    this.blitzEvent = snap.bz ? { active: true, rem: snap.bz.rem, duration: snap.bz.d, p1TapMs: snap.bz.tapped ? 1 : null } : null;
    this.centerGatePlayerOpen = !!snap.cgo;
    this.playerRingOutActive = !!snap.ro;
    this.handImpactType = snap.hi;
    this.handImpactTimer = snap.hit;

    // Guest local Sonar-Pop visibility sync
    this._updateSonarVisibility(tuning, 0.016, false);

    const dxErr = this.aiAtkPos.x - this.defPos.x;
    const dyErr = this.aiAtkPos.y - this.defPos.y;
    this.myTrackErr = Math.hypot(dxErr, dyErr);
    this.myTrackQuality = clamp(1 - this.myTrackErr / 0.85, 0, 1);
    this.dangerAngle = Math.atan2(dyErr, dxErr);
    this.dangerIntensity = this.kingsMoveActive ? 0.25 : clamp((this.myTrackErr - 0.30) / 0.50, 0, 1);
    if (!this.finished) {
      sound.updateDistanceTension(this.myTrackErr, nowMs, 1 - this.redDotAlpha);
    }

    if (snap.st) this.stats = { ...snap.st };

    if (Array.isArray(events)) {
      for (const ev of events) {
        if (ev.kind === 'sound') this._playSoundByName(ev.name);
        else if (ev.kind === 'callout' && ev.text) this._callout(ev.text, ev.side || 'right', ev.color || '#f8fafc');
        else if (ev.kind === 'ripple') {
          const p = ev.side === 'left' ? this.atkPos : this.defPos;
          this._ripple(ev.side || 'right', p.x, p.y, ev.color || '#38bdf8');
        } else if (ev.kind === 'stamp') {
          this._pushStamp(ev.text, ev.color || '#fde047', ev.sub || '');
        } else if (ev.kind === 'blitzBanner') {
          this.blitzBanner = { text: ev.text, sub: ev.sub || '', color: ev.color || '#fde047', life: 2.3, maxLife: 2.3 };
        } else if (ev.kind === 'impact') {
          this._playSoundByName(ev.sound);
          this.shake = Math.max(this.shake, ev.shake || 10);
          this.speedlinesTimer = 0.24;
          this.speedlinesColor = ev.speedColor || '#fbbf24';
          this.bwFlashTimer = 0.15;
          const p = ev.side === 'left' ? this.atkPos : this.defPos;
          this._burst(ev.side || 'right', p.x, p.y, ev.color || '#fbbf24', 18);
          if (ev.callout) this._callout(ev.callout, ev.side || 'right', ev.color || '#fbbf24');
          if (ev.stamp) this._pushStamp(ev.stamp, ev.color || '#fbbf24');
        }
      }
    }

    if (!this.finished && snap.fin) {
      this.finished = true;
      this.winner = snap.fin === 'p2' ? 'player' : 'ai';
      this.speedlinesTimer = 0.5;
      this.speedlinesColor = this.winner === 'player' ? '#22c55e' : '#ef4444';
      this.bwFlashTimer = 0.20;
      this.shake = 18;
      this._pushStamp(this.winner === 'player' ? 'PIN!' : 'K.O.!', this.speedlinesColor, this.winner === 'player' ? 'SIEG!' : 'NIEDERLAGE');
      if (this.winner === 'player') sound.playWin();
      else sound.playLose();
      this._burst('center', 0, 0, this.speedlinesColor, 32);
    }
  }

  _playSoundByName(name) {
    if (name === 'warning') sound.playWarning();
    else if (name === 'moveLaunch') sound.playMoveLaunch();
    else if (name === 'ownHit') sound.playOwnMoveHit();
    else if (name === 'glue') sound.playGlue();
    else if (name === 'counter') sound.playCounterSuccess();
    else if (name === 'hit') sound.playHitOrWrongCounter();
    else if (name === 'boost') sound.playBoost();
    else if (name === 'blind') sound.playBlindFeint();
    else if (name === 'blitzStart') sound.playBlitzStart();
    else if (name === 'blitzSurprise') sound.playBlitzSurprise();
  }

  // Updates Sonar-Pop / Blind-Finte dot alpha + echo ring
  _updateSonarVisibility(tuning, dt, allowSound = true) {
    if (this.sonarEcho) {
      this.sonarEcho.life -= dt;
      if (this.sonarEcho.life <= 0) this.sonarEcho = null;
    }

    if (this.mode !== 'level2' || !tuning || tuning.sonarMode === 'off') {
      this.redDotAlpha = 1.0;
      return;
    }

    if (tuning.sonarMode === 'persistent') {
      const cycleIdx = Math.floor(this.time / SONAR_CYCLE.period);
      const phase = this.time % SONAR_CYCLE.period;
      if (cycleIdx !== this._lastSonarCycleIdx) {
        this._lastSonarCycleIdx = cycleIdx;
        this.sonarEcho = { x: this.aiAtkPos.x, y: this.aiAtkPos.y, life: 0.72, maxLife: 0.72 };
        if (allowSound) sound.playSonarPop();
      }
      if (phase <= SONAR_CYCLE.visibleDur) {
        this.redDotAlpha = 1.0;
      } else if (phase <= SONAR_CYCLE.visibleDur + SONAR_CYCLE.fadeDur) {
        const f = (phase - SONAR_CYCLE.visibleDur) / SONAR_CYCLE.fadeDur;
        this.redDotAlpha = clamp(1.0 - f * 0.94, 0.06, 1.0);
      } else {
        this.redDotAlpha = 0.06;
      }
      return;
    }

    // sonarMode === 'move': visible unless hit by a Blind-Finte!
    if (this.playerBlindedTimer > 0) {
      if (this.time - this._lastBlindPingT >= 0.80) {
        this._lastBlindPingT = this.time;
        this.sonarEcho = { x: this.aiAtkPos.x, y: this.aiAtkPos.y, life: 0.56, maxLife: 0.56 };
        if (allowSound) sound.playSonarPop();
      }
      const pingAge = this.time - this._lastBlindPingT;
      this.redDotAlpha = pingAge < 0.22 ? 0.65 - pingAge * 2.2 : 0.06;
    } else {
      this.redDotAlpha = 1.0;
    }
  }

  // --- MAIN PHYSICS STEP ---
  step(dt, tuning, nowMs) {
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

    const p1Role = getEffectiveRoleStats(this.mode, tuning, 'player');
    const p2Role = getEffectiveRoleStats(this.mode, tuning, 'ai');

    // Decay timers
    if (this.playerBoostTimer > 0) this.playerBoostTimer = Math.max(0, this.playerBoostTimer - dt);
    if (this.boostCooldown > 0) this.boostCooldown = Math.max(0, this.boostCooldown - dt);
    if (this.playerGlueTimer > 0) this.playerGlueTimer = Math.max(0, this.playerGlueTimer - dt);
    if (this.playerMoveCooldown > 0) this.playerMoveCooldown = Math.max(0, this.playerMoveCooldown - dt);
    if (this.playerExhaustTimer > 0) this.playerExhaustTimer = Math.max(0, this.playerExhaustTimer - dt);
    if (this.wrongCounterLockTimer > 0) this.wrongCounterLockTimer = Math.max(0, this.wrongCounterLockTimer - dt);
    if (this.playerBlindedTimer > 0) this.playerBlindedTimer = Math.max(0, this.playerBlindedTimer - dt);
    if (this.playerBlindCooldown > 0) this.playerBlindCooldown = Math.max(0, this.playerBlindCooldown - dt);
    if (this.playerHypeTimer > 0) this.playerHypeTimer = Math.max(0, this.playerHypeTimer - dt);

    if (this.aiBoostTimer > 0) this.aiBoostTimer = Math.max(0, this.aiBoostTimer - dt);
    if (this.aiBoostCooldown > 0) this.aiBoostCooldown = Math.max(0, this.aiBoostCooldown - dt);
    if (this.aiGlueTimer > 0) this.aiGlueTimer = Math.max(0, this.aiGlueTimer - dt);
    if (this.aiMoveCooldown > 0) this.aiMoveCooldown = Math.max(0, this.aiMoveCooldown - dt);
    if (this.aiExhaustTimer > 0) this.aiExhaustTimer = Math.max(0, this.aiExhaustTimer - dt);
    if (this.aiWrongCounterLockTimer > 0) this.aiWrongCounterLockTimer = Math.max(0, this.aiWrongCounterLockTimer - dt);
    if (this.aiBlindedTimer > 0) this.aiBlindedTimer = Math.max(0, this.aiBlindedTimer - dt);
    if (this.aiBlindCooldown > 0) this.aiBlindCooldown = Math.max(0, this.aiBlindCooldown - dt);
    if (this.aiHypeTimer > 0) this.aiHypeTimer = Math.max(0, this.aiHypeTimer - dt);

    if (this.blitzBanner) {
      this.blitzBanner.life -= dt;
      if (this.blitzBanner.life <= 0) this.blitzBanner = null;
    }

    // Store previous positions for Hook angular crank velocity
    this.prevAtkPos.x = this.atkPos.x; this.prevAtkPos.y = this.atkPos.y;
    this.prevDefPos.x = this.defPos.x; this.prevDefPos.y = this.defPos.y;
    this.prevAiAtkPos.x = this.aiAtkPos.x; this.prevAiAtkPos.y = this.aiAtkPos.y;
    this.prevAiDefPos.x = this.aiDefPos.x; this.prevAiDefPos.y = this.aiDefPos.y;

    // --- Module 3: Blitz-Event Scheduling (Ebene 2 + blitzMode !== 'off') ---
    if (this.mode === 'level2' && tuning.blitzMode !== 'off') {
      if (this.blitzEvent && !this.blitzEvent.resolved) {
        const elapsedMs = nowMs - this.blitzEvent.startMs;
        if (this.onlineRole === 'solo' && elapsedMs >= this._aiBlitzTargetMs && this.blitzEvent.p2TapMs === null) {
          this.blitzEvent.p2TapMs = Math.round(this._aiBlitzTargetMs);
          this._resolveBlitzEvent(tuning);
        } else if (elapsedMs >= this.blitzEvent.duration * 1000) {
          this._resolveBlitzEvent(tuning);
        }
      } else if (!this.hookCrankActive && !this.incomingMove && !this.outgoingMove) {
        this.blitzNextTimer -= dt;
        if (this.blitzNextTimer <= 0) {
          this._startBlitzEvent(tuning, nowMs);
        }
      }
    }

    // --- Move timers (Solo vs Online Host) ---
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
      if (this.outgoingMove) {
        this.outgoingMove.timer -= dt;
        if (this.outgoingMove.timer <= 0) {
          const m = this.outgoingMove;
          this.outgoingMove = null;
          this._resolveSoloOutgoingMove(m, tuning);
        }
      }
      if (this.mode === 'level2' && !this.hookCrankActive) {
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

        // AI Blind-Finte (when sonarMode === 'move')
        if (tuning.sonarMode === 'move' && this.playerBlindedTimer <= 0) {
          this.aiNextBlindTimer -= dt;
          if (this.aiNextBlindTimer <= 0) {
            this.aiNextBlindTimer = this._rand(6.2, 9.5);
            this.playerBlindedTimer = BLIND_FEINT.duration;
            this._lastBlindPingT = this.time;
            this.sonarEcho = { x: this.aiAtkPos.x, y: this.aiAtkPos.y, life: 0.65, maxLife: 0.65 };
            sound.playBlindFeint();
            this._callout('GEBLENDET!', 'right', '#94a3b8');
            this._pushStamp('BLIND!', '#94a3b8', 'SONAR-FINTE');
          }
        }
      }
    }

    const visc = clamp(tuning.viscosity, 0.45, 2.2);
    const p1ExhaustMult = this.playerExhaustTimer > 0 ? 0.54 : 1.0;
    const p2ExhaustMult = this.aiExhaustTimer > 0 ? 0.54 : 1.0;
    const p1Hype = this.playerHypeTimer > 0 ? this.playerHypePower : 1.0;
    const p2Hype = this.aiHypeTimer > 0 ? this.aiHypePower : 1.0;

    // 1. P1 Attack (Left - viscous)
    const atkPull = (16.5 / visc) * p1ExhaustMult * (this.hookCrankActive ? 1.35 : 1.0);
    this.atkVel.x += ((this.atkTarget.x - this.atkPos.x) * atkPull - this.atkVel.x * 5.4) * dt;
    this.atkVel.y += ((this.atkTarget.y - this.atkPos.y) * atkPull - this.atkVel.y * 5.4) * dt;
    this.atkPos.x += this.atkVel.x * dt;
    this.atkPos.y += this.atkVel.y * dt;
    const cAtk = clampToCircle(this.atkPos.x, this.atkPos.y, 0.88);
    this.atkPos.x = cAtk.x; this.atkPos.y = cAtk.y;

    // 2. P2 / AI Defense (Left arena - drops sharply if blinded by P1!)
    const p2GlueMult = this.aiGlueTimer > 0 ? 0.30 : 1.0;
    const aiBlindPenalty = this.aiBlindedTimer > 0 ? 0.44 : 1.0;
    if (this.onlineRole === 'p1') {
      const p2BoostMult = this.aiBoostTimer > 0 ? 3.3 : 1.0;
      const p2DefPull = (17.8 / visc) * p2BoostMult * p2GlueMult * p2ExhaustMult * (this.hookCrankActive ? 1.35 : 1.0);
      const p2DefDamp = this.aiBoostTimer > 0 ? 6.4 : 5.2;
      this.aiDefVel.x += ((this.aiDefTarget.x - this.aiDefPos.x) * p2DefPull - this.aiDefVel.x * p2DefDamp) * dt;
      this.aiDefVel.y += ((this.aiDefTarget.y - this.aiDefPos.y) * p2DefPull - this.aiDefVel.y * p2DefDamp) * dt;
    } else {
      const aiDefPull = (13.8 / visc) * this.diff.aiTrackSkill * p2GlueMult * aiBlindPenalty;
      const wobAmt = this.aiBlindedTimer > 0 ? 0.32 : 0.08;
      const wobX = Math.sin(this.time * 2.8) * wobAmt;
      const wobY = Math.cos(this.time * 2.2) * wobAmt;
      this.aiDefVel.x += (((this.atkPos.x + wobX) - this.aiDefPos.x) * aiDefPull - this.aiDefVel.x * 5.0) * dt;
      this.aiDefVel.y += (((this.atkPos.y + wobY) - this.aiDefPos.y) * aiDefPull - this.aiDefVel.y * 5.0) * dt;
    }
    this.aiDefPos.x += this.aiDefVel.x * dt;
    this.aiDefPos.y += this.aiDefVel.y * dt;
    const cAiDef = clampToCircle(this.aiDefPos.x, this.aiDefPos.y, 0.90);
    this.aiDefPos.x = cAiDef.x; this.aiDefPos.y = cAiDef.y;

    // 3. P2 / AI Attack (Right arena red dot!)
    if (this.onlineRole === 'p1') {
      const p2AtkPull = (16.5 / visc) * p2ExhaustMult * (this.hookCrankActive ? 1.35 : 1.0);
      this.aiAtkVel.x += ((this.aiAtkTarget.x - this.aiAtkPos.x) * p2AtkPull - this.aiAtkVel.x * 5.4) * dt;
      this.aiAtkVel.y += ((this.aiAtkTarget.y - this.aiAtkPos.y) * p2AtkPull - this.aiAtkVel.y * 5.4) * dt;
    } else {
      this.aiWaypointTimer -= dt;
      if (this.aiWaypointTimer <= 0) {
        this.aiWaypointTimer = this._rand(0.75, 1.55) / this.diff.aiAttackSpeed;
        const a = Math.random() * Math.PI * 2;
        const r = (tuning.ringOutEnabled ? 0.16 : 0.24) + Math.random() * (tuning.ringOutEnabled ? 0.50 : 0.58);
        this.aiAtkTarget = { x: Math.cos(a) * r, y: Math.sin(a) * r };
      }
      const aiAtkPull = (12.8 / visc) * this.diff.aiAttackSpeed;
      this.aiAtkVel.x += ((this.aiAtkTarget.x - this.aiAtkPos.x) * aiAtkPull - this.aiAtkVel.x * 4.8) * dt;
      this.aiAtkVel.y += ((this.aiAtkTarget.y - this.aiAtkPos.y) * aiAtkPull - this.aiAtkVel.y * 4.8) * dt;
    }
    this.aiAtkPos.x += this.aiAtkVel.x * dt;
    this.aiAtkPos.y += this.aiAtkVel.y * dt;
    const cAiAtk = clampToCircle(this.aiAtkPos.x, this.aiAtkPos.y, 0.88);
    this.aiAtkPos.x = cAiAtk.x; this.aiAtkPos.y = cAiAtk.y;

    // 4. P1 Defense Blob (Right arena)
    const p1BoostMult = this.playerBoostTimer > 0 ? 3.3 : 1.0;
    const p1GlueMult = this.playerGlueTimer > 0 ? 0.30 : 1.0;
    const defPull = (17.8 / visc) * p1BoostMult * p1GlueMult * p1ExhaustMult * (this.hookCrankActive ? 1.35 : 1.0);
    const defDamp = this.playerBoostTimer > 0 ? 6.4 : 5.2;
    this.defVel.x += ((this.defTarget.x - this.defPos.x) * defPull - this.defVel.x * defDamp) * dt;
    this.defVel.y += ((this.defTarget.y - this.defPos.y) * defPull - this.defVel.y * defDamp) * dt;
    this.defPos.x += this.defVel.x * dt;
    this.defPos.y += this.defVel.y * dt;
    const cDef = clampToCircle(this.defPos.x, this.defPos.y, 0.90);
    this.defPos.x = cDef.x; this.defPos.y = cDef.y;

    // 5. Stamina & Atem-Kern (modulated by Role Presets & Walkout Hype!)
    this.inAtemKern = Math.hypot(this.atkPos.x, this.atkPos.y) < 0.33;
    const p1Effort = (Math.hypot(this.atkVel.x, this.atkVel.y) * 0.082 + Math.hypot(this.defVel.x, this.defVel.y) * 0.042) * tuning.staminaCost / p1Role.staminaMult;
    const p1Regen = (this.inAtemKern ? 0.21 : 0.105) * (this.underdogActive ? 1.32 : 1.0) * p1Role.staminaMult * p1Hype;
    this.playerStamina = clamp(this.playerStamina + (p1Regen - p1Effort) * dt, 0, 1);

    if (this.playerStamina <= 0.02 && this.playerExhaustTimer <= 0) {
      this.playerExhaustTimer = 1.6;
      this._callout('ERSCHÖPFT!', 'left', '#f59e0b');
    }

    if (this.onlineRole === 'p1') {
      this.aiInAtemKern = Math.hypot(this.aiAtkPos.x, this.aiAtkPos.y) < 0.33;
      const p2Effort = (Math.hypot(this.aiAtkVel.x, this.aiAtkVel.y) * 0.082 + Math.hypot(this.aiDefVel.x, this.aiDefVel.y) * 0.042) * tuning.staminaCost / p2Role.staminaMult;
      const p2Regen = (this.aiInAtemKern ? 0.21 : 0.105) * (this.aiUnderdogActive ? 1.32 : 1.0) * p2Role.staminaMult * p2Hype;
      this.aiStamina = clamp(this.aiStamina + (p2Regen - p2Effort) * dt, 0, 1);
      if (this.aiStamina <= 0.02 && this.aiExhaustTimer <= 0) {
        this.aiExhaustTimer = 1.6;
        this._emitGuestEvent({ kind: 'callout', text: 'ERSCHÖPFT!', side: 'left', color: '#f59e0b' });
      }
    } else {
      this.aiStamina = clamp(this.aiStamina + 0.125 * p2Role.staminaMult * dt, 0, 1);
    }

    // 6. Update Sonar-Pop / Blind-Finte visibility
    this._updateSonarVisibility(tuning, dt, true);

    // 7. Hook Counter-Rotating Crank Phase (~3.5 s!)
    let hookPush = 0;
    this.p1WrongCrank = false;
    if (this.hookCrankActive) {
      this.hookCrankTimer -= dt;
      // Left CW (+angle), Right CCW (-angle)
      const dLeft = signedAngleDelta(this.prevAtkPos.x, this.prevAtkPos.y, this.atkPos.x, this.atkPos.y);
      const dRight = signedAngleDelta(this.prevDefPos.x, this.prevDefPos.y, this.defPos.x, this.defPos.y);

      const cwGain = Math.max(0, dLeft);
      const ccwGain = Math.max(0, -dRight);
      const wrongSpin = Math.max(0, -dLeft) + Math.max(0, dRight);
      if (wrongSpin > 0.10 && (cwGain + ccwGain) < 0.05) {
        this.p1WrongCrank = true;
      }

      const rawP1 = clamp((cwGain + ccwGain) / Math.max(dt, 0.008) / 8.5, 0, 1.5);
      this.p1CrankPower = clamp(this.p1CrankPower * (1 - Math.min(1, dt * 3.0)) + rawP1 * Math.min(1, dt * 5.2), 0, 1);

      if (this.p1CrankPower > 0.18) {
        sound.playCrankTick(this.p1CrankPower, nowMs);
      }

      if (this.onlineRole === 'p1') {
        const dP2L = signedAngleDelta(this.prevAiAtkPos.x, this.prevAiAtkPos.y, this.aiAtkPos.x, this.aiAtkPos.y);
        const dP2R = signedAngleDelta(this.prevAiDefPos.x, this.prevAiDefPos.y, this.aiDefPos.x, this.aiDefPos.y);
        const rawP2 = clamp((Math.max(0, dP2L) + Math.max(0, -dP2R)) / Math.max(dt, 0.008) / 8.5, 0, 1.5);
        this.p2CrankPower = clamp(this.p2CrankPower * (1 - Math.min(1, dt * 3.0)) + rawP2 * Math.min(1, dt * 5.2), 0, 1);
      } else {
        const aiTargetCrank = clamp(0.45 * this.diff.aiCrankSkill + Math.sin(this.time * 4.5) * 0.14, 0.25, 0.92);
        this.p2CrankPower += (aiTargetCrank - this.p2CrankPower) * Math.min(1, dt * 3.5);
      }

      hookPush = (this.p1CrankPower - this.p2CrankPower) * 44 * tuning.armSpeed;

      if (this.hookCrankTimer <= 0) {
        this.hookCrankActive = false;
        this.hookCrankTimer = 0;
        const wonCrank = this.p1CrankPower >= this.p2CrankPower;
        this._callout(wonCrank ? 'KURBEL-SIEG!' : 'GRIFF VERLOREN!', 'left', wonCrank ? '#c084fc' : '#f87171');
        this.p1CrankPower = 0;
        this.p2CrankPower = 0;
      }
    }

    // 8. King's Move Defensive Pocket (Ebene 2 + enabled)
    const kmOn = this.mode === 'level2' && !!tuning.kingsMoveEnabled;
    this.kingsPocketAvailable = kmOn && !this.hookCrankActive && this.armAngle <= -45 && this.playerExhaustTimer <= 0 && this.playerStamina > 0.06;
    const distPocketP1 = Math.hypot(this.defPos.x - KINGS_POCKET.x, this.defPos.y - KINGS_POCKET.y);
    this.kingsMoveActive = this.kingsPocketAvailable && distPocketP1 <= KINGS_POCKET.r;

    if (this.kingsMoveActive) {
      const kmDrain = 0.21 * tuning.staminaCost / p1Role.toughnessMult;
      this.playerStamina = clamp(this.playerStamina - kmDrain * dt, 0, 1);
      if (!this._wasKingsMoveActive) {
        sound.playBoost();
        this._ripple('right', KINGS_POCKET.x, KINGS_POCKET.y, '#fbbf24');
        this._callout("KING'S MOVE!", 'right', '#fbbf24');
        this._pushStamp("KING'S!", '#fde047', 'NOTBREMSE');
      }
      if (Math.random() < 0.30) {
        this.particles.push({
          side: 'right', x: this.defPos.x + (Math.random() - 0.5) * 0.14, y: this.defPos.y + (Math.random() - 0.5) * 0.14,
          vx: (Math.random() - 0.5) * 1.4, vy: -0.8 - Math.random() * 1.0,
          color: '#fbbf24', size: 2.4, life: 0.32, maxLife: 0.32
        });
      }
    }
    this._wasKingsMoveActive = this.kingsMoveActive;

    this.aiKingsMoveActive = false;
    if (this.onlineRole === 'p1' && kmOn && !this.hookCrankActive && this.armAngle >= 45 && this.aiExhaustTimer <= 0 && this.aiStamina > 0.06) {
      const distPocketP2 = Math.hypot(this.aiDefPos.x - KINGS_POCKET.x, this.aiDefPos.y - KINGS_POCKET.y);
      if (distPocketP2 <= KINGS_POCKET.r) {
        this.aiKingsMoveActive = true;
        this.aiStamina = clamp(this.aiStamina - (0.21 * tuning.staminaCost / p2Role.toughnessMult) * dt, 0, 1);
      }
    }

    // 9. Module 4: Mittel-Tor & Aus-Grenze (Ring-Out)
    let extraPush = 0;
    this.centerGatePlayerOpen = false;
    this.centerGatePlayerBlocked = false;
    this.centerGateAiOpen = false;
    this.centerGatePressure = 0;

    if (this.mode === 'level2' && tuning.centerGateEnabled && !this.hookCrankActive) {
      const p1CenterR = Math.hypot(this.atkPos.x, this.atkPos.y);
      const p1CaughtDist = Math.hypot(this.atkPos.x - this.aiDefPos.x, this.atkPos.y - this.aiDefPos.y);
      if (p1CenterR <= CENTER_GATE.r) {
        if (p1CaughtDist > CENTER_GATE.openDist) {
          this.centerGatePlayerOpen = true;
          this.centerGatePressure += 1;
          extraPush += CENTER_GATE.bonusPushDegPerSec * tuning.armSpeed;
          this.stats.gateBonusSec += dt;
          if (!this._wasCenterGateOpen) {
            sound.playGateBonus();
            this._callout('TOR-DRUCK! 🔥', 'left', '#34d399');
          }
        } else if (p1CaughtDist <= CENTER_GATE.blockDist) {
          this.centerGatePlayerBlocked = true;
        }
      }
      this._wasCenterGateOpen = this.centerGatePlayerOpen;

      const p2CenterR = Math.hypot(this.aiAtkPos.x, this.aiAtkPos.y);
      const p2CaughtDist = Math.hypot(this.aiAtkPos.x - this.defPos.x, this.aiAtkPos.y - this.defPos.y);
      if (p2CenterR <= CENTER_GATE.r && p2CaughtDist > CENTER_GATE.openDist) {
        this.centerGateAiOpen = true;
        this.centerGatePressure -= 1;
        extraPush -= CENTER_GATE.bonusPushDegPerSec * tuning.armSpeed;
        this.p2Stats.gateBonusSec += dt;
      }
    }

    this.playerRingOutActive = false;
    this.aiRingOutActive = false;
    if (this.mode === 'level2' && tuning.ringOutEnabled && !this.hookCrankActive) {
      const p1R = Math.hypot(this.atkPos.x, this.atkPos.y);
      if (p1R >= RING_OUT.outR) {
        this.playerRingOutActive = true;
        this.playerRingOutAngle = Math.atan2(this.atkPos.y, this.atkPos.x);
        this.playerStamina = clamp(this.playerStamina - RING_OUT.staminaDrainPerSec * tuning.staminaCost * dt, 0, 1);
        extraPush -= RING_OUT.anglePenaltyPerSec * tuning.armSpeed;
        this.stats.ringOutSec += dt;
        sound.playRingOutBuzz(nowMs);
        if (Math.random() < 0.35) {
          this.particles.push({
            side: 'left', x: this.atkPos.x, y: this.atkPos.y,
            vx: -this.atkPos.x * 1.4 + (Math.random() - 0.5) * 0.8,
            vy: -this.atkPos.y * 1.4 + (Math.random() - 0.5) * 0.8,
            color: '#ef4444', size: 2.5, life: 0.25, maxLife: 0.25
          });
        }
      }
      if (this.onlineRole === 'p1') {
        const p2R = Math.hypot(this.aiAtkPos.x, this.aiAtkPos.y);
        if (p2R >= RING_OUT.outR) {
          this.aiRingOutActive = true;
          this.aiStamina = clamp(this.aiStamina - RING_OUT.staminaDrainPerSec * tuning.staminaCost * dt, 0, 1);
          extraPush += RING_OUT.anglePenaltyPerSec * tuning.armSpeed;
          this.p2Stats.ringOutSec += dt;
        }
      }
    }

    // 10. Tracking Difference -> Arm Angle + Haptics!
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

    sound.updateDistanceTension(this.kingsMoveActive ? 0.36 : myErr, nowMs, 1 - this.redDotAlpha);

    let netPush;
    if (this.hookCrankActive) {
      // During Hook Grip Change, counter-rotating cranking drives the arm strongly!
      netPush = hookPush + (this.aiTrackErr - this.myTrackErr) * 10;
    } else {
      const myPenalty = myErr * myErr * 1.38 + myErr * 0.55;
      const aiPenalty = aiErr * aiErr * 1.38 + aiErr * 0.55;
      netPush = (aiPenalty - myPenalty) * 34 * tuning.armSpeed + extraPush;
    }

    // Apply role toughness & walkout hype multiplier
    if (netPush > 0) {
      netPush *= p1Hype / Math.sqrt(p2Role.toughnessMult);
    } else {
      netPush *= p2Hype / Math.sqrt(p1Role.toughnessMult);
    }

    // King's Move emergency bone-lock brake
    if (this.kingsMoveActive && netPush < 0) netPush *= 0.28;
    if (this.aiKingsMoveActive && netPush > 0) netPush *= 0.28;

    this.armVel += (netPush - this.armVel * 3.8) * dt;
    this.armAngle = clamp(this.armAngle + this.armVel * dt, -90, 90);

    if (Math.abs(this.armAngle) > 52 && Math.random() < 0.22) {
      this.particles.push({
        side: 'center', x: (Math.random() - 0.5) * 0.3, y: (Math.random() - 0.5) * 0.3,
        vx: (Math.random() - 0.5) * 1.6, vy: -0.9 - Math.random() * 1.2,
        color: this.armAngle > 0 ? '#bae6fd' : '#fecaca', size: 2.2, life: 0.36, maxLife: 0.36
      });
    }

    if (this.armAngle >= 89.5) {
      this.armAngle = 90;
      this.finished = true;
      this.winner = 'player';
      this.speedlinesTimer = 0.52;
      this.speedlinesColor = '#22c55e';
      this.bwFlashTimer = 0.20;
      this.shake = 18;
      this._pushStamp('PIN!', '#22c55e', 'SIEG!');
      sound.playWin();
      this._burst('center', 0, 0, '#22c55e', 34);
    } else if (this.armAngle <= -89.5) {
      this.armAngle = -90;
      this.finished = true;
      this.winner = 'ai';
      this.speedlinesTimer = 0.52;
      this.speedlinesColor = '#ef4444';
      this.bwFlashTimer = 0.20;
      this.shake = 18;
      this._pushStamp('K.O.!', '#ef4444', 'NIEDERLAGE');
      sound.playLose();
      this._burst('center', 0, 0, '#ef4444', 34);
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
        side, x, y, vx: Math.cos(a) * sp, vy: Math.sin(a) * sp,
        color, size: 2.2 + Math.random() * 3.4, life: 0.42 + Math.random() * 0.35, maxLife: 0.77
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
