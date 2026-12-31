# Backgammon

[Play online](https://bg.rski.org/) · [Deutsch](README.de.md) · [Quick start](#quick-start) · [Release notes](CHANGELOG.md)

Play against GNU Backgammon in your browser. Try a five-point match, enter an eight-player knockout tournament or practice a difficult cube decision from an earlier game. The interface works with touch and mouse in English and German.

[![A 6–4 opening roll on the walnut board with three destinations highlighted](docs/screenshots/walnut.jpg)](https://bg.rski.org/)

## Quick start

Install Git and Docker with the Compose plugin. The first build needs internet access to download the base image, packages and game engine.

```sh
git clone https://github.com/stefankonarski/backgammon.git
cd backgammon
docker compose up -d --build
```

Open [the local game](http://127.0.0.1:8096/). The build compiles TypeScript, packages the graphics and font, installs GNU Backgammon and runs the test suite. Use `docker compose logs -f backgammon` for diagnostics and `docker compose down` to stop the server.

For a phone on a trusted LAN, create a local `.env` file with `BACKGAMMON_BIND=192.168.1.20`, substituting your computer’s LAN address. Run `docker compose up -d` again, then visit that address on port 8096. The default binding is loopback. Read [Security](SECURITY.md) before exposing the service to other networks.

## Your first game

1. Choose **New game**. Select free play, a match to 1, 3, 5, 7, 9, 11 or 15 points, or a knockout tournament. Choose your checker color and difficulty. Mika plays the top-rated move, Juna favors hits and gammons, and Theo covers blots and builds anchors.
2. Roll the dice. Your opening die is on the left. The higher roll starts with both numbers. Roll again on a tie.
3. Drag a checker to a highlighted destination or tap the checker and then its destination. On doubles the number at each destination tells you how many steps you will play. Gold dots mark single steps. A turquoise **+** marks two consecutive steps with the same checker when the result is unambiguous. For example, with 6–4 from point 24, you can choose 18, 20 or 14. If the two routes hit different checkers, choose the intermediate point yourself.
4. Use **Preview** to replay your turn before confirming it. With reduced motion enabled, advance one step at a time. Use **Undo** to take back one step or **Confirm move** to finish. Before rolling, you can offer a double when the cube and match score allow it. The Crawford rule applies in matches.

Under **New game → Settings** or **? → Settings**, choose the computer’s move speed and optionally enable automatic forced moves. You still confirm each turn and can undo individual steps.

On your turn, before moving a checker, **Offer resignation** shows the points you would lose at the current cube value. The computer accepts the highest available loss or any offer that wins the match. If it declines, you keep your roll.

White plays from the upper right to the lower right. Black plays from the upper left to the lower left. Your points run from 24 to 1 in either view. Tap **3D** to change perspective or **?** for help and response times. If WebGL 2 is unavailable, the tilted board uses CSS checkers.

The browser starts in German for German locales and English otherwise. Select **DE** or **EN** to switch. The page reloads and resumes your saved game. Language, perspective and finish are stored in the browser.

## Boards

| Classic | Mediterranean |
| --- | --- |
| [![Classic board](docs/screenshots/classic.jpg)](docs/screenshots/classic.jpg) | [![Mediterranean board](docs/screenshots/olive.jpg)](docs/screenshots/olive.jpg) |
| **Midnight Gold** | **Leather case** |
| [![Midnight Gold board](docs/screenshots/gold.jpg)](docs/screenshots/gold.jpg) | [![Leather case board](docs/screenshots/leather.jpg)](docs/screenshots/leather.jpg) |

## Tournaments and coaching

The quarterfinal and semifinal are played to five points and the final to seven. Tap the round above the score to see the bracket. GNU Backgammon simulates the other matches in the background.

Enable **Live coach** before starting a match or tournament. When a decision costs at least two percentage points in estimated match winning chances, the coach pauses and offers a hint. Retry the play, inspect the recommendation or keep your choice. If evaluation takes longer than five seconds, you can continue without it.

| Tournament bracket | Live coach |
| --- | --- |
| [![Eight-player bracket](docs/screenshots/tournament.jpg)](docs/screenshots/tournament.jpg) | [![Coach offering a positional hint](docs/screenshots/coach.jpg)](docs/screenshots/coach.jpg) |

## Review and practice

At the end of each match game, the review highlights up to three mistakes across different topics. To revisit a match, open **History & archive → Archive & statistics**, select a match and choose **Analyze match**. Compare your move with alternatives or practice the position on a copy of the board. Free play has no match target and does not receive a match analysis.

The browser saves each successful batch of up to eight decisions. After an interruption, reopen the match and start the analysis again to resume. Reports are reused when the game record, engine version, search depths and report format match. Only complete games contribute to your profile.

GNU Backgammon evaluates checker plays at zero ply and cube decisions at two plies. Losses are differences in estimated match winning chances, in percentage points (pp). For instance, a drop from 52% to 50% costs 2 pp. The comparison uses the perspective of the player making the decision, including the player responding to a double.

| Loss in pp | Grade |
| --- | --- |
| 0 | Optimal |
| Above 0 and below 0.5 | Good |
| 0.5 to below 2 | Inaccuracy |
| 2 to below 5 | Mistake |
| 5 or more | Blunder |

These are coaching thresholds. The profile includes losses from 0.5 pp and the live coach intervenes from 2 pp. The blue dashed arrows show your play and the green solid arrows show the recommendation. Numbers mark the order of steps. Select a card and use **−** and **+** to step through that play. **Both** overlays both routes on the starting position.

Choose **Deep analysis** to evaluate all legal checker plays for one position at one or two plies, or a cube decision at three plies. The comparison shows how the recommendation and the estimated chance of your chosen play change. The original report remains available under **Quick analysis**. You can cancel the calculation. The server limits each engine process to 12 seconds.

**My playing style & progress** tracks first attempts and excludes forced moves. After ten dated decisions in a topic, it compares two equal groups of up to twenty decisions. Missed exercises return after one day and successful ones after seven.

| Match analysis | Move comparison |
| --- | --- |
| [![Decisions ranked by estimated loss](docs/screenshots/analysis.jpg)](docs/screenshots/analysis.jpg) | [![Board and alternative moves](docs/screenshots/comparison.jpg)](docs/screenshots/comparison.jpg) |

## Replay, dice luck and the position editor

Select a game in the archive to replay it without an engine request. Use the slider, play and pause, or jump between individual steps with **← →** and rolls with **« »**. The last frame shows the final score.

**Dice luck** runs on demand for a match game. It compares the estimated chance after the best play for the actual roll with the mean over 36 equally likely outcomes. Doubles count once and other pairs twice. The opening averages the 30 non-tied outcomes from both players’ perspectives, expressed as the starter’s chance. A blocked roll gives the opponent the turn on the same board. The signed difference is credited to the roller. Decision loss separately measures the cost of the chosen play or cube action. The sums are estimates in percentage points and may exceed 100. The browser caches each completed roll.

Open **Position editor** in the archive or **Edit position** during replay or comparison. Use **Bear off** to move a checker to the tray, then choose a color and tap a point or the bar to place it. Adjust the player on roll, dice, match score, Crawford status and cube. Leave both dice blank for a doubling decision. Analyze and practice from the active side’s perspective. Exercises in the editor leave the current game, statistics and practice history unchanged.

| Replay | Dice luck | Position editor |
| --- | --- | --- |
| [![Replay](docs/screenshots/playback.jpg)](docs/screenshots/playback.jpg) | [![Roll and decision values](docs/screenshots/luck.jpg)](docs/screenshots/luck.jpg) | [![Position editor](docs/screenshots/editor.jpg)](docs/screenshots/editor.jpg) |

## Storage and privacy

The current game and tournament live in localStorage. Completed games and cached analysis reports use IndexedDB. Use the same browser profile and site address to resume. Export completed games from the archive before clearing browser data or changing devices. Import validates the game records by replaying them. The JSON file excludes the active game, cached reports and practice history.

The Node.js server receives positions for computer moves and analysis, in batches of up to eight for analysis. It also runs tournament simulations. The game requires a reachable server. Graphics, scripts and fonts are served locally.

## Development and license

See [Contributing](CONTRIBUTING.md) for the development setup and [Security](SECURITY.md) for reporting issues.

Backgammon is distributed under the [GNU General Public License, version 3 or later](LICENSE). See [Third-party software](THIRD_PARTY.md) for GNU Backgammon, Three.js and DM Sans.
