# Contributing

Issues and pull requests in English or German are welcome. Check [SECURITY.md](SECURITY.md) before reporting security issues.

## Reproduce a problem

Include the browser, viewport, language, board design and steps to reproduce. For a rules question, include the score, cube, dice and relevant points. A minimal synthetic position is usually enough. Avoid posting private archives or logs.

## Develop and test

1. Fork the repository and create a topic branch from `main`.
2. Run `docker compose up -d --build` and open <http://127.0.0.1:8096>. The image build compiles TypeScript, installs GNU Backgammon and runs the tests.
3. Add a regression test when changing rules, analysis or persistence. After rebuilding, rerun the compiled tests with `docker compose run --rm backgammon node --test`.
4. For UI changes, check both languages, both colors, portrait and landscape layouts and the 3D fallback. Keep persisted protocol values independent of display text.
5. Explain the change and how you tested it in your pull request. Include screenshots for visible changes.

For a local type check, use Node.js 24 and run `npm ci` followed by `npm run build`. Running `npm test` directly also requires GNU Backgammon at `/usr/games/gnubg`. The Dockerfile packages the static assets needed by the server.

With the Docker service running and Node.js 24 dependencies installed, run `npx playwright install --with-deps chromium webkit` and `npm run test:browser`. Set `BACKGAMMON_URL` to test another instance. The tests use isolated profiles and synthetic games, make real analysis requests and save screenshots in `browser-results/` on failure.

Contributions are distributed under [GPL-3.0-or-later](LICENSE). Keep third-party licenses and attribution intact.
