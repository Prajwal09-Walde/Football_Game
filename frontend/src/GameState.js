/* ============================================================
   FC Ultimate — Shared Mutable Game State
   ============================================================
   This module holds the real-time game state that is mutated
   every frame by the GameEngine. It is NOT React state — it is
   a plain JS object mutated directly for maximum performance.
   
   React components (Player, Ball, etc.) read from this in
   their useFrame() callbacks to sync their Three.js meshes.
   
   The Zustand store (gameStore.js) holds UI-level state
   (scores, screen, team info) and is updated less frequently.
   ============================================================ */

// ── Pitch & Game Constants ──────────────────────────────────
export const PITCH = {
  LENGTH: 105,
  WIDTH: 68,
  HALF_LENGTH: 52.5,
  HALF_WIDTH: 34,
  GOAL_WIDTH: 7.32,
  GOAL_HEIGHT: 2.44,
  GOAL_DEPTH: 2.5,
  PENALTY_AREA_LENGTH: 16.5,
  PENALTY_AREA_WIDTH: 40.32,
  GOAL_AREA_LENGTH: 5.5,
  GOAL_AREA_WIDTH: 18.32,
  CENTER_CIRCLE_RADIUS: 9.15,
  PENALTY_SPOT: 11,
  CORNER_ARC_RADIUS: 1,
};

export const GAMEPLAY = {
  PLAYER_SPEED: 14,
  SPRINT_MULTIPLIER: 1.55,
  DRIBBLE_PENALTY: 0.82,
  BALL_MAX_SPEED: 45,
  SHOT_POWER: 38,
  PASS_SPEED: 22,
  THROUGH_BALL_SPEED: 26,
  BALL_FRICTION: 0.985,
  BALL_GROUND_FRICTION: 0.975,
  TACKLE_RANGE: 2.7,
  TACKLE_LUNGE_SPEED: 20,
  TACKLE_COOLDOWN: 0.65,
  DRIBBLE_DISTANCE: 1.2,
  PASS_ACCURACY: 0.92,
  SHOT_ACCURACY: 0.85,
  GK_SPEED: 10,
  GK_DIVE_SPEED: 18,
  GK_RANGE: 3.5,
  PLAYER_RADIUS: 0.5,
  BALL_RADIUS: 0.3,
  HALF_DURATION: 180,       // 3 minutes per half
  KICKOFF_DELAY: 2,
  GOAL_CELEBRATION_TIME: 3,
};

// ── Difficulty Presets ──────────────────────────────────────
export const DIFFICULTIES = {
  amateur: {
    id: 'amateur',
    label: 'Amateur',
    description: 'Relaxed AI pace, forgiving defense and goalkeeper reflexes.',
    aiSpeedMult: 0.72,
    aiPassIq: 0.55,
    aiShootFreq: 0.5,
    aiShotAccuracy: 0.65,
    aiTackleRate: 0.4,
    gkReflex: 0.68,
    pressDistance: 5,
  },
  semiPro: {
    id: 'semiPro',
    label: 'Semi-Pro',
    description: 'Balanced match tempo with smart midfield buildup.',
    aiSpeedMult: 0.88,
    aiPassIq: 0.76,
    aiShootFreq: 0.8,
    aiShotAccuracy: 0.8,
    aiTackleRate: 0.68,
    gkReflex: 0.85,
    pressDistance: 8,
  },
  worldClass: {
    id: 'worldClass',
    label: 'World Class',
    description: 'High pressing, incisive through balls, and clinical finishing.',
    aiSpeedMult: 1.03,
    aiPassIq: 0.92,
    aiShootFreq: 1.05,
    aiShotAccuracy: 0.93,
    aiTackleRate: 0.88,
    gkReflex: 1.02,
    pressDistance: 12,
  },
  legendary: {
    id: 'legendary',
    label: 'Legendary',
    description: 'Relentless Unreal-style tactical AI with elite reflexes.',
    aiSpeedMult: 1.15,
    aiPassIq: 1.0,
    aiShootFreq: 1.3,
    aiShotAccuracy: 1.0,
    aiTackleRate: 1.0,
    gkReflex: 1.18,
    pressDistance: 16,
  },
};

// ── Control Schemes ─────────────────────────────────────────
export const CONTROL_SCHEMES = {
  standard: {
    id: 'standard',
    label: 'Standard (WASD)',
    shortLabel: 'WASD',
    description: 'WASD/Arrows Move • Shift Sprint • Space Shoot/Tackle • E Pass • R Through • Q Switch',
  },
  classic: {
    id: 'classic',
    label: 'Classic FC (Arrows + A/S/D/W)',
    shortLabel: 'CLASSIC FC',
    description: 'Arrows Move • E Sprint • D Shoot/Tackle • S Pass • W Through • A Clear • Q Switch',
  },
  aiVoice: {
    id: 'aiVoice',
    label: 'AI Autopilot + Voice',
    shortLabel: 'AI + VOICE',
    description: 'AI drives your player & executes voice commands (WASD/Keys override anytime)',
  },
  local2p: {
    id: 'local2p',
    label: '2P Local (WASD vs Arrows)',
    shortLabel: '2P LOCAL',
    description: 'P1: WASD+Shift+Space/E/R/Q • P2: Arrows+Enter/L/K/P',
  },
};

// ── Formations ──────────────────────────────────────────────
// Positions are relative offsets from the team's half center
// x = forward/backward (positive = toward opponent goal)
// z = left/right
export const FORMATIONS = {
  '4-4-2': [
    { x: -48, z: 0, role: 'GK' },
    { x: -32, z: -22, role: 'LB' },
    { x: -34, z: -8, role: 'CB' },
    { x: -34, z: 8, role: 'CB' },
    { x: -32, z: 22, role: 'RB' },
    { x: -12, z: -24, role: 'LM' },
    { x: -14, z: -8, role: 'CM' },
    { x: -14, z: 8, role: 'CM' },
    { x: -12, z: 24, role: 'RM' },
    { x: 8, z: -10, role: 'ST' },
    { x: 8, z: 10, role: 'ST' },
  ],
  '4-3-3': [
    { x: -48, z: 0, role: 'GK' },
    { x: -32, z: -22, role: 'LB' },
    { x: -34, z: -8, role: 'CB' },
    { x: -34, z: 8, role: 'CB' },
    { x: -32, z: 22, role: 'RB' },
    { x: -15, z: -18, role: 'CM' },
    { x: -18, z: 0, role: 'CDM' },
    { x: -15, z: 18, role: 'CM' },
    { x: 6, z: -22, role: 'LW' },
    { x: 10, z: 0, role: 'ST' },
    { x: 6, z: 22, role: 'RW' },
  ],
  '3-5-2': [
    { x: -48, z: 0, role: 'GK' },
    { x: -34, z: -16, role: 'CB' },
    { x: -36, z: 0, role: 'CB' },
    { x: -34, z: 16, role: 'CB' },
    { x: -16, z: -28, role: 'LWB' },
    { x: -16, z: 28, role: 'RWB' },
    { x: -14, z: -10, role: 'CM' },
    { x: -18, z: 0, role: 'CDM' },
    { x: -14, z: 10, role: 'CM' },
    { x: 8, z: -8, role: 'ST' },
    { x: 8, z: 8, role: 'ST' },
  ],
};

