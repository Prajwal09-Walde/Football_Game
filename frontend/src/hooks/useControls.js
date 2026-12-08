import { useEffect } from 'react';
import { gameState } from '../GameState';
import useGameStore from '../stores/gameStore';

function switchToNearestPlayer(team = 'home') {
  const ball = gameState.ball;
  const start = team === 'home' ? 1 : 12;
  const end = team === 'home' ? 11 : 22;
  const current = team === 'home' ? gameState.controlledPlayerIndex : gameState.controlledAwayPlayerIndex;

  let bestIdx = -1;
  let bestDist = Infinity;
  for (let i = start; i < end; i++) {
    if (i === current) continue;
    const p = gameState.players[i];
    if (!p) continue;
    const dist = Math.hypot(p.x - ball.x, p.z - ball.z);
    if (dist < bestDist) {
      bestDist = dist;
      bestIdx = i;
    }
  }
  if (bestIdx !== -1) {
    if (team === 'home') gameState.controlledPlayerIndex = bestIdx;
    else gameState.controlledAwayPlayerIndex = bestIdx;
  }
}

function mapKeyForScheme(key, code, scheme) {
  const lower = key.length === 1 ? key.toLowerCase() : key;

  // In 2P Local mode: P1 = WASD+Shift+Space/E/R/Q, P2 = Arrows+RShift/Enter/L/K/P
  if (scheme === 'local2p') {
    switch (lower) {
      case 'w': return { player: 1, action: 'up' };
      case 's': return { player: 1, action: 'down' };
      case 'a': return { player: 1, action: 'left' };
      case 'd': return { player: 1, action: 'right' };
      case 'Shift':
        return code === 'ShiftRight'
          ? { player: 2, action: 'sprint' }
          : { player: 1, action: 'sprint' };
      case ' ': return { player: 1, action: 'shoot' };
      case 'e': return { player: 1, action: 'pass' };
      case 'r': return { player: 1, action: 'throughBall' };
      case 'q': return { player: 1, action: 'switchPlayer' };

      case 'ArrowUp': return { player: 2, action: 'up' };
      case 'ArrowDown': return { player: 2, action: 'down' };
      case 'ArrowLeft': return { player: 2, action: 'left' };
      case 'ArrowRight': return { player: 2, action: 'right' };
      case 'Enter': return { player: 2, action: 'shoot' };
      case 'l': return { player: 2, action: 'pass' };
      case 'k': return { player: 2, action: 'throughBall' };
      case 'p': return { player: 2, action: 'switchPlayer' };
      case '.': return { player: 2, action: 'sprint' };
      default: return null;
    }
  }

  if (scheme === 'classic') {
    switch (lower) {
      case 'ArrowUp': return { player: 1, action: 'up' };
      case 'ArrowDown': return { player: 1, action: 'down' };
      case 'ArrowLeft': return { player: 1, action: 'left' };
      case 'ArrowRight': return { player: 1, action: 'right' };
      case 'e': return { player: 1, action: 'sprint' };
      case 'd': return { player: 1, action: 'shoot' };
      case 's': return { player: 1, action: 'pass' };
      case 'w': return { player: 1, action: 'throughBall' };
      case 'a': return { player: 1, action: 'tackle' };
      case 'q': return { player: 1, action: 'switchPlayer' };
      default: return null;
    }
  }

  switch (lower) {
    case 'w':
    case 'ArrowUp': return { player: 1, action: 'up' };
    case 's':
    case 'ArrowDown': return { player: 1, action: 'down' };
    case 'a':
    case 'ArrowLeft': return { player: 1, action: 'left' };
    case 'd':
    case 'ArrowRight': return { player: 1, action: 'right' };
    case 'Shift': return { player: 1, action: 'sprint' };
    case ' ': return { player: 1, action: 'shoot' };
    case 'e': return { player: 1, action: 'pass' };
    case 'r': return { player: 1, action: 'throughBall' };
    case 'q': return { player: 1, action: 'switchPlayer' };
    default: return null;
  }
}

