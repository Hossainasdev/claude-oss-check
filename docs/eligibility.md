# Eligibility routes, explained

The Claude for Open Source program gives approved maintainers six months of a free Claude plan. You need **one** of five routes, plus all general requirements. Anthropic decides on every application. The official page is always the source of truth:

- Program page: https://claude.com/contact-sales/claude-for-oss
- Terms: https://anthropic.com/claude-for-oss-terms

## The five routes

| # | Route | You need | Tool support |
| --- | --- | --- | --- |
| 1 | Maintainers and library authors | 500+ dependent repositories, OR 100+ dependent packages, OR 200,000+ combined monthly downloads across registries (npm, PyPI, crates.io, RubyGems and similar) | Downloads and dependent packages: automated. Dependent repositories: manual. |
| 2 | Core contributors | A listed committer or maintainer on a recognized foundation or language project (CPython, Rust team, Node.js TSC, Apache PMC, CNCF, Kubernetes, Linux kernel, Django, Rails, or similar) | Manual. |
| 3 | Active contributors | 100+ pull requests merged into repositories you do not own in the last 12 months | Automated with GitHub search. |
| 4 | Community builders | One of your repositories had 20+ unique external contributors with merged pull requests in the last 12 months | Automated, up to 8 repositories by default. |
| 5 | Critical infrastructure | Any repository you maintain has an OpenSSF criticality score of 0.4 or higher | Check with `--criticality <score>`. OpenSSF has no public score API right now. |

If you do not match any route, Anthropic still accepts applications through a discretionary route: explain why the ecosystem depends on your project. The tool cannot score that.

## General requirements

Every applicant must meet all of these. The tool checks the first three.

- [ ] You apply as an individual, at least 18 years old (or the age of majority where you live).
- [ ] Your GitHub account is in good standing and at least 2 years old.
- [ ] You had public open-source activity (commit, PR, review or release) in the 90 days before you apply.
- [ ] At least one project you maintain or contribute to uses an OSI-approved license.
- [ ] You live where Claude is offered and are not under US export or sanctions restrictions.
- [ ] You are not an Anthropic employee, contractor, their family, or a company.

## How the tool measures each route

### 1. Maintainers and library authors

The tool reads the manifests in the root of your most recently pushed public repositories:

- `package.json` (npm, skipped when `private: true`)
- `pyproject.toml` (`[project]` or `[tool.poetry]`, PyPI)
- `Cargo.toml` (`[package]`, crates.io)

For each package it asks:

- npm: `api.npmjs.org/downloads/point/last-month/<name>` and `registry.npmjs.org/<name>/latest`
- PyPI: `pypistats.org/api/packages/<name>/recent` and `pypi.org/pypi/<name>/json`
- crates.io: `crates.io/api/v1/crates/<name>`. This reports a 90-day total, so the monthly number is divided by 3 and marked as an estimate.
- deps.dev: dependent package counts for the latest indexed version. Counts are direct dependents; totals include indirect dependents.

Limits: only the root manifest of each repository is scanned, so monorepo workspace packages are not found. RubyGems is not supported yet because it has no official monthly download API. The 500 dependent-repository threshold needs a manual check, for example with GitHub's dependency graph.

### 2. Core contributors

No public API lists foundation roles. Check the project's governance page or maintainer list yourself.

### 3. Active contributors

One GitHub search query:

```
author:<user> type:pr is:merged merged:>=<date 12 months ago> -user:<user>
```

`-user:<user>` removes repositories owned by the user. GitHub search may be incomplete, but the count is the same kind of number Anthropic can see. Save the search URL as proof.

### 4. Community builders

For each of your most recently pushed, non-archived repositories, the tool searches merged PRs from the last 12 months (`repo:<owner>/<name> type:pr is:merged merged:>=<date>`), collects the PR authors, and removes:

- your own login
- accounts marked as bots and logins ending in `[bot]`

GitHub search caps at 1000 results per query. The report marks a repository when it hits that cap. Use `--contrib-repos <n>` to scan more repositories.

### 5. Critical infrastructure

OpenSSF stopped its public score service, so there is no API to call. Run the official tool:

```bash
go install github.com/ossf/criticality_score/v2/cmd/criticality_score@latest
export GITHUB_TOKEN=...
criticality_score -depsdev-disable https://github.com/<owner>/<repo>
```

Then pass the score:

```bash
claude-oss-check <username> --criticality 0.52
```

Latest published scores are in https://github.com/ossf/criticality_score/tree/main/data but may be old.

## Prepare your application

1. Run the tool with `--markdown report.md`.
2. Pick your strongest route. One clear number beats a long story.
3. Open the official page, sign in with GitHub, and submit the form.
4. Keep your proof links: package pages, search URLs, contributor lists, score output.

## After six months

The free subscription ends. Anthropic emails you before it ends. If you had a paid plan before, it resumes at your old rate unless you cancel. A calendar reminder for month 5 is a good idea.
