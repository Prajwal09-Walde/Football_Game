import React, { useEffect, useRef, useState } from 'react';
import { gameState, PITCH, DIFFICULTIES, CONTROL_SCHEMES } from '../../GameState';
import useGameStore from '../../stores/gameStore';
import useVoiceControls from '../../hooks/useVoiceControls';
import SettingsModal from '../Menu/SettingsModal';
import TeamCrest from '../Menu/TeamCrest';
import './GameHUD.css';

function formatClock(seconds) {
  const mins = Math.floor(seconds / 60);
  const secs = Math.floor(seconds % 60);
  return `${String(mins).padStart(2, '0')}:${String(secs).padStart(2, '0')}`;
}

const QUICK_VOICE_COMMANDS = [
  'Random pass',
  'Pass left',
  'Pass centre',
  'Pass right',
  'Hold the ball',
  'Sprint left',
  'Sprint right',
  'Shoot bottom left',
  'Shoot top right',
  'Press & tackle',
  'Dive left',
  'Parry',
  'Clear',
  'AI take over',
];

export default function GameHUD() {
  const {
    selectedHomeTeam,
    selectedAwayTeam,
    homeScore,
    awayScore,
    matchTime,
    currentHalf,
    matchPhase,
    difficulty,
    controlScheme,
    voiceEnabled,
    setDifficulty,
    cycleControlScheme,
    resetToMenu,
  } = useGameStore();

  const { isSupported, isListening, toggleListening, executeTextCommand } = useVoiceControls();

  const [paused, setPaused] = useState(false);
  const [goalTeam, setGoalTeam] = useState(null);
  const [livePhase, setLivePhase] = useState('kickoff');
  const [foulSnapshot, setFoulSnapshot] = useState(null);
  const [setPieceSnapshot, setSetPieceSnapshot] = useState(null);
  const [replaySnapshot, setReplaySnapshot] = useState(null);
  const [shootoutSnapshot, setShootoutSnapshot] = useState(null);
  const [gkHolding, setGkHolding] = useState(false);
  const [controlledName, setControlledName] = useState('');
  const [controlledStamina, setControlledStamina] = useState(100);
  const [gamepadOn, setGamepadOn] = useState(false);
  const [p2Name, setP2Name] = useState('');
  const [subsUsed, setSubsUsed] = useState(0);
  const [directiveLabel, setDirectiveLabel] = useState('');
  const [lastTranscript, setLastTranscript] = useState('');
  const [voiceError, setVoiceError] = useState('');
  const [commandInput, setCommandInput] = useState('');
  const [showVoicePad, setShowVoicePad] = useState(() => (typeof window === 'undefined' ? true : window.innerWidth > 768));
  const [touchControlsOn, setTouchControlsOn] = useState(() => {
    if (typeof window === 'undefined') return false;
    return window.matchMedia?.('(pointer: coarse)')?.matches || window.innerWidth <= 900;
  });
  const [touchKnob, setTouchKnob] = useState({ x: 0, y: 0 });
  const [touchSprintActive, setTouchSprintActive] = useState(false);
  const [settingsOpen, setSettingsOpen] = useState(false);
  const minimapCanvasRef = useRef(null);
  const stickRef = useRef(null);

  useEffect(() => {
    let rafId;
    let lastHudSync = 0;
    let radarTick = 0;

    const tick = (now) => {
      // Sync HUD React state at ~15Hz so 3D WebGL frame loop stays smooth without 60Hz React re-renders
      if (now - lastHudSync >= 66) {
        lastHudSync = now;
        setPaused(gameState.isPaused);
        setLivePhase(gameState.phase);
        setGoalTeam(gameState.phase === 'goal' ? gameState.lastGoalTeam : null);
        setGkHolding(
          gameState.playerWithBall === 0 &&
          Boolean(gameState.players[0]?.hasBall) &&
          gameState.phase === 'playing'
        );

        if (['foul', 'var', 'freekick', 'penalty', 'offside'].includes(gameState.phase)) {
          setFoulSnapshot({ ...gameState.foulInfo });
        } else {
          setFoulSnapshot((prev) => (prev === null ? prev : null));
        }

        if (['throwin', 'corner'].includes(gameState.phase)) {
          setSetPieceSnapshot({ ...gameState.setPieceInfo });
        } else {
          setSetPieceSnapshot((prev) => (prev === null ? prev : null));
        }

        setReplaySnapshot(gameState.phase === 'goal' ? { ...gameState.replay } : null);
        setShootoutSnapshot(
          gameState.phase === 'shootout'
            ? { ...gameState.shootout, homeKicks: [...gameState.shootout.homeKicks], awayKicks: [...gameState.shootout.awayKicks] }
            : null
        );
        setSubsUsed(gameState.subsUsed || 0);

        const ctrl = gameState.players[gameState.controlledPlayerIndex];
        setControlledName(ctrl ? `#${ctrl.number} ${ctrl.name}` : '');
        setControlledStamina(ctrl ? Math.round(ctrl.stamina ?? 100) : 100);
        setGamepadOn(Boolean(gameState.gamepadConnected));
        const p2 = gameState.matchMode !== 'solo' ? gameState.players[gameState.controlledAwayPlayerIndex] : null;
        setP2Name(p2 ? `#${p2.number} ${p2.name}` : '');
        setDirectiveLabel(
          gameState.aiDirective.action
            ? gameState.aiDirective.label
            : gameState.voice.lastCommandLabel || ''
        );
        setLastTranscript(gameState.voice.lastTranscript || '');
        setVoiceError(gameState.voice.error || '');
      }

      const canvas = minimapCanvasRef.current;
      radarTick++;
      if (canvas && radarTick % 2 === 0) {
        const ctx = canvas.getContext('2d');
        const w = canvas.width;
        const h = canvas.height;
        ctx.clearRect(0, 0, w, h);

        ctx.fillStyle = 'rgba(20, 70, 32, 0.85)';
        ctx.fillRect(0, 0, w, h);
        ctx.strokeStyle = 'rgba(255, 255, 255, 0.5)';
        ctx.lineWidth = 1;
        ctx.strokeRect(2, 2, w - 4, h - 4);
        ctx.beginPath();
        ctx.moveTo(w / 2, 2);
        ctx.lineTo(w / 2, h - 2);
        ctx.stroke();

        const homeCol = gameState.homeTeam?.color || '#ffffff';
        const awayCol = gameState.awayTeam?.color || '#ff2d55';
        for (let i = 0; i < gameState.players.length; i++) {
          const p = gameState.players[i];
          const px = ((p.x + PITCH.HALF_LENGTH) / PITCH.LENGTH) * (w - 8) + 4;
          const py = ((p.z + PITCH.HALF_WIDTH) / PITCH.WIDTH) * (h - 8) + 4;
          ctx.beginPath();
          ctx.arc(px, py, i === gameState.controlledPlayerIndex ? 4 : 2.8, 0, Math.PI * 2);
          ctx.fillStyle = i < 11 ? homeCol : awayCol;
          ctx.fill();
          if (i === gameState.controlledPlayerIndex) {
            ctx.strokeStyle = gameState.controlScheme === 'aiVoice' ? '#f0d078' : '#00e5ff';
            ctx.lineWidth = 1.5;
            ctx.stroke();
          }
        }

        const bx = ((gameState.ball.x + PITCH.HALF_LENGTH) / PITCH.LENGTH) * (w - 8) + 4;
        const by = ((gameState.ball.z + PITCH.HALF_WIDTH) / PITCH.WIDTH) * (h - 8) + 4;
        ctx.beginPath();
        ctx.arc(bx, by, 3, 0, Math.PI * 2);
        ctx.fillStyle = '#f0d078';
        ctx.fill();
      }

      rafId = requestAnimationFrame(tick);
    };

    rafId = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(rafId);
  }, []);

  const homeShort = selectedHomeTeam?.shortName || 'HOM';
  const awayShort = selectedAwayTeam?.shortName || 'AWY';
  const homeColor = selectedHomeTeam?.color || '#ffffff';
  const awayColor = selectedAwayTeam?.color || '#ff2d55';
  const schemeObj = CONTROL_SCHEMES[controlScheme] || CONTROL_SCHEMES.standard;
  const diffObj = DIFFICULTIES[difficulty] || DIFFICULTIES.semiPro;

  const handleManualVoiceSubmit = (e) => {
    e.preventDefault();
    if (!commandInput.trim()) return;
    executeTextCommand(commandInput);
    setCommandInput('');
    e.currentTarget.querySelector('input')?.blur();
  };

  const switchTouchPlayer = () => {
    const ball = gameState.ball;
    const current = gameState.controlledPlayerIndex;
    let bestIdx = -1;
    let bestDist = Infinity;
    for (let i = 1; i < 11; i++) {
      if (i === current || !gameState.players[i]) continue;
      const d = Math.hypot(gameState.players[i].x - ball.x, gameState.players[i].z - ball.z);
      if (d < bestDist) {
        bestDist = d;
        bestIdx = i;
      }
    }
    if (bestIdx !== -1) gameState.controlledPlayerIndex = bestIdx;
  };

  const updateStickFromPointer = (clientX, clientY) => {
    const el = stickRef.current;
    if (!el) return;
    const rect = el.getBoundingClientRect();
    const cx = rect.left + rect.width / 2;
    const cy = rect.top + rect.height / 2;
    const maxR = rect.width * 0.36;
    let dx = clientX - cx;
    let dy = clientY - cy;
    const dist = Math.hypot(dx, dy);
    if (dist > maxR) {
      dx = (dx / dist) * maxR;
      dy = (dy / dist) * maxR;
    }
    setTouchKnob({ x: dx, y: dy });
    const nx = dx / maxR;
    const ny = dy / maxR;
    const forwardSign = gameState.attackingRight ? 1 : -1;
    // Dragging right/left on thumbstick always moves screen-right/screen-left even after half-time side swap
    gameState.input.up = nx * forwardSign > 0.25;
    gameState.input.down = nx * forwardSign < -0.25;
    gameState.input.left = ny < -0.25;
    gameState.input.right = ny > 0.25;
  };

  const resetStick = () => {
    setTouchKnob({ x: 0, y: 0 });
    gameState.input.up = false;
    gameState.input.down = false;
    gameState.input.left = false;
    gameState.input.right = false;
  };

  return (
    <div className={`fc-hud ${touchControlsOn ? 'fc-hud--touch' : ''}`}>
      {/* ── Top-Left: Control Switcher, Difficulty, Touch Pad & Pause Pills ── */}
      <div className="fc-hud__top-left">
        <div className="fc-hud__chip-row">
          <button
            onClick={cycleControlScheme}
            title="Switch Control Scheme (C)"
            className={`fc-hud__pill ${controlScheme === 'aiVoice' ? 'fc-hud__pill--gold' : ''}`}
          >
            <span>🎮 {schemeObj.shortLabel}</span>
            <span className="fc-hud__pill-badge">C</span>
          </button>

          <button
            onClick={() => setSettingsOpen(true)}
            title="Change Difficulty & Settings"
            className="fc-hud__pill fc-hud__pill--gold"
          >
            <span>⚔ {diffObj.label}</span>
          </button>

          <button
            onClick={() => setTouchControlsOn((v) => !v)}
            title="Toggle On-Screen Touch Controls"
            className={`fc-hud__pill ${touchControlsOn ? 'fc-hud__pill--gold' : ''}`}
          >
            <span>📱 {touchControlsOn ? 'TOUCH ON' : 'TOUCH'}</span>
          </button>

          <button
            onClick={() => {
              const nextPaused = !gameState.isPaused;
              gameState.isPaused = nextPaused;
              useGameStore.getState().updateMatchUI({ isPaused: nextPaused });
              setPaused(nextPaused);
            }}
            title="Pause Match (Esc)"
            className="fc-hud__pill"
          >
            <span>{paused ? '▶' : '⏸'}</span>
          </button>

          {gamepadOn && (
            <span className="fc-hud__pill fc-hud__pill--gamepad">
              🎮 PAD ON
            </span>
          )}
        </div>

        {directiveLabel && (
          <div className="fc-hud__pill" style={{ borderLeft: '3px solid #00e5ff', color: '#e6fcff', cursor: 'default' }}>
            ⚡ AI DIRECTIVE: {directiveLabel}
          </div>
        )}
      </div>

      {/* ── Top-Center: Broadcast Scorebug ── */}
      <div className="fc-hud__scorebug-wrap">
        <div className="fc-hud__scorebug">
          <div className="fc-hud__bug-brand">
            <span>FC</span>
            <span>27</span>
          </div>

          <div
            className="fc-hud__bug-team fc-hud__bug-team--home"
            style={{ '--team-color': homeColor }}
          >
            <TeamCrest team={selectedHomeTeam} size={26} />
            <span className="fc-hud__bug-abbr">{homeShort}</span>
          </div>

          <div className="fc-hud__bug-scorebox">
            <span>{homeScore}</span>
            <span className="fc-hud__bug-dash">-</span>
            <span>{awayScore}</span>
          </div>

          <div
            className="fc-hud__bug-team fc-hud__bug-team--away"
            style={{ '--team-color': awayColor }}
          >
            <span className="fc-hud__bug-abbr">{awayShort}</span>
            <TeamCrest team={selectedAwayTeam} size={26} />
          </div>

          <div className="fc-hud__bug-clock">
            <span className={`fc-hud__live-dot ${paused ? 'fc-hud__live-dot--paused' : ''}`} />
            <span className="fc-hud__bug-half">{currentHalf === 1 ? '1ST' : '2ND'}</span>
            <span className="fc-hud__bug-time">{formatClock(matchTime)}</span>
          </div>
        </div>

        <div className="fc-hud__ticker">
          <span>FOULS {gameState.homeFouls} - {gameState.awayFouls}</span>
          <span>•</span>
          <span>🟨 {gameState.homeYellows} - {gameState.awayYellows}</span>
        </div>
      </div>

      {/* ── Top-Right: Neural Voice AI Commander Dock ── */}
      {voiceEnabled && (
        <div className="fc-hud__voice-dock">
          <div className={`fc-hud__voice-card ${isListening ? 'fc-hud__voice-card--listening' : ''}`}>
            <div className="fc-hud__voice-header">
              <button
                onClick={toggleListening}
                disabled={!isSupported}
                className={`fc-hud__voice-btn ${isListening ? 'fc-hud__voice-btn--active' : ''}`}
                style={{ flex: 1, justifyContent: 'center', cursor: isSupported ? 'pointer' : 'not-allowed' }}
              >
                {isListening && (
                  <span className="fc-hud__eq" aria-hidden="true">
                    <span /><span /><span /><span />
                  </span>
                )}
                <span>
                  {isListening ? 'LISTENING LIVE' : isSupported ? '🎙 VOICE AI OFF [V]' : '🎙 NO BROWSER MIC'}
                </span>
              </button>
              <button
                onClick={() => setShowVoicePad((v) => !v)}
                title="Toggle Quick Voice Commands"
                className="fc-hud__voice-btn"
                style={{ color: '#ffd700' }}
              >
                {showVoicePad ? '▲' : '▼'}
              </button>
            </div>

            {(lastTranscript || voiceError) && (
              <div className="fc-hud__voice-meta">
                {lastTranscript && (
                  <div className="fc-hud__transcript">Heard: &ldquo;{lastTranscript}&rdquo;</div>
                )}
                {voiceError && (
                  <div style={{ color: '#fde047', fontSize: '0.72rem' }}>{voiceError}</div>
                )}
              </div>
            )}

            {showVoicePad && (
              <>
                <form onSubmit={handleManualVoiceSubmit} style={{ display: 'flex', gap: 5, marginTop: 8 }}>
                  <input
                    type="text"
                    value={commandInput}
                    onChange={(e) => setCommandInput(e.target.value)}
                    placeholder='Try: "random pass" or "pass left"'
                    style={{
                      flex: 1,
                      background: 'rgba(255,255,255,0.06)',
                      border: '1px solid rgba(255,255,255,0.14)',
                      borderRadius: 6,
                      padding: '5px 8px',
                      color: '#fff',
                      fontSize: '0.74rem',
                      outline: 'none',
                    }}
                  />
                  <button
                    type="submit"
                    className="fc-hud__action-btn fc-hud__action-btn--primary"
                    style={{ padding: '4px 10px', fontSize: '0.72rem' }}
                  >
                    GO
                  </button>
                </form>

                <div style={{ display: 'flex', flexWrap: 'wrap', gap: 4, marginTop: 8 }}>
                  {QUICK_VOICE_COMMANDS.map((cmd) => (
                    <button
                      key={cmd}
                      onClick={() => executeTextCommand(cmd)}
                      style={{
                        background: 'rgba(255,255,255,0.06)',
                        border: '1px solid rgba(255,255,255,0.12)',
                        color: '#cbd5e1',
                        borderRadius: 5,
                        padding: '3px 7px',
                        fontSize: '0.68rem',
                        cursor: 'pointer',
                      }}
                    >
                      {cmd}
                    </button>
                  ))}
                </div>
              </>
            )}
          </div>
        </div>
      )}

      {/* ── Goalkeeper Handling & Distribution Bar ── */}
      {gkHolding && (
        <div
          className="fc-hud__setpiece-card"
          style={{
            top: 'auto',
            bottom: 84,
            display: 'flex',
            alignItems: 'center',
            gap: 10,
            padding: '9px 16px',
            borderColor: 'rgba(255, 215, 0, 0.55)',
          }}
        >
          <span style={{ color: '#ffd700', fontWeight: 700, fontSize: '0.8rem', letterSpacing: 1 }}>
            🧤 GK HANDLING:
          </span>
          <button
            onClick={() => { gameState.input.pass = true; }}
            className="fc-hud__action-btn"
            style={{ padding: '5px 11px', borderColor: '#38bdf8', color: '#7dd3fc' }}
          >
            Short Pass [E]
          </button>
          <button
            onClick={() => { gameState.input.throughBall = true; }}
            className="fc-hud__action-btn fc-hud__action-btn--primary"
            style={{ padding: '5px 11px' }}
          >
            Long Kick [R]
          </button>
          <button
            onClick={() => { gameState.input.shoot = true; }}
            className="fc-hud__action-btn"
            style={{ padding: '5px 11px', borderColor: '#fb7185', color: '#fda4af' }}
          >
            Clear [Space]
          </button>
        </div>
      )}

      {/* ── Bottom-Left Active Player Card & Stamina ── */}
      {controlledName && (
        <div className="fc-hud__bottom-left">
          <div className="fc-hud__player-card" style={{ borderLeftColor: homeColor }}>
            <div className="fc-hud__player-top">
              <span
                className="fc-hud__player-tag"
                style={{ color: controlScheme === 'aiVoice' ? '#ffd700' : '#38bdf8' }}
              >
                {controlScheme === 'aiVoice' ? 'AI PILOT' : 'ACTIVE PLAYER'}
              </span>
              <span style={{ fontSize: '0.72rem', fontWeight: 700, color: '#94a3b8' }}>
                {controlledStamina}% STAMINA
              </span>
            </div>
            <div className="fc-hud__player-name">{controlledName}</div>
            <div className="fc-hud__stamina-track">
              <div
                className="fc-hud__stamina-fill"
                style={{
                  width: `${controlledStamina}%`,
                  background: controlledStamina > 50 ? '#22c55e' : controlledStamina > 30 ? '#f59e0b' : '#ef4444',
                }}
              />
            </div>
          </div>
        </div>
      )}

      {/* ── Active Player 2 Pill (2P Local / Online) ── */}
      {p2Name && (
        <div
          className="fc-hud__player-card fc-hud__player-card--p2"
          style={{ position: 'absolute', bottom: 164, right: 20, borderLeftColor: awayColor }}
        >
          <div className="fc-hud__player-top">
            <span className="fc-hud__player-tag fc-hud__player-tag--p2">PLAYER 2</span>
          </div>
          <div className="fc-hud__player-name" style={{ fontSize: '1.2rem' }}>{p2Name}</div>
        </div>
      )}

      {/* ── Bottom-Center Dynamic Controls Legend ── */}
      <div className="fc-hud__controls-bar" style={{ maxWidth: '46vw', overflow: 'hidden', textOverflow: 'ellipsis' }}>
        <span>{schemeObj.description}</span>
        <span className="fc-hud__key-hint"><span className="fc-hud__key-cap">C</span> Controls</span>
        <span className="fc-hud__key-hint"><span className="fc-hud__key-cap">V</span> Voice AI</span>
        <span className="fc-hud__key-hint"><span className="fc-hud__key-cap">Esc</span> Pause</span>
      </div>

      {/* ── Bottom-Right Tactical Radar ── */}
      <div className="fc-hud__radar-frame">
        <div className="fc-hud__radar-header">
          <span>TACTICAL RADAR</span>
          <span style={{ color: '#22c55e' }}>LIVE</span>
        </div>
        <canvas ref={minimapCanvasRef} width={180} height={116} className="fc-hud__radar-canvas" />
      </div>

      {/* ── Kickoff Indicator ── */}
      {livePhase === 'kickoff' && !paused && (
        <div
          className="fc-hud__banner-center"
          style={{
            top: '22%',
            fontFamily: 'var(--fc-font-display)',
            fontSize: '2.5rem',
            letterSpacing: 5,
            color: '#ffd700',
            textShadow: '0 4px 24px rgba(0,0,0,0.95)',
          }}
        >
          KICK OFF
        </div>
      )}

      {/* ── Throw-In & Corner Kick Banner ── */}
      {(livePhase === 'throwin' || livePhase === 'corner') && setPieceSnapshot && (
        <div
          className="fc-hud__setpiece-card"
          style={{
            borderColor: setPieceSnapshot.team === 'home' ? '#38bdf8' : '#ffd700',
            pointerEvents: setPieceSnapshot.team === 'home' ? 'auto' : 'none',
          }}
        >
          <div style={{
            fontFamily: 'var(--fc-font-display)',
            fontSize: '2.2rem',
            letterSpacing: 4,
            lineHeight: 1,
            color: setPieceSnapshot.team === 'home' ? '#38bdf8' : '#ffd700',
          }}>
            {livePhase === 'corner'
              ? `🚩 ${setPieceSnapshot.cornerSide || 'CORNER KICK'}`
              : '🙌 THROW-IN'}
          </div>
          <div style={{ fontSize: '0.85rem', color: '#e2e8f0', marginTop: 4 }}>
            {(setPieceSnapshot.team === 'home' ? selectedHomeTeam?.name : selectedAwayTeam?.name) || 'TEAM'} BALL
          </div>
          {setPieceSnapshot.team === 'home' && (
            <div style={{ display: 'flex', gap: 8, justifyContent: 'center', marginTop: 10 }}>
              <button
                onClick={() => { gameState.input.pass = true; }}
                className="fc-hud__action-btn"
                style={{ borderColor: '#38bdf8', color: '#7dd3fc' }}
              >
                {livePhase === 'corner' ? 'Whip Cross [E]' : 'Short Throw [E]'}
              </button>
              <button
                onClick={() => { gameState.input.throughBall = true; }}
                className="fc-hud__action-btn fc-hud__action-btn--primary"
              >
                {livePhase === 'corner' ? 'Lofted Cross [R]' : 'Long Throw [R]'}
              </button>
            </div>
          )}
        </div>
      )}

      {/* ── Foul / Card Banner ── */}
      {livePhase === 'foul' && foulSnapshot && (
        <div className="fc-hud__setpiece-card" style={{ borderColor: '#ef4444', pointerEvents: 'none' }}>
          <div style={{ fontFamily: 'var(--fc-font-display)', fontSize: '2.1rem', letterSpacing: 4, lineHeight: 1, color: '#fb7185' }}>
            FOUL! FREE KICK
          </div>
          <div style={{ fontSize: '0.95rem', marginTop: 6 }}>
            #{foulSnapshot.offenderNumber} {foulSnapshot.offenderName}
            {foulSnapshot.card === 'yellow' && (
              <span style={{ marginLeft: 10, background: '#facc15', color: '#111', padding: '2px 8px', borderRadius: 4, fontWeight: 700 }}>
                🟨 YELLOW CARD
              </span>
            )}
          </div>
        </div>
      )}

      {/* ── VAR Check Overlay ── */}
      {livePhase === 'var' && foulSnapshot && (
        <div className="fc-hud__var-card">
          <div style={{ fontSize: '0.8rem', letterSpacing: 4, color: '#c084fc', fontWeight: 700 }}>
            📺 VIDEO ASSISTANT REFEREE
          </div>
          <div style={{
            fontFamily: 'var(--fc-font-display)',
            fontSize: '2.2rem',
            letterSpacing: 3,
            color: '#ffd700',
            marginTop: 4,
            lineHeight: 1.05,
          }}>
            {foulSnapshot.varResult || 'CHECKING PENALTY INCIDENT...'}
          </div>
          {foulSnapshot.card === 'yellow' && (
            <div style={{ marginTop: 6, fontSize: '0.88rem', color: '#facc15', fontWeight: 700 }}>
              🟨 YELLOW CARD: #{foulSnapshot.offenderNumber} {foulSnapshot.offenderName}
            </div>
          )}
        </div>
      )}

      {/* ── Free Kick / Penalty Kick Interactive HUD ── */}
      {livePhase === 'freekick' && (
        <div className="fc-hud__setpiece-card" style={{ borderColor: 'rgba(255, 215, 0, 0.5)', pointerEvents: 'none' }}>
          <div style={{ fontFamily: 'var(--fc-font-display)', fontSize: '1.8rem', color: '#ffd700', letterSpacing: 3, lineHeight: 1 }}>
            FREE KICK
          </div>
          <div style={{ fontSize: '0.82rem', color: '#cbd5e1', marginTop: 4 }}>
            Press Space to Shoot • E to Pass • or speak a command
          </div>
        </div>
      )}

      {livePhase === 'penalty' && foulSnapshot && !foulSnapshot.penaltyShotTaken && (
        <div className="fc-hud__setpiece-card" style={{ borderColor: '#ffd700' }}>
          <div style={{ fontFamily: 'var(--fc-font-display)', fontSize: '2.1rem', color: '#ffd700', letterSpacing: 4, lineHeight: 1 }}>
            PENALTY KICK!
          </div>
          {foulSnapshot.fouledTeam === 'home' ? (
            <>
              <div style={{ fontSize: '0.82rem', color: '#cbd5e1', margin: '6px 0 10px' }}>
                Choose corner or speak &ldquo;Shoot top left / bottom right&rdquo;
              </div>
              <div style={{ display: 'flex', gap: 6, flexWrap: 'wrap', justifyContent: 'center' }}>
                {['Shoot top left', 'Shoot bottom left', 'Shoot center', 'Shoot bottom right', 'Shoot top right'].map((cmd) => (
                  <button
                    key={cmd}
                    onClick={() => executeTextCommand(cmd)}
                    className="fc-hud__action-btn fc-hud__action-btn--primary"
                    style={{ padding: '6px 11px', fontSize: '0.75rem' }}
                  >
                    {cmd.replace('Shoot ', '').toUpperCase()}
                  </button>
                ))}
              </div>
            </>
          ) : (
            <>
              <div style={{ fontSize: '0.82rem', color: '#cbd5e1', margin: '6px 0 10px' }}>
                Defend the Penalty! Press A / D or click Dive Direction
              </div>
              <div style={{ display: 'flex', gap: 8, justifyContent: 'center' }}>
                {['Dive left', 'Dive center', 'Dive right'].map((cmd) => (
                  <button
                    key={cmd}
                    onClick={() => executeTextCommand(cmd)}
                    className="fc-hud__action-btn"
                    style={{ borderColor: '#38bdf8', color: '#7dd3fc' }}
                  >
                    {cmd.toUpperCase()}
                  </button>
                ))}
              </div>
            </>
          )}
        </div>
      )}

      {/* ── Offside Banner ── */}
      {livePhase === 'offside' && (
        <div className="fc-hud__setpiece-card" style={{ borderColor: '#facc15', pointerEvents: 'none' }}>
          <div style={{ fontFamily: 'var(--fc-font-display)', fontSize: '2rem', letterSpacing: 4, lineHeight: 1, color: '#facc15' }}>
            🚩 OFFSIDE!
          </div>
          <div style={{ fontSize: '0.85rem', color: '#e2e8f0', marginTop: 4 }}>Indirect Free Kick Awarded</div>
        </div>
      )}

      {/* ── Penalty Shootout Overlay ── */}
      {livePhase === 'shootout' && shootoutSnapshot && (
        <div className="fc-hud__setpiece-card" style={{ top: '17%', minWidth: 370, borderColor: '#ffd700' }}>
          <div style={{ fontFamily: 'var(--fc-font-display)', fontSize: '1.9rem', color: '#ffd700', letterSpacing: 3, lineHeight: 1 }}>
            PENALTY SHOOTOUT • ROUND {shootoutSnapshot.round}
          </div>
          <div style={{ display: 'flex', justifyContent: 'space-around', alignItems: 'center', margin: '10px 0', fontSize: '1.05rem', fontWeight: 700 }}>
            <span style={{ color: '#38bdf8' }}>
              {homeShort}: {shootoutSnapshot.homeScore} ({shootoutSnapshot.homeKicks.map((k) => (k === 'goal' ? '⚽' : '❌')).join(' ') || '—'})
            </span>
            <span style={{ color: '#fb7185' }}>
              {awayShort}: {shootoutSnapshot.awayScore} ({shootoutSnapshot.awayKicks.map((k) => (k === 'goal' ? '⚽' : '❌')).join(' ') || '—'})
            </span>
          </div>
          {shootoutSnapshot.lastResultText && (
            <div style={{ fontSize: '0.84rem', color: '#ffd700', marginBottom: 8 }}>{shootoutSnapshot.lastResultText}</div>
          )}
          {!shootoutSnapshot.shotTaken && (
            shootoutSnapshot.turn === 'home' ? (
              <div style={{ display: 'flex', gap: 6, flexWrap: 'wrap', justifyContent: 'center' }}>
                {['Shoot top left', 'Shoot bottom left', 'Shoot center', 'Shoot bottom right', 'Shoot top right'].map((cmd) => (
                  <button
                    key={cmd}
                    onClick={() => executeTextCommand(cmd)}
                    className="fc-hud__action-btn fc-hud__action-btn--primary"
                    style={{ padding: '6px 10px', fontSize: '0.75rem' }}
                  >
                    {cmd.replace('Shoot ', '').toUpperCase()}
                  </button>
                ))}
              </div>
            ) : (
              <div style={{ display: 'flex', gap: 8, justifyContent: 'center' }}>
                {['Dive left', 'Dive center', 'Dive right'].map((cmd) => (
                  <button
                    key={cmd}
                    onClick={() => executeTextCommand(cmd)}
                    className="fc-hud__action-btn"
                    style={{ borderColor: '#38bdf8', color: '#7dd3fc' }}
                  >
                    {cmd.toUpperCase()}
                  </button>
                ))}
              </div>
            )
          )}
        </div>
      )}

      {/* ── Goal Celebration & Instant Replay Overlay ── */}
      {goalTeam && (
        replaySnapshot?.active ? (
          <div className="fc-hud__replay-badge">
            <span style={{ color: '#38bdf8', fontWeight: 700, fontSize: '0.82rem', letterSpacing: 1.5 }}>
              📺 INSTANT REPLAY (0.5x)
            </span>
            <span style={{ color: '#ffd700', fontWeight: 700, fontSize: '0.88rem' }}>{replaySnapshot.scorerLabel}</span>
            <button
              onClick={() => { gameState.goalTimer = 0.05; gameState.replay.active = false; }}
              className="fc-hud__action-btn fc-hud__action-btn--primary"
              style={{ padding: '4px 12px', fontSize: '0.75rem' }}
            >
              Skip [Space]
            </button>
          </div>
        ) : (
          <div className="fc-hud__banner-center fc-hud__goal-banner">
            <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'center', gap: 16 }}>
              <TeamCrest
                team={goalTeam === 'home' ? selectedHomeTeam : selectedAwayTeam}
                size={54}
              />
              <div className="fc-hud__goal-title">GOAL!</div>
            </div>
            <div style={{ fontSize: '1.35rem', fontWeight: 700, letterSpacing: 3, color: '#ffffff', marginTop: 4 }}>
              {(goalTeam === 'home' ? selectedHomeTeam?.name : selectedAwayTeam?.name) || 'SCORED'}
            </div>
            {replaySnapshot?.scorerLabel && (
              <div style={{ fontSize: '1rem', color: '#38bdf8', marginTop: 6, fontWeight: 700 }}>
                ⚽ {replaySnapshot.scorerLabel}
              </div>
            )}
          </div>
        )
      )}

      {/* ── Pause Overlay with Quick Difficulty & Control Switcher ── */}
      {paused && (
        <div style={{
          position: 'fixed',
          inset: 0,
          pointerEvents: 'auto',
          display: 'flex',
          flexDirection: 'column',
          alignItems: 'center',
          justifyContent: 'center',
          gap: 16,
          background: 'rgba(6, 9, 18, 0.84)',
          backdropFilter: 'blur(14px)',
          WebkitBackdropFilter: 'blur(14px)',
          zIndex: 40,
        }}>
          <h2 style={{
            fontFamily: 'var(--fc-font-display)',
            fontSize: '3.8rem',
            letterSpacing: 7,
            color: '#ffd700',
            margin: 0,
          }}>
            PAUSED
          </h2>

          <div style={{ display: 'flex', gap: 10, flexWrap: 'wrap', justifyContent: 'center' }}>
            {Object.values(DIFFICULTIES).map((d) => (
              <button
                key={d.id}
                onClick={() => setDifficulty(d.id)}
                className={`fc-btn ${difficulty === d.id ? 'fc-btn-primary' : 'fc-btn-secondary'}`}
                style={{ padding: '8px 16px', fontSize: '0.85rem' }}
              >
                {d.label}
              </button>
            ))}
          </div>

          <button
            className="fc-btn fc-btn-secondary"
            disabled={subsUsed >= 5}
            style={{ padding: '8px 18px', fontSize: '0.85rem', opacity: subsUsed >= 5 ? 0.5 : 1 }}
            onClick={() => {
              if (subsUsed >= 5) return;
              // Refresh the most fatigued outfield home player with fresh substitute legs
              let lowestIdx = -1;
              let lowestStam = 101;
              for (let i = 1; i < 11; i++) {
                if ((gameState.players[i]?.stamina ?? 100) < lowestStam) {
                  lowestStam = gameState.players[i].stamina;
                  lowestIdx = i;
                }
              }
              if (lowestIdx !== -1) {
                gameState.players[lowestIdx].stamina = 100;
                gameState.players[lowestIdx].pace = Math.min(1.0, gameState.players[lowestIdx].pace + 0.04);
                gameState.subsUsed = (gameState.subsUsed || 0) + 1;
                setSubsUsed(gameState.subsUsed);
                gameState.voice.lastCommandLabel = `🔄 FRESH SUB FOR #${gameState.players[lowestIdx].number} ${gameState.players[lowestIdx].name.toUpperCase()}`;
              }
            }}
          >
            🔄 Tactical Substitution ({5 - subsUsed} remaining)
          </button>

          <div style={{ display: 'flex', gap: 12, marginTop: 8, flexWrap: 'wrap', justifyContent: 'center' }}>
            <button
              className="fc-btn fc-btn-primary"
              onClick={() => {
                gameState.isPaused = false;
                useGameStore.getState().updateMatchUI({ isPaused: false });
                setPaused(false);
              }}
            >
              Resume
            </button>
            <button
              className="fc-btn fc-btn-accent"
              onClick={() => setSettingsOpen(true)}
            >
              Controls &amp; AI Settings
            </button>
            <button
              className="fc-btn fc-btn-secondary"
              onClick={() => { gameState.isPaused = false; resetToMenu(); }}
            >
              Quit Match
            </button>
          </div>
        </div>
      )}

      {/* ── Virtual Touch Controls for Mobile & Tablet ── */}
      {touchControlsOn && !paused && !goalTeam && (
        <>
          <div
            ref={stickRef}
            className="fc-touch-stick"
            onPointerDown={(e) => {
              e.currentTarget.setPointerCapture?.(e.pointerId);
              updateStickFromPointer(e.clientX, e.clientY);
            }}
            onPointerMove={(e) => {
              if (e.buttons > 0 || e.pressure > 0) {
                updateStickFromPointer(e.clientX, e.clientY);
              }
            }}
            onPointerUp={resetStick}
            onPointerCancel={resetStick}
          >
            <div
              className="fc-touch-knob"
              style={{ transform: `translate(${touchKnob.x}px, ${touchKnob.y}px)` }}
            />
          </div>

          <div className="fc-touch-actions">
            <button
              type="button"
              className="fc-touch-btn fc-touch-btn--pass"
              onPointerDown={() => { gameState.input.pass = true; }}
            >
              PASS
            </button>
            <button
              type="button"
              className="fc-touch-btn"
              onPointerDown={() => { gameState.input.throughBall = true; }}
            >
              THRU
            </button>
            <button
              type="button"
              className="fc-touch-btn fc-touch-btn--shoot"
              onPointerDown={() => {
                gameState.input.shoot = true;
                if (gameState.playerWithBall === null || gameState.players[gameState.playerWithBall]?.team !== 'home') {
                  gameState.input.tackle = true;
                }
              }}
            >
              SHOOT
            </button>
            <button
              type="button"
              className="fc-touch-btn"
              onPointerDown={switchTouchPlayer}
            >
              SWITCH
            </button>
            <button
              type="button"
              className={`fc-touch-btn ${touchSprintActive ? 'fc-touch-btn--active' : ''}`}
              onPointerDown={(e) => {
                e.currentTarget.setPointerCapture?.(e.pointerId);
                gameState.input.sprint = true;
                setTouchSprintActive(true);
              }}
              onPointerUp={() => {
                gameState.input.sprint = false;
                setTouchSprintActive(false);
              }}
              onPointerCancel={() => {
                gameState.input.sprint = false;
                setTouchSprintActive(false);
              }}
            >
              SPRINT
            </button>
          </div>
        </>
      )}

      <SettingsModal isOpen={settingsOpen} onClose={() => setSettingsOpen(false)} />
    </div>
  );
}
