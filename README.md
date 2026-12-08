# FC Ultimate 27 — 3D Football Game

A 3D football game inspired by **EA Sports FC 27** and **Unreal Engine** visuals, built with **React**, **Three.js (`@react-three/fiber`)**, **Zustand**, **Python**, and **Django REST Framework**.

## Features
- **3D Stadium & Broadcast Engine:** Procedural grass with bump-mapping, 2,200 instanced animated spectators, volumetric floodlight shafts, LED ad boards, articulated players with GK gloves, 3D referee with yellow cards, net ripple physics, and `0.5x` slow-motion Instant Goal Replay.
- **16 Seeded Clubs (176 Players):** Real Madrid, FC Barcelona, Manchester City, Liverpool, PSG, Bayern Munich, Juventus, Arsenal, Inter Milan, AC Milan, Atlético Madrid, Borussia Dortmund, Chelsea, Manchester United, Napoli, and Bayer Leverkusen.
- **Controls & Difficulty:**
  - Switch between **Standard (WASD)**, **Classic FC**, **AI Autopilot + Voice**, and **2P Local (WASD vs Arrows)** anytime (`C` key or HUD/Settings).
  - Full **Gamepad / Controller** support (`navigator.getGamepads()`).
  - 4 AI difficulty tiers: **Amateur**, **Semi-Pro**, **World Class**, **Legendary**.
- **AI Voice Commander (`V` key):** Continuous Web Speech API command parser (`"Random pass"`, `"Pass left/centre/right"`, `"Pass to Vinícius"`, `"Hold the ball"`, `"Sprint left/right"`, `"Shoot top left / bottom right"`, `"Dive left"`, `"Parry"`, `"Clear"`, `"AI take over"`).
- **Full Football Rules:** Tackling with slide-lunge physics, fouls, yellow cards, **VAR Penalty Check**, Free Kicks, Penalties, **Penalty Shootouts**, **Corners**, **Throw-Ins**, **Offsides**, GK handling/diving/parrying/passing/kicking/clearing, shot/pass charge bar, stamina & tactical substitutions.
- **Competitions & Multiplayer:** **Champions Cup** (8-team knockout bracket), **Premier Mini-League** (standings table), **Match History**, and **Online 1v1 Room Sync**.

## Running Locally

**Backend (`http://127.0.0.1:8000`)**
```powershell
cd backend
python -m venv .venv
.\.venv\Scripts\pip.exe install -r requirements.txt
.\.venv\Scripts\python.exe manage.py migrate
.\.venv\Scripts\python.exe manage.py seed_data
.\.venv\Scripts\python.exe manage.py runserver 127.0.0.1:8000
```

**Frontend (`http://localhost:3000`)**
```powershell
cd frontend
npm install
npm run dev
```
