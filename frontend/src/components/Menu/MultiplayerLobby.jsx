import React, { useEffect, useState } from 'react';
import useGameStore from '../../stores/gameStore';
import TeamCrest from './TeamCrest';

export default function MultiplayerLobby() {
  const {
    teams,
    setScreen,
    setMatchMode,
    setOnlineRoomCode,
    selectHomeTeam,
    selectAwayTeam,
    setStartAsShootout,
    startMatch,
  } = useGameStore();

  const [hostTeamId, setHostTeamId] = useState(teams[0]?.id || 1);
  const [awayTeamId, setAwayTeamId] = useState(teams[1]?.id || 2);
  const [roomCode, setRoomCode] = useState('');
  const [createdRoom, setCreatedRoom] = useState(null);
  const [error, setError] = useState('');

  // Poll created room until guest joins
  useEffect(() => {
    if (!createdRoom?.code) return;
    const id = setInterval(async () => {
      try {
        const res = await fetch(`/api/rooms/${createdRoom.code}/`);
        if (!res.ok) return;
        const data = await res.json();
        if (data.guest_joined) {
          clearInterval(id);
          const hTeam = teams.find((t) => t.id === data.host_team) || data.host_team_detail || teams[0];
          const aTeam = teams.find((t) => t.id === data.away_team) || data.away_team_detail || teams[1];
          setStartAsShootout(false);
          setMatchMode('onlineHost');
          setOnlineRoomCode(data.code);
          selectHomeTeam(hTeam);
          selectAwayTeam(aTeam);
          startMatch();
        }
      } catch {
        // Ignore poll error
      }
    }, 1200);
    return () => clearInterval(id);
  }, [createdRoom, teams, setMatchMode, setOnlineRoomCode, selectHomeTeam, selectAwayTeam, setStartAsShootout, startMatch]);

  const handleLocal2P = () => {
    setStartAsShootout(false);
    setMatchMode('local2p');
    setOnlineRoomCode(null);
    setScreen('teamSelect');
  };

  const handleCreateRoom = async () => {
    setError('');
    try {
      const res = await fetch('/api/rooms/create_room/', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ host_team: hostTeamId, away_team: awayTeamId }),
      });
      if (!res.ok) throw new Error('Could not create room');
      const data = await res.json();
      setCreatedRoom(data);
    } catch (err) {
      setError(err.message);
    }
  };

  const handleJoinRoom = async (e) => {
    e.preventDefault();
    setError('');
    const code = roomCode.trim().toUpperCase();
    if (!code) return;
    try {
      const res = await fetch(`/api/rooms/${code}/join/`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ away_team: awayTeamId }),
      });
      if (!res.ok) throw new Error('Room not found');
      const data = await res.json();
      const hTeam = teams.find((t) => t.id === data.host_team) || data.host_team_detail || teams[0];
      const aTeam = teams.find((t) => t.id === data.away_team) || data.away_team_detail || teams[1];
      setStartAsShootout(false);
      setMatchMode('onlineGuest');
      setOnlineRoomCode(data.code);
      selectHomeTeam(hTeam);
      selectAwayTeam(aTeam);
      startMatch();
    } catch (err) {
      setError(err.message);
    }
  };

  const hostTeamObj = teams.find((t) => t.id === hostTeamId);
  const awayTeamObj = teams.find((t) => t.id === awayTeamId);

  return (
    <div style={{
      width: '100vw',
      height: '100vh',
      background: 'radial-gradient(circle at 50% 20%, rgba(0,229,255,0.08), #07080d 70%)',
      color: 'var(--fc-text)',
      fontFamily: 'var(--fc-font-ui)',
      display: 'flex',
      flexDirection: 'column',
      alignItems: 'center',
      padding: '32px 24px',
      overflowY: 'auto',
    }}>
      <span style={{ fontSize: '0.8rem', letterSpacing: 4, color: 'var(--fc-accent)', fontWeight: 700 }}>
        1V1 LOCAL &amp; ONLINE SYNC
      </span>
      <h1 className="fc-title" style={{
        fontSize: '2.7rem',
        background: 'var(--fc-gradient-gold)',
        WebkitBackgroundClip: 'text',
        WebkitTextFillColor: 'transparent',
      }}>
        MULTIPLAYER ARENA
      </h1>
      <hr className="fc-divider" />

      <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(300px, 1fr))', gap: 16, width: 'min(920px, 95vw)', marginTop: 16 }}>
        {/* ── Card 1: 2-Player Local Split Keyboard ── */}
        <div className="fc-card" style={{ display: 'flex', flexDirection: 'column', justifyContent: 'space-between', gap: 14 }}>
          <div>
            <div style={{ color: '#00e5ff', fontWeight: 700, letterSpacing: 2, fontSize: '0.85rem' }}>SAME SCREEN</div>
            <h2 className="fc-title" style={{ fontSize: '1.7rem', color: '#f0d078', marginTop: 4 }}>2-PLAYER LOCAL</h2>
            <p style={{ fontSize: '0.85rem', color: 'var(--fc-text-dim)', marginTop: 8, lineHeight: 1.5 }}>
              Play 1v1 on one keyboard (or P1 Gamepad + P2 Keyboard):
              <br /><strong>P1 (Home):</strong> W A S D • Shift Sprint • Space Shoot • E Pass • Q Switch
              <br /><strong>P2 (Away):</strong> Arrow Keys • Right Shift Sprint • Enter Shoot • L Pass • K Through • P Switch
            </p>
          </div>
          <button className="fc-btn fc-btn-primary" onClick={handleLocal2P}>
            PLAY 2P LOCAL ⚡
          </button>
        </div>

        {/* ── Card 2: Online 1v1 Room Host / Join ── */}
        <div className="fc-card" style={{ display: 'flex', flexDirection: 'column', gap: 12 }}>
          <div>
            <div style={{ color: '#d4a843', fontWeight: 700, letterSpacing: 2, fontSize: '0.85rem' }}>DJANGO ROOM SYNC</div>
            <h2 className="fc-title" style={{ fontSize: '1.7rem', color: '#f8fafc', marginTop: 4 }}>ONLINE 1V1 ROOM</h2>
          </div>

          <div style={{ display: 'flex', gap: 10, alignItems: 'center' }}>
            <TeamCrest team={hostTeamObj} size={30} />
            <select
              value={hostTeamId}
              onChange={(e) => setHostTeamId(Number(e.target.value))}
              style={{ flex: 1, background: '#0f1320', border: '1px solid rgba(255,255,255,0.16)', color: '#fff', padding: '7px 10px', borderRadius: 4 }}
            >
              {teams.map((t) => <option key={t.id} value={t.id}>Host: {t.name}</option>)}
            </select>
          </div>

          <div style={{ display: 'flex', gap: 10, alignItems: 'center' }}>
            <TeamCrest team={awayTeamObj} size={30} />
            <select
              value={awayTeamId}
              onChange={(e) => setAwayTeamId(Number(e.target.value))}
              style={{ flex: 1, background: '#0f1320', border: '1px solid rgba(255,255,255,0.16)', color: '#fff', padding: '7px 10px', borderRadius: 4 }}
            >
              {teams.map((t) => <option key={t.id} value={t.id}>Away: {t.name}</option>)}
            </select>
          </div>

          {createdRoom ? (
            <div style={{
              background: 'rgba(0,229,255,0.1)',
              border: '1px solid #00e5ff',
              borderRadius: 6,
              padding: 12,
              textAlign: 'center',
            }}>
              <div style={{ fontSize: '0.8rem', color: '#cbd5e1' }}>SHARE THIS ROOM CODE WITH GUEST:</div>
              <div style={{ fontFamily: 'var(--fc-font-display)', fontSize: '2.2rem', letterSpacing: 6, color: '#00e5ff' }}>
                {createdRoom.code}
              </div>
              <div style={{ fontSize: '0.78rem', color: '#f0d078' }}>Waiting for Guest to join...</div>
            </div>
          ) : (
            <button className="fc-btn fc-btn-accent" onClick={handleCreateRoom}>
              HOST ONLINE ROOM
            </button>
          )}

          <form onSubmit={handleJoinRoom} style={{ display: 'flex', gap: 8, marginTop: 4 }}>
            <input
              type="text"
              value={roomCode}
              onChange={(e) => setRoomCode(e.target.value.toUpperCase())}
              placeholder="Enter 6-char room code"
              maxLength={8}
              style={{
                flex: 1,
                background: 'rgba(255,255,255,0.06)',
                border: '1px solid rgba(255,255,255,0.16)',
                borderRadius: 4,
                padding: '8px 12px',
                color: '#fff',
                letterSpacing: 2,
                textTransform: 'uppercase',
              }}
            />
            <button type="submit" className="fc-btn fc-btn-secondary" style={{ padding: '8px 18px', fontSize: '0.88rem' }}>
              JOIN
            </button>
          </form>
          {error && <div style={{ color: '#ff2d55', fontSize: '0.82rem' }}>{error}</div>}
        </div>
      </div>

      <button className="fc-btn fc-btn-secondary" style={{ marginTop: 24 }} onClick={() => setScreen('mainMenu')}>
        ← BACK TO MENU
      </button>
    </div>
  );
}
