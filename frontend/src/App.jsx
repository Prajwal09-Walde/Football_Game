/* FC Ultimate — App Component (Code-Split 3D Engine) */
import React, { Suspense, lazy, useEffect } from 'react';
import useGameStore from './stores/gameStore';
import MainMenu from './components/Menu/MainMenu';
import TeamSelect from './components/Menu/TeamSelect';
import MatchResult from './components/Menu/MatchResult';
import MatchHistory from './components/Menu/MatchHistory';
import Tournament from './components/Menu/Tournament';
import MultiplayerLobby from './components/Menu/MultiplayerLobby';
import './App.css';

const GameCanvas = lazy(() => import('./components/Game/GameCanvas'));

export default function App() {
  const screen = useGameStore((s) => s.screen);
  const fetchTeams = useGameStore((s) => s.fetchTeams);

  useEffect(() => {
    fetchTeams();
  }, [fetchTeams]);

  return (
    <div className="app">
      {screen === 'mainMenu' && <MainMenu />}
      {screen === 'teamSelect' && <TeamSelect />}
      {screen === 'matchHistory' && <MatchHistory />}
      {screen === 'tournament' && <Tournament />}
      {screen === 'multiplayer' && <MultiplayerLobby />}
      {screen === 'playing' && (
        <Suspense
          fallback={
            <div style={{
              width: '100vw',
              height: '100vh',
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'center',
              background: '#070b14',
              color: '#f0d078',
              fontFamily: 'var(--fc-font-display)',
              fontSize: '2rem',
              letterSpacing: 4,
            }}>
              LOADING STADIUM &amp; 3D PITCH...
            </div>
          }
        >
          <GameCanvas />
        </Suspense>
      )}
      {screen === 'matchResult' && <MatchResult />}
    </div>
  );
}
