/* ============================================================
   FC Ultimate — Zustand Store
   ============================================================
   UI-level state that React components subscribe to.
   Updated infrequently (goals, screen changes, etc.)
   ============================================================ */

import { create } from 'zustand';
import { DEFAULT_TEAMS, CONTROL_SCHEMES, DIFFICULTIES, gameState } from '../GameState';

const SCHEME_ORDER = Object.keys(CONTROL_SCHEMES);

const useGameStore = create((set, get) => ({
  // ── Screen / Navigation ──────────────────────────────────
  screen: 'mainMenu',  // mainMenu | teamSelect | playing | matchResult
  setScreen: (screen) => set({ screen }),

  // ── Team Selection ───────────────────────────────────────
  teams: DEFAULT_TEAMS,
  selectedHomeTeam: null,
  selectedAwayTeam: null,
  setTeams: (teams) => set({ teams }),
  selectHomeTeam: (team) => set({ selectedHomeTeam: team }),
  selectAwayTeam: (team) => set({ selectedAwayTeam: team }),

  // ── Match State (mirrored from GameState for UI) ─────────
  homeScore: 0,
  awayScore: 0,
  matchTime: 0,
  currentHalf: 1,
  matchPhase: 'idle',
  isPaused: false,

  updateMatchUI: (data) => set(data),

  // ── Controls, Difficulty & Voice Settings ────────────────
  difficulty: 'semiPro',
  controlScheme: 'standard',
  voiceEnabled: true,
  soundEnabled: true,
  commentaryEnabled: true,
  settingsOpen: false,
  lastMatchStats: null,
  startAsShootout: false,
  matchMode: 'solo', // 'solo' | 'local2p' | 'onlineHost' | 'onlineGuest'
  onlineRoomCode: null,
  activeTournamentFixture: null, // { tournamentId, fixtureId }

  setMatchMode: (matchMode) => {
    gameState.matchMode = matchMode;
    if (matchMode === 'local2p') {
      gameState.controlScheme = 'local2p';
      set({ matchMode, controlScheme: 'local2p' });
    } else {
      set({ matchMode });
    }
  },
  setOnlineRoomCode: (onlineRoomCode) => {
    gameState.onlineRoomCode = onlineRoomCode;
    set({ onlineRoomCode });
  },
  setActiveTournamentFixture: (activeTournamentFixture) => set({ activeTournamentFixture }),

  setDifficulty: (difficulty) => {
    if (!DIFFICULTIES[difficulty]) return;
    gameState.difficulty = difficulty;
    set({ difficulty });
  },

  setControlScheme: (controlScheme) => {
    if (!CONTROL_SCHEMES[controlScheme]) return;
    gameState.controlScheme = controlScheme;
    Object.keys(gameState.input).forEach((k) => { gameState.input[k] = false; });
    set({ controlScheme });
  },

  cycleControlScheme: () => {
    const current = get().controlScheme;
    const nextIdx = (SCHEME_ORDER.indexOf(current) + 1) % SCHEME_ORDER.length;
    const next = SCHEME_ORDER[nextIdx];
    gameState.controlScheme = next;
    Object.keys(gameState.input).forEach((k) => { gameState.input[k] = false; });
    set({ controlScheme: next });
    return next;
  },

  setVoiceEnabled: (voiceEnabled) => set({ voiceEnabled }),
  setSoundEnabled: (soundEnabled) => {
    gameState.soundEnabled = soundEnabled;
    set({ soundEnabled });
  },
  setCommentaryEnabled: (commentaryEnabled) => {
    gameState.commentaryEnabled = commentaryEnabled;
    set({ commentaryEnabled });
  },
  setSettingsOpen: (settingsOpen) => set({ settingsOpen }),
  setStartAsShootout: (startAsShootout) => set({ startAsShootout }),
  updateTeamFormation: (side, formation) => {
    const key = side === 'home' ? 'selectedHomeTeam' : 'selectedAwayTeam';
    const team = get()[key];
    if (!team) return;
    set({ [key]: { ...team, formation } });
  },

  // ── Start Match ──────────────────────────────────────────
  startMatch: () => {
    const { selectedHomeTeam, selectedAwayTeam } = get();
    if (!selectedHomeTeam || !selectedAwayTeam) return;
    set({
      screen: 'playing',
      homeScore: 0,
      awayScore: 0,
      matchTime: 0,
      currentHalf: 1,
      matchPhase: 'kickoff',
      isPaused: false,
    });
  },

  // ── End Match ────────────────────────────────────────────
  endMatch: (homeScore, awayScore, stats = null) => {
    set({
      screen: 'matchResult',
      homeScore,
      awayScore,
      matchPhase: 'fulltime',
      lastMatchStats: stats,
    });
  },

  // ── Reset ────────────────────────────────────────────────
  resetToMenu: () => set({
    screen: 'mainMenu',
    selectedHomeTeam: null,
    selectedAwayTeam: null,
    homeScore: 0,
    awayScore: 0,
    matchTime: 0,
    currentHalf: 1,
    matchPhase: 'idle',
    isPaused: false,
  }),

  // ── Backend API ──────────────────────────────────────────
  fetchTeams: async () => {
    try {
      const res = await fetch('/api/teams/');
      if (res.ok) {
        const data = await res.json();
        const rawTeams = Array.isArray(data) ? data : (data.results || []);
        if (rawTeams.length > 0) {
          const normalized = rawTeams.map((t) => ({
            ...t,
            shortName: t.shortName || t.short_name,
            secondaryColor: t.secondaryColor || t.secondary_color,
          }));
          set({ teams: normalized });
        }
      }
    } catch {
      // Fallback to DEFAULT_TEAMS already set
    }
  },
}));

export default useGameStore;