// ── Team Data (fallback when backend is unavailable) ────────
export const DEFAULT_TEAMS = [
  {
    id: 1, name: 'Real Madrid', shortName: 'RMA', color: '#FFFFFF', secondaryColor: '#FFD700',
    formation: '4-3-3', rating: 92,
    players: [
      { name: 'Courtois', number: 1, position: 'GK', pace: 50, shooting: 20, passing: 40, defending: 30, physical: 70, overall: 89 },
      { name: 'Carvajal', number: 2, position: 'RB', pace: 76, shooting: 55, passing: 72, defending: 78, physical: 74, overall: 85 },
      { name: 'Militão', number: 3, position: 'CB', pace: 82, shooting: 45, passing: 58, defending: 84, physical: 85, overall: 86 },
      { name: 'Alaba', number: 4, position: 'CB', pace: 70, shooting: 55, passing: 78, defending: 82, physical: 74, overall: 84 },
      { name: 'Mendy', number: 23, position: 'LB', pace: 84, shooting: 40, passing: 65, defending: 82, physical: 80, overall: 83 },
      { name: 'Valverde', number: 8, position: 'CM', pace: 88, shooting: 78, passing: 76, defending: 72, physical: 82, overall: 87 },
      { name: 'Modric', number: 10, position: 'CM', pace: 68, shooting: 72, passing: 90, defending: 62, physical: 60, overall: 87 },
      { name: 'Kroos', number: 5, position: 'CDM', pace: 52, shooting: 75, passing: 92, defending: 70, physical: 68, overall: 88 },
      { name: 'Vinícius Jr.', number: 7, position: 'LW', pace: 96, shooting: 82, passing: 74, defending: 30, physical: 68, overall: 90 },
      { name: 'Bellingham', number: 5, position: 'ST', pace: 78, shooting: 82, passing: 80, defending: 68, physical: 80, overall: 89 },
      { name: 'Rodrygo', number: 11, position: 'RW', pace: 90, shooting: 78, passing: 76, defending: 35, physical: 62, overall: 84 },
    ],
  },
  {
    id: 2, name: 'FC Barcelona', shortName: 'BAR', color: '#A50044', secondaryColor: '#004D98',
    formation: '4-3-3', rating: 90,
    players: [
      { name: 'ter Stegen', number: 1, position: 'GK', pace: 45, shooting: 18, passing: 55, defending: 28, physical: 65, overall: 88 },
      { name: 'Koundé', number: 23, position: 'RB', pace: 82, shooting: 50, passing: 68, defending: 82, physical: 78, overall: 85 },
      { name: 'Araújo', number: 4, position: 'CB', pace: 84, shooting: 40, passing: 52, defending: 86, physical: 88, overall: 86 },
      { name: 'Christensen', number: 15, position: 'CB', pace: 62, shooting: 35, passing: 62, defending: 80, physical: 72, overall: 82 },
      { name: 'Balde', number: 28, position: 'LB', pace: 90, shooting: 42, passing: 66, defending: 72, physical: 72, overall: 80 },
      { name: 'Pedri', number: 8, position: 'CM', pace: 72, shooting: 70, passing: 86, defending: 66, physical: 62, overall: 87 },
      { name: 'De Jong', number: 21, position: 'CDM', pace: 78, shooting: 65, passing: 84, defending: 76, physical: 74, overall: 85 },
      { name: 'Gavi', number: 6, position: 'CM', pace: 78, shooting: 68, passing: 78, defending: 70, physical: 72, overall: 83 },
      { name: 'Raphinha', number: 11, position: 'RW', pace: 88, shooting: 78, passing: 74, defending: 40, physical: 66, overall: 84 },
      { name: 'Lewandowski', number: 9, position: 'ST', pace: 64, shooting: 92, passing: 78, defending: 35, physical: 78, overall: 90 },
      { name: 'Yamal', number: 19, position: 'LW', pace: 92, shooting: 72, passing: 76, defending: 28, physical: 52, overall: 82 },
    ],
  },
  {
    id: 3, name: 'Manchester City', shortName: 'MCI', color: '#6CABDD', secondaryColor: '#1C2C5B',
    formation: '4-3-3', rating: 93,
    players: [
      { name: 'Ederson', number: 31, position: 'GK', pace: 62, shooting: 22, passing: 60, defending: 30, physical: 72, overall: 89 },
      { name: 'Walker', number: 2, position: 'RB', pace: 90, shooting: 48, passing: 62, defending: 78, physical: 82, overall: 84 },
      { name: 'Dias', number: 3, position: 'CB', pace: 62, shooting: 40, passing: 62, defending: 88, physical: 82, overall: 88 },
      { name: 'Stones', number: 5, position: 'CB', pace: 64, shooting: 42, passing: 72, defending: 82, physical: 76, overall: 85 },
      { name: 'Gvardiol', number: 24, position: 'LB', pace: 78, shooting: 50, passing: 64, defending: 82, physical: 80, overall: 84 },
      { name: 'Rodri', number: 16, position: 'CDM', pace: 58, shooting: 72, passing: 84, defending: 82, physical: 80, overall: 90 },
      { name: 'De Bruyne', number: 17, position: 'CM', pace: 70, shooting: 86, passing: 94, defending: 55, physical: 68, overall: 91 },
      { name: 'Silva', number: 20, position: 'CM', pace: 68, shooting: 72, passing: 86, defending: 58, physical: 52, overall: 86 },
      { name: 'Foden', number: 47, position: 'LW', pace: 84, shooting: 82, passing: 82, defending: 42, physical: 58, overall: 88 },
      { name: 'Haaland', number: 9, position: 'ST', pace: 88, shooting: 94, passing: 62, defending: 38, physical: 90, overall: 93 },
      { name: 'Grealish', number: 10, position: 'RW', pace: 80, shooting: 72, passing: 78, defending: 36, physical: 68, overall: 83 },
    ],
  },
  {
    id: 4, name: 'Liverpool', shortName: 'LIV', color: '#C8102E', secondaryColor: '#00B2A9',
    formation: '4-3-3', rating: 89,
    players: [
      { name: 'Alisson', number: 1, position: 'GK', pace: 52, shooting: 18, passing: 50, defending: 28, physical: 68, overall: 89 },
      { name: 'Alexander-Arnold', number: 66, position: 'RB', pace: 72, shooting: 68, passing: 88, defending: 70, physical: 66, overall: 84 },
      { name: 'Van Dijk', number: 4, position: 'CB', pace: 68, shooting: 55, passing: 72, defending: 90, physical: 86, overall: 89 },
      { name: 'Konaté', number: 5, position: 'CB', pace: 82, shooting: 35, passing: 52, defending: 84, physical: 86, overall: 84 },
      { name: 'Robertson', number: 26, position: 'LB', pace: 82, shooting: 48, passing: 78, defending: 78, physical: 72, overall: 84 },
      { name: 'Mac Allister', number: 10, position: 'CM', pace: 68, shooting: 72, passing: 82, defending: 72, physical: 70, overall: 84 },
      { name: 'Szoboszlai', number: 8, position: 'CM', pace: 74, shooting: 74, passing: 78, defending: 64, physical: 72, overall: 82 },
      { name: 'Gravenberch', number: 38, position: 'CDM', pace: 74, shooting: 62, passing: 72, defending: 70, physical: 76, overall: 80 },
      { name: 'Salah', number: 11, position: 'RW', pace: 86, shooting: 90, passing: 80, defending: 38, physical: 72, overall: 89 },
      { name: 'Núñez', number: 9, position: 'ST', pace: 90, shooting: 82, passing: 58, defending: 32, physical: 80, overall: 84 },
      { name: 'Díaz', number: 7, position: 'LW', pace: 88, shooting: 76, passing: 70, defending: 42, physical: 68, overall: 83 },
    ],
  },
  {
    id: 5, name: 'Paris Saint-Germain', shortName: 'PSG', color: '#004170', secondaryColor: '#DA291C',
    formation: '4-3-3', rating: 89,
    players: [
      { name: 'Donnarumma', number: 99, position: 'GK', pace: 48, shooting: 16, passing: 42, defending: 28, physical: 72, overall: 87 },
      { name: 'Hakimi', number: 2, position: 'RB', pace: 92, shooting: 62, passing: 72, defending: 72, physical: 72, overall: 84 },
      { name: 'Marquinhos', number: 5, position: 'CB', pace: 68, shooting: 42, passing: 62, defending: 88, physical: 80, overall: 87 },
      { name: 'Skriniar', number: 37, position: 'CB', pace: 62, shooting: 38, passing: 52, defending: 86, physical: 82, overall: 84 },
      { name: 'Nuno Mendes', number: 25, position: 'LB', pace: 88, shooting: 48, passing: 70, defending: 76, physical: 74, overall: 82 },
      { name: 'Vitinha', number: 17, position: 'CM', pace: 72, shooting: 68, passing: 82, defending: 62, physical: 58, overall: 83 },
      { name: 'Verratti', number: 6, position: 'CM', pace: 58, shooting: 60, passing: 88, defending: 70, physical: 58, overall: 86 },
      { name: 'Zaïre-Emery', number: 33, position: 'CDM', pace: 76, shooting: 62, passing: 72, defending: 68, physical: 72, overall: 79 },
      { name: 'Dembélé', number: 10, position: 'RW', pace: 94, shooting: 76, passing: 76, defending: 32, physical: 58, overall: 85 },
      { name: 'Mbappé', number: 7, position: 'ST', pace: 97, shooting: 90, passing: 78, defending: 36, physical: 76, overall: 92 },
      { name: 'Barcola', number: 29, position: 'LW', pace: 90, shooting: 68, passing: 68, defending: 28, physical: 56, overall: 78 },
    ],
  },
  {
    id: 6, name: 'Bayern Munich', shortName: 'BAY', color: '#DC052D', secondaryColor: '#0066B2',
    formation: '4-4-2', rating: 90,
    players: [
      { name: 'Neuer', number: 1, position: 'GK', pace: 48, shooting: 20, passing: 52, defending: 30, physical: 65, overall: 88 },
      { name: 'Kimmich', number: 6, position: 'RB', pace: 68, shooting: 68, passing: 86, defending: 80, physical: 72, overall: 87 },
      { name: 'Upamecano', number: 2, position: 'CB', pace: 82, shooting: 35, passing: 52, defending: 82, physical: 86, overall: 83 },
      { name: 'Kim', number: 3, position: 'CB', pace: 72, shooting: 38, passing: 58, defending: 84, physical: 80, overall: 84 },
      { name: 'Davies', number: 19, position: 'LB', pace: 94, shooting: 58, passing: 68, defending: 70, physical: 76, overall: 82 },
      { name: 'Goretzka', number: 8, position: 'LM', pace: 72, shooting: 76, passing: 76, defending: 72, physical: 82, overall: 84 },
      { name: 'Müller', number: 25, position: 'CM', pace: 62, shooting: 80, passing: 82, defending: 48, physical: 68, overall: 85 },
      { name: 'Musiala', number: 42, position: 'CM', pace: 82, shooting: 76, passing: 80, defending: 42, physical: 58, overall: 84 },
      { name: 'Sané', number: 10, position: 'RM', pace: 90, shooting: 80, passing: 72, defending: 32, physical: 62, overall: 84 },
      { name: 'Kane', number: 9, position: 'ST', pace: 68, shooting: 94, passing: 84, defending: 42, physical: 80, overall: 91 },
      { name: 'Gnabry', number: 7, position: 'ST', pace: 84, shooting: 78, passing: 68, defending: 38, physical: 68, overall: 82 },
    ],
  },
  {
    id: 7, name: 'Juventus', shortName: 'JUV', color: '#000000', secondaryColor: '#FFFFFF',
    formation: '3-5-2', rating: 84,
    players: [
      { name: 'Szczesny', number: 1, position: 'GK', pace: 42, shooting: 16, passing: 42, defending: 28, physical: 68, overall: 84 },
      { name: 'Bremer', number: 3, position: 'CB', pace: 78, shooting: 35, passing: 48, defending: 84, physical: 84, overall: 84 },
      { name: 'Gatti', number: 4, position: 'CB', pace: 68, shooting: 32, passing: 45, defending: 80, physical: 78, overall: 79 },
      { name: 'Danilo', number: 6, position: 'CB', pace: 68, shooting: 52, passing: 62, defending: 76, physical: 72, overall: 79 },
      { name: 'Kostic', number: 17, position: 'LWB', pace: 76, shooting: 62, passing: 76, defending: 60, physical: 72, overall: 79 },
      { name: 'Cuadrado', number: 11, position: 'RWB', pace: 80, shooting: 68, passing: 72, defending: 52, physical: 68, overall: 78 },
      { name: 'Locatelli', number: 5, position: 'CM', pace: 62, shooting: 64, passing: 78, defending: 72, physical: 72, overall: 80 },
      { name: 'Rabiot', number: 25, position: 'CDM', pace: 68, shooting: 68, passing: 74, defending: 74, physical: 78, overall: 82 },
      { name: 'Pogba', number: 10, position: 'CM', pace: 70, shooting: 78, passing: 82, defending: 58, physical: 82, overall: 83 },
      { name: 'Vlahović', number: 9, position: 'ST', pace: 76, shooting: 84, passing: 58, defending: 32, physical: 78, overall: 84 },
      { name: 'Chiesa', number: 7, position: 'ST', pace: 88, shooting: 78, passing: 72, defending: 38, physical: 68, overall: 83 },
    ],
  },
  {
    id: 8, name: 'Arsenal', shortName: 'ARS', color: '#EF0107', secondaryColor: '#FFFFFF',
    formation: '4-3-3', rating: 88,
    players: [
      { name: 'Raya', number: 22, position: 'GK', pace: 46, shooting: 16, passing: 52, defending: 28, physical: 66, overall: 84 },
      { name: 'White', number: 4, position: 'RB', pace: 74, shooting: 42, passing: 68, defending: 80, physical: 72, overall: 83 },
      { name: 'Saliba', number: 2, position: 'CB', pace: 78, shooting: 38, passing: 58, defending: 86, physical: 82, overall: 86 },
      { name: 'Gabriel', number: 6, position: 'CB', pace: 68, shooting: 45, passing: 52, defending: 84, physical: 84, overall: 84 },
      { name: 'Zinchenko', number: 35, position: 'LB', pace: 68, shooting: 58, passing: 78, defending: 72, physical: 62, overall: 80 },
      { name: 'Rice', number: 41, position: 'CDM', pace: 72, shooting: 70, passing: 78, defending: 82, physical: 82, overall: 86 },
      { name: 'Ødegaard', number: 8, position: 'CM', pace: 68, shooting: 78, passing: 88, defending: 52, physical: 58, overall: 87 },
      { name: 'Havertz', number: 29, position: 'CM', pace: 70, shooting: 76, passing: 72, defending: 48, physical: 72, overall: 82 },
      { name: 'Saka', number: 7, position: 'RW', pace: 86, shooting: 80, passing: 80, defending: 48, physical: 62, overall: 87 },
      { name: 'Jesus', number: 9, position: 'ST', pace: 82, shooting: 76, passing: 70, defending: 42, physical: 68, overall: 83 },
      { name: 'Martinelli', number: 11, position: 'LW', pace: 92, shooting: 76, passing: 68, defending: 36, physical: 62, overall: 82 },
    ],
  },
  {
    id: 9, name: 'Inter Milan', shortName: 'INT', color: '#0068A8', secondaryColor: '#0B0B0F',
    formation: '3-5-2', rating: 88,
    players: [
      { name: 'Sommer', number: 1, position: 'GK', pace: 48, shooting: 18, passing: 50, defending: 28, physical: 68, overall: 86 },
      { name: 'Pavard', number: 28, position: 'CB', pace: 76, shooting: 55, passing: 74, defending: 85, physical: 78, overall: 84 },
      { name: 'Acerbi', number: 15, position: 'CB', pace: 64, shooting: 40, passing: 65, defending: 86, physical: 82, overall: 84 },
      { name: 'Bastoni', number: 95, position: 'CB', pace: 76, shooting: 48, passing: 80, defending: 87, physical: 82, overall: 87 },
      { name: 'Dimarco', number: 32, position: 'LWB', pace: 84, shooting: 74, passing: 84, defending: 76, physical: 72, overall: 85 },
      { name: 'Dumfries', number: 2, position: 'RWB', pace: 88, shooting: 66, passing: 72, defending: 76, physical: 84, overall: 83 },
      { name: 'Barella', number: 23, position: 'CM', pace: 82, shooting: 78, passing: 86, defending: 78, physical: 78, overall: 88 },
      { name: 'Çalhanoğlu', number: 20, position: 'CDM', pace: 70, shooting: 84, passing: 88, defending: 76, physical: 74, overall: 87 },
      { name: 'Mkhitaryan', number: 22, position: 'CM', pace: 74, shooting: 78, passing: 84, defending: 68, physical: 70, overall: 83 },
      { name: 'Martínez', number: 10, position: 'ST', pace: 84, shooting: 90, passing: 76, defending: 45, physical: 84, overall: 90 },
      { name: 'Thuram', number: 9, position: 'ST', pace: 88, shooting: 84, passing: 74, defending: 38, physical: 84, overall: 85 },
    ],
  },
  {
    id: 10, name: 'AC Milan', shortName: 'ACM', color: '#FB090B', secondaryColor: '#111111',
    formation: '4-3-3', rating: 85,
    players: [
      { name: 'Maignan', number: 16, position: 'GK', pace: 50, shooting: 20, passing: 58, defending: 30, physical: 74, overall: 87 },
      { name: 'Calabria', number: 2, position: 'RB', pace: 76, shooting: 52, passing: 72, defending: 79, physical: 72, overall: 80 },
      { name: 'Tomori', number: 23, position: 'CB', pace: 85, shooting: 38, passing: 62, defending: 84, physical: 80, overall: 84 },
      { name: 'Thiaw', number: 28, position: 'CB', pace: 74, shooting: 38, passing: 64, defending: 82, physical: 82, overall: 81 },
      { name: 'Hernández', number: 19, position: 'LB', pace: 93, shooting: 74, passing: 78, defending: 79, physical: 85, overall: 87 },
      { name: 'Reijnders', number: 14, position: 'CM', pace: 80, shooting: 76, passing: 83, defending: 72, physical: 74, overall: 83 },
      { name: 'Bennacer', number: 4, position: 'CDM', pace: 74, shooting: 66, passing: 82, defending: 78, physical: 74, overall: 83 },
      { name: 'Loftus-Cheek', number: 8, position: 'CM', pace: 78, shooting: 74, passing: 76, defending: 70, physical: 86, overall: 81 },
      { name: 'Pulisic', number: 11, position: 'RW', pace: 88, shooting: 81, passing: 80, defending: 42, physical: 66, overall: 85 },
      { name: 'Morata', number: 7, position: 'ST', pace: 80, shooting: 84, passing: 72, defending: 40, physical: 78, overall: 83 },
      { name: 'Leão', number: 10, position: 'LW', pace: 94, shooting: 82, passing: 78, defending: 30, physical: 78, overall: 87 },
    ],
  },
  {
    id: 11, name: 'Atlético Madrid', shortName: 'ATM', color: '#CB3524', secondaryColor: '#FFFFFF',
    formation: '3-5-2', rating: 86,
    players: [
      { name: 'Oblak', number: 13, position: 'GK', pace: 46, shooting: 18, passing: 46, defending: 30, physical: 74, overall: 88 },
      { name: 'Giménez', number: 2, position: 'CB', pace: 72, shooting: 40, passing: 58, defending: 86, physical: 86, overall: 84 },
      { name: 'Witsel', number: 20, position: 'CB', pace: 56, shooting: 62, passing: 78, defending: 82, physical: 78, overall: 81 },
      { name: 'Le Normand', number: 24, position: 'CB', pace: 70, shooting: 38, passing: 66, defending: 84, physical: 82, overall: 83 },
      { name: 'Lino', number: 12, position: 'LWB', pace: 87, shooting: 74, passing: 76, defending: 66, physical: 70, overall: 82 },
      { name: 'Llorente', number: 14, position: 'RWB', pace: 89, shooting: 78, passing: 78, defending: 76, physical: 84, overall: 84 },
      { name: 'De Paul', number: 5, position: 'CM', pace: 78, shooting: 78, passing: 85, defending: 74, physical: 80, overall: 85 },
      { name: 'Koke', number: 6, position: 'CDM', pace: 64, shooting: 70, passing: 86, defending: 76, physical: 74, overall: 83 },
      { name: 'Gallagher', number: 4, position: 'CM', pace: 78, shooting: 74, passing: 78, defending: 76, physical: 84, overall: 82 },
      { name: 'Griezmann', number: 7, position: 'ST', pace: 80, shooting: 89, passing: 88, defending: 56, physical: 72, overall: 89 },
      { name: 'Álvarez', number: 19, position: 'ST', pace: 86, shooting: 86, passing: 80, defending: 54, physical: 76, overall: 86 },
    ],
  },
  {
    id: 12, name: 'Borussia Dortmund', shortName: 'BVB', color: '#FDE100', secondaryColor: '#111111',
    formation: '4-3-3', rating: 85,
    players: [
      { name: 'Kobel', number: 1, position: 'GK', pace: 48, shooting: 18, passing: 48, defending: 28, physical: 72, overall: 88 },
      { name: 'Ryerson', number: 26, position: 'RB', pace: 80, shooting: 58, passing: 72, defending: 79, physical: 80, overall: 81 },
      { name: 'Schlotterbeck', number: 4, position: 'CB', pace: 78, shooting: 52, passing: 74, defending: 85, physical: 82, overall: 85 },
      { name: 'Anton', number: 3, position: 'CB', pace: 72, shooting: 42, passing: 68, defending: 83, physical: 82, overall: 82 },
      { name: 'Bensebaini', number: 5, position: 'LB', pace: 76, shooting: 62, passing: 72, defending: 78, physical: 80, overall: 79 },
      { name: 'Sabitzer', number: 20, position: 'CM', pace: 76, shooting: 82, passing: 82, defending: 74, physical: 78, overall: 84 },
      { name: 'Can', number: 23, position: 'CDM', pace: 70, shooting: 72, passing: 76, defending: 82, physical: 86, overall: 82 },
      { name: 'Brandt', number: 10, position: 'CM', pace: 78, shooting: 80, passing: 86, defending: 52, physical: 66, overall: 85 },
      { name: 'Adeyemi', number: 27, position: 'RW', pace: 96, shooting: 78, passing: 70, defending: 36, physical: 66, overall: 82 },
      { name: 'Guirassy', number: 9, position: 'ST', pace: 78, shooting: 88, passing: 70, defending: 38, physical: 84, overall: 86 },
      { name: 'Gittens', number: 43, position: 'LW', pace: 91, shooting: 76, passing: 72, defending: 32, physical: 62, overall: 81 },
    ],
  },
  {
    id: 13, name: 'Chelsea', shortName: 'CHE', color: '#034694', secondaryColor: '#FFFFFF',
    formation: '4-3-3', rating: 85,
    players: [
      { name: 'Sánchez', number: 1, position: 'GK', pace: 46, shooting: 16, passing: 48, defending: 28, physical: 70, overall: 81 },
      { name: 'James', number: 24, position: 'RB', pace: 82, shooting: 72, passing: 82, defending: 82, physical: 84, overall: 85 },
      { name: 'Fofana', number: 29, position: 'CB', pace: 80, shooting: 38, passing: 64, defending: 82, physical: 80, overall: 82 },
      { name: 'Colwill', number: 6, position: 'CB', pace: 76, shooting: 40, passing: 74, defending: 82, physical: 80, overall: 82 },
      { name: 'Cucurella', number: 3, position: 'LB', pace: 80, shooting: 54, passing: 76, defending: 80, physical: 76, overall: 82 },
      { name: 'Caicedo', number: 25, position: 'CDM', pace: 78, shooting: 64, passing: 78, defending: 83, physical: 82, overall: 84 },
      { name: 'Enzo', number: 8, position: 'CM', pace: 70, shooting: 76, passing: 86, defending: 74, physical: 74, overall: 84 },
      { name: 'Palmer', number: 20, position: 'CM', pace: 80, shooting: 86, passing: 88, defending: 48, physical: 68, overall: 88 },
      { name: 'Madueke', number: 11, position: 'RW', pace: 88, shooting: 76, passing: 74, defending: 36, physical: 68, overall: 81 },
      { name: 'Jackson', number: 15, position: 'ST', pace: 86, shooting: 80, passing: 70, defending: 36, physical: 78, overall: 82 },
      { name: 'Neto', number: 7, position: 'LW', pace: 92, shooting: 76, passing: 78, defending: 42, physical: 68, overall: 83 },
    ],
  },
  {
    id: 14, name: 'Manchester United', shortName: 'MUN', color: '#DA291C', secondaryColor: '#FBE122',
    formation: '4-3-3', rating: 84,
    players: [
      { name: 'Onana', number: 24, position: 'GK', pace: 48, shooting: 18, passing: 62, defending: 28, physical: 70, overall: 84 },
      { name: 'Dalot', number: 20, position: 'RB', pace: 84, shooting: 64, passing: 76, defending: 78, physical: 78, overall: 82 },
      { name: 'De Ligt', number: 4, position: 'CB', pace: 70, shooting: 52, passing: 68, defending: 85, physical: 86, overall: 84 },
      { name: 'Martínez', number: 6, position: 'CB', pace: 76, shooting: 48, passing: 78, defending: 86, physical: 82, overall: 85 },
      { name: 'Shaw', number: 23, position: 'LB', pace: 78, shooting: 58, passing: 78, defending: 80, physical: 80, overall: 82 },
      { name: 'Mainoo', number: 37, position: 'CDM', pace: 76, shooting: 68, passing: 80, defending: 76, physical: 74, overall: 81 },
      { name: 'Fernandes', number: 8, position: 'CM', pace: 74, shooting: 86, passing: 90, defending: 66, physical: 74, overall: 88 },
      { name: 'Ugarte', number: 25, position: 'CM', pace: 74, shooting: 56, passing: 74, defending: 83, physical: 82, overall: 82 },
      { name: 'Diallo', number: 16, position: 'RW', pace: 88, shooting: 76, passing: 76, defending: 38, physical: 60, overall: 81 },
      { name: 'Højlund', number: 9, position: 'ST', pace: 87, shooting: 81, passing: 64, defending: 36, physical: 82, overall: 82 },
      { name: 'Rashford', number: 10, position: 'LW', pace: 89, shooting: 82, passing: 74, defending: 36, physical: 72, overall: 83 },
    ],
  },
  {
    id: 15, name: 'Napoli', shortName: 'NAP', color: '#12A0D7', secondaryColor: '#FFFFFF',
    formation: '4-3-3', rating: 85,
    players: [
      { name: 'Meret', number: 1, position: 'GK', pace: 46, shooting: 16, passing: 46, defending: 28, physical: 68, overall: 82 },
      { name: 'Di Lorenzo', number: 22, position: 'RB', pace: 80, shooting: 64, passing: 78, defending: 82, physical: 80, overall: 84 },
      { name: 'Rrahmani', number: 13, position: 'CB', pace: 72, shooting: 40, passing: 64, defending: 83, physical: 82, overall: 82 },
      { name: 'Buongiorno', number: 4, position: 'CB', pace: 74, shooting: 40, passing: 66, defending: 85, physical: 84, overall: 84 },
      { name: 'Olivera', number: 17, position: 'LB', pace: 82, shooting: 54, passing: 70, defending: 78, physical: 78, overall: 80 },
      { name: 'Anguissa', number: 99, position: 'CM', pace: 76, shooting: 70, passing: 78, defending: 78, physical: 86, overall: 83 },
      { name: 'Lobotka', number: 68, position: 'CDM', pace: 74, shooting: 60, passing: 86, defending: 80, physical: 74, overall: 85 },
      { name: 'McTominay', number: 8, position: 'CM', pace: 74, shooting: 80, passing: 76, defending: 76, physical: 86, overall: 83 },
      { name: 'Politano', number: 21, position: 'RW', pace: 85, shooting: 78, passing: 78, defending: 42, physical: 62, overall: 82 },
      { name: 'Lukaku', number: 11, position: 'ST', pace: 82, shooting: 86, passing: 72, defending: 36, physical: 92, overall: 85 },
      { name: 'Kvaratskhelia', number: 77, position: 'LW', pace: 89, shooting: 84, passing: 84, defending: 42, physical: 74, overall: 88 },
    ],
  },
  {
    id: 16, name: 'Bayer Leverkusen', shortName: 'LEV', color: '#E32221', secondaryColor: '#111111',
    formation: '3-5-2', rating: 87,
    players: [
      { name: 'Hradecky', number: 1, position: 'GK', pace: 44, shooting: 16, passing: 46, defending: 28, physical: 68, overall: 84 },
      { name: 'Tapsoba', number: 12, position: 'CB', pace: 78, shooting: 42, passing: 76, defending: 85, physical: 84, overall: 85 },
      { name: 'Tah', number: 4, position: 'CB', pace: 76, shooting: 44, passing: 70, defending: 86, physical: 88, overall: 86 },
      { name: 'Hincapié', number: 3, position: 'CB', pace: 82, shooting: 44, passing: 72, defending: 83, physical: 80, overall: 83 },
      { name: 'Grimaldo', number: 20, position: 'LWB', pace: 84, shooting: 80, passing: 88, defending: 74, physical: 70, overall: 87 },
      { name: 'Frimpong', number: 30, position: 'RWB', pace: 95, shooting: 74, passing: 78, defending: 70, physical: 72, overall: 86 },
      { name: 'Xhaka', number: 34, position: 'CDM', pace: 60, shooting: 78, passing: 88, defending: 80, physical: 82, overall: 87 },
      { name: 'Palacios', number: 25, position: 'CM', pace: 76, shooting: 74, passing: 84, defending: 78, physical: 76, overall: 84 },
      { name: 'Wirtz', number: 10, position: 'CM', pace: 83, shooting: 84, passing: 90, defending: 50, physical: 66, overall: 89 },
      { name: 'Boniface', number: 22, position: 'ST', pace: 84, shooting: 85, passing: 74, defending: 36, physical: 88, overall: 85 },
      { name: 'Schick', number: 14, position: 'ST', pace: 78, shooting: 86, passing: 70, defending: 34, physical: 80, overall: 83 },
    ],
  },
];

