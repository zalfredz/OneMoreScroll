# One More Scroll

**Your phone knows your next turn. Dodge its predictions, let it chase your echo, finish your homework, and get to bed.**

Every night starts with *"just one more video"*—until the algorithm predicts your habits better than you do. **One More Scroll** turns doomscrolling into a fast 2D underwater maze-chase game powered by a real-time adaptive AI that learns how you turn, predicts your path ahead of junctions, and forces you off autopilot.

**Play live:** https://onemorescroll.onrender.com *(no account or install required; Render Free may take ~30–60s to wake if idle)*

---

## Controls

- **Move:** `WASD`, Arrow keys, or swipe / tap on-screen arrows on mobile
- **Skill / Send Guards:** `Space` (or tap the bottom skill button)
- **Back:** `Esc` or `← Back`

---

## Core Mechanic: Predictive AI & Echoes

Most maze chase games rely on fixed patrol paths. In **One More Scroll**, **The Feed** runs a live online-learning model directly in your browser ([`core.js`](core.js)):

1. **Six Habit Experts:** At every junction, six lightweight experts track your behavior—last turn (`momentum`), 2-turn pattern (`combo`), 3-turn sequence (`routine`), junction geometry (`corner`), turns under pressure (`panic`), and shortest-path tendency (`goal`).
2. **Live Prediction HUD:** Before you reach an upcoming fork, the weighted model computes direction probabilities, locks on inside the **THE FEED · AI** HUD (`NEXT: LEFT ← · 84%`), and places a red notification trap on the exit it expects you to take.
3. **Echo Counterplay:**
   - **Follow the AI's prediction:** You open the alert and get stuck doomscrolling (slowed down).
   - **Dodge the prediction:** You leave behind a glowing **Echo** that follows the AI's predicted path and lures the phone away. Surprises (≤35% predicted probability) grant a speed boost.
4. **Online Weight Updates & Rematch Memory:** After every turn, experts that called it gain weight while old habits gradually fade (`× 0.95`) so the model adapts when you change style. If you get caught, **Rematch** keeps the maze (moving homework to fresh spots) and traps a fork you used last run—breaking that habit awards an Echo and `+1` skill charge.

---

## Modes

### Story Mode — 15 Levels + Endless
Dive through three ocean regions—**Sunlit Reef (Lv 1–5)**, **Sunken City (Lv 6–10)**, and **The Abyss (Lv 11–15)**—starting with a guided **Level 1 Tutorial** and unlocking **Endless** after Level 5:
- **Escalating Guards:** Chasing **Phones**, intercepting **Tablets** (which simulate your next turns through the AI model to cut you off), and patrolling **Watches** that give chase when you enter range.
- **6 Unlockable Runners:** Unlock **Kiko**, **Mochi**, **Bolt**, **Nana**, **Hoot**, and **Boo** progressively across the campaign, each with a distinct active skill (*Do Not Disturb*, *Zoomies*, *Spam Filter*, *Flying Slipper*, *Blink*, *Vanish*).
- **5 Character Riddle Levels (`✦`):** Special sealed beds on Levels 5, 8, 10, 11, and 14 can only be unlocked by the right runner's ability, with playful clues spoken live by **The Feed**. Every required runner is guaranteed to unlock before its riddle level.

### Daily Maze (Official & Custom)
- **Official Daily:** One shared deterministic maze per calendar day, Kiko against a fresh AI brain, a rotating bonus objective for a **Gold ★**, and a 7-day streak calendar.
- **Custom Practice:** Pick any of the 15 levels, **1–5 guards**, speed (*Easy / Normal / Fast*), and lighting (*On / Off*).

### Online 1v1 — Flag Control
- Share a **5-character room code** to play online across any Wi-Fi or mobile network via the built-in real-time SSE + HTTP room relay (`server.js`), choosing from your unlocked Story runners.
- **9 capturable flags** (1 point/second each) in a mirrored arena, 60-second rounds, best of 3 wins, with 2-second respawns when caught.
- Configure **2 to 5 guards** per room (odd counts add a neutral center-lane Watch that hunts whichever rival comes closest). Rare turns charge **Send guards** to redirect pursuing guards onto your rival.

### Time Trial Leaderboards
- Fixed-seed courses for all **15 levels** running at deterministic 60 Hz (`trial.js`).
- Winning runs auto-submit their compact input replay to the Node + SQLite server (`server.js`), which **re-simulates the entire run server-side** before recording Top 10 times.

---

## Save Progress & Audio

- **Zero-friction Auto-Save:** Story stars, unlocked runners, AI memory, 7-day Daily history, and preferences save automatically in `localStorage` with no login required.
- **Adaptive Procedural Soundtrack:** Original 16-bar Web Audio score (`music.js`) that shifts tempo and intensity as guards close in or the final stretch begins, with independent Music and Mute toggles.

---

## Run Locally & Tests

Requires **Node.js 24+** (uses built-in `node:sqlite`, zero npm dependencies).

```bash
# Start the local web & leaderboard server (default http://127.0.0.1:8090)
node server.js
```

Run the automated test suites:

```bash
node learning.test.js   # Verifies AI predictions adapt & switch when player habits change
node daily.test.js      # Verifies Daily calendar rollover, streaks, and gold bonuses
node test.js            # Maze integrity, Echo/Rematch, 2-5 guard Flag Control, riddle invariants, and bot balance
node trial.test.js      # Verifies all 15 Time Trial courses are beatable and pass server replay validation
```
