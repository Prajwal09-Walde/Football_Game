import React from 'react';
import useGameStore from '../../stores/gameStore';
import { DIFFICULTIES, CONTROL_SCHEMES } from '../../GameState';
import './SettingsModal.css';

export default function SettingsModal({ isOpen, onClose }) {
  const {
    difficulty,
    controlScheme,
    voiceEnabled,
    soundEnabled,
    commentaryEnabled,
    setDifficulty,
    setControlScheme,
    setVoiceEnabled,
    setSoundEnabled,
    setCommentaryEnabled,
  } = useGameStore();

  if (!isOpen) return null;

  const activeDiff = DIFFICULTIES[difficulty] || DIFFICULTIES.semiPro;

  return (
    <div className="fc-settings-backdrop" onClick={onClose}>
      <div className="fc-settings-modal" onClick={(e) => e.stopPropagation()}>
        <div className="fc-settings-header">
          <div>
            <span className="fc-settings-eyebrow">MATCH & AI CONFIGURATION</span>
            <h2 className="fc-settings-title">GAME SETTINGS</h2>
          </div>
          <button className="fc-settings-close" onClick={onClose} aria-label="Close settings">
            ✕
          </button>
        </div>

        {/* ── 1. Difficulty Level ── */}
        <section className="fc-settings-section">
          <div className="fc-settings-section-title">AI DIFFICULTY LEVEL</div>
          <div className="fc-diff-grid">
            {Object.values(DIFFICULTIES).map((d) => (
              <button
                key={d.id}
                className={`fc-diff-card ${difficulty === d.id ? 'active' : ''}`}
                onClick={() => setDifficulty(d.id)}
              >
                <div className="fc-diff-card__name">{d.label}</div>
                <div className="fc-diff-card__desc">{d.description}</div>
              </button>
            ))}
          </div>

          <div className="fc-diff-bars">
            <div className="fc-diff-bar">
              <span>AI Pace</span>
              <div className="fc-bar-track">
                <div className="fc-bar-fill" style={{ width: `${Math.min(100, activeDiff.aiSpeedMult * 82)}%` }} />
              </div>
            </div>
            <div className="fc-diff-bar">
              <span>Pass IQ</span>
              <div className="fc-bar-track">
                <div className="fc-bar-fill" style={{ width: `${Math.min(100, activeDiff.aiPassIq * 100)}%` }} />
              </div>
            </div>
            <div className="fc-diff-bar">
              <span>GK Reflex</span>
              <div className="fc-bar-track">
                <div className="fc-bar-fill" style={{ width: `${Math.min(100, activeDiff.gkReflex * 82)}%` }} />
              </div>
            </div>
            <div className="fc-diff-bar">
              <span>Pressing</span>
              <div className="fc-bar-track">
                <div className="fc-bar-fill" style={{ width: `${Math.min(100, (activeDiff.pressDistance / 16) * 100)}%` }} />
              </div>
            </div>
          </div>
        </section>

        {/* ── 2. Control Scheme Switcher ── */}
        <section className="fc-settings-section">
          <div className="fc-settings-section-title">
            CONTROL SCHEME <span className="fc-hotkey-hint">(Press C in-game to switch anytime)</span>
          </div>
          <div className="fc-scheme-list">
            {Object.values(CONTROL_SCHEMES).map((scheme) => (
              <button
                key={scheme.id}
                className={`fc-scheme-card ${controlScheme === scheme.id ? 'active' : ''}`}
                onClick={() => setControlScheme(scheme.id)}
              >
                <div className="fc-scheme-card__top">
                  <span className="fc-scheme-card__name">{scheme.label}</span>
                  <span className="fc-scheme-card__badge">{scheme.shortLabel}</span>
                </div>
                <div className="fc-scheme-card__desc">{scheme.description}</div>
              </button>
            ))}
          </div>
        </section>

        {/* ── 3. Voice AI Commander ── */}
        <section className="fc-settings-section">
          <div className="fc-voice-toggle-row">
            <div>
              <div className="fc-settings-section-title" style={{ marginBottom: 4 }}>
                VOICE AI COMMANDER <span className="fc-hotkey-hint">(Press V in-game)</span>
              </div>
              <div className="fc-voice-sub">
                Speak natural commands like &ldquo;Pass to Vinícius&rdquo;, &ldquo;Hold the ball&rdquo;,
                &ldquo;Sprint left&rdquo;, &ldquo;Shoot bottom right&rdquo;, or &ldquo;AI take over&rdquo;.
              </div>
            </div>
            <button
              className={`fc-toggle-pill ${voiceEnabled ? 'on' : 'off'}`}
              onClick={() => setVoiceEnabled(!voiceEnabled)}
            >
              {voiceEnabled ? 'ENABLED' : 'DISABLED'}
            </button>
          </div>

          <div className="fc-voice-toggle-row" style={{ marginTop: 10 }}>
            <div>
              <div className="fc-settings-section-title" style={{ marginBottom: 4 }}>
                STADIUM SFX &amp; REFEREE WHISTLE
              </div>
              <div className="fc-voice-sub">
                Web Audio match kicks, passes, goalpost clangs, whistles, and crowd roars.
              </div>
            </div>
            <button
              className={`fc-toggle-pill ${soundEnabled ? 'on' : 'off'}`}
              onClick={() => setSoundEnabled(!soundEnabled)}
            >
              {soundEnabled ? 'ON' : 'MUTED'}
            </button>
          </div>

          <div className="fc-voice-toggle-row" style={{ marginTop: 10 }}>
            <div>
              <div className="fc-settings-section-title" style={{ marginBottom: 4 }}>
                AI BROADCAST COMMENTARY
              </div>
              <div className="fc-voice-sub">
                Live spoken callouts for goals, offsides, and penalty shootouts.
              </div>
            </div>
            <button
              className={`fc-toggle-pill ${commentaryEnabled ? 'on' : 'off'}`}
              onClick={() => setCommentaryEnabled(!commentaryEnabled)}
            >
              {commentaryEnabled ? 'ON' : 'OFF'}
            </button>
          </div>
        </section>

        <div className="fc-settings-footer">
          <button className="fc-btn fc-btn-primary" onClick={onClose}>
            SAVE &amp; CONTINUE
          </button>
        </div>
      </div>
    </div>
  );
}

