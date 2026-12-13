import React, { useEffect, useMemo, useState } from 'react';
import useGameStore from '../../stores/gameStore';
import TeamCrest from './TeamCrest';

export default function Tournament() {
  const {
    teams,
    setScreen,
    selectHomeTeam,
    selectAwayTeam,
    setMatchMode,
    setStartAsShootout,
    setActiveTournamentFixture,
    startMatch,
  } = useGameStore();

  const [tournaments, setTournaments] = useState([]);
  const [activeTourney, setActiveTourney] = useState(null);
  const [mode, setMode] = useState('cup');
  const [chosenTeamId, setChosenTeamId] = useState(teams[0]?.id || 1);
  const [loading, setLoading] = useState(true);

  const loadTournaments = () => {
    setLoading(true);
    fetch('/api/tournaments/')
      .then((r) => r.json())
      .then((data) => {
        const list = Array.isArray(data) ? data : (data.results || []);
        setTournaments(list);
        if (list.length > 0 && !activeTourney) {
          setActiveTourney(list[0]);
        } else if (activeTourney) {
          const updated = list.find((t) => t.id === activeTourney.id);
          if (updated) setActiveTourney(updated);
        }
      })
      .catch(() => {})
      .finally(() => setLoading(false));
  };

  useEffect(() => {
    loadTournaments();
  }, []);

  const handleCreate = async () => {
    try {
      const res = await fetch('/api/tournaments/start/', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ mode, user_team: chosenTeamId }),
      });
      if (res.ok) {
        const created = await res.json();
        setActiveTourney(created);
        setTournaments((prev) => [created, ...prev]);
      }
    } catch {
      // Ignore network error
    }
  };

  const nextUserFixture = useMemo(() => {
    if (!activeTourney?.fixtures) return null;
    return activeTourney.fixtures.find(
      (f) =>
        !f.is_played &&
        (f.home_team === activeTourney.user_team || f.away_team === activeTourney.user_team)
    ) || null;
  }, [activeTourney]);

  const leagueStandings = useMemo(() => {
    if (!activeTourney || activeTourney.mode !== 'league') return [];
    const map = {};
    const ensure = (id, detail) => {
      if (!id || !detail) return null;
      if (!map[id]) {
        map[id] = { id, team: detail, p: 0, w: 0, d: 0, l: 0, gf: 0, ga: 0, pts: 0 };
      }
      return map[id];
    };
    for (const f of activeTourney.fixtures || []) {
      const h = ensure(f.home_team, f.home_team_detail);
      const a = ensure(f.away_team, f.away_team_detail);
      if (!f.is_played || !h || !a) continue;
      h.p++; a.p++;
      h.gf += f.home_score; h.ga += f.away_score;
      a.gf += f.away_score; a.ga += f.home_score;
      if (f.home_score > f.away_score) { h.w++; h.pts += 3; a.l++; }
      else if (f.away_score > f.home_score) { a.w++; a.pts += 3; h.l++; }
      else { h.d++; a.d++; h.pts += 1; a.pts += 1; }
    }
    return Object.values(map).sort((x, y) => y.pts - x.pts || (y.gf - y.ga) - (x.gf - x.ga) || y.gf - x.gf);
  }, [activeTourney]);

  const handlePlayFixture = (fixture) => {
    const home = teams.find((t) => t.id === fixture.home_team) || teams[0];
    const away = teams.find((t) => t.id === fixture.away_team) || teams[1];
    setMatchMode('solo');
    setStartAsShootout(false);
    setActiveTournamentFixture({ tournamentId: activeTourney.id, fixtureId: fixture.id });
    selectHomeTeam(home);
    selectAwayTeam(away);
    startMatch();
  };

  return (
    <div style={{
      width: '100vw',
      height: '100vh',
      background: 'radial-gradient(circle at 50% 15%, rgba(212,168,67,0.09), #07080d 72%)',
      color: 'var(--fc-text)',
      fontFamily: 'var(--fc-font-ui)',
      display: 'flex',
      flexDirection: 'column',
      alignItems: 'center',
      padding: '28px 24px',
      overflowY: 'auto',
    }}>
      <span style={{ fontSize: '0.8rem', letterSpacing: 4, color: 'var(--fc-accent)', fontWeight: 700 }}>
        CAREER &amp; COMPETITIONS
      </span>
      <h1 className="fc-title" style={{
        fontSize: '2.7rem',
        background: 'var(--fc-gradient-gold)',
        WebkitBackgroundClip: 'text',
        WebkitTextFillColor: 'transparent',
      }}>
        CUP &amp; LEAGUE TOURNAMENTS
      </h1>
      <hr className="fc-divider" />

      {/* ── Create New Competition ── */}
      <div className="fc-card" style={{
        width: 'min(960px, 96vw)',
        display: 'flex',
        flexWrap: 'wrap',
        alignItems: 'center',
        justifyContent: 'space-between',
        gap: 12,
        marginTop: 10,
      }}>
        <div style={{ display: 'flex', gap: 8, alignItems: 'center', flexWrap: 'wrap' }}>
          <button
            className={`fc-btn ${mode === 'cup' ? 'fc-btn-primary' : 'fc-btn-secondary'}`}
            style={{ padding: '8px 16px', fontSize: '0.85rem' }}
            onClick={() => setMode('cup')}
          >
            🏆 Champions Cup (8 Teams)
          </button>
          <button
            className={`fc-btn ${mode === 'league' ? 'fc-btn-primary' : 'fc-btn-secondary'}`}
            style={{ padding: '8px 16px', fontSize: '0.85rem' }}
            onClick={() => setMode('league')}
          >
            📋 Premier Mini-League (6 Teams)
          </button>
        </div>

        <div style={{ display: 'flex', gap: 10, alignItems: 'center', flexWrap: 'wrap' }}>
          <select
            value={chosenTeamId}
            onChange={(e) => setChosenTeamId(Number(e.target.value))}
            style={{
              background: '#0f1320',
              border: '1px solid rgba(212,168,67,0.4)',
              color: '#f8fafc',
              padding: '8px 12px',
              borderRadius: 5,
              fontFamily: 'var(--fc-font-ui)',
              fontWeight: 600,
            }}
          >
            {teams.map((t) => (
              <option key={t.id} value={t.id}>{t.name} ({t.rating})</option>
            ))}
          </select>
          <button className="fc-btn fc-btn-accent" style={{ padding: '9px 18px', fontSize: '0.85rem' }} onClick={handleCreate}>
            + START NEW
          </button>
        </div>
      </div>

      {/* ── Active Tournament Tabs & View ── */}
      {tournaments.length > 1 && (
        <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap', marginTop: 12, width: 'min(960px, 96vw)' }}>
          {tournaments.slice(0, 5).map((t) => (
            <button
              key={t.id}
              onClick={() => setActiveTourney(t)}
              style={{
                background: activeTourney?.id === t.id ? 'rgba(0,229,255,0.16)' : 'rgba(255,255,255,0.04)',
                border: `1px solid ${activeTourney?.id === t.id ? '#00e5ff' : 'rgba(255,255,255,0.1)'}`,
                color: activeTourney?.id === t.id ? '#00e5ff' : '#cbd5e1',
                borderRadius: 5,
                padding: '5px 12px',
                fontSize: '0.8rem',
                fontWeight: 700,
                cursor: 'pointer',
              }}
            >
              {t.mode === 'cup' ? '🏆' : '📋'} #{t.id} {t.user_team_detail?.short_name} ({t.is_finished ? 'DONE' : `R${t.current_round}`})
            </button>
          ))}
        </div>
      )}

      {loading ? (
        <div style={{ padding: 40, color: 'var(--fc-text-dim)' }}>Loading competitions...</div>
      ) : activeTourney ? (
        <div style={{ width: 'min(960px, 96vw)', marginTop: 14 }}>
          {/* Next Match Banner */}
          {activeTourney.is_finished ? (
            <div className="fc-card" style={{ textAlign: 'center', borderColor: '#d4a843', marginBottom: 14 }}>
              <div style={{ fontSize: '1.5rem', color: '#f0d078', fontWeight: 700 }}>
                🏆 TOURNAMENT COMPLETE!
                {activeTourney.champion_detail && ` CHAMPION: ${activeTourney.champion_detail.name.toUpperCase()}`}
              </div>
            </div>
          ) : nextUserFixture ? (
            <div className="fc-card" style={{
              display: 'flex',
              justifyContent: 'space-between',
              alignItems: 'center',
              flexWrap: 'wrap',
              gap: 12,
              borderColor: '#00e5ff',
              marginBottom: 14,
            }}>
              <div style={{ display: 'flex', alignItems: 'center', gap: 12 }}>
                <TeamCrest team={nextUserFixture.home_team_detail} size={36} />
                <span style={{ fontWeight: 700, fontSize: '1.1rem' }}>
                  {nextUserFixture.home_team_detail?.name} vs {nextUserFixture.away_team_detail?.name}
                </span>
                <TeamCrest team={nextUserFixture.away_team_detail} size={36} />
              </div>
              <button className="fc-btn fc-btn-primary" style={{ padding: '10px 22px', fontSize: '0.9rem' }} onClick={() => handlePlayFixture(nextUserFixture)}>
                PLAY ROUND {nextUserFixture.round_number} ⚡
              </button>
            </div>
          ) : (
            <div className="fc-card" style={{ textAlign: 'center', marginBottom: 14, color: '#ff2d55' }}>
              Your club was eliminated from this Cup! Start a new tournament above.
            </div>
          )}

          {/* Cup Bracket */}
          {activeTourney.mode === 'cup' && (
            <div className="fc-cup-grid">
              {[1, 2, 3].map((rnd) => {
                const title = rnd === 1 ? 'QUARTER-FINALS' : rnd === 2 ? 'SEMI-FINALS' : 'FINAL';
                const list = (activeTourney.fixtures || []).filter((f) => f.round_number === rnd);
                return (
                  <div key={rnd} className="fc-card" style={{ padding: 14 }}>
                    <div style={{ color: '#d4a843', fontWeight: 700, letterSpacing: 2, marginBottom: 10 }}>{title}</div>
                    <div style={{ display: 'flex', flexDirection: 'column', gap: 10 }}>
                      {list.map((f) => (
                        <div key={f.id} style={{
                          background: 'rgba(255,255,255,0.03)',
                          border: '1px solid rgba(255,255,255,0.08)',
                          borderRadius: 6,
                          padding: '8px 10px',
                          fontSize: '0.84rem',
                        }}>
                          <div style={{ display: 'flex', justifyContent: 'space-between' }}>
                            <span>{f.home_team_detail?.name || 'TBD'}</span>
                            <strong style={{ color: '#00e5ff' }}>{f.is_played ? f.home_score : '-'}</strong>
                          </div>
                          <div style={{ display: 'flex', justifyContent: 'space-between', marginTop: 4 }}>
                            <span>{f.away_team_detail?.name || 'TBD'}</span>
                            <strong style={{ color: '#f0d078' }}>{f.is_played ? f.away_score : '-'}</strong>
                          </div>
                        </div>
                      ))}
                    </div>
                  </div>
                );
              })}
            </div>
          )}

          {/* Mini-League Standings */}
          {activeTourney.mode === 'league' && (
            <div className="fc-card" style={{ padding: 16 }}>
              <div style={{ color: '#d4a843', fontWeight: 700, letterSpacing: 2, marginBottom: 10 }}>LEAGUE STANDINGS</div>
              <div className="fc-table-wrap">
              <table style={{ width: '100%', minWidth: 460, borderCollapse: 'collapse', fontSize: '0.88rem' }}>
                <thead>
                  <tr style={{ color: '#94a3b8', borderBottom: '1px solid rgba(255,255,255,0.1)', textAlign: 'center' }}>
                    <th style={{ textAlign: 'left', padding: 6 }}>CLUB</th>
                    <th>P</th><th>W</th><th>D</th><th>L</th><th>GD</th><th>PTS</th>
                  </tr>
                </thead>
                <tbody>
                  {leagueStandings.map((row, idx) => (
                    <tr key={row.id} style={{
                      borderBottom: '1px solid rgba(255,255,255,0.05)',
                      textAlign: 'center',
                      background: row.id === activeTourney.user_team ? 'rgba(0,229,255,0.08)' : 'transparent',
                    }}>
                      <td style={{ textAlign: 'left', padding: '7px 6px', display: 'flex', alignItems: 'center', gap: 8, fontWeight: 700 }}>
                        <span style={{ color: '#d4a843', width: 16 }}>{idx + 1}</span>
                        <TeamCrest team={row.team} size={24} />
                        {row.team.name}
                      </td>
                      <td>{row.p}</td>
                      <td>{row.w}</td>
                      <td>{row.d}</td>
                      <td>{row.l}</td>
                      <td>{row.gf - row.ga}</td>
                      <td style={{ fontWeight: 700, color: '#f0d078' }}>{row.pts}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
              </div>
            </div>
          )}
        </div>
      ) : (
        <div className="fc-card" style={{ marginTop: 18, padding: 36, color: 'var(--fc-text-dim)' }}>
          Click <strong>+ START NEW</strong> above to launch your Champions Cup or Mini-League!
        </div>
      )}

      <button className="fc-btn fc-btn-secondary" style={{ marginTop: 22 }} onClick={() => setScreen('mainMenu')}>
        ← BACK TO MENU
      </button>
    </div>
  );
}
