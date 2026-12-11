import { gameState } from '../GameState';
import useGameStore from '../stores/gameStore';

function stripAccents(str) {
  return str.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase().trim();
}

// Correct frequent Web Speech API phonetic mis-transcriptions for football commands
function normalizeVoiceText(str) {
  return stripAccents(str)
    .replace(/\b(past|path|parse|paws)\b/g, 'pass')
    .replace(/\b(suit|shoe|chute|shut)\b/g, 'shoot')
    .replace(/\b(print|split)\b/g, 'sprint')
    .replace(/\b(tickle|taco|tackle it)\b/g, 'tackle')
    .replace(/\b(perry|berry|parish|parrying)\b/g, 'parry')
    .replace(/\b(clean|claire)\b/g, 'clear')
    .replace(/\bdrive\s+(left|right|center|centre)\b/g, 'dive $1')
    .replace(/\b(santa|centerfield)\b/g, 'centre')
    .replace(/\bswitch off\b/g, 'switch');
}

const NUMBER_WORDS = {
  one: 1, two: 2, three: 3, four: 4, five: 5,
  six: 6, seven: 7, eight: 8, nine: 9, ten: 10,
  eleven: 11, twelve: 12, thirteen: 13, fourteen: 14, fifteen: 15,
  sixteen: 16, seventeen: 17, eighteen: 18, nineteen: 19, twenty: 20,
  'twenty two': 22, 'twenty three': 23, 'twenty-three': 23,
  'thirty one': 31, 'forty seven': 47, 'sixty six': 66, 'ninety nine': 99,
};

