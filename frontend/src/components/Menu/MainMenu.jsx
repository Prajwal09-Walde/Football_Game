import React, { useState, useCallback } from 'react';
import useGameStore from '../../stores/gameStore';
import { DIFFICULTIES, CONTROL_SCHEMES } from '../../GameState';
import SettingsModal from './SettingsModal';
import './MainMenu.css';

const PARTICLE_COUNT = 12;

export default function MainMenu() {
  const { setScreen, teams, selectHomeTeam, selectAwayTeam, startMatch, setStartAsShootout, setMatchMode, setActiveTournamentFixture, difficulty, controlScheme } = useGameStore();
  const [settingsOpen, setSettingsOpen] = useState(false);

  /* Quick Match — pick two random different teams and go */
  const handleQuickMatch = useCallback(() => {
    if (!teams || teams.length < 2) return;
    const shuffled = [...teams].sort(() => Math.random() - 0.5);
    setMatchMode('solo');
    setActiveTournamentFixture(null);
    setStartAsShootout(false);
    selectHomeTeam(shuffled[0]);
    selectAwayTeam(shuffled[1]);
    startMatch();
  }, [teams, selectHomeTeam, selectAwayTeam, startMatch, setStartAsShootout, setMatchMode, setActiveTournamentFixture]);

  const handleQuickShootout = useCallback(() => {
    if (!teams || teams.length < 2) return;
    const shuffled = [...teams].sort(() => Math.random() - 0.5);
    setMatchMode('solo');
    setActiveTournamentFixture(null);
    setStartAsShootout(true);
    selectHomeTeam(shuffled[0]);
    selectAwayTeam(shuffled[1]);
    startMatch();
  }, [teams, selectHomeTeam, selectAwayTeam, startMatch, setStartAsShootout, setMatchMode, setActiveTournamentFixture]);

  const handleSettings = useCallback(() => {
    setSettingsOpen(true);
  }, []);

  return (
    <div className="main-menu">
      {/* ── Background layers ── */}
      <div className="main-menu__bg" />
      <div className="main-menu__stripes" />

      {/* ── Floating particles ── */}
      <div className="main-menu__particles">
        {Array.from({ length: PARTICLE_COUNT }, (_, i) => (
          <div className="particle" key={i} />
        ))}
      </div>

      {/* ── Side decorative lines ── */}
      <div className="main-menu__side-decor main-menu__side-decor--left" />
      <div className="main-menu__side-decor main-menu__side-decor--right" />

      {/* ── Corner accents ── */}
      <div className="main-menu__corner main-menu__corner--tl" />
      <div className="main-menu__corner main-menu__corner--tr" />
      <div className="main-menu__corner main-menu__corner--bl" />
      <div className="main-menu__corner main-menu__corner--br" />

      {/* ── Main content ── */}
      <div className="main-menu__content">
        <span className="main-menu__year">— 2 0 2 7 —</span>
        <span className="main-menu__icon">⚽</span>
        <h1 className="main-menu__title">FC ULTIMATE</h1>
        <p className="main-menu__subtitle">Football Club</p>

        <div className="main-menu__divider" />

        <div className="main-menu__buttons">
          <button
            className="main-menu__btn main-menu__btn--primary"
            onClick={() => {
              setMatchMode('solo');
              setActiveTournamentFixture(null);
              setStartAsShootout(false);
              setScreen('teamSelect');
            }}
          >
            ⚡ Kick Off
          </button>

          <button
            className="main-menu__btn main-menu__btn--secondary"
            onClick={handleQuickMatch}
          >
            🎲 Quick Match
          </button>

          <button
            className="main-menu__btn main-menu__btn--secondary"
            onClick={() => setScreen('tournament')}
          >
            🏆 Cup &amp; League
          </button>

          <button
            className="main-menu__btn main-menu__btn--secondary"
            onClick={() => setScreen('multiplayer')}
          >
            👥 2P / Online 1v1
          </button>

          <button
            className="main-menu__btn main-menu__btn--secondary"
            onClick={handleQuickShootout}
          >
            🥅 Penalty Shootout
          </button>

          <button
            className="main-menu__btn main-menu__btn--secondary"
            onClick={() => setScreen('matchHistory')}
          >
            📊 Match History
          </button>

          <button
            className="main-menu__btn main-menu__btn--secondary"
            onClick={handleSettings}
          >
            ⚙ Settings
          </button>
        </div>
      </div>

      {/* ── Footer ── */}
      <div className="main-menu__footer">
        <span>{DIFFICULTIES[difficulty]?.label || 'Semi-Pro'}</span> • <span>{CONTROL_SCHEMES[controlScheme]?.shortLabel || 'WASD'}</span> • Voice AI Ready • Built with <span>React</span> • <span>Three.js</span> • <span>Django</span>
      </div>

      <SettingsModal isOpen={settingsOpen} onClose={() => setSettingsOpen(false)} />
    </div>
  );
}

