# Pocket Football

A two-player, pass-and-play flick football game for iPhone and the web, built
with React Native (Expo). Each team has three flag discs and there is one small
ball. On your turn, press one of your discs, pull back like a pool cue and let
go. Knock the ball into the other team's net.

There is no server. Everything runs on the device.

## Run it

You need Node.js. Install the packages once:

```bash
npm install
```

### On the computer (web)

```bash
npm run web
```

Open the address it prints (usually http://localhost:8081). The browser always
shows a landscape phone-shaped screen, so the layout matches the phone. Edits
reload automatically.

### On an iPhone

1. Install **Expo Go** from the App Store.
2. Put the phone on the same Wi-Fi as the computer.
3. Run `npm start` and scan the QR code with the iPhone camera.

The game opens in Expo Go, locked to landscape. A friend's phone works the same
way while your computer is running `npm start`.

To install the game on a phone without the computer running, you need an EAS
build distributed through TestFlight, which needs an Apple Developer account.
See https://docs.expo.dev/build/introduction/.

Sound follows the iPhone's silent switch, like most games. If you hear nothing,
check the switch. On web, music starts after your first click, because browsers
block sound until then.

## Tuning the game (admin)

Every gameplay number is in **`src/config/gameConfig.ts`**:

| Setting | What it does |
| --- | --- |
| `BOUNCINESS` | 0 = dead, 1 = perfectly elastic. Used for every collision except a disc hitting the back of a net. |
| `FIELD.netBackDiscBounciness` | How bouncy the back of each net is for a disc. Low, so a disc driven into its own goal stays there (park the bus). |
| `PLAYER.mass`, `BALL.mass` | Decide how hits share energy. The ball is lighter, so a disc that hits it keeps rolling forward slowly while the ball flies off. |
| `PLAYER/BALL.damping`, `rollingFriction` | How quickly things slow down and stop. |
| `SHOT.minRoll`, `SHOT.maxRoll`, `SHOT.curve` | How far the gentlest and hardest shots roll (in pitch lengths), and the shape of the smooth power curve between them. |
| `SHOT.minPull`, `SHOT.maxPull` | The shortest pull that counts as a shot, and how far to pull back for full power. |
| `FIELD.*` | Pitch size, goal width, net depth, and how far the posts stick out. |

Walls and posts are immovable, so a disc comes straight back off them. Discs,
the ball and teammates all react to each other's mass. Once the ball is fully
over the goal line, the net catches it.

Match options (first to X goals, or a timed match with golden goal) are in the
in-game **Settings** screen and are remembered on the device.

## Commands

```bash
npm test              # physics and match-rule tests
npm run typecheck     # TypeScript
npm run lint          # ESLint
npm run build:flags   # regenerate assets/flags + src/data/countries.ts
npm run build:audio   # regenerate the music loop and sound effects
```

## Project layout

```
src/config/gameConfig.ts   all tuning values
src/engine/                physics and match rules (plain TypeScript, tested)
src/game/MatchController   frame loop, touch aiming, moving pieces on screen
src/screens/               Welcome, Settings, Team select, Match
src/components/            phone frame, pitch, discs, scoreboard, buttons
src/audio/audio.ts         music and sound effects
scripts/                   flag and audio generators
```

## Credits

- Flags: [flag-icons](https://github.com/lipis/flag-icons) by Panayiotis
  Lipiridis, MIT licence (`assets/flags/LICENSE-flag-icons.txt`).
- Music and sound effects are synthesised from scratch by
  `scripts/build-audio.mjs`.
