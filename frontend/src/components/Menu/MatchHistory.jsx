import React, { useEffect, useState } from 'react';
import useGameStore from '../../stores/gameStore';

export default function MatchHistory() {
  const setScreen = useGameStore((s) => s.setScreen);
  const [matches, setMatches] = useState([]);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    let active = true;
    fetch('/api/matches/')
      .then((res) => res.json())
      .then((data) => {
        if (!active) return;
        const list = Array.isArray(data) ? data : (data.results || []);
        setMatches(list);
      })
      .catch(() => {
        if (active) setMatches([]);
      })
      .finally(() => {
        if (active) setLoading(false);
      });
    return () => { active = false; };
  }, []);

  return (
    <div style={{
      width: '100vw',
      height: '100vh',
      background: 'radial-gradient(circle at 50% 20%, rgba(212,168,67,0.08), #07080d 70%)',
      color: 'var(--fc-text)',
      fontFamily: 'var(--fc-font-ui)',
      display: 'flex',
      flexDirection: 'column',
      alignItems: 'center',
      padding: '36px 24px',
      overflowY: 'auto',
    }}>
      <span style={{ fontSize: '0.8rem', letterSpacing: 4, color: 'var(--fc-accent)', fontWeight: 700 }}>
        DJANGO MATCH ARCHIVE
      </span>
      <h1 className="fc-title" style={{
        fontSize: '2.8rem',
        background: 'var(--fc-gradient-gold)',
        WebkitBackgroundClip: 'text',
        WebkitTextFillColor: 'transparent',
        marginTop: 4,
      }}>
        MATCH HISTORY
      </h1>
      <hr className="fc-divider" />

      <div style={{ width: 'min(780px, 95vw)', marginTop: 18, flex: 1 }}>
        {loading ? (
          <div style={{ textAlign: 'center', color: 'var(--fc-text-dim)', padding: 40 }}>
            Loading match records...
          </div>
        ) : matches.length === 0 ? (
          <div className="fc-card" style={{ textAlign: 'center', padding: 40, color: 'var(--fc-text-dim)' }}>
            No completed matches recorded yet. Play a match to populate the archive!
          </div>
        ) : (
          <div style={{ display: 'flex', flexDirection: 'column', gap: 10 }}>
            {matches.map((m) => {
              const dateStr = m.played_at
                ? new Date(m.played_at).toLocaleString([], { month: 'short', day: 'numeric', hour: '2-digit', minute: '2-digit' })
                : '';
              const mins = Math.round((m.duration_seconds || 360) / 60);
              return (
                <div
                  key={m.id}
                  className="fc-card"
                  style={{
                    display: 'grid',
                    gridTemplateColumns: '1fr auto 1fr auto',
                    alignItems: 'center',
                    gap: 16,
                    padding: '14px 20px',
                  }}
                >
                  <div style={{ textAlign: 'right', fontWeight: 700, fontSize: '1.1rem' }}>
                    {m.home_team_name}
                  </div>
                  <div style={{
                    background: 'rgba(212,168,67,0.14)',
                    border: '1px solid rgba(212,168,67,0.4)',
                    borderRadius: 6,
                    padding: '6px 16px',
                    fontFamily: 'var(--fc-font-display)',
                    fontSize: '1.5rem',
                    fontWeight: 700,
                    color: '#f0d078',
                    minWidth: 84,
                    textAlign: 'center',
                  }}>
                    {m.home_score} - {m.away_score}
                  </div>
                  <div style={{ textAlign: 'left', fontWeight: 700, fontSize: '1.1rem' }}>
                    {m.away_team_name}
                  </div>
                  <div style={{ textAlign: 'right', fontSize: '0.78rem', color: 'var(--fc-text-dim)' }}>
                    <div>{dateStr}</div>
                    <div>{mins}m match</div>
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </div>

      <button
        className="fc-btn fc-btn-secondary"
        style={{ marginTop: 22 }}
        onClick={() => setScreen('mainMenu')}
      >
        ← BACK TO MENU
      </button>
    </div>
  );
}
