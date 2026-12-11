import { useRef } from 'react';
import { useFrame } from '@react-three/fiber';
import {
  gameState,
  PITCH,
  GAMEPLAY,
  FORMATIONS,
  DIFFICULTIES,
  resetGameState,
} from '../../GameState';
import useGameStore from '../../stores/gameStore';
import { saveMatchResult } from '../../utils/api';
import {
  playPass,
  playKick,
  playTackle,
  playPostClang,
  playWhistle,
  playCrowdRoar,
  speakCommentary,
} from '../../utils/soundEngine';

let frameCount = 0;

function normalize(x, z) {
  const len = Math.sqrt(x * x + z * z);
  if (len === 0) return { x: 0, z: 0 };
  return { x: x / len, z: z / len };
}

function distance(ax, az, bx, bz) {
  const dx = ax - bx;
  const dz = az - bz;
  return Math.sqrt(dx * dx + dz * dz);
}

function clampToPitch(x, z) {
  return {
    x: Math.max(-PITCH.HALF_LENGTH, Math.min(PITCH.HALF_LENGTH, x)),
    z: Math.max(-PITCH.HALF_WIDTH, Math.min(PITCH.HALF_WIDTH, z)),
  };
}

function resetPositionsForKickoff() {
  const players = gameState.players;
  const homeFormation = FORMATIONS[gameState.homeFormation] || FORMATIONS['4-3-3'];
  const awayFormation = FORMATIONS[gameState.awayFormation] || FORMATIONS['4-3-3'];
  const attackingRight = gameState.attackingRight;

  for (let i = 0; i < 11; i++) {
    const f = homeFormation[i];
    const p = players[i];
    const sign = attackingRight ? 1 : -1;
    p.x = f.x * sign;
    p.z = f.z * sign;
    p.homeX = p.x;
    p.homeZ = p.z;
    p.vx = 0;
    p.vz = 0;
    p.hasBall = false;
    p.state = 'idle';
    p.stateTimer = 0;
    p.tackleTimer = 0;
    p.tackleCooldown = 0;
  }

  for (let i = 0; i < 11; i++) {
    const f = awayFormation[i];
    const p = players[i + 11];
    const sign = attackingRight ? -1 : 1;
    p.x = f.x * sign;
    p.z = f.z * sign;
    p.homeX = p.x;
    p.homeZ = p.z;
    p.vx = 0;
    p.vz = 0;
    p.hasBall = false;
    p.state = 'idle';
    p.stateTimer = 0;
    p.tackleTimer = 0;
    p.tackleCooldown = 0;
  }

  gameState.ball.x = 0;
  gameState.ball.y = GAMEPLAY.BALL_RADIUS;
  gameState.ball.z = 0;
  gameState.ball.vx = 0;
  gameState.ball.vy = 0;
  gameState.ball.vz = 0;
  gameState.playerWithBall = null;
}

function findNearestTeammateInCone(playerIdx, facingX, facingZ, cone) {
  const p = gameState.players[playerIdx];
  const isHome = playerIdx < 11;
  const start = isHome ? 0 : 11;
  const end = isHome ? 11 : 22;
  let bestIdx = -1;
  let bestDist = Infinity;

  for (let i = start; i < end; i++) {
    if (i === playerIdx) continue;
    const t = gameState.players[i];
    const dx = t.x - p.x;
    const dz = t.z - p.z;
    const dist = Math.sqrt(dx * dx + dz * dz);
    if (dist < 2 || dist > 55) continue;

    const ndx = dx / dist;
    const ndz = dz / dist;
    const dot = ndx * facingX + ndz * facingZ;
    if (dot > Math.cos(cone)) {
      if (dist < bestDist) {
        bestDist = dist;
        bestIdx = i;
      }
    }
  }
  return bestIdx;
}

function findBestPassTarget(playerIdx, dirX, dirZ) {
  const p = gameState.players[playerIdx];
  const isHome = playerIdx < 11;
  const forwardSign = isHome ? (gameState.attackingRight ? 1 : -1) : (gameState.attackingRight ? -1 : 1);
  const passingBack = dirX * forwardSign < -0.35;
  const start = isHome ? (passingBack ? 0 : 1) : (passingBack ? 11 : 12);
  const end = isHome ? 11 : 22;
  const dLen = Math.hypot(dirX, dirZ) || 1;
  const ndx = dirX / dLen;
  const ndz = dirZ / dLen;
  let bestIdx = -1;
  let bestScore = -Infinity;

  for (let i = start; i < end; i++) {
    if (i === playerIdx) continue;
    const t = gameState.players[i];
    const dx = t.x - p.x;
    const dz = t.z - p.z;
    const dist = Math.sqrt(dx * dx + dz * dz);
    if (dist < 2 || dist > 70) continue;
    const alignment = (dx / dist) * ndx + (dz / dist) * ndz;
    const score = alignment * 32 - dist * 0.22;
    if (score > bestScore) {
      bestScore = score;
      bestIdx = i;
    }
  }
  return bestIdx;
}

function isTeamInPossession(team) {
  if (gameState.playerWithBall === null) return false;
  const p = gameState.players[gameState.playerWithBall];
  return p && p.team === team;
}

function getGoalX(team, attackingRight) {
  if (team === 'home') {
    return attackingRight ? PITCH.HALF_LENGTH : -PITCH.HALF_LENGTH;
  }
  return attackingRight ? -PITCH.HALF_LENGTH : PITCH.HALF_LENGTH;
}

function getDefendGoalX(team, attackingRight) {
  if (team === 'home') {
    return attackingRight ? -PITCH.HALF_LENGTH : PITCH.HALF_LENGTH;
  }
  return attackingRight ? PITCH.HALF_LENGTH : -PITCH.HALF_LENGTH;
}

function isInPenaltyBox(x, z, defendingTeam, attackingRight) {
  const defendGoalX = getDefendGoalX(defendingTeam, attackingRight);
  const distFromGoalLine = Math.abs(x - defendGoalX);
  return distFromGoalLine <= PITCH.PENALTY_AREA_LENGTH && Math.abs(z) <= PITCH.PENALTY_AREA_WIDTH / 2;
}

function isBorderlinePenaltyBox(x, z, defendingTeam, attackingRight) {
  const defendGoalX = getDefendGoalX(defendingTeam, attackingRight);
  const distFromGoalLine = Math.abs(x - defendGoalX);
  return distFromGoalLine <= PITCH.PENALTY_AREA_LENGTH + 2.5 && Math.abs(z) <= PITCH.PENALTY_AREA_WIDTH / 2 + 2;
}

function setupPenaltyKick(fouledTeam, gs) {
  const attackingRight = gs.attackingRight;
  const targetGoalX = getGoalX(fouledTeam, attackingRight);
  const goalSign = targetGoalX > 0 ? 1 : -1;
  const spotX = targetGoalX - goalSign * PITCH.PENALTY_SPOT;

  const isHomeKicking = fouledTeam === 'home';
  const shooterIdx = isHomeKicking ? 9 : 20; // Striker
  const gkIdx = isHomeKicking ? 11 : 0;

  // Place shooter & GK
  const shooter = gs.players[shooterIdx];
  const gk = gs.players[gkIdx];

  for (let i = 0; i < 22; i++) {
    const p = gs.players[i];
    p.hasBall = false;
    p.vx = 0;
    p.vz = 0;
    p.tackleTimer = 0;
    if (i !== shooterIdx && i !== gkIdx) {
      // Push everyone outside penalty box
      p.x = targetGoalX - goalSign * (PITCH.PENALTY_AREA_LENGTH + 4 + (i % 5) * 2.5);
      p.z = ((i % 10) - 4.5) * 4.5;
      p.rotation = Math.atan2(0 - p.z, targetGoalX - p.x);
    }
  }

  shooter.x = spotX - goalSign * 2.2;
  shooter.z = 0;
  shooter.rotation = goalSign > 0 ? 0 : Math.PI;
  shooter.hasBall = false;

  gk.x = targetGoalX - goalSign * 0.4;
  gk.z = 0;
  gk.rotation = goalSign > 0 ? Math.PI : 0;

  gs.ball.x = spotX;
  gs.ball.y = GAMEPLAY.BALL_RADIUS;
  gs.ball.z = 0;
  gs.ball.vx = 0;
  gs.ball.vy = 0;
  gs.ball.vz = 0;
  gs.playerWithBall = null;

  gs.controlledPlayerIndex = isHomeKicking ? shooterIdx : 0;
  gs.foulInfo.penaltyShooterIdx = shooterIdx;
  gs.foulInfo.penaltyGkIdx = gkIdx;
  gs.foulInfo.penaltyShotTaken = false;
  gs.foulInfo.penaltyResolveTimer = 0;
  gs.foulInfo.gkDiveDir = 0;
  gs.foulInfo.timer = 0;
  gs.phase = 'penalty';
}

function setupFreeKick(fouledTeam, spotX, spotZ, gs) {
  const attackingRight = gs.attackingRight;
  const targetGoalX = getGoalX(fouledTeam, attackingRight);
  const clamped = clampToPitch(spotX, spotZ);

  const isHomeKicking = fouledTeam === 'home';
  const start = isHomeKicking ? 1 : 12;
  const end = isHomeKicking ? 11 : 22;
  let kickerIdx = start;
  let bestD = Infinity;
  for (let i = start; i < end; i++) {
    const d = distance(gs.players[i].x, gs.players[i].z, clamped.x, clamped.z);
    if (d < bestD) { bestD = d; kickerIdx = i; }
  }

  for (let i = 0; i < 22; i++) {
    const p = gs.players[i];
    p.hasBall = false;
    p.vx = 0;
    p.vz = 0;
    if (p.team !== fouledTeam && !p.isGK) {
      // Push defenders 9.5m away from free kick spot
      const d = distance(p.x, p.z, clamped.x, clamped.z);
      if (d < 9.5) {
        const push = normalize(p.x - clamped.x || (targetGoalX > clamped.x ? 1 : -1), p.z - clamped.z);
        p.x = clamped.x + push.x * 9.5;
        p.z = clamped.z + push.z * 9.5;
        const cl = clampToPitch(p.x, p.z);
        p.x = cl.x; p.z = cl.z;
      }
    }
  }

  const kicker = gs.players[kickerIdx];
  kicker.x = clamped.x;
  kicker.z = clamped.z;
  kicker.hasBall = true;
  kicker.rotation = Math.atan2(0 - clamped.z, targetGoalX - clamped.x);
  gs.playerWithBall = kickerIdx;
  if (isHomeKicking) gs.controlledPlayerIndex = kickerIdx;

  gs.ball.x = clamped.x + Math.cos(kicker.rotation) * GAMEPLAY.DRIBBLE_DISTANCE;
  gs.ball.z = clamped.z + Math.sin(kicker.rotation) * GAMEPLAY.DRIBBLE_DISTANCE;
  gs.ball.y = GAMEPLAY.BALL_RADIUS;
  gs.ball.vx = 0; gs.ball.vy = 0; gs.ball.vz = 0;

  gs.foulInfo.timer = 1.4;
  gs.phase = 'freekick';
}

function setupThrowIn(awardedTeam, outX, outZ, gs) {
  const spotX = Math.max(-PITCH.HALF_LENGTH + 1.5, Math.min(PITCH.HALF_LENGTH - 1.5, outX));
  const sideSign = outZ >= 0 ? 1 : -1;
  const spotZ = sideSign * (PITCH.HALF_WIDTH + 0.2);

  const isHome = awardedTeam === 'home';
  const start = isHome ? 1 : 12;
  const end = isHome ? 11 : 22;

  let takerIdx = start;
  let bestD = Infinity;
  for (let i = start; i < end; i++) {
    const d = distance(gs.players[i].x, gs.players[i].z, spotX, spotZ);
    if (d < bestD) { bestD = d; takerIdx = i; }
  }

  for (let i = 0; i < 22; i++) {
    const p = gs.players[i];
    p.hasBall = false;
    p.vx = 0;
    p.vz = 0;
    p.tackleTimer = 0;
    // Bring a couple teammates into open receiving range if too far
    if (i !== takerIdx && p.team === awardedTeam && !p.isGK) {
      const d = distance(p.x, p.z, spotX, spotZ);
      if (d > 26 && Math.random() < 0.45) {
        p.x = Math.max(-PITCH.HALF_LENGTH + 3, Math.min(PITCH.HALF_LENGTH - 3, spotX + (Math.random() - 0.5) * 14));
        p.z = sideSign * (PITCH.HALF_WIDTH - 6 - Math.random() * 8);
      }
    }
  }

  const taker = gs.players[takerIdx];
  taker.x = spotX;
  taker.z = spotZ;
  taker.hasBall = true;
  taker.rotation = Math.atan2(-sideSign, 0); // face inward toward pitch

  gs.playerWithBall = takerIdx;
  if (isHome) gs.controlledPlayerIndex = takerIdx;

  gs.ball.x = spotX;
  gs.ball.z = spotZ - sideSign * 0.25;
  gs.ball.y = 2.05;
  gs.ball.vx = 0; gs.ball.vy = 0; gs.ball.vz = 0;

  gs.setPieceInfo = {
    team: awardedTeam,
    takerIdx,
    spotX,
    spotZ,
    timer: isHome ? 3.2 : 1.15,
    cornerSide: '',
  };
  gs.phase = 'throwin';
}

