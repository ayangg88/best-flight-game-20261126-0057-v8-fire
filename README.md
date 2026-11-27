# 🔥 Wildfire Airtanker

![make.fun](https://make.fun/badge/best-flight-game-20261126-0057.svg)
![reward](https://make.fun/badge/best-flight-game-20261126-0057/ayangg88/best-flight-game-20261126-0057-v8-fire/reward.svg)

Fly a firefighting airtanker over forested mountains. Scoop water from the lake,
drop it on spreading wildfire lines, and keep the flames from reaching Pinecrest town.

## Play

Open `game/index.html` in desktop Chrome (or `node serve.ts` then http://localhost:8080).
No network needed — everything is local.

- **Arrows / WASD** — fly (Up climbs, Down descends, Left/Right bank and turn)
- **Shift** — throttle up, **Ctrl** — throttle down
- **Space** — drop water (tank holds 3,000 L)
- **Scoop** — fly low and slow over the blue lake to refill the tank
- **C** — chase / cockpit camera, **P** — pause, **M** — sound, **R** — restart

## Missions

1. **Fire Line** — drop water on all 5 fire fronts before they merge (7:00)
2. **Lake Scoop Time Trial** — scoop 3 full tanks and hit the drop rings fast (5:00)
3. **Town Defence** — hold the fire off Pinecrest for 4 minutes (4:00)

Wind pushes the fire downwind, new spot fires ignite ahead of big fronts, and
skimming smoke or terrain damages the tanker. Fuel, water and damage are all
decisions: a full tank is heavy, a low scoop run is risky, and every drop counts.
Best score per mission is saved in your browser.

## Tech

Plain Canvas 2D with a perspective chase camera — no engine, no libraries, no
network. Procedural WebAudio (engine drone, wind, fire crackle, drop whoosh).
Deterministic seeded world, so `?shot=scoop|drop|town|cockpit&seed=20261128`
reproduces the screenshots exactly.

Built for the make.fun bounty
[best-flight-game-20261126-0057](https://make.fun/bounty/best-flight-game-20261126-0057).
Referral code: `ye9vf8mj`.
