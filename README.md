# Indian Train Simulator | 3D Railway Game

A browser-based 3D Indian Railway Endless Train Simulator built with **Three.js**, **HTML/CSS/JavaScript**, **Web Audio API (3D Positional Audio)**, and **Draco-compressed GLB 3D models**.

## Features
- **Playable Indian Express:** WAP-4 Electric Locomotive + 32 coupled passenger coaches with bogies, rotating wheels, and slope gravity physics.
- **Dual Parallel Broad-Gauge Tracks:** Heavy sweeping S-curves, steep inclines/declines, OHE masts & catenary wires, and smooth S-curve track switching (`A` / `D`).
- **7-Zone Endless World:** City, Village, Forest, Mountains, Snow Mountains, River & Valley Viaduct Bridges, Horseshoe Tunnels, and Industrial Yards.
- **AI Train Traffic & Collision System:** Multi-model AI trains with block signals (`GREEN` / `YELLOW` / `RED`), lane-change collision warnings, 3D blast & derailment physics, and Game Over / Restart UI.
- **Autopilot Mode (`T`):** Automated cruising, signal obeying, station stops, and lane-change collision avoidance.
- **7 Camera Modes (`C`) + 360° Mouse Look:** Third-Person, Driver Cockpit, Front Locomotive, Side-View, Rear Train, Last Coach View, and Free Cinematic.
- **3D Spatial Audio:** Engine idle/running, 3 horn variations (`H`), wheel-on-rail & clickety-clack, air/emergency brakes, level crossing bells, station ambience, and volume sliders saved in `localStorage`.

## Controls
- **`W` / `↑`**: Accelerate (starts immediately)
- **`S` / `↓`**: Brake
- **`Space`**: Emergency Brake
- **`A` / `D`**: Switch Left / Right Track
- **`T`**: Toggle Autopilot
- **`R`**: Reverse Gear
- **`H`**: Horn
- **`C`**: Switch Camera (Drag mouse for 360° look, scroll to zoom)
- **`P`**: Pause / Resume

## Local Development & Production Build
```bash
npm install
npm run dev     # Start local dev server
npm run build   # Build optimized production dist/ (57 files, all < 17 MB)
```