function setupCornerKick(attackingTeam, outX, outZ, gs) {
  const attackingRight = gs.attackingRight;
  const xSign = outX >= 0 ? 1 : -1;
  const zSign = outZ >= 0 ? 1 : -1;
  const cornerX = xSign * (PITCH.HALF_LENGTH - 0.35);
  const cornerZ = zSign * (PITCH.HALF_WIDTH - 0.35);

  const isHome = attackingTeam === 'home';
  const start = isHome ? 1 : 12;
  const end = isHome ? 11 : 22;

  // Pick winger/midfielder closest to corner
  let takerIdx = start;
  let bestD = Infinity;
  for (let i = start; i < end; i++) {
    const d = distance(gs.players[i].x, gs.players[i].z, cornerX, cornerZ);
    if (d < bestD) { bestD = d; takerIdx = i; }
  }

  // Position attackers & defenders in and around the penalty box
  const boxCenterX = xSign * (PITCH.HALF_LENGTH - 10.5);
  let attSlot = 0;
  let defSlot = 0;
  for (let i = 0; i < 22; i++) {
    const p = gs.players[i];
    p.hasBall = false;
    p.vx = 0;
    p.vz = 0;
    p.tackleTimer = 0;
    if (i === takerIdx) continue;
    if (p.isGK) {
      if (p.team !== attackingTeam) {
        p.x = xSign * (PITCH.HALF_LENGTH - 1.0);
        p.z = zSign * 1.2;
      }
      continue;
    }
    if (p.team === attackingTeam) {
      if (attSlot < 5) {
        p.x = boxCenterX + ((attSlot % 2) - 0.5) * 4.5;
        p.z = (attSlot - 2) * 4.2;
        p.rotation = Math.atan2(0 - p.z, xSign * PITCH.HALF_LENGTH - p.x);
        attSlot++;
      }
    } else {
      if (defSlot < 6) {
        p.x = boxCenterX + xSign * 1.8 + ((defSlot % 2) - 0.5) * 3.5;
        p.z = (defSlot - 2.5) * 3.6;
        p.rotation = Math.atan2(cornerZ - p.z, cornerX - p.x);
        defSlot++;
      }
    }
  }

  const taker = gs.players[takerIdx];
  taker.x = cornerX + xSign * 0.4;
  taker.z = cornerZ + zSign * 0.4;
  taker.hasBall = true;
  taker.rotation = Math.atan2(0 - taker.z, boxCenterX - taker.x);

  gs.playerWithBall = takerIdx;
  if (isHome) gs.controlledPlayerIndex = takerIdx;

  gs.ball.x = cornerX;
  gs.ball.z = cornerZ;
  gs.ball.y = GAMEPLAY.BALL_RADIUS;
  gs.ball.vx = 0; gs.ball.vy = 0; gs.ball.vz = 0;

  gs.setPieceInfo = {
    team: attackingTeam,
    takerIdx,
    spotX: cornerX,
    spotZ: cornerZ,
    timer: isHome ? 3.5 : 1.3,
    cornerSide: (zSign === (attackingRight ? -1 : 1)) ? 'LEFT CORNER' : 'RIGHT CORNER',
  };
  if (attackingTeam === 'home') gs.stats.homeCorners++;
  else gs.stats.awayCorners++;
  playWhistle('kickoff');
  gs.phase = 'corner';
}

function checkOffsideOnPass(passerIdx, targetIdx, gs) {
  const passer = gs.players[passerIdx];
  const target = gs.players[targetIdx];
  if (!passer || !target || passer.team !== target.team) return false;

  const isHome = passer.team === 'home';
  const attackingRight = gs.attackingRight;
  const attackSign = isHome ? (attackingRight ? 1 : -1) : (attackingRight ? -1 : 1);

  // Must be inside opponent's half and ahead of the ball
  if (target.x * attackSign <= 1.0) return false;
  if ((target.x - passer.x) * attackSign <= 0.8) return false;

  // Find 2nd-last defender X (sorted from defending goal line inward)
  const oppStart = isHome ? 11 : 0;
  const oppEnd = isHome ? 22 : 11;
  const oppXs = [];
  for (let i = oppStart; i < oppEnd; i++) {
    oppXs.push(gs.players[i].x * attackSign);
  }
  oppXs.sort((a, b) => b - a); // largest attackSign*x = closest to opponent's own goal
  const secondLastDefX = oppXs[1] ?? oppXs[0] ?? 0;

  return target.x * attackSign > secondLastDefX + 0.6;
}

function triggerOffside(passerTeam, spotX, spotZ, gs) {
  const defendingTeam = passerTeam === 'home' ? 'away' : 'home';
  playWhistle('foul');
  speakCommentary('Flag is up! Offside against ' + (passerTeam === 'home' ? gs.homeTeam?.name : gs.awayTeam?.name), true);
  gs.foulInfo = {
    active: true,
    fouledTeam: defendingTeam,
    offenderName: 'OFFSIDE',
    offenderNumber: 0,
    card: null,
    isPenalty: false,
    spotX,
    spotZ,
    timer: 1.4,
    varResult: '',
    penaltyShooterIdx: null,
    penaltyGkIdx: null,
    penaltyShotTaken: false,
    penaltyResolveTimer: 0,
    gkDiveDir: 0,
  };
  gs.phase = 'offside';
}

function setupShootoutTurn(gs) {
  const so = gs.shootout;
  const isHomeTurn = so.turn === 'home';
  const kickNum = isHomeTurn ? so.homeKicks.length : so.awayKicks.length;
  const shooterPool = isHomeTurn ? [9, 8, 10, 6, 7, 5, 4, 3, 2, 1] : [20, 19, 21, 17, 18, 16, 15, 14, 13, 12];
  const shooterIdx = shooterPool[kickNum % shooterPool.length];
  const gkIdx = isHomeTurn ? 11 : 0;

  const targetGoalX = PITCH.HALF_LENGTH;
  const spotX = targetGoalX - PITCH.PENALTY_SPOT;

  for (let i = 0; i < 22; i++) {
    const p = gs.players[i];
    p.hasBall = false;
    p.vx = 0;
    p.vz = 0;
    p.tackleTimer = 0;
    p.kickTimer = 0;
    p.diveTimer = 0;
    if (i !== shooterIdx && i !== gkIdx) {
      p.x = -2 - (i % 6) * 1.8;
      p.z = ((i % 11) - 5) * 2.2;
      p.rotation = 0;
    }
  }

  const shooter = gs.players[shooterIdx];
  const gk = gs.players[gkIdx];
  shooter.x = spotX - 2.3;
  shooter.z = 0;
  shooter.rotation = 0;

  gk.x = targetGoalX - 0.4;
  gk.z = 0;
  gk.rotation = Math.PI;

  gs.ball.x = spotX;
  gs.ball.y = GAMEPLAY.BALL_RADIUS;
  gs.ball.z = 0;
  gs.ball.vx = 0; gs.ball.vy = 0; gs.ball.vz = 0;
  gs.ball.spinZ = 0;
  gs.playerWithBall = null;
  gs.controlledPlayerIndex = isHomeTurn ? shooterIdx : 0;

  so.lastShooterIdx = shooterIdx;
  so.shotTaken = false;
  so.timer = 0;
  so.resolveTimer = 0;
  so.gkDiveDir = 0;
}

function startPenaltyShootout(gs) {
  gs.attackingRight = true;
  gs.shootout = {
    active: true,
    round: 1,
    turn: 'home',
    homeKicks: [],
    awayKicks: [],
    homeScore: 0,
    awayScore: 0,
    shotTaken: false,
    timer: 0,
    resolveTimer: 0,
    gkDiveDir: 0,
    lastShooterIdx: 9,
    lastResultText: 'PENALTY SHOOTOUT!',
  };
  gs.phase = 'shootout';
  setupShootoutTurn(gs);
  playWhistle('kickoff');
  speakCommentary('It goes to a penalty shootout!', true);
}

function finishFullMatch(gs) {
  gs.phase = 'fulltime';
  playWhistle('fulltime');
  const durationSec = Math.round(GAMEPLAY.HALF_DURATION * 2);
  const store = useGameStore.getState();
  if (gs.homeTeam?.id && gs.awayTeam?.id) {
    saveMatchResult({
      home_team: gs.homeTeam.id,
      away_team: gs.awayTeam.id,
      home_score: gs.homeScore,
      away_score: gs.awayScore,
      duration_seconds: durationSec,
    });
  }
  if (store.activeTournamentFixture) {
    const { tournamentId, fixtureId } = store.activeTournamentFixture;
    fetch(`/api/tournaments/${tournamentId}/record_match/`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        fixture_id: fixtureId,
        home_score: gs.homeScore,
        away_score: gs.awayScore,
      }),
    }).catch(() => {});
  }
  const totalPoss = (gs.stats.homePossessionTime + gs.stats.awayPossessionTime) || 1;
  const statsSnapshot = {
    ...gs.stats,
    homePossession: Math.round((gs.stats.homePossessionTime / totalPoss) * 100),
    awayPossession: Math.round((gs.stats.awayPossessionTime / totalPoss) * 100),
    homeFouls: gs.homeFouls,
    awayFouls: gs.awayFouls,
    homeYellows: gs.homeYellows,
    awayYellows: gs.awayYellows,
    shootout: gs.shootout.active ? { ...gs.shootout } : null,
  };
  store.updateMatchUI({ matchTime: durationSec });
  store.endMatch(gs.homeScore, gs.awayScore, statsSnapshot);
}

function recordGoal(scoringTeam, goalX, gs) {
  const players = gs.players;
  if (scoringTeam === 'home') gs.homeScore++;
  else gs.awayScore++;

  const sideKey = goalX > 0 ? 'away' : 'home';
  gs.netRipple[sideKey] = 1.0;
  gs.lastGoalTeam = scoringTeam;

  // Find scorer (last player who touched from scoring team, fallback to striker)
  let scorer = null;
  if (gs.lastTouchPlayerIdx !== undefined && gs.lastTouchPlayerIdx !== null) {
    const cand = players[gs.lastTouchPlayerIdx];
    if (cand && cand.team === scoringTeam && !cand.isGK) scorer = cand;
  }
  if (!scorer) scorer = players[scoringTeam === 'home' ? 9 : 20];

  const minute = Math.max(1, Math.min(90, Math.round(((gs.currentHalf - 1) * 45) + (gs.matchTime / GAMEPLAY.HALF_DURATION) * 45)));
  const scorerText = scorer ? `#${scorer.number} ${scorer.name}` : 'Goal';
  gs.stats.goalScorers.push({
    team: scoringTeam,
    playerName: scorer?.name || 'Striker',
    playerNumber: scorer?.number || 9,
    minute,
  });

  gs.replay.active = false;
  gs.replay.playIndex = 0;
  gs.replay.goalX = goalX;
  gs.replay.goalZ = gs.ball.z;
  gs.replay.scorerLabel = `${scorerText} (${minute}')`;

  gs.phase = 'goal';
  gs.goalTimer = 4.6;
  gs.ball.vx = 0; gs.ball.vy = 0; gs.ball.vz = 0;
  if (gs.playerWithBall !== null) {
    players[gs.playerWithBall].hasBall = false;
    gs.playerWithBall = null;
  }

  playCrowdRoar(1.25);
  playWhistle('kickoff');
  speakCommentary(`Goal! ${scorer?.name || ''} scores for ${scoringTeam === 'home' ? gs.homeTeam?.name : gs.awayTeam?.name}!`, true);
}

function triggerFoul(tacklerIdx, victimIdx, gs) {
  const tackler = gs.players[tacklerIdx];
  const victim = gs.players[victimIdx];
  const fouledTeam = victim.team;
  const defendingTeam = tackler.team;

  if (defendingTeam === 'home') gs.homeFouls++;
  else gs.awayFouls++;

  const isYellow = Math.random() < 0.45;
  if (isYellow) {
    if (defendingTeam === 'home') gs.homeYellows++;
    else gs.awayYellows++;
    gs.referee.cardTimer = 2.2;
  }

  const insideBox = isInPenaltyBox(victim.x, victim.z, defendingTeam, gs.attackingRight);
  const borderline = isBorderlinePenaltyBox(victim.x, victim.z, defendingTeam, gs.attackingRight);

  victim.hasBall = false;
  gs.playerWithBall = null;
  gs.ball.vx = 0; gs.ball.vy = 0; gs.ball.vz = 0;
  gs.ball.x = victim.x; gs.ball.z = victim.z;

  gs.foulInfo = {
    active: true,
    fouledTeam,
    offenderName: tackler.name,
    offenderNumber: tackler.number,
    card: isYellow ? 'yellow' : null,
    isPenalty: insideBox,
    spotX: victim.x,
    spotZ: victim.z,
    timer: borderline ? 2.6 : 1.5,
    varResult: borderline ? 'CHECKING PENALTY INCIDENT...' : '',
    penaltyShooterIdx: null,
    penaltyGkIdx: null,
    penaltyShotTaken: false,
    penaltyResolveTimer: 0,
    gkDiveDir: 0,
  };

  if (borderline) {
    gs.phase = 'var';
  } else {
    gs.phase = 'foul';
  }
}

function attemptTackle(tacklerIdx, targetIdx, gs) {
  const tackler = gs.players[tacklerIdx];
  const target = gs.players[targetIdx];
  if (!tackler || !target || tackler.tackleCooldown > 0) return false;

  tackler.tackleTimer = 0.28;
  tackler.tackleCooldown = GAMEPLAY.TACKLE_COOLDOWN;

  // Lunge toward target
  const dir = normalize(target.x - tackler.x, target.z - tackler.z);
  tackler.x += dir.x * 1.1;
  tackler.z += dir.z * 1.1;
  tackler.rotation = Math.atan2(dir.z, dir.x);
  const cl = clampToPitch(tackler.x, tackler.z);
  tackler.x = cl.x; tackler.z = cl.z;

  const dist = distance(tackler.x, tackler.z, target.x, target.z);
  if (dist > GAMEPLAY.TACKLE_RANGE) return false;

  // Check if tackling from behind (higher foul risk)
  const targetFacingX = Math.cos(target.rotation);
  const targetFacingZ = Math.sin(target.rotation);
  const fromBehindDot = dir.x * targetFacingX + dir.z * targetFacingZ;
  const foulRisk = (fromBehindDot > 0.45 ? 0.34 : 0.14) * (1.15 - tackler.defending * 0.45);

  if (Math.random() < foulRisk) {
    playWhistle('foul');
    playTackle();
    triggerFoul(tacklerIdx, targetIdx, gs);
    return false;
  }

  const winChance = 0.58 + tackler.defending * 0.38;
  if (Math.random() < winChance) {
    playTackle();
    if (tackler.team === 'home') gs.stats.homeTackles++;
    else gs.stats.awayTackles++;
    target.hasBall = false;
    tackler.hasBall = true;
    gs.playerWithBall = tacklerIdx;
    gs.lastTouchTeam = tackler.team;
    gs.lastTouchPlayerIdx = tacklerIdx;
    if (tacklerIdx > 0 && tacklerIdx < 11) {
      gs.controlledPlayerIndex = tacklerIdx;
    }
    return true;
  }
  return false;
}

