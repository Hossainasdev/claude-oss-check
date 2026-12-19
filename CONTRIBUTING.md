# Contributing

Thanks for helping. This project is small on purpose: no runtime dependencies, one clear job, easy to read.

## Good first contributions

These tasks are small and self-contained. Open an issue first if you want to claim one, or just send a PR.

- Add another registry (RubyGems, NuGet, Maven) to `src/registries.ts`. The interface is `DownloadStats`.
- Add a manifest parser for `setup.py`, `Gemfile` or `go.mod` in `src/manifests.ts`. See `test/manifests.test.ts`.
- Add a `--format text|markdown|json` option or a GitHub Actions summary output.
- Improve an error message when a registry is down or a repository is empty.
- Add a test case for a real repository shape (monorepo, scoped npm package, workspace root).
- Improve the README with a real example report for a public user.
- Translate the README to another language.

## Setup

You need Node.js 20 or newer.

```bash
git clone https://github.com/Hossainasdev/claude-oss-check.git
cd claude-oss-check
npm install
npm run typecheck
npm test
npm run build
node dist/cli.js --help
```

For a real check, use a GitHub token to avoid the small unauthenticated rate limit:

```bash
export GITHUB_TOKEN=ghp_your_token_here
npm run dev -- octocat --repos 5 --contrib-repos 3
```

Never commit a token. Never paste a token in an issue or pull request.

## Pull request rules

1. One topic per pull request. Keep the diff small.
2. Run `npm run typecheck`, `npm test` and `npm run build`.
3. Add or update a test when behavior changes. Tests use `node:test` and mock HTTP with `globalThis.fetch`.
4. Do not add runtime dependencies without a clear reason. Prefer Node.js built-ins.
5. Be kind in reviews. See `CODE_OF_CONDUCT.md`.

## Code style

- TypeScript strict mode, ES modules with `.js` import specifiers.
- Pure logic in `src/checks.ts`, network calls in `src/github.ts`, `src/registries.ts` and `src/http.ts`.
- Every user-facing sentence should be short and plain.
- Errors should tell the user what to do next.

## Reporting a bug

Use the issue templates. Include your command, the output, the tool version and the Node.js version. Remove personal data and tokens.

## Security

See `SECURITY.md`. Do not open a public issue for security problems.