// ── Runtime Game State ──────────────────────────────────────
// This is the live state mutated every frame. NOT React state.
export const gameState = {
  phase: 'idle',        // idle | kickoff | playing | goal | foul | var | freekick | penalty | halftime | fulltime
  matchTime: 0,         // seconds elapsed
  currentHalf: 1,
  homeScore: 0,
  awayScore: 0,
  lastGoalTeam: null,
  kickoffTimer: 0,
  goalTimer: 0,

  // Referee, Fouls, VAR & Set Pieces
  foulInfo: {
    active: false,
    fouledTeam: null,       // 'home' | 'away'
    offenderName: '',
    offenderNumber: 0,
    card: null,             // null | 'yellow'
    isPenalty: false,
    spotX: 0,
    spotZ: 0,
    timer: 0,
    varResult: '',          // 'CHECKING...' | 'PENALTY AWARDED' | 'FREE KICK OUTSIDE BOX'
    penaltyShooterIdx: null,
    penaltyGkIdx: null,
    penaltyShotTaken: false,
    penaltyResolveTimer: 0,
    gkDiveDir: 0,           // -1 left, 0 center, 1 right
  },
  homeFouls: 0,
  awayFouls: 0,
  homeYellows: 0,
  awayYellows: 0,
  lastTouchTeam: 'home',
  setPieceInfo: {
    team: null,        // 'home' | 'away'
    takerIdx: null,
    spotX: 0,
    spotZ: 0,
    timer: 0,
    cornerSide: '',
  },

  // Ball
  ball: { x: 0, y: GAMEPLAY.BALL_RADIUS, z: 0, vx: 0, vy: 0, vz: 0, spinZ: 0 },

  // 22 players: indices 0-10 = home, 11-21 = away
  players: [],

  // 3D Referee
  referee: { x: 0, z: -12, rotation: Math.PI / 2, cardTimer: 0 },

  // Shot/Pass Charge Meter
  charge: { active: false, type: 'shoot', power: 0, releasePower: 0 },

  // Net Ripple Timers
  netRipple: { home: 0, away: 0 },

  // Instant Goal Replay Buffer
  replay: {
    buffer: [],
    active: false,
    playIndex: 0,
    goalX: 0,
    goalZ: 0,
    scorerLabel: '',
  },

  // Match Stats & Scorers
  stats: {
    homePossessionTime: 0,
    awayPossessionTime: 0,
    homeShots: 0,
    awayShots: 0,
    homeShotsOnTarget: 0,
    awayShotsOnTarget: 0,
    homeCorners: 0,
    awayCorners: 0,
    homeTackles: 0,
    awayTackles: 0,
    homeSaves: 0,
    awaySaves: 0,
    goalScorers: [],
  },

  // Penalty Shootout
  shootout: {
    active: false,
    round: 1,
    turn: 'home', // 'home' | 'away'
    homeKicks: [], // 'goal' | 'miss'
    awayKicks: [],
    homeScore: 0,
    awayScore: 0,
    shotTaken: false,
    timer: 0,
    resolveTimer: 0,
    gkDiveDir: 0,
    lastShooterIdx: 9,
    lastResultText: '',
  },

  // Audio flags
  soundEnabled: true,
  commentaryEnabled: true,

  // Multiplayer & Gamepad
  matchMode: 'solo', // 'solo' | 'local2p' | 'onlineHost' | 'onlineGuest'
  onlineRoomCode: null,
  controlledAwayPlayerIndex: 20,
  gamepadConnected: false,
  gamepadAxisX: 0,
  gamepadAxisZ: 0,
  inputP2: {
    up: false,
    down: false,
    left: false,
    right: false,
    sprint: false,
    shoot: false,
    pass: false,
    switchPlayer: false,
    throughBall: false,
    tackle: false,
  },

  // User control
  controlledPlayerIndex: 9,  // index in home team (default ST)
  playerWithBall: null,      // global index (0-21) or null

  // Team data
  homeTeam: null,
  awayTeam: null,
  homeFormation: '4-3-3',
  awayFormation: '4-3-3',

  // Input state (updated by useControls hook)
  input: {
    up: false,
    down: false,
    left: false,
    right: false,
    sprint: false,
    shoot: false,
    pass: false,
    switchPlayer: false,
    throughBall: false,
    tackle: false,
  },

  // Flags
  isPaused: false,
  attackingRight: true,  // home team attacks right in first half

  // Controls, Difficulty & AI/Voice Directive
  difficulty: 'semiPro',
  controlScheme: 'standard',
  aiDirective: {
    action: null,         // null | 'hold' | 'sprint_dir' | 'dribble_dir' | 'pass_target' | 'through_target' | 'shoot_target' | 'press' | 'clear'
    dirX: 0,
    dirZ: 0,
    sprint: false,
    targetPlayerIdx: null,
    shotPlacement: 'center',
    shotPowerMult: 1.0,
    label: '',
    timer: 0,
    tactic: 'balanced',   // 'balanced' | 'attacking' | 'defensive'
  },
  voice: {
    listening: false,
    supported: typeof window !== 'undefined' && Boolean(window.SpeechRecognition || window.webkitSpeechRecognition),
    status: 'idle',
    error: '',
    lastTranscript: '',
    lastCommandLabel: '',
    history: [],
  },
};