function executeTargetedShot(shooter, shooterIdx, placement, powerMult, attackingRight, ball, gs) {
  const goalX = getGoalX(shooter.team, attackingRight);
  const halfGoal = PITCH.GOAL_WIDTH / 2 - 0.35;
  const leftSign = shooter.team === 'home'
    ? (attackingRight ? -1 : 1)
    : (attackingRight ? 1 : -1);

  let targetZ = 0;
  let targetY = 3.0;

  switch (placement) {
    case 'top-left':
      targetZ = leftSign * halfGoal * 0.85;
      targetY = 5.4;
      break;
    case 'bottom-left':
      targetZ = leftSign * halfGoal * 0.85;
      targetY = 1.2;
      break;
    case 'top-right':
      targetZ = -leftSign * halfGoal * 0.85;
      targetY = 5.4;
      break;
    case 'bottom-right':
      targetZ = -leftSign * halfGoal * 0.85;
      targetY = 1.2;
      break;
    case 'left':
      targetZ = leftSign * halfGoal * 0.8;
      targetY = 2.8;
      break;
    case 'right':
      targetZ = -leftSign * halfGoal * 0.8;
      targetY = 2.8;
      break;
    case 'top':
      targetZ = (Math.random() - 0.5) * 1.2;
      targetY = 5.6;
      break;
    case 'bottom':
      targetZ = (Math.random() - 0.5) * 1.2;
      targetY = 1.1;
      break;
    default: {
      const acc = shooter.shooting;
      targetZ = (Math.random() - 0.5) * (1 - acc) * PITCH.GOAL_WIDTH;
      targetY = 2.5 + Math.random() * 2.5;
      break;
    }
  }

  const dir = normalize(goalX - shooter.x, targetZ - shooter.z);
  const power = GAMEPLAY.SHOT_POWER * (powerMult || 1.0);
  ball.vx = dir.x * power;
  ball.vz = dir.z * power;
  ball.vy = targetY;
  // Subtle Magnus curve when aiming toward left/right corners
  ball.spinZ = (placement.includes('left') ? -1 : placement.includes('right') ? 1 : 0) * 3.8;
  shooter.rotation = Math.atan2(dir.z, dir.x);
  shooter.hasBall = false;
  shooter.kickTimer = 0.28;
  shooter.pickupCooldown = 0.3;
  gs.lastTouchTeam = shooter.team;
  gs.lastTouchPlayerIdx = shooterIdx;
  if (gs.phase === 'playing') {
    if (shooter.team === 'home') {
      gs.stats.homeShots++;
      if (Math.abs(targetZ) <= PITCH.GOAL_WIDTH / 2) gs.stats.homeShotsOnTarget++;
    } else {
      gs.stats.awayShots++;
      if (Math.abs(targetZ) <= PITCH.GOAL_WIDTH / 2) gs.stats.awayShotsOnTarget++;
    }
  }
  playKick(powerMult || 1.0);
  if (gs.playerWithBall === shooterIdx) {
    gs.playerWithBall = null;
  }
}

function distributeFromGK(gkIdx, mode, gs, targetIdxOverride = null) {
  const gk = gs.players[gkIdx];
  const players = gs.players;
  const ball = gs.ball;
  const attackingRight = gs.attackingRight;
  const isHomeGK = gkIdx === 0;
  const start = isHomeGK ? 1 : 12;
  const end = isHomeGK ? 11 : 22;
  const oppStart = isHomeGK ? 11 : 0;
  const oppEnd = isHomeGK ? 22 : 11;

  let chosenIdx = targetIdxOverride;
  let speed = GAMEPLAY.PASS_SPEED;
  let lift = 0.6;

  if (mode === 'pass') {
    if (chosenIdx === null || chosenIdx < start || chosenIdx >= end) {
      // Find nearest unmarked defender/midfielder
      let bestScore = -Infinity;
      for (let j = start; j < end; j++) {
        const t = players[j];
        const d = distance(gk.x, gk.z, t.x, t.z);
        if (d > 42) continue;
        let minOpp = Infinity;
        for (let k = oppStart; k < oppEnd; k++) {
          const od = distance(t.x, t.z, players[k].x, players[k].z);
          if (od < minOpp) minOpp = od;
        }
        const score = minOpp * 2.5 - d * 0.4;
        if (score > bestScore) { bestScore = score; chosenIdx = j; }
      }
    }
    speed = GAMEPLAY.PASS_SPEED * 1.05;
    lift = 0.5;
  } else if (mode === 'clear') {
    // Emergency clearance down the wing away from goal
    const forwardSign = isHomeGK ? (attackingRight ? 1 : -1) : (attackingRight ? -1 : 1);
    const wingZ = gk.z >= 0 ? 18 : -18;
    const dir = normalize(forwardSign * 45, wingZ - gk.z);
    ball.vx = dir.x * GAMEPLAY.SHOT_POWER * 1.1;
    ball.vz = dir.z * GAMEPLAY.SHOT_POWER * 1.1;
    ball.vy = 8.5;
    gk.rotation = Math.atan2(dir.z, dir.x);
    gk.hasBall = false;
    gk.stateTimer = 0;
    gk.kickTimer = 0.34;
    gk.pickupCooldown = 0.38;
    gs.playerWithBall = null;
    if (isHomeGK && gs.controlledPlayerIndex === 0) gs.controlledPlayerIndex = 6;
    return;
  } else {
    // Long Kick to highest striker / midfielder
    let bestProgress = -Infinity;
    for (let j = start; j < end; j++) {
      const progress = isHomeGK
        ? (attackingRight ? players[j].x : -players[j].x)
        : (attackingRight ? -players[j].x : players[j].x);
      if (progress > bestProgress) { bestProgress = progress; chosenIdx = j; }
    }
    speed = GAMEPLAY.PASS_SPEED * 1.38;
    lift = 6.2;
  }

  const target = players[chosenIdx] || players[start];
  const dir = normalize(target.x - gk.x, target.z - gk.z);
  ball.vx = dir.x * speed;
  ball.vz = dir.z * speed;
  ball.vy = lift;
  gk.rotation = Math.atan2(dir.z, dir.x);
  gk.hasBall = false;
  gk.stateTimer = 0;
  gk.kickTimer = 0.32;
  gk.pickupCooldown = 0.35;
  gs.playerWithBall = null;
  if (isHomeGK) {
    gs.controlledPlayerIndex = chosenIdx >= 1 && chosenIdx < 11 ? chosenIdx : 6;
  }
}

function moveWithAvoidance(player, dirX, dirZ, speed, delta, opponentStart, opponentEnd, players) {
  let steerX = dirX;
  let steerZ = dirZ;

  for (let j = opponentStart; j < opponentEnd; j++) {
    const opp = players[j];
    const dx = player.x - opp.x;
    const dz = player.z - opp.z;
    const d = Math.sqrt(dx * dx + dz * dz);
    if (d < 4.2 && d > 0.01) {
      const weight = (4.2 - d) / 4.2;
      steerX += (dx / d) * weight * 1.1;
      steerZ += (dz / d) * weight * 1.1;
    }
  }

  const norm = normalize(steerX, steerZ);
  player.x += norm.x * speed * delta;
  player.z += norm.z * speed * delta;
  const clamped = clampToPitch(player.x, player.z);
  player.x = clamped.x;
  player.z = clamped.z;
  player.rotation = Math.atan2(norm.z, norm.x);
  player.vx = norm.x * speed;
  player.vz = norm.z * speed;
}