export function findHomePlayerByQuery(query) {
  const clean = stripAccents(query);
  const homePlayers = gameState.players.slice(0, 11);
  if (!homePlayers.length) return -1;

  // 1. Jersey number ("number 7", "#10", "no 9", "seven")
  const numMatch = clean.match(/(?:number|#|no\.?)\s*(\d{1,2})/);
  if (numMatch) {
    const num = parseInt(numMatch[1], 10);
    const idx = homePlayers.findIndex((p) => p.number === num);
    if (idx !== -1) return idx;
  }
  for (const [word, num] of Object.entries(NUMBER_WORDS)) {
    if (clean.includes(`number ${word}`) || clean.endsWith(` ${word}`)) {
      const idx = homePlayers.findIndex((p) => p.number === num);
      if (idx !== -1) return idx;
    }
  }

  // 2. Direct / partial name match
  let bestIdx = -1;
  let bestScore = 0;
  for (let i = 0; i < homePlayers.length; i++) {
    const pName = stripAccents(homePlayers[i].name);
    const parts = pName.split(/[\s.-]+/);
    if (clean.includes(pName)) return i;
    for (const part of parts) {
      if (part.length >= 3 && clean.includes(part)) {
        if (part.length > bestScore) {
          bestScore = part.length;
          bestIdx = i;
        }
      }
    }
  }
  if (bestIdx !== -1) return bestIdx;

  // 3. Role keywords
  const roleGroups = [
    { keywords: ['keeper', 'goalkeeper', 'goalie', 'gk'], roles: ['GK'] },
    { keywords: ['striker', 'forward', 'attacker', 'st'], roles: ['ST', 'CF'] },
    { keywords: ['left wing', 'left winger', 'lw'], roles: ['LW', 'LM', 'LWB'] },
    { keywords: ['right wing', 'right winger', 'rw'], roles: ['RW', 'RM', 'RWB'] },
    { keywords: ['midfielder', 'midfield', 'center mid', 'playmaker', 'cm', 'cdm', 'cam'], roles: ['CAM', 'CM', 'CDM', 'LM', 'RM'] },
    { keywords: ['left back', 'lb'], roles: ['LB', 'LWB'] },
    { keywords: ['right back', 'rb'], roles: ['RB', 'RWB'] },
    { keywords: ['defender', 'center back', 'back', 'cb'], roles: ['CB', 'LB', 'RB', 'LWB', 'RWB'] },
  ];

  const ctrlIdx = gameState.controlledPlayerIndex;
  for (const group of roleGroups) {
    if (group.keywords.some((kw) => clean.includes(kw))) {
      const candidates = homePlayers
        .map((p, idx) => ({ p, idx }))
        .filter(({ p, idx }) => idx !== ctrlIdx && group.roles.includes(p.role));
      if (candidates.length > 0) {
        return candidates[0].idx;
      }
    }
  }

  return -1;
}

function setDirective(patch, transcript, label) {
  Object.assign(gameState.aiDirective, {
    action: null,
    dirX: 0,
    dirZ: 0,
    sprint: false,
    targetPlayerIdx: null,
    shotPlacement: 'center',
    shotPowerMult: 1.0,
    timer: 3.5,
    ...patch,
    label,
  });

  gameState.voice.error = '';
  gameState.voice.lastTranscript = transcript;
  gameState.voice.lastCommandLabel = label;
  gameState.voice.history = [
    { text: transcript, intent: label, time: new Date().toLocaleTimeString([], { minute: '2-digit', second: '2-digit' }) },
    ...gameState.voice.history.slice(0, 4),
  ];
}

// Used by interim speech recognition so bare leading words wait briefly for their qualifier/direction
export function isIncompleteTargetPhrase(rawText) {
  const clean = normalizeVoiceText(rawText);
  return /\b(pass|give|cross|through|switch|select)\s+(?:the\s+ball\s+)?(?:to|for|at)?$/.test(clean);
}

export function isIncompleteInterimCommand(rawText) {
  const clean = normalizeVoiceText(rawText);
  if (!clean) return true;
  if (isIncompleteTargetPhrase(clean)) return true;
  // Wait briefly if the user has only spoken a bare verb or modifier without target/direction
  return /^(?:please\s+)?(?:random|pass|through|cross|shoot|shot|fire|strike|finesse|power|dive|sprint|run|dribble|move|go|cut|switch|select|gk|keeper|goalkeeper|goal|ai|top|bottom|upper|lower|left|right)\s*(?:to|for|at|the|ball|into|in)?$/.test(clean);
}

export function executeVoiceCommand(rawText, options = {}) {
  const { showUnrecognized = false } = options;
  if (!rawText || !rawText.trim()) return null;
  const text = normalizeVoiceText(rawText);
  const attackDir = gameState.attackingRight ? 1 : -1;

  // ── 1. Control / AI Mode Commands ─────────────────────────
  if (/(ai take over|auto\s?pilot|auto\s?play|full ai|ai mode|let ai play)/.test(text)) {
    useGameStore.getState().setControlScheme('aiVoice');
    setDirective({ action: null, timer: 0 }, rawText, 'AI AUTOPILOT ENGAGED');
    return 'AI AUTOPILOT ENGAGED';
  }
  if (/(manual control|manual mode|keyboard control|wasd)/.test(text)) {
    useGameStore.getState().setControlScheme('standard');
    setDirective({ action: null, timer: 0 }, rawText, 'SWITCHED TO MANUAL WASD');
    return 'SWITCHED TO MANUAL WASD';
  }
  if (/(classic control|classic mode|fifa control)/.test(text)) {
    useGameStore.getState().setControlScheme('classic');
    setDirective({ action: null, timer: 0 }, rawText, 'SWITCHED TO CLASSIC FC');
    return 'SWITCHED TO CLASSIC FC';
  }

  // ── 2. Resume / Cancel current hold ───────────────────────
  if (/\b(resume|release|cancel|free move)\b/.test(text)) {
    setDirective({ action: null, timer: 0 }, rawText, 'AI DIRECTIVE CLEARED');
    return 'AI DIRECTIVE CLEARED';
  }

  // ── 3. Team Tactics ───────────────────────────────────────
  if (/(all out attack|attacking tactic|push up|go attacking|be aggressive)/.test(text)) {
    gameState.aiDirective.tactic = 'attacking';
    setDirective({ action: gameState.aiDirective.action, timer: 2.0 }, rawText, 'TACTIC: HIGH ATTACK');
    return 'TACTIC: HIGH ATTACK';
  }
  if (/(park the bus|defensive tactic|drop back|go defensive|defend deep)/.test(text)) {
    gameState.aiDirective.tactic = 'defensive';
    setDirective({ action: gameState.aiDirective.action, timer: 2.0 }, rawText, 'TACTIC: LOW BLOCK');
    return 'TACTIC: LOW BLOCK';
  }
  if (/(balanced tactic|reset tactic)/.test(text)) {
    gameState.aiDirective.tactic = 'balanced';
    setDirective({ action: gameState.aiDirective.action, timer: 2.0 }, rawText, 'TACTIC: BALANCED');
    return 'TACTIC: BALANCED';
  }

  // ── 4. Targeted Shooting (left/right/top/bottom/corners) ──
  if (/\b(shoot|shot|fire|strike|finish|finesse|power|score|penalty)\b/.test(text)) {
    let placement = 'center';
    const hasTop = /\b(top|high|upper|chip)\b/.test(text);
    const hasBottom = /\b(bottom|low|down|ground|driven)\b/.test(text);
    const hasLeft = /\bleft\b/.test(text);
    const hasRight = /\bright\b/.test(text);

    if (hasTop && hasLeft) placement = 'top-left';
    else if (hasTop && hasRight) placement = 'top-right';
    else if (hasBottom && hasLeft) placement = 'bottom-left';
    else if (hasBottom && hasRight) placement = 'bottom-right';
    else if (hasLeft) placement = 'left';
    else if (hasRight) placement = 'right';
    else if (hasTop) placement = 'top';
    else if (hasBottom) placement = 'bottom';

    const powerMult = /\b(power|rocket|blast|hard)\b/.test(text)
      ? 1.18
      : /\b(finesse|place|curled|soft)\b/.test(text)
        ? 0.88
        : 1.0;

    const label = `SHOOT -> ${placement.toUpperCase().replace('-', ' ')}`;
    setDirective({
      action: 'shoot_target',
      shotPlacement: placement,
      shotPowerMult: powerMult,
      timer: 4.0,
    }, rawText, label);
    return label;
  }

  // ── 5. Random Pass / Lane Pass (Left, Centre, Right) / Named Pass ──
  if (/\b(pass|give|cross|through|lob|find|play|send)\b/.test(text)) {
    const isThrough = /\b(through|lob|ahead|lead)\b/.test(text);
    const isRandom = /\b(random|anywhere|any)\b/.test(text);

    if (isRandom) {
      const lanes = [
        { dirX: attackDir * 0.45, dirZ: -attackDir, laneLabel: 'LEFT' },
        { dirX: attackDir, dirZ: 0, laneLabel: 'CENTRE' },
        { dirX: attackDir * 0.45, dirZ: attackDir, laneLabel: 'RIGHT' },
      ];
      const pick = lanes[Math.floor(Math.random() * lanes.length)];
      const label = `RANDOM PASS -> ${pick.laneLabel}`;
      setDirective({
        action: isThrough ? 'through_target' : 'pass_target',
        dirX: pick.dirX,
        dirZ: pick.dirZ,
        targetPlayerIdx: null,
        timer: 3.5,
      }, rawText, label);
      return label;
    }

    const targetIdx = findHomePlayerByQuery(text);
    if (targetIdx !== -1 && targetIdx !== gameState.controlledPlayerIndex) {
      const target = gameState.players[targetIdx];
      const label = `${isThrough ? 'THROUGH BALL' : 'PASS'} -> #${target.number} ${target.name.toUpperCase()}`;
      setDirective({
        action: isThrough ? 'through_target' : 'pass_target',
        targetPlayerIdx: targetIdx,
        timer: 4.5,
      }, rawText, label);
      return label;
    }

    let dirX = attackDir;
    let dirZ = 0;
    let dirLabel = 'CENTRE';
    if (/\bleft\b/.test(text)) { dirX = attackDir * 0.4; dirZ = -attackDir; dirLabel = 'LEFT'; }
    else if (/\bright\b/.test(text)) { dirX = attackDir * 0.4; dirZ = attackDir; dirLabel = 'RIGHT'; }
    else if (/\b(centre|center|middle|mid)\b/.test(text)) { dirX = attackDir; dirZ = 0; dirLabel = 'CENTRE'; }
    else if (/\b(up|top)\b/.test(text)) { dirX = attackDir * 0.35; dirZ = -1; dirLabel = 'UP'; }
    else if (/\b(down|bottom)\b/.test(text)) { dirX = attackDir * 0.35; dirZ = 1; dirLabel = 'DOWN'; }
    else if (/\b(back|behind)\b/.test(text)) { dirX = -attackDir; dirZ = 0; dirLabel = 'BACK'; }

    const label = `${isThrough ? 'THROUGH' : 'PASS'} -> ${dirLabel}`;
    setDirective({
      action: isThrough ? 'through_target' : 'pass_target',
      dirX,
      dirZ,
      targetPlayerIdx: null,
      timer: 3.5,
    }, rawText, label);
    return label;
  }

  // ── 5b. Goalkeeper Dive / Parry / Kick / Clear ──────────
  if (/\b(dive)\b/.test(text)) {
    const dir = /\bleft\b/.test(text) ? -1 : /\bright\b/.test(text) ? 1 : 0;
    gameState.foulInfo.gkDiveDir = dir;
    gameState.shootout.gkDiveDir = dir;
    const lbl = `GK DIVE -> ${dir === -1 ? 'LEFT' : dir === 1 ? 'RIGHT' : 'CENTER'}`;
    setDirective({ action: 'gk_dive', dirZ: dir, timer: 1.5 }, rawText, lbl);
    return lbl;
  }
  if (/\b(parry|punch|save|push away)\b/.test(text)) {
    setDirective({ action: 'gk_parry', timer: 1.8 }, rawText, 'GK PARRY / PUNCH');
    return 'GK PARRY / PUNCH';
  }
  const isGkControlling = gameState.controlledPlayerIndex === 0 || Boolean(gameState.players[0]?.hasBall);
  if (
    /\b(punt|goal kick|gk kick|keeper kick|keeper long)\b/.test(text) ||
    (/\bkick\b/.test(text) && isGkControlling)
  ) {
    setDirective({ action: 'gk_kick', timer: 2.5 }, rawText, 'GK LONG KICK');
    return 'GK LONG KICK';
  }
  if (/\blong ball\b/.test(text)) {
    setDirective({
      action: isGkControlling ? 'gk_kick' : 'through_target',
      dirX: attackDir,
      dirZ: 0,
      targetPlayerIdx: null,
      timer: 3.5,
    }, rawText, isGkControlling ? 'GK LONG KICK' : 'LONG THROUGH BALL');
    return isGkControlling ? 'GK LONG KICK' : 'LONG THROUGH BALL';
  }

  // ── 6. Hold / Shield the Ball ─────────────────────────────
  if (/\b(hold|keep|shield|slow|wait|freeze|protect|stop|stay)\b/.test(text)) {
    setDirective({
      action: 'hold',
      sprint: false,
      timer: 6.0,
    }, rawText, 'HOLDING & SHIELDING BALL');
    return 'HOLDING & SHIELDING BALL';
  }

  // ── 7. Switch Player ──────────────────────────────────────
  if (/\b(switch|select|control|change|next)\b/.test(text)) {
    const targetIdx = findHomePlayerByQuery(text);
    if (targetIdx > 0 && targetIdx < 11) {
      gameState.controlledPlayerIndex = targetIdx;
      const p = gameState.players[targetIdx];
      const label = `SWITCHED -> #${p.number} ${p.name.toUpperCase()}`;
      setDirective({ action: null, timer: 1.5 }, rawText, label);
      return label;
    }
    const ball = gameState.ball;
    let bestIdx = 1;
    let bestDist = Infinity;
    for (let i = 1; i < 11; i++) {
      if (i === gameState.controlledPlayerIndex) continue;
      const p = gameState.players[i];
      const d = Math.hypot(p.x - ball.x, p.z - ball.z);
      if (d < bestDist) { bestDist = d; bestIdx = i; }
    }
    gameState.controlledPlayerIndex = bestIdx;
    const p = gameState.players[bestIdx];
    const label = `SWITCHED -> #${p.number} ${p.name.toUpperCase()}`;
    setDirective({ action: null, timer: 1.5 }, rawText, label);
    return label;
  }

  // ── 8. Press / Tackle / Clear ─────────────────────────────
  if (/\b(press|tackle|steal|win|challenge|intercept|defend|get the ball)\b/.test(text)) {
    setDirective({
      action: 'press',
      sprint: true,
      timer: 4.5,
    }, rawText, 'AI PRESSING & TACKLING');
    return 'AI PRESSING & TACKLING';
  }
  if (/\b(clear|clearance|boot)\b/.test(text)) {
    setDirective({
      action: 'clear',
      timer: 2.5,
    }, rawText, 'CLEARING BALL');
    return 'CLEARING BALL';
  }

  // Outfield "kick ..." (when GK doesn't have the ball) shoots toward goal
  if (/\bkick\b/.test(text)) {
    const placement = /\bleft\b/.test(text) ? 'bottom-left' : /\bright\b/.test(text) ? 'bottom-right' : 'center';
    const label = `SHOOT -> ${placement.toUpperCase().replace('-', ' ')}`;
    setDirective({
      action: 'shoot_target',
      shotPlacement: placement,
      shotPowerMult: 1.0,
      timer: 4.0,
    }, rawText, label);
    return label;
  }

  // ── 9. Directional Sprint / Dribble / Cut Inside ──────────
  if (/\b(sprint|run|move|go|dribble|cut|wing|forward|attack|left|right|up|down|back)\b/.test(text)) {
    const isSprint = /\b(sprint|fast|rush|dash|pace|run)\b/.test(text);
    let dirX = 0;
    let dirZ = 0;
    const parts = [];

    if (/\b(forward|ahead|attack|goal)\b/.test(text)) {
      dirX += attackDir;
      parts.push('FORWARD');
    }
    if (/\b(back|backward|retreat)\b/.test(text)) {
      dirX -= attackDir;
      parts.push('BACK');
    }
    if (/\bleft\b/.test(text)) {
      dirZ -= attackDir;
      parts.push('LEFT');
    }
    if (/\bright\b/.test(text)) {
      dirZ += attackDir;
      parts.push('RIGHT');
    }
    if (/\bup\b/.test(text)) {
      dirZ -= 1;
      parts.push('UP');
    }
    if (/\bdown\b/.test(text)) {
      dirZ += 1;
      parts.push('DOWN');
    }
    if (/\b(inside|center|middle)\b/.test(text)) {
      const ctrl = gameState.players[gameState.controlledPlayerIndex];
      dirX = attackDir * 0.85;
      dirZ = ctrl ? -Math.sign(ctrl.z || 1) * 0.65 : 0;
      parts.length = 0;
      parts.push('CUT INSIDE');
    }

    if (dirX === 0 && dirZ === 0) {
      dirX = attackDir;
      parts.push('FORWARD');
    }

    const len = Math.hypot(dirX, dirZ) || 1;
    const label = `${isSprint ? 'SPRINT' : 'DRIBBLE'} ${parts.join(' ')}`;
    setDirective({
      action: isSprint ? 'sprint_dir' : 'dribble_dir',
      dirX: dirX / len,
      dirZ: dirZ / len,
      sprint: isSprint,
      timer: 4.5,
    }, rawText, label);
    return label;
  }

  gameState.voice.lastTranscript = rawText;
  if (showUnrecognized) {
    gameState.voice.error = 'Unrecognized — try "random pass", "pass left", "shoot top right", "hold", "sprint left"';
  }
  return null;
}