// ── Helper: Create Player Objects ───────────────────────────
export function initializePlayers(homeTeam, awayTeam) {
  const homeFmt = FORMATIONS[homeTeam.formation || '4-3-3'];
  const awayFmt = FORMATIONS[awayTeam.formation || '4-3-3'];
  const players = [];

  // Home team (indices 0-10), attacks RIGHT (positive X)
  for (let i = 0; i < 11; i++) {
    const pos = homeFmt[i];
    const pData = homeTeam.players[i];
    players.push({
      x: pos.x,
      z: pos.z,
      homeX: pos.x,
      homeZ: pos.z,
      vx: 0,
      vz: 0,
      rotation: 0,
      team: 'home',
      teamIndex: i,
      role: pos.role,
      name: pData?.name || `Player ${i + 1}`,
      number: pData?.number || i + 1,
      pace: (pData?.pace || 70) / 100,
      shooting: (pData?.shooting || 60) / 100,
      passing: (pData?.passing || 60) / 100,
      defending: (pData?.defending || 60) / 100,
      physical: (pData?.physical || 60) / 100,
      overall: pData?.overall || 70,
      isGK: pos.role === 'GK',
      hasBall: false,
      stamina: 100,
      state: 'idle',     // idle | chaseBall | returnHome | support | defend | receivePass
      stateTimer: 0,
      tackleTimer: 0,
      tackleCooldown: 0,
      pickupCooldown: 0,
      kickTimer: 0,
      diveTimer: 0,
      diveDir: 0,
      parryTimer: 0,
      targetX: pos.x,
      targetZ: pos.z,
    });
  }

  // Away team (indices 11-21), attacks LEFT (negative X) → mirror X
  for (let i = 0; i < 11; i++) {
    const pos = awayFmt[i];
    const pData = awayTeam.players[i];
    players.push({
      x: -pos.x,        // Mirror for away team
      z: -pos.z,
      homeX: -pos.x,
      homeZ: -pos.z,
      vx: 0,
      vz: 0,
      rotation: Math.PI,
      team: 'away',
      teamIndex: i,
      role: pos.role,
      name: pData?.name || `Player ${i + 1}`,
      number: pData?.number || i + 1,
      pace: (pData?.pace || 70) / 100,
      shooting: (pData?.shooting || 60) / 100,
      passing: (pData?.passing || 60) / 100,
      defending: (pData?.defending || 60) / 100,
      physical: (pData?.physical || 60) / 100,
      overall: pData?.overall || 70,
      isGK: pos.role === 'GK',
      hasBall: false,
      stamina: 100,
      state: 'idle',
      stateTimer: 0,
      tackleTimer: 0,
      tackleCooldown: 0,
      pickupCooldown: 0,
      kickTimer: 0,
      diveTimer: 0,
      diveDir: 0,
      parryTimer: 0,
      targetX: -pos.x,
      targetZ: -pos.z,
    });
  }

  return players;
}

