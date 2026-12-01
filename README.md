# FUEL RUSH: EXTREME ROUTES

**NO FUEL. NO LIMITS. ONLY SPEED.**  
*Created by ARVIND ORIGINALS*

A playable 3D arcade supercar racing & fuel-routing game built with **Three.js**, **WebGL**, **Web Audio API**, and **Vite**, engineered for both **desktop** and **mobile web browsers**.

---

## Core Gameplay — Fuel Routing
- Your supercar continuously burns fuel as you race.
- **Main Highway**: Wider, safer, fewer obstacles—but very little fuel.
- **Risky Side Routes**: Narrow branching forks off the main road packed with high-value fuel drums, nitro boost pads, and full-tank Fuel Stations, guarded by tighter turns and hazards.
- Decide in split seconds whether to stay safe or dive onto a dangerous side route to survive!

## Features
- **6-Scene Cinematic Intro**: Darkness & embers → Hypercar silhouette & headlights reveal → Nitro speed flyby → Title reveal → *ARVIND ORIGINALS* production card → Main Menu (plays once per session with Skip Intro & Replay Intro support).
- **12 Original 3D Supercars** across 5 categories (`Hypercar`, `Supercar`, `Exotic`, `Track`, `Muscle`) in an interactive **360° 3D Showroom Garage** with metallic paint & nitro flame customization.
- **15 Playable Levels across 3 Zones**:
  - *Zone 1 — City Rush (Easy)*: First Drive, Fuel Hunt, Sharp Turns, Traffic Rush, Night Drive
  - *Zone 2 — Desert Storm (Medium)*: Desert Run, Oil Trouble, Fuel Crisis, Dangerous Route, Highway Chase
  - *Zone 3 — Extreme Velocity (Hard)*: Storm Road, Mountain Drift, Zero Fuel, Extreme Routes, Final Showdown
- **10 Distinct Racing Environments**: Neon City, Modern Highway, Coastal Highway, Night Racing Circuit, Desert Highway, Industrial Zone, Subterranean Tunnel, Rainy City (with storm lightning), Mountain Roads, Extreme Mountain Circuit.
- **Multi-Profile Web Audio Synthesizer**: Distinct engine audio per car category (Muscle V8, Twin-Turbo V8, Flat-6 Rasp, V10 Screamer, V12 Hyper, Hybrid Hyper), turbo spool, gear shifts, nitro roar, tyre screech, collisions, fuel chimes, rain/thunder, and music.
- **Adaptive Performance**: Automatic `High` / `Medium` / `Low` graphics quality scaling for desktop GPUs, laptops, and mobile phones.
- **LocalStorage Career Progression**: Progressive level unlocking, 3-star ratings, credits, car unlocks, achievements, and settings.

---

## Controls

### Desktop
- `W` / `Arrow Up`: Accelerate
- `S` / `Arrow Down`: Brake / Reverse
- `A` / `Arrow Left`: Steer Left
- `D` / `Arrow Right`: Steer Right
- `SPACE`: Nitro Boost
- `SHIFT`: Drift
- `ESC`: Pause

### Mobile / Touch
- On-screen multi-touch controls (`◀` / `▶`, `GAS`, `BRAKE`, `DRIFT`, `NITRO`).
- Recommended to play races in **Landscape** orientation (menus work in both portrait and landscape).

---

## Local Setup & Development

```bash
npm install
npm run dev
```

Open `http://localhost:5173` in your browser.

### Production Build & Vercel Deployment

```bash
npm run build
npm run preview
```

Deploy directly to **Vercel** (preconfigured via `vercel.json` with `dist` output).