export default function useControls() {
  useEffect(() => {
    const prevPadButtons = { a: false, b: false, y: false, lb: false, start: false };
    let padRaf = null;

    const pollGamepad = () => {
      if (typeof navigator !== 'undefined' && navigator.getGamepads) {
        const pads = navigator.getGamepads();
        const gp = pads ? Array.from(pads).find((p) => p && p.connected) : null;
        if (gp) {
          gameState.gamepadConnected = true;
          const ax0 = gp.axes[0] || 0;
          const ax1 = gp.axes[1] || 0;
          const dead = 0.2;
          gameState.gamepadAxisX = Math.abs(ax0) > dead ? ax0 : 0;
          gameState.gamepadAxisZ = Math.abs(ax1) > dead ? ax1 : 0;

          const btnA = Boolean(gp.buttons[0]?.pressed);
          const btnB = Boolean(gp.buttons[1]?.pressed || gp.buttons[2]?.pressed);
          const btnY = Boolean(gp.buttons[3]?.pressed);
          const btnLB = Boolean(gp.buttons[4]?.pressed);
          const btnSprint = Boolean(gp.buttons[5]?.pressed || gp.buttons[7]?.pressed);
          const btnStart = Boolean(gp.buttons[9]?.pressed);

          const targetInput = gameState.matchMode === 'onlineGuest' ? gameState.inputP2 : gameState.input;
          targetInput.sprint = btnSprint;

          if (btnA && !prevPadButtons.a) targetInput.pass = true;
          if (btnB && !prevPadButtons.b) {
            targetInput.shoot = true;
            targetInput.tackle = true;
          }
          if (btnY && !prevPadButtons.y) targetInput.throughBall = true;
          if (btnLB && !prevPadButtons.lb) {
            switchToNearestPlayer(gameState.matchMode === 'onlineGuest' ? 'away' : 'home');
          }
          if (btnStart && !prevPadButtons.start) {
            gameState.isPaused = !gameState.isPaused;
            useGameStore.getState().updateMatchUI({ isPaused: gameState.isPaused });
          }

          prevPadButtons.a = btnA;
          prevPadButtons.b = btnB;
          prevPadButtons.y = btnY;
          prevPadButtons.lb = btnLB;
          prevPadButtons.start = btnStart;
        } else {
          gameState.gamepadConnected = false;
          gameState.gamepadAxisX = 0;
          gameState.gamepadAxisZ = 0;
        }
      }
      padRaf = requestAnimationFrame(pollGamepad);
    };

    padRaf = requestAnimationFrame(pollGamepad);

    const handleKeyDown = (e) => {
      if (e.target && (e.target.tagName === 'INPUT' || e.target.tagName === 'TEXTAREA')) {
        return;
      }

      const lower = e.key.length === 1 ? e.key.toLowerCase() : e.key;

      if (lower === 'Escape') {
        gameState.isPaused = !gameState.isPaused;
        useGameStore.getState().updateMatchUI({ isPaused: gameState.isPaused });
        e.preventDefault();
        return;
      }
      if (lower === 'c' && !e.repeat && gameState.matchMode === 'solo') {
        const nextScheme = useGameStore.getState().cycleControlScheme();
        gameState.voice.lastCommandLabel = `CONTROLS: ${nextScheme.toUpperCase()}`;
        e.preventDefault();
        return;
      }
      if (lower === 'v' && !e.repeat) {
        window.dispatchEvent(new CustomEvent('fc-toggle-voice'));
        e.preventDefault();
        return;
      }

      const mapped = mapKeyForScheme(e.key, e.code, gameState.controlScheme);
      if (!mapped) return;

      const isP2 = mapped.player === 2 || gameState.matchMode === 'onlineGuest';
      const targetInput = isP2 ? gameState.inputP2 : gameState.input;
      const action = mapped.action;
      const team = isP2 ? 'away' : 'home';

      const ctrlIdx = isP2 ? gameState.controlledAwayPlayerIndex : gameState.controlledPlayerIndex;
      const inOpenPlayPossession =
        !isP2 &&
        gameState.phase === 'playing' &&
        gameState.playerWithBall === ctrlIdx &&
        ctrlIdx !== 0;

      if (action === 'switchPlayer') {
        if (!e.repeat) switchToNearestPlayer(team);
        targetInput.switchPlayer = true;
      } else if (action === 'shoot') {
        if (!isP2 && gameState.phase === 'goal' && gameState.replay.active) {
          gameState.goalTimer = 0.05;
          gameState.replay.active = false;
        } else if (inOpenPlayPossession) {
          if (!e.repeat && !gameState.charge.active) {
            gameState.charge.active = true;
            gameState.charge.type = 'shoot';
            gameState.charge.power = 0.2;
          }
        } else {
          targetInput.shoot = true;
          if (
            gameState.playerWithBall === null ||
            gameState.players[gameState.playerWithBall]?.team !== team
          ) {
            targetInput.tackle = true;
          }
        }
      } else if (action === 'pass' && inOpenPlayPossession) {
        if (!e.repeat && !gameState.charge.active) {
          gameState.charge.active = true;
          gameState.charge.type = 'pass';
          gameState.charge.power = 0.25;
        }
      } else {
        targetInput[action] = true;
      }

      if (!isP2 && ['up', 'down', 'left', 'right'].includes(action)) {
        if (['hold', 'sprint_dir', 'dribble_dir', 'press'].includes(gameState.aiDirective.action)) {
          gameState.aiDirective.action = null;
          gameState.aiDirective.timer = 0;
        }
      }

      e.preventDefault();
    };

    const handleKeyUp = (e) => {
      if (e.target && (e.target.tagName === 'INPUT' || e.target.tagName === 'TEXTAREA')) {
        return;
      }

      const mapped = mapKeyForScheme(e.key, e.code, gameState.controlScheme);
      if (!mapped) return;

      const isP2 = mapped.player === 2 || gameState.matchMode === 'onlineGuest';
      const targetInput = isP2 ? gameState.inputP2 : gameState.input;
      const action = mapped.action;

      if (action === 'shoot') {
        if (!isP2 && gameState.charge.active && gameState.charge.type === 'shoot') {
          gameState.charge.releasePower = Math.max(0.25, gameState.charge.power);
          gameState.charge.active = false;
          gameState.charge.power = 0;
          targetInput.shoot = true;
        } else {
          targetInput.shoot = false;
          targetInput.tackle = false;
        }
      } else if (action === 'pass') {
        if (!isP2 && gameState.charge.active && gameState.charge.type === 'pass') {
          gameState.charge.releasePower = Math.max(0.25, gameState.charge.power);
          gameState.charge.active = false;
          gameState.charge.power = 0;
          targetInput.pass = true;
        } else {
          targetInput.pass = false;
        }
      } else {
        targetInput[action] = false;
      }

      e.preventDefault();
    };

    window.addEventListener('keydown', handleKeyDown);
    window.addEventListener('keyup', handleKeyUp);

    return () => {
      cancelAnimationFrame(padRaf);
      window.removeEventListener('keydown', handleKeyDown);
      window.removeEventListener('keyup', handleKeyUp);
    };
  }, []);
}