// ── Reset State for New Match ───────────────────────────────
export function resetGameState(homeTeam, awayTeam) {
  gameState.phase = 'kickoff';
  gameState.matchTime = 0;
  gameState.currentHalf = 1;
  gameState.homeScore = 0;
  gameState.awayScore = 0;
  gameState.lastGoalTeam = null;
  gameState.kickoffTimer = GAMEPLAY.KICKOFF_DELAY;
  gameState.goalTimer = 0;
  gameState.attackingRight = true;
  gameState.isPaused = false;
  gameState.controlledPlayerIndex = 9;
  gameState.controlledAwayPlayerIndex = 20;
  gameState.playerWithBall = null;
  Object.keys(gameState.inputP2).forEach((k) => { gameState.inputP2[k] = false; });
  gameState.homeTeam = homeTeam;
  gameState.awayTeam = awayTeam;
  gameState.homeFormation = homeTeam.formation || '4-3-3';
  gameState.awayFormation = awayTeam.formation || '4-3-3';

  // Reset ball
  gameState.ball = { x: 0, y: GAMEPLAY.BALL_RADIUS, z: 0, vx: 0, vy: 0, vz: 0, spinZ: 0 };

  // Reset referee, charge, net ripple, replay, stats & shootout
  gameState.referee = { x: 0, z: -12, rotation: Math.PI / 2, cardTimer: 0 };
  gameState.charge = { active: false, type: 'shoot', power: 0, releasePower: 0 };
  gameState.netRipple = { home: 0, away: 0 };
  gameState.replay = { buffer: [], active: false, playIndex: 0, goalX: 0, goalZ: 0, scorerLabel: '' };
  gameState.stats = {
    homePossessionTime: 0,
    awayPossessionTime: 0,
    homeShots: 0,
    awayShots: 0,
    homeShotsOnTarget: 0,
    awayShotsOnTarget: 0,
    homeCorners: 0,
    awayCorners: 0,
    homeTackles: 0,
    awayTackles: 0,
    homeSaves: 0,
    awaySaves: 0,
    goalScorers: [],
  };
  gameState.shootout = {
    active: false,
    round: 1,
    turn: 'home',
    homeKicks: [],
    awayKicks: [],
    homeScore: 0,
    awayScore: 0,
    shotTaken: false,
    timer: 0,
    resolveTimer: 0,
    gkDiveDir: 0,
    lastShooterIdx: 9,
    lastResultText: '',
  };
  gameState.subsUsed = 0;

  // Create players
  gameState.players = initializePlayers(homeTeam, awayTeam);

  // Give ball to home striker
  gameState.playerWithBall = 9;
  gameState.players[9].hasBall = true;

  // Reset input
  Object.keys(gameState.input).forEach(k => { gameState.input[k] = false; });

  // Reset AI directive
  gameState.aiDirective.action = null;
  gameState.aiDirective.dirX = 0;
  gameState.aiDirective.dirZ = 0;
  gameState.aiDirective.sprint = false;
  gameState.aiDirective.targetPlayerIdx = null;
  gameState.aiDirective.shotPlacement = 'center';
  gameState.aiDirective.shotPowerMult = 1.0;
  gameState.aiDirective.label = '';
  gameState.aiDirective.timer = 0;
  gameState.aiDirective.tactic = 'balanced';

  gameState.homeFouls = 0;
  gameState.awayFouls = 0;
  gameState.homeYellows = 0;
  gameState.awayYellows = 0;
  gameState.lastTouchTeam = 'home';
  gameState.setPieceInfo = {
    team: null,
    takerIdx: null,
    spotX: 0,
    spotZ: 0,
    timer: 0,
    cornerSide: '',
  };
  gameState.foulInfo = {
    active: false,
    fouledTeam: null,
    offenderName: '',
    offenderNumber: 0,
    card: null,
    isPenalty: false,
    spotX: 0,
    spotZ: 0,
    timer: 0,
    varResult: '',
    penaltyShooterIdx: null,
    penaltyGkIdx: null,
    penaltyShotTaken: false,
    penaltyResolveTimer: 0,
    gkDiveDir: 0,
  };
}
