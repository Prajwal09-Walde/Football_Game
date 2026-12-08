import React, { useEffect, useRef, useState } from 'react';
import { gameState, PITCH, DIFFICULTIES, CONTROL_SCHEMES } from '../../GameState';
import useGameStore from '../../stores/gameStore';
import useVoiceControls from '../../hooks/useVoiceControls';
import SettingsModal from '../Menu/SettingsModal';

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
  const [showVoicePad, setShowVoicePad] = useState(true);
  const [settingsOpen, setSettingsOpen] = useState(false);
  const minimapCanvasRef = useRef(null);

  useEffect(() => {
    let rafId;

    const tick = () => {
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
        setFoulSnapshot(null);
      }

      if (['throwin', 'corner'].includes(gameState.phase)) {
        setSetPieceSnapshot({ ...gameState.setPieceInfo });
      } else {
        setSetPieceSnapshot(null);
      }

      setReplaySnapshot(gameState.phase === 'goal' ? { ...gameState.replay } : null);
      setShootoutSnapshot(gameState.phase === 'shootout' ? { ...gameState.shootout, homeKicks: [...gameState.shootout.homeKicks], awayKicks: [...gameState.shootout.awayKicks] } : null);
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

      const canvas = minimapCanvasRef.current;
      if (canvas) {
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
  };

  return (
    <div style={{
      position: 'absolute',
      inset: 0,
      pointerEvents: 'none',
      fontFamily: 'var(--fc-font-ui)',
      color: '#f0f0f5',
      userSelect: 'none',
    }}>
      {/* ── Top-Left: Control Switcher & Difficulty Pills ── */}
      <div style={{
        position: 'absolute',
        top: 18,
        left: 20,
        display: 'flex',
        flexDirection: 'column',
        gap: 8,
        pointerEvents: 'auto',
      }}>
        <div style={{ display: 'flex', gap: 8, alignItems: 'center' }}>
          <button
            onClick={cycleControlScheme}
            title="Switch Control Scheme (C)"
            style={{
              background: controlScheme === 'aiVoice'
                ? 'rgba(212, 168, 67, 0.22)'
                : 'rgba(10, 10, 18, 0.88)',
              border: `1px solid ${controlScheme === 'aiVoice' ? '#f0d078' : 'rgba(0, 229, 255, 0.45)'}`,
              color: controlScheme === 'aiVoice' ? '#f0d078' : '#00e5ff',
              padding: '6px 12px',
              borderRadius: 5,
              fontFamily: 'var(--fc-font-ui)',
              fontWeight: 700,
              fontSize: '0.82rem',
              letterSpacing: 1,
              cursor: 'pointer',
            }}
          >
            🎮 {schemeObj.shortLabel} [C]
          </button>

          <button
            onClick={() => setSettingsOpen(true)}
            title="Change Difficulty & Settings"
            style={{
              background: 'rgba(10, 10, 18, 0.88)',
              border: '1px solid rgba(212, 168, 67, 0.4)',
              color: '#f0d078',
              padding: '6px 12px',
              borderRadius: 5,
              fontFamily: 'var(--fc-font-ui)',
              fontWeight: 700,
              fontSize: '0.82rem',
              letterSpacing: 1,
              cursor: 'pointer',
            }}
          >
            ⚔ {diffObj.label.toUpperCase()}
          </button>
          {gamepadOn && (
            <span style={{
              background: 'rgba(48, 209, 88, 0.16)',
              border: '1px solid #30d158',
              color: '#30d158',
              padding: '5px 9px',
              borderRadius: 5,
              fontSize: '0.75rem',
              fontWeight: 700,
            }}>
              🎮 PAD ON
            </span>
          )}
        </div>

        {directiveLabel && (
          <div style={{
            background: 'linear-gradient(90deg, rgba(0, 229, 255, 0.2), rgba(10, 10, 18, 0.9))',
            borderLeft: '3px solid #00e5ff',
            padding: '5px 12px',
            borderRadius: 4,
            fontSize: '0.8rem',
            fontWeight: 700,
            letterSpacing: 1,
            color: '#e6fcff',
          }}>
            ⚡ AI DIRECTIVE: {directiveLabel}
          </div>
        )}
      </div>

      {/* ── Top-Center: Broadcast Scorebug ── */}
      <div style={{
        position: 'absolute',
        top: 18,
        left: '50%',
        transform: 'translateX(-50%)',
        display: 'flex',
        flexDirection: 'column',
        alignItems: 'center',
        gap: 6,
      }}>
        <div style={{
          display: 'flex',
          alignItems: 'center',
          background: 'rgba(10, 10, 18, 0.9)',
          border: '1px solid rgba(212, 168, 67, 0.45)',
          borderRadius: 6,
          overflow: 'hidden',
          boxShadow: '0 8px 28px rgba(0,0,0,0.6)',
        }}>
          <div style={{ width: 6, alignSelf: 'stretch', background: homeColor }} />
          <div style={{ padding: '8px 16px', fontWeight: 700, fontSize: '1.15rem', letterSpacing: 1 }}>
            {homeShort}
          </div>
          <div style={{
            padding: '8px 14px',
            background: 'rgba(255,255,255,0.08)',
            fontFamily: 'var(--fc-font-display)',
            fontSize: '1.4rem',
            fontWeight: 700,
            color: '#f0d078',
          }}>
            {homeScore} - {awayScore}
          </div>
          <div style={{ padding: '8px 16px', fontWeight: 700, fontSize: '1.15rem', letterSpacing: 1 }}>
            {awayShort}
          </div>
          <div style={{ width: 6, alignSelf: 'stretch', background: awayColor }} />
          <div style={{
            padding: '8px 14px',
            borderLeft: '1px solid rgba(255,255,255,0.1)',
            display: 'flex',
            alignItems: 'center',
            gap: 8,
            fontSize: '0.95rem',
          }}>
            <span style={{ color: '#00e5ff', fontWeight: 700 }}>{currentHalf === 1 ? '1ST' : '2ND'}</span>
            <span style={{ fontWeight: 600, minWidth: 46, textAlign: 'center' }}>{formatClock(matchTime)}</span>
          </div>
        </div>

        {/* Fouls / Yellow Cards ticker */}
        <div style={{
          background: 'rgba(10, 10, 18, 0.78)',
          padding: '2px 12px',
          borderRadius: 4,
          fontSize: '0.72rem',
          color: '#cbd5e1',
          letterSpacing: 0.8,
        }}>
          FOULS {gameState.homeFouls} - {gameState.awayFouls} &nbsp;|&nbsp; 🟨 {gameState.homeYellows} - {gameState.awayYellows}
        </div>
      </div>

      {/* ── Top-Right: Neural Voice AI Commander Panel ── */}
      {voiceEnabled && (
        <div style={{
          position: 'absolute',
          top: 18,
          right: 20,
          width: 288,
          background: 'rgba(10, 12, 20, 0.88)',
          border: `1px solid ${isListening ? 'rgba(48, 209, 88, 0.65)' : 'rgba(255, 255, 255, 0.14)'}`,
          borderRadius: 8,
          padding: '10px 12px',
          pointerEvents: 'auto',
          boxShadow: isListening ? '0 0 22px rgba(48, 209, 88, 0.22)' : '0 8px 24px rgba(0,0,0,0.45)',
        }}>
          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 8 }}>
            <button
              onClick={toggleListening}
              disabled={!isSupported}
              style={{
                flex: 1,
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'center',
                gap: 6,
                background: isListening ? 'rgba(48, 209, 88, 0.2)' : 'rgba(255, 255, 255, 0.06)',
                border: `1px solid ${isListening ? '#30d158' : 'rgba(255,255,255,0.16)'}`,
                color: isListening ? '#30d158' : '#e0e0f0',
                padding: '6px 10px',
                borderRadius: 5,
                fontFamily: 'var(--fc-font-ui)',
                fontWeight: 700,
                fontSize: '0.82rem',
                letterSpacing: 1,
                cursor: isSupported ? 'pointer' : 'not-allowed',
              }}
            >
              <span>{isListening ? '🎙 LISTENING LIVE' : isSupported ? '🎙 VOICE AI OFF [V]' : '🎙 NO BROWSER MIC'}</span>
            </button>
            <button
              onClick={() => setShowVoicePad((v) => !v)}
              title="Toggle Quick Voice Commands"
              style={{
                background: 'rgba(255,255,255,0.06)',
                border: '1px solid rgba(255,255,255,0.15)',
                color: '#d4a843',
                padding: '6px 8px',
                borderRadius: 5,
                fontSize: '0.75rem',
                fontWeight: 700,
                cursor: 'pointer',
              }}
            >
              {showVoicePad ? '▲' : '▼'}
            </button>
          </div>

          {lastTranscript && (
            <div style={{
              marginTop: 6,
              fontSize: '0.74rem',
              color: '#98a6c0',
              whiteSpace: 'nowrap',
              overflow: 'hidden',
              textOverflow: 'ellipsis',
            }}>
              Heard: &ldquo;{lastTranscript}&rdquo;
            </div>
          )}

          {voiceError && (
            <div style={{ marginTop: 4, fontSize: '0.72rem', color: '#f0d078' }}>
              {voiceError}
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
                    borderRadius: 4,
                    padding: '4px 8px',
                    color: '#fff',
                    fontSize: '0.75rem',
                    outline: 'none',
                  }}
                />
                <button
                  type="submit"
                  style={{
                    background: '#d4a843',
                    color: '#0a0a0f',
                    border: 'none',
                    borderRadius: 4,
                    padding: '4px 8px',
                    fontWeight: 700,
                    fontSize: '0.72rem',
                    cursor: 'pointer',
                  }}
                >
                  GO
                </button>
              </form>

              <div style={{ display: 'flex', flexWrap: 'wrap', gap: 4, marginTop: 7 }}>
                {QUICK_VOICE_COMMANDS.map((cmd) => (
                  <button
                    key={cmd}
                    onClick={() => executeTextCommand(cmd)}
                    style={{
                      background: 'rgba(255,255,255,0.05)',
                      border: '1px solid rgba(255,255,255,0.1)',
                      color: '#cbd5e1',
                      borderRadius: 4,
                      padding: '2px 6px',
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
      )}

      {/* ── Goalkeeper Handling & Distribution Bar ── */}
      {gkHolding && (
        <div style={{
          position: 'absolute',
          bottom: 96,
          left: '50%',
          transform: 'translateX(-50%)',
          background: 'rgba(10, 14, 24, 0.92)',
          border: '1px solid #f0d078',
          borderRadius: 8,
          padding: '8px 16px',
          display: 'flex',
          alignItems: 'center',
          gap: 10,
          pointerEvents: 'auto',
          boxShadow: '0 8px 24px rgba(0,0,0,0.65)',
        }}>
          <span style={{ color: '#f0d078', fontWeight: 700, letterSpacing: 1 }}>🧤 GK HANDLING BALL:</span>
          <button
            onClick={() => { gameState.input.pass = true; }}
            style={{ background: '#00e5ff', color: '#0a0a0f', border: 'none', borderRadius: 4, padding: '4px 10px', fontWeight: 700, cursor: 'pointer' }}
          >
            Short Pass [E]
          </button>
          <button
            onClick={() => { gameState.input.throughBall = true; }}
            style={{ background: '#d4a843', color: '#0a0a0f', border: 'none', borderRadius: 4, padding: '4px 10px', fontWeight: 700, cursor: 'pointer' }}
          >
            Long Kick [R]
          </button>
          <button
            onClick={() => { gameState.input.shoot = true; }}
            style={{ background: '#ff2d55', color: '#ffffff', border: 'none', borderRadius: 4, padding: '4px 10px', fontWeight: 700, cursor: 'pointer' }}
          >
            Clear [Space]
          </button>
        </div>
      )}

      {/* ── Active Player Pill ── */}
      {controlledName && (
        <div style={{
          position: 'absolute',
          bottom: 58,
          left: 24,
          background: 'rgba(10, 10, 18, 0.85)',
          borderLeft: `4px solid ${homeColor}`,
          padding: '8px 16px',
          borderRadius: 4,
          fontSize: '1rem',
          fontWeight: 600,
        }}>
          <span style={{ color: controlScheme === 'aiVoice' ? '#f0d078' : '#00e5ff', marginRight: 8 }}>
            {controlScheme === 'aiVoice' ? 'AI PILOT' : 'ACTIVE'}
          </span>
          {controlledName}
          <div style={{ marginTop: 4, display: 'flex', alignItems: 'center', gap: 6 }}>
            <div style={{ width: 110, height: 5, background: 'rgba(255,255,255,0.12)', borderRadius: 3, overflow: 'hidden' }}>
              <div style={{
                width: `${controlledStamina}%`,
                height: '100%',
                background: controlledStamina > 50 ? '#30d158' : controlledStamina > 30 ? '#f0d078' : '#ff2d55',
                transition: 'width 0.15s linear',
              }} />
            </div>
            <span style={{ fontSize: '0.7rem', color: '#94a3b8' }}>{controlledStamina}%</span>
          </div>
        </div>
      )}

      {/* ── Active Player 2 Pill (2P Local / Online) ── */}
      {p2Name && (
        <div style={{
          position: 'absolute',
          bottom: 142,
          right: 24,
          background: 'rgba(10, 10, 18, 0.85)',
          borderRight: `4px solid ${awayColor}`,
          padding: '6px 14px',
          borderRadius: 4,
          fontSize: '0.9rem',
          fontWeight: 600,
        }}>
          <span style={{ color: '#ff2d55', marginRight: 8 }}>P2</span>
          {p2Name}
        </div>
      )}

      {/* ── Dynamic Controls Bar ── */}
      <div style={{
        position: 'absolute',
        bottom: 18,
        left: 24,
        background: 'rgba(10, 10, 18, 0.82)',
        border: '1px solid rgba(255,255,255,0.1)',
        padding: '6px 14px',
        borderRadius: 4,
        fontSize: '0.8rem',
        color: '#b8b8cc',
        letterSpacing: 0.4,
      }}>
        {schemeObj.description} • C Switch Controls • V Voice AI • Esc Pause
      </div>

      {/* ── Minimap ── */}
      <div style={{
        position: 'absolute',
        bottom: 18,
        right: 24,
        padding: 4,
        background: 'rgba(10, 10, 18, 0.85)',
        border: '1px solid rgba(212, 168, 67, 0.4)',
        borderRadius: 6,
      }}>
        <canvas ref={minimapCanvasRef} width={180} height={116} style={{ display: 'block', borderRadius: 4 }} />
      </div>

      {/* ── Kickoff Indicator ── */}
      {livePhase === 'kickoff' && !paused && (
        <div style={{
          position: 'absolute',
          top: '22%',
          left: '50%',
          transform: 'translateX(-50%)',
          fontFamily: 'var(--fc-font-display)',
          fontSize: '2.2rem',
          letterSpacing: 4,
          color: '#f0d078',
          textShadow: '0 4px 20px rgba(0,0,0,0.9)',
        }}>
          KICK OFF
        </div>
      )}

      {/* ── Throw-In & Corner Kick Banner ── */}
      {(livePhase === 'throwin' || livePhase === 'corner') && setPieceSnapshot && (
        <div style={{
          position: 'absolute',
          top: '19%',
          left: '50%',
          transform: 'translateX(-50%)',
          background: 'rgba(10, 14, 24, 0.92)',
          border: `2px solid ${setPieceSnapshot.team === 'home' ? '#00e5ff' : '#f0d078'}`,
          borderRadius: 8,
          padding: '12px 26px',
          textAlign: 'center',
          pointerEvents: setPieceSnapshot.team === 'home' ? 'auto' : 'none',
          boxShadow: '0 10px 32px rgba(0,0,0,0.65)',
        }}>
          <div style={{
            fontFamily: 'var(--fc-font-display)',
            fontSize: '2rem',
            letterSpacing: 4,
            color: setPieceSnapshot.team === 'home' ? '#00e5ff' : '#f0d078',
          }}>
            {livePhase === 'corner'
              ? `🚩 ${setPieceSnapshot.cornerSide || 'CORNER KICK'}`
              : '🙌 THROW-IN'}
          </div>
          <div style={{ fontSize: '0.88rem', color: '#e2e8f0', marginTop: 2 }}>
            {(setPieceSnapshot.team === 'home' ? selectedHomeTeam?.name : selectedAwayTeam?.name) || 'TEAM'} BALL
          </div>
          {setPieceSnapshot.team === 'home' && (
            <div style={{ display: 'flex', gap: 8, justifyContent: 'center', marginTop: 10 }}>
              <button
                onClick={() => { gameState.input.pass = true; }}
                style={{ background: '#00e5ff', color: '#0a0a0f', border: 'none', borderRadius: 4, padding: '5px 12px', fontWeight: 700, cursor: 'pointer' }}
              >
                {livePhase === 'corner' ? 'Whip Cross [E]' : 'Short Throw [E]'}
              </button>
              <button
                onClick={() => { gameState.input.throughBall = true; }}
                style={{ background: '#d4a843', color: '#0a0a0f', border: 'none', borderRadius: 4, padding: '5px 12px', fontWeight: 700, cursor: 'pointer' }}
              >
                {livePhase === 'corner' ? 'Lofted Cross [R]' : 'Long Throw [R]'}
              </button>
            </div>
          )}
        </div>
      )}

      {/* ── Foul / Card Banner ── */}
      {livePhase === 'foul' && foulSnapshot && (
        <div style={{
          position: 'absolute',
          top: '20%',
          left: '50%',
          transform: 'translateX(-50%)',
          background: 'rgba(15, 10, 16, 0.92)',
          border: '2px solid #ff2d55',
          borderRadius: 8,
          padding: '14px 28px',
          textAlign: 'center',
          boxShadow: '0 12px 36px rgba(0,0,0,0.75)',
        }}>
          <div style={{ fontFamily: 'var(--fc-font-display)', fontSize: '2rem', letterSpacing: 4, color: '#ff2d55' }}>
            FOUL! FREE KICK
          </div>
          <div style={{ fontSize: '1rem', marginTop: 4 }}>
            #{foulSnapshot.offenderNumber} {foulSnapshot.offenderName}
            {foulSnapshot.card === 'yellow' && (
              <span style={{ marginLeft: 10, background: '#facc15', color: '#111', padding: '2px 8px', borderRadius: 3, fontWeight: 700 }}>
                🟨 YELLOW CARD
              </span>
            )}
          </div>
        </div>
      )}

      {/* ── VAR Check Overlay ── */}
      {livePhase === 'var' && foulSnapshot && (
        <div style={{
          position: 'absolute',
          top: '18%',
          left: '50%',
          transform: 'translateX(-50%)',
          background: 'linear-gradient(135deg, rgba(16, 22, 42, 0.96), rgba(8, 10, 18, 0.96))',
          border: '2px solid #00e5ff',
          borderRadius: 10,
          padding: '18px 34px',
          textAlign: 'center',
          boxShadow: '0 0 40px rgba(0, 229, 255, 0.35)',
        }}>
          <div style={{ fontSize: '0.85rem', letterSpacing: 4, color: '#00e5ff', fontWeight: 700 }}>
            📺 VIDEO ASSISTANT REFEREE
          </div>
          <div style={{
            fontFamily: 'var(--fc-font-display)',
            fontSize: '2.1rem',
            letterSpacing: 3,
            color: '#f0d078',
            marginTop: 6,
          }}>
            {foulSnapshot.varResult || 'CHECKING PENALTY INCIDENT...'}
          </div>
          {foulSnapshot.card === 'yellow' && (
            <div style={{ marginTop: 6, fontSize: '0.9rem', color: '#facc15', fontWeight: 700 }}>
              🟨 YELLOW CARD: #{foulSnapshot.offenderNumber} {foulSnapshot.offenderName}
            </div>
          )}
        </div>
      )}

      {/* ── Free Kick / Penalty Kick Interactive HUD ── */}
      {livePhase === 'freekick' && (
        <div style={{
          position: 'absolute',
          top: '20%',
          left: '50%',
          transform: 'translateX(-50%)',
          background: 'rgba(10, 14, 24, 0.9)',
          border: '1px solid #f0d078',
          borderRadius: 8,
          padding: '10px 22px',
          textAlign: 'center',
        }}>
          <div style={{ fontFamily: 'var(--fc-font-display)', fontSize: '1.6rem', color: '#f0d078', letterSpacing: 3 }}>
            FREE KICK
          </div>
          <div style={{ fontSize: '0.85rem', color: '#cbd5e1' }}>
            Press Space to Shoot • E to Pass • or speak a command
          </div>
        </div>
      )}

      {livePhase === 'penalty' && foulSnapshot && !foulSnapshot.penaltyShotTaken && (
        <div style={{
          position: 'absolute',
          top: '18%',
          left: '50%',
          transform: 'translateX(-50%)',
          background: 'rgba(10, 14, 24, 0.94)',
          border: '2px solid #f0d078',
          borderRadius: 10,
          padding: '14px 24px',
          textAlign: 'center',
          pointerEvents: 'auto',
          boxShadow: '0 12px 36px rgba(0,0,0,0.7)',
        }}>
          <div style={{ fontFamily: 'var(--fc-font-display)', fontSize: '2rem', color: '#f0d078', letterSpacing: 4 }}>
            PENALTY KICK!
          </div>
          {foulSnapshot.fouledTeam === 'home' ? (
            <>
              <div style={{ fontSize: '0.85rem', color: '#cbd5e1', marginBottom: 10 }}>
                Choose corner or speak &ldquo;Shoot top left / bottom right&rdquo;
              </div>
              <div style={{ display: 'flex', gap: 6, flexWrap: 'wrap', justifyContent: 'center' }}>
                {['Shoot top left', 'Shoot bottom left', 'Shoot center', 'Shoot bottom right', 'Shoot top right'].map((cmd) => (
                  <button
                    key={cmd}
                    onClick={() => executeTextCommand(cmd)}
                    style={{
                      background: 'rgba(212, 168, 67, 0.2)',
                      border: '1px solid #d4a843',
                      color: '#f0d078',
                      borderRadius: 5,
                      padding: '6px 10px',
                      fontWeight: 700,
                      fontSize: '0.78rem',
                      cursor: 'pointer',
                    }}
                  >
                    {cmd.replace('Shoot ', '').toUpperCase()}
                  </button>
                ))}
              </div>
            </>
          ) : (
            <>
              <div style={{ fontSize: '0.85rem', color: '#cbd5e1', marginBottom: 10 }}>
                Defend the Penalty! Press A / D or click Dive Direction
              </div>
              <div style={{ display: 'flex', gap: 8, justifyContent: 'center' }}>
                {['Dive left', 'Dive center', 'Dive right'].map((cmd) => (
                  <button
                    key={cmd}
                    onClick={() => executeTextCommand(cmd)}
                    style={{
                      background: 'rgba(0, 229, 255, 0.16)',
                      border: '1px solid #00e5ff',
                      color: '#00e5ff',
                      borderRadius: 5,
                      padding: '6px 12px',
                      fontWeight: 700,
                      fontSize: '0.8rem',
                      cursor: 'pointer',
                    }}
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
        <div style={{
          position: 'absolute',
          top: '20%',
          left: '50%',
          transform: 'translateX(-50%)',
          background: 'rgba(14, 16, 26, 0.94)',
          border: '2px solid #facc15',
          borderRadius: 8,
          padding: '12px 28px',
          textAlign: 'center',
        }}>
          <div style={{ fontFamily: 'var(--fc-font-display)', fontSize: '2rem', letterSpacing: 4, color: '#facc15' }}>
            🚩 OFFSIDE!
          </div>
          <div style={{ fontSize: '0.88rem', color: '#e2e8f0' }}>Indirect Free Kick Awarded</div>
        </div>
      )}

      {/* ── Penalty Shootout Overlay ── */}
      {livePhase === 'shootout' && shootoutSnapshot && (
        <div style={{
          position: 'absolute',
          top: '16%',
          left: '50%',
          transform: 'translateX(-50%)',
          background: 'rgba(10, 14, 24, 0.94)',
          border: '2px solid #f0d078',
          borderRadius: 10,
          padding: '14px 26px',
          textAlign: 'center',
          pointerEvents: 'auto',
          boxShadow: '0 12px 36px rgba(0,0,0,0.75)',
          minWidth: 360,
        }}>
          <div style={{ fontFamily: 'var(--fc-font-display)', fontSize: '1.9rem', color: '#f0d078', letterSpacing: 3 }}>
            PENALTY SHOOTOUT • ROUND {shootoutSnapshot.round}
          </div>
          <div style={{ display: 'flex', justifyContent: 'space-around', alignItems: 'center', margin: '8px 0 10px', fontSize: '1.1rem', fontWeight: 700 }}>
            <span style={{ color: '#00e5ff' }}>
              {homeShort}: {shootoutSnapshot.homeScore} ({shootoutSnapshot.homeKicks.map((k) => (k === 'goal' ? '⚽' : '❌')).join(' ') || '—'})
            </span>
            <span style={{ color: '#ff2d55' }}>
              {awayShort}: {shootoutSnapshot.awayScore} ({shootoutSnapshot.awayKicks.map((k) => (k === 'goal' ? '⚽' : '❌')).join(' ') || '—'})
            </span>
          </div>
          {shootoutSnapshot.lastResultText && (
            <div style={{ fontSize: '0.85rem', color: '#f0d078', marginBottom: 8 }}>{shootoutSnapshot.lastResultText}</div>
          )}
          {!shootoutSnapshot.shotTaken && (
            shootoutSnapshot.turn === 'home' ? (
              <div style={{ display: 'flex', gap: 6, flexWrap: 'wrap', justifyContent: 'center' }}>
                {['Shoot top left', 'Shoot bottom left', 'Shoot center', 'Shoot bottom right', 'Shoot top right'].map((cmd) => (
                  <button
                    key={cmd}
                    onClick={() => executeTextCommand(cmd)}
                    style={{
                      background: 'rgba(212, 168, 67, 0.2)',
                      border: '1px solid #d4a843',
                      color: '#f0d078',
                      borderRadius: 5,
                      padding: '6px 10px',
                      fontWeight: 700,
                      fontSize: '0.78rem',
                      cursor: 'pointer',
                    }}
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
                    style={{
                      background: 'rgba(0, 229, 255, 0.16)',
                      border: '1px solid #00e5ff',
                      color: '#00e5ff',
                      borderRadius: 5,
                      padding: '6px 12px',
                      fontWeight: 700,
                      fontSize: '0.8rem',
                      cursor: 'pointer',
                    }}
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
          <div style={{
            position: 'absolute',
            top: 84,
            left: '50%',
            transform: 'translateX(-50%)',
            background: 'rgba(10, 14, 24, 0.9)',
            border: '2px solid #00e5ff',
            borderRadius: 8,
            padding: '8px 22px',
            display: 'flex',
            alignItems: 'center',
            gap: 14,
            pointerEvents: 'auto',
          }}>
            <span style={{ color: '#00e5ff', fontWeight: 700, letterSpacing: 2 }}>📺 INSTANT REPLAY (0.5x)</span>
            <span style={{ color: '#f0d078', fontWeight: 700 }}>{replaySnapshot.scorerLabel}</span>
            <button
              onClick={() => { gameState.goalTimer = 0.05; gameState.replay.active = false; }}
              style={{ background: '#d4a843', color: '#0a0a0f', border: 'none', borderRadius: 4, padding: '4px 10px', fontWeight: 700, cursor: 'pointer' }}
            >
              Skip [Space]
            </button>
          </div>
        ) : (
          <div style={{
            position: 'absolute',
            inset: 0,
            display: 'flex',
            flexDirection: 'column',
            alignItems: 'center',
            justifyContent: 'center',
            background: 'radial-gradient(circle, rgba(212,168,67,0.28) 0%, rgba(0,0,0,0.65) 100%)',
          }}>
            <div style={{
              fontFamily: 'var(--fc-font-display)',
              fontSize: '5.5rem',
              fontWeight: 700,
              letterSpacing: 8,
              color: '#f0d078',
              textShadow: '0 6px 32px rgba(0,0,0,0.95)',
            }}>
              GOAL!
            </div>
            <div style={{ fontSize: '1.6rem', fontWeight: 700, letterSpacing: 3, color: '#ffffff' }}>
              {(goalTeam === 'home' ? selectedHomeTeam?.name : selectedAwayTeam?.name) || 'SCORED'}
            </div>
            {replaySnapshot?.scorerLabel && (
              <div style={{ fontSize: '1.1rem', color: '#00e5ff', marginTop: 6, fontWeight: 700 }}>
                ⚽ {replaySnapshot.scorerLabel}
              </div>
            )}
          </div>
        )
      )}

      {/* ── Pause Overlay with Quick Difficulty & Control Switcher ── */}
      {paused && (
        <div style={{
          position: 'absolute',
          inset: 0,
          pointerEvents: 'auto',
          display: 'flex',
          flexDirection: 'column',
          alignItems: 'center',
          justifyContent: 'center',
          gap: 16,
          background: 'rgba(8, 8, 14, 0.85)',
          backdropFilter: 'blur(8px)',
        }}>
          <h2 style={{
            fontFamily: 'var(--fc-font-display)',
            fontSize: '3.5rem',
            letterSpacing: 6,
            color: '#f0d078',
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

      <SettingsModal isOpen={settingsOpen} onClose={() => setSettingsOpen(false)} />
    </div>
  );
}
