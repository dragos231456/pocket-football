# Pocket Football

A two-player, pass-and-play flick football game for iPhone and the web, built
with React Native (Expo). Each team has three flag discs and there is one small
ball. On your turn, press one of your discs and swipe towards where it should
go: it heads for the point where you lift your finger, as hard as you swiped.
You can hold and adjust the direction before you let go: the shot keeps its
power. To cancel, bring your finger back to the disc. In **Settings → Shooting**
you can switch to pulling back instead, like a pool cue.
Knock the ball into the other team's net.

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

### On an iPhone, from your computer

1. Install **Expo Go** from the App Store.
2. Put the phone on the same Wi-Fi as the computer.
3. Run `npm start` and scan the QR code with the iPhone camera.

The game opens in Expo Go, locked to landscape. A friend's phone works the same
way while your computer is running `npm start`.

Sound follows the iPhone's silent switch, like most games. If you hear nothing,
check the switch. On web, music starts after your first tap or click, because
browsers block sound until then.

## Put it on your iPhone for good (free)

The web version is a progressive web app: host it once, add it to the home
screen, and it opens full screen and works offline, with no computer running
and no Apple Developer account.

### 1. Host it on Vercel (once)

1. Commit and push the project to GitHub.
2. Sign in at https://vercel.com with GitHub. The free Hobby plan is enough.
3. **Add New → Project**, import this repository, and press **Deploy**. Leave
   every setting alone: `vercel.json` has them.

Vercel shows the game's address, such as `pocket-football.vercel.app`. From then
on, every push to `main` updates it.

### 2. Add it to the home screen

1. Open the address in **Safari** on the iPhone, while online.
2. Tap **Share → Add to Home Screen → Add**. If there is an **Open as Web App**
   switch, leave it on.
3. Open the game from its new icon and turn the phone sideways. If the screen
   doesn't turn, switch off the rotation lock in Control Centre.

After an update, the first launch downloads the new version in the background
and the next launch runs it. To force that, swipe the game away in the app
switcher and open it again.

## Tuning the game (admin)

Every gameplay number is in **`src/config/gameConfig.ts`**:

| Setting | What it does |
| --- | --- |
| `BOUNCINESS` | 0 = dead, 1 = perfectly elastic. Used for every collision except a disc hitting the back of a net. |
| `FIELD.netBackDiscBounciness` | How bouncy the back of each net is for a disc. Low, so a disc driven into its own goal stays there (park the bus). |
| `PLAYER.mass`, `BALL.mass` | Decide how hits share energy. The ball is lighter, so a disc that hits it keeps rolling forward slowly while the ball flies off. |
| `PLAYER/BALL.damping`, `rollingFriction` | How quickly things slow down and stop. |
| `SHOT.minRoll`, `SHOT.maxRoll`, `SHOT.curve` | How far the gentlest and hardest shots roll (in pitch lengths), and the shape of the smooth power curve between them. |
| `SHOT.speedScale` | Multiplies every shot's launch speed (1.25 = 25% faster than the rolls above; shots then roll further). |
| `SHOT.minSwipeSpeed`, `SHOT.maxSwipeSpeed`, `SHOT.swipeWindow` | The speed up to which a swipe gets no power from its speed, how fast to swipe for full power, and how long a stretch of the swipe its speed is averaged over (the fastest stretch counts). |
| `SHOT.fullPowerSwipeLength` | How long a swipe (in pitch lengths) gives full power on its own. A shot's power is its speed part plus its length part. |
| `SHOT.minAim` | Lifting the finger closer than this to the disc's centre cancels the shot. Going back this close also resets its power. |
| `PLAYER_RADIUS`, `BALL_RADIUS`, `FIELD.goalWidth` | Two discs parked in goal leave `goalWidth - 4 × PLAYER_RADIUS` for the ball: keep it well over the ball's width, or nobody can score past two goalkeepers. |
| `FIELD.*` | Pitch size, goal width, net depth, and how far the posts stick out. |

Walls and posts are immovable, so a disc comes straight back off them. Discs,
the ball and teammates all react to each other's mass. Once the ball is fully
over the goal line, the net catches it.

Match options (first to X goals, or a timed match with golden goal) and the
shooting style are in the in-game **Settings** screen and are remembered on the device.

## Commands

```bash
npm test              # physics and match-rule tests
npm run typecheck     # TypeScript
npm run lint          # ESLint
npm run build:web     # the deployable web version, in dist/
npx expo serve --port 4000   # try that version (not on 8081, the dev server's port)
npm run build:icons   # regenerate the web app icons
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
src/audio/                 music and sound effects (audio.web.ts on web)
src/pwa/                   phone-browser detection, offline support
public/                    web page, app manifest and home-screen icons
scripts/                   flag, audio, icon and service worker generators
vercel.json                hosting settings
```

## Credits

- Flags: [flag-icons](https://github.com/lipis/flag-icons) by Panayiotis
  Lipiridis, MIT licence (`assets/flags/LICENSE-flag-icons.txt`).
- Music and sound effects are synthesised from scratch by
  `scripts/build-audio.mjs`.
