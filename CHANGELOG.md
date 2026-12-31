# Backgammon 1.2.0

December 31, 2026.

- Compare played and recommended moves using numbered arrows, match winning chances and five grades.
- Step through both routes or replay an archived game one roll or checker move at a time.
- Run a deeper GNU Backgammon evaluation for one decision and compare it with the original analysis.
- Estimate dice luck separately from checker and cube decisions, with per-roll caching.
- Edit and practice a position without changing the active game or training history.

### Runtime and development

- Update the 3D board to Three.js 0.188.0 and serve the JavaScript modules shipped with that version.
- Build and run the game with Node.js 26.15.1. Pin both Docker stages to the same image digest.
- Compile with TypeScript 7.1.2 and explicitly load the Node.js 26 type definitions.
- Use actions/checkout 7.0.1 for CI and releases. Run the new study tools through Chromium and WebKit and allow the layout to settle before starting a new game.
- Add Renovate checks for dependency and Docker image updates.

# Backgammon 1.1.0

December 25, 2026.

- Drag checkers with a mouse or finger, play up to four steps on doubles and preview your turn.
- Enable automatic forced moves, change computer move speed and choose between seven match lengths.
- Offer a single, gammon or backgammon resignation with the points shown before confirmation.
- Resume interrupted analysis from the last saved batch. Reports track the game record, engine version, search depths and format.
- Give live play priority during parallel analysis and tournament simulations.
- Test game play, the archive and analysis recovery in Chromium and WebKit.

# Backgammon 1.0.0

First public source release, December 25, 2026.

- Play free games, five-point matches and eight-player knockout tournaments against GNU Backgammon.
- Choose English or German, three opponent styles, three difficulty levels and either checker color.
- Switch between a classic board and four 3D finishes. Tap the turquoise plus to play two steps with an unambiguous result.
- Practice doubling and checker play with the live coach, post-game reviews and interactive comparisons.
- Resume games in your browser and export completed games as JSON.
- Match analysis accepts rounded negative zero percentages from GNU Backgammon. The Docker build initializes the engine directory before parallel tests start.

[Play online](https://bg.rski.org/) · [Self-hosting instructions](https://github.com/stefankonarski/backgammon#quick-start)
