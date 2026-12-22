# One More Scroll

I open my phone for one thing and lose the night, because the feed predicts me better than I do.
In One More Scroll my phone chases me through a maze and an AI learns which way I turn, so the only way to finish my homework and get to bed is to stop running on autopilot.

## Play

Open `index.html`. No build, no install, no account.

**Grab your homework. Get to bed. Don't let your phone catch you.**

Arrow keys, WASD or swipe to run. Space uses your runner's skill.

## The real problem, as mechanics

| In the game | In real life |
|---|---|
| The phone chases you | It never leaves you alone |
| Traps appear where the AI thinks you will turn | Notifications timed to your habits |
| Stepping in a trap slows you down | "Just one video" |
| The tablet waits where you are going to be | Every screen in the house joins in |
| Caught: you scroll until 3 AM | Game over for the night |
| Skills, starting with Do Not Disturb | Tools that work, if you choose to use them |
| Taking the long way round | Breaking the habit |

Clear a night to unlock a new runner with their own skill: Kiko, Mochi, Bolt, Nana, Hoot and Boo.

Five nights, Monday to Friday, then endless Overtime. Three stars a night: get to bed, step in no traps, beat the time. In the Daily maze everyone runs as Kiko through the same maze, against a Feed with no memory.

## How the AI learns

It runs in your browser (`core.js`) and sends nothing anywhere.

1. At every junction it records your turn against six habits: your last turn, last two, last three, the shape of the junction, what you do when chased, and whether you take the shortest way.
2. Before you reach the next junction, each habit gives a probability for every direction. The weighted mix picks one, and a trap appears there, in plain sight.
3. After each turn, the habits that saw it coming gain weight. It learns *which kind* of predictable you are, and old habits fade as you change.
4. From Wednesday, the tablet runs your next turns through the same model and heads you off.

`node test.js` checks the mazes and plays bots through every night.
