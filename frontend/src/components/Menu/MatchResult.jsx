import React, { useEffect, useState, useMemo } from 'react';
import useGameStore from '../../stores/gameStore';
import './MatchResult.css';

const CONFETTI_COUNT = 16;

/**
 * Animated count-up hook — starts at 0, increments to `target` over `duration` ms.
 */
function useCountUp(target, duration = 1200, delay = 900) {
  const [value, setValue] = useState(0);

  useEffect(() => {
    if (target === 0) { setValue(0); return; }
    const timeout = setTimeout(() => {
      const start = performance.now();
      const step = (now) => {
        const elapsed = now - start;
        const progress = Math.min(elapsed / duration, 1);
        // ease-out cubic
        const eased = 1 - Math.pow(1 - progress, 3);
        setValue(Math.round(eased * target));
        if (progress < 1) requestAnimationFrame(step);
      };
      requestAnimationFrame(step);
    }, delay);
    return () => clearTimeout(timeout);
  }, [target, duration, delay]);

  return value;
}

export default function MatchResult() {
  const {
    selectedHomeTeam,
    selectedAwayTeam,
    homeScore,
    awayScore,
    matchTime,
    lastMatchStats,
    activeTournamentFixture,
    setActiveTournamentFixture,
    setScreen,
    resetToMenu,
  } = useGameStore();

  const displayHome = useCountUp(homeScore, 1000, 1000);
  const displayAway = useCountUp(awayScore, 1000, 1200);

  /* ── Winner logic ── */
  const isDraw = homeScore === awayScore;
  const homeWins = homeScore > awayScore;
  const winnerTeam = isDraw ? null : homeWins ? selectedHomeTeam : selectedAwayTeam;

  /* ── MVP: highest-rated player from winning team (or random team if draw) ── */
  const mvp = useMemo(() => {
    const source = winnerTeam || selectedHomeTeam;
    if (!source?.players?.length) return null;
    return [...source.players].sort(
      (a, b) => (b.overall ?? b.rating ?? 0) - (a.overall ?? a.rating ?? 0)
    )[0];
  }, [winnerTeam, selectedHomeTeam]);

  /* ── Format time ── */
  const formattedTime = useMemo(() => {
    const totalSec = matchTime ?? 0;
    const mins = Math.floor(totalSec / 60);
    const secs = totalSec % 60;
    return `${mins}:${String(secs).padStart(2, '0')}`;
  }, [matchTime]);

  const homeName = selectedHomeTeam?.shortName || selectedHomeTeam?.name || 'Home';
  const awayName = selectedAwayTeam?.shortName || selectedAwayTeam?.name || 'Away';

  return (
    <div className="match-result">
      {/* ── Backdrop ── */}
      <div className="match-result__backdrop" />

      {/* ── Confetti ── */}
      <div className="match-result__confetti">
        {Array.from({ length: CONFETTI_COUNT }, (_, i) => (
          <div className="confetti-piece" key={i} />
        ))}
      </div>

      {/* ── Content ── */}
      <div className="match-result__content">
        <span className="match-result__label">Match Over</span>
        <h1 className="match-result__title">Full Time</h1>

        {/* ── Scoreboard ── */}
        <div className="match-result__scoreboard">
          {/* Home */}
          <div className="match-result__team-side">
            <span className="match-result__team-name">{homeName}</span>
            <div
              className="match-result__score-box"
              style={{ '--team-bg': selectedHomeTeam?.color || '#1a1a2e' }}
            >
              <span className="match-result__score-num">{displayHome}</span>
            </div>
          </div>

          <span className="match-result__dash">–</span>

          {/* Away */}
          <div className="match-result__team-side">
            <span className="match-result__team-name">{awayName}</span>
            <div
              className="match-result__score-box"
              style={{ '--team-bg': selectedAwayTeam?.color || '#1a1a2e' }}
            >
              <span className="match-result__score-num">{displayAway}</span>
            </div>
          </div>
        </div>

        {/* ── Duration ── */}
        <div className="match-result__duration">
          Match Duration: {formattedTime}
        </div>

        <div className="match-result__divider" />

        {/* ── Winner ── */}
        <div className={`match-result__winner ${isDraw ? 'match-result__winner--draw' : 'match-result__winner--win'}`}>
          {isDraw ? '⚖ Draw!' : `${winnerTeam?.name || 'Winner'} Wins!`}
        </div>

        {/* ── Trophy ── */}
        <div className="match-result__trophy">
          {isDraw ? '🤝' : '🏆'}
        </div>

        {/* ── MVP ── */}
        {mvp && (
          <div className="match-result__mvp">
            <div className="match-result__mvp-label">⭐ Man of the Match</div>
            <div className="match-result__mvp-name">{mvp.name}</div>
            <div className="match-result__mvp-detail">
              <span>{mvp.position}</span>
              <span>•</span>
              <span className="match-result__mvp-ovr">OVR {mvp.overall ?? mvp.rating}</span>
              <span>•</span>
              <span>{winnerTeam?.name || selectedHomeTeam?.name}</span>
            </div>
          </div>
        )}

        {/* ── Goal Scorers & Match Statistics ── */}
        {lastMatchStats && (
          <div style={{
            width: 'min(520px, 92vw)',
            background: 'rgba(12, 14, 24, 0.85)',
            border: '1px solid rgba(255, 255, 255, 0.1)',
            borderRadius: 8,
            padding: '12px 18px',
            marginBottom: 14,
            fontSize: '0.82rem',
          }}>
            {lastMatchStats.shootout && (
              <div style={{ textAlign: 'center', color: '#00e5ff', fontWeight: 700, marginBottom: 8 }}>
                PENALTY SHOOTOUT: {lastMatchStats.shootout.homeScore} - {lastMatchStats.shootout.awayScore}
              </div>
            )}
            {lastMatchStats.goalScorers?.length > 0 && (
              <div style={{
                display: 'flex',
                flexWrap: 'wrap',
                justifyContent: 'center',
                gap: 8,
                paddingBottom: 10,
                marginBottom: 10,
                borderBottom: '1px solid rgba(255,255,255,0.08)',
              }}>
                {lastMatchStats.goalScorers.map((g, idx) => (
                  <span key={idx} style={{
                    background: g.team === 'home' ? 'rgba(0,229,255,0.14)' : 'rgba(255,45,85,0.14)',
                    border: `1px solid ${g.team === 'home' ? 'rgba(0,229,255,0.4)' : 'rgba(255,45,85,0.4)'}`,
                    borderRadius: 4,
                    padding: '2px 8px',
                  }}>
                    ⚽ {g.playerName} {g.minute}&apos;
                  </span>
                ))}
              </div>
            )}
            {[
              ['Possession', `${lastMatchStats.homePossession}%`, `${lastMatchStats.awayPossession}%`],
              ['Shots (On Target)', `${lastMatchStats.homeShots} (${lastMatchStats.homeShotsOnTarget})`, `${lastMatchStats.awayShots} (${lastMatchStats.awayShotsOnTarget})`],
              ['Corners', lastMatchStats.homeCorners, lastMatchStats.awayCorners],
              ['Tackles / Saves', `${lastMatchStats.homeTackles} / ${lastMatchStats.homeSaves}`, `${lastMatchStats.awayTackles} / ${lastMatchStats.awaySaves}`],
              ['Fouls / Yellows', `${lastMatchStats.homeFouls} / ${lastMatchStats.homeYellows}`, `${lastMatchStats.awayFouls} / ${lastMatchStats.awayYellows}`],
            ].map(([label, hVal, aVal]) => (
              <div key={label} style={{
                display: 'grid',
                gridTemplateColumns: '64px 1fr 64px',
                alignItems: 'center',
                padding: '3px 0',
                color: '#cbd5e1',
              }}>
                <span style={{ textAlign: 'left', fontWeight: 700, color: '#00e5ff' }}>{hVal}</span>
                <span style={{ textAlign: 'center', color: '#94a3b8', letterSpacing: 0.6 }}>{label}</span>
                <span style={{ textAlign: 'right', fontWeight: 700, color: '#f0d078' }}>{aVal}</span>
              </div>
            ))}
          </div>
        )}

        {/* ── Action buttons ── */}
        <div className="match-result__buttons">
          {activeTournamentFixture ? (
            <button
              className="match-result__btn match-result__btn--primary"
              onClick={() => {
                setActiveTournamentFixture(null);
                setScreen('tournament');
              }}
            >
              🏆 Return to Tournament
            </button>
          ) : (
            <button
              className="match-result__btn match-result__btn--primary"
              onClick={() => setScreen('teamSelect')}
            >
              Play Again
            </button>
          )}
          <button
            className="match-result__btn match-result__btn--secondary"
            onClick={() => {
              setActiveTournamentFixture(null);
              resetToMenu();
            }}
          >
            Main Menu
          </button>
        </div>
      </div>
    </div>
  );
}

