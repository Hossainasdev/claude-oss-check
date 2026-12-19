# claude-oss-check

[![CI](https://github.com/Hossainasdev/claude-oss-check/actions/workflows/ci.yml/badge.svg)](https://github.com/Hossainasdev/claude-oss-check/actions/workflows/ci.yml)
[![npm](https://img.shields.io/npm/v/claude-oss-check.svg)](https://www.npmjs.com/package/claude-oss-check)
[![license](https://img.shields.io/badge/license-MIT-blue.svg)](LICENSE)
[![node](https://img.shields.io/node/v/claude-oss-check.svg)](package.json)

Check your public open-source work against the **Claude for Open Source** eligibility routes, then generate a proof sheet for your application.

Anthropic gives approved open-source maintainers and contributors **6 months of a free Claude plan** (Claude Ultra on the program terms, shown as Claude Max 20x on the live page). You need to meet **one** of five routes plus the general requirements. This tool reads public data, shows your real numbers per route, and tells you where you stand.

It has **zero runtime dependencies**, runs on Node.js 20 or newer, and never sends your data anywhere except the public APIs it reads from.

> Unofficial tool. Not affiliated with Anthropic. The official page is always the source of truth: https://claude.com/contact-sales/claude-for-oss

## Quick start

```bash
export GITHUB_TOKEN=ghp_your_token_here   # strongly recommended, see below
npx claude-oss-check <github-username>
```

Write a Markdown proof sheet for your application:

```bash
npx claude-oss-check <github-username> --markdown report.md
```

Get JSON for scripts or dashboards:

```bash
npx claude-oss-check <github-username> --json > report.json
```

Without a token, GitHub allows 60 requests per hour and 10 searches per minute. A full check needs more. Create a token with **no scopes** (public data only) at https://github.com/settings/tokens. The tool sends the token only to `api.github.com`.

## What it checks

| Route | You need (one is enough) | How the tool checks it |
| --- | --- | --- |
| Maintainers and library authors | 500+ dependent repositories, OR 100+ dependent packages, OR 200,000+ monthly downloads across registries | Automated downloads (npm, PyPI, crates.io) and dependent packages (deps.dev). Dependent repositories are manual. |
| Core contributors | Listed committer or maintainer on a recognized foundation or language project | Manual checklist. No public API exists. |
| Active contributors | 100+ merged pull requests in repositories you do not own, last 12 months | Automated with GitHub search. |
| Community builders | One repository with 20+ unique external contributors with merged PRs, last 12 months | Automated per repository. Bots and your own login are removed. |
| Critical infrastructure | OpenSSF criticality score of 0.4+ on a repository you maintain | Pass your score with `--criticality <score>`. |

It also checks the general requirements it can see: account age (2+ years), public activity in the last 90 days, and an OSI-approved license on a repository you own.

The full explanation, with the exact queries and limits, is in [docs/eligibility.md](docs/eligibility.md).

## Example output

```text
claude-oss-check v0.1.0 — Claude for Open Source eligibility check
Not affiliated with Anthropic. Official page: https://claude.com/contact-sales/claude-for-oss

User: octocat (The Octocat) — account age 15.9 years, 8 public repositories
Scanned: 4 repositories for packages, 0 for external contributors

Eligibility routes (one is enough)
  --------------------------------------------------------------------------
  [FAIL] Maintainers and library authors
           You have 0 downloads/month and 0 dependent packages. You need 200,000
           downloads/month, 100 dependent packages, or 500 dependent repositories.
           ...
  [MANUAL] Core contributors
           This route needs a named role on a foundation or language project.
           ...
  [FAIL] Active contributors
           You have 0 merged pull requests outside your own repositories since
           2025-12-19. You need 100 (100 more).
           ...
  [FAIL] Community builders
           The best repository has 0 unique external contributors since
           2025-12-19. You need 20 in one repository.
           ...
  [MANUAL] Critical infrastructure
           No criticality score was given. OpenSSF no longer hosts a public score
           API, so pass one with --criticality.
           ...

General requirements (all are needed)
  [PASS] GitHub account at least 2 years old
           Account created 2011-01-25 (15.9 years old).
  ...

Verdict: MANUAL-REVIEW
No route was confirmed from public data. Manual routes remain (core contributor,
criticality score), and you can always apply through the discretionary route if
the ecosystem depends on your work.
```

With a real package author the report lists each package, its monthly downloads, its dependent packages and the source repository. Example from a live run against a well-known npm author:

```text
  [PASS] Maintainers and library authors
           You meet this route: 1,468,891,467 downloads/month.
           Evidence:
             - Totals: 1,468,891,467 downloads/month, 461 direct dependent packages across 3 package(s).
             - npm:camelcase — 1,109,645,754 downloads/month, 49 dependent packages (127 incl. indirect) — https://github.com/sindresorhus/camelcase
             - npm:file-type — 358,922,898 downloads/month, 406 dependent packages (1,804 incl. indirect) — https://github.com/sindresorhus/file-type
             ...
Verdict: ELIGIBLE
```

## Options

```text
claude-oss-check <github-username> [options]

--token <token>          GitHub token (or GITHUB_TOKEN / GH_TOKEN)
--criticality <score>    Your OpenSSF criticality score, 0 to 1
--repos <n>              Scan manifests in the n newest repositories (default 30)
--contrib-repos <n>      Check external contributors in the n newest repositories (default 8)
--no-dependents          Skip deps.dev dependent lookups
--markdown <file>        Write a Markdown proof sheet to this file
--json                   Print the report as JSON instead of text
--no-color               Disable colors
--help                   Show help
--version                Show the version
```

Exit code `0` means the report was created. The verdict can still be `FAIL` or `MANUAL-REVIEW`. Exit code `1` means the check could not run (bad arguments, network error, rate limit, unknown user).

## What it cannot see

- Private packages, private repositories, or roles inside foundations.
- Dependent repositories (the 500 threshold). Check them by hand.
- Monorepo workspace packages below the repository root.
- RubyGems monthly downloads (no official API).
- Your age, country, and work history.
- The final decision. Anthropic reviews every application and may approve applicants who do not match a route.

## Use it as a library

```ts
import { runAudit, formatMarkdown } from "claude-oss-check";

const report = await runAudit({
  username: "octocat",
  token: process.env.GITHUB_TOKEN,
  criticalityScore: 0.52,
});

console.log(report.verdict, report.qualifyingRoutes);
console.log(formatMarkdown(report));
```

All pure checks (`evaluateActive`, `evaluateCommunity`, `evaluateMaintainer`, and so on) are exported for your own tooling.

## Development

```bash
git clone https://github.com/Hossainasdev/claude-oss-check.git
cd claude-oss-check
npm install
npm run typecheck
npm test
npm run build
node dist/cli.js --help
```

The code is small on purpose:

| Path | Job |
| --- | --- |
| `src/cli.ts` | Parse arguments and print the report |
| `src/audit.ts` | Collect data from GitHub and registries, then build the report |
| `src/checks.ts` | Pure threshold logic. No network. Easy to test |
| `src/github.ts` | GitHub REST calls |
| `src/registries.ts` | npm, PyPI, crates.io and deps.dev calls |
| `src/manifests.ts` | Read package names from `package.json`, `pyproject.toml`, `Cargo.toml` |
| `src/report.ts` | Terminal and Markdown output |
| `test/` | `node:test` tests with a mocked HTTP layer |

## Contributing

All contributions are welcome. Good first tasks are listed in [CONTRIBUTING.md](CONTRIBUTING.md): add RubyGems support, add a `setup.py` parser, add new output formats, or improve the docs.

- Use the issue templates for bugs and ideas.
- Run `npm run typecheck`, `npm test` and `npm run build` before you open a pull request.
- Be kind. See [CODE_OF_CONDUCT.md](CODE_OF_CONDUCT.md).
- Report security problems privately. See [SECURITY.md](SECURITY.md).

## Disclaimer

This project is independent. It is not affiliated with, endorsed by, or sponsored by Anthropic or GitHub. Program rules and thresholds can change. Always confirm on the official page and terms before you apply.

## License

[MIT](LICENSE)
