# Podium Panic

An 11-game online party game for 2–10 players that runs entirely in the browser.

**Play:** https://thesodaman.github.io/podium-panic/

## What's in it

| Mini-game | What it is |
| --- | --- |
| 🏎️ Turbo Karts | 5-lap kart racing on 3 tracks with drifting, boost pads and items. Grand Prix option. |
| ⛳ Putt Party | Mini golf. 9 holes; party mode picks 3 at random. |
| 🧱 Skyfall | A floor that crumbles for 60 seconds. Double-jump, jetpacks, knock-outs. |
| 🧠 Quiz Quake | Multiple-choice trivia with a 50:50 lifeline and a wager on the last question. |
| 💣 Strike Team | First-person Search & Destroy. 3 maps, 3 classes, first to 4 rounds. Even teams only. |
| 🥊 Knockout Arena | Platform brawler: 2 lives, damage-based knockback, falling bombs and rockets. |
| 🌋 Lava Leap | Obstacle course over lava: sliders, sweepers, wall climb, rope swings, vanishing tiles. |
| 🎳 Tenth Frame | Bowling with 10th-frame rules and power/accuracy meters. |
| 🎱 Roll Rally | Ball racing on 4 floating tracks with jump pads, gaps and power-ups. |
| 🚁 Chopper Run | Hold to climb, release to fall. Three attempts, furthest wins. |
| 🏒 Shootout Showdown | Hockey shootout: three shots each, three to stop in goal. |

- **Party mode:** 5, 8 or all 11 games, random or hand-picked, with a scoreboard after each game and gold / silver / bronze medals at the end.
- **Online:** public quick match, private lobbies with a join code or invite link, friends list with online status and invites.
- **Profiles:** character customisation, loot boxes, stats and medals — saved in the browser.
- **Controls:** keyboard + mouse, touch and gamepad.

## How online play works

There is no game server. One player's browser hosts each lobby and the others connect to it directly (WebRTC, via the public PeerJS signalling service). If the host leaves, the lobby closes.

## Development

```
npm install
node build.mjs          # bundles src/ into game.js
node build.mjs --dev    # unminified with source maps
```

Serve the folder with any static file server and open `index.html`. Useful test URLs:

- `?test=kart&bots=5&auto&fast&norender&net=local` — run one mini-game headlessly with bots
- `?test=party&count=0&bots=3&auto&fast&norender&net=local` — run a whole party

Built with [three.js](https://threejs.org/) and [PeerJS](https://peerjs.com/).
