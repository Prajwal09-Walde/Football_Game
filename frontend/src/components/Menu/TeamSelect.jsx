import React, { useState } from 'react';
import useGameStore from '../../stores/gameStore';
import { DIFFICULTIES, CONTROL_SCHEMES } from '../../GameState';
import SettingsModal from './SettingsModal';
import TeamCrest from './TeamCrest';
import './TeamSelect.css';

/* ── Helpers ── */
function starsFromRating(rating) {
  const count = Math.round(Math.min(Math.max(rating, 0), 100) / 20);
  return { filled: count, empty: 5 - count };
}

function topPlayers(team, n = 3) {
  if (!team?.players?.length) return [];
  return [...team.players]
    .sort((a, b) => (b.overall ?? b.rating ?? 0) - (a.overall ?? a.rating ?? 0))
    .slice(0, n);
}

/* ── Team Card ── */
function TeamCard({ team, isSelected, isDisabled, onSelect }) {
  const { filled, empty } = starsFromRating(team.rating);

  return (
    <div
      className={`team-card${isSelected ? ' team-card--selected' : ''}${isDisabled ? ' team-card--disabled' : ''}`}
      style={{ '--team-color': team.color || '#888' }}
      onClick={() => !isDisabled && onSelect(team)}
      role="button"
      tabIndex={isDisabled ? -1 : 0}
      aria-label={`Select ${team.name}`}
      onKeyDown={(e) => e.key === 'Enter' && !isDisabled && onSelect(team)}
    >
      <div className="team-card__top">
        <TeamCrest team={team} size={34} />
        <div className="team-card__info">
          <div className="team-card__name">{team.name}</div>
          <span className="team-card__formation">{team.formation || '4-4-2'}</span>
        </div>
        <div className="team-card__rating">{team.rating}</div>
      </div>
      <div className="team-card__stars">
        {'★'.repeat(filled).split('').map((s, i) => <span key={`f${i}`}>{s}</span>)}
        {'★'.repeat(empty).split('').map((s, i) => <span key={`e${i}`} className="star--empty">{s}</span>)}
      </div>
    </div>
  );
}

/* ── Team Preview ── */
function TeamPreview({ team, side, onFormationChange }) {
  if (!team) return null;
  const top = topPlayers(team);

  return (
    <div className="team-preview">
      <div className="team-preview__name">{team.name}</div>
      <div className="team-preview__meta" style={{ flexWrap: 'wrap', gap: 8 }}>
        {['4-3-3', '4-4-2', '3-5-2'].map((fmt) => (
          <button
            key={fmt}
            onClick={() => onFormationChange(side, fmt)}
            style={{
              background: (team.formation || '4-3-3') === fmt ? 'rgba(212,168,67,0.22)' : 'rgba(255,255,255,0.06)',
              border: `1px solid ${(team.formation || '4-3-3') === fmt ? '#d4a843' : 'rgba(255,255,255,0.14)'}`,
              color: (team.formation || '4-3-3') === fmt ? '#f0d078' : '#cbd5e1',
              borderRadius: 4,
              padding: '2px 8px',
              fontSize: '0.72rem',
              fontWeight: 700,
              cursor: 'pointer',
            }}
          >
            {fmt}
          </button>
        ))}
        <span>OVR {team.rating}</span>
      </div>
      {top.length > 0 && (
        <div className="team-preview__players">
          {top.map((p, i) => (
            <div className="team-preview__player" key={i}>
              <span className="team-preview__player-name">{p.name}</span>
              <span className="team-preview__player-detail">
                <span style={{ fontSize: '0.68rem', color: '#94a3b8' }}>
                  PAC {p.pace} • SHO {p.shooting} • PAS {p.passing}
                </span>
                <span className="team-preview__player-pos">{p.position}</span>
                <span className="team-preview__player-ovr">{p.overall ?? p.rating}</span>
              </span>
            </div>
          ))}
        </div>
      )}
    </div>
  );
}

/* ── Main Component ── */
export default function TeamSelect() {
  const {
    teams,
    selectedHomeTeam,
    selectedAwayTeam,
    selectHomeTeam,
    selectAwayTeam,
    startMatch,
    setScreen,
    difficulty,
    controlScheme,
    updateTeamFormation,
  } = useGameStore();
  const [settingsOpen, setSettingsOpen] = useState(false);

  const canStart = selectedHomeTeam && selectedAwayTeam;

  const handleHomeSelect = (team) => {
    selectHomeTeam(selectedHomeTeam?.id === team.id ? null : team);
  };
  const handleAwaySelect = (team) => {
    selectAwayTeam(selectedAwayTeam?.id === team.id ? null : team);
  };

  return (
    <div className="team-select">
      <div className="team-select__bg" />

      {/* ── Header ── */}
      <div className="team-select__header">
        <h1 className="team-select__title">Select Teams</h1>
        <div className="team-select__divider" />
      </div>

      {/* ── Body ── */}
      <div className="team-select__body">
        {/* Home panel */}
        <div className="team-select__panel">
          <div className="team-select__panel-header team-select__panel-header--home">
            🏠 Home Team
          </div>
          <div className="team-select__grid">
            {teams.map((team) => (
              <TeamCard
                key={team.id}
                team={team}
                isSelected={selectedHomeTeam?.id === team.id}
                isDisabled={selectedAwayTeam?.id === team.id}
                onSelect={handleHomeSelect}
              />
            ))}
          </div>
          <TeamPreview team={selectedHomeTeam} side="home" onFormationChange={updateTeamFormation} />
        </div>

        {/* VS divider */}
        <div className="team-select__vs">
          <div className="team-select__vs-line" />
          <span className="team-select__vs-text">VS</span>
        </div>

        {/* Away panel */}
        <div className="team-select__panel">
          <div className="team-select__panel-header team-select__panel-header--away">
            ✈ Away Team
          </div>
          <div className="team-select__grid">
            {teams.map((team) => (
              <TeamCard
                key={team.id}
                team={team}
                isSelected={selectedAwayTeam?.id === team.id}
                isDisabled={selectedHomeTeam?.id === team.id}
                onSelect={handleAwaySelect}
              />
            ))}
          </div>
          <TeamPreview team={selectedAwayTeam} side="away" onFormationChange={updateTeamFormation} />
        </div>
      </div>

      {/* ── Bottom bar ── */}
      <div className="team-select__bottom">
        <button
          className="team-select__btn team-select__btn--back"
          onClick={() => setScreen('mainMenu')}
        >
          ← Back
        </button>

        <div className="team-select__summary">
          <span className={`team-select__summary-team ${!selectedHomeTeam ? 'team-select__summary-team--empty' : ''}`}>
            {selectedHomeTeam?.shortName || selectedHomeTeam?.name || '???'}
          </span>
          <span className="team-select__summary-vs">VS</span>
          <span className={`team-select__summary-team ${!selectedAwayTeam ? 'team-select__summary-team--empty' : ''}`}>
            {selectedAwayTeam?.shortName || selectedAwayTeam?.name || '???'}
          </span>
        </div>

        <button
          className="team-select__btn team-select__btn--back"
          onClick={() => setSettingsOpen(true)}
        >
          ⚙ {DIFFICULTIES[difficulty]?.label} • {CONTROL_SCHEMES[controlScheme]?.shortLabel}
        </button>

        <button
          className="team-select__btn team-select__btn--start"
          disabled={!canStart}
          onClick={() => canStart && startMatch()}
        >
          Start Match ⚡
        </button>
      </div>

      <SettingsModal isOpen={settingsOpen} onClose={() => setSettingsOpen(false)} />
    </div>
  );
}