export default function GameEngine() {
  const initialized = useRef(false);

  if (!initialized.current) {
    initialized.current = true;
    const store = useGameStore.getState();
    resetGameState(store.selectedHomeTeam, store.selectedAwayTeam);
    gameState.difficulty = store.difficulty || 'semiPro';
    gameState.controlScheme = store.controlScheme || 'standard';
    gameState.matchMode = store.matchMode || 'solo';
    gameState.onlineRoomCode = store.onlineRoomCode || null;
    gameState.soundEnabled = store.soundEnabled ?? true;
    gameState.commentaryEnabled = store.commentaryEnabled ?? true;

    if (store.startAsShootout) {
      store.setStartAsShootout(false);
      startPenaltyShootout(gameState);
    } else {
      gameState.phase = 'kickoff';
      gameState.kickoffTimer = GAMEPLAY.KICKOFF_DELAY;

      let bestIdx = 1;
      let bestDist = Infinity;
      for (let i = 1; i < 11; i++) {
        const p = gameState.players[i];
        const d = Math.abs(p.x) + Math.abs(p.z);
        if (d < bestDist) {
          bestDist = d;
          bestIdx = i;
        }
      }
      gameState.playerWithBall = bestIdx;
      gameState.players[bestIdx].hasBall = true;
      gameState.controlledPlayerIndex = bestIdx;
      playWhistle('kickoff');
    }
  }

  useFrame((_, delta) => {
    delta = Math.min(delta, 0.05);
    frameCount++;

    if (gameState.isPaused || gameState.phase === 'idle') return;

    const gs = gameState;
    const ball = gs.ball;
    const players = gs.players;
    const input = gs.input;
    const attackingRight = gs.attackingRight;
    const diff = DIFFICULTIES[gs.difficulty] || DIFFICULTIES.semiPro;
    const directive = gs.aiDirective;

    // Online Multiplayer Room Sync (~10Hz)
    if ((gs.matchMode === 'onlineHost' || gs.matchMode === 'onlineGuest') && gs.onlineRoomCode && frameCount % 6 === 0) {
      if (gs.matchMode === 'onlineHost') {
        const statePayload = {
          phase: gs.phase,
          matchTime: Math.floor(gs.matchTime),
          currentHalf: gs.currentHalf,
          homeScore: gs.homeScore,
          awayScore: gs.awayScore,
          controlledPlayerIndex: gs.controlledPlayerIndex,
          controlledAwayPlayerIndex: gs.controlledAwayPlayerIndex,
          ball: { x: +ball.x.toFixed(2), y: +ball.y.toFixed(2), z: +ball.z.toFixed(2) },
          players: players.map((p) => ({ x: +p.x.toFixed(2), z: +p.z.toFixed(2), r: +p.rotation.toFixed(2) })),
        };
        fetch(`/api/rooms/${gs.onlineRoomCode}/sync/`, {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ role: 'host', state_json: statePayload }),
        })
          .then((r) => r.json())
          .then((d) => {
            if (d?.guest_input && typeof d.guest_input === 'object') {
              Object.assign(gs.inputP2, d.guest_input);
            }
          })
          .catch(() => {});
      } else {
        const p2Payload = {
          ...gs.inputP2,
          axX: gs.gamepadAxisX || 0,
          axZ: gs.gamepadAxisZ || 0,
        };
        fetch(`/api/rooms/${gs.onlineRoomCode}/sync/`, {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ role: 'guest', guest_input: p2Payload }),
        })
          .then((r) => r.json())
          .then((d) => {
            const st = d?.state_json;
            if (st && st.ball && Array.isArray(st.players)) {
              gs.phase = st.phase || gs.phase;
              gs.homeScore = st.homeScore ?? gs.homeScore;
              gs.awayScore = st.awayScore ?? gs.awayScore;
              gs.matchTime = st.matchTime ?? gs.matchTime;
              gs.currentHalf = st.currentHalf ?? gs.currentHalf;
              gs.controlledPlayerIndex = st.controlledPlayerIndex ?? gs.controlledPlayerIndex;
              gs.controlledAwayPlayerIndex = st.controlledAwayPlayerIndex ?? gs.controlledAwayPlayerIndex;
              ball.x = st.ball.x; ball.y = st.ball.y; ball.z = st.ball.z;
              for (let i = 0; i < 22 && i < st.players.length; i++) {
                players[i].x = st.players[i].x;
                players[i].z = st.players[i].z;
                players[i].rotation = st.players[i].r;
              }
              useGameStore.getState().updateMatchUI({
                homeScore: gs.homeScore,
                awayScore: gs.awayScore,
                matchTime: gs.matchTime,
                currentHalf: gs.currentHalf,
                matchPhase: gs.phase,
              });
            }
          })
          .catch(() => {});
      }
    }

    // Guest renders authoritative host state instead of running local physics
    if (gs.matchMode === 'onlineGuest') {
      return;
    }

    // Tick player animations, cooldowns & net ripple
    for (let i = 0; i < players.length; i++) {
      if (players[i].tackleTimer > 0) players[i].tackleTimer = Math.max(0, players[i].tackleTimer - delta);
      if (players[i].tackleCooldown > 0) players[i].tackleCooldown = Math.max(0, players[i].tackleCooldown - delta);
      if (players[i].pickupCooldown > 0) players[i].pickupCooldown = Math.max(0, players[i].pickupCooldown - delta);
      if (players[i].kickTimer > 0) players[i].kickTimer = Math.max(0, players[i].kickTimer - delta);
      if (players[i].diveTimer > 0) players[i].diveTimer = Math.max(0, players[i].diveTimer - delta);
      if (players[i].parryTimer > 0) players[i].parryTimer = Math.max(0, players[i].parryTimer - delta);
    }
    if (gs.netRipple.home > 0) gs.netRipple.home = Math.max(0, gs.netRipple.home - delta * 0.85);
    if (gs.netRipple.away > 0) gs.netRipple.away = Math.max(0, gs.netRipple.away - delta * 0.85);
    if (gs.referee.cardTimer > 0) gs.referee.cardTimer = Math.max(0, gs.referee.cardTimer - delta);

    // Update Charge Meter if holding Shoot/Pass
    if (gs.charge.active) {
      gs.charge.power = Math.min(1.0, gs.charge.power + delta * 1.45);
      if (gs.charge.power >= 1.0) {
        gs.charge.releasePower = 1.0;
        gs.charge.active = false;
        gs.charge.power = 0;
        gs.input[gs.charge.type] = true;
      }
    }

    // Update 3D Referee diagonal positioning
    const refTargetX = Math.max(-42, Math.min(42, ball.x * 0.72 - 4));
    const refTargetZ = ball.z > 0 ? Math.max(-28, ball.z - 15) : Math.min(28, ball.z + 15);
    const rdx = refTargetX - gs.referee.x;
    const rdz = refTargetZ - gs.referee.z;
    const rdist = Math.hypot(rdx, rdz);
    if (rdist > 1.2) {
      gs.referee.x += (rdx / rdist) * 8.5 * delta;
      gs.referee.z += (rdz / rdist) * 8.5 * delta;
      gs.referee.rotation = Math.atan2(ball.z - gs.referee.z, ball.x - gs.referee.x);
    }

    // Tick down AI directive timer
    if (directive.timer > 0) {
      directive.timer -= delta;
      if (directive.timer <= 0) {
        directive.action = null;
        directive.targetPlayerIdx = null;
      }
    }

    // ── Phase: Kickoff ──────────────────────────────────────
    if (gs.phase === 'kickoff') {
      const hasAnyInput = input.up || input.down || input.left || input.right ||
        input.pass || input.shoot || input.throughBall || Boolean(directive.action);
      if (hasAnyInput) {
        gs.phase = 'playing';
        useGameStore.getState().updateMatchUI({ matchPhase: 'playing' });
      } else {
        gs.kickoffTimer -= delta;
        if (gs.kickoffTimer <= 0) {
          gs.phase = 'playing';
          useGameStore.getState().updateMatchUI({ matchPhase: 'playing' });
        }
        return;
      }
    }

    // ── Phase: Offside Whistle ──────────────────────────────
    if (gs.phase === 'offside') {
      gs.foulInfo.timer -= delta;
      if (gs.foulInfo.timer <= 0) {
        setupFreeKick(gs.foulInfo.fouledTeam, gs.foulInfo.spotX, gs.foulInfo.spotZ, gs);
      }
      return;
    }

    // ── Phase: Penalty Shootout ─────────────────────────────
    if (gs.phase === 'shootout') {
      const so = gs.shootout;
      const isHomeTurn = so.turn === 'home';
      const shooterIdx = so.lastShooterIdx;
      const gkIdx = isHomeTurn ? 11 : 0;
      const shooter = players[shooterIdx];
      const gk = players[gkIdx];

      if (!so.shotTaken) {
        so.timer += delta;
        if (isHomeTurn) {
          if (input.shoot || directive.action === 'shoot_target' || so.timer > 7.0) {
            const placement = directive.action === 'shoot_target'
              ? directive.shotPlacement
              : (input.left ? 'bottom-left' : input.right ? 'bottom-right' : 'top-right');
            executeTargetedShot(shooter, shooterIdx, placement, 1.1, true, ball, gs);
            so.gkDiveDir = [-1, 0, 1][Math.floor(Math.random() * 3)];
            so.shotTaken = true;
            so.resolveTimer = 2.1;
            input.shoot = false;
            directive.action = null;
          }
        } else {
          if (input.left || directive.action === 'gk_dive' && directive.dirZ < 0) so.gkDiveDir = -1;
          else if (input.right || directive.action === 'gk_dive' && directive.dirZ > 0) so.gkDiveDir = 1;
          if (directive.action === 'gk_dive') directive.action = null;
          if (so.timer > 1.7) {
            const corners = ['top-left', 'bottom-left', 'top-right', 'bottom-right'];
            const pick = corners[Math.floor(Math.random() * corners.length)];
            executeTargetedShot(shooter, shooterIdx, pick, 1.05, false, ball, gs);
            // Note: shootout always shoots toward +X goal, fix vx sign toward +X!
            const goalX = PITCH.HALF_LENGTH;
            const d = normalize(goalX - shooter.x, (pick.includes('left') ? -2.8 : 2.8) - shooter.z);
            ball.vx = d.x * GAMEPLAY.SHOT_POWER * 1.05;
            ball.vz = d.z * GAMEPLAY.SHOT_POWER * 1.05;
            if (so.gkDiveDir === 0 && gs.controlScheme === 'aiVoice') {
              so.gkDiveDir = [-1, 0, 1][Math.floor(Math.random() * 3)];
            }
            so.shotTaken = true;
            so.resolveTimer = 2.1;
          }
        }
        return;
      }

      // Shootout ball in flight
      ball.x += ball.vx * delta;
      ball.y += ball.vy * delta;
      ball.z += ball.vz * delta;
      ball.vy -= 18 * delta;
      if (ball.y < GAMEPLAY.BALL_RADIUS) { ball.y = GAMEPLAY.BALL_RADIUS; ball.vy *= -0.35; }

      let outcome = null;
      if (gk) {
        gk.z += so.gkDiveDir * GAMEPLAY.GK_DIVE_SPEED * 0.65 * delta;
        gk.z = Math.max(-PITCH.GOAL_WIDTH / 2, Math.min(PITCH.GOAL_WIDTH / 2, gk.z));
        if (so.gkDiveDir !== 0) { gk.diveTimer = 0.35; gk.diveDir = so.gkDiveDir; }
        if (distance(gk.x, gk.z, ball.x, ball.z) < 2.0 && ball.y < PITCH.GOAL_HEIGHT) {
          outcome = 'miss';
          so.lastResultText = `🧤 SAVED BY ${gk.name.toUpperCase()}!`;
          playCrowdRoar(0.8);
        }
      }

      if (!outcome && ball.x > PITCH.HALF_LENGTH && Math.abs(ball.z) < PITCH.GOAL_WIDTH / 2 && ball.y < PITCH.GOAL_HEIGHT) {
        outcome = 'goal';
        gs.netRipple.away = 1.0;
        if (isHomeTurn) so.homeScore++;
        else so.awayScore++;
        so.lastResultText = `⚽ SCORED BY #${shooter.number} ${shooter.name.toUpperCase()}!`;
        playCrowdRoar(1.1);
      }

      so.resolveTimer -= delta;
      if (!outcome && (so.resolveTimer <= 0 || ball.x > PITCH.HALF_LENGTH + 3)) {
        outcome = 'miss';
        so.lastResultText = '❌ MISSED!';
      }

      if (outcome) {
        if (isHomeTurn) {
          so.homeKicks.push(outcome);
          so.turn = 'away';
        } else {
          so.awayKicks.push(outcome);
          so.turn = 'home';
          so.round++;
        }

        // Check shootout winner after both teams took equal kicks (5 rounds or sudden death)
        const hLen = so.homeKicks.length;
        const aLen = so.awayKicks.length;
        const hRem = Math.max(0, 5 - hLen);
        const aRem = Math.max(0, 5 - aLen);
        const decidedEarly = (hLen <= 5 && aLen <= 5) &&
          (so.homeScore > so.awayScore + aRem || so.awayScore > so.homeScore + hRem);
        const decidedAfterFive = hLen >= 5 && hLen === aLen && so.homeScore !== so.awayScore;

        if (decidedEarly || decidedAfterFive) {
          if (so.homeScore > so.awayScore) gs.homeScore++;
          else gs.awayScore++;
          finishFullMatch(gs);
          return;
        }
        setupShootoutTurn(gs);
      }
      return;
    }

    // ── Phase: Foul Whistle ─────────────────────────────────
    if (gs.phase === 'foul') {
      gs.foulInfo.timer -= delta;
      if (gs.foulInfo.timer <= 0) {
        if (gs.foulInfo.isPenalty) {
          setupPenaltyKick(gs.foulInfo.fouledTeam, gs);
        } else {
          setupFreeKick(gs.foulInfo.fouledTeam, gs.foulInfo.spotX, gs.foulInfo.spotZ, gs);
        }
      }
      return;
    }

    // ── Phase: VAR Review ───────────────────────────────────
    if (gs.phase === 'var') {
      gs.foulInfo.timer -= delta;
      if (gs.foulInfo.timer <= 1.2) {
        gs.foulInfo.varResult = gs.foulInfo.isPenalty
          ? 'VAR DECISION: PENALTY AWARDED!'
          : 'VAR DECISION: FREE KICK OUTSIDE BOX';
      }
      if (gs.foulInfo.timer <= 0) {
        if (gs.foulInfo.isPenalty) {
          setupPenaltyKick(gs.foulInfo.fouledTeam, gs);
        } else {
          setupFreeKick(gs.foulInfo.fouledTeam, gs.foulInfo.spotX, gs.foulInfo.spotZ, gs);
        }
      }
      return;
    }

    // ── Phase: Free Kick ────────────────────────────────────
    if (gs.phase === 'freekick') {
      gs.foulInfo.timer -= delta;
      const kickerIdx = gs.playerWithBall;
      const kicker = kickerIdx !== null ? players[kickerIdx] : null;
      const isHomeFK = kicker && kicker.team === 'home';

      if (isHomeFK && (input.shoot || input.pass || input.throughBall || directive.action === 'shoot_target' || directive.action === 'pass_target')) {
        if (input.shoot || directive.action === 'shoot_target') {
          executeTargetedShot(kicker, kickerIdx, directive.shotPlacement || 'center', 1.05, attackingRight, ball, gs);
          input.shoot = false;
          directive.action = null;
        } else {
          const targetIdx = directive.targetPlayerIdx ?? findBestPassTarget(kickerIdx, directive.dirX || (attackingRight ? 1 : -1), directive.dirZ || 0);
          if (targetIdx !== -1) {
            const t = players[targetIdx];
            const dir = normalize(t.x - kicker.x, t.z - kicker.z);
            ball.vx = dir.x * GAMEPLAY.PASS_SPEED;
            ball.vz = dir.z * GAMEPLAY.PASS_SPEED;
            ball.vy = 0.8;
            kicker.hasBall = false;
            gs.playerWithBall = null;
            if (targetIdx > 0 && targetIdx < 11) gs.controlledPlayerIndex = targetIdx;
          }
          input.pass = false;
          input.throughBall = false;
          directive.action = null;
        }
        gs.foulInfo.active = false;
        gs.phase = 'playing';
      } else if (gs.foulInfo.timer <= 0) {
        if (kicker) {
          const goalX = getGoalX(kicker.team, attackingRight);
          if (Math.abs(goalX - kicker.x) < 34) {
            executeTargetedShot(kicker, kickerIdx, 'top-left', 1.0, attackingRight, ball, gs);
          } else {
            const targetIdx = findBestPassTarget(kickerIdx, goalX > kicker.x ? 1 : -1, 0);
            if (targetIdx !== -1) {
              const t = players[targetIdx];
              const dir = normalize(t.x - kicker.x, t.z - kicker.z);
              ball.vx = dir.x * GAMEPLAY.PASS_SPEED;
              ball.vz = dir.z * GAMEPLAY.PASS_SPEED;
              ball.vy = 0.8;
              kicker.hasBall = false;
              gs.playerWithBall = null;
            }
          }
        }
        gs.foulInfo.active = false;
        gs.phase = 'playing';
      }
      return;
    }

    // ── Phase: Penalty Kick ─────────────────────────────────
    if (gs.phase === 'penalty') {
      const fi = gs.foulInfo;
      const shooter = players[fi.penaltyShooterIdx];
      const gk = players[fi.penaltyGkIdx];
      const isHomeKicking = fi.fouledTeam === 'home';

      if (!fi.penaltyShotTaken) {
        fi.timer += delta;
        if (isHomeKicking) {
          // User shoots via Space or Voice ("shoot top left", etc.) or AI fallback after 6s
          if (input.shoot || directive.action === 'shoot_target' || fi.timer > 6.5) {
            const placement = directive.action === 'shoot_target'
              ? directive.shotPlacement
              : (input.left ? 'bottom-left' : input.right ? 'bottom-right' : 'top-right');
            executeTargetedShot(shooter, fi.penaltyShooterIdx, placement, 1.08, attackingRight, ball, gs);
            fi.gkDiveDir = [-1, 0, 1][Math.floor(Math.random() * 3)];
            fi.penaltyShotTaken = true;
            fi.penaltyResolveTimer = 2.4;
            input.shoot = false;
            directive.action = null;
          }
        } else {
          // Away takes penalty; user can aim Home GK dive with Left/Right or voice
          if (input.left || (directive.action === 'gk_dive' && directive.dirZ < 0)) fi.gkDiveDir = -1;
          else if (input.right || (directive.action === 'gk_dive' && directive.dirZ > 0)) fi.gkDiveDir = 1;
          if (directive.action === 'gk_dive') directive.action = null;

          if (fi.timer > 1.7) {
            const corners = ['top-left', 'bottom-left', 'top-right', 'bottom-right'];
            const pick = corners[Math.floor(Math.random() * corners.length)];
            executeTargetedShot(shooter, fi.penaltyShooterIdx, pick, 1.02, attackingRight, ball, gs);
            if (fi.gkDiveDir === 0 && gs.controlScheme === 'aiVoice') {
              fi.gkDiveDir = [-1, 0, 1][Math.floor(Math.random() * 3)];
            }
            fi.penaltyShotTaken = true;
            fi.penaltyResolveTimer = 2.4;
          }
        }
        return;
      }

      // Penalty ball in flight + GK dive
      ball.x += ball.vx * delta;
      ball.y += ball.vy * delta;
      ball.z += ball.vz * delta;
      ball.vy -= 18 * delta;
      if (ball.y < GAMEPLAY.BALL_RADIUS) {
        ball.y = GAMEPLAY.BALL_RADIUS;
        ball.vy *= -0.35;
      }

      if (gk) {
        gk.z += fi.gkDiveDir * GAMEPLAY.GK_DIVE_SPEED * 0.6 * delta;
        gk.z = Math.max(-PITCH.GOAL_WIDTH / 2, Math.min(PITCH.GOAL_WIDTH / 2, gk.z));
        if (fi.gkDiveDir !== 0) {
          gk.diveTimer = 0.35;
          gk.diveDir = fi.gkDiveDir;
        }
        if (distance(gk.x, gk.z, ball.x, ball.z) < 2.0 && ball.y < PITCH.GOAL_HEIGHT) {
          // Penalty saved!
          gk.hasBall = true;
          gs.playerWithBall = fi.penaltyGkIdx;
          ball.vx = 0; ball.vy = 0; ball.vz = 0;
          fi.active = false;
          playCrowdRoar(0.85);
          gs.voice.lastCommandLabel = 'PENALTY SAVED!';
          gs.phase = 'playing';
          return;
        }
      }

      const ballInGoalHeight = ball.y < PITCH.GOAL_HEIGHT;
      const ballInGoalWidth = Math.abs(ball.z) < PITCH.GOAL_WIDTH / 2;
      if (Math.abs(ball.x) > PITCH.HALF_LENGTH && ballInGoalWidth && ballInGoalHeight) {
        const scoringTeam = ball.x > 0
          ? (attackingRight ? 'home' : 'away')
          : (attackingRight ? 'away' : 'home');
        fi.active = false;
        gs.lastTouchPlayerIdx = fi.penaltyShooterIdx;
        recordGoal(scoringTeam, ball.x > 0 ? PITCH.HALF_LENGTH : -PITCH.HALF_LENGTH, gs);
        return;
      }

      fi.penaltyResolveTimer -= delta;
      if (fi.penaltyResolveTimer <= 0 || Math.abs(ball.x) > PITCH.HALF_LENGTH + 3) {
        fi.active = false;
        gs.phase = 'playing';
      }
      return;
    }

    // ── Phase: Throw-In ─────────────────────────────────────
    if (gs.phase === 'throwin') {
      const sp = gs.setPieceInfo;
      sp.timer -= delta;
      const takerIdx = sp.takerIdx;
      const taker = players[takerIdx];
      const isHomeThrow = sp.team === 'home';

      // Keep ball overhead in thrower's hands
      if (taker) {
        const sideSign = sp.spotZ >= 0 ? 1 : -1;
        ball.x = taker.x;
        ball.z = taker.z - sideSign * 0.22;
        ball.y = 2.05;
      }

      const userTriggered = isHomeThrow && (input.pass || input.throughBall || input.shoot || directive.action === 'pass_target' || directive.action === 'through_target');
      if (userTriggered || sp.timer <= 0) {
        if (taker) {
          let targetIdx = (isHomeThrow && directive.targetPlayerIdx !== null)
            ? directive.targetPlayerIdx
            : -1;
          if (targetIdx === -1 || targetIdx === takerIdx) {
            // Find nearest open teammate inside the pitch
            const start = isHomeThrow ? 1 : 12;
            const end = isHomeThrow ? 11 : 22;
            let bestDist = Infinity;
            for (let i = start; i < end; i++) {
              if (i === takerIdx) continue;
              const d = distance(taker.x, taker.z, players[i].x, players[i].z);
              if (d > 3 && d < bestDist) { bestDist = d; targetIdx = i; }
            }
          }
          const target = players[targetIdx];
          if (target) {
            const dir = normalize(target.x - taker.x, target.z - taker.z);
            const spd = (input.throughBall || directive.action === 'through_target') ? 21 : 15;
            ball.vx = dir.x * spd;
            ball.vz = dir.z * spd;
            ball.vy = 2.8;
            taker.rotation = Math.atan2(dir.z, dir.x);
            if (isHomeThrow && targetIdx > 0 && targetIdx < 11) {
              gs.controlledPlayerIndex = targetIdx;
            }
          } else {
            const inwardZ = sp.spotZ >= 0 ? -1 : 1;
            ball.vx = (isHomeThrow === attackingRight ? 1 : -1) * 8;
            ball.vz = inwardZ * 12;
            ball.vy = 2.6;
          }
          taker.hasBall = false;
          taker.pickupCooldown = 0.35;
          gs.lastTouchTeam = sp.team;
        }
        gs.playerWithBall = null;
        input.pass = false;
        input.throughBall = false;
        input.shoot = false;
        directive.action = null;
        gs.phase = 'playing';
      }
      return;
    }

    // ── Phase: Corner Kick ──────────────────────────────────
    if (gs.phase === 'corner') {
      const sp = gs.setPieceInfo;
      sp.timer -= delta;
      const takerIdx = sp.takerIdx;
      const taker = players[takerIdx];
      const isHomeCorner = sp.team === 'home';

      const userTriggered = isHomeCorner && (input.pass || input.throughBall || input.shoot || directive.action === 'pass_target' || directive.action === 'through_target' || directive.action === 'shoot_target');
      if (userTriggered || sp.timer <= 0) {
        if (taker) {
          const xSign = sp.spotX >= 0 ? 1 : -1;
          const boxTargetX = xSign * (PITCH.HALF_LENGTH - 10.5);
          let targetIdx = (isHomeCorner && directive.targetPlayerIdx !== null)
            ? directive.targetPlayerIdx
            : -1;

          if (targetIdx === -1 || targetIdx === takerIdx) {
            // Find attacker inside the penalty box
            const start = isHomeCorner ? 1 : 12;
            const end = isHomeCorner ? 11 : 22;
            let bestDist = Infinity;
            for (let i = start; i < end; i++) {
              if (i === takerIdx) continue;
              const d = distance(players[i].x, players[i].z, boxTargetX, 0);
              if (d < bestDist) { bestDist = d; targetIdx = i; }
            }
          }

          const target = players[targetIdx];
          const tx = target ? target.x : boxTargetX;
          const tz = target ? target.z : 0;
          const dir = normalize(tx - sp.spotX, tz - sp.spotZ);
          const isDriven = input.shoot || directive.action === 'shoot_target';
          ball.vx = dir.x * (isDriven ? 26 : 21);
          ball.vz = dir.z * (isDriven ? 26 : 21);
          ball.vy = isDriven ? 4.2 : 6.4;
          taker.rotation = Math.atan2(dir.z, dir.x);
          taker.hasBall = false;
          taker.kickTimer = 0.3;
          taker.pickupCooldown = 0.4;
          gs.lastTouchTeam = sp.team;

          if (isHomeCorner && targetIdx > 0 && targetIdx < 11) {
            gs.controlledPlayerIndex = targetIdx;
          }
        }
        gs.playerWithBall = null;
        input.pass = false;
        input.throughBall = false;
        input.shoot = false;
        directive.action = null;
        gs.phase = 'playing';
      }
      return;
    }

    // ── Phase: Goal Celebration & Instant Slow-Mo Replay ────
    if (gs.phase === 'goal') {
      gs.goalTimer -= delta;

      // After 1.2s celebration, play back last ~3.4s from replay buffer at 0.5x speed!
      if (gs.goalTimer <= 3.4 && gs.replay.buffer.length > 5) {
        gs.replay.active = true;
        const step = delta * 18; // ~0.5x slow motion on 30fps snapshots
        gs.replay.playIndex = Math.min(gs.replay.buffer.length - 1, gs.replay.playIndex + step);
        const snap = gs.replay.buffer[Math.floor(gs.replay.playIndex)];
        if (snap) {
          ball.x = snap.ball.x;
          ball.y = snap.ball.y;
          ball.z = snap.ball.z;
          for (let i = 0; i < 22; i++) {
            if (snap.players[i]) {
              players[i].x = snap.players[i].x;
              players[i].z = snap.players[i].z;
              players[i].rotation = snap.players[i].rot;
            }
          }
        }
      }

      if (gs.goalTimer <= 0) {
        gs.replay.active = false;
        gs.replay.buffer = [];
        resetPositionsForKickoff();
        const lastGoal = gs.lastGoalTeam;
        if (lastGoal === 'home') {
          let bestI = 12;
          let bestD = Infinity;
          for (let i = 12; i < 22; i++) {
            const d = Math.abs(players[i].x) + Math.abs(players[i].z);
            if (d < bestD) { bestD = d; bestI = i; }
          }
          gs.playerWithBall = bestI;
          players[bestI].hasBall = true;
        } else {
          let bestI = 1;
          let bestD = Infinity;
          for (let i = 1; i < 11; i++) {
            const d = Math.abs(players[i].x) + Math.abs(players[i].z);
            if (d < bestD) { bestD = d; bestI = i; }
          }
          gs.playerWithBall = bestI;
          players[bestI].hasBall = true;
          gs.controlledPlayerIndex = bestI;
        }
        gs.phase = 'kickoff';
        gs.kickoffTimer = GAMEPLAY.KICKOFF_DELAY;
      }
      return;
    }

    if (gs.phase === 'fulltime') return;

    // Track possession & record Instant Replay buffer
    if (gs.playerWithBall !== null) {
      if (players[gs.playerWithBall].team === 'home') gs.stats.homePossessionTime += delta;
      else gs.stats.awayPossessionTime += delta;
    }
    if (frameCount % 2 === 0) {
      gs.replay.buffer.push({
        ball: { x: ball.x, y: ball.y, z: ball.z },
        players: players.map((p) => ({ x: p.x, z: p.z, rot: p.rotation })),
      });
      if (gs.replay.buffer.length > 105) gs.replay.buffer.shift();
    }

    // Update match time
    gs.matchTime += delta;
    if (gs.matchTime >= GAMEPLAY.HALF_DURATION) {
      if (gs.currentHalf === 1) {
        gs.currentHalf = 2;
        gs.matchTime = 0;
        gs.attackingRight = !gs.attackingRight;
        resetPositionsForKickoff();
        let bestI = 12;
        let bestD = Infinity;
        for (let i = 12; i < 22; i++) {
          const d = Math.abs(players[i].x) + Math.abs(players[i].z);
          if (d < bestD) { bestD = d; bestI = i; }
        }
        gs.playerWithBall = bestI;
        players[bestI].hasBall = true;
        gs.phase = 'kickoff';
        gs.kickoffTimer = GAMEPLAY.KICKOFF_DELAY;
        playWhistle('kickoff');
        return;
      } else {
        if (gs.homeScore === gs.awayScore) {
          startPenaltyShootout(gs);
          return;
        }
        finishFullMatch(gs);
        return;
      }
    }

    // ═══════════════════════════════════════════════════════════
    // 1. PROCESS USER INPUT + AI VOICE DIRECTIVES / AUTOPILOT
    // ═══════════════════════════════════════════════════════════
    const ctrlIdx = gs.controlledPlayerIndex;
    const ctrl = players[ctrlIdx];
    const staminaFactor = ctrl.stamina < 30 ? 0.78 : 1.0;
    const baseSpeed = GAMEPLAY.PLAYER_SPEED * (ctrl.pace / 0.8) * staminaFactor;

    let moveX = 0;
    let moveZ = 0;
    if (input.up) moveX += (attackingRight ? 1 : -1);
    if (input.down) moveX -= (attackingRight ? 1 : -1);
    if (input.left) moveZ -= 1;
    if (input.right) moveZ += 1;

    if (gs.gamepadConnected && gs.matchMode !== 'onlineGuest') {
      if (Math.abs(gs.gamepadAxisZ) > 0.2) moveX += -gs.gamepadAxisZ * (attackingRight ? 1 : -1);
      if (Math.abs(gs.gamepadAxisX) > 0.2) moveZ += gs.gamepadAxisX;
    }

    const hasManualMove = Math.abs(moveX) > 0.05 || Math.abs(moveZ) > 0.05;

    // Stamina drain & recovery for controlled player
    if ((hasManualMove && input.sprint) || directive.sprint) {
      ctrl.stamina = Math.max(5, ctrl.stamina - 9.5 * delta);
    } else {
      ctrl.stamina = Math.min(100, ctrl.stamina + 3.5 * delta);
    }

    // Special handling when Home GK is holding the ball or commanded to dive/parry/clear
    if (ctrlIdx === 0 && ctrl.hasBall) {
      if (input.pass || directive.action === 'pass_target') {
        distributeFromGK(0, 'pass', gs, directive.targetPlayerIdx);
        input.pass = false;
        directive.action = null;
      } else if (input.throughBall || directive.action === 'gk_kick') {
        distributeFromGK(0, 'kick', gs);
        input.throughBall = false;
        directive.action = null;
      } else if (input.shoot || directive.action === 'clear') {
        distributeFromGK(0, 'clear', gs);
        input.shoot = false;
        directive.action = null;
      }
    } else if (directive.action === 'gk_dive') {
      const gk = players[0];
      const diveSign = directive.dirZ || (ball.z >= gk.z ? 1 : -1);
      gk.diveTimer = 0.55;
      gk.diveDir = diveSign;
      gk.z = Math.max(-PITCH.GOAL_WIDTH / 2 - 1, Math.min(PITCH.GOAL_WIDTH / 2 + 1, gk.z + diveSign * 4.5));
      directive.action = null;
      directive.timer = 0;
    } else if (directive.action === 'gk_parry') {
      const gk = players[0];
      gk.parryTimer = 0.45;
      if (distance(gk.x, gk.z, ball.x, ball.z) < 5.5 && gs.playerWithBall === null) {
        const homeDefendX = getDefendGoalX('home', attackingRight);
        const awaySign = homeDefendX < 0 ? 1 : -1;
        const parryDir = normalize(awaySign, ball.z >= gk.z ? 0.9 : -0.9);
        ball.vx = parryDir.x * 22;
        ball.vz = parryDir.z * 22;
        ball.vy = 4.5;
        gs.voice.lastCommandLabel = `${gk.name.toUpperCase()} PARRIES!`;
      }
      directive.action = null;
      directive.timer = 0;
    } else if (directive.action === 'gk_kick' && players[0].hasBall) {
      distributeFromGK(0, 'kick', gs);
      directive.action = null;
    } else if (directive.action === 'clear' && gs.playerWithBall === null && distance(players[0].x, players[0].z, ball.x, ball.z) < 10) {
      // Sweeper-keeper emergency clearance on loose ball in box!
      const gk = players[0];
      const forwardSign = attackingRight ? 1 : -1;
      const dir = normalize(forwardSign * 42, (gk.z >= 0 ? 16 : -16) - gk.z);
      ball.vx = dir.x * GAMEPLAY.SHOT_POWER * 1.12;
      ball.vz = dir.z * GAMEPLAY.SHOT_POWER * 1.12;
      ball.vy = 8.2;
      gk.kickTimer = 0.34;
      gk.pickupCooldown = 0.4;
      gs.voice.lastCommandLabel = `SWEEPER CLEARANCE BY ${gk.name.toUpperCase()}!`;
      directive.action = null;
      directive.timer = 0;
    } else if (directive.action === 'shoot_target') {
      let shooterIdx = (gs.playerWithBall !== null && gs.playerWithBall > 0 && gs.playerWithBall < 11)
        ? gs.playerWithBall
        : null;
      if (shooterIdx === null && gs.playerWithBall === null && ctrlIdx > 0 && distance(ctrl.x, ctrl.z, ball.x, ball.z) < 2.4) {
        shooterIdx = ctrlIdx;
      }
      if (shooterIdx !== null) {
        executeTargetedShot(
          players[shooterIdx],
          shooterIdx,
          directive.shotPlacement,
          directive.shotPowerMult,
          attackingRight,
          ball,
          gs
        );
        directive.action = null;
        directive.timer = 0;
      } else if (!hasManualMove) {
        const dir = normalize(ball.x - ctrl.x, ball.z - ctrl.z);
        moveWithAvoidance(ctrl, dir.x, dir.z, baseSpeed * GAMEPLAY.SPRINT_MULTIPLIER, delta, 11, 22, players);
        if (gs.playerWithBall !== null && players[gs.playerWithBall].team === 'away') {
          attemptTackle(ctrlIdx, gs.playerWithBall, gs);
        }
      }
    } else if (directive.action === 'pass_target' || directive.action === 'through_target') {
      const isThrough = directive.action === 'through_target';
      let passerIdx = (gs.playerWithBall !== null && gs.playerWithBall < 11)
        ? gs.playerWithBall
        : null;
      if (passerIdx === null && gs.playerWithBall === null && distance(ctrl.x, ctrl.z, ball.x, ball.z) < 2.4) {
        passerIdx = ctrlIdx;
      }

      if (passerIdx !== null) {
        if (passerIdx === 0) {
          distributeFromGK(0, 'pass', gs, directive.targetPlayerIdx);
        } else {
          const passer = players[passerIdx];
          let targetIdx = directive.targetPlayerIdx;
          const dirX = directive.dirX || (attackingRight ? 1 : -1);
          const dirZ = directive.dirZ || 0;
          if (targetIdx === null || targetIdx === passerIdx || targetIdx < 0 || targetIdx >= 11) {
            targetIdx = findBestPassTarget(passerIdx, dirX, dirZ);
          }
          const spd = isThrough ? GAMEPLAY.THROUGH_BALL_SPEED : GAMEPLAY.PASS_SPEED;
          if (targetIdx !== -1 && targetIdx !== passerIdx) {
            const target = players[targetIdx];
            const lead = isThrough ? (attackingRight ? 6 : -6) : 0;
            const dir = normalize((target.x + lead) - passer.x, target.z - passer.z);
            ball.vx = dir.x * spd;
            ball.vz = dir.z * spd;
            ball.vy = isThrough ? 1.4 : 0.45;
            passer.rotation = Math.atan2(dir.z, dir.x);
            passer.hasBall = false;
            passer.kickTimer = 0.24;
            passer.pickupCooldown = 0.3;
            gs.lastTouchTeam = 'home';
            gs.lastTouchPlayerIdx = passerIdx;
            gs.playerWithBall = null;
            playPass();
            if (targetIdx > 0 && targetIdx < 11) {
              gs.controlledPlayerIndex = targetIdx;
            }
          } else {
            // Directional kick fallback if no teammate sits inside cone/range
            const dir = normalize(dirX, dirZ);
            ball.vx = dir.x * spd;
            ball.vz = dir.z * spd;
            ball.vy = isThrough ? 1.4 : 0.45;
            passer.rotation = Math.atan2(dir.z, dir.x);
            passer.hasBall = false;
            passer.kickTimer = 0.24;
            passer.pickupCooldown = 0.3;
            gs.lastTouchTeam = 'home';
            gs.lastTouchPlayerIdx = passerIdx;
            gs.playerWithBall = null;
            playPass();
          }
        }
        directive.action = null;
        directive.timer = 0;
      } else if (!hasManualMove) {
        const dir = normalize(ball.x - ctrl.x, ball.z - ctrl.z);
        moveWithAvoidance(ctrl, dir.x, dir.z, baseSpeed * GAMEPLAY.SPRINT_MULTIPLIER, delta, 11, 22, players);
        if (gs.playerWithBall !== null && players[gs.playerWithBall].team === 'away') {
          attemptTackle(ctrlIdx, gs.playerWithBall, gs);
        }
      }
    } else if (directive.action === 'clear' && (
      (gs.playerWithBall !== null && gs.playerWithBall < 11) ||
      (gs.playerWithBall === null && distance(ctrl.x, ctrl.z, ball.x, ball.z) < 2.4)
    )) {
      const clearerIdx = (gs.playerWithBall !== null && gs.playerWithBall < 11) ? gs.playerWithBall : ctrlIdx;
      const clearer = players[clearerIdx];
      const clearX = attackingRight ? 1 : -1;
      const clearZ = clearer.z > 0 ? 0.4 : -0.4;
      const dir = normalize(clearX, clearZ);
      ball.vx = dir.x * GAMEPLAY.SHOT_POWER * 1.05;
      ball.vz = dir.z * GAMEPLAY.SHOT_POWER * 1.05;
      ball.vy = 6.5;
      clearer.hasBall = false;
      clearer.kickTimer = 0.3;
      clearer.pickupCooldown = 0.35;
      gs.lastTouchTeam = 'home';
      gs.lastTouchPlayerIdx = clearerIdx;
      gs.playerWithBall = null;
      playKick();
      directive.action = null;
      directive.timer = 0;
    } else if (directive.action === 'hold' && !hasManualMove) {
      let nearestOpp = null;
      let nearestD = Infinity;
      for (let j = 11; j < 22; j++) {
        const d = distance(ctrl.x, ctrl.z, players[j].x, players[j].z);
        if (d < nearestD) { nearestD = d; nearestOpp = players[j]; }
      }
      if (nearestOpp && nearestD < 6) {
        const awayDir = normalize(ctrl.x - nearestOpp.x, ctrl.z - nearestOpp.z);
        ctrl.x += awayDir.x * baseSpeed * 0.35 * delta;
        ctrl.z += awayDir.z * baseSpeed * 0.35 * delta;
        const cl = clampToPitch(ctrl.x, ctrl.z);
        ctrl.x = cl.x; ctrl.z = cl.z;
        ctrl.rotation = Math.atan2(awayDir.z, awayDir.x);
        ctrl.vx = awayDir.x * baseSpeed * 0.35;
        ctrl.vz = awayDir.z * baseSpeed * 0.35;
      } else {
        ctrl.vx = 0;
        ctrl.vz = 0;
      }
    } else if ((directive.action === 'sprint_dir' || directive.action === 'dribble_dir') && !hasManualMove) {
      let spd = baseSpeed * (directive.sprint ? GAMEPLAY.SPRINT_MULTIPLIER : 1.0);
      if (ctrl.hasBall) spd *= GAMEPLAY.DRIBBLE_PENALTY;
      moveWithAvoidance(ctrl, directive.dirX, directive.dirZ, spd, delta, 11, 22, players);
    } else if (directive.action === 'press' && !hasManualMove) {
      const dir = normalize(ball.x - ctrl.x, ball.z - ctrl.z);
      moveWithAvoidance(ctrl, dir.x, dir.z, baseSpeed * GAMEPLAY.SPRINT_MULTIPLIER, delta, 11, 22, players);
      if (gs.playerWithBall !== null && players[gs.playerWithBall].team === 'away') {
        if (attemptTackle(ctrlIdx, gs.playerWithBall, gs)) {
          directive.action = null;
          directive.timer = 0;
        }
      }
    } else if (hasManualMove) {
      let speed = baseSpeed * (input.sprint ? GAMEPLAY.SPRINT_MULTIPLIER : 1);
      if (ctrl.hasBall) speed *= GAMEPLAY.DRIBBLE_PENALTY;
      const norm = normalize(moveX, moveZ);
      ctrl.x += norm.x * speed * delta;
      ctrl.z += norm.z * speed * delta;
      const clamped = clampToPitch(ctrl.x, ctrl.z);
      ctrl.x = clamped.x;
      ctrl.z = clamped.z;
      ctrl.rotation = Math.atan2(norm.z, norm.x);
      ctrl.vx = norm.x * speed;
      ctrl.vz = norm.z * speed;
    } else if (gs.controlScheme === 'aiVoice') {
      const homeGoalX = getGoalX('home', attackingRight);
      if (ctrl.hasBall) {
        let pressured = false;
        for (let j = 11; j < 22; j++) {
          if (distance(ctrl.x, ctrl.z, players[j].x, players[j].z) < 3.4) {
            pressured = true;
            break;
          }
        }
        const distToGoal = Math.abs(homeGoalX - ctrl.x);
        if (distToGoal < 24) {
          const corners = ['top-left', 'bottom-left', 'top-right', 'bottom-right'];
          const pick = corners[Math.floor(Math.random() * corners.length)];
          executeTargetedShot(ctrl, ctrlIdx, pick, 1.0, attackingRight, ball, gs);
          gs.voice.lastCommandLabel = `AI AUTO: SHOOT ${pick.toUpperCase()}`;
        } else if (pressured) {
          const passTarget = findBestPassTarget(ctrlIdx, attackingRight ? 1 : -1, 0);
          if (passTarget !== -1) {
            const t = players[passTarget];
            const dir = normalize(t.x - ctrl.x, t.z - ctrl.z);
            ball.vx = dir.x * GAMEPLAY.PASS_SPEED;
            ball.vz = dir.z * GAMEPLAY.PASS_SPEED;
            ball.vy = 0.4;
            ctrl.hasBall = false;
            gs.playerWithBall = null;
            if (passTarget > 0) gs.controlledPlayerIndex = passTarget;
            gs.voice.lastCommandLabel = `AI AUTO: PASS -> #${t.number} ${t.name.toUpperCase()}`;
          } else {
            const dir = normalize(homeGoalX - ctrl.x, -ctrl.z * 0.25);
            moveWithAvoidance(ctrl, dir.x, dir.z, baseSpeed * GAMEPLAY.DRIBBLE_PENALTY, delta, 11, 22, players);
          }
        } else {
          const dir = normalize(homeGoalX - ctrl.x, -ctrl.z * 0.25 + Math.sin(gs.matchTime * 1.8) * 0.35);
          moveWithAvoidance(ctrl, dir.x, dir.z, baseSpeed * 1.15 * GAMEPLAY.DRIBBLE_PENALTY, delta, 11, 22, players);
        }
      } else {
        const dir = normalize(ball.x - ctrl.x, ball.z - ctrl.z);
        moveWithAvoidance(ctrl, dir.x, dir.z, baseSpeed * 1.1, delta, 11, 22, players);
        if (gs.playerWithBall !== null && players[gs.playerWithBall].team === 'away') {
          attemptTackle(ctrlIdx, gs.playerWithBall, gs);
        }
      }
    } else {
      ctrl.vx = 0;
      ctrl.vz = 0;
    }

    // Manual Shoot (uses charged release power!)
    if (input.shoot && gs.playerWithBall === ctrlIdx && ctrlIdx !== 0) {
      const chargeMult = 0.7 + (gs.charge.releasePower || 0.65) * 0.55;
      gs.charge.releasePower = 0;
      const placement = input.left ? 'bottom-left' : input.right ? 'bottom-right' : 'center';
      executeTargetedShot(ctrl, ctrlIdx, placement, chargeMult, attackingRight, ball, gs);
      input.shoot = false;
    }

    // Manual Pass (with charged speed, offside check, & auto-switch)
    if (input.pass && gs.playerWithBall === ctrlIdx && ctrlIdx !== 0) {
      const facingX = Math.cos(ctrl.rotation);
      const facingZ = Math.sin(ctrl.rotation);
      const targetIdx = findNearestTeammateInCone(ctrlIdx, facingX, facingZ, Math.PI / 1.8);
      if (targetIdx !== -1) {
        const target = players[targetIdx];
        if (checkOffsideOnPass(ctrlIdx, targetIdx, gs)) {
          ctrl.hasBall = false;
          gs.playerWithBall = null;
          triggerOffside('home', target.x, target.z, gs);
          input.pass = false;
          return;
        }
        const passMult = 0.82 + (gs.charge.releasePower || 0.5) * 0.36;
        gs.charge.releasePower = 0;
        const dir = normalize(target.x - ctrl.x, target.z - ctrl.z);
        ball.vx = dir.x * GAMEPLAY.PASS_SPEED * passMult;
        ball.vz = dir.z * GAMEPLAY.PASS_SPEED * passMult;
        ball.vy = 0.5;
        ctrl.hasBall = false;
        ctrl.kickTimer = 0.24;
        ctrl.pickupCooldown = 0.3;
        gs.lastTouchTeam = 'home';
        gs.lastTouchPlayerIdx = ctrlIdx;
        gs.playerWithBall = null;
        playPass();
        if (targetIdx > 0 && targetIdx < 11) {
          gs.controlledPlayerIndex = targetIdx;
        }
      }
      input.pass = false;
    }

    // Manual Through ball (with offside check)
    if (input.throughBall && gs.playerWithBall === ctrlIdx && ctrlIdx !== 0) {
      let bestTarget = -1;
      let bestScore = -Infinity;
      for (let i = 1; i < 11; i++) {
        if (i === ctrlIdx) continue;
        const p = players[i];
        const progressToGoal = attackingRight ? p.x : -p.x;
        const aheadOfBall = attackingRight ? (p.x > ctrl.x) : (p.x < ctrl.x);
        if (aheadOfBall) {
          const score = progressToGoal - distance(p.x, p.z, ctrl.x, ctrl.z) * 0.3;
          if (score > bestScore) {
            bestScore = score;
            bestTarget = i;
          }
        }
      }
      if (bestTarget !== -1) {
        const target = players[bestTarget];
        if (checkOffsideOnPass(ctrlIdx, bestTarget, gs)) {
          ctrl.hasBall = false;
          gs.playerWithBall = null;
          triggerOffside('home', target.x, target.z, gs);
          input.throughBall = false;
          return;
        }
        const leadX = target.x + (attackingRight ? 7 : -7);
        const dir = normalize(leadX - ctrl.x, target.z - ctrl.z);
        ball.vx = dir.x * GAMEPLAY.THROUGH_BALL_SPEED;
        ball.vz = dir.z * GAMEPLAY.THROUGH_BALL_SPEED;
        ball.vy = 1.25;
        ctrl.hasBall = false;
        ctrl.kickTimer = 0.26;
        ctrl.pickupCooldown = 0.3;
        gs.lastTouchTeam = 'home';
        gs.lastTouchPlayerIdx = ctrlIdx;
        gs.playerWithBall = null;
        playPass();
        if (bestTarget > 0 && bestTarget < 11) {
          gs.controlledPlayerIndex = bestTarget;
        }
      }
      input.throughBall = false;
    }

    // Manual Proper Tackling (with lunge toward carrier!)
    if (input.tackle && gs.playerWithBall !== ctrlIdx) {
      if (gs.playerWithBall !== null && players[gs.playerWithBall].team === 'away') {
        attemptTackle(ctrlIdx, gs.playerWithBall, gs);
      } else {
        // Lunge toward loose ball
        const dir = normalize(ball.x - ctrl.x, ball.z - ctrl.z);
        ctrl.tackleTimer = 0.25;
        ctrl.tackleCooldown = GAMEPLAY.TACKLE_COOLDOWN;
        ctrl.x += dir.x * 1.2;
        ctrl.z += dir.z * 1.2;
        ctrl.rotation = Math.atan2(dir.z, dir.x);
      }
      input.tackle = false;
    }

    // ═══════════════════════════════════════════════════════════
    // 2. AI FOR HOME TEAM (not controlled, not GK)
    // ═══════════════════════════════════════════════════════════
    const homeHasBall = isTeamInPossession('home');
    const homeGoalX = getGoalX('home', attackingRight);
    const homeDefendX = getDefendGoalX('home', attackingRight);
    const tacticShift = directive.tactic === 'attacking'
      ? (attackingRight ? 9 : -9)
      : directive.tactic === 'defensive'
        ? (attackingRight ? -9 : 9)
        : 0;

    for (let i = 1; i < 11; i++) {
      if (i === ctrlIdx) continue;
      const p = players[i];
      const aiSpeed = GAMEPLAY.PLAYER_SPEED * (p.pace / 0.8) * 0.92;

      if (p.hasBall) {
        let pressured = false;
        for (let j = 11; j < 22; j++) {
          if (distance(p.x, p.z, players[j].x, players[j].z) < 3) {
            pressured = true;
            break;
          }
        }
        if (pressured) {
          const targetIdx = findNearestTeammateInCone(i, Math.cos(p.rotation), Math.sin(p.rotation), Math.PI * 0.65);
          if (targetIdx !== -1) {
            const t = players[targetIdx];
            const dir = normalize(t.x - p.x, t.z - p.z);
            ball.vx = dir.x * GAMEPLAY.PASS_SPEED;
            ball.vz = dir.z * GAMEPLAY.PASS_SPEED;
            ball.vy = 0.3;
            p.hasBall = false;
            gs.playerWithBall = null;
          }
        } else {
          const dir = normalize(homeGoalX - p.x, -p.z * 0.3);
          p.x += dir.x * aiSpeed * GAMEPLAY.DRIBBLE_PENALTY * delta;
          p.z += dir.z * aiSpeed * GAMEPLAY.DRIBBLE_PENALTY * delta;
          p.rotation = Math.atan2(dir.z, dir.x);
          const clamped = clampToPitch(p.x, p.z);
          p.x = clamped.x; p.z = clamped.z;

          const distToGoal = Math.abs(homeGoalX - p.x);
          if (distToGoal < 25) {
            const shootAcc = p.shooting;
            const offZ = (Math.random() - 0.5) * (1 - shootAcc) * PITCH.GOAL_WIDTH;
            const sd = normalize(homeGoalX - p.x, offZ - p.z);
            ball.vx = sd.x * GAMEPLAY.SHOT_POWER * 0.9;
            ball.vz = sd.z * GAMEPLAY.SHOT_POWER * 0.9;
            ball.vy = 2 + Math.random() * 3;
            p.hasBall = false;
            gs.playerWithBall = null;
          }
        }
      } else if (homeHasBall) {
        const carrierIdx = gs.playerWithBall;
        const carrier = carrierIdx !== null ? players[carrierIdx] : null;
        let targetX = p.homeX + tacticShift;
        let targetZ = p.homeZ;

        if (carrier) {
          const role = p.role;
          if (role === 'ST' || role === 'CF' || role === 'LW' || role === 'RW') {
            targetX = carrier.x + (attackingRight ? 12 : -12) + tacticShift * 0.5;
            targetZ = p.homeZ + Math.sin(gs.matchTime * 1.2 + i) * 6;
          } else if (role === 'CM' || role === 'CAM' || role === 'LM' || role === 'RM') {
            targetX = carrier.x + (attackingRight ? -5 : 5) + tacticShift * 0.5;
            targetZ = p.homeZ + (ball.z > 0 ? -5 : 5);
          } else {
            targetX = p.homeX + (attackingRight ? 5 : -5) + tacticShift * 0.4;
            targetZ = p.homeZ;
          }
        }

        const clamped = clampToPitch(targetX, targetZ);
        const dx = clamped.x - p.x;
        const dz = clamped.z - p.z;
        const dist = Math.sqrt(dx * dx + dz * dz);
        if (dist > 1) {
          const dir = normalize(dx, dz);
          p.x += dir.x * aiSpeed * delta;
          p.z += dir.z * aiSpeed * delta;
          p.rotation = Math.atan2(dir.z, dir.x);
        }
      } else {
        const distToBall = distance(p.x, p.z, ball.x, ball.z);
        if (gs.playerWithBall === null && distToBall < 10) {
          const dir = normalize(ball.x - p.x, ball.z - p.z);
          p.x += dir.x * aiSpeed * delta;
          p.z += dir.z * aiSpeed * delta;
          p.rotation = Math.atan2(dir.z, dir.x);
        } else {
          const defFactor = 0.6;
          const targetX = p.homeX * defFactor + (homeDefendX * 0.1) + tacticShift * 0.5;
          const targetZ = p.homeZ * defFactor;
          const clamped = clampToPitch(targetX, targetZ);
          const dx = clamped.x - p.x;
          const dz = clamped.z - p.z;
          const dist = Math.sqrt(dx * dx + dz * dz);
          if (dist > 1) {
            const dir = normalize(dx, dz);
            p.x += dir.x * aiSpeed * 0.8 * delta;
            p.z += dir.z * aiSpeed * 0.8 * delta;
            p.rotation = Math.atan2(dir.z, dir.x);
          }
        }
      }

      for (let j = 0; j < 11; j++) {
        if (j === i) continue;
        const other = players[j];
        const d = distance(p.x, p.z, other.x, other.z);
        if (d < 2.5 && d > 0.01) {
          const pushDir = normalize(p.x - other.x, p.z - other.z);
          p.x += pushDir.x * 0.5 * delta;
          p.z += pushDir.z * 0.5 * delta;
        }
      }

      const cl = clampToPitch(p.x, p.z);
      p.x = cl.x; p.z = cl.z;
    }

    // ═══════════════════════════════════════════════════════════
    // 2B. PLAYER 2 / ONLINE GUEST CONTROL (Away Team)
    // ═══════════════════════════════════════════════════════════
    const hasP2Control = gs.matchMode === 'local2p' || gs.matchMode === 'onlineHost';
    const p2Idx = gs.controlledAwayPlayerIndex;
    if (hasP2Control && p2Idx >= 11 && p2Idx < 22) {
      const p2 = players[p2Idx];
      const in2 = gs.inputP2;
      const p2BaseSpeed = GAMEPLAY.PLAYER_SPEED * (p2.pace / 0.8) * (p2.stamina < 30 ? 0.78 : 1.0);
      let p2X = 0;
      let p2Z = 0;
      if (in2.up) p2X += (attackingRight ? -1 : 1);
      if (in2.down) p2X -= (attackingRight ? -1 : 1);
      if (in2.left) p2Z -= 1;
      if (in2.right) p2Z += 1;
      if (in2.axZ) p2X += -in2.axZ * (attackingRight ? -1 : 1);
      if (in2.axX) p2Z += in2.axX;

      if (Math.abs(p2X) > 0.05 || Math.abs(p2Z) > 0.05) {
        let p2Spd = p2BaseSpeed * (in2.sprint ? GAMEPLAY.SPRINT_MULTIPLIER : 1);
        if (p2.hasBall) p2Spd *= GAMEPLAY.DRIBBLE_PENALTY;
        const norm = normalize(p2X, p2Z);
        p2.x += norm.x * p2Spd * delta;
        p2.z += norm.z * p2Spd * delta;
        const cl2 = clampToPitch(p2.x, p2.z);
        p2.x = cl2.x; p2.z = cl2.z;
        p2.rotation = Math.atan2(norm.z, norm.x);
        p2.vx = norm.x * p2Spd; p2.vz = norm.z * p2Spd;
        if (in2.sprint) p2.stamina = Math.max(5, p2.stamina - 9.5 * delta);
      } else {
        p2.vx = 0; p2.vz = 0;
        p2.stamina = Math.min(100, p2.stamina + 3.5 * delta);
      }

      if (in2.shoot && gs.playerWithBall === p2Idx) {
        executeTargetedShot(p2, p2Idx, in2.left ? 'bottom-left' : in2.right ? 'bottom-right' : 'center', 1.05, attackingRight, ball, gs);
        in2.shoot = false;
      }
      if (in2.pass && gs.playerWithBall === p2Idx) {
        const targetIdx = findNearestTeammateInCone(p2Idx, Math.cos(p2.rotation), Math.sin(p2.rotation), Math.PI / 1.8);
        if (targetIdx !== -1) {
          const target = players[targetIdx];
          const dir = normalize(target.x - p2.x, target.z - p2.z);
          ball.vx = dir.x * GAMEPLAY.PASS_SPEED;
          ball.vz = dir.z * GAMEPLAY.PASS_SPEED;
          ball.vy = 0.5;
          p2.hasBall = false;
          p2.kickTimer = 0.24;
          p2.pickupCooldown = 0.3;
          gs.lastTouchTeam = 'away';
          gs.lastTouchPlayerIdx = p2Idx;
          gs.playerWithBall = null;
          playPass();
          if (targetIdx > 11) gs.controlledAwayPlayerIndex = targetIdx;
        }
        in2.pass = false;
      }
      if (in2.throughBall && gs.playerWithBall === p2Idx) {
        const targetIdx = findBestPassTarget(p2Idx, attackingRight ? -1 : 1, 0);
        if (targetIdx !== -1) {
          const target = players[targetIdx];
          const dir = normalize(target.x + (attackingRight ? -6 : 6) - p2.x, target.z - p2.z);
          ball.vx = dir.x * GAMEPLAY.THROUGH_BALL_SPEED;
          ball.vz = dir.z * GAMEPLAY.THROUGH_BALL_SPEED;
          ball.vy = 1.25;
          p2.hasBall = false;
          p2.kickTimer = 0.26;
          p2.pickupCooldown = 0.3;
          gs.lastTouchTeam = 'away';
          gs.lastTouchPlayerIdx = p2Idx;
          gs.playerWithBall = null;
          playPass();
          if (targetIdx > 11) gs.controlledAwayPlayerIndex = targetIdx;
        }
        in2.throughBall = false;
      }
      if (in2.tackle && gs.playerWithBall !== p2Idx) {
        if (gs.playerWithBall !== null && players[gs.playerWithBall].team === 'home') {
          attemptTackle(p2Idx, gs.playerWithBall, gs);
        } else {
          const dir = normalize(ball.x - p2.x, ball.z - p2.z);
          p2.tackleTimer = 0.25;
          p2.tackleCooldown = GAMEPLAY.TACKLE_COOLDOWN;
          p2.x += dir.x * 1.2; p2.z += dir.z * 1.2;
          p2.rotation = Math.atan2(dir.z, dir.x);
        }
        in2.tackle = false;
      }
    }

    // ═══════════════════════════════════════════════════════════
    // 3. AI FOR AWAY TEAM (scaled by DIFFICULTY)
    // ═══════════════════════════════════════════════════════════
    const awayHasBall = isTeamInPossession('away');
    const awayGoalX = getGoalX('away', attackingRight);
    const awayDefendX = getDefendGoalX('away', attackingRight);

    for (let i = 12; i < 22; i++) {
      if (hasP2Control && i === p2Idx) continue;
      const p = players[i];
      const aiSpeed = GAMEPLAY.PLAYER_SPEED * (p.pace / 0.8) * 0.95 * diff.aiSpeedMult;

      if (p.hasBall) {
        let pressured = false;
        for (let j = 0; j < 11; j++) {
          if (distance(p.x, p.z, players[j].x, players[j].z) < 3.2) {
            pressured = true;
            break;
          }
        }

        const distToGoal = Math.abs(awayGoalX - p.x);

        if (distToGoal < 24 && !pressured) {
          const shootAcc = Math.min(0.98, p.shooting * diff.aiShotAccuracy);
          const offZ = (Math.random() - 0.5) * (1 - shootAcc) * PITCH.GOAL_WIDTH;
          const sd = normalize(awayGoalX - p.x, offZ - p.z);
          ball.vx = sd.x * GAMEPLAY.SHOT_POWER;
          ball.vz = sd.z * GAMEPLAY.SHOT_POWER;
          ball.vy = 2 + Math.random() * 4;
          p.hasBall = false;
          gs.playerWithBall = null;
        } else if (pressured && Math.random() < diff.aiPassIq) {
          let bestPass = -1;
          let bestPassScore = -Infinity;
          for (let j = 11; j < 22; j++) {
            if (j === i || players[j].isGK) continue;
            const t = players[j];
            const dist = distance(p.x, p.z, t.x, t.z);
            if (dist < 5 || dist > 42) continue;
            let blocked = false;
            for (let k = 0; k < 11; k++) {
              const def = players[k];
              if (distance(t.x, t.z, def.x, def.z) < 2.5) { blocked = true; break; }
            }
            if (!blocked) {
              const progressToGoal = attackingRight ? -t.x : t.x;
              const score = progressToGoal - dist * 0.2;
              if (score > bestPassScore) {
                bestPassScore = score;
                bestPass = j;
              }
            }
          }
          if (bestPass !== -1) {
            const t = players[bestPass];
            const dir = normalize(t.x - p.x, t.z - p.z);
            ball.vx = dir.x * GAMEPLAY.PASS_SPEED;
            ball.vz = dir.z * GAMEPLAY.PASS_SPEED;
            ball.vy = 0.3;
            p.hasBall = false;
            gs.playerWithBall = null;
          } else {
            const dir = normalize(awayGoalX - p.x, -p.z * 0.2);
            moveWithAvoidance(p, dir.x, dir.z, aiSpeed * GAMEPLAY.DRIBBLE_PENALTY, delta, 0, 11, players);
          }
        } else {
          const randZ = Math.sin(gs.matchTime * 2 + i) * 0.4;
          const dir = normalize(awayGoalX - p.x, -p.z * 0.3 + randZ);
          moveWithAvoidance(p, dir.x, dir.z, aiSpeed * GAMEPLAY.DRIBBLE_PENALTY, delta, 0, 11, players);

          if (distToGoal < 28) {
            const shootChance = p.shooting * 0.5 * diff.aiShootFreq;
            if (Math.random() < shootChance * delta * 2) {
              const shootAcc = Math.min(0.98, p.shooting * diff.aiShotAccuracy);
              const offZ = (Math.random() - 0.5) * (1 - shootAcc) * PITCH.GOAL_WIDTH;
              const sd = normalize(awayGoalX - p.x, offZ - p.z);
              ball.vx = sd.x * GAMEPLAY.SHOT_POWER;
              ball.vz = sd.z * GAMEPLAY.SHOT_POWER;
              ball.vy = 2 + Math.random() * 3;
              p.hasBall = false;
              gs.playerWithBall = null;
            }
          }
        }
      } else if (awayHasBall) {
        const carrierIdx = gs.playerWithBall;
        const carrier = carrierIdx !== null ? players[carrierIdx] : null;
        let targetX = p.homeX;
        let targetZ = p.homeZ;

        if (carrier && carrierIdx !== i) {
          const role = p.role;
          if (role === 'ST' || role === 'CF' || role === 'LW' || role === 'RW') {
            targetX = carrier.x + (attackingRight ? -12 : 12);
            targetZ = p.homeZ + Math.sin(gs.matchTime * 1.5 + i * 0.7) * 8;
            if (Math.abs(targetX) < PITCH.HALF_LENGTH - 5) {
              targetZ += (i % 2 === 0 ? 8 : -8);
            }
          } else if (role === 'CM' || role === 'CAM' || role === 'CDM' || role === 'LM' || role === 'RM') {
            targetX = (carrier.x + p.homeX) * 0.5;
            targetZ = p.homeZ + Math.sin(gs.matchTime + i) * 5;
          } else {
            targetX = p.homeX + (attackingRight ? -3 : 3);
            targetZ = p.homeZ;
          }
        }

        const clamped = clampToPitch(targetX, targetZ);
        const dx = clamped.x - p.x;
        const dz = clamped.z - p.z;
        const dist = Math.sqrt(dx * dx + dz * dz);
        if (dist > 1) {
          const dir = normalize(dx, dz);
          p.x += dir.x * aiSpeed * delta;
          p.z += dir.z * aiSpeed * delta;
          p.rotation = Math.atan2(dir.z, dir.x);
        }
      } else {
        const distToBall = distance(p.x, p.z, ball.x, ball.z);

        let nearestToBall = 12;
        let nearestDist = Infinity;
        for (let j = 12; j < 22; j++) {
          if (players[j].isGK) continue;
          const d = distance(players[j].x, players[j].z, ball.x, ball.z);
          if (d < nearestDist) { nearestDist = d; nearestToBall = j; }
        }

        if (i === nearestToBall || (gs.playerWithBall === null && distToBall < diff.pressDistance)) {
          const dir = normalize(ball.x - p.x, ball.z - p.z);
          p.x += dir.x * aiSpeed * 1.05 * delta;
          p.z += dir.z * aiSpeed * 1.05 * delta;
          p.rotation = Math.atan2(dir.z, dir.x);

          if (gs.playerWithBall !== null && players[gs.playerWithBall].team === 'home') {
            const carrierIdx = gs.playerWithBall;
            const carrier = players[carrierIdx];
            const td = distance(p.x, p.z, carrier.x, carrier.z);
            if (td < GAMEPLAY.TACKLE_RANGE && p.tackleCooldown <= 0) {
              if (Math.random() < diff.aiTackleRate * delta * 3.5) {
                attemptTackle(i, carrierIdx, gs);
              }
            }
          }
        } else {
          let markTarget = null;
          let markDist = Infinity;
          for (let j = 0; j < 11; j++) {
            const hp = players[j];
            const d = distance(p.homeX, p.homeZ, hp.x, hp.z);
            if (d < markDist && d < 20) {
              markDist = d;
              markTarget = hp;
            }
          }

          let targetX, targetZ;
          if (markTarget && distance(ball.x, ball.z, awayDefendX, 0) < 40) {
            targetX = (markTarget.x + awayDefendX) * 0.5;
            targetZ = markTarget.z * 0.8;
          } else {
            targetX = p.homeX;
            targetZ = p.homeZ;
            const ballProgress = attackingRight ? -ball.x : ball.x;
            if (ballProgress > 0) {
              targetX = p.homeX * 0.7 + awayDefendX * 0.15;
            }
          }

          const clamped = clampToPitch(targetX, targetZ);
          const dx = clamped.x - p.x;
          const dz = clamped.z - p.z;
          const dist = Math.sqrt(dx * dx + dz * dz);
          if (dist > 1) {
            const dir = normalize(dx, dz);
            p.x += dir.x * aiSpeed * 0.85 * delta;
            p.z += dir.z * aiSpeed * 0.85 * delta;
            p.rotation = Math.atan2(dir.z, dir.x);
          }
        }
      }

      for (let j = 11; j < 22; j++) {
        if (j === i) continue;
        const other = players[j];
        const d = distance(p.x, p.z, other.x, other.z);
        if (d < 2.5 && d > 0.01) {
          const pushDir = normalize(p.x - other.x, p.z - other.z);
          p.x += pushDir.x * 0.5 * delta;
          p.z += pushDir.z * 0.5 * delta;
        }
      }

      const cl = clampToPitch(p.x, p.z);
      p.x = cl.x; p.z = cl.z;
    }

    // ═══════════════════════════════════════════════════════════
    // 4. GOALKEEPER AI (Handle, Parry, Pass, Kick, Clear)
    // ═══════════════════════════════════════════════════════════
    const gkIndices = [0, 11];
    for (const gkIdx of gkIndices) {
      const gk = players[gkIdx];
      const isHomeGK = gkIdx === 0;
      const reflex = isHomeGK ? 1.0 : diff.gkReflex;
      const goalLineX = isHomeGK
        ? getDefendGoalX('home', attackingRight)
        : getDefendGoalX('away', attackingRight);
      const goalSign = goalLineX > 0 ? 1 : -1;
      const gkBaseX = goalLineX - goalSign * 1.1;

      const targetZ = Math.max(-PITCH.GOAL_WIDTH / 2 - 2, Math.min(PITCH.GOAL_WIDTH / 2 + 2, ball.z));
      const dzGK = targetZ - gk.z;

      if (gk.hasBall) {
        gk.stateTimer = (gk.stateTimer || 0) + delta;

        // Check if opponents are pressing closely
        let oppNearby = false;
        const oppStart = isHomeGK ? 11 : 0;
        const oppEnd = isHomeGK ? 22 : 11;
        for (let k = oppStart; k < oppEnd; k++) {
          if (distance(gk.x, gk.z, players[k].x, players[k].z) < 11) {
            oppNearby = true;
            break;
          }
        }

        const holdLimit = isHomeGK ? (gs.controlScheme === 'aiVoice' ? 1.1 : 2.6) : 0.95;
        if (gk.stateTimer > holdLimit) {
          const mode = oppNearby ? 'clear' : (Math.random() < 0.55 ? 'pass' : 'kick');
          distributeFromGK(gkIdx, mode, gs);
        }
      } else {
        gk.stateTimer = 0;
        const dxGK = gkBaseX - gk.x;
        gk.x += dxGK * 3 * delta;

        if (Math.abs(dzGK) > 0.3) {
          const gkSpeed = GAMEPLAY.GK_SPEED * reflex;
          gk.z += Math.sign(dzGK) * Math.min(Math.abs(dzGK), gkSpeed * delta);
        }

        const ballHeadingToGoal =
          (goalSign > 0 && ball.vx > 5) || (goalSign < 0 && ball.vx < -5);
        const ballClose = Math.abs(ball.x - goalLineX) < 13;

        if (ballHeadingToGoal && ballClose) {
          const timeToGoal = Math.abs((goalLineX - ball.x) / (ball.vx || 0.001));
          const predictedZ = ball.z + ball.vz * timeToGoal;
          const diveTarget = Math.max(-PITCH.GOAL_WIDTH / 2 - 1, Math.min(PITCH.GOAL_WIDTH / 2 + 1, predictedZ));
          const diveDir = diveTarget - gk.z;
          if (Math.abs(diveDir) > 1.0 && gk.diveTimer <= 0) {
            gk.diveTimer = 0.45;
            gk.diveDir = Math.sign(diveDir);
          }
          gk.z += Math.sign(diveDir) * Math.min(Math.abs(diveDir), GAMEPLAY.GK_DIVE_SPEED * reflex * delta);
        }

        const distToBall = distance(gk.x, gk.z, ball.x, ball.z);
        const ballSpeed = Math.hypot(ball.vx, ball.vz);
        if (distToBall < GAMEPLAY.GK_RANGE * Math.min(1.18, reflex) && ball.y < PITCH.GOAL_HEIGHT + 0.5 && gs.playerWithBall === null && gk.pickupCooldown <= 0) {
          // If diving at stretch or facing a blistering shot -> Parry / Punch away safely!
          if ((ballSpeed > 25 && Math.random() < 0.46) || (gk.diveTimer > 0 && ballSpeed > 18)) {
            const awayX = -goalSign;
            const sideZ = (ball.z >= gk.z ? 1 : -1) * 0.9;
            const parry = normalize(awayX, sideZ);
            ball.vx = parry.x * 19;
            ball.vz = parry.z * 19;
            ball.vy = 4.6;
            gk.parryTimer = 0.42;
            gk.pickupCooldown = 0.4;
            gs.lastTouchTeam = gk.team;
            if (gk.team === 'home') gs.stats.homeSaves++;
            else gs.stats.awaySaves++;
            playKick(0.9);
            playCrowdRoar(0.7);
            gs.voice.lastCommandLabel = `🧤 PARRIED BY ${gk.name.toUpperCase()}!`;
          } else {
            gk.hasBall = true;
            gk.stateTimer = 0;
            gk.diveTimer = 0;
            gs.playerWithBall = gkIdx;
            gs.lastTouchTeam = gk.team;
            if (ballSpeed > 15) {
              if (gk.team === 'home') gs.stats.homeSaves++;
              else gs.stats.awaySaves++;
            }
            ball.vx = 0;
            ball.vy = 0;
            ball.vz = 0;
            if (isHomeGK) {
              gs.controlledPlayerIndex = 0; // Let user pass, kick, or clear!
            }
          }
        }
      }

      gk.rotation = Math.atan2(ball.z - gk.z, ball.x - gk.x);
      const clGK = clampToPitch(gk.x, gk.z);
      gk.x = clGK.x; gk.z = clGK.z;
    }

    // ═══════════════════════════════════════════════════════════
    // 5. BALL PHYSICS (Smooth Dribble + Goalpost/Crossbar Bounce)
    // ═══════════════════════════════════════════════════════════
    if (gs.playerWithBall !== null) {
      const carrier = players[gs.playerWithBall];
      gs.lastTouchTeam = carrier.team;
      const dribbleDir = { x: Math.cos(carrier.rotation), z: Math.sin(carrier.rotation) };
      if (carrier.isGK) {
        ball.x = carrier.x + dribbleDir.x * 0.65;
        ball.z = carrier.z + dribbleDir.z * 0.65;
        ball.y = 1.15;
      } else {
        const targetX = carrier.x + dribbleDir.x * GAMEPLAY.DRIBBLE_DISTANCE;
        const targetZ = carrier.z + dribbleDir.z * GAMEPLAY.DRIBBLE_DISTANCE;
        ball.x += (targetX - ball.x) * 0.42;
        ball.z += (targetZ - ball.z) * 0.42;
        ball.y = GAMEPLAY.BALL_RADIUS;
      }
      ball.vx = 0;
      ball.vy = 0;
      ball.vz = 0;
    } else {
      ball.x += ball.vx * delta;
      ball.y += ball.vy * delta;
      ball.z += ball.vz * delta;

      ball.vy -= 20 * delta;

      if (ball.y < GAMEPLAY.BALL_RADIUS) {
        ball.y = GAMEPLAY.BALL_RADIUS;
        ball.vy *= -0.4;
        ball.vx *= GAMEPLAY.BALL_GROUND_FRICTION;
        ball.vz *= GAMEPLAY.BALL_GROUND_FRICTION;
      }

      ball.vx *= GAMEPLAY.BALL_FRICTION;
      ball.vz *= GAMEPLAY.BALL_FRICTION;

      // Subtle Magnus curve spin when airborne/moving fast
      if (ball.spinZ) {
        ball.vz += ball.spinZ * delta * 3.5;
        ball.spinZ *= 0.96;
      }

      // Touchline out of bounds -> THROW-IN!
      if (Math.abs(ball.z) > PITCH.HALF_WIDTH + 0.35) {
        playWhistle('kickoff');
        const awardedTeam = gs.lastTouchTeam === 'home' ? 'away' : 'home';
        setupThrowIn(awardedTeam, ball.x, ball.z, gs);
        return;
      }

      // Goalpost & Crossbar Physics Bounce
      const nearGoalLine = Math.abs(Math.abs(ball.x) - PITCH.HALF_LENGTH) < 0.45;
      const halfGoalW = PITCH.GOAL_WIDTH / 2;
      if (nearGoalLine) {
        const hitPost = Math.abs(Math.abs(ball.z) - halfGoalW) < 0.38 && ball.y <= PITCH.GOAL_HEIGHT + 0.2;
        const hitBar = Math.abs(ball.y - PITCH.GOAL_HEIGHT) < 0.35 && Math.abs(ball.z) <= halfGoalW + 0.25;
        if (hitPost || hitBar) {
          ball.vx *= -0.65;
          ball.vz += (Math.random() - 0.5) * 6;
          if (hitBar) ball.vy = Math.abs(ball.vy) * 0.5;
          ball.x = Math.sign(ball.x) * (PITCH.HALF_LENGTH - 0.55);
          playPostClang();
          gs.voice.lastCommandLabel = hitBar ? '🪵 OFF THE CROSSBAR!' : '🪵 OFF THE POST!';
        }
      }

      let nearestPlayerIdx = -1;
      let nearestPlayerDist = Infinity;
      for (let i = 0; i < 22; i++) {
        const p = players[i];
        if (p.pickupCooldown > 0) continue;
        const d = distance(p.x, p.z, ball.x, ball.z);
        if (d < nearestPlayerDist) {
          nearestPlayerDist = d;
          nearestPlayerIdx = i;
        }
      }
      if (nearestPlayerIdx !== -1 && nearestPlayerDist < GAMEPLAY.DRIBBLE_DISTANCE && ball.y < 2) {
        players[nearestPlayerIdx].hasBall = true;
        gs.playerWithBall = nearestPlayerIdx;
        gs.lastTouchTeam = players[nearestPlayerIdx].team;
        gs.lastTouchPlayerIdx = nearestPlayerIdx;
        ball.vx = 0;
        ball.vy = 0;
        ball.vz = 0;
        ball.spinZ = 0;

        if (nearestPlayerIdx >= 0 && nearestPlayerIdx < 11) {
          gs.controlledPlayerIndex = nearestPlayerIdx;
        }
      }
    }

    // ═══════════════════════════════════════════════════════════
    // 6. GOAL CHECK, CORNERS & GOAL KICKS
    // ═══════════════════════════════════════════════════════════
    const ballInGoalHeight = ball.y < PITCH.GOAL_HEIGHT;
    const ballInGoalWidth = Math.abs(ball.z) < PITCH.GOAL_WIDTH / 2;

    if (ball.x > PITCH.HALF_LENGTH && ballInGoalWidth && ballInGoalHeight) {
      recordGoal(attackingRight ? 'home' : 'away', PITCH.HALF_LENGTH, gs);
    } else if (ball.x < -PITCH.HALF_LENGTH && ballInGoalWidth && ballInGoalHeight) {
      recordGoal(attackingRight ? 'away' : 'home', -PITCH.HALF_LENGTH, gs);
    } else if (Math.abs(ball.x) > PITCH.HALF_LENGTH + 0.55) {
      // End line crossed (over bar or wide of posts) -> CORNER or GOAL KICK
      const onRight = ball.x > 0;
      const defendingTeam = (onRight && attackingRight) || (!onRight && !attackingRight) ? 'away' : 'home';

      if (gs.lastTouchTeam === defendingTeam) {
        // Defender/GK touched it last -> CORNER KICK!
        const attackingTeam = defendingTeam === 'home' ? 'away' : 'home';
        setupCornerKick(attackingTeam, ball.x, ball.z, gs);
      } else {
        // Attacker missed wide/high -> GOAL KICK
        const gkIdx = defendingTeam === 'home' ? 0 : 11;
        players[gkIdx].hasBall = true;
        players[gkIdx].stateTimer = 0;
        gs.playerWithBall = gkIdx;
        gs.lastTouchTeam = defendingTeam;
        if (gkIdx === 0) gs.controlledPlayerIndex = 0;
        ball.x = players[gkIdx].x + (onRight ? -1 : 1);
        ball.z = players[gkIdx].z;
        ball.y = 1.15;
        ball.vx = 0; ball.vy = 0; ball.vz = 0;
        gs.voice.lastCommandLabel = 'GOAL KICK';
      }
    }

    // ═══════════════════════════════════════════════════════════
    // 7. UPDATE ZUSTAND STORE PERIODICALLY
    // ═══════════════════════════════════════════════════════════
    if (frameCount % 20 === 0) {
      useGameStore.getState().updateMatchUI({
        homeScore: gs.homeScore,
        awayScore: gs.awayScore,
        matchTime: Math.floor(gs.matchTime),
        currentHalf: gs.currentHalf,
        matchPhase: gs.phase,
      });
    }
  });

  return null;
}
